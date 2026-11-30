export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { supabaseErp, getErpPool } from "@/lib/supabaseErp";
import {
  calculateAnnualLeaveEntitlement,
  normalizeContractPayBasis,
  normalizeEmploymentType,
} from "@/lib/erpHrLaborDomain";
import { ensureEmployeeEmploymentColumns } from "@/lib/erpEmployeeSchema";
import {
  encryptPii,
  decryptPii,
  hashPassword,
  maskBankAccount,
  maskResidentRegNo,
} from "@/lib/piiCrypto";
import {
  getClientIpFromRequest,
  getErpSessionFromRequest,
  logSecurityAuditEvent,
} from "@/lib/erpSecurityAudit";

function normalizeStatusToEbro(rawStatus: string | null | undefined, leaveDate?: string | null): "ACTIVE" | "LEAVE_OF_ABSENCE" | "RETIRED" {
  if (leaveDate && String(leaveDate).trim() !== "") return "RETIRED";
  const s = (rawStatus || "ACTIVE").trim().toUpperCase();
  if (s === "LEAVE" || s === "LEAVE_OF_ABSENCE" || s === "ON_LEAVE" || s === "휴직") return "LEAVE_OF_ABSENCE";
  if (s === "RETIRED" || s === "RESIGNED" || s === "퇴사" || s === "퇴직") return "RETIRED";
  return "ACTIVE";
}

function normalizeStatusToDb(rawStatus: string | null | undefined, leaveDate?: string | null): "ACTIVE" | "LEAVE" | "RETIRED" {
  if (leaveDate && String(leaveDate).trim() !== "") return "RETIRED";
  const s = (rawStatus || "ACTIVE").trim().toUpperCase();
  if (s === "LEAVE" || s === "LEAVE_OF_ABSENCE" || s === "ON_LEAVE" || s === "휴직") return "LEAVE";
  if (s === "RETIRED" || s === "RESIGNED" || s === "퇴사" || s === "퇴직") return "RETIRED";
  return "ACTIVE";
}

// GET: List all employees with calculated leave balance & department_id mapping
export async function GET(request: Request) {
  try {
    const pool = getErpPool();
    await ensureEmployeeEmploymentColumns(pool);
    const { searchParams } = new URL(request.url);
    const includePii = searchParams.get("includePii") === "1";
    const session = await getErpSessionFromRequest(request);

    if (!session) {
      return NextResponse.json({ error: "인증 세션이 필요합니다." }, { status: 401 });
    }

    const isPrivilegedRole = session.roleCode === "ADMIN" || session.roleCode === "MANAGER";

    const query = `
      SELECT 
        e.id, 
        e.employee_no as "employeeNo", 
        e.login_id as "loginId", 
        e.name, 
        e.position, 
        e.duty,
        COALESCE(e.tier_level, 0) as "tierLevel",
        COALESCE(e.tier_level, 0) as "tier_level",
        e.department_id::text as "departmentId",
        COALESCE(d.dept_name, e.department, '') as "department", 
        e.role, 
        e.role_code as "roleCode",
        e.base_salary as "baseSalary",
        COALESCE(e.hourly_wage, 0)::numeric as "hourlyWage",
        COALESCE(e.meal_allowance, 200000)::numeric as "mealAllowance",
        COALESCE(e.vehicle_allowance, 0)::numeric as "vehicleAllowance",
        COALESCE(e.ins_national_pension, TRUE) as "insNationalPension",
        COALESCE(e.ins_health_insurance, TRUE) as "insHealthInsurance",
        COALESCE(e.ins_employment_insurance, TRUE) as "insEmploymentInsurance",
        COALESCE(e.ins_industrial_accident, TRUE) as "insIndustrialAccident",
        COALESCE(e.service_contract_amount, 0)::numeric as "serviceContractAmount",
        e.salary_bank_name as "salaryBankName",
        e.salary_account_no as "salaryAccountNo",
        e.salary_account_holder as "salaryAccountHolder",
        e.resident_reg_no as "residentRegNo",
        e.email, 
        e.phone, 
        e.birth_date::text as "birthDate",
        e.address,
        e.join_date::text as "joinDate",
        e.leave_date::text as "leaveDate",
        e.employment_status as "employmentStatus",
        COALESCE(e.employment_type, 'MONTHLY') as "employmentType",
        COALESCE(e.contract_pay_basis, 'CALENDAR_PRORATA') as "contractPayBasis",
        COALESCE(e.contract_pay_note, '') as "contractPayNote",
        e.profile_image_url as "profileImageUrl",
        e.annual_leave_grant as "grantDays",
        COALESCE(SUM(CASE WHEN l.status = 'APPROVED' AND EXTRACT(YEAR FROM l.start_date) = EXTRACT(YEAR FROM CURRENT_DATE) THEN l.deducted_days ELSE 0 END), 0) as "usedDays",
        (e.annual_leave_grant - COALESCE(SUM(CASE WHEN l.status = 'APPROVED' AND EXTRACT(YEAR FROM l.start_date) = EXTRACT(YEAR FROM CURRENT_DATE) THEN l.deducted_days ELSE 0 END), 0)) as "remainDays",
        COALESCE(COUNT(CASE WHEN l.status = 'APPROVED' AND EXTRACT(YEAR FROM l.start_date) = EXTRACT(YEAR FROM CURRENT_DATE) AND COALESCE(l.deducted_days, 0) = 0 THEN 1 END), 0)::int as "nonDeductedCount",
        e.must_change_password as "mustChangePassword",
        e.created_at as "createdAt",
        e.updated_at as "updatedAt"
      FROM erp_employees e
      LEFT JOIN erp_departments d ON e.department_id = d.id
      LEFT JOIN erp_leave_requests l ON e.id = l.employee_id
      GROUP BY e.id, d.dept_name
      ORDER BY e.id ASC
    `;

    const [result, permRes] = await Promise.all([
      pool.query(query),
      includePii && !isPrivilegedRole && session.roleCode
        ? pool.query(
            `SELECT 1 FROM erp_role_permissions
             WHERE role_code = $1
               AND menu_key IN ('employees', 'organization', 'employment_contracts', 'payroll')
               AND can_view = true
             LIMIT 1`,
            [session.roleCode]
          )
        : Promise.resolve({ rows: [] as any[] }),
    ]);

    const canReadAllPii = isPrivilegedRole || (includePii && permRes.rows.length > 0);
    const targetYear = new Date().getFullYear();

    for (const row of result.rows) {
      const ent = calculateAnnualLeaveEntitlement(row.joinDate, targetYear);
      const currentGrant = Number(row.grantDays ?? 15);
      // 0년차(당해 입사자)의 부여 연차가 기본값(15일 또는 11일) 그대로 남아있는 경우 비례 산출값으로 자동 보정 및 DB 동기화
      if (ent.tenureYears === 0 && (currentGrant === 15 || currentGrant === 11)) {
        const used = Number(row.usedDays || 0);
        row.grantDays = ent.grantDays;
        row.remainDays = ent.grantDays - used;
        await pool.query(
          "UPDATE erp_employees SET annual_leave_grant = $1, updated_at = NOW() WHERE id = $2",
          [ent.grantDays, row.id]
        );
      }
    }

    if (includePii && canReadAllPii) {
      await logSecurityAuditEvent({
        eventType: "PII_READ",
        actorId: session.uid,
        actorLoginId: session.loginId,
        actorName: session.name,
        targetResource: "/api/erp/employees",
        ipAddress: getClientIpFromRequest(request),
        userAgent: request.headers.get("user-agent") || "",
        detail: { count: result.rows.length },
      });
    }

    const employees = result.rows.map((row: any) => {
      const isSelf = Number(row.id) === session.uid;
      const revealRowPii = includePii && (canReadAllPii || isSelf);
      const plainAcct = decryptPii(row.salaryAccountNo);
      const plainRrn = decryptPii(row.residentRegNo);

      return {
        ...row,
        salaryAccountNo: revealRowPii ? plainAcct : maskBankAccount(plainAcct),
        residentRegNo: revealRowPii ? plainRrn : maskResidentRegNo(plainRrn),
        baseSalary: canReadAllPii || isSelf ? row.baseSalary : 0,
        hourlyWage: canReadAllPii || isSelf ? row.hourlyWage : 0,
        mealAllowance: canReadAllPii || isSelf ? row.mealAllowance : 0,
        vehicleAllowance: canReadAllPii || isSelf ? row.vehicleAllowance : 0,
        serviceContractAmount: canReadAllPii || isSelf ? row.serviceContractAmount : 0,
        status: normalizeStatusToEbro(row.employmentStatus, row.leaveDate),
        employmentStatus: normalizeStatusToDb(row.employmentStatus, row.leaveDate),
      };
    });

    return NextResponse.json({ success: true, employees });
  } catch (error: any) {
    console.error("GET Employees Error:", error);
    return NextResponse.json(
      { error: "사원 목록 조회 실패: " + error.message },
      { status: 500 }
    );
  }
}

// POST: Create a new employee account (Supports eBro ERP Unassigned Pool creation: departmentId = null)
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      employeeNo,
      loginId,
      passwordHash,
      name,
      position,
      duty,
      tierLevel,
      tier_level,
      departmentId,
      department,
      role,
      roleCode,
      email,
      phone,
      birthDate,
      address,
      baseSalary,
      hourlyWage,
      mealAllowance,
      vehicleAllowance,
      insNationalPension,
      insHealthInsurance,
      insEmploymentInsurance,
      insIndustrialAccident,
      salaryBankName,
      salaryAccountNo,
      salaryAccountHolder,
      residentRegNo,
      joinDate,
      leaveDate,
      grantDays,
      status,
      employmentStatus,
      employmentType,
      contractPayBasis,
      contractPayNote,
      profileImageUrl,
    } = body;

    if (!name || !String(name).trim()) {
      return NextResponse.json(
        { error: "임직원 성명을 입력해 주십시오." },
        { status: 400 }
      );
    }

    const tsSuffix = String(Date.now()).slice(-6);
    const cleanNo = (employeeNo && String(employeeNo).trim()) || `DR-${tsSuffix}`;
    const cleanId = (loginId && String(loginId).trim().toLowerCase()) || `user_${tsSuffix}`;
    const resolvedJoinDate = joinDate || new Date().toISOString().split("T")[0];
    const autoEntitlement = calculateAnnualLeaveEntitlement(resolvedJoinDate);
    const parsedGrant =
      grantDays !== undefined && grantDays !== null && grantDays !== ""
        ? parseFloat(grantDays)
        : autoEntitlement.grantDays;
    const parsedDeptId =
      departmentId !== undefined && departmentId !== null && departmentId !== "" && !isNaN(Number(departmentId))
        ? Number(departmentId)
        : null;

    let resolvedDeptName = department !== undefined ? String(department).trim() : "";
    if (parsedDeptId) {
      const { data: deptRow } = await supabaseErp
        .from("erp_departments")
        .select("dept_name")
        .eq("id", parsedDeptId)
        .single();
      if (deptRow?.dept_name) {
        resolvedDeptName = deptRow.dept_name;
      }
    }

    const effTier = tier_level !== undefined ? Number(tier_level) : tierLevel !== undefined ? Number(tierLevel) : 0;
    const dbStatus = normalizeStatusToDb(status || employmentStatus || "ACTIVE");
    const rawPwd =
      passwordHash && String(passwordHash).trim() && passwordHash !== "__HASHED__"
        ? String(passwordHash).trim()
        : "1111";
    const pwdToSave = hashPassword(rawPwd);

    const { data, error } = await supabaseErp
      .from("erp_employees")
      .insert({
        employee_no: cleanNo,
        login_id: cleanId,
        password_hash: pwdToSave,
        name: String(name).trim(),
        position: position ?? "사원",
        duty: duty ?? "",
        tier_level: isNaN(effTier) ? 0 : effTier,
        department_id: parsedDeptId,
        department: resolvedDeptName,
        role: role || "USER",
        role_code: roleCode || (role === "ADMIN" ? "ADMIN" : role === "MANAGER" ? "MANAGER" : "EMPLOYEE"),
        base_salary: baseSalary !== undefined ? parseFloat(String(baseSalary).replace(/,/g, "")) || 0 : 3500000,
        hourly_wage:
          hourlyWage !== undefined && hourlyWage !== null && hourlyWage !== ""
            ? Math.round(Number(String(hourlyWage).replace(/,/g, "")) || 0)
            : 0,
        meal_allowance: mealAllowance !== undefined ? parseFloat(mealAllowance) || 0 : 200000,
        vehicle_allowance: vehicleAllowance !== undefined ? parseFloat(vehicleAllowance) || 0 : 0,
        ins_national_pension: insNationalPension !== undefined ? Boolean(insNationalPension) : true,
        ins_health_insurance: insHealthInsurance !== undefined ? Boolean(insHealthInsurance) : true,
        ins_employment_insurance: insEmploymentInsurance !== undefined ? Boolean(insEmploymentInsurance) : true,
        ins_industrial_accident: insIndustrialAccident !== undefined ? Boolean(insIndustrialAccident) : true,
        salary_bank_name: salaryBankName ? String(salaryBankName).trim() : null,
        salary_account_no: salaryAccountNo ? encryptPii(String(salaryAccountNo).trim()) : null,
        salary_account_holder: salaryAccountHolder ? String(salaryAccountHolder).trim() : null,
        resident_reg_no: residentRegNo ? encryptPii(String(residentRegNo).trim()) : null,
        email: email ? String(email).trim() : null,
        phone: phone ? String(phone).trim() : null,
        birth_date: birthDate || null,
        address: address || null,
        join_date: joinDate || new Date().toISOString().split("T")[0],
        leave_date: leaveDate || null,
        employment_status: dbStatus,
        employment_type: normalizeEmploymentType(employmentType),
        contract_pay_basis: normalizeContractPayBasis(contractPayBasis),
        contract_pay_note: contractPayNote ? String(contractPayNote).trim() : null,
        profile_image_url: profileImageUrl || null,
        annual_leave_grant: isNaN(parsedGrant) ? 15.0 : parsedGrant,
        must_change_password: true,
      })
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "이미 존재하는 사번 또는 로그인 아이디입니다." },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const { password_hash: _ph, salary_account_no: _san, resident_reg_no: _rrn, ...safeData } = data;
    return NextResponse.json({
      success: true,
      employee: {
        ...safeData,
        id: data.id,
        employeeNo: data.employee_no,
        loginId: data.login_id,
        departmentId: data.department_id ? String(data.department_id) : null,
        department: data.department || "",
        tier_level: data.tier_level ?? 0,
        tierLevel: data.tier_level ?? 0,
        status: normalizeStatusToEbro(data.employment_status),
        employmentStatus: normalizeStatusToDb(data.employment_status),
        employmentType: normalizeEmploymentType(data.employment_type),
        contractPayBasis: normalizeContractPayBasis(data.contract_pay_basis),
        contractPayNote: data.contract_pay_note || "",
        baseSalary: Number(data.base_salary ?? 3500000),
        hourlyWage: Number(data.hourly_wage ?? 0),
        mealAllowance: Number(data.meal_allowance ?? 200000),
        vehicleAllowance: Number(data.vehicle_allowance ?? 0),
        insNationalPension: data.ins_national_pension ?? true,
        insHealthInsurance: data.ins_health_insurance ?? true,
        insEmploymentInsurance: data.ins_employment_insurance ?? true,
        insIndustrialAccident: data.ins_industrial_accident ?? true,
        salaryBankName: data.salary_bank_name || "",
        salaryAccountNo: decryptPii(data.salary_account_no) || "",
        salaryAccountHolder: data.salary_account_holder || "",
        residentRegNo: decryptPii(data.resident_reg_no) || "",
        profileImageUrl: data.profile_image_url || undefined,
      },
    });
  } catch (error: any) {
    console.error("POST Employee Error:", error);
    return NextResponse.json(
      { error: "사원 등록 처리 실패: " + error.message },
      { status: 500 }
    );
  }
}

// PUT: Update employee details, department assignment (including Unassigned Pool null), or employment status
export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const {
      id,
      loginId,
      passwordHash,
      name,
      position,
      duty,
      tierLevel,
      tier_level,
      departmentId,
      department,
      role,
      roleCode,
      email,
      phone,
      birthDate,
      joinDate,
      address,
      baseSalary,
      hourlyWage,
      mealAllowance,
      vehicleAllowance,
      insNationalPension,
      insHealthInsurance,
      insEmploymentInsurance,
      insIndustrialAccident,
      salaryBankName,
      salaryAccountNo,
      salaryAccountHolder,
      residentRegNo,
      status,
      employmentStatus,
      employmentType: putEmploymentType,
      contractPayBasis: putContractPayBasis,
      contractPayNote: putContractPayNote,
      leaveDate,
      grantDays,
      profileImageUrl,
    } = body;

    if (!id) {
      return NextResponse.json({ error: "사원 ID가 누락되었습니다." }, { status: 400 });
    }

    const updatePayload: any = {
      updated_at: new Date().toISOString(),
    };
    if (name !== undefined && String(name).trim()) updatePayload.name = String(name).trim();
    if (loginId !== undefined && String(loginId).trim()) updatePayload.login_id = String(loginId).trim().toLowerCase();
    if (passwordHash && String(passwordHash).trim() && !String(passwordHash).startsWith("__HASHED__")) {
      updatePayload.password_hash = hashPassword(String(passwordHash).trim());
    }
    if (position !== undefined) updatePayload.position = position;
    if (duty !== undefined) updatePayload.duty = duty;
    if (tier_level !== undefined) updatePayload.tier_level = parseInt(tier_level);
    else if (tierLevel !== undefined) updatePayload.tier_level = parseInt(tierLevel);

    if (departmentId !== undefined) {
      const parsedDeptId =
        departmentId !== null && departmentId !== "" && !isNaN(Number(departmentId))
          ? Number(departmentId)
          : null;
      updatePayload.department_id = parsedDeptId;
      if (parsedDeptId === null) {
        updatePayload.department = "";
      } else {
        const { data: deptRow } = await supabaseErp
          .from("erp_departments")
          .select("dept_name")
          .eq("id", parsedDeptId)
          .single();
        if (deptRow?.dept_name) {
          updatePayload.department = deptRow.dept_name;
        } else if (department !== undefined) {
          updatePayload.department = department;
        }
      }
    } else if (department !== undefined) {
      updatePayload.department = department;
    }

    if (role !== undefined) updatePayload.role = role;
    if (roleCode !== undefined) updatePayload.role_code = roleCode;
    if (email !== undefined) updatePayload.email = email || null;
    if (phone !== undefined) updatePayload.phone = phone || null;
    if (birthDate !== undefined) updatePayload.birth_date = birthDate || null;
    if (joinDate !== undefined) {
      const cleanJoinDate = joinDate || new Date().toISOString().split("T")[0];
      updatePayload.join_date = cleanJoinDate;
      if (grantDays === undefined) {
        updatePayload.annual_leave_grant = calculateAnnualLeaveEntitlement(cleanJoinDate).grantDays;
      }
    }
    if (address !== undefined) updatePayload.address = address || null;
    if (baseSalary !== undefined) updatePayload.base_salary = parseFloat(String(baseSalary).replace(/,/g, "")) || 0;
    if (hourlyWage !== undefined && hourlyWage !== null) {
      const parsedHw = Number(String(hourlyWage).replace(/,/g, ""));
      updatePayload.hourly_wage = isNaN(parsedHw) ? 0 : Math.round(parsedHw);
    }
    if (mealAllowance !== undefined) updatePayload.meal_allowance = parseFloat(mealAllowance) || 0;
    if (vehicleAllowance !== undefined) updatePayload.vehicle_allowance = parseFloat(vehicleAllowance) || 0;
    if (insNationalPension !== undefined) updatePayload.ins_national_pension = Boolean(insNationalPension);
    if (insHealthInsurance !== undefined) updatePayload.ins_health_insurance = Boolean(insHealthInsurance);
    if (insEmploymentInsurance !== undefined) updatePayload.ins_employment_insurance = Boolean(insEmploymentInsurance);
    if (insIndustrialAccident !== undefined) updatePayload.ins_industrial_accident = Boolean(insIndustrialAccident);
    if (salaryBankName !== undefined) updatePayload.salary_bank_name = salaryBankName ? String(salaryBankName).trim() : null;
    if (salaryAccountNo !== undefined) {
      const rawAcc = String(salaryAccountNo).trim();
      if (!rawAcc) {
        updatePayload.salary_account_no = null;
      } else if (!rawAcc.includes("****")) {
        updatePayload.salary_account_no = encryptPii(rawAcc);
      }
    }
    if (salaryAccountHolder !== undefined) updatePayload.salary_account_holder = salaryAccountHolder ? String(salaryAccountHolder).trim() : null;
    if (residentRegNo !== undefined) {
      const rawRrn = String(residentRegNo).trim();
      if (!rawRrn) {
        updatePayload.resident_reg_no = null;
      } else if (!rawRrn.includes("****")) {
        updatePayload.resident_reg_no = encryptPii(rawRrn);
      }
    }
    if (status !== undefined || employmentStatus !== undefined) {
      updatePayload.employment_status = normalizeStatusToDb(status ?? employmentStatus);
    }
    if (putEmploymentType !== undefined) {
      updatePayload.employment_type = normalizeEmploymentType(putEmploymentType);
    }
    if (putContractPayBasis !== undefined) {
      updatePayload.contract_pay_basis = normalizeContractPayBasis(putContractPayBasis);
    }
    if (putContractPayNote !== undefined) {
      updatePayload.contract_pay_note = putContractPayNote ? String(putContractPayNote).trim() : null;
    }
    if (leaveDate !== undefined) updatePayload.leave_date = leaveDate || null;
    if (grantDays !== undefined) updatePayload.annual_leave_grant = parseFloat(grantDays);
    if (profileImageUrl !== undefined) updatePayload.profile_image_url = profileImageUrl || null;

    const { data, error } = await supabaseErp
      .from("erp_employees")
      .update(updatePayload)
      .eq("id", Number(id))
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const { password_hash: _ph, salary_account_no: _san, resident_reg_no: _rrn, ...safeData } = data;
    return NextResponse.json({
      success: true,
      employee: {
        ...safeData,
        id: data.id,
        employeeNo: data.employee_no,
        loginId: data.login_id,
        departmentId: data.department_id ? String(data.department_id) : null,
        department: data.department || "",
        tier_level: data.tier_level ?? 0,
        tierLevel: data.tier_level ?? 0,
        status: normalizeStatusToEbro(data.employment_status),
        employmentStatus: normalizeStatusToDb(data.employment_status),
        employmentType: normalizeEmploymentType(data.employment_type),
        contractPayBasis: normalizeContractPayBasis(data.contract_pay_basis),
        contractPayNote: data.contract_pay_note || "",
        baseSalary: Number(data.base_salary ?? 3500000),
        hourlyWage: Number(data.hourly_wage ?? 0),
        mealAllowance: Number(data.meal_allowance ?? 200000),
        vehicleAllowance: Number(data.vehicle_allowance ?? 0),
        insNationalPension: data.ins_national_pension ?? true,
        insHealthInsurance: data.ins_health_insurance ?? true,
        insEmploymentInsurance: data.ins_employment_insurance ?? true,
        insIndustrialAccident: data.ins_industrial_accident ?? true,
        salaryBankName: data.salary_bank_name || "",
        salaryAccountNo: decryptPii(data.salary_account_no) || "",
        salaryAccountHolder: data.salary_account_holder || "",
        residentRegNo: decryptPii(data.resident_reg_no) || "",
        profileImageUrl: data.profile_image_url || undefined,
      },
    });
  } catch (error: any) {
    console.error("PUT Employee Error:", error);
    return NextResponse.json({ error: "사원 정보 수정 실패: " + error.message }, { status: 500 });
  }
}

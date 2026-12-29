import { NextResponse } from "next/server";
import {
  ensureHrStandaloneSchema,
  HR_WORKPLACE_ROOT_CODE,
} from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import { hashPassword } from "@/lib/piiCrypto";
import { getKstTodayYmd } from "@/lib/hrStandaloneDomain";
import {
  importHrEmployeesForCompany,
  type HrEmployeeImportRow,
} from "@/lib/hrEmployeeImportService";
import type {
  HrEmploymentStatus,
  HrEmploymentType,
  HrRoleCode,
  HrWageType,
} from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

const VALID_ROLES = new Set<HrRoleCode>(["ADMIN", "MANAGER", "EMPLOYEE"]);
const VALID_EMP_STATUSES = new Set<HrEmploymentStatus>([
  "ACTIVE",
  "LEAVE",
  "RESIGNED",
]);
const VALID_EMP_TYPES = new Set<HrEmploymentType>([
  "REGULAR",
  "CONTRACT",
  "PART_TIME",
  "SHORT_TIME",
  "DAILY",
]);
const VALID_WAGE_TYPES = new Set<HrWageType>([
  "MONTHLY",
  "HOURLY",
  "DAILY",
  "COMPREHENSIVE",
]);

export async function POST(req: Request) {
  try {
    await ensureHrStandaloneSchema();

    const session = await getHrSessionFromRequest(req);
    if (!session) {
      return NextResponse.json(
        { success: false, error: "로그인이 필요합니다." },
        { status: 401 }
      );
    }

    const pool = getErpPool();
    const meRes = await pool.query<{ role_code: string }>(
      `SELECT role_code FROM hr_sa_employees WHERE id = $1 AND employment_status <> 'RESIGNED' LIMIT 1`,
      [session.uid]
    );
    const meRole = String(
      meRes.rows[0]?.role_code || ""
    ).toUpperCase() as HrRoleCode;
    if (meRole !== "ADMIN" && meRole !== "MANAGER") {
      return NextResponse.json(
        { success: false, error: "조직 및 인사카드 관리는 관리자 권한이 필요합니다." },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "").toUpperCase();

    if (action === "SAVE_COMPANY") {
      const id = Number(body.id ?? body.companyId ?? 0);
      const name = String(body.name || "").trim();
      const code = String(body.code || "").trim().toUpperCase();
      const companyType =
        String(body.companyType || "SUBSIDIARY").toUpperCase() === "HQ"
          ? "HQ"
          : "SUBSIDIARY";
      const parentCompanyId =
        body.parentCompanyId !== null &&
        body.parentCompanyId !== undefined &&
        String(body.parentCompanyId) !== "" &&
        Number(body.parentCompanyId) > 0
          ? Number(body.parentCompanyId)
          : null;
      const bizRegNo = String(body.bizRegNo || "").trim();
      const ceoName = String(body.ceoName || "").trim();
      const address = String(body.address || "").trim();
      const isActive = body.isActive !== undefined ? Boolean(body.isActive) : true;
      const sortOrder = Number.isFinite(Number(body.sortOrder))
        ? Math.round(Number(body.sortOrder))
        : 10;
      const hasCiField = Object.prototype.hasOwnProperty.call(body, "ciImageDataUrl");
      const ciImageDataUrl = hasCiField ? String(body.ciImageDataUrl || "").trim() : "";

      if (hasCiField && ciImageDataUrl) {
        if (!ciImageDataUrl.startsWith("data:image/")) {
          return NextResponse.json(
            { success: false, error: "CI 파일은 이미지(PNG·JPG·WebP·SVG) 형식만 등록할 수 있습니다." },
            { status: 400 }
          );
        }
        if (ciImageDataUrl.length > 2_800_000) {
          return NextResponse.json(
            { success: false, error: "CI 이미지 용량은 2MB 이하로 등록해 주세요." },
            { status: 400 }
          );
        }
      }

      if (!name || !code) {
        return NextResponse.json(
          { success: false, error: "회사명과 회사 코드를 입력해 주세요." },
          { status: 400 }
        );
      }

      const dupComp = await pool.query<{ id: number }>(
        `SELECT id FROM hr_sa_companies WHERE code = $1 AND ($2::int = 0 OR id <> $2) LIMIT 1`,
        [code, id]
      );
      if (dupComp.rows.length > 0) {
        return NextResponse.json(
          { success: false, error: "이미 등록된 회사 코드입니다." },
          { status: 409 }
        );
      }

      if (id > 0) {
        const upd = await pool.query<{ id: number }>(
          `UPDATE hr_sa_companies
           SET code = $2,
               name = $3,
               company_type = $4,
               parent_company_id = $5,
               biz_reg_no = $6,
               ceo_name = $7,
               address = $8,
               is_active = $9,
               sort_order = $10,
               ci_image_data_url = CASE WHEN $11::boolean THEN $12::text ELSE ci_image_data_url END
           WHERE id = $1
           RETURNING id`,
          [
            id,
            code,
            name,
            companyType,
            companyType === "HQ" ? null : parentCompanyId,
            bizRegNo,
            ceoName,
            address,
            isActive,
            sortOrder,
            hasCiField,
            ciImageDataUrl,
          ]
        );
        if ((upd.rowCount ?? 0) === 0) {
          return NextResponse.json(
            { success: false, error: "수정할 회사를 찾을 수 없습니다." },
            { status: 404 }
          );
        }
        return NextResponse.json({ success: true, id: Number(upd.rows[0].id) });
      }

      const ins = await pool.query<{ id: number }>(
        `INSERT INTO hr_sa_companies (
           code, name, company_type, parent_company_id, biz_reg_no, ceo_name, address, is_active, sort_order, ci_image_data_url
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`,
        [
          code,
          name,
          companyType,
          companyType === "HQ" ? null : parentCompanyId,
          bizRegNo,
          ceoName,
          address,
          isActive,
          sortOrder,
          ciImageDataUrl,
        ]
      );
      return NextResponse.json({ success: true, id: Number(ins.rows[0].id) });
    }

    if (action === "SAVE_COMPANY_CI") {
      const id = Number(body.id ?? body.companyId ?? 0);
      const ciImageDataUrl = String(body.ciImageDataUrl || "").trim();
      if (!id) {
        return NextResponse.json(
          { success: false, error: "CI를 저장할 회사를 선택해 주세요." },
          { status: 400 }
        );
      }
      if (ciImageDataUrl) {
        if (!ciImageDataUrl.startsWith("data:image/")) {
          return NextResponse.json(
            { success: false, error: "CI 파일은 이미지(PNG·JPG·WebP·SVG) 형식만 등록할 수 있습니다." },
            { status: 400 }
          );
        }
        if (ciImageDataUrl.length > 2_800_000) {
          return NextResponse.json(
            { success: false, error: "CI 이미지 용량은 2MB 이하로 등록해 주세요." },
            { status: 400 }
          );
        }
      }
      const upd = await pool.query<{ id: number }>(
        `UPDATE hr_sa_companies SET ci_image_data_url = $2 WHERE id = $1 RETURNING id`,
        [id, ciImageDataUrl]
      );
      if ((upd.rowCount ?? 0) === 0) {
        return NextResponse.json(
          { success: false, error: "대상 회사를 찾을 수 없습니다." },
          { status: 404 }
        );
      }
      return NextResponse.json({ success: true, id });
    }

    if (action === "DELETE_COMPANY") {
      const id = Number(body.id ?? body.companyId ?? 0);
      if (!id) {
        return NextResponse.json(
          { success: false, error: "삭제할 회사 ID가 필요합니다." },
          { status: 400 }
        );
      }
      const [empCnt, locCnt, deptCnt] = await Promise.all([
        pool.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM hr_sa_employees WHERE company_id = $1`,
          [id]
        ),
        pool.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM hr_sa_work_locations WHERE company_id = $1`,
          [id]
        ),
        pool.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM hr_sa_departments WHERE company_id = $1`,
          [id]
        ),
      ]);
      if (
        Number(empCnt.rows[0]?.cnt || 0) > 0 ||
        Number(locCnt.rows[0]?.cnt || 0) > 0 ||
        Number(deptCnt.rows[0]?.cnt || 0) > 0
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "소속 임직원, 사업장 또는 부서가 존재하는 회사는 삭제할 수 없습니다.",
          },
          { status: 400 }
        );
      }
      await pool.query(`DELETE FROM hr_sa_companies WHERE id = $1`, [id]);
      return NextResponse.json({ success: true });
    }

    if (action === "IMPORT_EMPLOYEES") {
      const companyId = Number(body.companyId || 0);
      const rows = Array.isArray(body.rows)
        ? (body.rows as HrEmployeeImportRow[])
        : [];
      if (!companyId || rows.length === 0) {
        return NextResponse.json(
          { success: false, error: "대상 회사와 업로드할 임직원 행 데이터가 필요합니다." },
          { status: 400 }
        );
      }
      const result = await importHrEmployeesForCompany(pool, companyId, rows);
      return NextResponse.json({ success: true, ...result });
    }

    if (action === "SAVE_DEPT") {
      const id = Number(body.id ?? body.departmentId ?? body.deptId ?? 0);
      const companyId =
        body.companyId !== null &&
        body.companyId !== undefined &&
        String(body.companyId) !== "" &&
        Number(body.companyId) > 0
          ? Number(body.companyId)
          : null;
      const permissionGroupId =
        body.permissionGroupId !== null &&
        body.permissionGroupId !== undefined &&
        String(body.permissionGroupId) !== "" &&
        Number(body.permissionGroupId) > 0
          ? Number(body.permissionGroupId)
          : null;
      const name = String(body.name || "").trim();
      const code = String(body.code || "").trim().toUpperCase();
      const parentId =
        body.parentId !== null &&
        body.parentId !== undefined &&
        String(body.parentId) !== "" &&
        Number(body.parentId) > 0
          ? Number(body.parentId)
          : null;
      const leaderEmployeeId =
        body.leaderEmployeeId !== null &&
        body.leaderEmployeeId !== undefined &&
        String(body.leaderEmployeeId) !== "" &&
        Number(body.leaderEmployeeId) > 0
          ? Number(body.leaderEmployeeId)
          : null;
      const sortOrder = Number.isFinite(Number(body.sortOrder))
        ? Math.round(Number(body.sortOrder))
        : 10;
      const attendanceMode =
        String(body.attendanceMode || "STANDARD").toUpperCase() === "WEEKLY_APPROVAL"
          ? "WEEKLY_APPROVAL"
          : "STANDARD";
      const address = String(body.address || "").trim();
      const rawLat =
        body.latitude !== null &&
        body.latitude !== undefined &&
        String(body.latitude).trim() !== ""
          ? Number(body.latitude)
          : null;
      const rawLng =
        body.longitude !== null &&
        body.longitude !== undefined &&
        String(body.longitude).trim() !== ""
          ? Number(body.longitude)
          : null;
      const latitude = rawLat !== null && Number.isFinite(rawLat) ? rawLat : null;
      const longitude = rawLng !== null && Number.isFinite(rawLng) ? rawLng : null;
      const radiusMeters = Number.isFinite(Number(body.radiusMeters))
        ? Math.max(10, Math.round(Number(body.radiusMeters)))
        : 30;
      const allowedIpsText = Array.isArray(body.allowedIps)
        ? body.allowedIps.map((s) => String(s).trim()).filter(Boolean).join(",")
        : typeof body.allowedIps === "string"
        ? body.allowedIps.split(",").map((s) => s.trim()).filter(Boolean).join(",")
        : "";
      const wifiSsidsText = Array.isArray(body.wifiSsids)
        ? body.wifiSsids.map((s) => String(s).trim()).filter(Boolean).join(",")
        : typeof body.wifiSsids === "string"
        ? body.wifiSsids.split(",").map((s) => s.trim()).filter(Boolean).join(",")
        : "";

      if (!name || !code) {
        return NextResponse.json(
          { success: false, error: "부서명과 부서 코드를 입력해 주세요." },
          { status: 400 }
        );
      }

      if (id > 0 && parentId === id) {
        return NextResponse.json(
          { success: false, error: "자기 자신을 상위 부서로 지정할 수 없습니다." },
          { status: 400 }
        );
      }

      const dupRes = await pool.query<{ id: number }>(
        `SELECT id FROM hr_sa_departments WHERE code = $1 AND ($2::int = 0 OR id <> $2) LIMIT 1`,
        [code, id]
      );
      if (dupRes.rows.length > 0) {
        return NextResponse.json(
          { success: false, error: "이미 등록된 부서 코드입니다." },
          { status: 409 }
        );
      }

      if (id > 0) {
        const upd = await pool.query<{ id: number }>(
          `UPDATE hr_sa_departments
           SET name = $2,
               code = $3,
               parent_id = $4,
               leader_employee_id = $5,
               sort_order = $6,
               company_id = COALESCE($7, company_id),
               address = $8,
               latitude = $9,
               longitude = $10,
               radius_meters = $11,
               allowed_ips = $12,
               wifi_ssids = $13,
               attendance_mode = $14
           WHERE id = $1
           RETURNING id`,
          [
            id,
            name,
            code,
            parentId,
            leaderEmployeeId,
            sortOrder,
            companyId,
            address,
            latitude,
            longitude,
            radiusMeters,
            allowedIpsText,
            wifiSsidsText,
            attendanceMode,
          ]
        );
        if ((upd.rowCount ?? 0) === 0) {
          return NextResponse.json(
            { success: false, error: "수정할 부서를 찾을 수 없습니다." },
            { status: 404 }
          );
        }
        return NextResponse.json({ success: true, id: Number(upd.rows[0].id) });
      }

      const ins = await pool.query<{ id: number }>(
        `INSERT INTO hr_sa_departments (
           company_id, name, code, parent_id, leader_employee_id, sort_order,
           address, latitude, longitude, radius_meters, allowed_ips, wifi_ssids, attendance_mode
         )
         VALUES (
           COALESCE($1, (SELECT id FROM hr_sa_companies WHERE code = 'ONEDATA' LIMIT 1)),
           $2, $3, $4, $5, $6,
           $7, $8, $9, $10, $11, $12, $13
         )
         RETURNING id`,
        [
          companyId,
          name,
          code,
          parentId,
          leaderEmployeeId,
          sortOrder,
          address,
          latitude,
          longitude,
          radiusMeters,
          allowedIpsText,
          wifiSsidsText,
          attendanceMode,
        ]
      );
      return NextResponse.json({ success: true, id: Number(ins.rows[0].id) });
    }

    if (action === "DELETE_DEPT") {
      const id = Number(body.id ?? body.departmentId ?? body.deptId ?? 0);
      if (!id) {
        return NextResponse.json(
          { success: false, error: "삭제할 부서 ID가 필요합니다." },
          { status: 400 }
        );
      }

      const linkedRes = await pool.query<{ work_location_id: number | null; code: string }>(
        `SELECT work_location_id, code FROM hr_sa_departments WHERE id = $1`,
        [id]
      );
      if (
        linkedRes.rows[0] &&
        (linkedRes.rows[0].work_location_id !== null ||
          linkedRes.rows[0].code === HR_WORKPLACE_ROOT_CODE)
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "근무지와 연동된 조직은 출퇴근 근무지 설정에서 삭제해 주세요.",
          },
          { status: 400 }
        );
      }

      const childRes = await pool.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM hr_sa_departments WHERE parent_id = $1`,
        [id]
      );
      if (Number(childRes.rows[0]?.cnt || 0) > 0) {
        return NextResponse.json(
          {
            success: false,
            error: "하위 부서가 존재하는 부서는 삭제할 수 없습니다.",
          },
          { status: 400 }
        );
      }

      const empCountRes = await pool.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM hr_sa_employees WHERE department_id = $1`,
        [id]
      );
      if (Number(empCountRes.rows[0]?.cnt || 0) > 0) {
        return NextResponse.json(
          {
            success: false,
            error: "소속 구성원이 존재하는 부서는 삭제할 수 없습니다.",
          },
          { status: 400 }
        );
      }

      await pool.query(`DELETE FROM hr_sa_departments WHERE id = $1`, [id]);
      return NextResponse.json({ success: true });
    }

    if (action === "SAVE_EMPLOYEE") {
      const id = Number(body.id ?? body.employeeId ?? 0);
      const companyId =
        body.companyId !== null &&
        body.companyId !== undefined &&
        String(body.companyId) !== "" &&
        Number(body.companyId) > 0
          ? Number(body.companyId)
          : null;
      const permissionGroupId =
        body.permissionGroupId !== null &&
        body.permissionGroupId !== undefined &&
        String(body.permissionGroupId) !== "" &&
        Number(body.permissionGroupId) > 0
          ? Number(body.permissionGroupId)
          : null;
      const employeeNo = String(body.employeeNo || "").trim();
      const loginId = String(body.loginId || "").trim();
      const rawPassword = String(body.password || "").trim();
      const name = String(body.name || "").trim();
      const departmentId =
        body.departmentId !== null &&
        body.departmentId !== undefined &&
        String(body.departmentId) !== "" &&
        Number(body.departmentId) > 0
          ? Number(body.departmentId)
          : null;
      const positionName = String(body.positionName || "사원").trim() || "사원";
      const dutyName = String(body.dutyName || "팀원").trim() || "팀원";

      const rawRole = String(body.roleCode || "EMPLOYEE").toUpperCase() as HrRoleCode;
      const roleCode: HrRoleCode = VALID_ROLES.has(rawRole) ? rawRole : "EMPLOYEE";

      const rawStatus = String(
        body.employmentStatus || "ACTIVE"
      ).toUpperCase() as HrEmploymentStatus;
      const employmentStatus: HrEmploymentStatus = VALID_EMP_STATUSES.has(rawStatus)
        ? rawStatus
        : "ACTIVE";

      let scheduleId =
        body.scheduleId !== null &&
        body.scheduleId !== undefined &&
        String(body.scheduleId) !== "" &&
        Number(body.scheduleId) > 0
          ? Number(body.scheduleId)
          : null;

      const email = String(body.email || "").trim();
      const phone = String(body.phone || "").trim();
      const officeExt = String(body.officeExt || "").trim();
      const hireDate = String(body.hireDate || "").trim() || getKstTodayYmd();
      const resignDate = String(body.resignDate || "").trim();
      const residentNoMasked =
        String(body.residentNoMasked || "").trim() || "900101-1******";
      const baseSalary = Math.max(0, Math.round(Number(body.baseSalary ?? 3500000)));
      const mealAllowance = Math.max(
        0,
        Math.round(Number(body.mealAllowance ?? 200000))
      );
      const positionAllowance = Math.max(
        0,
        Math.round(Number(body.positionAllowance ?? 0))
      );
      const bankName = String(body.bankName || "").trim() || "기업은행";
      const bankAccountMasked =
        String(body.bankAccountMasked || "").trim() || "010-******-01-011";
      const emergencyContact = String(body.emergencyContact || "").trim();
      const address = String(body.address || "").trim();
      const annualLeaveGranted = Math.max(
        0,
        Number(body.annualLeaveGranted ?? 15)
      );

      if (!employeeNo || !loginId || !name) {
        return NextResponse.json(
          {
            success: false,
            error: "사번, 로그인 아이디, 성명은 필수 입력 항목입니다.",
          },
          { status: 400 }
        );
      }

      const dupEmp = await pool.query<{ id: number }>(
        `SELECT id
         FROM hr_sa_employees
         WHERE (employee_no = $1 OR login_id = $2)
           AND ($3::int = 0 OR id <> $3)
         LIMIT 1`,
        [employeeNo, loginId, id]
      );
      if (dupEmp.rows.length > 0) {
        return NextResponse.json(
          {
            success: false,
            error: "이미 등록된 사번 또는 로그인 아이디입니다.",
          },
          { status: 409 }
        );
      }

      if (!scheduleId && body.scheduleId === undefined && id === 0) {
        const defSch = await pool.query<{ id: number }>(
          `SELECT id FROM hr_sa_work_schedules ORDER BY is_default DESC, id ASC LIMIT 1`
        );
        if (defSch.rows[0]) {
          scheduleId = Number(defSch.rows[0].id);
        }
      }

      let existingEmp: Record<string, unknown> | null = null;
      if (id > 0) {
        const exRes = await pool.query(
          `SELECT
             employment_type,
             wage_type,
             work_location_id,
             hourly_wage,
             daily_wage,
             contract_start_time,
             contract_end_time,
             contract_break_minutes,
             contract_daily_minutes,
             contract_weekly_hours,
             fixed_ot_hours,
             ot_approval_required
           FROM hr_sa_employees
           WHERE id = $1
           LIMIT 1`,
          [id]
        );
        if (exRes.rows.length === 0) {
          return NextResponse.json(
            { success: false, error: "수정할 구성원을 찾을 수 없습니다." },
            { status: 404 }
          );
        }
        existingEmp = exRes.rows[0];
      }

      const rawEmpType =
        body.employmentType !== undefined
          ? (String(body.employmentType || "").toUpperCase() as HrEmploymentType)
          : (String(existingEmp?.employment_type || "REGULAR").toUpperCase() as HrEmploymentType);
      const employmentType: HrEmploymentType = VALID_EMP_TYPES.has(rawEmpType)
        ? rawEmpType
        : "REGULAR";

      const rawWageType =
        body.wageType !== undefined
          ? (String(body.wageType || "").toUpperCase() as HrWageType)
          : (String(existingEmp?.wage_type || "MONTHLY").toUpperCase() as HrWageType);
      const wageType: HrWageType = VALID_WAGE_TYPES.has(rawWageType)
        ? rawWageType
        : "MONTHLY";

      const workLocationId =
        body.workLocationId !== undefined
          ? body.workLocationId !== null &&
            String(body.workLocationId) !== "" &&
            Number(body.workLocationId) > 0
            ? Number(body.workLocationId)
            : null
          : existingEmp && existingEmp.work_location_id !== null
          ? Number(existingEmp.work_location_id)
          : null;

      const hourlyWage =
        body.hourlyWage !== undefined
          ? Math.max(0, Math.round(Number(body.hourlyWage || 0)))
          : Number(existingEmp?.hourly_wage ?? 0);

      const dailyWage =
        body.dailyWage !== undefined
          ? Math.max(0, Math.round(Number(body.dailyWage || 0)))
          : Number(existingEmp?.daily_wage ?? 0);

      const contractStartTime =
        body.contractStartTime !== undefined
          ? String(body.contractStartTime || "").trim()
          : String(existingEmp?.contract_start_time || "");

      const contractEndTime =
        body.contractEndTime !== undefined
          ? String(body.contractEndTime || "").trim()
          : String(existingEmp?.contract_end_time || "");

      const contractBreakMinutes =
        body.contractBreakMinutes !== undefined
          ? body.contractBreakMinutes === null || String(body.contractBreakMinutes) === ""
            ? null
            : Math.max(0, Math.round(Number(body.contractBreakMinutes)))
          : existingEmp && existingEmp.contract_break_minutes !== null
          ? Number(existingEmp.contract_break_minutes)
          : null;

      const contractDailyMinutes =
        body.contractDailyMinutes !== undefined
          ? body.contractDailyMinutes === null ||
            String(body.contractDailyMinutes) === "" ||
            Number(body.contractDailyMinutes) <= 0
            ? null
            : Math.max(60, Math.round(Number(body.contractDailyMinutes)))
          : existingEmp && existingEmp.contract_daily_minutes !== null
          ? Number(existingEmp.contract_daily_minutes)
          : null;

      const contractWeeklyHours =
        body.contractWeeklyHours !== undefined
          ? body.contractWeeklyHours === null ||
            String(body.contractWeeklyHours) === "" ||
            Number(body.contractWeeklyHours) <= 0
            ? null
            : Math.max(1, Number(body.contractWeeklyHours))
          : existingEmp && existingEmp.contract_weekly_hours !== null
          ? Number(existingEmp.contract_weekly_hours)
          : null;

      const fixedOtHours =
        body.fixedOtHours !== undefined
          ? Math.max(0, Number(body.fixedOtHours || 0))
          : Number(existingEmp?.fixed_ot_hours ?? 0);

      const otApprovalRequired =
        body.otApprovalRequired !== undefined
          ? Boolean(body.otApprovalRequired)
          : existingEmp && existingEmp.ot_approval_required !== null
          ? Boolean(existingEmp.ot_approval_required)
          : true;

      const parsedWorkLocationIds: number[] = Array.isArray(body.workLocationIds)
        ? Array.from(
            new Set(
              body.workLocationIds
                .map((v) => Number(v))
                .filter((n) => Number.isInteger(n) && n > 0)
            )
          )
        : workLocationId
        ? [workLocationId]
        : [];
      const effectivePrimaryLocId = workLocationId ?? parsedWorkLocationIds[0] ?? null;
      const mergedWorkLocationIds = Array.from(
        new Set([
          ...(effectivePrimaryLocId ? [effectivePrimaryLocId] : []),
          ...parsedWorkLocationIds,
        ])
      );
      const workLocationIdsCsv = mergedWorkLocationIds.join(",");

      if (id > 0) {
        if (rawPassword) {
          const passwordHash = hashPassword(rawPassword);
          const upd = await pool.query<{ id: number }>(
            `UPDATE hr_sa_employees
             SET employee_no = $2,
                 login_id = $3,
                 password_hash = $4,
                 name = $5,
                 department_id = $6,
                 position_name = $7,
                 duty_name = $8,
                 role_code = $9,
                 employment_status = $10,
                 schedule_id = $11,
                 email = $12,
                 phone = $13,
                 office_ext = $14,
                 hire_date = $15,
                 resign_date = $16,
                 resident_no_masked = $17,
                 base_salary = $18,
                 meal_allowance = $19,
                 position_allowance = $20,
                 bank_name = $21,
                 bank_account_masked = $22,
                 emergency_contact = $23,
                 address = $24,
                 annual_leave_granted = $25,
                 employment_type = $26,
                 wage_type = $27,
                 work_location_id = $28,
                 hourly_wage = $29,
                 daily_wage = $30,
                 contract_start_time = $31,
                 contract_end_time = $32,
                 contract_break_minutes = $33,
                 contract_daily_minutes = $34,
                 contract_weekly_hours = $35,
                 fixed_ot_hours = $36,
                 ot_approval_required = $37
             WHERE id = $1
             RETURNING id`,
            [
              id,
              employeeNo,
              loginId,
              passwordHash,
              name,
              departmentId,
              positionName,
              dutyName,
              roleCode,
              employmentStatus,
              scheduleId,
              email,
              phone,
              officeExt,
              hireDate,
              resignDate,
              residentNoMasked,
              baseSalary,
              mealAllowance,
              positionAllowance,
              bankName,
              bankAccountMasked,
              emergencyContact,
              address,
              annualLeaveGranted,
              employmentType,
              wageType,
              workLocationId,
              hourlyWage,
              dailyWage,
              contractStartTime,
              contractEndTime,
              contractBreakMinutes,
              contractDailyMinutes,
              contractWeeklyHours,
              fixedOtHours,
              otApprovalRequired,
            ]
          );
          if ((upd.rowCount ?? 0) === 0) {
            return NextResponse.json(
              { success: false, error: "수정할 구성원을 찾을 수 없습니다." },
              { status: 404 }
            );
          }
          await pool.query(
            `UPDATE hr_sa_employees SET work_location_id = $2, work_location_ids = $3 WHERE id = $1`,
            [id, effectivePrimaryLocId, workLocationIdsCsv]
          );
          if (companyId) {
            await pool.query(
              `UPDATE hr_sa_employees SET company_id = $2 WHERE id = $1`,
              [id, companyId]
            );
          }
          if (permissionGroupId) {
            await pool.query(
              `UPDATE hr_sa_employees SET permission_group_id = $2 WHERE id = $1`,
              [id, permissionGroupId]
            );
          }
          return NextResponse.json({ success: true, id: Number(upd.rows[0].id) });
        }

        const updNoPwd = await pool.query<{ id: number }>(
          `UPDATE hr_sa_employees
           SET employee_no = $2,
               login_id = $3,
               name = $4,
               department_id = $5,
               position_name = $6,
               duty_name = $7,
               role_code = $8,
               employment_status = $9,
               schedule_id = $10,
               email = $11,
               phone = $12,
               office_ext = $13,
               hire_date = $14,
               resign_date = $15,
               resident_no_masked = $16,
               base_salary = $17,
               meal_allowance = $18,
               position_allowance = $19,
               bank_name = $20,
               bank_account_masked = $21,
               emergency_contact = $22,
               address = $23,
               annual_leave_granted = $24,
               employment_type = $25,
               wage_type = $26,
               work_location_id = $27,
               hourly_wage = $28,
               daily_wage = $29,
               contract_start_time = $30,
               contract_end_time = $31,
               contract_break_minutes = $32,
               contract_daily_minutes = $33,
               contract_weekly_hours = $34,
               fixed_ot_hours = $35,
               ot_approval_required = $36
           WHERE id = $1
           RETURNING id`,
          [
            id,
            employeeNo,
            loginId,
            name,
            departmentId,
            positionName,
            dutyName,
            roleCode,
            employmentStatus,
            scheduleId,
            email,
            phone,
            officeExt,
            hireDate,
            resignDate,
            residentNoMasked,
            baseSalary,
            mealAllowance,
            positionAllowance,
            bankName,
            bankAccountMasked,
            emergencyContact,
            address,
            annualLeaveGranted,
            employmentType,
            wageType,
            workLocationId,
            hourlyWage,
            dailyWage,
            contractStartTime,
            contractEndTime,
            contractBreakMinutes,
            contractDailyMinutes,
            contractWeeklyHours,
            fixedOtHours,
            otApprovalRequired,
          ]
        );
        if ((updNoPwd.rowCount ?? 0) === 0) {
          return NextResponse.json(
            { success: false, error: "수정할 구성원을 찾을 수 없습니다." },
            { status: 404 }
          );
        }
        await pool.query(
          `UPDATE hr_sa_employees SET work_location_id = $2, work_location_ids = $3 WHERE id = $1`,
          [id, effectivePrimaryLocId, workLocationIdsCsv]
        );
        if (companyId) {
          await pool.query(
            `UPDATE hr_sa_employees SET company_id = $2 WHERE id = $1`,
            [id, companyId]
          );
        }
        if (permissionGroupId) {
          await pool.query(
            `UPDATE hr_sa_employees SET permission_group_id = $2 WHERE id = $1`,
            [id, permissionGroupId]
          );
        }
        return NextResponse.json({
          success: true,
          id: Number(updNoPwd.rows[0].id),
        });
      }

      const passwordHash = hashPassword(rawPassword || "1111");
      const ins = await pool.query<{ id: number }>(
        `INSERT INTO hr_sa_employees (
           employee_no,
           login_id,
           password_hash,
           name,
           department_id,
           position_name,
           duty_name,
           role_code,
           employment_status,
           schedule_id,
           email,
           phone,
           office_ext,
           hire_date,
           resign_date,
           resident_no_masked,
           base_salary,
           meal_allowance,
           position_allowance,
           bank_name,
           bank_account_masked,
           emergency_contact,
           address,
           annual_leave_granted,
           employment_type,
           wage_type,
           work_location_id,
           hourly_wage,
           daily_wage,
           contract_start_time,
           contract_end_time,
           contract_break_minutes,
           contract_daily_minutes,
           contract_weekly_hours,
           fixed_ot_hours,
           ot_approval_required
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
           $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28,
           $29, $30, $31, $32, $33, $34, $35, $36
         )
         RETURNING id`,
        [
          employeeNo,
          loginId,
          passwordHash,
          name,
          departmentId,
          positionName,
          dutyName,
          roleCode,
          employmentStatus,
          scheduleId,
          email,
          phone,
          officeExt,
          hireDate,
          resignDate,
          residentNoMasked,
          baseSalary,
          mealAllowance,
          positionAllowance,
          bankName,
          bankAccountMasked,
          emergencyContact,
          address,
          annualLeaveGranted,
          employmentType,
          wageType,
          workLocationId,
          hourlyWage,
          dailyWage,
          contractStartTime,
          contractEndTime,
          contractBreakMinutes,
          contractDailyMinutes,
          contractWeeklyHours,
          fixedOtHours,
          otApprovalRequired,
        ]
      );

      const newEmpId = Number(ins.rows[0].id);
      await pool.query(
        `UPDATE hr_sa_employees SET work_location_id = $2, work_location_ids = $3 WHERE id = $1`,
        [newEmpId, effectivePrimaryLocId, workLocationIdsCsv]
      );
      if (companyId) {
        await pool.query(
          `UPDATE hr_sa_employees SET company_id = $2 WHERE id = $1`,
          [newEmpId, companyId]
        );
      } else {
        await pool.query(
          `UPDATE hr_sa_employees SET company_id = (SELECT id FROM hr_sa_companies WHERE code = 'ONEDATA' LIMIT 1) WHERE id = $1 AND company_id IS NULL`,
          [newEmpId]
        );
      }

      if (permissionGroupId) {
        await pool.query(
          `UPDATE hr_sa_employees SET permission_group_id = $2 WHERE id = $1`,
          [newEmpId, permissionGroupId]
        );
      }
      return NextResponse.json({ success: true, id: newEmpId });
    }

    if (action === "BULK_UPDATE_ANNUAL_LEAVE") {
      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (rawItems.length === 0) {
        return NextResponse.json(
          { success: false, error: "업데이트할 연차 데이터가 없습니다." },
          { status: 400 }
        );
      }

      const validItems: Array<{ employeeNo: string; days: number }> = [];
      for (const raw of rawItems) {
        if (!raw || typeof raw !== "object") continue;
        const rec = raw as Record<string, unknown>;
        const employeeNo = String(rec.employeeNo || "").trim();
        const days = Math.round(Number(rec.annualLeaveGranted) * 10) / 10;
        if (!employeeNo || !Number.isFinite(days) || days < 0 || days > 50) {
          return NextResponse.json(
            {
              success: false,
              error: `유효하지 않은 연차 값이 포함되어 있습니다 (${employeeNo || "사번누락"}).`,
            },
            { status: 400 }
          );
        }
        validItems.push({ employeeNo, days });
      }

      if (validItems.length === 0) {
        return NextResponse.json(
          { success: false, error: "반영할 유효한 임직원 연차 항목이 없습니다." },
          { status: 400 }
        );
      }

      let updatedCount = 0;
      const notFoundEmployeeNos: string[] = [];

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        for (const item of validItems) {
          const upd = await client.query(
            `UPDATE hr_sa_employees
             SET annual_leave_granted = $2
             WHERE employee_no = $1 AND employment_status <> 'RESIGNED'
             RETURNING id`,
            [item.employeeNo, item.days]
          );
          if ((upd.rowCount ?? 0) > 0) {
            updatedCount += 1;
          } else {
            notFoundEmployeeNos.push(item.employeeNo);
          }
        }
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }

      return NextResponse.json({
        success: true,
        updatedCount,
        notFoundEmployeeNos,
      });
    }

    // 조직별 단일 결재권자 지정 (조직당 결재권자 1명 원칙)
    if (
      action === "SET_DEPARTMENT_APPROVER" ||
      action === "SET_DEPARTMENT_APPROVERS_BATCH"
    ) {
      const rawItems =
        action === "SET_DEPARTMENT_APPROVER"
          ? [
              {
                departmentId: Number(body.departmentId || 0),
                approverEmployeeId:
                  body.approverEmployeeId !== null &&
                  body.approverEmployeeId !== undefined &&
                  String(body.approverEmployeeId) !== "" &&
                  Number(body.approverEmployeeId) > 0
                    ? Number(body.approverEmployeeId)
                    : null,
              },
            ]
          : Array.isArray(body.items)
          ? body.items.map((item) => {
              const rec = (item || {}) as Record<string, unknown>;
              const rawApr = rec.approverEmployeeId;
              return {
                departmentId: Number(rec.departmentId || 0),
                approverEmployeeId:
                  rawApr !== null &&
                  rawApr !== undefined &&
                  String(rawApr) !== "" &&
                  Number(rawApr) > 0
                    ? Number(rawApr)
                    : null,
              };
            })
          : [];

      const validItems = rawItems.filter(
        (i) => Number.isInteger(i.departmentId) && i.departmentId > 0
      );
      if (validItems.length === 0) {
        return NextResponse.json(
          { success: false, error: "결재자를 지정할 대상 조직을 선택해 주세요." },
          { status: 400 }
        );
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        let updatedCount = 0;
        let promotedRoleCount = 0;

        for (const item of validItems) {
          if (item.approverEmployeeId !== null) {
            const [deptRes, empRes] = await Promise.all([
              client.query<{ id: number; company_id: number | null; name: string }>(
                `SELECT id, company_id, name FROM hr_sa_departments WHERE id = $1::int LIMIT 1`,
                [item.departmentId]
              ),
              client.query<{
                id: number;
                name: string;
                company_id: number | null;
                department_id: number | null;
                role_code: string;
              }>(
                `SELECT id, name, company_id, department_id, role_code
                 FROM hr_sa_employees
                 WHERE id = $1::int AND employment_status <> 'RESIGNED'
                 LIMIT 1`,
                [item.approverEmployeeId]
              ),
            ]);
            const dept = deptRes.rows[0];
            const emp = empRes.rows[0];
            if (!dept) {
              await client.query("ROLLBACK");
              return NextResponse.json(
                {
                  success: false,
                  error: `대상 조직을 찾을 수 없습니다. (부서 ID #${item.departmentId})`,
                },
                { status: 404 }
              );
            }
            if (!emp) {
              await client.query("ROLLBACK");
              return NextResponse.json(
                {
                  success: false,
                  error: `지정한 결재권자를 찾을 수 없습니다. (직원 ID #${item.approverEmployeeId})`,
                },
                { status: 404 }
              );
            }
            if (
              Number(emp.department_id || 0) !== Number(dept.id) ||
              (dept.company_id !== null &&
                Number(emp.company_id || 0) !== Number(dept.company_id))
            ) {
              await client.query("ROLLBACK");
              return NextResponse.json(
                {
                  success: false,
                  error: `'${dept.name}' 결재권자는 해당 회사·부서 소속 직원 중에서만 지정할 수 있습니다. (${emp.name})`,
                },
                { status: 400 }
              );
            }
            // 일반 구성원이 조직 결재자로 지정되면 결재승인자(MANAGER) 권한 자동 부여
            if (String(emp.role_code || "").toUpperCase() === "EMPLOYEE") {
              await client.query(
                `UPDATE hr_sa_employees
                 SET role_code = 'MANAGER'
                 WHERE id = $1::int`,
                [item.approverEmployeeId]
              );
              promotedRoleCount += 1;
            }
          }

          const upd = await client.query(
            `UPDATE hr_sa_departments
             SET leader_employee_id = $2::int
             WHERE id = $1::int`,
            [item.departmentId, item.approverEmployeeId]
          );
          if ((upd.rowCount ?? 0) > 0) {
            updatedCount += 1;
          }
        }

        await client.query("COMMIT");

        return NextResponse.json({
          success: true,
          updatedCount,
          promotedRoleCount,
        });
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }
    }

    if (
      action === "SET_DEPARTMENT_ATTENDANCE_MODE" ||
      action === "SET_DEPARTMENT_ATTENDANCE_MODES_BATCH"
    ) {
      const rawItems: Array<{ departmentId: number; attendanceMode: string }> =
        action === "SET_DEPARTMENT_ATTENDANCE_MODE"
          ? [
              {
                departmentId: Number(body.departmentId || 0),
                attendanceMode:
                  String(body.attendanceMode || "STANDARD").toUpperCase() ===
                  "WEEKLY_APPROVAL"
                    ? "WEEKLY_APPROVAL"
                    : "STANDARD",
              },
            ]
          : Array.isArray(body.items)
          ? body.items.map((item) => {
              const rec = (item || {}) as Record<string, unknown>;
              return {
                departmentId: Number(rec.departmentId || 0),
                attendanceMode:
                  String(rec.attendanceMode || "STANDARD").toUpperCase() ===
                  "WEEKLY_APPROVAL"
                    ? "WEEKLY_APPROVAL"
                    : "STANDARD",
              };
            })
          : [];

      const validItems = rawItems.filter(
        (i) => Number.isInteger(i.departmentId) && i.departmentId > 0
      );
      if (validItems.length === 0) {
        return NextResponse.json(
          { success: false, error: "근태 확정 방식을 변경할 대상 조직을 선택해 주세요." },
          { status: 400 }
        );
      }

      let updatedCount = 0;
      for (const item of validItems) {
        const upd = await pool.query(
          `UPDATE hr_sa_departments
           SET attendance_mode = $2::text
           WHERE id = $1::int`,
          [item.departmentId, item.attendanceMode]
        );
        if ((upd.rowCount ?? 0) > 0) updatedCount += 1;
      }

      return NextResponse.json({
        success: true,
        updatedCount,
      });
    }

    return NextResponse.json(
      { success: false, error: "지원하지 않는 요청 구분입니다." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/hr/organization]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "조직 및 인사카드 저장 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

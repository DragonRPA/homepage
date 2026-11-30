export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getErpPool } from "@/lib/supabaseErp";
import { requireMenuPermission } from "@/lib/erpRbacGuard";
import { ensureEmployeeEmploymentColumns } from "@/lib/erpEmployeeSchema";
import { ensureExpenseSchema } from "@/lib/erpExpenseSchema";
import { ensurePayrollSettlementSchema } from "@/lib/erpPayrollSettlementSchema";
import {
  calculateAnnualLeaveEntitlement,
  calculateServiceEmployeeMonthlyProRata,
  normalizeContractPayBasis,
  normalizeEmploymentType,
} from "@/lib/erpHrLaborDomain";
import type {
  PayrollSettlementItem,
  PayrollSettlementNoteBlock,
} from "@/lib/erpPayrollSettlementExcel";

function cleanDisplayName(rawName: string | null | undefined, position?: string | null): string {
  const s = String(rawName || "").trim();
  if (String(position || "").includes("대표") || s.endsWith("대표이사")) {
    return s.replace(/\s*대표이사$/, "").trim();
  }
  return s;
}

function isCeoRow(row: any): boolean {
  return (
    String(row.position || "").includes("대표") ||
    String(row.employee_no || "").trim() === "EMP001"
  );
}

function buildSortWeight(row: any): number {
  if (isCeoRow(row)) return 0;
  if (String(row.department || "").trim() === "외주") return 2;
  return 1;
}

function formatLeaveCountText(days: number): string {
  const rounded = Math.round(days * 10) / 10;
  const numStr = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return `${numStr} 개`;
}

export async function GET(request: Request) {
  try {
    const guard = await requireMenuPermission(
      request,
      ["payroll", "PAYROLL", "PAYROLL_SETTLEMENT"],
      "view"
    );
    if (!guard.authorized) return guard.response!;

    const { searchParams } = new URL(request.url);
    const defaultYm = new Date().toISOString().slice(0, 7);
    const yearMonth = (searchParams.get("yearMonth") || defaultYm).trim().slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(yearMonth)) {
      return NextResponse.json(
        { success: false, error: "귀속연월(YYYY-MM) 형식이 올바르지 않습니다." },
        { status: 400 }
      );
    }
    const recalc = searchParams.get("recalc") === "1";

    const [targetYear, targetMon] = yearMonth.split("-").map(Number);
    const monthStart = `${yearMonth}-01`;
    const lastDay = new Date(Date.UTC(targetYear, targetMon, 0)).getUTCDate();
    const monthEnd = `${yearMonth}-${String(lastDay).padStart(2, "0")}`;
    const prevYear = targetYear - 1;

    const pool = getErpPool();
    await Promise.all([
      ensurePayrollSettlementSchema(pool),
      ensureEmployeeEmploymentColumns(pool),
      ensureExpenseSchema(pool),
    ]);

    const [
      savedRes,
      latestCfgRes,
      historyRes,
      empRes,
      otRes,
      expRes,
      leaveRes,
      payrollRes,
    ] = await Promise.all([
      pool.query(
        `SELECT year_month, status, items, extra_notes,
                folder_subpath_template, file_name_template, create_month_subfolder,
                last_generated_path, last_generated_at, sent_at, updated_at
         FROM erp_payroll_settlements
         WHERE year_month = $1
         LIMIT 1`,
        [yearMonth]
      ),
      pool.query(
        `SELECT folder_subpath_template, file_name_template, create_month_subfolder
         FROM erp_payroll_settlements
         ORDER BY updated_at DESC
         LIMIT 1`
      ),
      pool.query(
        `SELECT year_month AS "yearMonth", status,
                last_generated_path AS "lastGeneratedPath",
                last_generated_at AS "lastGeneratedAt"
         FROM erp_payroll_settlements
         ORDER BY year_month DESC
         LIMIT 24`
      ),
      pool.query(
        `SELECT id, employee_no, name, department, position, duty,
                employment_status,
                COALESCE(employment_type, 'MONTHLY') AS employment_type,
                COALESCE(contract_pay_basis, 'CALENDAR_PRORATA') AS contract_pay_basis,
                COALESCE(contract_pay_note, '') AS contract_pay_note,
                to_char(join_date, 'YYYY-MM-DD') AS join_date,
                to_char(leave_date, 'YYYY-MM-DD') AS leave_date,
                COALESCE(base_salary, 0)::numeric AS base_salary,
                COALESCE(hourly_wage, 0)::numeric AS hourly_wage,
                COALESCE(meal_allowance, 0)::numeric AS meal_allowance,
                COALESCE(vehicle_allowance, 0)::numeric AS vehicle_allowance,
                COALESCE(annual_leave_grant, 15)::numeric AS annual_leave_grant
         FROM erp_employees
         WHERE (
           (join_date IS NULL OR join_date::date <= $2::date)
           AND (leave_date IS NULL OR leave_date::date >= $1::date)
         )
         OR position ILIKE '%대표%'
         OR employee_no = 'EMP001'
         ORDER BY id ASC`,
        [monthStart, monthEnd]
      ),
      pool.query(
        `SELECT employee_id,
                SUM(CASE WHEN status = 'APPROVED' THEN COALESCE(ot_hours, 0) ELSE 0 END)::numeric AS approved_hours,
                SUM(CASE WHEN status = 'APPROVED' THEN COALESCE(ot_pay, 0) ELSE 0 END)::bigint AS approved_pay,
                COUNT(*) FILTER (WHERE status = 'PENDING')::int AS pending_count,
                SUM(CASE WHEN status = 'PENDING' THEN COALESCE(ot_hours, 0) ELSE 0 END)::numeric AS pending_hours
         FROM erp_overtimes
         WHERE ot_date >= $1::date AND ot_date <= $2::date
           AND status IN ('APPROVED', 'PENDING')
         GROUP BY employee_id`,
        [monthStart, monthEnd]
      ),
      pool.query(
        `SELECT employee_id,
                SUM(CASE WHEN status = 'APPROVED' THEN COALESCE(amount, 0) ELSE 0 END)::numeric AS approved_amount,
                COUNT(*) FILTER (WHERE status = 'APPROVED')::int AS approved_count,
                COUNT(*) FILTER (WHERE status = 'PENDING')::int AS pending_count,
                SUM(CASE WHEN status = 'PENDING' THEN COALESCE(amount, 0) ELSE 0 END)::numeric AS pending_amount
         FROM erp_expense_receipts
         WHERE year_month = $1
           AND status IN ('APPROVED', 'PENDING')
         GROUP BY employee_id`,
        [yearMonth]
      ),
      pool.query(
        `SELECT employee_id,
                EXTRACT(YEAR FROM start_date)::int AS yr,
                SUM(COALESCE(deducted_days, 0))::numeric AS used_days
         FROM erp_leave_requests
         WHERE status = 'APPROVED'
           AND EXTRACT(YEAR FROM start_date)::int IN ($1, $2)
         GROUP BY employee_id, EXTRACT(YEAR FROM start_date)::int`,
        [prevYear, targetYear]
      ),
      pool.query(
        `SELECT employee_id,
                COALESCE(base_salary, 0)::numeric AS base_salary,
                COALESCE(meal_allowance, 0)::numeric AS meal_allowance,
                COALESCE(vehicle_allowance, 0)::numeric AS vehicle_allowance,
                COALESCE(ot_pay, 0)::numeric AS ot_pay,
                COALESCE(annual_leave_allowance, 0)::numeric AS annual_leave_allowance,
                COALESCE(bonus, 0)::numeric AS bonus,
                COALESCE(personal_expense_amount, 0)::numeric AS personal_expense_amount
         FROM erp_payroll_records
         WHERE year_month = $1`,
        [yearMonth]
      ),
    ]);

    const otByEmp = new Map<
      number,
      { approvedHours: number; approvedPay: number; pendingCount: number; pendingHours: number }
    >();
    let totalPendingOtCount = 0;
    for (const r of otRes.rows) {
      const pCnt = Number(r.pending_count || 0);
      totalPendingOtCount += pCnt;
      otByEmp.set(Number(r.employee_id), {
        approvedHours: Number(r.approved_hours || 0),
        approvedPay: Math.round(Number(r.approved_pay || 0)),
        pendingCount: pCnt,
        pendingHours: Number(r.pending_hours || 0),
      });
    }

    const expByEmp = new Map<
      number,
      { approvedAmount: number; approvedCount: number; pendingCount: number; pendingAmount: number }
    >();
    let totalPendingExpenseCount = 0;
    for (const r of expRes.rows) {
      const pCnt = Number(r.pending_count || 0);
      totalPendingExpenseCount += pCnt;
      expByEmp.set(Number(r.employee_id), {
        approvedAmount: Math.round(Number(r.approved_amount || 0)),
        approvedCount: Number(r.approved_count || 0),
        pendingCount: pCnt,
        pendingAmount: Math.round(Number(r.pending_amount || 0)),
      });
    }

    const leaveUsedByEmpYear = new Map<string, number>();
    for (const r of leaveRes.rows) {
      leaveUsedByEmpYear.set(`${r.employee_id}_${r.yr}`, Number(r.used_days || 0));
    }

    const payrollRecByEmp = new Map<number, any>();
    for (const r of payrollRes.rows) {
      payrollRecByEmp.set(Number(r.employee_id), r);
    }

    const sortedEmps = [...empRes.rows].sort((a, b) => {
      const wa = buildSortWeight(a);
      const wb = buildSortWeight(b);
      if (wa !== wb) return wa - wb;
      const ja = String(a.join_date || "9999-99-99");
      const jb = String(b.join_date || "9999-99-99");
      if (ja !== jb) return ja.localeCompare(jb);
      return Number(a.id) - Number(b.id);
    });

    const computedItems: PayrollSettlementItem[] = [];
    const computedNotes: PayrollSettlementNoteBlock[] = [];
    const useHistoricalPayrollSeed = !recalc && payrollRecByEmp.size > 0;

    for (const emp of sortedEmps) {
      const empId = Number(emp.id);
      const ceo = isCeoRow(emp);
      const dispName = cleanDisplayName(emp.name, emp.position);
      const empType = normalizeEmploymentType(emp.employment_type);
      const payBasis = normalizeContractPayBasis(emp.contract_pay_basis);
      const masterBaseSalary = Math.round(Number(emp.base_salary || 0));
      const masterMealAllowance = Math.round(Number(emp.meal_allowance || 0));
      const masterVehicleAllowance = Math.round(Number(emp.vehicle_allowance || 0));
      const hourlyWage = Math.round(Number(emp.hourly_wage || 0));
      const joinDate = ceo ? "" : emp.join_date ? String(emp.join_date).slice(0, 10) : "";
      const leaveDate = ceo ? "" : emp.leave_date ? String(emp.leave_date).slice(0, 10) : "";

      const baseCalc = calculateServiceEmployeeMonthlyProRata(
        masterBaseSalary,
        yearMonth,
        joinDate || null,
        leaveDate || null,
        !ceo,
        true,
        {
          employmentType: empType,
          contractPayBasis: payBasis,
          contractPayNote: emp.contract_pay_note || "",
        }
      );
      const mealCalc = calculateServiceEmployeeMonthlyProRata(
        masterMealAllowance,
        yearMonth,
        joinDate || null,
        leaveDate || null,
        !ceo,
        true,
        {
          employmentType: empType,
          contractPayBasis: payBasis,
          contractPayNote: emp.contract_pay_note || "",
        }
      );
      const vehicleCalc = calculateServiceEmployeeMonthlyProRata(
        masterVehicleAllowance,
        yearMonth,
        joinDate || null,
        leaveDate || null,
        !ceo,
        true,
        {
          employmentType: empType,
          contractPayBasis: payBasis,
          contractPayNote: emp.contract_pay_note || "",
        }
      );

      const otInfo = otByEmp.get(empId) || {
        approvedHours: 0,
        approvedPay: 0,
        pendingCount: 0,
        pendingHours: 0,
      };
      const expInfo = expByEmp.get(empId) || {
        approvedAmount: 0,
        approvedCount: 0,
        pendingCount: 0,
        pendingAmount: 0,
      };

      const otPayComputed =
        otInfo.approvedPay > 0
          ? otInfo.approvedPay
          : otInfo.approvedHours > 0 && hourlyWage > 0
          ? Math.round(hourlyWage * 1.5 * otInfo.approvedHours)
          : 0;

      const hist = useHistoricalPayrollSeed ? payrollRecByEmp.get(empId) : null;
      const baseSalary = hist ? Math.round(Number(hist.base_salary || 0)) : baseCalc.effectiveAmount;
      const mealAllowance = hist
        ? Math.round(Number(hist.meal_allowance || 0))
        : mealCalc.effectiveAmount;
      const vehicleAllowance = hist
        ? Math.round(Number(hist.vehicle_allowance || 0))
        : vehicleCalc.effectiveAmount;
      const otPay = hist ? Math.round(Number(hist.ot_pay || 0)) : otPayComputed;
      const annualLeaveAllowance = hist
        ? Math.round(Number(hist.annual_leave_allowance || 0))
        : 0;
      const bonus = hist ? Math.round(Number(hist.bonus || 0)) : 0;
      const personalExpense = hist
        ? Math.round(Number(hist.personal_expense_amount || 0))
        : expInfo.approvedAmount;

      const remarkParts: string[] = [];
      if (joinDate && joinDate >= monthStart && joinDate <= monthEnd) {
        remarkParts.push(`당월 입사(${joinDate})`);
      }
      if (leaveDate && leaveDate >= monthStart && leaveDate <= monthEnd) {
        remarkParts.push(`당월 퇴사(${leaveDate})`);
      }
      if (otInfo.pendingCount > 0) {
        remarkParts.push(`OT 미결재 ${otInfo.pendingCount}건`);
      }
      if (expInfo.pendingCount > 0) {
        remarkParts.push(`개인경비 미결재 ${expInfo.pendingCount}건`);
      }

      computedItems.push({
        id: `emp-${empId}`,
        employeeId: empId,
        employeeNo: String(emp.employee_no || ""),
        name: dispName,
        department: String(emp.department || ""),
        position: String(emp.position || ""),
        employmentType: empType,
        contractPayBasis: payBasis,
        isIncluded: true,
        baseSalary,
        masterBaseSalary,
        hourlyWage,
        mealAllowance,
        otHours: otInfo.approvedHours,
        otPay,
        annualLeaveAllowance,
        bonus,
        personalExpense,
        vehicleAllowance,
        joinDate,
        leaveDate,
        proRataBadge: ceo ? "대표이사" : baseCalc.shortBadge,
        proRataFormula: ceo ? "대표이사 고정급" : baseCalc.formulaExpression,
        remark: remarkParts.join(" · "),
      });

      // 당월 퇴사자 또는 중도입퇴사 일할 대상자 하단 안내 블록 자동 구성
      const resignedThisMonth = Boolean(
        leaveDate && leaveDate >= monthStart && leaveDate <= monthEnd
      );
      if (resignedThisMonth) {
        const joinedPrevYear = Boolean(joinDate && Number(joinDate.slice(0, 4)) <= prevYear);
        const curGrant = calculateAnnualLeaveEntitlement(joinDate, targetYear).grantDays;
        const curUsed = leaveUsedByEmpYear.get(`${empId}_${targetYear}`) || 0;
        const curRemain = Math.max(0, curGrant - curUsed);

        if (joinedPrevYear) {
          const prevGrant = calculateAnnualLeaveEntitlement(joinDate, prevYear).grantDays;
          const prevUsed = leaveUsedByEmpYear.get(`${empId}_${prevYear}`) || 0;
          const prevRemain = Math.max(0, prevGrant - prevUsed);
          computedNotes.push({
            id: `note-leave-${empId}`,
            kind: "UNUSED_LEAVE",
            title: `${dispName} 미사용 연차`,
            col1Header: String(prevYear),
            col2Header: String(targetYear),
            col1Value: formatLeaveCountText(prevRemain),
            col2Value: formatLeaveCountText(curRemain),
          });
        } else if (baseCalc.isProRated) {
          computedNotes.push({
            id: `note-prorata-${empId}`,
            kind: "MEMO",
            title: `${dispName} 중도입퇴사 일할내역`,
            freeText: `${joinDate || "-"} ~ ${leaveDate || "-"} (${baseCalc.detailSummary}) · 기본급 ${baseSalary.toLocaleString()}원`,
          });
        } else if (curRemain > 0) {
          computedNotes.push({
            id: `note-leave-${empId}`,
            kind: "UNUSED_LEAVE",
            title: `${dispName} 미사용 연차`,
            col1Header: String(targetYear),
            col2Header: "비고",
            col1Value: formatLeaveCountText(curRemain),
            col2Value: "퇴사 정산",
          });
        }
      } else if (!ceo && baseCalc.isProRated && !baseCalc.isAfterLeft && !baseCalc.isNotYetJoined) {
        computedNotes.push({
          id: `note-prorata-${empId}`,
          kind: "MEMO",
          title: `${dispName} 중도입사 일할내역`,
          freeText: `${joinDate || "-"} ~ 재직 (${baseCalc.detailSummary}) · 기본급 ${baseSalary.toLocaleString()}원`,
        });
      }
    }

    const savedRow = savedRes.rows[0] || null;
    const latestCfg = latestCfgRes.rows[0] || null;

    const folderSubpathTemplate =
      savedRow?.folder_subpath_template ||
      latestCfg?.folder_subpath_template ||
      "지급내역/{yyyy}";
    const fileNameTemplate =
      savedRow?.file_name_template || latestCfg?.file_name_template || "{yymm}.xlsx";
    const createMonthSubfolder =
      savedRow?.create_month_subfolder !== undefined
        ? Boolean(savedRow.create_month_subfolder)
        : latestCfg?.create_month_subfolder !== undefined
        ? Boolean(latestCfg.create_month_subfolder)
        : true;

    const useSavedItems = !recalc && Boolean(savedRow);
    const items: PayrollSettlementItem[] = useSavedItems
      ? Array.isArray(savedRow.items)
        ? savedRow.items
        : []
      : computedItems;
    const extraNotes: PayrollSettlementNoteBlock[] = useSavedItems
      ? Array.isArray(savedRow.extra_notes)
        ? savedRow.extra_notes
        : []
      : computedNotes;

    // 저장된 정산본과 현재 승인된 OT/개인경비 간 차이 감지
    let otDiffCount = 0;
    let expenseDiffCount = 0;
    if (useSavedItems) {
      const compByEmpId = new Map<number, PayrollSettlementItem>();
      computedItems.forEach((c) => {
        if (c.employeeId) compByEmpId.set(c.employeeId, c);
      });
      for (const sItem of items) {
        if (!sItem.employeeId) continue;
        const comp = compByEmpId.get(Number(sItem.employeeId));
        if (!comp) continue;
        if (Math.round(Number(sItem.otPay || 0)) !== comp.otPay) otDiffCount += 1;
        if (Math.round(Number(sItem.personalExpense || 0)) !== comp.personalExpense) {
          expenseDiffCount += 1;
        }
      }
    }

    return NextResponse.json({
      success: true,
      settlement: {
        yearMonth,
        status: savedRow?.status || (payrollRecByEmp.size > 0 && !recalc ? "CONFIRMED" : "DRAFT"),
        isSaved: Boolean(savedRow),
        items,
        extraNotes,
        folderSubpathTemplate,
        fileNameTemplate,
        createMonthSubfolder,
        lastGeneratedPath: savedRow?.last_generated_path || null,
        lastGeneratedAt: savedRow?.last_generated_at || null,
        sentAt: savedRow?.sent_at || null,
        updatedAt: savedRow?.updated_at || null,
      },
      alerts: {
        pendingOtCount: totalPendingOtCount,
        pendingExpenseCount: totalPendingExpenseCount,
        otDiffCount,
        expenseDiffCount,
        hasLiveDiff: otDiffCount > 0 || expenseDiffCount > 0,
      },
      recentMonths: historyRes.rows,
    });
  } catch (error: any) {
    console.error("GET Payroll Settlement Error:", error);
    return NextResponse.json(
      { success: false, error: "급여 정산관리 조회 실패: " + error.message },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const guard = await requireMenuPermission(
      request,
      ["payroll", "PAYROLL", "PAYROLL_SETTLEMENT"],
      "save"
    );
    if (!guard.authorized) return guard.response!;

    const body = await request.json();
    const yearMonth = String(body.yearMonth || "").trim().slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(yearMonth)) {
      return NextResponse.json(
        { success: false, error: "귀속연월(YYYY-MM)은 필수입니다." },
        { status: 400 }
      );
    }

    const status = ["DRAFT", "SENT", "CONFIRMED"].includes(String(body.status || "").toUpperCase())
      ? String(body.status).toUpperCase()
      : "DRAFT";
    const items = Array.isArray(body.items) ? body.items : [];
    const extraNotes = Array.isArray(body.extraNotes) ? body.extraNotes : [];
    const folderSubpathTemplate = String(
      body.folderSubpathTemplate || "지급내역/{yyyy}"
    ).trim();
    const fileNameTemplate = String(body.fileNameTemplate || "{yymm}.xlsx").trim();
    const createMonthSubfolder =
      body.createMonthSubfolder !== undefined ? Boolean(body.createMonthSubfolder) : true;
    const markGenerated = Boolean(body.markGenerated);
    const lastGeneratedPath = body.lastGeneratedPath
      ? String(body.lastGeneratedPath).trim()
      : null;
    const markSent = status === "SENT" || Boolean(body.markSent);

    const pool = getErpPool();
    await ensurePayrollSettlementSchema(pool);

    const res = await pool.query(
      `INSERT INTO erp_payroll_settlements (
        year_month, status, items, extra_notes,
        folder_subpath_template, file_name_template, create_month_subfolder,
        last_generated_path, last_generated_at, sent_at, created_at, updated_at
      ) VALUES (
        $1, $2, $3::jsonb, $4::jsonb,
        $5, $6, $7,
        $8,
        CASE WHEN $9 THEN NOW() ELSE NULL END,
        CASE WHEN $10 THEN NOW() ELSE NULL END,
        NOW(), NOW()
      )
      ON CONFLICT (year_month)
      DO UPDATE SET
        status = EXCLUDED.status,
        items = EXCLUDED.items,
        extra_notes = EXCLUDED.extra_notes,
        folder_subpath_template = EXCLUDED.folder_subpath_template,
        file_name_template = EXCLUDED.file_name_template,
        create_month_subfolder = EXCLUDED.create_month_subfolder,
        last_generated_path = COALESCE(EXCLUDED.last_generated_path, erp_payroll_settlements.last_generated_path),
        last_generated_at = CASE WHEN $9 THEN NOW() ELSE erp_payroll_settlements.last_generated_at END,
        sent_at = CASE WHEN $10 THEN NOW() ELSE erp_payroll_settlements.sent_at END,
        updated_at = NOW()
      RETURNING
        year_month AS "yearMonth",
        status,
        items,
        extra_notes AS "extraNotes",
        folder_subpath_template AS "folderSubpathTemplate",
        file_name_template AS "fileNameTemplate",
        create_month_subfolder AS "createMonthSubfolder",
        last_generated_path AS "lastGeneratedPath",
        last_generated_at AS "lastGeneratedAt",
        sent_at AS "sentAt",
        updated_at AS "updatedAt"`,
      [
        yearMonth,
        status,
        JSON.stringify(items),
        JSON.stringify(extraNotes),
        folderSubpathTemplate,
        fileNameTemplate,
        createMonthSubfolder,
        lastGeneratedPath,
        markGenerated,
        markSent,
      ]
    );

    return NextResponse.json({
      success: true,
      settlement: res.rows[0],
      message: `${yearMonth} 급여 정산내역이 저장되었습니다.`,
    });
  } catch (error: any) {
    console.error("POST Payroll Settlement Error:", error);
    return NextResponse.json(
      { success: false, error: "급여 정산내역 저장 실패: " + error.message },
      { status: 500 }
    );
  }
}

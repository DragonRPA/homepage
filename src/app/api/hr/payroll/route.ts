import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import {
  calculateStatutoryPayroll,
  resolveEffectiveWorkRule,
} from "@/lib/hrStandaloneDomain";
import type {
  HrPayrollStatus,
  HrRoleCode,
  HrWageType,
} from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

function resolveRuleFromJoinedRow(r: Record<string, unknown>) {
  return resolveEffectiveWorkRule({
    employmentType: String(r.employment_type || "REGULAR"),
    contractStartTime: String(r.contract_start_time || ""),
    contractEndTime: String(r.contract_end_time || ""),
    contractBreakMinutes:
      r.contract_break_minutes !== null && r.contract_break_minutes !== undefined
        ? Number(r.contract_break_minutes)
        : null,
    contractDailyMinutes:
      r.contract_daily_minutes !== null && r.contract_daily_minutes !== undefined
        ? Number(r.contract_daily_minutes)
        : null,
    contractWeeklyHours:
      r.contract_weekly_hours !== null && r.contract_weekly_hours !== undefined
        ? Number(r.contract_weekly_hours)
        : null,
    otApprovalRequired:
      r.ot_approval_required !== null && r.ot_approval_required !== undefined
        ? Boolean(r.ot_approval_required)
        : null,
    schedule: r.sch_name
      ? {
          name: String(r.sch_name),
          startTime: String(r.sch_start_time || "09:00"),
          endTime: String(r.sch_end_time || "18:00"),
          breakMinutes: Number(r.sch_break_minutes ?? 60),
          workDays: String(r.sch_work_days || "월,화,수,목,금"),
          weeklyHours: Number(r.sch_weekly_hours || 40),
        }
      : null,
    location: r.loc_name
      ? {
          name: String(r.loc_name),
          openTime: String(r.loc_open_time || "09:00"),
          closeTime: String(r.loc_close_time || "18:00"),
          defaultBreakMinutes: Number(r.loc_default_break_minutes ?? 60),
          workDays: String(r.loc_work_days || "월,화,수,목,금"),
        }
      : null,
    policy: r.pol_name
      ? {
          name: String(r.pol_name),
          dailyMinutes: Number(r.pol_daily_minutes || 480),
          weeklyHours: Number(r.pol_weekly_hours || 40),
          breakMinutes: Number(r.pol_break_minutes ?? 60),
          overtimeMultiplier: Number(r.pol_overtime_multiplier || 1.5),
          nightMultiplier: Number(r.pol_night_multiplier || 0.5),
          holidayMultiplier: Number(r.pol_holiday_multiplier || 1.5),
          weeklyHolidayPayYn: Boolean(r.pol_weekly_holiday_pay_yn),
          otApprovalRequired: Boolean(r.pol_ot_approval_required),
        }
      : null,
  });
}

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
      `SELECT role_code
       FROM hr_sa_employees
       WHERE id = $1 AND employment_status <> 'RESIGNED'
       LIMIT 1`,
      [session.uid]
    );
    const meRole = String(
      meRes.rows[0]?.role_code || ""
    ).toUpperCase() as HrRoleCode;
    if (meRole !== "ADMIN" && meRole !== "MANAGER") {
      return NextResponse.json(
        { success: false, error: "급여 정산 관리는 관리자 권한이 필요합니다." },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "").toUpperCase();

    if (action === "CALCULATE_MONTH") {
      const yearMonth = String(body.yearMonth || "").trim();
      if (!/^\d{4}-\d{2}$/.test(yearMonth)) {
        return NextResponse.json(
          { success: false, error: "정산 대상 연월(YYYY-MM)을 확인해 주세요." },
          { status: 400 }
        );
      }

      const [empRes, attRes, existingPayRes] = await Promise.all([
        pool.query<Record<string, unknown>>(
          `SELECT
             e.id,
             e.employment_type,
             e.wage_type,
             e.base_salary::text,
             e.hourly_wage::text,
             e.daily_wage::text,
             e.meal_allowance::text,
             e.position_allowance::text,
             e.contract_start_time,
             e.contract_end_time,
             e.contract_break_minutes,
             e.contract_daily_minutes,
             e.contract_weekly_hours,
             e.fixed_ot_hours::text,
             e.ot_approval_required,
             s.name AS sch_name,
             s.start_time AS sch_start_time,
             s.end_time AS sch_end_time,
             s.break_minutes AS sch_break_minutes,
             s.work_days AS sch_work_days,
             s.weekly_hours AS sch_weekly_hours,
             l.name AS loc_name,
             l.open_time AS loc_open_time,
             l.close_time AS loc_close_time,
             l.default_break_minutes AS loc_default_break_minutes,
             l.work_days AS loc_work_days,
             p.name AS pol_name,
             p.daily_minutes AS pol_daily_minutes,
             p.weekly_hours AS pol_weekly_hours,
             p.break_minutes AS pol_break_minutes,
             p.overtime_multiplier AS pol_overtime_multiplier,
             p.night_multiplier AS pol_night_multiplier,
             p.holiday_multiplier AS pol_holiday_multiplier,
             p.weekly_holiday_pay_yn AS pol_weekly_holiday_pay_yn,
             p.ot_approval_required AS pol_ot_approval_required
           FROM hr_sa_employees e
           LEFT JOIN hr_sa_departments d ON d.id = e.department_id
           LEFT JOIN hr_sa_work_schedules s ON s.id = e.schedule_id
           LEFT JOIN hr_sa_work_locations l ON l.id = COALESCE(e.work_location_id, d.work_location_id)
           LEFT JOIN hr_sa_employment_policies p ON p.employment_type = e.employment_type
           WHERE e.employment_status <> 'RESIGNED' OR e.resign_date LIKE $1
           ORDER BY e.id ASC`,
          [`${yearMonth}%`]
        ),
        pool.query<{
          employee_id: number;
          att_days: string;
          regular_work_minutes: string;
          approved_ot_minutes: string;
          approved_night_minutes: string;
          pending_ot_minutes: string;
        }>(
          `SELECT
             employee_id,
             COUNT(*)::text AS att_days,
             COALESCE(SUM(LEAST(work_minutes, GREATEST(60, scheduled_minutes))), 0)::text AS regular_work_minutes,
             COALESCE(SUM(CASE WHEN overtime_status = 'APPROVED' THEN approved_overtime_minutes ELSE 0 END), 0)::text AS approved_ot_minutes,
             COALESCE(SUM(CASE WHEN overtime_status = 'APPROVED' THEN approved_night_minutes ELSE 0 END), 0)::text AS approved_night_minutes,
             COALESCE(SUM(CASE WHEN overtime_status = 'PENDING' THEN overtime_minutes ELSE 0 END), 0)::text AS pending_ot_minutes
           FROM hr_sa_attendance_logs
           WHERE work_date LIKE $1 AND clock_in_at IS NOT NULL
           GROUP BY employee_id`,
          [`${yearMonth}%`]
        ),
        pool.query<{
          employee_id: number;
          unpaid_deduct_days: string;
          other_allowance: string;
          other_deduction: string;
          note: string;
        }>(
          `SELECT
             employee_id,
             unpaid_deduct_days::text,
             other_allowance::text,
             other_deduction::text,
             note
           FROM hr_sa_payrolls
           WHERE year_month = $1`,
          [yearMonth]
        ),
      ]);

      const attMap = new Map<
        number,
        {
          days: number;
          regularWorkMinutes: number;
          approvedOtMinutes: number;
          approvedNightMinutes: number;
          pendingOtMinutes: number;
        }
      >();
      for (const r of attRes.rows) {
        attMap.set(Number(r.employee_id), {
          days: Number(r.att_days || 0),
          regularWorkMinutes: Number(r.regular_work_minutes || 0),
          approvedOtMinutes: Number(r.approved_ot_minutes || 0),
          approvedNightMinutes: Number(r.approved_night_minutes || 0),
          pendingOtMinutes: Number(r.pending_ot_minutes || 0),
        });
      }

      const existingMap = new Map<
        number,
        {
          unpaidDays: number;
          otherAllowance: number;
          otherDeduction: number;
          note: string;
        }
      >();
      for (const r of existingPayRes.rows) {
        existingMap.set(Number(r.employee_id), {
          unpaidDays: Number(r.unpaid_deduct_days || 0),
          otherAllowance: Number(r.other_allowance || 0),
          otherDeduction: Number(r.other_deduction || 0),
          note: String(r.note || ""),
        });
      }

      let calculatedCount = 0;
      for (const emp of empRes.rows) {
        const empId = Number(emp.id);
        const wageType = String(emp.wage_type || "MONTHLY").toUpperCase() as HrWageType;
        const baseSalary = Number(emp.base_salary || 0);
        const hourlyWage = Number(emp.hourly_wage || 0);
        const dailyWage = Number(emp.daily_wage || 0);
        const mealAllowance = Number(emp.meal_allowance || 0);
        const positionAllowance = Number(emp.position_allowance || 0);
        const fixedOtHours = Math.max(0, Number(emp.fixed_ot_hours || 0));
        const rule = resolveRuleFromJoinedRow(emp);

        const attInfo = attMap.get(empId);
        const workDays =
          attInfo && attInfo.days > 0
            ? attInfo.days
            : wageType === "HOURLY" || wageType === "DAILY"
            ? 0
            : 21;
        const regularWorkHours = attInfo
          ? Math.round((attInfo.regularWorkMinutes / 60) * 10) / 10
          : 0;
        const overtimeHours = attInfo
          ? Math.round((attInfo.approvedOtMinutes / 60) * 10) / 10
          : 0;
        const nightHours = attInfo
          ? Math.round((attInfo.approvedNightMinutes / 60) * 10) / 10
          : 0;
        const pendingOvertimeHours = attInfo
          ? Math.round((attInfo.pendingOtMinutes / 60) * 10) / 10
          : 0;

        const prev = existingMap.get(empId);
        const unpaidDeductDays = prev ? prev.unpaidDays : 0;
        const extraOtherAllowance = prev
          ? Math.max(0, prev.otherAllowance - positionAllowance)
          : 0;
        const otherDeduction = prev ? prev.otherDeduction : 0;
        const note = prev ? prev.note : "";

        const calc = calculateStatutoryPayroll({
          wageType,
          baseSalary,
          hourlyWage,
          dailyWage,
          workDays,
          regularWorkHours,
          weeklyHours: rule.weeklyHours,
          dailyMinutes: rule.dailyMinutes,
          fixedOtHours,
          mealAllowance,
          positionAllowance,
          overtimeHours,
          nightHours,
          overtimeMultiplier: rule.overtimeMultiplier,
          nightMultiplier: rule.nightMultiplier,
          weeklyHolidayPayYn: rule.weeklyHolidayPayYn,
          unpaidDeductDays,
          otherAllowance: extraOtherAllowance,
          otherDeduction,
        });

        await pool.query(
          `INSERT INTO hr_sa_payrolls (
             year_month,
             employee_id,
             work_days,
             overtime_hours,
             night_hours,
             pending_overtime_hours,
             fixed_ot_hours,
             unpaid_deduct_days,
             base_pay,
             overtime_pay,
             meal_allowance,
             other_allowance,
             gross_pay,
             national_pension,
             health_insurance,
             long_term_care,
             employment_insurance,
             income_tax,
             local_income_tax,
             other_deduction,
             deduction_total,
             net_pay,
             status,
             note,
             updated_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
             $16, $17, $18, $19, $20, $21, $22, 'DRAFT', $23, NOW()
           )
           ON CONFLICT (year_month, employee_id) DO UPDATE SET
             work_days = EXCLUDED.work_days,
             overtime_hours = EXCLUDED.overtime_hours,
             night_hours = EXCLUDED.night_hours,
             pending_overtime_hours = EXCLUDED.pending_overtime_hours,
             fixed_ot_hours = EXCLUDED.fixed_ot_hours,
             unpaid_deduct_days = EXCLUDED.unpaid_deduct_days,
             base_pay = EXCLUDED.base_pay,
             overtime_pay = EXCLUDED.overtime_pay,
             meal_allowance = EXCLUDED.meal_allowance,
             other_allowance = EXCLUDED.other_allowance,
             gross_pay = EXCLUDED.gross_pay,
             national_pension = EXCLUDED.national_pension,
             health_insurance = EXCLUDED.health_insurance,
             long_term_care = EXCLUDED.long_term_care,
             employment_insurance = EXCLUDED.employment_insurance,
             income_tax = EXCLUDED.income_tax,
             local_income_tax = EXCLUDED.local_income_tax,
             other_deduction = EXCLUDED.other_deduction,
             deduction_total = EXCLUDED.deduction_total,
             net_pay = EXCLUDED.net_pay,
             status = 'DRAFT',
             updated_at = NOW()`,
          [
            yearMonth,
            empId,
            workDays,
            overtimeHours,
            nightHours,
            pendingOvertimeHours,
            fixedOtHours,
            unpaidDeductDays,
            calc.basePay,
            calc.overtimePay,
            calc.mealAllowance,
            calc.otherAllowance,
            calc.grossPay,
            calc.nationalPension,
            calc.healthInsurance,
            calc.longTermCare,
            calc.employmentInsurance,
            calc.incomeTax,
            calc.localIncomeTax,
            calc.otherDeduction,
            calc.deductionTotal,
            calc.netPay,
            note,
          ]
        );
        calculatedCount += 1;
      }

      return NextResponse.json({ success: true, calculatedCount });
    }

    if (action === "UPDATE_ITEM") {
      const id = Number(body.id ?? body.payrollId ?? 0);
      if (!id) {
        return NextResponse.json(
          { success: false, error: "수정할 급여 행 ID가 필요합니다." },
          { status: 400 }
        );
      }

      const rowRes = await pool.query<Record<string, unknown>>(
        `SELECT
           p.id,
           p.year_month,
           p.employee_id,
           p.work_days,
           p.overtime_hours::text,
           p.night_hours::text,
           p.fixed_ot_hours::text AS payroll_fixed_ot_hours,
           p.unpaid_deduct_days::text,
           p.other_allowance::text,
           p.other_deduction::text,
           p.note,
           e.employment_type,
           e.wage_type,
           e.base_salary::text,
           e.hourly_wage::text,
           e.daily_wage::text,
           e.meal_allowance::text,
           e.position_allowance::text,
           e.contract_start_time,
           e.contract_end_time,
           e.contract_break_minutes,
           e.contract_daily_minutes,
           e.contract_weekly_hours,
           e.fixed_ot_hours::text AS emp_fixed_ot_hours,
           e.ot_approval_required,
           s.name AS sch_name,
           s.start_time AS sch_start_time,
           s.end_time AS sch_end_time,
           s.break_minutes AS sch_break_minutes,
           s.work_days AS sch_work_days,
           s.weekly_hours AS sch_weekly_hours,
           l.name AS loc_name,
           l.open_time AS loc_open_time,
           l.close_time AS loc_close_time,
           l.default_break_minutes AS loc_default_break_minutes,
           l.work_days AS loc_work_days,
           pol.name AS pol_name,
           pol.daily_minutes AS pol_daily_minutes,
           pol.weekly_hours AS pol_weekly_hours,
           pol.break_minutes AS pol_break_minutes,
           pol.overtime_multiplier AS pol_overtime_multiplier,
           pol.night_multiplier AS pol_night_multiplier,
           pol.holiday_multiplier AS pol_holiday_multiplier,
           pol.weekly_holiday_pay_yn AS pol_weekly_holiday_pay_yn,
           pol.ot_approval_required AS pol_ot_approval_required
         FROM hr_sa_payrolls p
         JOIN hr_sa_employees e ON e.id = p.employee_id
         LEFT JOIN hr_sa_departments d ON d.id = e.department_id
         LEFT JOIN hr_sa_work_schedules s ON s.id = e.schedule_id
         LEFT JOIN hr_sa_work_locations l ON l.id = COALESCE(e.work_location_id, d.work_location_id)
         LEFT JOIN hr_sa_employment_policies pol ON pol.employment_type = e.employment_type
         WHERE p.id = $1
         LIMIT 1`,
        [id]
      );

      const row = rowRes.rows[0];
      if (!row) {
        return NextResponse.json(
          { success: false, error: "대상 급여 내역을 찾을 수 없습니다." },
          { status: 404 }
        );
      }

      const attAggRes = await pool.query<{ regular_work_minutes: string }>(
        `SELECT
           COALESCE(SUM(LEAST(work_minutes, GREATEST(60, scheduled_minutes))), 0)::text AS regular_work_minutes
         FROM hr_sa_attendance_logs
         WHERE employee_id = $1 AND work_date LIKE $2 AND clock_in_at IS NOT NULL`,
        [Number(row.employee_id), `${String(row.year_month)}%`]
      );
      const regularWorkHours =
        Math.round((Number(attAggRes.rows[0]?.regular_work_minutes || 0) / 60) * 10) / 10;

      const overtimeHours =
        body.overtimeHours !== undefined
          ? Math.max(0, Number(body.overtimeHours || 0))
          : Number(row.overtime_hours || 0);
      const nightHours =
        body.nightHours !== undefined
          ? Math.max(0, Number(body.nightHours || 0))
          : Number(row.night_hours || 0);
      const unpaidDeductDays =
        body.unpaidDeductDays !== undefined
          ? Math.max(0, Number(body.unpaid_deduct_days ?? body.unpaidDeductDays ?? 0))
          : Number(row.unpaid_deduct_days || 0);
      const desiredTotalOtherAllowance =
        body.otherAllowance !== undefined
          ? Math.max(0, Math.round(Number(body.otherAllowance || 0)))
          : Math.max(0, Math.round(Number(row.other_allowance || 0)));
      const otherDeduction =
        body.otherDeduction !== undefined
          ? Math.max(0, Math.round(Number(body.otherDeduction || 0)))
          : Math.max(0, Math.round(Number(row.other_deduction || 0)));
      const note =
        body.note !== undefined ? String(body.note).trim() : String(row.note || "");

      const rawPosAllow = Math.max(
        0,
        Math.round(Number(row.position_allowance || 0))
      );
      const effectivePosAllow = Math.min(rawPosAllow, desiredTotalOtherAllowance);
      const effectiveExtraAllow = Math.max(
        0,
        desiredTotalOtherAllowance - effectivePosAllow
      );

      const wageType = String(row.wage_type || "MONTHLY").toUpperCase() as HrWageType;
      const fixedOtHours = Math.max(0, Number(row.emp_fixed_ot_hours ?? row.payroll_fixed_ot_hours ?? 0));
      const rule = resolveRuleFromJoinedRow(row);

      const calc = calculateStatutoryPayroll({
        wageType,
        baseSalary: Number(row.base_salary || 0),
        hourlyWage: Number(row.hourly_wage || 0),
        dailyWage: Number(row.daily_wage || 0),
        workDays: Number(row.work_days || 0),
        regularWorkHours,
        weeklyHours: rule.weeklyHours,
        dailyMinutes: rule.dailyMinutes,
        fixedOtHours,
        mealAllowance: Number(row.meal_allowance || 0),
        positionAllowance: effectivePosAllow,
        overtimeHours,
        nightHours,
        overtimeMultiplier: rule.overtimeMultiplier,
        nightMultiplier: rule.nightMultiplier,
        weeklyHolidayPayYn: rule.weeklyHolidayPayYn,
        unpaidDeductDays,
        otherAllowance: effectiveExtraAllow,
        otherDeduction,
      });

      await pool.query(
        `UPDATE hr_sa_payrolls
         SET overtime_hours = $2,
             night_hours = $3,
             fixed_ot_hours = $4,
             unpaid_deduct_days = $5,
             base_pay = $6,
             overtime_pay = $7,
             meal_allowance = $8,
             other_allowance = $9,
             gross_pay = $10,
             national_pension = $11,
             health_insurance = $12,
             long_term_care = $13,
             employment_insurance = $14,
             income_tax = $15,
             local_income_tax = $16,
             other_deduction = $17,
             deduction_total = $18,
             net_pay = $19,
             note = $20,
             updated_at = NOW()
         WHERE id = $1`,
        [
          id,
          overtimeHours,
          nightHours,
          fixedOtHours,
          unpaidDeductDays,
          calc.basePay,
          calc.overtimePay,
          calc.mealAllowance,
          calc.otherAllowance,
          calc.grossPay,
          calc.nationalPension,
          calc.healthInsurance,
          calc.longTermCare,
          calc.employmentInsurance,
          calc.incomeTax,
          calc.localIncomeTax,
          calc.otherDeduction,
          calc.deductionTotal,
          calc.netPay,
          note,
        ]
      );

      return NextResponse.json({
        success: true,
        grossPay: calc.grossPay,
        deductionTotal: calc.deductionTotal,
        netPay: calc.netPay,
      });
    }

    if (action === "UPDATE_STATUS") {
      const yearMonth = String(body.yearMonth || "").trim();
      const status = String(body.status || "").toUpperCase() as HrPayrollStatus;

      if (
        !/^\d{4}-\d{2}$/.test(yearMonth) ||
        (status !== "CONFIRMED" && status !== "PUBLISHED")
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "대상 연월(YYYY-MM)과 변경 상태(CONFIRMED/PUBLISHED)를 확인해 주세요.",
          },
          { status: 400 }
        );
      }

      const res = await pool.query(
        `UPDATE hr_sa_payrolls
         SET status = $2::varchar,
             published_at = CASE WHEN $2::varchar = 'PUBLISHED' THEN NOW() ELSE published_at END,
             updated_at = NOW()
         WHERE year_month = $1`,
        [yearMonth, status]
      );

      return NextResponse.json({
        success: true,
        updatedCount: res.rowCount ?? 0,
      });
    }

    return NextResponse.json(
      { success: false, error: "지원하지 않는 요청 구분입니다." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/hr/payroll]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "급여 정산 처리 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

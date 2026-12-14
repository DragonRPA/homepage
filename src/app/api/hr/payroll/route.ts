import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import { calculateStatutoryPayroll } from "@/lib/hrStandaloneDomain";
import type { HrPayrollStatus, HrRoleCode } from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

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

      const [empRes, attRes, otReqRes, existingPayRes] = await Promise.all([
        pool.query<{
          id: number;
          base_salary: string;
          meal_allowance: string;
          position_allowance: string;
        }>(
          `SELECT
             id,
             base_salary::text,
             meal_allowance::text,
             position_allowance::text
           FROM hr_sa_employees
           WHERE employment_status <> 'RESIGNED' OR resign_date LIKE $1
           ORDER BY id ASC`,
          [`${yearMonth}%`]
        ),
        pool.query<{
          employee_id: number;
          att_days: string;
          ot_minutes: string;
        }>(
          `SELECT
             employee_id,
             COUNT(*)::text AS att_days,
             COALESCE(SUM(overtime_minutes), 0)::text AS ot_minutes
           FROM hr_sa_attendance_logs
           WHERE work_date LIKE $1 AND clock_in_at IS NOT NULL
           GROUP BY employee_id`,
          [`${yearMonth}%`]
        ),
        pool.query<{ employee_id: number; req_ot_hours: string }>(
          `SELECT
             employee_id,
             COALESCE(SUM(hours), 0)::text AS req_ot_hours
           FROM hr_sa_requests
           WHERE status = 'APPROVED'
             AND request_type = 'OVERTIME'
             AND start_date LIKE $1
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

      const attMap = new Map<number, { days: number; otMinutes: number }>();
      for (const r of attRes.rows) {
        attMap.set(Number(r.employee_id), {
          days: Number(r.att_days || 0),
          otMinutes: Number(r.ot_minutes || 0),
        });
      }

      const otReqMap = new Map<number, number>();
      for (const r of otReqRes.rows) {
        otReqMap.set(Number(r.employee_id), Number(r.req_ot_hours || 0));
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
        const baseSalary = Number(emp.base_salary || 0);
        const mealAllowance = Number(emp.meal_allowance || 0);
        const positionAllowance = Number(emp.position_allowance || 0);

        const attInfo = attMap.get(empId);
        const workDays = attInfo && attInfo.days > 0 ? attInfo.days : 21;
        const attOtHours = attInfo ? attInfo.otMinutes / 60 : 0;
        const reqOtHours = otReqMap.get(empId) || 0;
        const overtimeHours =
          Math.round((attOtHours + reqOtHours) * 10) / 10;

        const prev = existingMap.get(empId);
        const unpaidDeductDays = prev ? prev.unpaidDays : 0;
        const extraOtherAllowance = prev
          ? Math.max(0, prev.otherAllowance - positionAllowance)
          : 0;
        const otherDeduction = prev ? prev.otherDeduction : 0;
        const note = prev ? prev.note : "";

        const calc = calculateStatutoryPayroll({
          baseSalary,
          mealAllowance,
          positionAllowance,
          overtimeHours,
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
             $16, $17, $18, $19, 'DRAFT', $20, NOW()
           )
           ON CONFLICT (year_month, employee_id) DO UPDATE SET
             work_days = EXCLUDED.work_days,
             overtime_hours = EXCLUDED.overtime_hours,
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

      const rowRes = await pool.query<{
        id: number;
        overtime_hours: string;
        unpaid_deduct_days: string;
        other_allowance: string;
        other_deduction: string;
        note: string;
        base_salary: string;
        meal_allowance: string;
        position_allowance: string;
      }>(
        `SELECT
           p.id,
           p.overtime_hours::text,
           p.unpaid_deduct_days::text,
           p.other_allowance::text,
           p.other_deduction::text,
           p.note,
           e.base_salary::text,
           e.meal_allowance::text,
           e.position_allowance::text
         FROM hr_sa_payrolls p
         JOIN hr_sa_employees e ON e.id = p.employee_id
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

      const overtimeHours =
        body.overtimeHours !== undefined
          ? Math.max(0, Number(body.overtimeHours || 0))
          : Number(row.overtime_hours || 0);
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

      const calc = calculateStatutoryPayroll({
        baseSalary: Number(row.base_salary || 0),
        mealAllowance: Number(row.meal_allowance || 0),
        positionAllowance: effectivePosAllow,
        overtimeHours,
        unpaidDeductDays,
        otherAllowance: effectiveExtraAllow,
        otherDeduction,
      });

      await pool.query(
        `UPDATE hr_sa_payrolls
         SET overtime_hours = $2,
             unpaid_deduct_days = $3,
             base_pay = $4,
             overtime_pay = $5,
             meal_allowance = $6,
             other_allowance = $7,
             gross_pay = $8,
             national_pension = $9,
             health_insurance = $10,
             long_term_care = $11,
             employment_insurance = $12,
             income_tax = $13,
             local_income_tax = $14,
             other_deduction = $15,
             deduction_total = $16,
             net_pay = $17,
             note = $18,
             updated_at = NOW()
         WHERE id = $1`,
        [
          id,
          overtimeHours,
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

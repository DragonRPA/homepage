import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import {
  calculateLeaveDeductDays,
  getKstTodayYmd,
} from "@/lib/hrStandaloneDomain";
import { countInclusiveCalendarDays } from "@/lib/hrWeeklyApprovalService";
import {
  HR_REQUEST_TYPE_LABELS,
  type HrApprovalStatus,
  type HrRequestType,
  type HrRoleCode,
} from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

const LEAVE_TYPES = new Set<HrRequestType>(["ANNUAL", "HALF_AM", "HALF_PM"]);
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

function toIsoOrNull(val: unknown): string | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(String(val));
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

export async function GET(req: Request) {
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
    const meRes = await pool.query<{ id: number; name: string; role_code: string }>(
      `SELECT id, name, role_code
       FROM hr_sa_employees
       WHERE id = $1 AND employment_status <> 'RESIGNED'
       LIMIT 1`,
      [session.uid]
    );
    const me = meRes.rows[0];
    if (!me) {
      return NextResponse.json(
        { success: false, error: "유효하지 않은 사용자 계정입니다." },
        { status: 401 }
      );
    }

    const meId = Number(me.id);
    const meRole = String(me.role_code || "EMPLOYEE").toUpperCase() as HrRoleCode;
    const isManagerOrAdmin = meRole === "ADMIN" || meRole === "MANAGER";

    const url = new URL(req.url);
    const rawYear = Number(url.searchParams.get("year") || 0);
    const defaultYear = Number(getKstTodayYmd().slice(0, 4)) || 2026;
    const targetYear = rawYear >= 2020 && rawYear <= 2100 ? rawYear : defaultYear;
    const yearStart = `${targetYear}-01-01`;
    const yearEnd = `${targetYear}-12-31`;

    const empSql = isManagerOrAdmin
      ? `SELECT e.id,
                e.employee_no,
                e.name,
                e.company_id,
                COALESCE(c.name, '') AS company_name,
                COALESCE(d.name, '미배정') AS department_name,
                e.position_name,
                e.hire_date,
                COALESCE(e.annual_leave_granted, 15)::text AS annual_leave_granted
         FROM hr_sa_employees e
         LEFT JOIN hr_sa_companies c ON c.id = e.company_id
         LEFT JOIN hr_sa_departments d ON d.id = e.department_id
         WHERE e.employment_status <> 'RESIGNED'
         ORDER BY e.id ASC`
      : `SELECT e.id,
                e.employee_no,
                e.name,
                e.company_id,
                COALESCE(c.name, '') AS company_name,
                COALESCE(d.name, '미배정') AS department_name,
                e.position_name,
                e.hire_date,
                COALESCE(e.annual_leave_granted, 15)::text AS annual_leave_granted
         FROM hr_sa_employees e
         LEFT JOIN hr_sa_companies c ON c.id = e.company_id
         LEFT JOIN hr_sa_departments d ON d.id = e.department_id
         WHERE e.id = $1 AND e.employment_status <> 'RESIGNED'
         ORDER BY e.id ASC`;

    const usageSql = isManagerOrAdmin
      ? `SELECT r.id,
                r.employee_id,
                e.employee_no,
                e.name AS employee_name,
                COALESCE(c.name, '') AS company_name,
                COALESCE(d.name, '미배정') AS department_name,
                r.request_type,
                r.title,
                r.start_date,
                r.end_date,
                r.deduct_days::text AS deduct_days,
                r.status,
                r.reason,
                COALESCE(a.name, '') AS approver_name,
                r.approver_comment,
                r.decided_at,
                r.created_at
         FROM hr_sa_requests r
         JOIN hr_sa_employees e ON e.id = r.employee_id
         LEFT JOIN hr_sa_companies c ON c.id = e.company_id
         LEFT JOIN hr_sa_departments d ON d.id = e.department_id
         LEFT JOIN hr_sa_employees a ON a.id = r.approver_id
         WHERE (r.deduct_days > 0 OR r.request_type IN ('SUBSTITUTE_LEAVE', 'FAMILY_EVENT', 'MATERNITY_LEAVE', 'SICK_LEAVE', 'MILITARY_TRAINING', 'PARENTAL_LEAVE', 'MILITARY_LOA', 'SICK_LOA'))
           AND r.start_date >= $1
           AND r.start_date <= $2
         ORDER BY r.start_date DESC, r.id DESC`
      : `SELECT r.id,
                r.employee_id,
                e.employee_no,
                e.name AS employee_name,
                COALESCE(c.name, '') AS company_name,
                COALESCE(d.name, '미배정') AS department_name,
                r.request_type,
                r.title,
                r.start_date,
                r.end_date,
                r.deduct_days::text AS deduct_days,
                r.status,
                r.reason,
                COALESCE(a.name, '') AS approver_name,
                r.approver_comment,
                r.decided_at,
                r.created_at
         FROM hr_sa_requests r
         JOIN hr_sa_employees e ON e.id = r.employee_id
         LEFT JOIN hr_sa_companies c ON c.id = e.company_id
         LEFT JOIN hr_sa_departments d ON d.id = e.department_id
         LEFT JOIN hr_sa_employees a ON a.id = r.approver_id
         WHERE r.employee_id = $3
           AND (r.deduct_days > 0 OR r.request_type IN ('SUBSTITUTE_LEAVE', 'FAMILY_EVENT', 'MATERNITY_LEAVE', 'SICK_LEAVE', 'MILITARY_TRAINING', 'PARENTAL_LEAVE', 'MILITARY_LOA', 'SICK_LOA'))
           AND r.start_date >= $1
           AND r.start_date <= $2
         ORDER BY r.start_date DESC, r.id DESC`;

    const resetLogSql = isManagerOrAdmin
      ? `SELECT l.id,
                l.employee_id,
                e.employee_no,
                e.name AS employee_name,
                COALESCE(c.name, '') AS company_name,
                COALESCE(d.name, '미배정') AS department_name,
                l.target_year,
                l.action_type,
                l.prev_granted_days::text AS prev_granted_days,
                l.new_granted_days::text AS new_granted_days,
                l.cleared_used_days::text AS cleared_used_days,
                l.cleared_request_count,
                l.reason,
                l.actor_name,
                l.created_at
         FROM hr_sa_leave_reset_logs l
         JOIN hr_sa_employees e ON e.id = l.employee_id
         LEFT JOIN hr_sa_companies c ON c.id = e.company_id
         LEFT JOIN hr_sa_departments d ON d.id = e.department_id
         WHERE l.target_year = $1
         ORDER BY l.created_at DESC, l.id DESC
         LIMIT 300`
      : `SELECT l.id,
                l.employee_id,
                e.employee_no,
                e.name AS employee_name,
                COALESCE(c.name, '') AS company_name,
                COALESCE(d.name, '미배정') AS department_name,
                l.target_year,
                l.action_type,
                l.prev_granted_days::text AS prev_granted_days,
                l.new_granted_days::text AS new_granted_days,
                l.cleared_used_days::text AS cleared_used_days,
                l.cleared_request_count,
                l.reason,
                l.actor_name,
                l.created_at
         FROM hr_sa_leave_reset_logs l
         JOIN hr_sa_employees e ON e.id = l.employee_id
         LEFT JOIN hr_sa_companies c ON c.id = e.company_id
         LEFT JOIN hr_sa_departments d ON d.id = e.department_id
         WHERE l.target_year = $1 AND l.employee_id = $2
         ORDER BY l.created_at DESC, l.id DESC
         LIMIT 100`;

    const [empRes, usageRes, resetLogRes] = await Promise.all([
      isManagerOrAdmin ? pool.query(empSql) : pool.query(empSql, [meId]),
      isManagerOrAdmin
        ? pool.query(usageSql, [yearStart, yearEnd])
        : pool.query(usageSql, [yearStart, yearEnd, meId]),
      isManagerOrAdmin
        ? pool.query(resetLogSql, [targetYear])
        : pool.query(resetLogSql, [targetYear, meId]),
    ]);

    const usages = usageRes.rows.map((r) => {
      const requestType = String(r.request_type || "ANNUAL").toUpperCase() as HrRequestType;
      const startDate = String(r.start_date || "");
      const endDate = String(r.end_date || "");
      const deductDays = Number(r.deduct_days || 0);
      const days =
        deductDays > 0
          ? deductDays
          : countInclusiveCalendarDays(startDate, endDate);
      return {
        id: Number(r.id),
        employeeId: Number(r.employee_id),
        employeeNo: String(r.employee_no || ""),
        employeeName: String(r.employee_name || ""),
        companyName: String(r.company_name || ""),
        departmentName: String(r.department_name || "미배정"),
        requestType,
        title: String(r.title || ""),
        startDate,
        endDate,
        deductDays,
        days,
        status: String(r.status || "PENDING").toUpperCase() as HrApprovalStatus,
        reason: String(r.reason || ""),
        approverName: String(r.approver_name || ""),
        approverComment: String(r.approver_comment || ""),
        decidedAt: toIsoOrNull(r.decided_at),
        createdAt: toIsoOrNull(r.created_at) || new Date().toISOString(),
      };
    });

    const resetLogs = resetLogRes.rows.map((r) => ({
      id: Number(r.id),
      employeeId: Number(r.employee_id),
      employeeNo: String(r.employee_no || ""),
      employeeName: String(r.employee_name || ""),
      companyName: String(r.company_name || ""),
      departmentName: String(r.department_name || "미배정"),
      targetYear: Number(r.target_year || targetYear),
      actionType: String(r.action_type || "RESET").toUpperCase(),
      prevGrantedDays: Number(r.prev_granted_days || 0),
      newGrantedDays: Number(r.new_granted_days || 0),
      clearedUsedDays: Number(r.cleared_used_days || 0),
      clearedRequestCount: Number(r.cleared_request_count || 0),
      reason: String(r.reason || ""),
      actorName: String(r.actor_name || ""),
      createdAt: toIsoOrNull(r.created_at) || new Date().toISOString(),
    }));

    const usedByEmp = new Map<number, number>();
    const pendingByEmp = new Map<number, number>();
    const familyEventByEmp = new Map<number, number>();
    const substituteByEmp = new Map<number, number>();
    const countByEmp = new Map<number, number>();
    const lastUsedByEmp = new Map<number, string>();

    for (const u of usages) {
      if (u.status === "APPROVED") {
        if (u.deductDays > 0) {
          usedByEmp.set(
            u.employeeId,
            Math.round(((usedByEmp.get(u.employeeId) || 0) + u.deductDays) * 10) / 10
          );
        } else if (u.requestType === "FAMILY_EVENT") {
          familyEventByEmp.set(
            u.employeeId,
            Math.round(((familyEventByEmp.get(u.employeeId) || 0) + u.days) * 10) / 10
          );
        } else if (u.requestType === "SUBSTITUTE_LEAVE") {
          substituteByEmp.set(
            u.employeeId,
            Math.round(((substituteByEmp.get(u.employeeId) || 0) + u.days) * 10) / 10
          );
        }
        countByEmp.set(u.employeeId, (countByEmp.get(u.employeeId) || 0) + 1);
        const prevDate = lastUsedByEmp.get(u.employeeId) || "";
        if (!prevDate || u.startDate > prevDate) {
          lastUsedByEmp.set(u.employeeId, u.startDate);
        }
      } else if (u.status === "PENDING" && u.deductDays > 0) {
        pendingByEmp.set(
          u.employeeId,
          Math.round(((pendingByEmp.get(u.employeeId) || 0) + u.deductDays) * 10) / 10
        );
      }
    }

    const lastResetByEmp = new Map<number, string>();
    for (const log of resetLogs) {
      if (log.actionType === "RESET" && !lastResetByEmp.has(log.employeeId)) {
        lastResetByEmp.set(log.employeeId, log.createdAt);
      }
    }

    const summaries = empRes.rows.map((e) => {
      const empId = Number(e.id);
      const grantedDays = Number(e.annual_leave_granted || 0);
      const usedDays = usedByEmp.get(empId) || 0;
      const pendingDays = pendingByEmp.get(empId) || 0;
      const remainingDays = Math.max(0, Math.round((grantedDays - usedDays) * 10) / 10);
      return {
        employeeId: empId,
        employeeNo: String(e.employee_no || ""),
        name: String(e.name || ""),
        companyId:
          e.company_id !== null && e.company_id !== undefined
            ? Number(e.company_id)
            : null,
        companyName: String(e.company_name || ""),
        departmentName: String(e.department_name || "미배정"),
        positionName: String(e.position_name || ""),
        hireDate: String(e.hire_date || ""),
        grantedDays,
        usedDays,
        pendingDays,
        remainingDays,
        familyEventDays: familyEventByEmp.get(empId) || 0,
        substituteUsedDays: substituteByEmp.get(empId) || 0,
        usageCount: countByEmp.get(empId) || 0,
        lastUsedDate: lastUsedByEmp.get(empId) || "",
        lastResetAt: lastResetByEmp.get(empId) || null,
      };
    });

    return NextResponse.json({
      success: true,
      year: targetYear,
      summaries,
      usages,
      resetLogs,
    });
  } catch (err) {
    console.error("[GET /api/hr/leaves]", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "연차 현황 조회에 실패했습니다.",
      },
      { status: 500 }
    );
  }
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
    const meRes = await pool.query<{ id: number; name: string; role_code: string }>(
      `SELECT id, name, role_code
       FROM hr_sa_employees
       WHERE id = $1 AND employment_status <> 'RESIGNED'
       LIMIT 1`,
      [session.uid]
    );
    const me = meRes.rows[0];
    if (!me) {
      return NextResponse.json(
        { success: false, error: "유효하지 않은 사용자 계정입니다." },
        { status: 401 }
      );
    }

    const meId = Number(me.id);
    const meRole = String(me.role_code || "EMPLOYEE").toUpperCase() as HrRoleCode;
    if (meRole !== "ADMIN" && meRole !== "MANAGER") {
      return NextResponse.json(
        { success: false, error: "연차 관리 및 초기화는 인사담당자 또는 관리자 권한이 필요합니다." },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "").toUpperCase();

    // 1. 개인별 연차 초기화 (부여일수 재설정 + 선택적 당해연도 사용이력 초기화)
    if (action === "RESET_INDIVIDUAL") {
      const employeeId = Number(body.employeeId || 0);
      const rawYear = Number(body.targetYear || 0);
      const targetYear =
        rawYear >= 2020 && rawYear <= 2100
          ? rawYear
          : Number(getKstTodayYmd().slice(0, 4)) || 2026;
      const newGrantedDays = Math.round(Number(body.newGrantedDays ?? 15) * 10) / 10;
      const clearUsageHistory = Boolean(body.clearUsageHistory);
      const reason = String(body.reason || "").trim().slice(0, 500);

      if (!employeeId) {
        return NextResponse.json(
          { success: false, error: "초기화 대상 구성원을 선택해 주세요." },
          { status: 400 }
        );
      }
      if (!Number.isFinite(newGrantedDays) || newGrantedDays < 0 || newGrantedDays > 60) {
        return NextResponse.json(
          { success: false, error: "부여 연차 일수는 0일 이상 60일 이하로 입력해 주세요." },
          { status: 400 }
        );
      }
      if (!reason) {
        return NextResponse.json(
          { success: false, error: "연차 초기화 사유를 입력해 주세요." },
          { status: 400 }
        );
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        const empRes = await client.query<{
          id: number;
          name: string;
          annual_leave_granted: string;
        }>(
          `SELECT id, name, COALESCE(annual_leave_granted, 15)::text AS annual_leave_granted
           FROM hr_sa_employees
           WHERE id = $1 AND employment_status <> 'RESIGNED'
           LIMIT 1`,
          [employeeId]
        );
        const emp = empRes.rows[0];
        if (!emp) {
          await client.query("ROLLBACK");
          return NextResponse.json(
            { success: false, error: "대상 구성원을 찾을 수 없습니다." },
            { status: 404 }
          );
        }

        const prevGrantedDays = Number(emp.annual_leave_granted || 0);

        await client.query(
          `UPDATE hr_sa_employees
           SET annual_leave_granted = $2::numeric
           WHERE id = $1::int`,
          [employeeId, newGrantedDays]
        );

        let clearedUsedDays = 0;
        let clearedRequestCount = 0;

        if (clearUsageHistory) {
          const yearStart = `${targetYear}-01-01`;
          const yearEnd = `${targetYear}-12-31`;
          const sumRes = await client.query<{ cnt: string; days: string }>(
            `SELECT COUNT(*)::text AS cnt, COALESCE(SUM(deduct_days), 0)::text AS days
             FROM hr_sa_requests
             WHERE employee_id = $1
               AND status = 'APPROVED'
               AND deduct_days > 0
               AND start_date >= $2
               AND start_date <= $3`,
            [employeeId, yearStart, yearEnd]
          );
          clearedRequestCount = Number(sumRes.rows[0]?.cnt || 0);
          clearedUsedDays = Number(sumRes.rows[0]?.days || 0);

          if (clearedRequestCount > 0) {
            const noteSuffix = `[${targetYear}년 연차 초기화: ${reason}]`;
            await client.query(
              `UPDATE hr_sa_requests
               SET status = 'REJECTED',
                   approver_id = $4::int,
                   approver_comment = CASE
                     WHEN COALESCE(approver_comment, '') = '' THEN $5::text
                     ELSE approver_comment || ' / ' || $5::text
                   END,
                   decided_at = NOW()
               WHERE employee_id = $1::int
                 AND status = 'APPROVED'
                 AND deduct_days > 0
                 AND start_date >= $2::text
                 AND start_date <= $3::text`,
              [employeeId, yearStart, yearEnd, meId, noteSuffix]
            );
          }
        }

        await client.query(
          `INSERT INTO hr_sa_leave_reset_logs (
             employee_id,
             target_year,
             action_type,
             prev_granted_days,
             new_granted_days,
             cleared_used_days,
             cleared_request_count,
             reason,
             actor_employee_id,
             actor_name
           ) VALUES ($1::int, $2::int, 'RESET', $3::numeric, $4::numeric, $5::numeric, $6::int, $7::text, $8::int, $9::text)`,
          [
            employeeId,
            targetYear,
            prevGrantedDays,
            newGrantedDays,
            clearedUsedDays,
            clearedRequestCount,
            reason,
            meId,
            me.name,
          ]
        );

        await client.query("COMMIT");

        return NextResponse.json({
          success: true,
          employeeId,
          employeeName: emp.name,
          prevGrantedDays,
          newGrantedDays,
          clearedUsedDays,
          clearedRequestCount,
        });
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }
    }

    // 2. 관리자 연차 사용이력 수기 등록 (즉시 승인 반영)
    if (action === "ADD_MANUAL_USAGE") {
      const employeeId = Number(body.employeeId || 0);
      const requestType = String(body.requestType || "ANNUAL").toUpperCase() as HrRequestType;
      const startDate = String(body.startDate || "").trim();
      const endDate = String(body.endDate || startDate).trim();
      const reason = String(body.reason || "").trim().slice(0, 500);

      if (!employeeId || !LEAVE_TYPES.has(requestType)) {
        return NextResponse.json(
          { success: false, error: "대상 구성원과 연차 유형(연차/오전반차/오후반차)을 선택해 주세요." },
          { status: 400 }
        );
      }
      if (!YMD_RE.test(startDate) || !YMD_RE.test(endDate) || endDate < startDate) {
        return NextResponse.json(
          { success: false, error: "시작일과 종료일(YYYY-MM-DD)을 정확히 입력해 주세요." },
          { status: 400 }
        );
      }
      if (!reason) {
        return NextResponse.json(
          { success: false, error: "수기 등록 사유를 입력해 주세요." },
          { status: 400 }
        );
      }

      const deductDays = calculateLeaveDeductDays(requestType, startDate, endDate);
      if (deductDays <= 0) {
        return NextResponse.json(
          { success: false, error: "차감 일수를 계산할 수 없습니다." },
          { status: 400 }
        );
      }

      const targetYear = Number(startDate.slice(0, 4)) || 2026;
      const title = `${HR_REQUEST_TYPE_LABELS[requestType]} (관리자 등록)`;

      const empRes = await pool.query<{ annual_leave_granted: string }>(
        `SELECT COALESCE(annual_leave_granted, 15)::text AS annual_leave_granted
         FROM hr_sa_employees
         WHERE id = $1 AND employment_status <> 'RESIGNED'
         LIMIT 1`,
        [employeeId]
      );
      if (empRes.rows.length === 0) {
        return NextResponse.json(
          { success: false, error: "대상 구성원을 찾을 수 없습니다." },
          { status: 404 }
        );
      }
      const granted = Number(empRes.rows[0].annual_leave_granted || 0);

      const ins = await pool.query<{ id: number }>(
        `INSERT INTO hr_sa_requests (
           employee_id, category, request_type, title,
           start_date, end_date, start_time, end_time,
           deduct_days, hours, reason, attachment_name,
           status, approver_id, approver_comment, decided_at
         ) VALUES (
           $1::int, 'ATTENDANCE', $2::text, $3::text,
           $4::text, $5::text, '', '',
           $6::numeric, $7::numeric, $8::text, '',
           'APPROVED', $9::int, '[관리자 수기등록]', NOW()
         )
         RETURNING id`,
        [
          employeeId,
          requestType,
          title,
          startDate,
          endDate,
          deductDays,
          deductDays * 8,
          reason,
          meId,
        ]
      );

      await pool.query(
        `INSERT INTO hr_sa_leave_reset_logs (
           employee_id, target_year, action_type,
           prev_granted_days, new_granted_days,
           cleared_used_days, cleared_request_count,
           reason, actor_employee_id, actor_name
         ) VALUES (
           $1::int, $2::int, 'MANUAL_USE',
           $3::numeric, $3::numeric,
           $4::numeric, 1,
           $5::text, $6::int, $7::text
         )`,
        [
          employeeId,
          targetYear,
          granted,
          deductDays,
          `${HR_REQUEST_TYPE_LABELS[requestType]} ${startDate}~${endDate} (${deductDays}일) · ${reason}`,
          meId,
          me.name,
        ]
      );

      return NextResponse.json({
        success: true,
        id: Number(ins.rows[0].id),
        deductDays,
      });
    }

    // 3. 승인된 연차 사용이력 취소·복원
    if (action === "CANCEL_USAGE") {
      const requestId = Number(body.requestId || 0);
      const reason = String(body.reason || "").trim().slice(0, 500) || "관리자 사용이력 취소";

      if (!requestId) {
        return NextResponse.json(
          { success: false, error: "취소할 연차 사용이력 ID가 필요합니다." },
          { status: 400 }
        );
      }

      const reqRes = await pool.query<{
        id: number;
        employee_id: number;
        start_date: string;
        end_date: string;
        deduct_days: string;
        status: string;
        annual_leave_granted: string;
      }>(
        `SELECT r.id, r.employee_id, r.start_date, r.end_date, r.deduct_days::text, r.status,
                COALESCE(e.annual_leave_granted, 15)::text AS annual_leave_granted
         FROM hr_sa_requests r
         JOIN hr_sa_employees e ON e.id = r.employee_id
         WHERE r.id = $1 AND r.deduct_days > 0
         LIMIT 1`,
        [requestId]
      );
      const target = reqRes.rows[0];
      if (!target) {
        return NextResponse.json(
          { success: false, error: "연차 사용이력을 찾을 수 없습니다." },
          { status: 404 }
        );
      }
      if (String(target.status).toUpperCase() !== "APPROVED") {
        return NextResponse.json(
          { success: false, error: "승인된 연차 사용이력만 취소·복원할 수 있습니다." },
          { status: 400 }
        );
      }

      const noteSuffix = `[사용이력 취소: ${reason}]`;
      await pool.query(
        `UPDATE hr_sa_requests
         SET status = 'REJECTED',
             approver_id = $2::int,
             approver_comment = CASE
               WHEN COALESCE(approver_comment, '') = '' THEN $3::text
               ELSE approver_comment || ' / ' || $3::text
             END,
             decided_at = NOW()
         WHERE id = $1::int`,
        [requestId, meId, noteSuffix]
      );

      const targetYear = Number(String(target.start_date).slice(0, 4)) || 2026;
      const deductDays = Number(target.deduct_days || 0);
      const granted = Number(target.annual_leave_granted || 0);

      await pool.query(
        `INSERT INTO hr_sa_leave_reset_logs (
           employee_id, target_year, action_type,
           prev_granted_days, new_granted_days,
           cleared_used_days, cleared_request_count,
           reason, actor_employee_id, actor_name
         ) VALUES (
           $1::int, $2::int, 'CANCEL_USE',
           $3::numeric, $3::numeric,
           $4::numeric, 1,
           $5::text, $6::int, $7::text
         )`,
        [
          Number(target.employee_id),
          targetYear,
          granted,
          deductDays,
          `${target.start_date}~${target.end_date} (${deductDays}일) 복원 · ${reason}`,
          meId,
          me.name,
        ]
      );

      return NextResponse.json({
        success: true,
        requestId,
        restoredDays: deductDays,
      });
    }

    // 4. 매년초 전 임직원 법정 연차 일괄갱신 (인사담당자 개별 조정값·특이사항 포함)
    if (action === "BULK_RENEW_ANNUAL_LEAVE") {
      const rawYear = Number(body.targetYear || 0);
      const targetYear =
        rawYear >= 2020 && rawYear <= 2100
          ? rawYear
          : Number(getKstTodayYmd().slice(0, 4)) + 1;
      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (rawItems.length === 0) {
        return NextResponse.json(
          { success: false, error: "갱신할 대상 구성원이 없습니다." },
          { status: 400 }
        );
      }

      const parsedItems: Array<{
        employeeId: number;
        grantedDays: number;
        reason: string;
        isOverridden: boolean;
      }> = [];
      const seen = new Set<number>();
      for (const raw of rawItems) {
        if (!raw || typeof raw !== "object") continue;
        const rec = raw as Record<string, unknown>;
        const employeeId = Number(rec.employeeId || 0);
        const grantedDays = Math.round(Number(rec.grantedDays ?? 0) * 10) / 10;
        const reason = String(rec.reason || "").trim().slice(0, 500);
        const isOverridden = Boolean(rec.isOverridden);
        if (!Number.isInteger(employeeId) || employeeId <= 0 || seen.has(employeeId)) {
          continue;
        }
        if (!Number.isFinite(grantedDays) || grantedDays < 0 || grantedDays > 60) {
          return NextResponse.json(
            {
              success: false,
              error: `연차 일수 범위(0~60일)를 벗어난 항목이 있습니다. (직원 ID #${employeeId})`,
            },
            { status: 400 }
          );
        }
        seen.add(employeeId);
        parsedItems.push({
          employeeId,
          grantedDays,
          reason: reason || `${targetYear}년 회계연도 연차 일괄갱신`,
          isOverridden,
        });
      }

      if (parsedItems.length === 0) {
        return NextResponse.json(
          { success: false, error: "유효한 갱신 대상이 없습니다." },
          { status: 400 }
        );
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        const empIds = parsedItems.map((i) => i.employeeId);
        const curRes = await client.query<{
          id: number;
          annual_leave_granted: string;
        }>(
          `SELECT id, COALESCE(annual_leave_granted, 15)::text AS annual_leave_granted
           FROM hr_sa_employees
           WHERE id = ANY($1::int[]) AND employment_status <> 'RESIGNED'`,
          [empIds]
        );
        const prevMap = new Map<number, number>(
          curRes.rows.map((r) => [Number(r.id), Number(r.annual_leave_granted || 0)])
        );

        let updatedCount = 0;
        let overriddenCount = 0;

        for (const item of parsedItems) {
          if (!prevMap.has(item.employeeId)) continue;
          const prevGranted = prevMap.get(item.employeeId) ?? 0;

          await client.query(
            `UPDATE hr_sa_employees
             SET annual_leave_granted = $2::numeric
             WHERE id = $1::int`,
            [item.employeeId, item.grantedDays]
          );

          await client.query(
            `INSERT INTO hr_sa_leave_reset_logs (
               employee_id,
               target_year,
               action_type,
               prev_granted_days,
               new_granted_days,
               cleared_used_days,
               cleared_request_count,
               reason,
               actor_employee_id,
               actor_name
             ) VALUES (
               $1::int, $2::int, 'ANNUAL_RENEW',
               $3::numeric, $4::numeric,
               0, 0,
               $5::text, $6::int, $7::text
             )`,
            [
              item.employeeId,
              targetYear,
              prevGranted,
              item.grantedDays,
              item.reason,
              meId,
              me.name,
            ]
          );

          updatedCount += 1;
          if (item.isOverridden) overriddenCount += 1;
        }

        await client.query("COMMIT");

        return NextResponse.json({
          success: true,
          targetYear,
          updatedCount,
          overriddenCount,
        });
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }
    }

    return NextResponse.json(
      { success: false, error: "지원하지 않는 요청 구분입니다." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/hr/leaves]", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "연차 관리 처리에 실패했습니다.",
      },
      { status: 500 }
    );
  }
}

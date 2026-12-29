import { NextResponse } from "next/server";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import { getKstTodayYmd } from "@/lib/hrStandaloneDomain";
import {
  buildWeeklyApprovalRows,
  getKstWeekRange,
} from "@/lib/hrWeeklyApprovalService";
import type { HrApprovalStatus, HrRoleCode } from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

const VALID_DECISIONS = new Set<HrApprovalStatus>([
  "PENDING",
  "APPROVED",
  "REJECTED",
]);

async function ensureWeeklyApprovalTableOnly(
  pool: ReturnType<typeof getErpPool>
): Promise<void> {
  await pool.query(`
    ALTER TABLE hr_sa_departments ADD COLUMN IF NOT EXISTS attendance_mode VARCHAR(30) NOT NULL DEFAULT 'STANDARD';
    CREATE TABLE IF NOT EXISTS hr_sa_weekly_approvals (
      id SERIAL PRIMARY KEY,
      employee_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
      department_id INTEGER REFERENCES hr_sa_departments(id) ON DELETE SET NULL,
      week_start VARCHAR(10) NOT NULL,
      week_end VARCHAR(10) NOT NULL,
      work_days INTEGER NOT NULL DEFAULT 0,
      holiday_work_days INTEGER NOT NULL DEFAULT 0,
      total_work_minutes INTEGER NOT NULL DEFAULT 0,
      substitute_earned_days NUMERIC(4,1) NOT NULL DEFAULT 0,
      status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
      approved_by INTEGER REFERENCES hr_sa_employees(id) ON DELETE SET NULL,
      approved_by_name VARCHAR(80) NOT NULL DEFAULT '',
      approved_at TIMESTAMPTZ,
      note TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(employee_id, week_start)
    );
  `);
}

function isMissingSchemaError(err: unknown): boolean {
  const code = (err as { code?: string })?.code;
  return code === "42P01" || code === "42703";
}

async function loadWeeklyApprovalActor(
  pool: ReturnType<typeof getErpPool>,
  uid: number
) {
  const [meRes, ledDeptsRes, allWeeklyDeptsRes] = await Promise.all([
    pool.query<{
      id: number;
      name: string;
      role_code: string;
      duty_name: string;
      perm_group_code: string;
    }>(
      `SELECT e.id,
              e.name,
              e.role_code,
              COALESCE(e.duty_name, '') AS duty_name,
              COALESCE(pg.code, '') AS perm_group_code
       FROM hr_sa_employees e
       LEFT JOIN hr_sa_permission_groups pg ON pg.id = e.permission_group_id
       WHERE e.id = $1::int AND e.employment_status <> 'RESIGNED'
       LIMIT 1`,
      [uid]
    ),
    pool.query<{ id: number }>(
      `SELECT id
       FROM hr_sa_departments
       WHERE leader_employee_id = $1::int
         AND COALESCE(attendance_mode, 'STANDARD') = 'WEEKLY_APPROVAL'`,
      [uid]
    ),
    pool.query<{
      id: number;
      name: string;
      company_id: number | null;
      company_name: string;
      leader_employee_id: number | null;
      leader_name: string;
    }>(
      `SELECT d.id,
              d.name,
              d.company_id,
              COALESCE(c.name, '') AS company_name,
              d.leader_employee_id,
              COALESCE(l.name, '') AS leader_name
       FROM hr_sa_departments d
       LEFT JOIN hr_sa_companies c ON c.id = d.company_id
       LEFT JOIN hr_sa_employees l ON l.id = d.leader_employee_id
       WHERE COALESCE(d.attendance_mode, 'STANDARD') = 'WEEKLY_APPROVAL'
       ORDER BY c.name ASC NULLS LAST, d.name ASC, d.id ASC`
    ),
  ]);

  const me = meRes.rows[0];
  if (!me) return null;

  const roleCode = String(me.role_code || "EMPLOYEE").toUpperCase() as HrRoleCode;
  const permGroupCode = String(me.perm_group_code || "").toUpperCase();
  const dutyName = String(me.duty_name || "");
  const isFullScopeAdmin =
    roleCode === "ADMIN" ||
    permGroupCode === "SYS_ADMIN" ||
    permGroupCode === "HR_MANAGER" ||
    dutyName.includes("인사");

  const ledDeptIds = new Set(ledDeptsRes.rows.map((d) => Number(d.id)));

  // 총괄관리자·인사관리자는 전체 주간 승인 조직 노출, 부서장은 본인이 지정된 소속 조직만 노출
  const allowedDepartments = isFullScopeAdmin
    ? allWeeklyDeptsRes.rows
    : allWeeklyDeptsRes.rows.filter((d) => ledDeptIds.has(Number(d.id)));

  return {
    id: Number(me.id),
    name: String(me.name || ""),
    roleCode,
    isFullScopeAdmin,
    canManage: isFullScopeAdmin || ledDeptIds.size > 0,
    allowedDepartments: allowedDepartments.map((d) => ({
      id: Number(d.id),
      name: d.name,
      companyId: d.company_id !== null ? Number(d.company_id) : null,
      companyName: d.company_name,
      leaderEmployeeId:
        d.leader_employee_id !== null ? Number(d.leader_employee_id) : null,
      leaderName: d.leader_name,
    })),
  };
}

export async function GET(req: Request) {
  try {
    const session = await getHrSessionFromRequest(req);
    if (!session) {
      return NextResponse.json(
        { success: false, error: "로그인이 필요합니다." },
        { status: 401 }
      );
    }

    const pool = getErpPool();
    let actor;
    try {
      actor = await loadWeeklyApprovalActor(pool, Number(session.uid));
    } catch (err) {
      if (isMissingSchemaError(err)) {
        await ensureWeeklyApprovalTableOnly(pool);
        actor = await loadWeeklyApprovalActor(pool, Number(session.uid));
      } else {
        throw err;
      }
    }
    if (!actor) {
      return NextResponse.json(
        { success: false, error: "유효하지 않은 사용자 계정입니다." },
        { status: 401 }
      );
    }
    if (!actor.canManage) {
      return NextResponse.json(
        {
          success: false,
          error: "주간 근태 승인은 해당 조직의 지정 결재자만 접근할 수 있습니다.",
        },
        { status: 403 }
      );
    }

    const url = new URL(req.url);
    const weekStartParam = String(url.searchParams.get("weekStart") || "").trim();
    const deptIdParam = Number(url.searchParams.get("departmentId") || 0);

    const defaultCurrent = getKstWeekRange(getKstTodayYmd());
    const targetWeekStart = /^\d{4}-\d{2}-\d{2}$/.test(weekStartParam)
      ? getKstWeekRange(weekStartParam).weekStart
      : defaultCurrent.weekStart;

    const allowedIds = actor.allowedDepartments.map((d) => d.id);
    const targetDeptIds =
      deptIdParam > 0 && allowedIds.includes(deptIdParam)
        ? [deptIdParam]
        : allowedIds;

    const { weekStart, weekEnd, rows } = await buildWeeklyApprovalRows(
      pool,
      targetWeekStart,
      targetDeptIds
    );

    const summary = {
      totalMembers: rows.length,
      pendingCount: rows.filter((r) => r.status === "PENDING").length,
      approvedCount: rows.filter((r) => r.status === "APPROVED").length,
      rejectedCount: rows.filter((r) => r.status === "REJECTED").length,
      overFiveDaysCount: rows.filter((r) => r.workDays > 5).length,
      totalSubstituteEarned: rows.reduce((s, r) => s + r.substituteEarnedDays, 0),
    };

    return NextResponse.json({
      success: true,
      weekStart,
      weekEnd,
      weeklyDepartments: actor.allowedDepartments,
      rows,
      summary,
    });
  } catch (err) {
    console.error("[GET /api/hr/weekly-approvals]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "주간 근태 승인 목록 조회에 실패했습니다.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const session = await getHrSessionFromRequest(req);
    if (!session) {
      return NextResponse.json(
        { success: false, error: "로그인이 필요합니다." },
        { status: 401 }
      );
    }

    const pool = getErpPool();
    let actor;
    try {
      actor = await loadWeeklyApprovalActor(pool, Number(session.uid));
    } catch (err) {
      if (isMissingSchemaError(err)) {
        await ensureWeeklyApprovalTableOnly(pool);
        actor = await loadWeeklyApprovalActor(pool, Number(session.uid));
      } else {
        throw err;
      }
    }
    if (!actor) {
      return NextResponse.json(
        { success: false, error: "유효하지 않은 사용자 계정입니다." },
        { status: 401 }
      );
    }
    if (!actor.canManage) {
      return NextResponse.json(
        {
          success: false,
          error: "주간 근태 승인은 해당 조직의 지정 결재자만 접근할 수 있습니다.",
        },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "").toUpperCase();
    const rawWeekStart = String(body.weekStart || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawWeekStart)) {
      return NextResponse.json(
        { success: false, error: "유효한 주간 시작일(YYYY-MM-DD)이 필요합니다." },
        { status: 400 }
      );
    }

    const { weekStart, weekEnd } = getKstWeekRange(rawWeekStart);
    const allowedIds = actor.allowedDepartments.map((d) => d.id);

    if (action === "DECIDE" || action === "BATCH_APPROVE") {
      const targetEmpIds: number[] =
        action === "DECIDE"
          ? [Number(body.employeeId || 0)].filter((id) => id > 0)
          : Array.isArray(body.employeeIds)
          ? body.employeeIds.map((v) => Number(v || 0)).filter((id) => id > 0)
          : [];

      if (targetEmpIds.length === 0) {
        return NextResponse.json(
          { success: false, error: "처리할 대상 구성원을 선택해 주세요." },
          { status: 400 }
        );
      }

      const decision = (
        action === "BATCH_APPROVE"
          ? "APPROVED"
          : String(body.decision || "APPROVED").toUpperCase()
      ) as HrApprovalStatus;

      if (!VALID_DECISIONS.has(decision)) {
        return NextResponse.json(
          { success: false, error: "유효하지 않은 승인 상태입니다." },
          { status: 400 }
        );
      }

      const note = String(body.note || "").trim().slice(0, 300);

      // 현재 주간 집계 데이터 조회 (권한 범위 내 부서로 한정)
      const { rows } = await buildWeeklyApprovalRows(pool, weekStart, allowedIds);
      const rowByEmpId = new Map(rows.map((r) => [r.employeeId, r]));

      const targetRows = targetEmpIds
        .map((id) => rowByEmpId.get(id))
        .filter((r): r is NonNullable<typeof r> => Boolean(r));

      if (targetRows.length === 0) {
        return NextResponse.json(
          {
            success: false,
            error: "승인 권한이 있는 주간 승인 조직 구성원이 아닙니다.",
          },
          { status: 403 }
        );
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        for (const r of targetRows) {
          await client.query(
            `INSERT INTO hr_sa_weekly_approvals (
               employee_id, department_id, week_start, week_end,
               work_days, holiday_work_days, total_work_minutes, substitute_earned_days,
               status, approved_by, approved_by_name, approved_at, note, updated_at
             ) VALUES (
               $1::int, $2::int, $3::text, $4::text,
               $5::int, $6::int, $7::int, $8::numeric,
               $9::text, $10::int, $11::text, CASE WHEN $9::text = 'PENDING' THEN NULL ELSE NOW() END, $12::text, NOW()
             )
             ON CONFLICT (employee_id, week_start)
             DO UPDATE SET
               department_id = EXCLUDED.department_id,
               week_end = EXCLUDED.week_end,
               work_days = EXCLUDED.work_days,
               holiday_work_days = EXCLUDED.holiday_work_days,
               total_work_minutes = EXCLUDED.total_work_minutes,
               substitute_earned_days = EXCLUDED.substitute_earned_days,
               status = EXCLUDED.status,
               approved_by = EXCLUDED.approved_by,
               approved_by_name = EXCLUDED.approved_by_name,
               approved_at = EXCLUDED.approved_at,
               note = CASE WHEN EXCLUDED.note <> '' THEN EXCLUDED.note ELSE hr_sa_weekly_approvals.note END,
               updated_at = NOW()`,
            [
              r.employeeId,
              r.departmentId,
              weekStart,
              weekEnd,
              r.workDays,
              r.holidayWorkDays,
              r.totalWorkMinutes,
              r.substituteEarnedDays,
              decision,
              decision === "PENDING" ? null : actor.id,
              decision === "PENDING" ? "" : actor.name,
              note,
            ]
          );
        }
        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }

      return NextResponse.json({
        success: true,
        updatedCount: targetRows.length,
        decision,
      });
    }

    return NextResponse.json(
      { success: false, error: "지원하지 않는 요청 구분입니다." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/hr/weekly-approvals]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "주간 근태 승인 처리 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

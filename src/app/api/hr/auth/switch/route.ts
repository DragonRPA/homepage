import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import {
  buildHrSessionSetCookieHeader,
  getHrSessionFromRequest,
  signHrSessionToken,
} from "@/lib/hrStandaloneSession";
import type { HrRoleCode } from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

interface ActorCheckRow {
  id: number;
  employee_no: string;
  login_id: string;
  name: string;
  department_name: string;
  position_name: string;
  duty_name: string;
  role_code: string;
  perm_group_code: string;
}

async function loadAuthorizedSwitchActor(actorUid: number): Promise<ActorCheckRow | null> {
  const pool = getErpPool();
  const res = await pool.query<ActorCheckRow>(
    `SELECT e.id,
            e.employee_no,
            e.login_id,
            e.name,
            COALESCE(d.name, '미배정') AS department_name,
            e.position_name,
            COALESCE(e.duty_name, '') AS duty_name,
            e.role_code,
            COALESCE(pg.code, '') AS perm_group_code
     FROM hr_sa_employees e
     LEFT JOIN hr_sa_departments d ON d.id = e.department_id
     LEFT JOIN hr_sa_permission_groups pg ON pg.id = e.permission_group_id
     WHERE e.id = $1::int AND e.employment_status <> 'RESIGNED'
     LIMIT 1`,
    [actorUid]
  );
  const row = res.rows[0];
  if (!row) return null;

  const role = String(row.role_code || "").toUpperCase();
  const permCode = String(row.perm_group_code || "").toUpperCase();
  const duty = String(row.duty_name || "");
  const allowed =
    role === "ADMIN" ||
    permCode === "SYS_ADMIN" ||
    permCode === "HR_MANAGER" ||
    duty.includes("인사");

  return allowed ? row : null;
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

    const actorUid =
      session.impersonatorUid && Number(session.impersonatorUid) > 0
        ? Number(session.impersonatorUid)
        : Number(session.uid);
    const actor = await loadAuthorizedSwitchActor(actorUid);
    if (!actor) {
      return NextResponse.json(
        {
          success: false,
          error: "계정 전환 기능은 총괄관리자 또는 인사관리자만 사용할 수 있습니다.",
        },
        { status: 403 }
      );
    }

    const pool = getErpPool();
    const res = await pool.query(
      `SELECT e.id,
              e.employee_no,
              e.login_id,
              e.name,
              e.company_id,
              COALESCE(c.name, '') AS company_name,
              COALESCE(d.name, '미배정') AS department_name,
              e.position_name,
              e.duty_name,
              e.role_code,
              COALESCE(pg.name, '') AS permission_group_name
       FROM hr_sa_employees e
       LEFT JOIN hr_sa_companies c ON c.id = e.company_id
       LEFT JOIN hr_sa_departments d ON d.id = e.department_id
       LEFT JOIN hr_sa_permission_groups pg ON pg.id = e.permission_group_id
       WHERE e.employment_status <> 'RESIGNED'
       ORDER BY e.company_id ASC NULLS LAST, d.name ASC, e.name ASC`
    );

    const employees = res.rows.map((r) => ({
      id: Number(r.id),
      employeeNo: String(r.employee_no || ""),
      loginId: String(r.login_id || ""),
      name: String(r.name || ""),
      companyId: r.company_id !== null ? Number(r.company_id) : null,
      companyName: String(r.company_name || ""),
      departmentName: String(r.department_name || "미배정"),
      positionName: String(r.position_name || ""),
      dutyName: String(r.duty_name || ""),
      roleCode: String(r.role_code || "EMPLOYEE").toUpperCase() as HrRoleCode,
      permissionGroupName: String(r.permission_group_name || ""),
    }));

    return NextResponse.json({
      success: true,
      actor: {
        id: Number(actor.id),
        name: String(actor.name || ""),
        employeeNo: String(actor.employee_no || ""),
      },
      currentUid: Number(session.uid),
      isImpersonating: Boolean(session.impersonatorUid),
      employees,
    });
  } catch (err) {
    console.error("[GET /api/hr/auth/switch]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "전환 대상 구성원 목록 조회에 실패했습니다.",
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

    const actorUid =
      session.impersonatorUid && Number(session.impersonatorUid) > 0
        ? Number(session.impersonatorUid)
        : Number(session.uid);
    const actor = await loadAuthorizedSwitchActor(actorUid);
    if (!actor) {
      return NextResponse.json(
        {
          success: false,
          error: "계정 전환 기능은 총괄관리자 또는 인사관리자만 사용할 수 있습니다.",
        },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "SWITCH").toUpperCase();

    if (action === "RESTORE") {
      const token = await signHrSessionToken({
        uid: Number(actor.id),
        employeeNo: String(actor.employee_no || ""),
        loginId: String(actor.login_id || ""),
        name: String(actor.name || ""),
        departmentName: String(actor.department_name || "미배정"),
        positionName: String(actor.position_name || ""),
        roleCode: String(actor.role_code || "ADMIN").toUpperCase() as HrRoleCode,
      });

      return NextResponse.json(
        {
          success: true,
          restored: true,
          targetName: actor.name,
        },
        {
          headers: {
            "Set-Cookie": buildHrSessionSetCookieHeader(token),
          },
        }
      );
    }

    const targetEmployeeId = Number(body.targetEmployeeId || 0);
    if (!Number.isInteger(targetEmployeeId) || targetEmployeeId <= 0) {
      return NextResponse.json(
        { success: false, error: "전환할 구성원을 선택해 주세요." },
        { status: 400 }
      );
    }

    const pool = getErpPool();
    const targetRes = await pool.query<{
      id: number;
      employee_no: string;
      login_id: string;
      name: string;
      department_name: string;
      position_name: string;
      role_code: string;
    }>(
      `SELECT e.id,
              e.employee_no,
              e.login_id,
              e.name,
              COALESCE(d.name, '미배정') AS department_name,
              e.position_name,
              e.role_code
       FROM hr_sa_employees e
       LEFT JOIN hr_sa_departments d ON d.id = e.department_id
       WHERE e.id = $1::int AND e.employment_status <> 'RESIGNED'
       LIMIT 1`,
      [targetEmployeeId]
    );
    const target = targetRes.rows[0];
    if (!target) {
      return NextResponse.json(
        { success: false, error: "전환할 재직 구성원을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    const isReturningToSelf = Number(target.id) === Number(actor.id);
    const token = await signHrSessionToken({
      uid: Number(target.id),
      employeeNo: String(target.employee_no || ""),
      loginId: String(target.login_id || ""),
      name: String(target.name || ""),
      departmentName: String(target.department_name || "미배정"),
      positionName: String(target.position_name || ""),
      roleCode: String(target.role_code || "EMPLOYEE").toUpperCase() as HrRoleCode,
      ...(isReturningToSelf
        ? {}
        : {
            impersonatorUid: Number(actor.id),
            impersonatorName: String(actor.name || ""),
          }),
    });

    return NextResponse.json(
      {
        success: true,
        restored: isReturningToSelf,
        targetId: Number(target.id),
        targetName: String(target.name || ""),
      },
      {
        headers: {
          "Set-Cookie": buildHrSessionSetCookieHeader(token),
        },
      }
    );
  } catch (err) {
    console.error("[POST /api/hr/auth/switch]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "계정 전환 처리 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

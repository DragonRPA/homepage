import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import {
  buildHrSessionClearCookieHeader,
  extractHrRequestClientIp,
  getHrSessionFromRequest,
} from "@/lib/hrStandaloneSession";
import type { HrRoleCode, HrSessionUser } from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

interface SessionUserRow {
  id: number;
  employee_no: string;
  login_id: string;
  name: string;
  department_id: number | null;
  department_name: string | null;
  position_name: string;
  duty_name: string;
  role_code: string;
  employment_status: string;
  email: string;
  phone: string;
}

export async function GET(req: Request) {
  try {
    await ensureHrStandaloneSchema();

    const clientIp = extractHrRequestClientIp(req);
    const session = await getHrSessionFromRequest(req);

    if (!session) {
      return NextResponse.json({
        success: true,
        authenticated: false,
        user: null,
        clientIp,
      });
    }

    const pool = getErpPool();
    const res = await pool.query<SessionUserRow>(
      `SELECT
         e.id,
         e.employee_no,
         e.login_id,
         e.name,
         e.department_id,
         d.name AS department_name,
         e.position_name,
         e.duty_name,
         e.role_code,
         e.employment_status,
         e.email,
         e.phone
       FROM hr_sa_employees e
       LEFT JOIN hr_sa_departments d ON d.id = e.department_id
       WHERE e.id = $1 AND e.employment_status <> 'RESIGNED'
       LIMIT 1`,
      [session.uid]
    );

    const row = res.rows[0];
    if (!row) {
      return NextResponse.json(
        {
          success: true,
          authenticated: false,
          user: null,
          clientIp,
        },
        {
          headers: {
            "Set-Cookie": buildHrSessionClearCookieHeader(),
          },
        }
      );
    }

    const user: HrSessionUser = {
      id: Number(row.id),
      employeeNo: String(row.employee_no || ""),
      loginId: String(row.login_id || ""),
      name: String(row.name || ""),
      departmentId: row.department_id !== null ? Number(row.department_id) : null,
      departmentName: String(row.department_name || "미배정"),
      positionName: String(row.position_name || ""),
      dutyName: String(row.duty_name || ""),
      roleCode: String(row.role_code || "EMPLOYEE").toUpperCase() as HrRoleCode,
      email: String(row.email || ""),
      phone: String(row.phone || ""),
    };

    return NextResponse.json({
      success: true,
      authenticated: true,
      user,
      clientIp,
    });
  } catch (err) {
    console.error("[GET /api/hr/auth/session]", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "세션 조회 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

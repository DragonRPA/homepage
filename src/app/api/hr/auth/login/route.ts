import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { verifyPassword } from "@/lib/piiCrypto";
import {
  buildHrSessionSetCookieHeader,
  signHrSessionToken,
} from "@/lib/hrStandaloneSession";
import type { HrRoleCode, HrSessionUser } from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

interface LoginRow {
  id: number;
  employee_no: string;
  login_id: string;
  password_hash: string;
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

export async function POST(req: Request) {
  try {
    await ensureHrStandaloneSchema();

    const body = (await req.json().catch(() => ({}))) as {
      loginId?: string;
      password?: string;
    };

    const loginId = String(body.loginId || "").trim();
    const password = String(body.password || "").trim();

    if (!loginId || !password) {
      return NextResponse.json(
        { success: false, error: "아이디와 비밀번호를 모두 입력해 주세요." },
        { status: 400 }
      );
    }

    const pool = getErpPool();
    const res = await pool.query<LoginRow>(
      `SELECT
         e.id,
         e.employee_no,
         e.login_id,
         e.password_hash,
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
       WHERE e.login_id = $1
       LIMIT 1`,
      [loginId]
    );

    const row = res.rows[0];
    if (!row) {
      return NextResponse.json(
        { success: false, error: "아이디 또는 비밀번호가 일치하지 않습니다." },
        { status: 401 }
      );
    }

    if (row.employment_status === "RESIGNED") {
      return NextResponse.json(
        { success: false, error: "퇴직 처리된 계정입니다. 인사담당자에게 문의해 주세요." },
        { status: 403 }
      );
    }

    const matched = verifyPassword(password, row.password_hash);
    if (!matched) {
      return NextResponse.json(
        { success: false, error: "아이디 또는 비밀번호가 일치하지 않습니다." },
        { status: 401 }
      );
    }

    const roleCode = String(row.role_code || "EMPLOYEE").toUpperCase() as HrRoleCode;
    const user: HrSessionUser = {
      id: Number(row.id),
      employeeNo: String(row.employee_no || ""),
      loginId: String(row.login_id || ""),
      name: String(row.name || ""),
      departmentId: row.department_id !== null ? Number(row.department_id) : null,
      departmentName: String(row.department_name || "미배정"),
      positionName: String(row.position_name || ""),
      dutyName: String(row.duty_name || ""),
      roleCode,
      email: String(row.email || ""),
      phone: String(row.phone || ""),
    };

    const token = await signHrSessionToken({
      uid: user.id,
      employeeNo: user.employeeNo,
      loginId: user.loginId,
      name: user.name,
      departmentName: user.departmentName,
      positionName: user.positionName,
      roleCode: user.roleCode,
    });

    return NextResponse.json(
      { success: true, user },
      {
        status: 200,
        headers: {
          "Set-Cookie": buildHrSessionSetCookieHeader(token),
        },
      }
    );
  } catch (err) {
    console.error("[POST /api/hr/auth/login]", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "로그인 처리 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

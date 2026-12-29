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

interface PhoneLookupRow {
  id: number;
  name: string;
  company_name: string | null;
  department_name: string | null;
  position_name: string;
}

function normalizePhoneDigits(raw: string): string {
  return String(raw || "").replace(/[^0-9]/g, "");
}

/**
 * GET /api/hr/auth/login?phone=01012345678
 * 모바일 로그인 시 휴대전화번호 오입력 방지를 위해 소속회사·부서·성명을 사전 조회한다.
 */
export async function GET(req: Request) {
  try {
    await ensureHrStandaloneSchema();

    const url = new URL(req.url);
    const digits = normalizePhoneDigits(url.searchParams.get("phone") || "");

    if (digits.length < 10 || digits.length > 11) {
      return NextResponse.json({
        success: true,
        matched: false,
        multiple: false,
        employee: null,
      });
    }

    const pool = getErpPool();
    const res = await pool.query<PhoneLookupRow>(
      `SELECT
         e.id,
         e.name,
         COALESCE(c.name, '') AS company_name,
         COALESCE(d.name, '미배정') AS department_name,
         COALESCE(e.position_name, '') AS position_name
       FROM hr_sa_employees e
       LEFT JOIN hr_sa_companies c ON c.id = e.company_id
       LEFT JOIN hr_sa_departments d ON d.id = e.department_id
       WHERE e.employment_status <> 'RESIGNED'
         AND regexp_replace(COALESCE(e.phone, ''), '[^0-9]', '', 'g') = $1
       ORDER BY e.id ASC
       LIMIT 2`,
      [digits]
    );

    if (res.rows.length === 0) {
      return NextResponse.json({
        success: true,
        matched: false,
        multiple: false,
        employee: null,
      });
    }

    if (res.rows.length > 1) {
      return NextResponse.json({
        success: true,
        matched: false,
        multiple: true,
        employee: null,
      });
    }

    const row = res.rows[0];
    return NextResponse.json({
      success: true,
      matched: true,
      multiple: false,
      employee: {
        companyName: String(row.company_name || ""),
        departmentName: String(row.department_name || "미배정"),
        name: String(row.name || ""),
        positionName: String(row.position_name || ""),
      },
    });
  } catch (err) {
    console.error("[GET /api/hr/auth/login]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "휴대전화번호 조회 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    await ensureHrStandaloneSchema();

    const body = (await req.json().catch(() => ({}))) as {
      loginId?: string;
      password?: string;
      loginMode?: "MOBILE" | "DESKTOP";
    };

    const loginId = String(body.loginId || "").trim();
    const password = String(body.password || "").trim();
    const loginMode = body.loginMode === "MOBILE" ? "MOBILE" : "DESKTOP";

    if (!loginId || !password) {
      return NextResponse.json(
        {
          success: false,
          error:
            loginMode === "MOBILE"
              ? "휴대전화번호와 비밀번호를 모두 입력해 주세요."
              : "아이디와 비밀번호를 모두 입력해 주세요.",
        },
        { status: 400 }
      );
    }

    const pool = getErpPool();
    const phoneDigits = normalizePhoneDigits(loginId);

    const baseSelect = `
       SELECT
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
       LEFT JOIN hr_sa_departments d ON d.id = e.department_id`;

    let row: LoginRow | undefined;

    if (loginMode === "MOBILE") {
      if (phoneDigits.length < 10 || phoneDigits.length > 11) {
        return NextResponse.json(
          {
            success: false,
            error: "올바른 휴대전화번호(10~11자리)를 입력해 주세요.",
          },
          { status: 400 }
        );
      }

      const phoneRes = await pool.query<LoginRow>(
        `${baseSelect}
         WHERE e.employment_status <> 'RESIGNED'
           AND regexp_replace(COALESCE(e.phone, ''), '[^0-9]', '', 'g') = $1
         ORDER BY e.id ASC
         LIMIT 2`,
        [phoneDigits]
      );

      if (phoneRes.rows.length > 1) {
        return NextResponse.json(
          {
            success: false,
            error:
              "동일한 휴대전화번호가 복수 계정에 등록되어 있습니다. 인사담당자에게 문의해 주세요.",
          },
          { status: 409 }
        );
      }

      row = phoneRes.rows[0];
      if (!row) {
        return NextResponse.json(
          {
            success: false,
            error: "휴대전화번호 또는 비밀번호가 일치하지 않습니다.",
          },
          { status: 401 }
        );
      }
    } else {
      const idRes = await pool.query<LoginRow>(
        `${baseSelect}
         WHERE e.login_id = $1
         LIMIT 1`,
        [loginId]
      );
      row = idRes.rows[0];

      if (!row && phoneDigits.length >= 10 && phoneDigits.length <= 11) {
        const phoneRes = await pool.query<LoginRow>(
          `${baseSelect}
           WHERE e.employment_status <> 'RESIGNED'
             AND regexp_replace(COALESCE(e.phone, ''), '[^0-9]', '', 'g') = $1
           ORDER BY e.id ASC
           LIMIT 2`,
          [phoneDigits]
        );
        if (phoneRes.rows.length === 1) {
          row = phoneRes.rows[0];
        }
      }

      if (!row) {
        return NextResponse.json(
          { success: false, error: "아이디 또는 비밀번호가 일치하지 않습니다." },
          { status: 401 }
        );
      }
    }

    if (row.employment_status === "RESIGNED") {
      return NextResponse.json(
        {
          success: false,
          error: "퇴직 처리된 계정입니다. 인사담당자에게 문의해 주세요.",
        },
        { status: 403 }
      );
    }

    const matched = verifyPassword(password, row.password_hash);
    if (!matched) {
      return NextResponse.json(
        {
          success: false,
          error:
            loginMode === "MOBILE"
              ? "휴대전화번호 또는 비밀번호가 일치하지 않습니다."
              : "아이디 또는 비밀번호가 일치하지 않습니다.",
        },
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
        error:
          err instanceof Error
            ? err.message
            : "로그인 처리 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

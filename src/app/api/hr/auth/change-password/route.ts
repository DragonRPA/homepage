import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import { hashPassword, verifyPassword } from "@/lib/piiCrypto";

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

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const currentPassword = String(body.currentPassword || "").trim();
    const newPassword = String(body.newPassword || "").trim();

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { success: false, error: "현재 비밀번호와 새 비밀번호를 모두 입력하십시오." },
        { status: 400 }
      );
    }
    if (newPassword.length < 4) {
      return NextResponse.json(
        { success: false, error: "새 비밀번호는 4자 이상 입력하십시오." },
        { status: 400 }
      );
    }
    if (newPassword === "1111") {
      return NextResponse.json(
        { success: false, error: "초기 비밀번호(1111)가 아닌 다른 비밀번호를 설정하십시오." },
        { status: 400 }
      );
    }
    if (newPassword === currentPassword) {
      return NextResponse.json(
        { success: false, error: "현재 비밀번호와 다른 비밀번호를 입력하십시오." },
        { status: 400 }
      );
    }

    const pool = getErpPool();
    const empRes = await pool.query<{ id: number; password_hash: string }>(
      `SELECT id, password_hash
       FROM hr_sa_employees
       WHERE id = $1 AND employment_status <> 'RESIGNED'
       LIMIT 1`,
      [session.uid]
    );
    const emp = empRes.rows[0];
    if (!emp) {
      return NextResponse.json(
        { success: false, error: "유효하지 않은 사용자 계정입니다." },
        { status: 401 }
      );
    }

    if (!verifyPassword(currentPassword, emp.password_hash)) {
      return NextResponse.json(
        { success: false, error: "현재 비밀번호가 일치하지 않습니다." },
        { status: 400 }
      );
    }

    const nextHash = hashPassword(newPassword);
    await pool.query(
      `UPDATE hr_sa_employees
       SET password_hash = $2,
           must_change_password = FALSE,
           password_changed_at = NOW()
       WHERE id = $1`,
      [emp.id, nextHash]
    );

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[POST /api/hr/auth/change-password]", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "비밀번호 변경에 실패했습니다.",
      },
      { status: 500 }
    );
  }
}

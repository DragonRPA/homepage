import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { buildHrSessionClearCookieHeader } from "@/lib/hrStandaloneSession";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    await ensureHrStandaloneSchema();

    return NextResponse.json(
      { success: true },
      {
        status: 200,
        headers: {
          "Set-Cookie": buildHrSessionClearCookieHeader(),
        },
      }
    );
  } catch (err) {
    console.error("[POST /api/hr/auth/logout]", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "로그아웃 처리 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

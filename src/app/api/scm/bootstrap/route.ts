import { NextRequest, NextResponse } from "next/server";
import { getErpPool } from "@/lib/supabaseErp";
import { ensureScmDemoReady } from "@/lib/scmDemoSchema";
import { buildScmBootstrapPayload, ScmDomainError } from "@/lib/scmDemoDomain";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  let client;
  try {
    await ensureScmDemoReady();
    const pool = getErpPool();
    client = await pool.connect();

    const userId = req.nextUrl.searchParams.get("userId");
    const vendorToken = req.nextUrl.searchParams.get("vendorToken");

    const payload = await buildScmBootstrapPayload(client, userId, vendorToken);

    return NextResponse.json(
      { ok: true, payload },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    console.error("[/api/scm/bootstrap] error:", err);
    const status = err instanceof ScmDomainError ? err.statusCode : 500;
    const message =
      err instanceof Error ? err.message : "SCM 초기 데이터 조회 중 오류가 발생했습니다.";
    return NextResponse.json({ ok: false, error: message }, { status });
  } finally {
    if (client) client.release();
  }
}

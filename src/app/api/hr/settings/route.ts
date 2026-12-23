import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import type { HrRoleCode } from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

const DEFAULT_MOBILE_FRAUD_NOTICE_TITLE = "근태 기록 및 단말기 이용 안내";
const DEFAULT_MOBILE_FRAUD_NOTICE_BODY = [
  "· 본인 단말기 이용: 등록된 본인 스마트폰(1인 1단말기)에서 출퇴근을 기록합니다.",
  "· 단말기 불일치 시 제한: 등록된 기기와 다른 단말기에서는 출퇴근 처리가 제한되며, 확인을 위해 시도 이력이 기록됩니다.",
  "· 기기 교체 안내: 스마트폰을 교체한 경우 지문 또는 Face ID 확인을 거쳐 기기 변경 후 이용하십시오.",
  "· 위치·IP 확인: 정확한 근태 관리를 위해 출퇴근 시 GPS 위치와 접속 IP가 함께 기록됩니다.",
].join("\n");

const KEY_TITLE = "mobile_fraud_notice_title";
const KEY_BODY = "mobile_fraud_notice_body";

export async function GET() {
  try {
    await ensureHrStandaloneSchema();
    const pool = getErpPool();
    const res = await pool.query<{
      setting_key: string;
      setting_value: string;
      updated_by: string;
      updated_at: Date | string | null;
    }>(
      `SELECT setting_key, setting_value, updated_by, updated_at
       FROM hr_sa_settings
       WHERE setting_key IN ($1, $2)`,
      [KEY_TITLE, KEY_BODY]
    );

    const map = new Map<string, { value: string; updatedBy: string; updatedAt: string | null }>();
    for (const r of res.rows) {
      map.set(r.setting_key, {
        value: String(r.setting_value ?? ""),
        updatedBy: String(r.updated_by || ""),
        updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null,
      });
    }

    const titleEntry = map.get(KEY_TITLE);
    const bodyEntry = map.get(KEY_BODY);

    return NextResponse.json({
      success: true,
      mobileFraudNoticeTitle: titleEntry
        ? titleEntry.value
        : DEFAULT_MOBILE_FRAUD_NOTICE_TITLE,
      mobileFraudNoticeBody: bodyEntry
        ? bodyEntry.value
        : DEFAULT_MOBILE_FRAUD_NOTICE_BODY,
      updatedBy: bodyEntry?.updatedBy || titleEntry?.updatedBy || "",
      updatedAt: bodyEntry?.updatedAt || titleEntry?.updatedAt || null,
      defaults: {
        mobileFraudNoticeTitle: DEFAULT_MOBILE_FRAUD_NOTICE_TITLE,
        mobileFraudNoticeBody: DEFAULT_MOBILE_FRAUD_NOTICE_BODY,
      },
    });
  } catch (err) {
    console.error("[GET /api/hr/settings]", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "설정 조회에 실패했습니다.",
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

    const meRole = String(me.role_code || "EMPLOYEE").toUpperCase() as HrRoleCode;
    if (meRole !== "ADMIN" && meRole !== "MANAGER") {
      return NextResponse.json(
        { success: false, error: "인사담당자 또는 관리자 권한이 필요합니다." },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const title = String(body.mobileFraudNoticeTitle ?? "").trim().slice(0, 120);
    const content = String(body.mobileFraudNoticeBody ?? "").trim().slice(0, 3000);

    await pool.query(
      `INSERT INTO hr_sa_settings (setting_key, setting_value, updated_by, updated_at)
       VALUES ($1, $2, $3, NOW()), ($4, $5, $3, NOW())
       ON CONFLICT (setting_key) DO UPDATE SET
         setting_value = EXCLUDED.setting_value,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [KEY_TITLE, title, me.name, KEY_BODY, content]
    );

    return NextResponse.json({
      success: true,
      mobileFraudNoticeTitle: title,
      mobileFraudNoticeBody: content,
      updatedBy: me.name,
    });
  } catch (err) {
    console.error("[POST /api/hr/settings]", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "설정 저장에 실패했습니다.",
      },
      { status: 500 }
    );
  }
}

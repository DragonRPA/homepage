import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import type { HrRoleCode } from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

const DEFAULT_MOBILE_FRAUD_NOTICE_TITLE = "근태 기록 및 단말기 이용 안내";
const DEFAULT_MOBILE_FRAUD_NOTICE_BODY = [
  "· 본인 단말기 이용: 본인 스마트폰으로 출퇴근을 기록하며, 출퇴근 시 단말기 식별 정보·GPS 위치·접속 IP가 자동 기록됩니다.",
  "· 이상 기록 점검: 동일 단말기 복수 계정 사용이나 단말기 불일치 이력은 인사팀 자동검사 대상에 포함됩니다.",
  "· 초기 비밀번호 변경: 최초 로그인 후 보안을 위해 초기 비밀번호(1111)를 본인 비밀번호로 변경해 주십시오.",
].join("\n");

const KEY_TITLE = "mobile_fraud_notice_title";
const KEY_BODY = "mobile_fraud_notice_body";
const KEY_PROMO_Q1 = "leave_promo_q1_enabled";
const KEY_PROMO_Q2 = "leave_promo_q2_enabled";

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
       WHERE setting_key IN ($1, $2, $3, $4)`,
      [KEY_TITLE, KEY_BODY, KEY_PROMO_Q1, KEY_PROMO_Q2]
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
    const q1Entry = map.get(KEY_PROMO_Q1);
    const q2Entry = map.get(KEY_PROMO_Q2);

    return NextResponse.json({
      success: true,
      mobileFraudNoticeTitle: titleEntry
        ? titleEntry.value
        : DEFAULT_MOBILE_FRAUD_NOTICE_TITLE,
      mobileFraudNoticeBody: bodyEntry
        ? bodyEntry.value
        : DEFAULT_MOBILE_FRAUD_NOTICE_BODY,
      leavePromoQ1Enabled: q1Entry ? q1Entry.value !== "false" : true,
      leavePromoQ2Enabled: q2Entry ? q2Entry.value !== "false" : true,
      leavePromoQ3Required: true,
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
    const updates: Array<[string, string]> = [];

    if ("mobileFraudNoticeTitle" in body || "mobileFraudNoticeBody" in body) {
      const title = String(body.mobileFraudNoticeTitle ?? "").trim().slice(0, 120);
      const content = String(body.mobileFraudNoticeBody ?? "").trim().slice(0, 3000);
      updates.push([KEY_TITLE, title], [KEY_BODY, content]);
    }
    if (typeof body.leavePromoQ1Enabled === "boolean") {
      updates.push([KEY_PROMO_Q1, body.leavePromoQ1Enabled ? "true" : "false"]);
    }
    if (typeof body.leavePromoQ2Enabled === "boolean") {
      updates.push([KEY_PROMO_Q2, body.leavePromoQ2Enabled ? "true" : "false"]);
    }

    if (updates.length === 0) {
      return NextResponse.json(
        { success: false, error: "저장할 설정 항목이 없습니다." },
        { status: 400 }
      );
    }

    for (const [k, v] of updates) {
      await pool.query(
        `INSERT INTO hr_sa_settings (setting_key, setting_value, updated_by, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (setting_key) DO UPDATE SET
           setting_value = EXCLUDED.setting_value,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()`,
        [k, v, me.name]
      );
    }

    return NextResponse.json({
      success: true,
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

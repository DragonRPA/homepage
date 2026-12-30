import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import type {
  HrLeavePlanEntry,
  HrLeavePlanReviewStatus,
  HrLeavePromotionRecord,
  HrLeavePromotionStatus,
  HrRoleCode,
} from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

function toIsoOrNull(val: unknown): string | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(String(val));
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

function parsePlanItems(raw: unknown): HrLeavePlanEntry[] {
  let arr: unknown[] = [];
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) arr = parsed;
    } catch {
      arr = [];
    }
  } else if (Array.isArray(raw)) {
    arr = raw;
  }
  const out: HrLeavePlanEntry[] = [];
  for (const item of arr) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const date = String(rec.date || "").trim();
    if (!YMD_RE.test(date)) continue;
    const rawType = String(rec.type || "ANNUAL").toUpperCase();
    const type: HrLeavePlanEntry["type"] =
      rawType === "HALF_AM"
        ? "HALF_AM"
        : rawType === "HALF_PM"
        ? "HALF_PM"
        : "ANNUAL";
    const days = type === "ANNUAL" ? 1 : 0.5;
    out.push({ date, type, days });
  }
  out.sort((a, b) => a.date.localeCompare(b.date));
  return out;
}

function mapPromotionRow(r: Record<string, unknown>): HrLeavePromotionRecord {
  const q = Number(r.quarter || 1);
  return {
    id: Number(r.id),
    promoYear: Number(r.promo_year),
    quarter: (q === 2 ? 2 : q === 3 ? 3 : 1) as 1 | 2 | 3,
    employeeId: Number(r.employee_id),
    employeeNo: String(r.employee_no || ""),
    employeeName: String(r.employee_name || ""),
    companyId:
      r.company_id !== null && r.company_id !== undefined
        ? Number(r.company_id)
        : null,
    companyName: String(r.company_name || ""),
    departmentName: String(r.department_name || "미배정"),
    positionName: String(r.position_name || ""),
    grantedDays: Number(r.granted_days || 0),
    usedDays: Number(r.used_days || 0),
    remainingDays: Number(r.remaining_days || 0),
    planRequired: Boolean(r.plan_required),
    noticeTitle: String(r.notice_title || ""),
    noticeBody: String(r.notice_body || ""),
    dueDate: String(r.due_date || ""),
    displayStartDate: String(r.display_start_date || ""),
    displayEndDate: String(r.display_end_date || ""),
    status: String(r.status || "SENT").toUpperCase() as HrLeavePromotionStatus,
    acknowledgedAt: toIsoOrNull(r.acknowledged_at),
    planItems: parsePlanItems(r.plan_items_json),
    plannedDays: Number(r.planned_days || 0),
    planNote: String(r.plan_note || ""),
    planSubmittedAt: toIsoOrNull(r.plan_submitted_at),
    reviewStatus: String(
      r.review_status || "PENDING"
    ).toUpperCase() as HrLeavePlanReviewStatus,
    reviewComment: String(r.review_comment || ""),
    reviewedByName: String(r.reviewed_by_name || ""),
    reviewedAt: toIsoOrNull(r.reviewed_at),
    sentByName: String(r.sent_by_name || ""),
    createdAt: toIsoOrNull(r.created_at) || new Date().toISOString(),
  };
}

function defaultNoticeText(year: number, quarter: 1 | 2 | 3): { title: string; body: string; dueDate: string } {
  if (quarter === 3) {
    return {
      title: `${year}년 3분기말 잔여연차 사용촉진 및 사용계획서 제출 안내`,
      body: `${year}년 3분기말 기준 미사용 연차 일수를 안내드립니다. 기한 내 잔여연차 사용계획서(사용 예정일)를 입력하여 제출해 주시기 바랍니다.`,
      dueDate: `${year}-10-10`,
    };
  }
  return {
    title: `${year}년 ${quarter}분기말 연차사용 현황 및 사용촉진 안내`,
    body: `${year}년 ${quarter}분기말 기준 연차 사용 현황을 안내드립니다. 계획적인 휴가 사용을 위해 잔여 연차를 확인하시고 활용해 주시기 바랍니다.`,
    dueDate: quarter === 1 ? `${year}-04-10` : `${year}-07-10`,
  };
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

    const pool = getErpPool();
    const meRes = await pool.query<{ id: number; role_code: string }>(
      `SELECT id, role_code FROM hr_sa_employees WHERE id = $1 AND employment_status <> 'RESIGNED' LIMIT 1`,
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
    const isManagerOrAdmin = meRole === "ADMIN" || meRole === "MANAGER";

    const url = new URL(req.url);
    const yearParam = Number(url.searchParams.get("year") || 0);
    const quarterParam = Number(url.searchParams.get("quarter") || 0);

    const params: unknown[] = [];
    const conds: string[] = [];
    if (!isManagerOrAdmin) {
      params.push(Number(me.id));
      conds.push(`p.employee_id = $${params.length}`);
    }
    if (yearParam >= 2020 && yearParam <= 2100) {
      params.push(yearParam);
      conds.push(`p.promo_year = $${params.length}`);
    }
    if (quarterParam >= 1 && quarterParam <= 3) {
      params.push(quarterParam);
      conds.push(`p.quarter = $${params.length}`);
    }

    const whereSql = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
    const res = await pool.query<Record<string, unknown>>(
      `SELECT p.*,
              e.employee_no,
              e.name AS employee_name,
              e.company_id,
              COALESCE(c.name, '') AS company_name,
              COALESCE(d.name, '미배정') AS department_name,
              e.position_name
       FROM hr_sa_leave_promotions p
       JOIN hr_sa_employees e ON e.id = p.employee_id
       LEFT JOIN hr_sa_companies c ON c.id = e.company_id
       LEFT JOIN hr_sa_departments d ON d.id = e.department_id
       ${whereSql}
       ORDER BY p.promo_year DESC, p.quarter DESC, e.id ASC`,
      params
    );

    return NextResponse.json({
      success: true,
      promotions: res.rows.map(mapPromotionRow),
    });
  } catch (err) {
    console.error("[GET /api/hr/leave-promotions]", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "연차촉진 조회에 실패했습니다.",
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
      `SELECT id, name, role_code FROM hr_sa_employees WHERE id = $1 AND employment_status <> 'RESIGNED' LIMIT 1`,
      [session.uid]
    );
    const me = meRes.rows[0];
    if (!me) {
      return NextResponse.json(
        { success: false, error: "유효하지 않은 사용자 계정입니다." },
        { status: 401 }
      );
    }

    const meId = Number(me.id);
    const meRole = String(me.role_code || "EMPLOYEE").toUpperCase() as HrRoleCode;
    const isManagerOrAdmin = meRole === "ADMIN" || meRole === "MANAGER";

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "").toUpperCase();

    // 1. 인사담당자·관리자: 1~3분기말 연차사용 촉진 안내 일괄 발송
    if (action === "SEND_BATCH") {
      if (!isManagerOrAdmin) {
        return NextResponse.json(
          { success: false, error: "연차촉진 발송은 인사담당자 또는 관리자 권한이 필요합니다." },
          { status: 403 }
        );
      }

      const promoYear = Number(body.promoYear || new Date().getFullYear());
      const rawQuarter = Number(body.quarter || 0);
      if (!Number.isInteger(promoYear) || promoYear < 2020 || promoYear > 2100) {
        return NextResponse.json(
          { success: false, error: "올바른 연도를 입력하십시오." },
          { status: 400 }
        );
      }
      if (rawQuarter !== 1 && rawQuarter !== 2 && rawQuarter !== 3) {
        return NextResponse.json(
          { success: false, error: "분기는 1, 2, 3분기 중 선택하십시오." },
          { status: 400 }
        );
      }
      const quarter = rawQuarter as 1 | 2 | 3;
      const planRequired = quarter === 3;

      // 1·2분기말은 인사관리자 고지 설정이 켜져 있는 경우에만 발송 가능 (3분기말은 필수 고지)
      if (quarter === 1 || quarter === 2) {
        const settingKey =
          quarter === 1 ? "leave_promo_q1_enabled" : "leave_promo_q2_enabled";
        const cfgRes = await pool.query<{ setting_value: string }>(
          `SELECT setting_value FROM hr_sa_settings WHERE setting_key = $1 LIMIT 1`,
          [settingKey]
        );
        if (cfgRes.rows[0] && cfgRes.rows[0].setting_value === "false") {
          return NextResponse.json(
            {
              success: false,
              error: `${quarter}분기말 연차사용 촉진 고지가 비활성화되어 있습니다. 고지 설정을 켠 후 진행하십시오.`,
            },
            { status: 400 }
          );
        }
      }
      const companyId =
        body.companyId !== null && body.companyId !== undefined && Number(body.companyId) > 0
          ? Number(body.companyId)
          : null;
      const includeZero = Boolean(body.includeZeroRemaining);

      const defaults = defaultNoticeText(promoYear, quarter);
      const noticeTitle = String(body.noticeTitle || "").trim().slice(0, 200) || defaults.title;
      const noticeBody = String(body.noticeBody || "").trim().slice(0, 3000) || defaults.body;
      const dueDate = String(body.dueDate || "").trim() || defaults.dueDate;
      if (dueDate && !YMD_RE.test(dueDate)) {
        return NextResponse.json(
          { success: false, error: "제출·확인 기한 형식이 올바르지 않습니다." },
          { status: 400 }
        );
      }
      const displayStartDate = String(body.displayStartDate || "").trim();
      const displayEndDate = String(body.displayEndDate || "").trim();
      if (
        (displayStartDate && !YMD_RE.test(displayStartDate)) ||
        (displayEndDate && !YMD_RE.test(displayEndDate))
      ) {
        return NextResponse.json(
          { success: false, error: "안내 노출 기간(시작일·종료일) 형식이 올바르지 않습니다." },
          { status: 400 }
        );
      }
      if (displayStartDate && displayEndDate && displayEndDate < displayStartDate) {
        return NextResponse.json(
          { success: false, error: "안내 노출 종료일은 시작일 이후여야 합니다." },
          { status: 400 }
        );
      }

      const empRes = await pool.query<{
        id: number;
        annual_leave_granted: string;
        used_days: string;
      }>(
        `SELECT e.id,
                COALESCE(e.annual_leave_granted, 0)::text AS annual_leave_granted,
                COALESCE((
                  SELECT SUM(r.deduct_days)
                  FROM hr_sa_requests r
                  WHERE r.employee_id = e.id
                    AND r.status = 'APPROVED'
                    AND r.deduct_days > 0
                    AND r.start_date >= $1
                    AND r.start_date <= $2
                ), 0)::text AS used_days
         FROM hr_sa_employees e
         WHERE e.employment_status = 'ACTIVE'
           AND ($3::int IS NULL OR e.company_id = $3::int)
         ORDER BY e.id ASC`,
        [`${promoYear}-01-01`, `${promoYear}-12-31`, companyId]
      );

      let sentCount = 0;
      let skippedZero = 0;
      let boardPostId: number | null = null;

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        for (const emp of empRes.rows) {
          const granted = Math.round(Number(emp.annual_leave_granted || 0) * 10) / 10;
          const used = Math.round(Number(emp.used_days || 0) * 10) / 10;
          const remaining = Math.max(0, Math.round((granted - used) * 10) / 10);
          if (!includeZero && remaining <= 0) {
            skippedZero += 1;
            continue;
          }
          await client.query(
            `INSERT INTO hr_sa_leave_promotions (
               promo_year, quarter, employee_id,
               granted_days, used_days, remaining_days,
               plan_required, notice_title, notice_body, due_date,
               display_start_date, display_end_date,
               status, sent_by_name, updated_at
             ) VALUES (
               $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'SENT', $13, NOW()
             )
             ON CONFLICT (promo_year, quarter, employee_id) DO UPDATE SET
               granted_days = EXCLUDED.granted_days,
               used_days = EXCLUDED.used_days,
               remaining_days = EXCLUDED.remaining_days,
               plan_required = EXCLUDED.plan_required,
               notice_title = EXCLUDED.notice_title,
               notice_body = EXCLUDED.notice_body,
               due_date = EXCLUDED.due_date,
               display_start_date = EXCLUDED.display_start_date,
               display_end_date = EXCLUDED.display_end_date,
               sent_by_name = EXCLUDED.sent_by_name,
               updated_at = NOW()`,
            [
              promoYear,
              quarter,
              Number(emp.id),
              granted,
              used,
              remaining,
              planRequired,
              noticeTitle,
              noticeBody,
              dueDate,
              displayStartDate,
              displayEndDate,
              me.name,
            ]
          );
          sentCount += 1;
        }

        // 고지 수단: 메일 발송 없이 사내공지 게시판(필독·상단고정)에 자동 등록
        if (sentCount > 0) {
          const boardContent = [
            noticeBody,
            "",
            `· 대상 분기: ${promoYear}년 ${quarter}분기말 (${sentCount}명 대상)`,
            `· 확인·제출 기한: ${dueDate || "-"}`,
            planRequired
              ? "· 제출 방법: 모바일 웹앱 [근태신청] 탭 상단에서 잔여연차 사용계획서를 입력·제출해 주십시오."
              : "· 확인 방법: 모바일 웹앱 [근태신청] 탭 상단에서 본인 잔여연차를 확인 후 열람 확인을 눌러 주십시오.",
          ].join("\n");

          const postIns = await client.query<{ id: number }>(
            `INSERT INTO hr_sa_board_posts (
               board_category, board_name, title, content,
               is_pinned, require_read_receipt, attachment_name, author_id
             ) VALUES ('NOTICE', '사내공지', $1, $2, TRUE, TRUE, '', $3)
             RETURNING id`,
            [noticeTitle, boardContent, meId]
          );
          boardPostId = Number(postIns.rows[0].id);
        }

        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }

      return NextResponse.json({
        success: true,
        sentCount,
        skippedZero,
        boardPostId,
        promoYear,
        quarter,
        planRequired,
      });
    }

    // 1-2. 인사담당자·관리자: 분기별 안내 노출 기간 변경 또는 즉시 내리기(비노출)
    if (action === "UPDATE_DISPLAY_PERIOD") {
      if (!isManagerOrAdmin) {
        return NextResponse.json(
          { success: false, error: "노출 기간 변경은 인사담당자 또는 관리자 권한이 필요합니다." },
          { status: 403 }
        );
      }
      const promoYear = Number(body.promoYear || 0);
      const quarter = Number(body.quarter || 0);
      if (
        !Number.isInteger(promoYear) ||
        promoYear < 2020 ||
        promoYear > 2100 ||
        (quarter !== 1 && quarter !== 2 && quarter !== 3)
      ) {
        return NextResponse.json(
          { success: false, error: "대상 연도와 분기를 확인하십시오." },
          { status: 400 }
        );
      }
      const displayStartDate = String(body.displayStartDate || "").trim();
      const displayEndDate = String(body.displayEndDate || "").trim();
      if (
        (displayStartDate && !YMD_RE.test(displayStartDate)) ||
        (displayEndDate && !YMD_RE.test(displayEndDate))
      ) {
        return NextResponse.json(
          { success: false, error: "안내 노출 기간 형식이 올바르지 않습니다." },
          { status: 400 }
        );
      }
      if (
        (displayStartDate && !displayEndDate) ||
        (!displayStartDate && displayEndDate)
      ) {
        return NextResponse.json(
          { success: false, error: "노출 시작일과 종료일을 모두 입력하거나 모두 비워주십시오." },
          { status: 400 }
        );
      }
      if (displayStartDate && displayEndDate && displayEndDate < displayStartDate) {
        return NextResponse.json(
          { success: false, error: "노출 종료일은 시작일 이후여야 합니다." },
          { status: 400 }
        );
      }

      const upd = await pool.query(
        `UPDATE hr_sa_leave_promotions
         SET display_start_date = $3,
             display_end_date = $4,
             updated_at = NOW()
         WHERE promo_year = $1 AND quarter = $2`,
        [promoYear, quarter, displayStartDate, displayEndDate]
      );
      return NextResponse.json({
        success: true,
        updatedCount: upd.rowCount ?? 0,
        displayStartDate,
        displayEndDate,
      });
    }

    // 2. 임직원 본인: 촉진 안내 열람 확인 (1~3분기말 공통)
    if (action === "ACKNOWLEDGE") {
      const id = Number(body.id || 0);
      if (!id) {
        return NextResponse.json(
          { success: false, error: "촉진 안내 ID가 필요합니다." },
          { status: 400 }
        );
      }

      const upd = await pool.query(
        `UPDATE hr_sa_leave_promotions
         SET acknowledged_at = COALESCE(acknowledged_at, NOW()),
             status = CASE WHEN status = 'SENT' THEN 'ACKNOWLEDGED' ELSE status END,
             updated_at = NOW()
         WHERE id = $1 AND employee_id = $2
         RETURNING id`,
        [id, meId]
      );
      if ((upd.rowCount ?? 0) === 0) {
        return NextResponse.json(
          { success: false, error: "본인의 연차촉진 안내를 찾을 수 없습니다." },
          { status: 404 }
        );
      }
      return NextResponse.json({ success: true, id });
    }

    // 3. 임직원 본인: 3분기말 잔여연차 사용계획서 제출
    if (action === "SUBMIT_PLAN") {
      const id = Number(body.id || 0);
      if (!id) {
        return NextResponse.json(
          { success: false, error: "촉진 안내 ID가 필요합니다." },
          { status: 400 }
        );
      }

      const rowRes = await pool.query<{
        id: number;
        employee_id: number;
        plan_required: boolean;
        remaining_days: string;
      }>(
        `SELECT id, employee_id, plan_required, remaining_days::text
         FROM hr_sa_leave_promotions
         WHERE id = $1
         LIMIT 1`,
        [id]
      );
      const target = rowRes.rows[0];
      if (!target || Number(target.employee_id) !== meId) {
        return NextResponse.json(
          { success: false, error: "본인의 연차사용계획서 대상을 찾을 수 없습니다." },
          { status: 404 }
        );
      }
      if (!target.plan_required) {
        return NextResponse.json(
          { success: false, error: "3분기말 촉진 안내에서만 사용계획서를 제출할 수 있습니다." },
          { status: 400 }
        );
      }

      const planItems = parsePlanItems(body.planItems);
      if (planItems.length === 0) {
        return NextResponse.json(
          { success: false, error: "연차 사용 예정일을 1건 이상 입력하십시오." },
          { status: 400 }
        );
      }

      const plannedDays =
        Math.round(planItems.reduce((sum, item) => sum + item.days, 0) * 10) / 10;
      const remainingDays = Number(target.remaining_days || 0);
      if (plannedDays > remainingDays + 0.01) {
        return NextResponse.json(
          {
            success: false,
            error: `계획 합계(${plannedDays}일)가 잔여 연차(${remainingDays}일)를 초과했습니다.`,
          },
          { status: 400 }
        );
      }

      const planNote = String(body.planNote || "").trim().slice(0, 1000);

      await pool.query(
        `UPDATE hr_sa_leave_promotions
         SET plan_items_json = $2,
             planned_days = $3,
             plan_note = $4,
             plan_submitted_at = NOW(),
             acknowledged_at = COALESCE(acknowledged_at, NOW()),
             status = 'PLAN_SUBMITTED',
             review_status = 'PENDING',
             review_comment = '',
             reviewed_by_name = '',
             reviewed_at = NULL,
             updated_at = NOW()
         WHERE id = $1 AND employee_id = $5`,
        [id, JSON.stringify(planItems), plannedDays, planNote, meId]
      );

      return NextResponse.json({
        success: true,
        id,
        plannedDays,
        itemCount: planItems.length,
      });
    }

    // 4. 인사담당자·관리자: 제출된 잔여연차 사용계획서 검토 (검토완료 / 보완요청)
    if (action === "REVIEW_PLAN") {
      if (!isManagerOrAdmin) {
        return NextResponse.json(
          { success: false, error: "연차사용계획서 검토는 인사담당자 또는 관리자 권한이 필요합니다." },
          { status: 403 }
        );
      }

      const id = Number(body.id || 0);
      const reviewStatus = String(body.reviewStatus || "").toUpperCase();
      const reviewComment = String(body.reviewComment || "").trim().slice(0, 1000);

      if (
        !id ||
        (reviewStatus !== "APPROVED" && reviewStatus !== "REVISION_REQUIRED")
      ) {
        return NextResponse.json(
          { success: false, error: "검토 대상 ID와 검토 결과(검토완료/보완요청)가 필요합니다." },
          { status: 400 }
        );
      }
      if (reviewStatus === "REVISION_REQUIRED" && !reviewComment) {
        return NextResponse.json(
          { success: false, error: "보완 요청 시 검토 의견을 입력하십시오." },
          { status: 400 }
        );
      }

      const nextStatus: HrLeavePromotionStatus =
        reviewStatus === "REVISION_REQUIRED" ? "ACKNOWLEDGED" : "PLAN_SUBMITTED";

      const upd = await pool.query(
        `UPDATE hr_sa_leave_promotions
         SET review_status = $2,
             review_comment = $3,
             reviewed_by_name = $4,
             reviewed_at = NOW(),
             status = $5,
             updated_at = NOW()
         WHERE id = $1 AND plan_required = TRUE
         RETURNING id`,
        [id, reviewStatus, reviewComment, me.name, nextStatus]
      );

      if ((upd.rowCount ?? 0) === 0) {
        return NextResponse.json(
          { success: false, error: "검토 대상 연차사용계획서를 찾을 수 없습니다." },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        id,
        reviewStatus,
      });
    }

    return NextResponse.json(
      { success: false, error: "지원하지 않는 요청 구분입니다." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/hr/leave-promotions]", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "연차촉진 처리에 실패했습니다.",
      },
      { status: 500 }
    );
  }
}

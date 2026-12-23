import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import { calculateLeaveDeductDays } from "@/lib/hrStandaloneDomain";
import {
  HR_REQUEST_TYPE_LABELS,
  type HrApprovalStatus,
  type HrRequestCategory,
  type HrRequestType,
  type HrRoleCode,
} from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

const VALID_REQUEST_TYPES = new Set<HrRequestType>([
  "ANNUAL",
  "HALF_AM",
  "HALF_PM",
  "EARLY_LEAVE_REQ",
  "FIELD_WORK",
  "REMOTE_WORK",
  "OVERTIME",
  "GENERAL_DOC",
]);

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
    const meRes = await pool.query<{
      id: number;
      name: string;
      role_code: string;
      annual_leave_granted: string;
    }>(
      `SELECT id, name, role_code, annual_leave_granted::text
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

    const meId = Number(me.id);
    const meRole = String(me.role_code || "EMPLOYEE").toUpperCase() as HrRoleCode;
    const isManagerOrAdmin = meRole === "ADMIN" || meRole === "MANAGER";

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "").toUpperCase();

    if (action === "CREATE") {
      const requestType = String(
        body.requestType || ""
      ).toUpperCase() as HrRequestType;
      if (!VALID_REQUEST_TYPES.has(requestType)) {
        return NextResponse.json(
          { success: false, error: "유효하지 않은 결재 신청 유형입니다." },
          { status: 400 }
        );
      }

      const category: HrRequestCategory =
        requestType === "GENERAL_DOC" ||
        String(body.category || "").toUpperCase() === "GENERAL"
          ? "GENERAL"
          : "ATTENDANCE";

      const startDate = String(body.startDate || "").trim();
      const endDate = String(body.endDate || startDate).trim();
      const startTime = String(body.startTime || "").trim();
      const endTime = String(body.endTime || "").trim();
      const reason = String(body.reason || "").trim();
      const attachmentName = String(body.attachmentName || "").trim();

      const rawTitle = String(body.title || "").trim();
      const title =
        rawTitle ||
        (category === "ATTENDANCE"
          ? `${HR_REQUEST_TYPE_LABELS[requestType]} 신청`
          : "");

      if (
        !title ||
        !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
        !reason
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "제목, 시작일, 종료일, 사유를 모두 입력해 주세요.",
          },
          { status: 400 }
        );
      }

      if (endDate < startDate) {
        return NextResponse.json(
          { success: false, error: "종료일은 시작일보다 이전일 수 없습니다." },
          { status: 400 }
        );
      }

      const deductDays = calculateLeaveDeductDays(requestType, startDate, endDate);

      if (deductDays > 0) {
        const yearStr = startDate.slice(0, 4);
        const usedRes = await pool.query<{ used_days: string }>(
          `SELECT COALESCE(SUM(deduct_days), 0)::text AS used_days
           FROM hr_sa_requests
           WHERE employee_id = $1
             AND status = 'APPROVED'
             AND deduct_days > 0
             AND start_date >= $2
             AND start_date <= $3`,
          [meId, `${yearStr}-01-01`, `${yearStr}-12-31`]
        );
        const granted = Number(me.annual_leave_granted || 0);
        const used = Number(usedRes.rows[0]?.used_days || 0);
        const annualLeaveRemaining = Math.round((granted - used) * 10) / 10;

        if (annualLeaveRemaining < deductDays) {
          return NextResponse.json(
            { success: false, error: "잔여 연차가 부족합니다." },
            { status: 400 }
          );
        }
      }

      const rawHours = Number(body.hours);
      const hours =
        Number.isFinite(rawHours) && rawHours > 0
          ? Math.round(rawHours * 10) / 10
          : deductDays > 0
          ? deductDays * 8
          : 0;

      const autoApproved = isManagerOrAdmin;
      const initialStatus: HrApprovalStatus = autoApproved ? "APPROVED" : "PENDING";

      const insRes = await pool.query<{ id: number }>(
        `INSERT INTO hr_sa_requests (
           employee_id,
           category,
           request_type,
           title,
           start_date,
           end_date,
           start_time,
           end_time,
           deduct_days,
           hours,
           reason,
           attachment_name,
           status,
           approver_id,
           approver_name,
           approver_comment,
           decided_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
           $14, $15, $16, $17::timestamptz
         )
         RETURNING id`,
        [
          meId,
          category,
          requestType,
          title,
          startDate,
          endDate,
          startTime,
          endTime,
          deductDays,
          hours,
          reason,
          attachmentName,
          initialStatus,
          autoApproved ? meId : null,
          autoApproved ? me.name : "",
          autoApproved ? "셀프결재" : "",
          autoApproved ? new Date().toISOString() : null,
        ]
      );

      return NextResponse.json({
        success: true,
        id: Number(insRes.rows[0].id),
        deductDays,
        autoApproved,
        status: initialStatus,
      });
    }

    if (action === "DECIDE") {
      if (!isManagerOrAdmin) {
        return NextResponse.json(
          { success: false, error: "결재 처리 권한이 없습니다." },
          { status: 403 }
        );
      }

      const id = Number(body.id ?? body.requestId ?? 0);
      const decision = String(
        body.decision ?? body.status ?? ""
      ).toUpperCase() as HrApprovalStatus;
      const comment = String(
        body.comment ?? body.approverComment ?? ""
      ).trim();

      if (!id || (decision !== "APPROVED" && decision !== "REJECTED")) {
        return NextResponse.json(
          { success: false, error: "결재 대상 ID와 승인/반려 구분이 필요합니다." },
          { status: 400 }
        );
      }

      const updRes = await pool.query(
        `UPDATE hr_sa_requests
         SET status = $2,
             approver_id = $3,
             approver_name = $4,
             approver_comment = $5,
             decided_at = NOW()
         WHERE id = $1 AND status = 'PENDING'`,
        [id, decision, meId, me.name, comment]
      );

      if ((updRes.rowCount ?? 0) === 0) {
        return NextResponse.json(
          { success: false, error: "대기 상태의 결재 문서를 찾을 수 없거나 이미 처리되었습니다." },
          { status: 409 }
        );
      }

      return NextResponse.json({ success: true });
    }

    if (action === "CANCEL") {
      const id = Number(body.id ?? body.requestId ?? 0);
      if (!id) {
        return NextResponse.json(
          { success: false, error: "취소할 신청 ID가 필요합니다." },
          { status: 400 }
        );
      }

      const checkRes = await pool.query<{
        id: number;
        employee_id: number;
        status: string;
      }>(`SELECT id, employee_id, status FROM hr_sa_requests WHERE id = $1`, [id]);

      const row = checkRes.rows[0];
      if (!row) {
        return NextResponse.json(
          { success: false, error: "대상 신청 문서를 찾을 수 없습니다." },
          { status: 404 }
        );
      }

      if (row.status !== "PENDING") {
        return NextResponse.json(
          { success: false, error: "대기 상태의 결재 문서만 상신 취소할 수 있습니다." },
          { status: 400 }
        );
      }

      if (Number(row.employee_id) !== meId && !isManagerOrAdmin) {
        return NextResponse.json(
          { success: false, error: "본인이 상신한 신청 건만 취소할 수 있습니다." },
          { status: 403 }
        );
      }

      await pool.query(`DELETE FROM hr_sa_requests WHERE id = $1`, [id]);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { success: false, error: "지원하지 않는 요청 구분입니다." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/hr/requests]", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "전자결재 처리 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

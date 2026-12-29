import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import { calculateLeaveDeductDays } from "@/lib/hrStandaloneDomain";
import {
  computeSubstituteLeaveStatus,
  countInclusiveCalendarDays,
} from "@/lib/hrWeeklyApprovalService";
import {
  isTemplateEligibleForSubmitter,
  loadSubmitterContext,
  parseApprovalLineSteps,
  parseRequestApprovalSteps,
  resolveApprovalLineSteps,
} from "@/lib/hrApprovalLineResolver";
import {
  HR_REQUEST_TYPE_LABELS,
  type HrApprovalLineTemplate,
  type HrApprovalScopeType,
  type HrApprovalStatus,
  type HrApprovalSubmitterType,
  type HrRequestApprovalStep,
  type HrRequestCategory,
  type HrRequestType,
  type HrRoleCode,
} from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

const VALID_REQUEST_TYPES = new Set<HrRequestType>([
  "ANNUAL",
  "HALF_AM",
  "HALF_PM",
  "FAMILY_EVENT",
  "SUBSTITUTE_LEAVE",
  "MATERNITY_LEAVE",
  "SICK_LEAVE",
  "MILITARY_TRAINING",
  "PARENTAL_LEAVE",
  "MILITARY_LOA",
  "SICK_LOA",
  "EARLY_LEAVE_REQ",
  "FIELD_WORK",
  "REMOTE_WORK",
  "OVERTIME",
  "GENERAL_DOC",
]);

const SINGLE_DAY_TYPES = new Set<HrRequestType>([
  "HALF_AM",
  "HALF_PM",
  "EARLY_LEAVE_REQ",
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
      `SELECT id, name, role_code, COALESCE(annual_leave_granted, 15)::text AS annual_leave_granted
       FROM hr_sa_employees
       WHERE id = $1::int AND employment_status <> 'RESIGNED'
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
      const rawEndDate = String(body.endDate || startDate).trim();
      const endDate = SINGLE_DAY_TYPES.has(requestType) ? startDate : rawEndDate;
      const startTime = String(body.startTime || "").trim().slice(0, 10);
      const endTime = String(body.endTime || "").trim().slice(0, 10);
      const reason = String(body.reason || "").trim();
      const attachmentName = String(body.attachmentName || "").trim().slice(0, 200);

      const rawTitle = String(body.title || "").trim().slice(0, 200);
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

      if (requestType === "SUBSTITUTE_LEAVE") {
        const subStatus = await computeSubstituteLeaveStatus(pool, meId);
        if (!subStatus.isWeeklyApprovalDept) {
          return NextResponse.json(
            {
              success: false,
              error: "주간 근태 승인 조직 구성원만 대체휴무를 신청할 수 있습니다.",
            },
            { status: 400 }
          );
        }
        if (!subStatus.eligible) {
          return NextResponse.json(
            {
              success: false,
              error:
                subStatus.ineligibleReason ||
                "지난 1주간 근로일이 5일을 초과한 경우에만 대체휴무를 신청할 수 있습니다.",
            },
            { status: 400 }
          );
        }
        const reqDays = countInclusiveCalendarDays(startDate, endDate);
        if (reqDays > subStatus.availableDays) {
          return NextResponse.json(
            {
              success: false,
              error: `사용 가능 대체휴무(${subStatus.availableDays}일)를 초과하여 신청할 수 없습니다. (신청 ${reqDays}일)`,
            },
            { status: 400 }
          );
        }
        const subDupRes = await pool.query<{
          id: number;
          start_date: string;
          end_date: string;
          status: string;
        }>(
          `SELECT id, start_date, end_date, status
           FROM hr_sa_requests
           WHERE employee_id = $1::int
             AND status IN ('APPROVED', 'PENDING')
             AND (deduct_days > 0 OR request_type = 'SUBSTITUTE_LEAVE')
             AND start_date <= $3::text
             AND end_date >= $2::text
           LIMIT 1`,
          [meId, startDate, endDate]
        );
        if (subDupRes.rows.length > 0) {
          const dup = subDupRes.rows[0];
          return NextResponse.json(
            {
              success: false,
              error: `해당 기간(${dup.start_date}~${dup.end_date})에 이미 등록된 휴가/대체휴무(${dup.status === "APPROVED" ? "승인" : "결재대기"})가 있습니다.`,
            },
            { status: 409 }
          );
        }
      }

      const deductDays = calculateLeaveDeductDays(requestType, startDate, endDate);

      if (deductDays > 0) {
        const yearStr = startDate.slice(0, 4);
        const usedRes = await pool.query<{
          approved_days: string;
          pending_days: string;
        }>(
          `SELECT
             COALESCE(SUM(CASE WHEN status = 'APPROVED' THEN deduct_days ELSE 0 END), 0)::text AS approved_days,
             COALESCE(SUM(CASE WHEN status = 'PENDING' THEN deduct_days ELSE 0 END), 0)::text AS pending_days
           FROM hr_sa_requests
           WHERE employee_id = $1::int
             AND status IN ('APPROVED', 'PENDING')
             AND deduct_days > 0
             AND start_date >= $2::text
             AND start_date <= $3::text`,
          [meId, `${yearStr}-01-01`, `${yearStr}-12-31`]
        );
        const granted = Number(me.annual_leave_granted || 0);
        const approvedUsed = Number(usedRes.rows[0]?.approved_days || 0);
        const pendingUsed = Number(usedRes.rows[0]?.pending_days || 0);
        const availableRemaining =
          Math.round((granted - approvedUsed - pendingUsed) * 10) / 10;

        if (availableRemaining + 0.001 < deductDays) {
          return NextResponse.json(
            {
              success: false,
              error: `잔여 연차가 부족합니다. (부여 ${granted}일 / 사용 ${approvedUsed}일 / 결재대기 ${pendingUsed}일 / 가용 ${Math.max(0, availableRemaining)}일, 신청 ${deductDays}일)`,
            },
            { status: 400 }
          );
        }

        const dupRes = await pool.query<{
          id: number;
          request_type: string;
          start_date: string;
          end_date: string;
          status: string;
        }>(
          `SELECT id, request_type, start_date, end_date, status
           FROM hr_sa_requests
           WHERE employee_id = $1::int
             AND status IN ('APPROVED', 'PENDING')
             AND deduct_days > 0
             AND start_date <= $3::text
             AND end_date >= $2::text
           LIMIT 5`,
          [meId, startDate, endDate]
        );
        for (const dup of dupRes.rows) {
          const dupType = String(dup.request_type || "").toUpperCase();
          const isOppositeHalf =
            (requestType === "HALF_AM" && dupType === "HALF_PM") ||
            (requestType === "HALF_PM" && dupType === "HALF_AM");
          if (!isOppositeHalf) {
            return NextResponse.json(
              {
                success: false,
                error: `해당 기간(${dup.start_date}~${dup.end_date})에 이미 등록된 연차(${dup.status === "APPROVED" ? "승인" : "결재대기"})가 있습니다.`,
              },
              { status: 409 }
            );
          }
        }
      }

      // 결재선 형성: 1) 사전 디자인된 결재선 템플릿(approvalLineId) 선택 시 다단계(1~3차) 결재선 생성
      let approvalLineId: number | null = null;
      let approvalLineName = "";
      let currentStep = 1;
      let totalSteps = 1;
      let resolvedSteps: HrRequestApprovalStep[] = [];
      let autoApproved = false;
      let targetApproverId: number | null = null;
      let targetApproverName = "";
      let initialComment = "";

      const requestedLineId = Number(body.approvalLineId || 0);

      if (requestedLineId > 0) {
        const tplRes = await pool.query(
          `SELECT * FROM hr_sa_approval_line_templates WHERE id = $1::int LIMIT 1`,
          [requestedLineId]
        );
        const tplRow = tplRes.rows[0];
        if (!tplRow) {
          return NextResponse.json(
            { success: false, error: "선택한 결재선을 찾을 수 없습니다." },
            { status: 404 }
          );
        }

        const ctx = await loadSubmitterContext(pool, meId);
        if (!ctx) {
          return NextResponse.json(
            { success: false, error: "상신자 정보를 확인할 수 없습니다." },
            { status: 401 }
          );
        }

        const tpl: HrApprovalLineTemplate = {
          id: Number(tplRow.id),
          name: String(tplRow.name || ""),
          scopeType: String(tplRow.scope_type || "ALL").toUpperCase() as HrApprovalScopeType,
          companyId: tplRow.company_id !== null ? Number(tplRow.company_id) : null,
          companyName: "",
          departmentId: tplRow.department_id !== null ? Number(tplRow.department_id) : null,
          departmentName: "",
          submitterType: String(
            tplRow.submitter_type || "ANY"
          ).toUpperCase() as HrApprovalSubmitterType,
          steps: parseApprovalLineSteps(tplRow.steps_json),
          isActive: Boolean(tplRow.is_active),
          sortOrder: Number(tplRow.sort_order || 10),
        };

        if (!isTemplateEligibleForSubmitter(tpl, ctx)) {
          return NextResponse.json(
            {
              success: false,
              error: "현재 소속 또는 직책 제한조건에 맞지 않는 결재선입니다.",
            },
            { status: 403 }
          );
        }

        resolvedSteps = await resolveApprovalLineSteps(pool, tpl.steps, ctx);
        if (resolvedSteps.length === 0) {
          return NextResponse.json(
            { success: false, error: "결재선에 유효한 결재 단계가 없습니다." },
            { status: 400 }
          );
        }

        approvalLineId = tpl.id;
        approvalLineName = tpl.name;
        totalSteps = resolvedSteps.length;

        // 1차 결재자가 상신자 본인(예: 팀장의연차1 — 팀장 전결)인 경우 1차 자동승인 처리
        const nowIso = new Date().toISOString();
        if (
          resolvedSteps[0].approverId === meId &&
          (ctx.isDeptLeader || isManagerOrAdmin)
        ) {
          resolvedSteps[0].status = "APPROVED";
          resolvedSteps[0].comment = "셀프결재";
          resolvedSteps[0].decidedAt = nowIso;

          if (resolvedSteps.length === 1) {
            autoApproved = true;
            currentStep = 1;
            targetApproverId = meId;
            targetApproverName = me.name;
            initialComment = "셀프결재";
          } else {
            resolvedSteps[1].status = "PENDING";
            currentStep = 2;
            targetApproverId = resolvedSteps[1].approverId;
            targetApproverName =
              resolvedSteps[1].approverName !== "미지정"
                ? resolvedSteps[1].approverName
                : "";
          }
        } else {
          currentStep = 1;
          targetApproverId = resolvedSteps[0].approverId;
          targetApproverName =
            resolvedSteps[0].approverName !== "미지정"
              ? resolvedSteps[0].approverName
              : "";
        }
      } else {
        // 하위 호환: approvalLineId 미지정 시 기존 단단계 결재 방식(UPPER_APPROVER / SELF)
        const rawApprovalMode = String(body.approvalMode || "").trim().toUpperCase();
        if (rawApprovalMode === "SELF") {
          if (!isManagerOrAdmin) {
            return NextResponse.json(
              {
                success: false,
                error: "셀프결재는 결재승인자(관리자·팀장)만 사용할 수 있습니다.",
              },
              { status: 403 }
            );
          }
          autoApproved = true;
          targetApproverId = meId;
          targetApproverName = me.name;
          initialComment = "셀프결재";
        } else {
          const rawApproverId = Number(body.approverId || 0);
          if (rawApproverId > 0) {
            if (rawApproverId === meId) {
              return NextResponse.json(
                {
                  success: false,
                  error:
                    "차상위권자 상신 시 본인을 결재자로 지정할 수 없습니다. 셀프결재를 선택해 주세요.",
                },
                { status: 400 }
              );
            }
            const aprRes = await pool.query<{ id: number; name: string }>(
              `SELECT id, name
               FROM hr_sa_employees
               WHERE id = $1::int
                 AND employment_status <> 'RESIGNED'
                 AND role_code IN ('ADMIN', 'MANAGER')
               LIMIT 1`,
              [rawApproverId]
            );
            if (!aprRes.rows[0]) {
              return NextResponse.json(
                { success: false, error: "지정한 차상위 결재권자를 찾을 수 없습니다." },
                { status: 404 }
              );
            }
            targetApproverId = Number(aprRes.rows[0].id);
            targetApproverName = String(aprRes.rows[0].name || "");
          } else {
            const deptAprRes = await pool.query<{
              dept_leader_id: number | null;
              dept_leader_name: string;
              parent_leader_id: number | null;
              parent_leader_name: string;
            }>(
              `SELECT d.leader_employee_id AS dept_leader_id,
                      COALESCE(dl.name, '') AS dept_leader_name,
                      pd.leader_employee_id AS parent_leader_id,
                      COALESCE(pl.name, '') AS parent_leader_name
               FROM hr_sa_employees e
               LEFT JOIN hr_sa_departments d ON d.id = e.department_id
               LEFT JOIN hr_sa_employees dl ON dl.id = d.leader_employee_id AND dl.employment_status <> 'RESIGNED'
               LEFT JOIN hr_sa_departments pd ON pd.id = d.parent_id
               LEFT JOIN hr_sa_employees pl ON pl.id = pd.leader_employee_id AND pl.employment_status <> 'RESIGNED'
               WHERE e.id = $1::int
               LIMIT 1`,
              [meId]
            );
            const row = deptAprRes.rows[0];
            if (row?.dept_leader_id && Number(row.dept_leader_id) !== meId) {
              targetApproverId = Number(row.dept_leader_id);
              targetApproverName = String(row.dept_leader_name || "");
            } else if (row?.parent_leader_id && Number(row.parent_leader_id) !== meId) {
              targetApproverId = Number(row.parent_leader_id);
              targetApproverName = String(row.parent_leader_name || "");
            }
          }
        }
      }

      const rawHours = Number(body.hours);
      const computedHours =
        Number.isFinite(rawHours) && rawHours > 0
          ? Math.round(rawHours * 10) / 10
          : deductDays > 0
          ? deductDays * 8
          : 0;
      const hours = Math.min(999.9, Math.max(0, computedHours));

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
           decided_at,
           approval_line_id,
           approval_line_name,
           current_step,
           total_steps,
           approval_steps_json
         ) VALUES (
           $1::int, $2::text, $3::text, $4::text, $5::text, $6::text,
           $7::text, $8::text, $9::numeric, $10::numeric, $11::text, $12::text,
           $13::text, $14::int, $15::text, $16::text, $17::timestamptz,
           $18::int, $19::text, $20::int, $21::int, $22::text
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
          targetApproverId,
          targetApproverName,
          initialComment,
          autoApproved ? new Date().toISOString() : null,
          approvalLineId,
          approvalLineName,
          currentStep,
          totalSteps,
          JSON.stringify(resolvedSteps),
        ]
      );

      return NextResponse.json({
        success: true,
        id: Number(insRes.rows[0].id),
        deductDays,
        autoApproved,
        approvalLineName,
        currentStep,
        totalSteps,
        approverId: targetApproverId,
        approverName: targetApproverName,
        status: initialStatus,
      });
    }

    if (action === "DECIDE") {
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

      const targetRes = await pool.query<{
        id: number;
        employee_id: number;
        start_date: string;
        deduct_days: string;
        status: string;
        approver_id: number | null;
        approver_name: string;
        current_step: number;
        total_steps: number;
        approval_steps_json: string;
        annual_leave_granted: string;
      }>(
        `SELECT r.id, r.employee_id, r.start_date, r.deduct_days::text, r.status,
                r.approver_id, r.approver_name,
                COALESCE(r.current_step, 1) AS current_step,
                COALESCE(r.total_steps, 1) AS total_steps,
                COALESCE(r.approval_steps_json, '[]') AS approval_steps_json,
                COALESCE(e.annual_leave_granted, 15)::text AS annual_leave_granted
         FROM hr_sa_requests r
         JOIN hr_sa_employees e ON e.id = r.employee_id
         WHERE r.id = $1::int
         LIMIT 1`,
        [id]
      );
      const target = targetRes.rows[0];
      if (!target || target.status !== "PENDING") {
        return NextResponse.json(
          {
            success: false,
            error: "대기 상태의 결재 문서를 찾을 수 없거나 이미 처리되었습니다.",
          },
          { status: 409 }
        );
      }

      if (Number(target.employee_id) === meId) {
        return NextResponse.json(
          {
            success: false,
            error: "상신한 본인 문서는 대기 상태에서 직접 결재할 수 없습니다.",
          },
          { status: 403 }
        );
      }

      // 결재 권한 확인: 지정 결재자 본인(타부서 특정인 포함) 또는 총괄관리자(ADMIN) 또는 미지정 시 MANAGER
      const isDesignatedApprover =
        target.approver_id !== null && Number(target.approver_id) === meId;
      if (
        !isDesignatedApprover &&
        meRole !== "ADMIN" &&
        !(target.approver_id === null && isManagerOrAdmin)
      ) {
        return NextResponse.json(
          {
            success: false,
            error: `현재 단계 지정 결재자(${target.approver_name || "결재권자"}) 또는 총괄관리자만 결재할 수 있습니다.`,
          },
          { status: 403 }
        );
      }

      const steps = parseRequestApprovalSteps(target.approval_steps_json);
      const curStepOrder = Number(target.current_step || 1);
      const totalSteps = Math.max(1, Number(target.total_steps || steps.length || 1));
      const nowIso = new Date().toISOString();

      // 다단계 결재선(steps.length > 0) 순차 진행 처리
      if (steps.length > 0) {
        const curIdx = steps.findIndex((s) => s.stepOrder === curStepOrder);
        if (curIdx >= 0) {
          steps[curIdx].status = decision;
          steps[curIdx].approverId = meId;
          steps[curIdx].approverName = me.name;
          steps[curIdx].comment = comment;
          steps[curIdx].decidedAt = nowIso;
        }

        if (decision === "APPROVED" && curIdx >= 0 && curIdx + 1 < steps.length) {
          // 다음 단계(2차 또는 3차)로 이관
          const nextStep = steps[curIdx + 1];
          nextStep.status = "PENDING";
          const nextApproverId = nextStep.approverId;
          const nextApproverName =
            nextStep.approverName !== "미지정" ? nextStep.approverName : "";

          await pool.query(
            `UPDATE hr_sa_requests
             SET current_step = $2::int,
                 approver_id = $3::int,
                 approver_name = $4::text,
                 approver_comment = $5::text,
                 approval_steps_json = $6::text
             WHERE id = $1::int AND status = 'PENDING'`,
            [
              id,
              nextStep.stepOrder,
              nextApproverId,
              nextApproverName,
              comment
                ? `${curStepOrder}차(${me.name}) 승인: ${comment}`
                : `${curStepOrder}차(${me.name}) 승인 완료`,
              JSON.stringify(steps),
            ]
          );

          return NextResponse.json({
            success: true,
            status: "PENDING",
            currentStep: nextStep.stepOrder,
            totalSteps,
            nextApproverName,
          });
        }
      }

      // 최종 승인 시 잔여 연차 재검증
      if (decision === "APPROVED" && Number(target.deduct_days || 0) > 0) {
        const yearStr = String(target.start_date || "").slice(0, 4);
        const usedRes = await pool.query<{ used_days: string }>(
          `SELECT COALESCE(SUM(deduct_days), 0)::text AS used_days
           FROM hr_sa_requests
           WHERE employee_id = $1::int
             AND status = 'APPROVED'
             AND deduct_days > 0
             AND start_date >= $2::text
             AND start_date <= $3::text`,
          [Number(target.employee_id), `${yearStr}-01-01`, `${yearStr}-12-31`]
        );
        const granted = Number(target.annual_leave_granted || 0);
        const used = Number(usedRes.rows[0]?.used_days || 0);
        const remaining = Math.round((granted - used) * 10) / 10;
        const need = Number(target.deduct_days || 0);
        if (remaining + 0.001 < need) {
          return NextResponse.json(
            {
              success: false,
              error: `기안자의 잔여 연차(${remaining}일)가 신청 일수(${need}일)보다 부족하여 승인할 수 없습니다.`,
            },
            { status: 400 }
          );
        }
      }

      const updRes = await pool.query(
        `UPDATE hr_sa_requests
         SET status = $2::text,
             approver_id = $3::int,
             approver_name = $4::text,
             approver_comment = $5::text,
             approval_steps_json = $6::text,
             decided_at = NOW()
         WHERE id = $1::int AND status = 'PENDING'`,
        [id, decision, meId, me.name, comment, JSON.stringify(steps)]
      );

      if ((updRes.rowCount ?? 0) === 0) {
        return NextResponse.json(
          {
            success: false,
            error: "대기 상태의 결재 문서를 찾을 수 없거나 이미 처리되었습니다.",
          },
          { status: 409 }
        );
      }

      return NextResponse.json({
        success: true,
        status: decision,
        currentStep: curStepOrder,
        totalSteps,
      });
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
      }>(`SELECT id, employee_id, status FROM hr_sa_requests WHERE id = $1::int`, [id]);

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

      await pool.query(`DELETE FROM hr_sa_requests WHERE id = $1::int`, [id]);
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
        error:
          err instanceof Error
            ? err.message
            : "전자결재 처리 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

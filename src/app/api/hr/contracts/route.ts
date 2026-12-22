import crypto from "crypto";
import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import {
  extractHrRequestClientIp,
  getHrSessionFromRequest,
} from "@/lib/hrStandaloneSession";
import {
  getKstTodayYmd,
  renderContractTemplateBody,
} from "@/lib/hrStandaloneDomain";
import type { HrCertificateType, HrRoleCode } from "@/lib/hrStandaloneTypes";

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

    const pool = getErpPool();
    const meRes = await pool.query<{
      id: number;
      name: string;
      role_code: string;
    }>(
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

    const meId = Number(me.id);
    const meRole = String(me.role_code || "EMPLOYEE").toUpperCase() as HrRoleCode;
    const isManagerOrAdmin = meRole === "ADMIN" || meRole === "MANAGER";
    const clientIp = extractHrRequestClientIp(req);

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "").toUpperCase();

    if (action === "SAVE_TEMPLATE") {
      if (!isManagerOrAdmin) {
        return NextResponse.json(
          { success: false, error: "계약서 양식 관리는 관리자 권한이 필요합니다." },
          { status: 403 }
        );
      }

      const id = Number(body.id ?? body.templateId ?? 0);
      const title = String(body.title || "").trim();
      const contractKind =
        String(body.contractKind || "근로계약서").trim() || "근로계약서";
      const bodyTemplate = String(
        body.bodyTemplate ?? body.content ?? ""
      ).trim();

      if (!title || !bodyTemplate) {
        return NextResponse.json(
          { success: false, error: "양식 제목과 계약서 본문을 입력해 주세요." },
          { status: 400 }
        );
      }

      if (id > 0) {
        const upd = await pool.query<{ id: number }>(
          `UPDATE hr_sa_contract_templates
           SET title = $2,
               contract_kind = $3,
               body_template = $4
           WHERE id = $1
           RETURNING id`,
          [id, title, contractKind, bodyTemplate]
        );
        if ((upd.rowCount ?? 0) === 0) {
          return NextResponse.json(
            { success: false, error: "수정할 계약서 양식을 찾을 수 없습니다." },
            { status: 404 }
          );
        }
        return NextResponse.json({ success: true, id: Number(upd.rows[0].id) });
      }

      const ins = await pool.query<{ id: number }>(
        `INSERT INTO hr_sa_contract_templates (title, contract_kind, body_template)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [title, contractKind, bodyTemplate]
      );
      return NextResponse.json({ success: true, id: Number(ins.rows[0].id) });
    }

    if (action === "ISSUE_CONTRACTS") {
      if (!isManagerOrAdmin) {
        return NextResponse.json(
          { success: false, error: "전자계약 발송은 관리자 권한이 필요합니다." },
          { status: 403 }
        );
      }

      const templateId = Number(body.templateId || 0);
      const rawIds = Array.isArray(body.employeeIds) ? body.employeeIds : [];
      const employeeIds = rawIds
        .map((v) => Number(v))
        .filter((n) => Number.isInteger(n) && n > 0);

      if (!templateId || employeeIds.length === 0) {
        return NextResponse.json(
          {
            success: false,
            error: "계약서 양식과 발송 대상 구성원을 선택해 주세요.",
          },
          { status: 400 }
        );
      }

      const tplRes = await pool.query<{
        id: number;
        title: string;
        contract_kind: string;
        body_template: string;
      }>(
        `SELECT id, title, contract_kind, body_template
         FROM hr_sa_contract_templates
         WHERE id = $1
         LIMIT 1`,
        [templateId]
      );
      const tpl = tplRes.rows[0];
      if (!tpl) {
        return NextResponse.json(
          { success: false, error: "선택한 계약서 양식을 찾을 수 없습니다." },
          { status: 404 }
        );
      }

      const empRes = await pool.query<{
        id: number;
        employee_no: string;
        name: string;
        position_name: string;
        hire_date: string;
        base_salary: string;
        department_name: string;
        scheduled_start: string;
        scheduled_end: string;
      }>(
        `SELECT
           e.id,
           e.employee_no,
           e.name,
           e.position_name,
           e.hire_date,
           e.base_salary::text,
           COALESCE(d.name, '미배정') AS department_name,
           COALESCE(s.start_time, '09:00') AS scheduled_start,
           COALESCE(s.end_time, '18:00') AS scheduled_end
         FROM hr_sa_employees e
         LEFT JOIN hr_sa_departments d ON d.id = e.department_id
         LEFT JOIN hr_sa_work_schedules s ON s.id = e.schedule_id
         WHERE e.id = ANY($1::int[])`,
        [employeeIds]
      );

      if (empRes.rows.length === 0) {
        return NextResponse.json(
          { success: false, error: "발송 대상 구성원을 찾을 수 없습니다." },
          { status: 404 }
        );
      }

      const todayYmd = getKstTodayYmd();
      const customTitle = String(body.title || "").trim();
      const customStart = String(body.contractStartDate || "").trim();
      const customEnd =
        String(body.contractEndDate || "").trim() || "기한의 정함 없음";
      const overrideSalary =
        body.salaryAmount !== undefined && Number(body.salaryAmount) > 0
          ? Math.round(Number(body.salaryAmount))
          : null;

      let issuedCount = 0;
      for (const emp of empRes.rows) {
        const salaryAmount =
          overrideSalary !== null ? overrideSalary : Number(emp.base_salary || 0);
        const startDate = customStart || emp.hire_date || todayYmd;
        const renderedBody = renderContractTemplateBody(tpl.body_template, {
          성명: emp.name,
          사번: emp.employee_no,
          부서: emp.department_name,
          직급: emp.position_name,
          입사일: emp.hire_date,
          계약시작일: startDate,
          계약종료일: customEnd,
          기본급: salaryAmount.toLocaleString("ko-KR"),
          소정근로시간: `${emp.scheduled_start} ~ ${emp.scheduled_end}`,
          작성일: todayYmd,
        });

        const baseDocTitle = customTitle || tpl.title;
        const docTitle = baseDocTitle.includes(emp.name)
          ? baseDocTitle
          : `${baseDocTitle} (${emp.name})`;

        await pool.query(
          `INSERT INTO hr_sa_contracts (
             template_id,
             contract_kind,
             title,
             employee_id,
             rendered_body,
             salary_amount,
             contract_start_date,
             contract_end_date,
             status,
             sent_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'SENT', NOW())`,
          [
            tpl.id,
            tpl.contract_kind,
            docTitle,
            Number(emp.id),
            renderedBody,
            salaryAmount,
            startDate,
            customEnd,
          ]
        );
        issuedCount += 1;
      }

      return NextResponse.json({ success: true, issuedCount });
    }

    if (action === "SIGN_CONTRACT") {
      const id = Number(body.id ?? body.contractId ?? 0);
      const signatureDataUrl = String(body.signatureDataUrl || "").trim();

      if (!id) {
        return NextResponse.json(
          { success: false, error: "서명할 계약서 ID가 필요합니다." },
          { status: 400 }
        );
      }

      if (!signatureDataUrl.startsWith("data:image/")) {
        return NextResponse.json(
          {
            success: false,
            error: "유효한 전자서명 이미지(data:image/)가 필요합니다.",
          },
          { status: 400 }
        );
      }

      const checkRes = await pool.query<{
        id: number;
        employee_id: number;
        status: string;
        rendered_body: string;
      }>(
        `SELECT id, employee_id, status, rendered_body FROM hr_sa_contracts WHERE id = $1`,
        [id]
      );

      const contract = checkRes.rows[0];
      if (!contract) {
        return NextResponse.json(
          { success: false, error: "대상 전자계약서를 찾을 수 없습니다." },
          { status: 404 }
        );
      }

      if (Number(contract.employee_id) !== meId && meRole !== "ADMIN") {
        return NextResponse.json(
          { success: false, error: "계약 당사자 본인만 서명할 수 있습니다." },
          { status: 403 }
        );
      }

      if (contract.status === "SIGNED") {
        return NextResponse.json(
          { success: false, error: "이미 서명 체결이 완료된 계약서입니다." },
          { status: 400 }
        );
      }

      const signedAtIso = new Date().toISOString();
      const signerUserAgent = String(req.headers.get("user-agent") || "").slice(0, 250);
      const documentHash = crypto
        .createHash("sha256")
        .update(
          [
            id,
            contract.employee_id,
            contract.rendered_body,
            signedAtIso,
            clientIp,
          ].join("|")
        )
        .digest("hex");

      await pool.query(
        `UPDATE hr_sa_contracts
         SET status = 'SIGNED',
             signed_at = $2::timestamptz,
             signature_data_url = $3,
             signer_ip = $4,
             signer_user_agent = $5,
             document_hash = $6
         WHERE id = $1`,
        [id, signedAtIso, signatureDataUrl, clientIp, signerUserAgent, documentHash]
      );

      return NextResponse.json({
        success: true,
        signedAt: signedAtIso,
        documentHash,
      });
    }

    if (action === "ISSUE_CERTIFICATE") {
      const targetEmployeeId =
        body.employeeId !== undefined &&
        body.employeeId !== null &&
        Number(body.employeeId) > 0
          ? Number(body.employeeId)
          : meId;

      if (!isManagerOrAdmin && targetEmployeeId !== meId) {
        return NextResponse.json(
          {
            success: false,
            error: "일반 구성원은 본인 명의 증명서만 발급할 수 있습니다.",
          },
          { status: 403 }
        );
      }

      const rawCertType = String(
        body.certType || "CERT_EMPLOYMENT"
      ).toUpperCase() as HrCertificateType;
      const certType: HrCertificateType =
        rawCertType === "CERT_CAREER" ? "CERT_CAREER" : "CERT_EMPLOYMENT";
      const purpose =
        String(body.purpose || "").trim() || "관공서·금융기관 제출용";
      const submitTo = String(body.submitTo || "").trim() || "제출처";

      const empCheck = await pool.query(
        `SELECT id FROM hr_sa_employees WHERE id = $1 LIMIT 1`,
        [targetEmployeeId]
      );
      if (empCheck.rows.length === 0) {
        return NextResponse.json(
          { success: false, error: "발급 대상 구성원을 찾을 수 없습니다." },
          { status: 404 }
        );
      }

      const ymdCompact = getKstTodayYmd().replace(/-/g, "");
      const prefix = `CERT-${ymdCompact}-`;
      const lastRes = await pool.query<{ issue_no: string }>(
        `SELECT issue_no
         FROM hr_sa_certificates
         WHERE issue_no LIKE $1
         ORDER BY issue_no DESC
         LIMIT 1`,
        [`${prefix}%`]
      );

      let nextSeq = 1;
      if (lastRes.rows[0]?.issue_no) {
        const tail = lastRes.rows[0].issue_no.slice(prefix.length);
        const parsed = parseInt(tail, 10);
        if (Number.isFinite(parsed) && parsed >= 1) {
          nextSeq = parsed + 1;
        }
      }
      const issueNo = `${prefix}${String(nextSeq).padStart(3, "0")}`;
      const issuerName = isManagerOrAdmin ? me.name : "인사총무팀";

      const ins = await pool.query<{ id: number; issue_no: string }>(
        `INSERT INTO hr_sa_certificates (
           issue_no, cert_type, employee_id, purpose, submit_to, issuer_name
         ) VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, issue_no`,
        [issueNo, certType, targetEmployeeId, purpose, submitTo, issuerName]
      );

      return NextResponse.json({
        success: true,
        id: Number(ins.rows[0].id),
        issueNo: ins.rows[0].issue_no,
      });
    }

    return NextResponse.json(
      { success: false, error: "지원하지 않는 요청 구분입니다." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/hr/contracts]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "전자계약 및 증명서 처리 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

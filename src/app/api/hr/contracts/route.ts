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
        template_code: string;
        title: string;
        contract_kind: string;
        body_template: string;
      }>(
        `SELECT id, COALESCE(template_code, '') AS template_code, title, contract_kind, body_template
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

      const alsoIssueNda = Boolean(body.alsoIssueNda);
      let ndaTpl: {
        id: number;
        title: string;
        contract_kind: string;
        body_template: string;
      } | null = null;
      if (alsoIssueNda && tpl.template_code !== "NDA" && tpl.contract_kind !== "비밀유지서약서") {
        const ndaRes = await pool.query<{
          id: number;
          title: string;
          contract_kind: string;
          body_template: string;
        }>(
          `SELECT id, title, contract_kind, body_template
           FROM hr_sa_contract_templates
           WHERE template_code = 'NDA' OR contract_kind = '비밀유지서약서'
           ORDER BY id ASC
           LIMIT 1`
        );
        ndaTpl = ndaRes.rows[0] ?? null;
      }

      const empRes = await pool.query<{
        id: number;
        employee_no: string;
        name: string;
        position_name: string;
        duty_name: string;
        hire_date: string;
        resident_no_masked: string;
        address: string;
        phone: string;
        email: string;
        base_salary: string;
        meal_allowance: string;
        position_allowance: string;
        hourly_wage: string;
        daily_wage: string;
        bank_name: string;
        bank_account_masked: string;
        department_name: string;
        company_name: string;
        company_ceo: string;
        company_biz_no: string;
        company_address: string;
        work_location_name: string;
        work_location_address: string;
        scheduled_start: string;
        scheduled_end: string;
        break_minutes: number;
        work_days: string;
      }>(
        `SELECT
           e.id,
           e.employee_no,
           e.name,
           e.position_name,
           COALESCE(e.duty_name, '') AS duty_name,
           e.hire_date,
           COALESCE(e.resident_no_masked, '') AS resident_no_masked,
           COALESCE(e.address, '') AS address,
           COALESCE(e.phone, '') AS phone,
           COALESCE(e.email, '') AS email,
           e.base_salary::text,
           COALESCE(e.meal_allowance, 0)::text AS meal_allowance,
           COALESCE(e.position_allowance, 0)::text AS position_allowance,
           COALESCE(e.hourly_wage, 0)::text AS hourly_wage,
           COALESCE(e.daily_wage, 0)::text AS daily_wage,
           COALESCE(e.bank_name, '') AS bank_name,
           COALESCE(e.bank_account_masked, '') AS bank_account_masked,
           COALESCE(d.name, '미배정') AS department_name,
           COALESCE(co.name, '(주)원데이타') AS company_name,
           COALESCE(co.ceo_name, '양종운') AS company_ceo,
           COALESCE(co.biz_reg_no, '') AS company_biz_no,
           COALESCE(co.address, '') AS company_address,
           COALESCE(wl.name, d.name, '사업장 내') AS work_location_name,
           COALESCE(wl.address, d.address, co.address, '') AS work_location_address,
           COALESCE(NULLIF(e.contract_start_time, ''), s.start_time, '09:00') AS scheduled_start,
           COALESCE(NULLIF(e.contract_end_time, ''), s.end_time, '18:00') AS scheduled_end,
           COALESCE(e.contract_break_minutes, s.break_minutes, 60) AS break_minutes,
           COALESCE(s.work_days, '월,화,수,목,금') AS work_days
         FROM hr_sa_employees e
         LEFT JOIN hr_sa_departments d ON d.id = e.department_id
         LEFT JOIN hr_sa_companies co ON co.id = e.company_id
         LEFT JOIN hr_sa_work_locations wl ON wl.id = COALESCE(e.work_location_id, d.work_location_id)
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
        const baseSalary =
          overrideSalary !== null ? overrideSalary : Number(emp.base_salary || 0);
        const mealAllow = Number(emp.meal_allowance || 0);
        const posAllow = Number(emp.position_allowance || 0);
        const monthlyTotal = baseSalary + mealAllow + posAllow;
        const hourlyWage = Number(emp.hourly_wage || 0);
        const dailyWage = Number(emp.daily_wage || 0);
        const startDate = customStart || emp.hire_date || todayYmd;
        const breakMin = Number(emp.break_minutes || 60);
        const breakLabel = breakMin >= 60 ? `${Math.round(breakMin / 60)}시간 (${breakMin}분)` : `${breakMin}분`;

        const vars: Record<string, string> = {
          회사명: emp.company_name,
          대표자: emp.company_ceo || "양종운",
          사업자번호: emp.company_biz_no || "-",
          회사주소: emp.company_address || "-",
          근무지: emp.work_location_address
            ? `${emp.work_location_name} (${emp.work_location_address})`
            : emp.work_location_name,
          업무내용: emp.duty_name && emp.duty_name !== "팀원"
            ? `${emp.department_name} (${emp.duty_name})`
            : emp.department_name,
          성명: emp.name,
          사번: emp.employee_no,
          부서: emp.department_name,
          직급: emp.position_name,
          주민등록번호: emp.resident_no_masked || "-",
          주소: emp.address || "-",
          연락처: emp.phone || "-",
          이메일: emp.email || "-",
          입사일: emp.hire_date || todayYmd,
          계약시작일: startDate,
          계약종료일: customEnd,
          계약구분: tpl.contract_kind,
          소정근로시간: `${emp.scheduled_start} ~ ${emp.scheduled_end}`,
          휴게시간: breakLabel,
          근무요일: emp.work_days || "월,화,수,목,금",
          기본급: baseSalary.toLocaleString("ko-KR"),
          식대: mealAllow.toLocaleString("ko-KR"),
          직책수당: posAllow.toLocaleString("ko-KR"),
          고정연장수당: "0",
          월급여합계: monthlyTotal.toLocaleString("ko-KR"),
          시급: hourlyWage.toLocaleString("ko-KR"),
          일급: dailyWage.toLocaleString("ko-KR"),
          급여은행: emp.bank_name || "-",
          계좌번호: emp.bank_account_masked || "-",
          작성일: todayYmd,
        };

        const renderedBody = renderContractTemplateBody(tpl.body_template, vars);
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
            baseSalary,
            startDate,
            customEnd,
          ]
        );
        issuedCount += 1;

        if (ndaTpl) {
          const ndaBody = renderContractTemplateBody(ndaTpl.body_template, {
            ...vars,
            계약구분: ndaTpl.contract_kind,
          });
          const ndaTitle = `${ndaTpl.title} (${emp.name})`;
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
             ) VALUES ($1, $2, $3, $4, $5, 0, $6, $7, 'SENT', NOW())`,
            [
              ndaTpl.id,
              ndaTpl.contract_kind,
              ndaTitle,
              Number(emp.id),
              ndaBody,
              startDate,
              "재직 및 퇴사 후 영구",
            ]
          );
          issuedCount += 1;
        }
      }

      return NextResponse.json({ success: true, issuedCount });
    }

    if (action === "SIGN_CONTRACT") {
      const id = Number(body.id ?? body.contractId ?? 0);
      const signatureDataUrl = String(body.signatureDataUrl || "").trim();
      const biometricToken = String(body.biometricToken || "").trim();
      const requireBiometric = Boolean(body.requireBiometric);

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

      let biometricVerified = false;
      let biometricMethod = "STANDARD";
      let biometricDeviceLabel = "";
      let biometricVerifiedAtIso: string | null = null;

      if (biometricToken) {
        const tokenRes = await pool.query<{ id: number; verified_at: string }>(
          `SELECT id, verified_at::text
           FROM hr_sa_webauthn_challenges
           WHERE employee_id = $1
             AND purpose = 'AUTH'
             AND token = $2
             AND verified_at IS NOT NULL
             AND expires_at > NOW()
           ORDER BY id DESC
           LIMIT 1`,
          [meId, biometricToken]
        );
        const matched = tokenRes.rows[0];
        if (!matched) {
          return NextResponse.json(
            {
              success: false,
              error:
                "생체인증(지문·Face ID) 토큰이 만료되었거나 유효하지 않습니다. 다시 인증해 주세요.",
            },
            { status: 400 }
          );
        }
        await pool.query(
          `DELETE FROM hr_sa_webauthn_challenges WHERE id = $1`,
          [matched.id]
        );
        const credRes = await pool.query<{ device_label: string }>(
          `SELECT device_label FROM hr_sa_webauthn_credentials WHERE employee_id = $1 ORDER BY last_used_at DESC NULLS LAST LIMIT 1`,
          [meId]
        );
        biometricVerified = true;
        biometricMethod = "WEBAUTHN_BIOMETRIC";
        biometricDeviceLabel = String(credRes.rows[0]?.device_label || "등록 생체 단말");
        biometricVerifiedAtIso = new Date().toISOString();
      } else if (requireBiometric) {
        return NextResponse.json(
          {
            success: false,
            error: "모바일 근로계약 체결 시 지문 또는 Face ID 본인확인이 필요합니다.",
          },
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
            biometricMethod,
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
             document_hash = $6,
             biometric_verified = $7,
             biometric_method = $8,
             biometric_device_label = $9,
             biometric_verified_at = $10::timestamptz
         WHERE id = $1`,
        [
          id,
          signedAtIso,
          signatureDataUrl,
          clientIp,
          signerUserAgent,
          documentHash,
          biometricVerified,
          biometricMethod,
          biometricDeviceLabel,
          biometricVerifiedAtIso,
        ]
      );

      return NextResponse.json({
        success: true,
        signedAt: signedAtIso,
        documentHash,
        biometricVerified,
        biometricDeviceLabel,
      });
    }

    if (action === "UPLOAD_EMPLOYEE_DOC") {
      const targetEmployeeId =
        body.employeeId !== undefined && Number(body.employeeId) > 0
          ? Number(body.employeeId)
          : meId;

      if (!isManagerOrAdmin && targetEmployeeId !== meId) {
        return NextResponse.json(
          { success: false, error: "본인 입사서류만 업로드할 수 있습니다." },
          { status: 403 }
        );
      }

      const rawDocType = String(body.docType || "").toUpperCase();
      if (rawDocType !== "BANKBOOK" && rawDocType !== "ID_CARD") {
        return NextResponse.json(
          { success: false, error: "지원하지 않는 서류 구분입니다. (BANKBOOK / ID_CARD)" },
          { status: 400 }
        );
      }

      const fileName = String(body.fileName || "document.jpg").trim().slice(0, 200);
      const mimeType = String(body.mimeType || "image/jpeg").trim().slice(0, 80);
      const fileDataUrl = String(body.fileDataUrl || "").trim();
      const bankName = String(body.bankName || "").trim().slice(0, 60);
      const accountNumberMasked = String(body.accountNumberMasked || "").trim().slice(0, 80);

      if (
        !fileDataUrl.startsWith("data:image/") &&
        !fileDataUrl.startsWith("data:application/pdf")
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "이미지(JPG/PNG/WEBP) 또는 PDF 파일만 업로드할 수 있습니다.",
          },
          { status: 400 }
        );
      }

      if (fileDataUrl.length > 5_500_000) {
        return NextResponse.json(
          {
            success: false,
            error: "파일 크기가 너무 큽니다. 4MB 이하 파일로 업로드해 주세요.",
          },
          { status: 400 }
        );
      }

      const fileSize = Math.round((fileDataUrl.length * 3) / 4);

      const upRes = await pool.query<{ id: number }>(
        `INSERT INTO hr_sa_employee_documents (
           employee_id, doc_type, file_name, mime_type, file_size, file_data_url,
           bank_name, account_number_masked, review_status, review_note, reviewed_by_name, reviewed_at, uploaded_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'SUBMITTED', '', '', NULL, NOW())
         ON CONFLICT (employee_id, doc_type)
         DO UPDATE SET
           file_name = EXCLUDED.file_name,
           mime_type = EXCLUDED.mime_type,
           file_size = EXCLUDED.file_size,
           file_data_url = EXCLUDED.file_data_url,
           bank_name = EXCLUDED.bank_name,
           account_number_masked = EXCLUDED.account_number_masked,
           review_status = 'SUBMITTED',
           review_note = '',
           reviewed_by_name = '',
           reviewed_at = NULL,
           uploaded_at = NOW()
         RETURNING id`,
        [
          targetEmployeeId,
          rawDocType,
          fileName,
          mimeType,
          fileSize,
          fileDataUrl,
          bankName,
          accountNumberMasked,
        ]
      );

      // 통장사본 업로드 시 은행명·계좌번호가 입력된 경우 인사카드에도 반영
      if (rawDocType === "BANKBOOK" && (bankName || accountNumberMasked)) {
        await pool.query(
          `UPDATE hr_sa_employees
           SET bank_name = CASE WHEN $2 <> '' THEN $2 ELSE bank_name END,
               bank_account_masked = CASE WHEN $3 <> '' THEN $3 ELSE bank_account_masked END
           WHERE id = $1`,
          [targetEmployeeId, bankName, accountNumberMasked]
        );
      }

      return NextResponse.json({ success: true, id: Number(upRes.rows[0].id) });
    }

    if (action === "REVIEW_EMPLOYEE_DOC") {
      if (!isManagerOrAdmin) {
        return NextResponse.json(
          { success: false, error: "입사서류 검수는 관리자 권한이 필요합니다." },
          { status: 403 }
        );
      }
      const id = Number(body.id || 0);
      const reviewStatus = String(body.reviewStatus || "").toUpperCase();
      const reviewNote = String(body.reviewNote || "").trim().slice(0, 250);
      if (!id || (reviewStatus !== "APPROVED" && reviewStatus !== "REJECTED")) {
        return NextResponse.json(
          { success: false, error: "유효한 서류 ID와 검수 상태(APPROVED/REJECTED)가 필요합니다." },
          { status: 400 }
        );
      }

      const upd = await pool.query<{ id: number }>(
        `UPDATE hr_sa_employee_documents
         SET review_status = $2,
             review_note = $3,
             reviewed_by_name = $4,
             reviewed_at = NOW()
         WHERE id = $1
         RETURNING id`,
        [id, reviewStatus, reviewNote, me.name]
      );
      if ((upd.rowCount ?? 0) === 0) {
        return NextResponse.json(
          { success: false, error: "대상 입사서류를 찾을 수 없습니다." },
          { status: 404 }
        );
      }
      return NextResponse.json({ success: true, id: Number(upd.rows[0].id) });
    }

    if (action === "DELETE_EMPLOYEE_DOC") {
      const id = Number(body.id || 0);
      if (!id) {
        return NextResponse.json(
          { success: false, error: "삭제할 서류 ID가 필요합니다." },
          { status: 400 }
        );
      }
      const docRes = await pool.query<{ employee_id: number; review_status: string }>(
        `SELECT employee_id, review_status FROM hr_sa_employee_documents WHERE id = $1 LIMIT 1`,
        [id]
      );
      const doc = docRes.rows[0];
      if (!doc) {
        return NextResponse.json(
          { success: false, error: "대상 입사서류를 찾을 수 없습니다." },
          { status: 404 }
        );
      }
      if (!isManagerOrAdmin && Number(doc.employee_id) !== meId) {
        return NextResponse.json(
          { success: false, error: "삭제 권한이 없습니다." },
          { status: 403 }
        );
      }
      await pool.query(`DELETE FROM hr_sa_employee_documents WHERE id = $1`, [id]);
      return NextResponse.json({ success: true });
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

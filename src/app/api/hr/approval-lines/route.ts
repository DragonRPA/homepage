import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import {
  ensureDefaultApprovalLineTemplates,
  isTemplateEligibleForSubmitter,
  loadSubmitterContext,
  parseApprovalLineSteps,
  resolveApprovalLineSteps,
  seedSampleApprovalLineTemplates,
} from "@/lib/hrApprovalLineResolver";
import type {
  HrApprovalLineTemplate,
  HrApprovalScopeType,
  HrApprovalSubmitterType,
  HrRoleCode,
} from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

const VALID_SCOPES = new Set<HrApprovalScopeType>(["ALL", "COMPANY", "DEPARTMENT"]);
const VALID_SUBMITTERS = new Set<HrApprovalSubmitterType>(["ANY", "MEMBER", "LEADER"]);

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
    await ensureDefaultApprovalLineTemplates(pool);

    const ctx = await loadSubmitterContext(pool, Number(session.uid));
    if (!ctx) {
      return NextResponse.json(
        { success: false, error: "유효하지 않은 사용자 계정입니다." },
        { status: 401 }
      );
    }

    const isManagerOrAdmin = ctx.roleCode === "ADMIN" || ctx.roleCode === "MANAGER";

    const [tplRes, deptRes, empRes] = await Promise.all([
      pool.query(
        `SELECT t.*,
                COALESCE(c.name, '') AS company_name,
                COALESCE(d.name, '') AS department_name
         FROM hr_sa_approval_line_templates t
         LEFT JOIN hr_sa_companies c ON c.id = t.company_id
         LEFT JOIN hr_sa_departments d ON d.id = t.department_id
         ORDER BY t.sort_order ASC, t.id ASC`
      ),
      pool.query<{ id: number; name: string }>(`SELECT id, name FROM hr_sa_departments`),
      pool.query<{ id: number; name: string }>(`SELECT id, name FROM hr_sa_employees`),
    ]);

    const deptNameById = new Map(deptRes.rows.map((d) => [Number(d.id), d.name]));
    const empNameById = new Map(empRes.rows.map((e) => [Number(e.id), e.name]));

    const allTemplates: HrApprovalLineTemplate[] = tplRes.rows.map((r) => {
      const steps = parseApprovalLineSteps(r.steps_json).map((s) => ({
        ...s,
        targetDepartmentName: s.targetDepartmentId
          ? deptNameById.get(s.targetDepartmentId) || s.targetDepartmentName || ""
          : "",
        targetEmployeeName: s.targetEmployeeId
          ? empNameById.get(s.targetEmployeeId) || s.targetEmployeeName || ""
          : "",
      }));
      return {
        id: Number(r.id),
        name: String(r.name || ""),
        scopeType: String(r.scope_type || "ALL").toUpperCase() as HrApprovalScopeType,
        companyId: r.company_id !== null ? Number(r.company_id) : null,
        companyName: String(r.company_name || ""),
        departmentId: r.department_id !== null ? Number(r.department_id) : null,
        departmentName: String(r.department_name || ""),
        submitterType: String(
          r.submitter_type || "ANY"
        ).toUpperCase() as HrApprovalSubmitterType,
        steps,
        isActive: Boolean(r.is_active),
        sortOrder: Number(r.sort_order || 10),
      };
    });

    const eligible = allTemplates.filter((t) =>
      isTemplateEligibleForSubmitter(t, ctx)
    );
    const availableTemplates = await Promise.all(
      eligible.map(async (t) => ({
        ...t,
        resolvedSteps: await resolveApprovalLineSteps(pool, t.steps, ctx),
      }))
    );

    return NextResponse.json({
      success: true,
      submitterContext: ctx,
      templates: isManagerOrAdmin ? allTemplates : [],
      availableTemplates,
    });
  } catch (err) {
    console.error("[GET /api/hr/approval-lines]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "결재선 목록 조회에 실패했습니다.",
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
    const meRes = await pool.query<{ id: number; role_code: string }>(
      `SELECT id, role_code FROM hr_sa_employees WHERE id = $1::int AND employment_status <> 'RESIGNED' LIMIT 1`,
      [session.uid]
    );
    const meRole = String(meRes.rows[0]?.role_code || "").toUpperCase() as HrRoleCode;
    if (meRole !== "ADMIN" && meRole !== "MANAGER") {
      return NextResponse.json(
        { success: false, error: "결재선 설계는 인사담당자 또는 관리자 권한이 필요합니다." },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "").toUpperCase();

    if (action === "SAVE_TEMPLATE") {
      const id = Number(body.id || 0);
      const name = String(body.name || "").trim().slice(0, 120);
      const rawScope = String(body.scopeType || "ALL").toUpperCase() as HrApprovalScopeType;
      const scopeType: HrApprovalScopeType = VALID_SCOPES.has(rawScope)
        ? rawScope
        : "ALL";
      const companyId =
        scopeType === "COMPANY" || scopeType === "DEPARTMENT"
          ? Number(body.companyId || 0) > 0
            ? Number(body.companyId)
            : null
          : null;
      const departmentId =
        scopeType === "DEPARTMENT"
          ? Number(body.departmentId || 0) > 0
            ? Number(body.departmentId)
            : null
          : null;

      const rawSubmitter = String(
        body.submitterType || "ANY"
      ).toUpperCase() as HrApprovalSubmitterType;
      const submitterType: HrApprovalSubmitterType = VALID_SUBMITTERS.has(rawSubmitter)
        ? rawSubmitter
        : "ANY";

      const steps = parseApprovalLineSteps(body.steps);
      const isActive = body.isActive !== undefined ? Boolean(body.isActive) : true;
      const sortOrder = Number.isFinite(Number(body.sortOrder))
        ? Math.round(Number(body.sortOrder))
        : 10;

      if (!name) {
        return NextResponse.json(
          { success: false, error: "결재선 명칭을 입력해 주세요." },
          { status: 400 }
        );
      }
      if (scopeType === "COMPANY" && !companyId) {
        return NextResponse.json(
          { success: false, error: "제한조건 대상 회사를 선택해 주세요." },
          { status: 400 }
        );
      }
      if (scopeType === "DEPARTMENT" && !departmentId) {
        return NextResponse.json(
          { success: false, error: "제한조건 대상 부서를 선택해 주세요." },
          { status: 400 }
        );
      }
      if (steps.length === 0) {
        return NextResponse.json(
          { success: false, error: "1차 결재자를 반드시 지정해 주세요." },
          { status: 400 }
        );
      }
      for (const s of steps) {
        if (s.approverType === "OTHER_DEPT_LEADER" && !s.targetDepartmentId) {
          return NextResponse.json(
            {
              success: false,
              error: `${s.stepOrder}차 결재자(타부서장)의 대상 부서를 선택해 주세요.`,
            },
            { status: 400 }
          );
        }
        if (s.approverType === "SPECIFIC_USER" && !s.targetEmployeeId) {
          return NextResponse.json(
            {
              success: false,
              error: `${s.stepOrder}차 결재자(타부서 특정인)의 대상 임직원을 선택해 주세요.`,
            },
            { status: 400 }
          );
        }
      }

      const stepsJson = JSON.stringify(steps);

      if (id > 0) {
        const upd = await pool.query<{ id: number }>(
          `UPDATE hr_sa_approval_line_templates
           SET name = $2::text,
               scope_type = $3::text,
               company_id = $4::int,
               department_id = $5::int,
               submitter_type = $6::text,
               steps_json = $7::text,
               is_active = $8::boolean,
               sort_order = $9::int,
               updated_at = NOW()
           WHERE id = $1::int
           RETURNING id`,
          [
            id,
            name,
            scopeType,
            companyId,
            departmentId,
            submitterType,
            stepsJson,
            isActive,
            sortOrder,
          ]
        );
        if ((upd.rowCount ?? 0) === 0) {
          return NextResponse.json(
            { success: false, error: "수정할 결재선을 찾을 수 없습니다." },
            { status: 404 }
          );
        }
        return NextResponse.json({ success: true, id: Number(upd.rows[0].id) });
      }

      const ins = await pool.query<{ id: number }>(
        `INSERT INTO hr_sa_approval_line_templates (
           name, scope_type, company_id, department_id, submitter_type, steps_json, is_active, sort_order
         ) VALUES ($1::text, $2::text, $3::int, $4::int, $5::text, $6::text, $7::boolean, $8::int)
         RETURNING id`,
        [
          name,
          scopeType,
          companyId,
          departmentId,
          submitterType,
          stepsJson,
          isActive,
          sortOrder,
        ]
      );
      return NextResponse.json({ success: true, id: Number(ins.rows[0].id) });
    }

    if (action === "DELETE_TEMPLATE") {
      const id = Number(body.id || 0);
      if (!id) {
        return NextResponse.json(
          { success: false, error: "삭제할 결재선 ID가 필요합니다." },
          { status: 400 }
        );
      }
      await pool.query(
        `DELETE FROM hr_sa_approval_line_templates WHERE id = $1::int`,
        [id]
      );
      return NextResponse.json({ success: true });
    }

    if (action === "SEED_SAMPLES") {
      const result = await seedSampleApprovalLineTemplates(pool);
      return NextResponse.json({
        success: true,
        ...result,
      });
    }

    return NextResponse.json(
      { success: false, error: "지원하지 않는 요청 구분입니다." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/hr/approval-lines]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "결재선 저장 처리 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

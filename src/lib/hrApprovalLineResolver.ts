import type { Pool } from "pg";
import {
  HR_APPROVAL_STEP_ROLE_LABELS,
  type HrApprovalLineStepDef,
  type HrApprovalLineTemplate,
  type HrApprovalScopeType,
  type HrApprovalStepRole,
  type HrApprovalSubmitterType,
  type HrRequestApprovalStep,
} from "./hrStandaloneTypes";

const VALID_STEP_ROLES = new Set<HrApprovalStepRole>([
  "DEPT_LEADER",
  "HR_MANAGER",
  "CEO",
  "OTHER_DEPT_LEADER",
  "SPECIFIC_USER",
]);

export function parseApprovalLineSteps(raw: unknown): HrApprovalLineStepDef[] {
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

  const out: HrApprovalLineStepDef[] = [];
  let order = 1;
  for (const item of arr) {
    if (!item || typeof item !== "object" || order > 3) continue;
    const rec = item as Record<string, unknown>;
    const rawRole = String(rec.approverType || "").toUpperCase() as HrApprovalStepRole;
    if (!VALID_STEP_ROLES.has(rawRole)) continue;
    const targetDepartmentId =
      rec.targetDepartmentId !== null &&
      rec.targetDepartmentId !== undefined &&
      Number(rec.targetDepartmentId) > 0
        ? Number(rec.targetDepartmentId)
        : null;
    const targetEmployeeId =
      rec.targetEmployeeId !== null &&
      rec.targetEmployeeId !== undefined &&
      Number(rec.targetEmployeeId) > 0
        ? Number(rec.targetEmployeeId)
        : null;

    out.push({
      stepOrder: order as 1 | 2 | 3,
      approverType: rawRole,
      targetDepartmentId,
      targetDepartmentName: String(rec.targetDepartmentName || ""),
      targetEmployeeId,
      targetEmployeeName: String(rec.targetEmployeeName || ""),
    });
    order += 1;
  }
  return out;
}

export function parseRequestApprovalSteps(raw: unknown): HrRequestApprovalStep[] {
  if (!raw) return [];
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
  const out: HrRequestApprovalStep[] = [];
  for (const item of arr) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const rawRole = String(rec.approverType || "DEPT_LEADER").toUpperCase() as HrApprovalStepRole;
    const statusRaw = String(rec.status || "WAITING").toUpperCase();
    const status: HrRequestApprovalStep["status"] =
      statusRaw === "APPROVED"
        ? "APPROVED"
        : statusRaw === "REJECTED"
        ? "REJECTED"
        : statusRaw === "PENDING"
        ? "PENDING"
        : "WAITING";
    out.push({
      stepOrder: Number(rec.stepOrder || out.length + 1),
      approverType: VALID_STEP_ROLES.has(rawRole) ? rawRole : "DEPT_LEADER",
      roleLabel: String(
        rec.roleLabel ||
          HR_APPROVAL_STEP_ROLE_LABELS[
            VALID_STEP_ROLES.has(rawRole) ? rawRole : "DEPT_LEADER"
          ]
      ),
      approverId:
        rec.approverId !== null &&
        rec.approverId !== undefined &&
        Number(rec.approverId) > 0
          ? Number(rec.approverId)
          : null,
      approverName: String(rec.approverName || ""),
      status,
      comment: String(rec.comment || ""),
      decidedAt: rec.decidedAt ? String(rec.decidedAt) : null,
    });
  }
  out.sort((a, b) => a.stepOrder - b.stepOrder);
  return out;
}

/**
 * 샘플 결재선 템플릿 10종(전사 공통 6종 + 실제 회사·부서·특정인 기반 4종) 시드.
 * 동일 명칭이 이미 존재하면 건너뛰며, 신규 건만 멱등하게 적재한다.
 */
export async function seedSampleApprovalLineTemplates(pool: Pool): Promise<{
  insertedCount: number;
  skippedCount: number;
  totalCount: number;
}> {
  const [existingRes, companiesRes, deptsRes, empsRes] = await Promise.all([
    pool.query<{ name: string }>(`SELECT name FROM hr_sa_approval_line_templates`),
    pool.query<{ id: number; name: string; company_type: string }>(
      `SELECT id, name, company_type FROM hr_sa_companies ORDER BY id ASC`
    ),
    pool.query<{ id: number; company_id: number | null; name: string }>(
      `SELECT id, company_id, name FROM hr_sa_departments ORDER BY id ASC`
    ),
    pool.query<{
      id: number;
      name: string;
      position_name: string;
      role_code: string;
    }>(
      `SELECT id, name, position_name, role_code
       FROM hr_sa_employees
       WHERE employment_status <> 'RESIGNED'
       ORDER BY id ASC`
    ),
  ]);

  const existingNames = new Set(existingRes.rows.map((r) => String(r.name || "").trim()));

  const hqCompany =
    companiesRes.rows.find((c) => c.company_type === "HQ") || companiesRes.rows[0] || null;
  const subCompany =
    companiesRes.rows.find((c) => c.company_type !== "HQ" && c.id !== hqCompany?.id) ||
    companiesRes.rows[1] ||
    null;

  const mgmtDept =
    deptsRes.rows.find(
      (d) =>
        (!hqCompany || Number(d.company_id) === Number(hqCompany.id)) &&
        d.name.includes("경영지원")
    ) ||
    deptsRes.rows.find((d) => hqCompany && Number(d.company_id) === Number(hqCompany.id)) ||
    null;

  const subOpsDept =
    deptsRes.rows.find(
      (d) =>
        subCompany &&
        Number(d.company_id) === Number(subCompany.id) &&
        d.name.includes("운영")
    ) ||
    deptsRes.rows.find((d) => subCompany && Number(d.company_id) === Number(subCompany.id)) ||
    null;

  const execEmployee =
    empsRes.rows.find(
      (e) =>
        String(e.position_name || "").includes("상무") ||
        String(e.position_name || "").includes("전무") ||
        String(e.position_name || "").includes("이사")
    ) ||
    empsRes.rows.find(
      (e) =>
        String(e.role_code || "").toUpperCase() === "ADMIN" &&
        !String(e.position_name || "").includes("대표")
    ) ||
    empsRes.rows[0] ||
    null;

  const samples: Array<{
    name: string;
    scopeType: HrApprovalScopeType;
    companyId: number | null;
    departmentId: number | null;
    submitterType: HrApprovalSubmitterType;
    steps: HrApprovalLineStepDef[];
    sortOrder: number;
  }> = [
    {
      name: "팀원 기본 연차 (1차 팀장)",
      scopeType: "ALL",
      companyId: null,
      departmentId: null,
      submitterType: "MEMBER",
      steps: [{ stepOrder: 1, approverType: "DEPT_LEADER" }],
      sortOrder: 10,
    },
    {
      name: "팀원 장기휴가 (팀장→인사담당자)",
      scopeType: "ALL",
      companyId: null,
      departmentId: null,
      submitterType: "MEMBER",
      steps: [
        { stepOrder: 1, approverType: "DEPT_LEADER" },
        { stepOrder: 2, approverType: "HR_MANAGER" },
      ],
      sortOrder: 20,
    },
    {
      name: "팀원 경조사·특별휴가 (팀장→인사→대표)",
      scopeType: "ALL",
      companyId: null,
      departmentId: null,
      submitterType: "MEMBER",
      steps: [
        { stepOrder: 1, approverType: "DEPT_LEADER" },
        { stepOrder: 2, approverType: "HR_MANAGER" },
        { stepOrder: 3, approverType: "CEO" },
      ],
      sortOrder: 30,
    },
    {
      name: "팀장 연차 (팀장 전결)",
      scopeType: "ALL",
      companyId: null,
      departmentId: null,
      submitterType: "LEADER",
      steps: [{ stepOrder: 1, approverType: "DEPT_LEADER" }],
      sortOrder: 40,
    },
    {
      name: "팀장 연차 (인사담당자)",
      scopeType: "ALL",
      companyId: null,
      departmentId: null,
      submitterType: "LEADER",
      steps: [{ stepOrder: 1, approverType: "HR_MANAGER" }],
      sortOrder: 50,
    },
    {
      name: "팀장 장기휴가 (인사담당자→대표이사)",
      scopeType: "ALL",
      companyId: null,
      departmentId: null,
      submitterType: "LEADER",
      steps: [
        { stepOrder: 1, approverType: "HR_MANAGER" },
        { stepOrder: 2, approverType: "CEO" },
      ],
      sortOrder: 60,
    },
  ];

  if (hqCompany && mgmtDept) {
    samples.push({
      name: `${hqCompany.name} 본사 공통 (팀장→${mgmtDept.name}장)`,
      scopeType: "COMPANY",
      companyId: Number(hqCompany.id),
      departmentId: null,
      submitterType: "MEMBER",
      steps: [
        { stepOrder: 1, approverType: "DEPT_LEADER" },
        {
          stepOrder: 2,
          approverType: "OTHER_DEPT_LEADER",
          targetDepartmentId: Number(mgmtDept.id),
        },
      ],
      sortOrder: 70,
    });
  }

  if (subCompany && subOpsDept) {
    samples.push({
      name: `${subCompany.name} 현장 (팀장→${subOpsDept.name}장→인사)`,
      scopeType: "COMPANY",
      companyId: Number(subCompany.id),
      departmentId: null,
      submitterType: "MEMBER",
      steps: [
        { stepOrder: 1, approverType: "DEPT_LEADER" },
        {
          stepOrder: 2,
          approverType: "OTHER_DEPT_LEADER",
          targetDepartmentId: Number(subOpsDept.id),
        },
        { stepOrder: 3, approverType: "HR_MANAGER" },
      ],
      sortOrder: 80,
    });
  }

  if (hqCompany && mgmtDept) {
    samples.push({
      name: `${mgmtDept.name} 전용 (팀장→대표이사)`,
      scopeType: "DEPARTMENT",
      companyId: Number(hqCompany.id),
      departmentId: Number(mgmtDept.id),
      submitterType: "ANY",
      steps: [
        { stepOrder: 1, approverType: "DEPT_LEADER" },
        { stepOrder: 2, approverType: "CEO" },
      ],
      sortOrder: 90,
    });
  }

  if (execEmployee) {
    samples.push({
      name: `특이유형 (팀장→${execEmployee.name})`,
      scopeType: "ALL",
      companyId: null,
      departmentId: null,
      submitterType: "ANY",
      steps: [
        { stepOrder: 1, approverType: "DEPT_LEADER" },
        {
          stepOrder: 2,
          approverType: "SPECIFIC_USER",
          targetEmployeeId: Number(execEmployee.id),
        },
      ],
      sortOrder: 100,
    });
  }

  let insertedCount = 0;
  let skippedCount = 0;

  for (const d of samples) {
    if (existingNames.has(d.name)) {
      skippedCount += 1;
      continue;
    }
    await pool.query(
      `INSERT INTO hr_sa_approval_line_templates (
         name, scope_type, company_id, department_id, submitter_type, steps_json, is_active, sort_order
       ) VALUES ($1::text, $2::text, $3::int, $4::int, $5::text, $6::text, TRUE, $7::int)`,
      [
        d.name,
        d.scopeType,
        d.companyId,
        d.departmentId,
        d.submitterType,
        JSON.stringify(d.steps),
        d.sortOrder,
      ]
    );
    insertedCount += 1;
    existingNames.add(d.name);
  }

  return {
    insertedCount,
    skippedCount,
    totalCount: existingNames.size,
  };
}

/**
 * 기본 결재선 템플릿 시드 (비어 있는 경우 최초 1회 자동 생성)
 */
export async function ensureDefaultApprovalLineTemplates(pool: Pool): Promise<void> {
  const cntRes = await pool.query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM hr_sa_approval_line_templates`
  );
  if (Number(cntRes.rows[0]?.cnt || 0) > 0) return;

  await seedSampleApprovalLineTemplates(pool);
}

export interface SubmitterContext {
  employeeId: number;
  name: string;
  companyId: number | null;
  departmentId: number | null;
  roleCode: string;
  dutyName: string;
  isDeptLeader: boolean;
}

export async function loadSubmitterContext(
  pool: Pool,
  employeeId: number
): Promise<SubmitterContext | null> {
  const res = await pool.query<{
    id: number;
    name: string;
    company_id: number | null;
    department_id: number | null;
    role_code: string;
    duty_name: string;
    dept_leader_id: number | null;
    leads_any_dept: boolean;
  }>(
    `SELECT e.id,
            e.name,
            e.company_id,
            e.department_id,
            e.role_code,
            COALESCE(e.duty_name, '') AS duty_name,
            d.leader_employee_id AS dept_leader_id,
            EXISTS (
              SELECT 1 FROM hr_sa_departments d2 WHERE d2.leader_employee_id = e.id
            ) AS leads_any_dept
     FROM hr_sa_employees e
     LEFT JOIN hr_sa_departments d ON d.id = e.department_id
     WHERE e.id = $1::int AND e.employment_status <> 'RESIGNED'
     LIMIT 1`,
    [employeeId]
  );
  const r = res.rows[0];
  if (!r) return null;

  const roleCode = String(r.role_code || "EMPLOYEE").toUpperCase();
  const dutyName = String(r.duty_name || "");
  const isDeptLeader =
    Boolean(r.leads_any_dept) ||
    (r.dept_leader_id !== null && Number(r.dept_leader_id) === Number(r.id)) ||
    roleCode === "ADMIN" ||
    roleCode === "MANAGER" ||
    dutyName.includes("팀장") ||
    dutyName.includes("본부장");

  return {
    employeeId: Number(r.id),
    name: String(r.name || ""),
    companyId: r.company_id !== null ? Number(r.company_id) : null,
    departmentId: r.department_id !== null ? Number(r.department_id) : null,
    roleCode,
    dutyName,
    isDeptLeader,
  };
}

export function isTemplateEligibleForSubmitter(
  tpl: HrApprovalLineTemplate,
  ctx: SubmitterContext
): boolean {
  if (!tpl.isActive) return false;
  if (tpl.scopeType === "COMPANY") {
    if (!tpl.companyId || ctx.companyId !== tpl.companyId) return false;
  } else if (tpl.scopeType === "DEPARTMENT") {
    if (!tpl.departmentId || ctx.departmentId !== tpl.departmentId) return false;
  }

  if (tpl.submitterType === "LEADER" && !ctx.isDeptLeader) return false;
  if (tpl.submitterType === "MEMBER" && ctx.isDeptLeader) return false;
  return true;
}

export async function resolveApprovalLineSteps(
  pool: Pool,
  steps: HrApprovalLineStepDef[],
  ctx: SubmitterContext
): Promise<HrRequestApprovalStep[]> {
  const [deptsRes, empsRes] = await Promise.all([
    pool.query<{
      id: number;
      name: string;
      company_id: number | null;
      leader_employee_id: number | null;
    }>(`SELECT id, name, company_id, leader_employee_id FROM hr_sa_departments`),
    pool.query<{
      id: number;
      name: string;
      company_id: number | null;
      department_id: number | null;
      position_name: string;
      duty_name: string;
      role_code: string;
    }>(
      `SELECT id, name, company_id, department_id, position_name, duty_name, role_code
       FROM hr_sa_employees
       WHERE employment_status <> 'RESIGNED'
       ORDER BY id ASC`
    ),
  ]);

  const deptById = new Map(deptsRes.rows.map((d) => [Number(d.id), d]));
  const empById = new Map(empsRes.rows.map((e) => [Number(e.id), e]));

  const findHrManager = () => {
    const candidates = empsRes.rows.filter((e) => {
      const duty = String(e.duty_name || "");
      const role = String(e.role_code || "").toUpperCase();
      const dept = e.department_id ? deptById.get(Number(e.department_id)) : null;
      const deptName = String(dept?.name || "");
      return (
        duty.includes("인사") ||
        (deptName.includes("경영지원") && (role === "MANAGER" || role === "ADMIN"))
      );
    });
    const nonSelf = candidates.find((c) => Number(c.id) !== ctx.employeeId);
    return nonSelf || candidates[0] || null;
  };

  const findCeo = () => {
    const ceos = empsRes.rows.filter(
      (e) =>
        String(e.position_name || "").includes("대표이사") ||
        String(e.duty_name || "").includes("대표")
    );
    const sameComp = ceos.find(
      (c) => ctx.companyId !== null && Number(c.company_id) === ctx.companyId
    );
    return sameComp || ceos[0] || null;
  };

  const resolved: HrRequestApprovalStep[] = [];

  for (const step of steps) {
    let approverId: number | null = null;
    let approverName = "";
    let roleLabel = HR_APPROVAL_STEP_ROLE_LABELS[step.approverType];

    if (step.approverType === "DEPT_LEADER") {
      const myDept = ctx.departmentId ? deptById.get(ctx.departmentId) : null;
      if (myDept?.leader_employee_id) {
        const leader = empById.get(Number(myDept.leader_employee_id));
        if (leader) {
          approverId = Number(leader.id);
          approverName = String(leader.name || "");
        }
      } else if (ctx.isDeptLeader) {
        // 팀장이 팀장 전결선을 선택했는데 부서장 FK가 미지정이면 본인 전결로 해석
        approverId = ctx.employeeId;
        approverName = ctx.name;
      }
    } else if (step.approverType === "HR_MANAGER") {
      const hr = findHrManager();
      if (hr) {
        approverId = Number(hr.id);
        approverName = String(hr.name || "");
      }
    } else if (step.approverType === "CEO") {
      const ceo = findCeo();
      if (ceo) {
        approverId = Number(ceo.id);
        approverName = String(ceo.name || "");
      }
    } else if (step.approverType === "OTHER_DEPT_LEADER") {
      const targetDept = step.targetDepartmentId
        ? deptById.get(step.targetDepartmentId)
        : null;
      if (targetDept) {
        roleLabel = `타부서장(${targetDept.name})`;
        if (targetDept.leader_employee_id) {
          const leader = empById.get(Number(targetDept.leader_employee_id));
          if (leader) {
            approverId = Number(leader.id);
            approverName = String(leader.name || "");
          }
        }
      }
    } else if (step.approverType === "SPECIFIC_USER") {
      const targetEmp = step.targetEmployeeId
        ? empById.get(step.targetEmployeeId)
        : null;
      if (targetEmp) {
        approverId = Number(targetEmp.id);
        approverName = String(targetEmp.name || "");
        roleLabel = `특정인(${targetEmp.name})`;
      }
    }

    resolved.push({
      stepOrder: step.stepOrder,
      approverType: step.approverType,
      roleLabel,
      approverId,
      approverName: approverName || "미지정",
      status: step.stepOrder === 1 ? "PENDING" : "WAITING",
      comment: "",
      decidedAt: null,
    });
  }

  return resolved;
}

"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Database, Edit3, GitBranch, Plus, Save, Trash2 } from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import {
  HR_APPROVAL_SCOPE_LABELS,
  HR_APPROVAL_STEP_ROLE_LABELS,
  HR_APPROVAL_SUBMITTER_LABELS,
  HR_COMPANY_TYPE_LABELS,
  type HrApprovalLineStepDef,
  type HrApprovalLineTemplate,
  type HrApprovalScopeType,
  type HrApprovalStepRole,
  type HrApprovalSubmitterType,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";
import type { HrDesktopViewProps } from "./DesktopAttendanceLedgerView";

const STEP_ROLE_OPTIONS: HrApprovalStepRole[] = [
  "DEPT_LEADER",
  "HR_MANAGER",
  "CEO",
  "OTHER_DEPT_LEADER",
  "SPECIFIC_USER",
];

interface StepDraft {
  enabled: boolean;
  approverType: HrApprovalStepRole;
  targetDepartmentId: number;
  targetEmployeeId: number;
}

function formatStepLabel(step?: HrApprovalLineStepDef): string {
  if (!step) return "-";
  if (step.approverType === "OTHER_DEPT_LEADER") {
    return step.targetDepartmentName
      ? `타부서장 (${step.targetDepartmentName})`
      : "타부서장";
  }
  if (step.approverType === "SPECIFIC_USER") {
    return step.targetEmployeeName
      ? `타부서 특정인 (${step.targetEmployeeName})`
      : "타부서 특정인";
  }
  return HR_APPROVAL_STEP_ROLE_LABELS[step.approverType];
}

export function DesktopApprovalLineDesignPanel({
  data,
  onError,
  onNotify,
}: HrDesktopViewProps) {
  const isManagerOrAdmin =
    data.user.roleCode === "ADMIN" || data.user.roleCode === "MANAGER";

  const [templates, setTemplates] = useState<HrApprovalLineTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const [editId, setEditId] = useState<number>(0);
  const [name, setName] = useState<string>("");
  const [scopeType, setScopeType] = useState<HrApprovalScopeType>("ALL");
  const [companyId, setCompanyId] = useState<number>(0);
  const [departmentId, setDepartmentId] = useState<number>(0);
  const [submitterType, setSubmitterType] = useState<HrApprovalSubmitterType>("MEMBER");
  const [isActive, setIsActive] = useState<boolean>(true);
  const [sortOrder, setSortOrder] = useState<number>(10);

  const [step1, setStep1] = useState<StepDraft>({
    enabled: true,
    approverType: "DEPT_LEADER",
    targetDepartmentId: 0,
    targetEmployeeId: 0,
  });
  const [step2, setStep2] = useState<StepDraft>({
    enabled: false,
    approverType: "OTHER_DEPT_LEADER",
    targetDepartmentId: 0,
    targetEmployeeId: 0,
  });
  const [step3, setStep3] = useState<StepDraft>({
    enabled: false,
    approverType: "CEO",
    targetDepartmentId: 0,
    targetEmployeeId: 0,
  });

  const activeEmployees = useMemo(
    () =>
      data.directory
        .filter((e) => e.employmentStatus !== "RESIGNED")
        .sort((a, b) => a.name.localeCompare(b.name, "ko")),
    [data.directory]
  );

  const scopedDepartments = useMemo(() => {
    if (!companyId) return data.departments;
    return data.departments.filter((d) => d.companyId === companyId);
  }, [data.departments, companyId]);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hrApiFetch<{
        success: true;
        templates: HrApprovalLineTemplate[];
      }>("/api/hr/approval-lines");
      setTemplates(res.templates || []);
    } catch (err) {
      onError(err instanceof Error ? err.message : "결재선 목록 조회에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const resetForm = () => {
    setEditId(0);
    setName("");
    setScopeType("ALL");
    setCompanyId(data.companies[0]?.id ?? 0);
    setDepartmentId(0);
    setSubmitterType("MEMBER");
    setIsActive(true);
    setSortOrder((templates.length + 1) * 10);
    setStep1({
      enabled: true,
      approverType: "DEPT_LEADER",
      targetDepartmentId: 0,
      targetEmployeeId: 0,
    });
    setStep2({
      enabled: false,
      approverType: "OTHER_DEPT_LEADER",
      targetDepartmentId: 0,
      targetEmployeeId: 0,
    });
    setStep3({
      enabled: false,
      approverType: "CEO",
      targetDepartmentId: 0,
      targetEmployeeId: 0,
    });
  };

  const loadToForm = (tpl: HrApprovalLineTemplate) => {
    setEditId(tpl.id);
    setName(tpl.name);
    setScopeType(tpl.scopeType);
    setCompanyId(tpl.companyId ?? data.companies[0]?.id ?? 0);
    setDepartmentId(tpl.departmentId ?? 0);
    setSubmitterType(tpl.submitterType);
    setIsActive(tpl.isActive);
    setSortOrder(tpl.sortOrder);

    const s1 = tpl.steps[0];
    const s2 = tpl.steps[1];
    const s3 = tpl.steps[2];

    setStep1({
      enabled: true,
      approverType: s1?.approverType || "DEPT_LEADER",
      targetDepartmentId: s1?.targetDepartmentId ?? 0,
      targetEmployeeId: s1?.targetEmployeeId ?? 0,
    });
    setStep2({
      enabled: Boolean(s2),
      approverType: s2?.approverType || "OTHER_DEPT_LEADER",
      targetDepartmentId: s2?.targetDepartmentId ?? 0,
      targetEmployeeId: s2?.targetEmployeeId ?? 0,
    });
    setStep3({
      enabled: Boolean(s3),
      approverType: s3?.approverType || "CEO",
      targetDepartmentId: s3?.targetDepartmentId ?? 0,
      targetEmployeeId: s3?.targetEmployeeId ?? 0,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManagerOrAdmin) {
      onError("결재선 설계는 관리자 권한이 필요합니다.");
      return;
    }
    if (!name.trim()) {
      onError("결재선 명칭을 입력하십시오.");
      return;
    }

    const steps: HrApprovalLineStepDef[] = [
      {
        stepOrder: 1,
        approverType: step1.approverType,
        targetDepartmentId:
          step1.approverType === "OTHER_DEPT_LEADER" ? step1.targetDepartmentId : null,
        targetEmployeeId:
          step1.approverType === "SPECIFIC_USER" ? step1.targetEmployeeId : null,
      },
    ];
    if (step2.enabled) {
      steps.push({
        stepOrder: 2,
        approverType: step2.approverType,
        targetDepartmentId:
          step2.approverType === "OTHER_DEPT_LEADER" ? step2.targetDepartmentId : null,
        targetEmployeeId:
          step2.approverType === "SPECIFIC_USER" ? step2.targetEmployeeId : null,
      });
    }
    if (step2.enabled && step3.enabled) {
      steps.push({
        stepOrder: 3,
        approverType: step3.approverType,
        targetDepartmentId:
          step3.approverType === "OTHER_DEPT_LEADER" ? step3.targetDepartmentId : null,
        targetEmployeeId:
          step3.approverType === "SPECIFIC_USER" ? step3.targetEmployeeId : null,
      });
    }

    setBusy(true);
    try {
      await hrApiFetch("/api/hr/approval-lines", {
        method: "POST",
        body: JSON.stringify({
          action: "SAVE_TEMPLATE",
          id: editId,
          name: name.trim(),
          scopeType,
          companyId: scopeType === "ALL" ? null : companyId || null,
          departmentId: scopeType === "DEPARTMENT" ? departmentId || null : null,
          submitterType,
          steps,
          isActive,
          sortOrder,
        }),
      });
      onNotify(editId > 0 ? "결재선이 수정되었습니다." : "신규 결재선이 등록되었습니다.");
      await loadTemplates();
      if (editId === 0) resetForm();
    } catch (err) {
      onError(err instanceof Error ? err.message : "결재선 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (tpl: HrApprovalLineTemplate) => {
    if (!isManagerOrAdmin) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(`결재선 '${tpl.name}'을 삭제하시겠습니까?`)
    ) {
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/approval-lines", {
        method: "POST",
        body: JSON.stringify({ action: "DELETE_TEMPLATE", id: tpl.id }),
      });
      if (editId === tpl.id) resetForm();
      onNotify("결재선이 삭제되었습니다.");
      await loadTemplates();
    } catch (err) {
      onError(err instanceof Error ? err.message : "결재선 삭제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleSeedSamples = async () => {
    if (!isManagerOrAdmin) {
      onError("결재선 설계는 관리자 권한이 필요합니다.");
      return;
    }
    setBusy(true);
    try {
      const res = await hrApiFetch<{
        success: true;
        insertedCount: number;
        skippedCount: number;
        totalCount: number;
      }>("/api/hr/approval-lines", {
        method: "POST",
        body: JSON.stringify({ action: "SEED_SAMPLES" }),
      });
      if (res.insertedCount > 0) {
        onNotify(`샘플 결재선 ${res.insertedCount}건이 생성되었습니다.`);
      } else {
        onNotify("모든 샘플 결재선이 이미 등록되어 있습니다.");
      }
      await loadTemplates();
    } catch (err) {
      onError(err instanceof Error ? err.message : "샘플 결재선 생성에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const renderStepEditor = (
    order: 1 | 2 | 3,
    draft: StepDraft,
    setDraft: React.Dispatch<React.SetStateAction<StepDraft>>,
    optional: boolean
  ) => (
    <div className="p-2.5 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-subtle)] flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[var(--hr-ink)]">
          {order}차 결재자 {optional ? "(선택)" : "(필수)"}
        </span>
        {optional ? (
          <label className="flex items-center gap-1.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={draft.enabled}
              disabled={order === 3 && !step2.enabled}
              onChange={(e) => {
                const next = e.target.checked;
                setDraft((prev) => ({ ...prev, enabled: next }));
                if (order === 2 && !next) {
                  setStep3((prev) => ({ ...prev, enabled: false }));
                }
              }}
            />
            <span>사용</span>
          </label>
        ) : null}
      </div>

      {!optional || draft.enabled ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <HrField label="결재자 유형">
            <select
              value={draft.approverType}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  approverType: e.target.value as HrApprovalStepRole,
                }))
              }
              className="hr-select w-full text-xs"
            >
              {STEP_ROLE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {HR_APPROVAL_STEP_ROLE_LABELS[opt]}
                </option>
              ))}
            </select>
          </HrField>

          {draft.approverType === "OTHER_DEPT_LEADER" ? (
            <HrField label="대상 타부서">
              <select
                value={draft.targetDepartmentId}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    targetDepartmentId: Number(e.target.value),
                  }))
                }
                className="hr-select w-full text-xs"
              >
                <option value={0}>부서 선택</option>
                {data.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.companyName ? `[${d.companyName}] ` : ""}
                    {d.name} {d.leaderName ? `(${d.leaderName})` : "(결재자 미지정)"}
                  </option>
                ))}
              </select>
            </HrField>
          ) : draft.approverType === "SPECIFIC_USER" ? (
            <HrField label="대상 특정인">
              <select
                value={draft.targetEmployeeId}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    targetEmployeeId: Number(e.target.value),
                  }))
                }
                className="hr-select w-full text-xs"
              >
                <option value={0}>임직원 선택</option>
                {activeEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    [{emp.employeeNo}] {emp.name} ({emp.companyName} · {emp.departmentName}{" "}
                    {emp.positionName})
                  </option>
                ))}
              </select>
            </HrField>
          ) : (
            <div className="flex items-end pb-1.5 text-[11px] text-[var(--hr-ink-muted)]">
              {draft.approverType === "DEPT_LEADER"
                ? "소속 조직 결재자 자동 지정 (팀장 본인이면 전결)"
                : draft.approverType === "HR_MANAGER"
                ? "인사담당자 자동 지정"
                : "대표이사 자동 지정"}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 flex-1 min-h-[460px]">
      {/* 좌측: 사전 디자인 결재선 목록 */}
      <div className="xl:col-span-7 flex flex-col gap-2 min-h-[420px]">
        <div className="hr-panel p-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[var(--hr-accent)]" />
            <span className="text-sm font-bold whitespace-nowrap">
              결재선 템플릿 ({templates.length}건)
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={busy || !isManagerOrAdmin}
              onClick={() => void handleSeedSamples()}
              className="hr-btn hr-btn-sm whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              <span>샘플 생성</span>
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="hr-btn hr-btn-primary hr-btn-sm whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>신규 결재선</span>
            </button>
          </div>
        </div>

        <div className="hr-grid-wrap flex-1">
          <table className="hr-grid">
            <thead>
              <tr>
                <th>조치</th>
                <th>결재선 명</th>
                <th>제한조건</th>
                <th>상신자</th>
                <th>1차결재자</th>
                <th>2차결재자</th>
                <th>3차결재자</th>
                <th>상태</th>
              </tr>
            </thead>
            <tbody>
              {loading && templates.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center text-[var(--hr-ink-muted)]">
                    불러오는 중
                  </td>
                </tr>
              ) : templates.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center text-[var(--hr-ink-muted)]">
                    등록된 결재선 없음
                  </td>
                </tr>
              ) : (
                templates.map((tpl) => {
                  const scopeLabel =
                    tpl.scopeType === "ALL"
                      ? "전사 공통"
                      : tpl.scopeType === "COMPANY"
                      ? `회사: ${tpl.companyName || "-"}`
                      : `부서: ${tpl.companyName ? `${tpl.companyName} ` : ""}${tpl.departmentName || "-"}`;
                  return (
                    <tr
                      key={tpl.id}
                      className={editId === tpl.id ? "bg-[var(--hr-accent-soft)]" : ""}
                    >
                      <td>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => loadToForm(tpl)}
                            className={`hr-btn hr-btn-sm ${
                              editId === tpl.id ? "hr-btn-primary" : ""
                            }`}
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>편집</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy || !isManagerOrAdmin}
                            onClick={() => void handleDelete(tpl)}
                            className="hr-btn hr-btn-sm whitespace-nowrap"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>삭제</span>
                          </button>
                        </div>
                      </td>
                      <td className="font-bold">{tpl.name}</td>
                      <td>{scopeLabel}</td>
                      <td>
                        <HrBadge
                          label={HR_APPROVAL_SUBMITTER_LABELS[tpl.submitterType]}
                          tone={tpl.submitterType === "LEADER" ? "accent" : "neutral"}
                        />
                      </td>
                      <td>{formatStepLabel(tpl.steps[0])}</td>
                      <td>{formatStepLabel(tpl.steps[1])}</td>
                      <td>{formatStepLabel(tpl.steps[2])}</td>
                      <td>
                        <HrBadge
                          label={tpl.isActive ? "사용" : "중지"}
                          tone={tpl.isActive ? "accent" : "neutral"}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 우측: 결재선 상세 설계 편집 폼 */}
      <form
        onSubmit={handleSave}
        className="xl:col-span-5 hr-panel p-3.5 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between pb-2 border-b border-[var(--hr-border)]">
          <span className="text-sm font-bold">
            {editId > 0 ? `결재선 수정 · #${editId}` : "신규 결재선 등록"}
          </span>
          <HrBadge
            label={isActive ? "사용중" : "미사용"}
            tone={isActive ? "accent" : "neutral"}
          />
        </div>

        <HrField label="결재선 명" required>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="예: 팀원의 연차, 특이유형 1"
            className="hr-input w-full"
          />
        </HrField>

        <div className="grid grid-cols-2 gap-2">
          <HrField label="제한조건 구분" required>
            <select
              value={scopeType}
              onChange={(e) => {
                const next = e.target.value as HrApprovalScopeType;
                setScopeType(next);
                if (next === "ALL") {
                  setCompanyId(0);
                  setDepartmentId(0);
                } else if (!companyId && data.companies[0]) {
                  setCompanyId(data.companies[0].id);
                }
              }}
              className="hr-select w-full"
            >
              <option value="ALL">{HR_APPROVAL_SCOPE_LABELS.ALL}</option>
              <option value="COMPANY">{HR_APPROVAL_SCOPE_LABELS.COMPANY}</option>
              <option value="DEPARTMENT">{HR_APPROVAL_SCOPE_LABELS.DEPARTMENT}</option>
            </select>
          </HrField>

          <HrField label="상신자 조건" required>
            <select
              value={submitterType}
              onChange={(e) =>
                setSubmitterType(e.target.value as HrApprovalSubmitterType)
              }
              className="hr-select w-full"
            >
              <option value="ANY">{HR_APPROVAL_SUBMITTER_LABELS.ANY}</option>
              <option value="MEMBER">{HR_APPROVAL_SUBMITTER_LABELS.MEMBER}</option>
              <option value="LEADER">{HR_APPROVAL_SUBMITTER_LABELS.LEADER}</option>
            </select>
          </HrField>
        </div>

        {scopeType === "COMPANY" || scopeType === "DEPARTMENT" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <HrField label="제한 회사" required>
              <select
                value={companyId}
                onChange={(e) => {
                  setCompanyId(Number(e.target.value));
                  setDepartmentId(0);
                }}
                className="hr-select w-full"
              >
                <option value={0}>회사 선택</option>
                {data.companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    [{HR_COMPANY_TYPE_LABELS[c.companyType]}] {c.name}
                  </option>
                ))}
              </select>
            </HrField>

            {scopeType === "DEPARTMENT" ? (
              <HrField label="제한 부서" required>
                <select
                  value={departmentId}
                  onChange={(e) => setDepartmentId(Number(e.target.value))}
                  className="hr-select w-full"
                >
                  <option value={0}>부서 선택</option>
                  {scopedDepartments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </HrField>
            ) : null}
          </div>
        ) : null}

        {renderStepEditor(1, step1, setStep1, false)}
        {renderStepEditor(2, step2, setStep2, true)}
        {renderStepEditor(3, step3, setStep3, true)}

        <div className="grid grid-cols-2 gap-2">
          <HrField label="사용여부">
            <select
              value={isActive ? "Y" : "N"}
              onChange={(e) => setIsActive(e.target.value === "Y")}
              className="hr-select w-full"
            >
              <option value="Y">사용</option>
              <option value="N">중지</option>
            </select>
          </HrField>

          <HrField label="정렬순서">
            <input
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value || 10))}
              className="hr-input w-full"
            />
          </HrField>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--hr-border)] mt-auto">
          <div>
            {editId > 0 && isManagerOrAdmin ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const target = templates.find((t) => t.id === editId);
                  if (target) void handleDelete(target);
                }}
                className="hr-btn whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>삭제</span>
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={resetForm} className="hr-btn whitespace-nowrap">
              초기화
            </button>
            <button
              type="submit"
              disabled={busy || !isManagerOrAdmin}
              className="hr-btn hr-btn-primary whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{editId > 0 ? "결재선 수정 저장" : "결재선 등록"}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

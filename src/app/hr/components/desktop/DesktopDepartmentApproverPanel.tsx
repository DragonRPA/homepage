"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, Save, UserCheck } from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import { HR_COMPANY_TYPE_LABELS } from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";
import type { HrDesktopViewProps } from "./DesktopAttendanceLedgerView";

export function DesktopDepartmentApproverPanel({
  data,
  onRefresh,
  onError,
  onNotify,
}: HrDesktopViewProps) {
  const isManagerOrAdmin =
    data.user.roleCode === "ADMIN" || data.user.roleCode === "MANAGER";

  const [companyFilter, setCompanyFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ASSIGNED" | "UNASSIGNED">(
    "ALL"
  );
  const [keyword, setKeyword] = useState<string>("");
  const [draftApproverByDept, setDraftApproverByDept] = useState<
    Record<number, number | null>
  >({});
  const [busy, setBusy] = useState(false);

  const activeEmployees = useMemo(
    () =>
      data.directory
        .filter((e) => e.employmentStatus !== "RESIGNED")
        .sort((a, b) => a.name.localeCompare(b.name, "ko")),
    [data.directory]
  );

  const empById = useMemo(
    () => new Map(activeEmployees.map((e) => [e.id, e])),
    [activeEmployees]
  );

  const filteredDepartments = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return data.departments.filter((dept) => {
      if (companyFilter !== "ALL" && String(dept.companyId || "") !== companyFilter) {
        return false;
      }
      const hasApprover = dept.leaderEmployeeId !== null;
      if (statusFilter === "ASSIGNED" && !hasApprover) return false;
      if (statusFilter === "UNASSIGNED" && hasApprover) return false;
      if (q) {
        const hay = `${dept.companyName} ${dept.name} ${dept.code} ${dept.leaderName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.departments, companyFilter, statusFilter, keyword]);

  const audit = useMemo(() => {
    const total = data.departments.length;
    const assigned = data.departments.filter((d) => d.leaderEmployeeId !== null).length;
    return { total, assigned, unassigned: total - assigned };
  }, [data.departments]);

  const dirtyItems = useMemo(() => {
    const out: Array<{ departmentId: number; approverEmployeeId: number | null }> = [];
    for (const dept of data.departments) {
      if (draftApproverByDept[dept.id] === undefined) continue;
      const nextVal = draftApproverByDept[dept.id];
      const curVal = dept.leaderEmployeeId ?? null;
      if (nextVal !== curVal) {
        out.push({ departmentId: dept.id, approverEmployeeId: nextVal });
      }
    }
    return out;
  }, [data.departments, draftApproverByDept]);

  const getSortedCandidates = (deptId: number, companyId: number | null) => {
    return [...activeEmployees].sort((a, b) => {
      const aSameDept = a.departmentId === deptId ? 0 : 1;
      const bSameDept = b.departmentId === deptId ? 0 : 1;
      if (aSameDept !== bSameDept) return aSameDept - bSameDept;
      const aSameComp = a.companyId === companyId ? 0 : 1;
      const bSameComp = b.companyId === companyId ? 0 : 1;
      if (aSameComp !== bSameComp) return aSameComp - bSameComp;
      const aRank = a.roleCode === "ADMIN" ? 0 : a.roleCode === "MANAGER" ? 1 : 2;
      const bRank = b.roleCode === "ADMIN" ? 0 : b.roleCode === "MANAGER" ? 1 : 2;
      if (aRank !== bRank) return aRank - bRank;
      return a.name.localeCompare(b.name, "ko");
    });
  };

  const handleSaveSingle = async (
    departmentId: number,
    approverEmployeeId: number | null
  ) => {
    if (!isManagerOrAdmin) {
      onError("조직별 결재자 지정은 관리자 권한이 필요합니다.");
      return;
    }
    setBusy(true);
    try {
      const res = await hrApiFetch<{
        success: true;
        promotedRoleCount?: number;
      }>("/api/hr/organization", {
        method: "POST",
        body: JSON.stringify({
          action: "SET_DEPARTMENT_APPROVER",
          departmentId,
          approverEmployeeId,
        }),
      });
      setDraftApproverByDept((prev) => {
        const next = { ...prev };
        delete next[departmentId];
        return next;
      });
      onNotify(
        res.promotedRoleCount
          ? "조직 결재자가 지정되었습니다. (결재승인자 권한 자동 부여)"
          : approverEmployeeId
          ? "조직 결재자가 지정되었습니다."
          : "조직 결재자 지정이 해제되었습니다."
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "조직 결재자 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBatch = async () => {
    if (!isManagerOrAdmin) {
      onError("조직별 결재자 지정은 관리자 권한이 필요합니다.");
      return;
    }
    if (dirtyItems.length === 0) {
      onError("변경된 조직 결재자 항목이 없습니다.");
      return;
    }
    setBusy(true);
    try {
      const res = await hrApiFetch<{
        success: true;
        updatedCount: number;
        promotedRoleCount?: number;
      }>("/api/hr/organization", {
        method: "POST",
        body: JSON.stringify({
          action: "SET_DEPARTMENT_APPROVERS_BATCH",
          items: dirtyItems,
        }),
      });
      setDraftApproverByDept({});
      onNotify(
        `${res.updatedCount}개 조직의 결재자가 저장되었습니다.${
          res.promotedRoleCount
            ? ` (결재승인자 권한 자동 부여 ${res.promotedRoleCount}명)`
            : ""
        }`
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "일괄 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 flex-1 min-h-0">
      {/* 1. 좌상단 Scope 필터 + 2. 우상단 일괄 저장 */}
      <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <HrField label="회사">
            <select
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              className="hr-select w-44"
            >
              <option value="ALL">전체 ({data.companies.length}개사)</option>
              {data.companies.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  [{HR_COMPANY_TYPE_LABELS[c.companyType]}] {c.name}
                </option>
              ))}
            </select>
          </HrField>

          <HrField label="지정상태">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | "ASSIGNED" | "UNASSIGNED")
              }
              className="hr-select w-32"
            >
              <option value="ALL">전체</option>
              <option value="ASSIGNED">지정 완료</option>
              <option value="UNASSIGNED">미지정</option>
            </select>
          </HrField>

          <HrField label="조직·결재자 검색">
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="부서명·결재자명"
              className="hr-input w-44"
            />
          </HrField>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-[var(--hr-ink-muted)] whitespace-nowrap">
            조직당 결재권자 1명 지정 (일반 구성원 지정 시 결재승인자 권한 자동 부여)
          </span>
          <button
            type="button"
            disabled={busy || !isManagerOrAdmin || dirtyItems.length === 0}
            onClick={() => void handleSaveBatch()}
            className="hr-btn hr-btn-success whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>변경 일괄 저장 ({dirtyItems.length}건)</span>
          </button>
        </div>
      </div>

      {/* 3. 중앙 고밀도 조직별 결재자 지정 그리드 */}
      <div className="hr-grid-wrap flex-1 min-h-[380px]">
        <table className="hr-grid">
          <thead>
            <tr>
              <th>조치</th>
              <th>회사</th>
              <th>조직(부서)명</th>
              <th className="text-right">소속인원</th>
              <th>현재 결재권자 (1명)</th>
              <th>결재권자 지정</th>
            </tr>
          </thead>
          <tbody>
            {filteredDepartments.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center text-[var(--hr-ink-muted)]">
                  내용 없음
                </td>
              </tr>
            ) : (
              filteredDepartments.map((dept) => {
                const currentApproverId = dept.leaderEmployeeId ?? null;
                const targetApproverId =
                  draftApproverByDept[dept.id] !== undefined
                    ? draftApproverByDept[dept.id]
                    : currentApproverId;
                const isDirty = targetApproverId !== currentApproverId;
                const currentEmp = currentApproverId
                  ? empById.get(currentApproverId)
                  : null;
                const candidates = getSortedCandidates(dept.id, dept.companyId);

                return (
                  <tr
                    key={dept.id}
                    className={isDirty ? "bg-[var(--hr-accent-soft)]" : ""}
                  >
                    <td>
                      <button
                        type="button"
                        disabled={busy || !isManagerOrAdmin || !isDirty}
                        onClick={() =>
                          void handleSaveSingle(dept.id, targetApproverId)
                        }
                        className={`hr-btn hr-btn-sm whitespace-nowrap ${
                          isDirty ? "hr-btn-primary" : ""
                        }`}
                      >
                        <UserCheck className="w-3 h-3" />
                        <span>적용</span>
                      </button>
                    </td>
                    <td>{dept.companyName || "-"}</td>
                    <td className="font-bold">{dept.name}</td>
                    <td className="text-right font-mono">{dept.memberCount}명</td>
                    <td>
                      {currentApproverId ? (
                        <div className="flex items-center gap-1.5">
                          <HrBadge label="지정" tone="accent" />
                          <span className="font-bold">
                            {currentEmp?.name || dept.leaderName}
                          </span>
                          {currentEmp ? (
                            <span className="text-xs text-[var(--hr-ink-muted)]">
                              ({currentEmp.positionName || "-"} · {currentEmp.departmentName})
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <HrBadge label="미지정" tone="neutral" />
                      )}
                    </td>
                    <td>
                      <select
                        value={targetApproverId ?? 0}
                        disabled={!isManagerOrAdmin}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setDraftApproverByDept((prev) => ({
                            ...prev,
                            [dept.id]: v > 0 ? v : null,
                          }));
                        }}
                        className="hr-select !h-7 text-xs w-72"
                      >
                        <option value={0}>미지정 (결재자 해제)</option>
                        {candidates.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.departmentId === dept.id ? "[소속] " : ""}
                            {emp.name} ({emp.positionName || "-"} ·{" "}
                            {emp.companyName ? `${emp.companyName} ` : ""}
                            {emp.departmentName})
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 4. 우하단 대차대조 감사 바 */}
      <div className="hr-audit-bar">
        <div className="flex items-center gap-2 whitespace-nowrap">
          <span>
            전체 조직 {audit.total}개 = 결재자 지정 {audit.assigned}개 + 미지정{" "}
            {audit.unassigned}개
          </span>
          {dirtyItems.length > 0 ? (
            <HrBadge label={`미저장 변경 ${dirtyItems.length}건`} tone="alert" />
          ) : null}
        </div>

        <button
          type="button"
          disabled={busy || !isManagerOrAdmin || dirtyItems.length === 0}
          onClick={() => void handleSaveBatch()}
          className="hr-btn hr-btn-success whitespace-nowrap"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>변경사항 일괄 저장</span>
        </button>
      </div>
    </div>
  );
}

"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, Save, UserCheck } from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import {
  HR_COMPANY_TYPE_LABELS,
  HR_DEPT_ATTENDANCE_MODE_LABELS,
  type HrDeptAttendanceMode,
} from "@/lib/hrStandaloneTypes";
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
  const [draftModeByDept, setDraftModeByDept] = useState<
    Record<number, HrDeptAttendanceMode>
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

  const sortedCompanies = useMemo(
    () =>
      [...data.companies].sort((a, b) => a.name.localeCompare(b.name, "ko")),
    [data.companies]
  );

  const filteredDepartments = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return data.departments
      .filter((dept) => {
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
      })
      .sort((a, b) => {
        const compCmp = (a.companyName || "").localeCompare(
          b.companyName || "",
          "ko"
        );
        if (compCmp !== 0) return compCmp;
        return (a.name || "").localeCompare(b.name || "", "ko");
      });
  }, [data.departments, companyFilter, statusFilter, keyword]);

  const audit = useMemo(() => {
    const total = data.departments.length;
    const assigned = data.departments.filter((d) => d.leaderEmployeeId !== null).length;
    const weeklyApproval = data.departments.filter(
      (d) => d.attendanceMode === "WEEKLY_APPROVAL"
    ).length;
    return {
      total,
      assigned,
      unassigned: total - assigned,
      weeklyApproval,
      standard: total - weeklyApproval,
    };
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

  const dirtyModeItems = useMemo(() => {
    const out: Array<{ departmentId: number; attendanceMode: HrDeptAttendanceMode }> = [];
    for (const dept of data.departments) {
      if (draftModeByDept[dept.id] === undefined) continue;
      const nextVal = draftModeByDept[dept.id];
      const curVal = dept.attendanceMode || "STANDARD";
      if (nextVal !== curVal) {
        out.push({ departmentId: dept.id, attendanceMode: nextVal });
      }
    }
    return out;
  }, [data.departments, draftModeByDept]);

  const totalDirtyCount = dirtyItems.length + dirtyModeItems.length;

  const getDepartmentMembers = (deptId: number, companyId: number | null) => {
    return activeEmployees
      .filter(
        (e) =>
          e.departmentId === deptId &&
          (companyId === null || e.companyId === companyId)
      )
      .sort((a, b) => {
        const aRank = a.roleCode === "ADMIN" ? 0 : a.roleCode === "MANAGER" ? 1 : 2;
        const bRank = b.roleCode === "ADMIN" ? 0 : b.roleCode === "MANAGER" ? 1 : 2;
        if (aRank !== bRank) return aRank - bRank;
        return a.name.localeCompare(b.name, "ko");
      });
  };

  const handleSaveSingle = async (
    departmentId: number,
    approverEmployeeId: number | null,
    attendanceMode?: HrDeptAttendanceMode,
    modeDirty?: boolean,
    approverDirty?: boolean
  ) => {
    if (!isManagerOrAdmin) {
      onError("조직 설정 변경은 관리자 권한이 필요합니다.");
      return;
    }
    setBusy(true);
    try {
      let promotedRoleCount = 0;
      if (approverDirty) {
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
        promotedRoleCount = res.promotedRoleCount || 0;
        setDraftApproverByDept((prev) => {
          const next = { ...prev };
          delete next[departmentId];
          return next;
        });
      }
      if (modeDirty && attendanceMode) {
        await hrApiFetch("/api/hr/organization", {
          method: "POST",
          body: JSON.stringify({
            action: "SET_DEPARTMENT_ATTENDANCE_MODE",
            departmentId,
            attendanceMode,
          }),
        });
        setDraftModeByDept((prev) => {
          const next = { ...prev };
          delete next[departmentId];
          return next;
        });
      }
      onNotify(
        promotedRoleCount
          ? "조직 설정이 저장되었습니다. (결재승인자 권한 자동 부여)"
          : "조직 설정이 저장되었습니다."
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "조직 설정 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBatch = async () => {
    if (!isManagerOrAdmin) {
      onError("조직 설정 변경은 관리자 권한이 필요합니다.");
      return;
    }
    if (totalDirtyCount === 0) {
      onError("변경된 조직 설정 항목이 없습니다.");
      return;
    }
    setBusy(true);
    try {
      let promotedRoleCount = 0;
      if (dirtyItems.length > 0) {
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
        promotedRoleCount = res.promotedRoleCount || 0;
        setDraftApproverByDept({});
      }
      if (dirtyModeItems.length > 0) {
        await hrApiFetch("/api/hr/organization", {
          method: "POST",
          body: JSON.stringify({
            action: "SET_DEPARTMENT_ATTENDANCE_MODES_BATCH",
            items: dirtyModeItems,
          }),
        });
        setDraftModeByDept({});
      }
      onNotify(
        `조직 설정 ${totalDirtyCount}건이 저장되었습니다.${
          promotedRoleCount
            ? ` (결재승인자 권한 자동 부여 ${promotedRoleCount}명)`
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
              <option value="ALL">전체 ({sortedCompanies.length}개사)</option>
              {sortedCompanies.map((c) => (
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
            disabled={busy || !isManagerOrAdmin || totalDirtyCount === 0}
            onClick={() => void handleSaveBatch()}
            className="hr-btn hr-btn-success whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>변경 일괄 저장 ({totalDirtyCount}건)</span>
          </button>
        </div>
      </div>

      {/* 3. 중앙 고밀도 조직별 결재자·근태방식 지정 그리드 */}
      <div className="hr-grid-wrap flex-1 min-h-[380px]">
        <table className="hr-grid">
          <thead>
            <tr>
              <th>조치</th>
              <th>회사</th>
              <th>조직(부서)명</th>
              <th className="text-right">소속인원</th>
              <th>근태 확정 방식</th>
              <th>현재 결재권자 (1명)</th>
              <th>결재권자 지정</th>
            </tr>
          </thead>
          <tbody>
            {filteredDepartments.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center text-[var(--hr-ink-muted)]">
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
                const currentMode: HrDeptAttendanceMode =
                  dept.attendanceMode || "STANDARD";
                const targetMode: HrDeptAttendanceMode =
                  draftModeByDept[dept.id] !== undefined
                    ? draftModeByDept[dept.id]
                    : currentMode;
                const approverDirty = targetApproverId !== currentApproverId;
                const modeDirty = targetMode !== currentMode;
                const isDirty = approverDirty || modeDirty;
                const currentEmp = currentApproverId
                  ? empById.get(currentApproverId)
                  : null;
                const candidates = getDepartmentMembers(dept.id, dept.companyId);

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
                          void handleSaveSingle(
                            dept.id,
                            targetApproverId,
                            targetMode,
                            modeDirty,
                            approverDirty
                          )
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
                      <select
                        value={targetMode}
                        disabled={!isManagerOrAdmin}
                        onChange={(e) => {
                          const nextMode = e.target.value as HrDeptAttendanceMode;
                          setDraftModeByDept((prev) => ({
                            ...prev,
                            [dept.id]: nextMode,
                          }));
                        }}
                        className="hr-select !h-8 text-xs w-40"
                      >
                        <option value="STANDARD">
                          {HR_DEPT_ATTENDANCE_MODE_LABELS.STANDARD}
                        </option>
                        <option value="WEEKLY_APPROVAL">
                          {HR_DEPT_ATTENDANCE_MODE_LABELS.WEEKLY_APPROVAL}
                        </option>
                      </select>
                    </td>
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
                        className="hr-select !h-8 text-xs w-64"
                      >
                        <option value={0}>
                          {candidates.length === 0
                            ? "소속 직원 없음"
                            : "미지정 (결재자 해제)"}
                        </option>
                        {candidates.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name} ({emp.positionName || "-"} · {emp.employeeNo})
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
        <div className="flex flex-wrap items-center gap-2 whitespace-nowrap">
          <span>
            전체 조직 {audit.total}개 = 결재자 지정 {audit.assigned}개 + 미지정{" "}
            {audit.unassigned}개 | 주간 팀장 승인 {audit.weeklyApproval}개 · 통상 확정{" "}
            {audit.standard}개
          </span>
          {totalDirtyCount > 0 ? (
            <HrBadge label={`미저장 변경 ${totalDirtyCount}건`} tone="alert" />
          ) : null}
        </div>

        <button
          type="button"
          disabled={busy || !isManagerOrAdmin || totalDirtyCount === 0}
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

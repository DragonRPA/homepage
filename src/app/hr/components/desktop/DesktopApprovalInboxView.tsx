"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Download, FilePlus2, FileText, GitBranch, Trash2, UserCheck, X, XCircle } from "lucide-react";
import { exportHrRowsToXlsx, hrApiFetch } from "@/lib/hrClientApi";
import {
  calculateLeaveDeductDays,
  getKstTodayYmd,
} from "@/lib/hrStandaloneDomain";
import {
  HR_APPROVAL_STATUS_LABELS,
  HR_COMPANY_TYPE_LABELS,
  HR_REQUEST_TYPE_LABELS,
  type HrApprovalLineTemplate,
  type HrApprovalRequest,
  type HrApprovalStatus,
  type HrRequestApprovalStep,
  type HrRequestCategory,
  type HrRequestType,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";
import type { HrDesktopViewProps } from "./DesktopAttendanceLedgerView";
import { DesktopApprovalLineDesignPanel } from "./DesktopApprovalLineDesignPanel";
import { DesktopDepartmentApproverPanel } from "./DesktopDepartmentApproverPanel";

interface AvailableApprovalLine extends HrApprovalLineTemplate {
  resolvedSteps: HrRequestApprovalStep[];
}

export function DesktopApprovalInboxView({
  data,
  onRefresh,
  onError,
  onNotify,
}: HrDesktopViewProps) {
  const isApprover =
    data.user.roleCode === "ADMIN" || data.user.roleCode === "MANAGER";
  const isAllCompanyReader =
    data.user.roleCode === "ADMIN" ||
    String(data.myCard.permissionGroupName || "").includes("인사") ||
    String(data.myCard.permissionGroupName || "").includes("총괄") ||
    String(data.myCard.dutyName || "").includes("인사");

  const [inboxSubTab, setInboxSubTab] = useState<
    "APPROVAL" | "LINES" | "APPROVERS"
  >("APPROVAL");
  const [availableLines, setAvailableLines] = useState<AvailableApprovalLine[]>([]);
  const [selectedLineId, setSelectedLineId] = useState<number>(0);

  const loadAvailableLines = useCallback(async () => {
    try {
      const res = await hrApiFetch<{
        success: true;
        availableTemplates: AvailableApprovalLine[];
      }>("/api/hr/approval-lines");
      const list = res.availableTemplates || [];
      setAvailableLines(list);
      setSelectedLineId((prev) => {
        if (prev > 0 && list.some((l) => l.id === prev)) return prev;
        return list[0]?.id ?? 0;
      });
    } catch {
      // fallback to manual approver selector
    }
  }, []);

  useEffect(() => {
    void loadAvailableLines();
  }, [loadAvailableLines]);

  const selectedAvailableLine = useMemo(
    () => availableLines.find((l) => l.id === selectedLineId) || null,
    [availableLines, selectedLineId]
  );

  const [companyFilter, setCompanyFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | HrRequestCategory>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | HrApprovalStatus>("PENDING");
  const [includeApproved, setIncludeApproved] = useState<boolean>(false);
  const [dateFromFilter, setDateFromFilter] = useState<string>("");
  const [dateToFilter, setDateToFilter] = useState<string>("");
  const [keyword, setKeyword] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(
    data.requests[0]?.id ?? null
  );
  const [approverComment, setApproverComment] = useState("");
  const [busy, setBusy] = useState(false);

  // 신청서 작성 모달 상태
  const [createOpen, setCreateOpen] = useState(false);
  const [newCategory, setNewCategory] = useState<HrRequestCategory>("ATTENDANCE");
  const [newType, setNewType] = useState<HrRequestType>("ANNUAL");
  const [newTitle, setNewTitle] = useState("");
  const [newStartDate, setNewStartDate] = useState(() => getKstTodayYmd());
  const [newEndDate, setNewEndDate] = useState(() => getKstTodayYmd());
  const [newStartTime, setNewStartTime] = useState("09:00");
  const [newEndTime, setNewEndTime] = useState("18:00");
  const [newHours, setNewHours] = useState<number>(8);
  const [newReason, setNewReason] = useState("");
  const [newAttachment, setNewAttachment] = useState("");
  const [newApprovalMode, setNewApprovalMode] = useState<"UPPER_APPROVER" | "SELF">(
    "UPPER_APPROVER"
  );
  const [newApproverId, setNewApproverId] = useState<number>(0);

  const defaultDeptApproverId = useMemo(() => {
    const myDept = data.departments.find((d) => d.id === data.myCard.departmentId);
    if (myDept?.leaderEmployeeId && myDept.leaderEmployeeId !== data.user.id) {
      return myDept.leaderEmployeeId;
    }
    if (myDept?.parentId) {
      const parentDept = data.departments.find((d) => d.id === myDept.parentId);
      if (parentDept?.leaderEmployeeId && parentDept.leaderEmployeeId !== data.user.id) {
        return parentDept.leaderEmployeeId;
      }
    }
    return 0;
  }, [data.departments, data.myCard.departmentId, data.user.id]);

  const upperApprovers = useMemo(() => {
    const myCompId = data.myCard.companyId ?? null;
    return data.directory
      .filter(
        (e) =>
          e.employmentStatus !== "RESIGNED" &&
          (e.roleCode === "ADMIN" || e.roleCode === "MANAGER") &&
          e.id !== data.user.id
      )
      .sort((a, b) => {
        const aDeptApr = a.id === defaultDeptApproverId ? 0 : 1;
        const bDeptApr = b.id === defaultDeptApproverId ? 0 : 1;
        if (aDeptApr !== bDeptApr) return aDeptApr - bDeptApr;
        const aSameComp = a.companyId === myCompId ? 0 : 1;
        const bSameComp = b.companyId === myCompId ? 0 : 1;
        if (aSameComp !== bSameComp) return aSameComp - bSameComp;
        const aRank = a.roleCode === "ADMIN" ? 0 : 1;
        const bRank = b.roleCode === "ADMIN" ? 0 : 1;
        if (aRank !== bRank) return aRank - bRank;
        return a.name.localeCompare(b.name, "ko");
      });
  }, [data.directory, data.myCard.companyId, data.user.id, defaultDeptApproverId]);

  const filteredRequests = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return data.requests.filter((r) => {
      if (
        isAllCompanyReader &&
        companyFilter !== "ALL" &&
        String(r.companyId || "") !== companyFilter
      ) {
        return false;
      }
      if (categoryFilter !== "ALL" && r.category !== categoryFilter) {
        return false;
      }
      if (statusFilter === "PENDING") {
        if (includeApproved) {
          if (r.status !== "PENDING" && r.status !== "APPROVED") return false;
        } else {
          if (r.status !== "PENDING") return false;
        }
      } else if (statusFilter !== "ALL" && r.status !== statusFilter) {
        return false;
      }
      if (dateFromFilter && r.endDate < dateFromFilter) {
        return false;
      }
      if (dateToFilter && r.startDate > dateToFilter) {
        return false;
      }
      if (kw) {
        const hay = `${r.title} ${r.employeeName} ${r.companyName || ""} ${r.departmentName} ${r.reason}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [
    data.requests,
    isAllCompanyReader,
    companyFilter,
    categoryFilter,
    statusFilter,
    includeApproved,
    dateFromFilter,
    dateToFilter,
    keyword,
  ]);

  const selectedRequest: HrApprovalRequest | null = useMemo(() => {
    if (filteredRequests.length === 0) return null;
    const found = filteredRequests.find((r) => r.id === selectedId);
    return found || filteredRequests[0];
  }, [filteredRequests, selectedId]);

  useEffect(() => {
    if (selectedRequest) {
      setApproverComment(selectedRequest.approverComment || "");
    } else {
      setApproverComment("");
    }
  }, [selectedRequest?.id]);

  const requesterLeaveCard = useMemo(() => {
    if (!selectedRequest) return null;
    if (selectedRequest.employeeId === data.myCard.id) return data.myCard;
    return (
      data.employeeCards.find((c) => c.id === selectedRequest.employeeId) ||
      null
    );
  }, [selectedRequest, data.employeeCards, data.myCard]);

  const auditCounts = useMemo(() => {
    const total = filteredRequests.length;
    let approved = 0;
    let rejected = 0;
    let pending = 0;
    for (const r of filteredRequests) {
      if (r.status === "APPROVED") approved += 1;
      else if (r.status === "REJECTED") rejected += 1;
      else pending += 1;
    }
    return { total, approved, rejected, pending };
  }, [filteredRequests]);

  const computedDeductDays = useMemo(
    () => calculateLeaveDeductDays(newType, newStartDate, newEndDate),
    [newType, newStartDate, newEndDate]
  );

  const openCreateModal = () => {
    const today = getKstTodayYmd();
    setNewCategory("ATTENDANCE");
    setNewType("ANNUAL");
    setNewTitle("");
    setNewStartDate(today);
    setNewEndDate(today);
    setNewStartTime("09:00");
    setNewEndTime("18:00");
    setNewHours(8);
    setNewReason("");
    setNewAttachment("");
    setNewApprovalMode(
      isApprover && upperApprovers.length === 0 ? "SELF" : "UPPER_APPROVER"
    );
    setNewApproverId(defaultDeptApproverId || (upperApprovers[0]?.id ?? 0));
    if (availableLines.length > 0 && !availableLines.some((l) => l.id === selectedLineId)) {
      setSelectedLineId(availableLines[0].id);
    }
    setCreateOpen(true);
  };

  const handleCategoryChange = (cat: HrRequestCategory) => {
    setNewCategory(cat);
    if (cat === "GENERAL") {
      setNewType("GENERAL_DOC");
      setNewHours(0);
    } else {
      setNewType("ANNUAL");
      setNewHours(8);
    }
  };

  const handleNewTypeChange = (nextType: HrRequestType) => {
    setNewType(nextType);
    if (
      nextType === "HALF_AM" ||
      nextType === "HALF_PM" ||
      nextType === "EARLY_LEAVE_REQ"
    ) {
      setNewEndDate(newStartDate);
      setNewHours(nextType === "EARLY_LEAVE_REQ" ? 2 : 4);
    } else if (nextType === "ANNUAL") {
      setNewHours(8);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedTitle =
      newTitle.trim() || `${HR_REQUEST_TYPE_LABELS[newType]} 신청`;
    if (!newReason.trim()) {
      onError("신청 사유를 입력하십시오.");
      return;
    }
    const effectiveEndDate =
      newType === "HALF_AM" ||
      newType === "HALF_PM" ||
      newType === "EARLY_LEAVE_REQ"
        ? newStartDate
        : newEndDate;
    if (effectiveEndDate < newStartDate) {
      onError("종료일은 시작일보다 이전일 수 없습니다.");
      return;
    }
    const effectiveApprovalMode = isApprover ? newApprovalMode : "UPPER_APPROVER";

    setBusy(true);
    try {
      const res = await hrApiFetch<{
        autoApproved?: boolean;
        approverName?: string;
        approvalLineName?: string;
      }>("/api/hr/requests", {
        method: "POST",
        body: JSON.stringify({
          action: "CREATE",
          category: newCategory,
          requestType: newType,
          title: resolvedTitle,
          startDate: newStartDate,
          endDate: effectiveEndDate,
          startTime: newStartTime,
          endTime: newEndTime,
          deductDays: computedDeductDays,
          hours: Number(newHours || 0),
          reason: newReason.trim(),
          attachmentName: newAttachment.trim(),
          approvalLineId: selectedLineId > 0 ? selectedLineId : null,
          approvalMode: effectiveApprovalMode,
          approverId:
            selectedLineId === 0 &&
            effectiveApprovalMode === "UPPER_APPROVER" &&
            newApproverId > 0
              ? newApproverId
              : null,
        }),
      });
      setCreateOpen(false);
      onNotify(
        res.autoApproved
          ? "셀프결재로 승인 처리되었습니다."
          : res.approvalLineName
          ? `[${res.approvalLineName}] 결재선으로 상신되었습니다.`
          : res.approverName
          ? `${res.approverName} 결재자에게 상신되었습니다.`
          : "결재 신청서가 상신되었습니다."
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "신청서 상신에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleDecide = async (nextStatus: "APPROVED" | "REJECTED") => {
    if (!selectedRequest) return;
    if (!isApprover) {
      onError("결재 승인 및 반려 권한이 없습니다.");
      return;
    }
    if (nextStatus === "REJECTED" && !approverComment.trim()) {
      onError("반려 처리 시 결재자 의견을 입력하십시오.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/requests", {
        method: "POST",
        body: JSON.stringify({
          action: "DECIDE",
          id: selectedRequest.id,
          requestId: selectedRequest.id,
          status: nextStatus,
          decision: nextStatus,
          comment: approverComment.trim(),
          approverComment: approverComment.trim(),
        }),
      });
      onNotify(
        nextStatus === "APPROVED"
          ? "결재 문서가 승인 확정되었습니다."
          : "결재 문서가 반려 처리되었습니다."
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "결재 처리에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleCancelRequest = async () => {
    if (!selectedRequest) return;
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/requests", {
        method: "POST",
        body: JSON.stringify({
          action: "CANCEL",
          id: selectedRequest.id,
          requestId: selectedRequest.id,
        }),
      });
      onNotify("상신된 신청서가 취소되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "신청 취소에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleExportExcel = () => {
    const rows = filteredRequests.map((r) => {
      const steps = r.approvalSteps || [];
      const stepSummary =
        steps.length > 0
          ? steps
              .map(
                (st) =>
                  `${st.stepOrder}차 ${st.approverName}(${st.roleLabel}:${
                    st.status === "APPROVED"
                      ? "승인"
                      : st.status === "REJECTED"
                      ? "반려"
                      : st.status === "PENDING"
                      ? "대기"
                      : "예정"
                  })`
              )
              .join(" → ")
          : "-";
      return {
        문서번호: r.id,
        문서구분: r.category === "ATTENDANCE" ? "근태신청" : "일반기안",
        신청유형: HR_REQUEST_TYPE_LABELS[r.requestType],
        결재상태: HR_APPROVAL_STATUS_LABELS[r.status],
        회사: r.companyName || "-",
        사번: r.employeeNo,
        기안자: r.employeeName,
        부서: r.departmentName,
        직급: r.positionName,
        제목: r.title,
        시작일: r.startDate,
        종료일: r.endDate,
        연차차감일수: r.deductDays,
        시간: r.hours,
        사유: r.reason,
        결재선: r.approvalLineName || "-",
        결재단계:
          steps.length > 0
            ? `${r.currentStep || 1}/${r.totalSteps || steps.length}단계`
            : "-",
        단계별결재내역: stepSummary,
        결재자: r.approverName || "-",
        결재의견: r.approverComment || "-",
      };
    });
    const periodSuffix =
      dateFromFilter || dateToFilter
        ? `${dateFromFilter || "전체"}_${dateToFilter || "전체"}`
        : data.yearMonth;
    exportHrRowsToXlsx(`전자결재목록_${periodSuffix}`, "전자결재함", rows);
    onNotify("엑셀 파일이 생성되었습니다.");
  };

  const statusTone = (status: HrApprovalStatus) =>
    status === "APPROVED"
      ? "accent"
      : status === "REJECTED"
      ? "alert"
      : "alert";

  const canCancelSelected =
    selectedRequest &&
    selectedRequest.status === "PENDING" &&
    (selectedRequest.employeeId === data.user.id || data.user.roleCode === "ADMIN");

  const canDecideSelected =
    selectedRequest &&
    selectedRequest.status === "PENDING" &&
    selectedRequest.employeeId !== data.user.id &&
    (selectedRequest.approverId === data.user.id ||
      data.user.roleCode === "ADMIN" ||
      (selectedRequest.approverId === null && isApprover));

  return (
    <div className="flex flex-col gap-3 h-full">
      {isApprover ? (
        <div className="hr-subbar p-1.5 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setInboxSubTab("APPROVAL");
              void loadAvailableLines();
            }}
            className={`hr-btn whitespace-nowrap ${
              inboxSubTab === "APPROVAL" ? "hr-btn-primary" : ""
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>전자결재함</span>
          </button>
          <button
            type="button"
            onClick={() => setInboxSubTab("LINES")}
            className={`hr-btn whitespace-nowrap ${
              inboxSubTab === "LINES" ? "hr-btn-primary" : ""
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>결재선 설계</span>
          </button>
          <button
            type="button"
            onClick={() => setInboxSubTab("APPROVERS")}
            className={`hr-btn whitespace-nowrap ${
              inboxSubTab === "APPROVERS" ? "hr-btn-primary" : ""
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>조직별 결재자 지정</span>
          </button>
        </div>
      ) : null}

      {isApprover && inboxSubTab === "LINES" ? (
        <DesktopApprovalLineDesignPanel
          data={data}
          onRefresh={onRefresh}
          onError={onError}
          onNotify={onNotify}
        />
      ) : isApprover && inboxSubTab === "APPROVERS" ? (
        <DesktopDepartmentApproverPanel
          data={data}
          onRefresh={onRefresh}
          onError={onError}
          onNotify={onNotify}
        />
      ) : (
        <>
      {/* 1. 좌상단 Scope 필터 + 2. 우상단 입력·내보내기 버튼 */}
      <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          {isAllCompanyReader ? (
            <HrField label="회사">
              <select
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value)}
                className="hr-select w-40"
              >
                <option value="ALL">전체 ({data.companies.length}개사)</option>
                {data.companies.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    [{HR_COMPANY_TYPE_LABELS[c.companyType]}] {c.name}
                  </option>
                ))}
              </select>
            </HrField>
          ) : null}

          <HrField label="기간 시작일">
            <input
              type="date"
              value={dateFromFilter}
              onChange={(e) => setDateFromFilter(e.target.value)}
              className="hr-input w-36"
            />
          </HrField>

          <HrField label="기간 종료일">
            <input
              type="date"
              value={dateToFilter}
              min={dateFromFilter || undefined}
              onChange={(e) => setDateToFilter(e.target.value)}
              className="hr-input w-36"
            />
          </HrField>

          <HrField label="문서구분">
            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as "ALL" | HrRequestCategory)
              }
              className="hr-select w-28"
            >
              <option value="ALL">전체</option>
              <option value="ATTENDANCE">근태신청</option>
              <option value="GENERAL">일반기안</option>
            </select>
          </HrField>

          <HrField label="결재상태">
            <select
              value={statusFilter}
              onChange={(e) => {
                const next = e.target.value as "ALL" | HrApprovalStatus;
                setStatusFilter(next);
                if (next !== "PENDING") {
                  setIncludeApproved(false);
                }
              }}
              className="hr-select w-32"
            >
              <option value="PENDING">미결재 (대기)</option>
              <option value="APPROVED">승인</option>
              <option value="REJECTED">반려</option>
              <option value="ALL">전체</option>
            </select>
          </HrField>

          {statusFilter === "PENDING" ? (
            <label className="h-9 px-2.5 rounded border border-[var(--hr-border-strong)] bg-[var(--hr-bg-panel)] inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={includeApproved}
                onChange={(e) => setIncludeApproved(e.target.checked)}
              />
              <span>승인 포함</span>
            </label>
          ) : null}

          <HrField label="검색어">
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="기안자·부서·제목"
              className="hr-input w-40"
            />
          </HrField>

          {dateFromFilter || dateToFilter ? (
            <button
              type="button"
              onClick={() => {
                setDateFromFilter("");
                setDateToFilter("");
              }}
              className="hr-btn h-9 whitespace-nowrap"
            >
              기간 초기화
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openCreateModal}
            className="hr-btn hr-btn-primary"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>근태·기안 신청서 작성</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="hr-btn"
          >
            <Download className="w-3.5 h-3.5" />
            <span>엑셀 내보내기</span>
          </button>
        </div>
      </div>

      {/* 3. 중앙 본문 마스터-디테일 상세 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 flex-1 min-h-[420px]">
        <div className="xl:col-span-7 hr-grid-wrap">
          <table className="hr-grid">
            <thead>
              <tr>
                <th>선택</th>
                <th>결재상태</th>
                <th>신청유형</th>
                {isAllCompanyReader ? <th>회사</th> : null}
                <th>기안자</th>
                <th>부서</th>
                <th>신청기간</th>
                <th>차감일수</th>
                <th>제목</th>
              </tr>
            </thead>
            <tbody>
              {filteredRequests.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAllCompanyReader ? 9 : 8}
                    className="text-center text-[var(--hr-ink-muted)]"
                  >
                    내용 없음
                  </td>
                </tr>
              ) : (
                filteredRequests.map((req) => {
                  const isActive = selectedRequest?.id === req.id;
                  return (
                    <tr
                      key={req.id}
                      onClick={() => setSelectedId(req.id)}
                      className={
                        isActive ? "!bg-[var(--hr-primary-tint)] cursor-pointer" : "cursor-pointer"
                      }
                    >
                      <td>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedId(req.id);
                          }}
                          className={`hr-btn hr-btn-sm ${
                            isActive ? "hr-btn-primary" : ""
                          }`}
                        >
                          선택
                        </button>
                      </td>
                      <td>
                        <HrBadge
                          label={HR_APPROVAL_STATUS_LABELS[req.status]}
                          tone={statusTone(req.status)}
                        />
                      </td>
                      <td className="font-bold">
                        {HR_REQUEST_TYPE_LABELS[req.requestType]}
                      </td>
                      {isAllCompanyReader ? (
                        <td>{req.companyName || "-"}</td>
                      ) : null}
                      <td className="font-bold">{req.employeeName}</td>
                      <td>{req.departmentName}</td>
                      <td className="font-mono">
                        {req.startDate === req.endDate
                          ? req.startDate
                          : `${req.startDate} ~ ${req.endDate}`}
                      </td>
                      <td className="font-mono">
                        {req.deductDays > 0 ? `${req.deductDays}일` : "-"}
                      </td>
                      <td title={req.title}>{req.title}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 우측 360도 문서 검토 패널 */}
        <div className="xl:col-span-5 hr-panel p-4 flex flex-col justify-between gap-3">
          {!selectedRequest ? (
            <div className="flex-1 flex items-center justify-center text-xs text-[var(--hr-ink-muted)]">
              내용 없음
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--hr-border)]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-bold truncate">
                      {selectedRequest.title}
                    </span>
                  </div>
                  <HrBadge
                    label={HR_APPROVAL_STATUS_LABELS[selectedRequest.status]}
                    tone={statusTone(selectedRequest.status)}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="hr-subbar px-2.5 py-2 flex flex-col gap-0.5">
                    <span className="text-[11px] text-[var(--hr-ink-muted)] whitespace-nowrap">
                      기안자 · 소속
                    </span>
                    <span className="font-bold whitespace-nowrap">
                      {selectedRequest.employeeName} · {selectedRequest.departmentName}{" "}
                      {selectedRequest.positionName}
                    </span>
                  </div>

                  <div className="hr-subbar px-2.5 py-2 flex flex-col gap-0.5">
                    <span className="text-[11px] text-[var(--hr-ink-muted)] whitespace-nowrap">
                      문서구분 · 신청유형
                    </span>
                    <span className="font-bold whitespace-nowrap">
                      {selectedRequest.category === "ATTENDANCE"
                        ? "근태신청"
                        : "일반기안"}{" "}
                      · {HR_REQUEST_TYPE_LABELS[selectedRequest.requestType]}
                    </span>
                  </div>

                  <div className="hr-subbar px-2.5 py-2 flex flex-col gap-0.5">
                    <span className="text-[11px] text-[var(--hr-ink-muted)] whitespace-nowrap">
                      대상 기간 · 시각
                    </span>
                    <span className="font-mono font-bold whitespace-nowrap">
                      {selectedRequest.startDate} ~ {selectedRequest.endDate}
                      {selectedRequest.startTime
                        ? ` ${selectedRequest.startTime}~${selectedRequest.endTime}`
                        : ""}
                    </span>
                  </div>

                  <div className="hr-subbar px-2.5 py-2 flex flex-col gap-0.5">
                    <span className="text-[11px] text-[var(--hr-ink-muted)] whitespace-nowrap">
                      연차차감 · 신청시간
                    </span>
                    <span className="font-mono font-bold whitespace-nowrap">
                      차감 {selectedRequest.deductDays}일 / {selectedRequest.hours}시간
                    </span>
                  </div>
                </div>

                {/* 다단계 결재선 진행 현황 */}
                {selectedRequest.approvalSteps &&
                selectedRequest.approvalSteps.length > 0 ? (
                  <div className="hr-subbar px-3 py-2 flex flex-col gap-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[var(--hr-ink-sub)]">
                        결재선{selectedRequest.approvalLineName ? ` · ${selectedRequest.approvalLineName}` : ""}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--hr-ink-muted)]">
                        {selectedRequest.currentStep || 1} / {selectedRequest.totalSteps || selectedRequest.approvalSteps.length}단계
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {selectedRequest.approvalSteps.map((st, idx) => (
                        <React.Fragment key={st.stepOrder}>
                          {idx > 0 ? (
                            <span className="text-[var(--hr-ink-muted)]">→</span>
                          ) : null}
                          <div className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-panel)]">
                            <span className="font-mono text-[11px] text-[var(--hr-ink-muted)]">
                              {st.stepOrder}차
                            </span>
                            <span className="font-bold">{st.approverName}</span>
                            <span className="text-[11px] text-[var(--hr-ink-muted)]">
                              ({st.roleLabel})
                            </span>
                            <HrBadge
                              label={
                                st.status === "APPROVED"
                                  ? "승인"
                                  : st.status === "REJECTED"
                                  ? "반려"
                                  : st.status === "PENDING"
                                  ? "대기"
                                  : "예정"
                              }
                              tone={
                                st.status === "APPROVED"
                                  ? "accent"
                                  : st.status === "REJECTED" || st.status === "PENDING"
                                  ? "alert"
                                  : "neutral"
                              }
                            />
                          </div>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                ) : null}

                {/* 기안자 연차 잔여 현황 */}
                {requesterLeaveCard ? (
                  <div className="hr-subbar px-3 py-2 flex items-center justify-between text-xs">
                    <span className="font-bold text-[var(--hr-ink-sub)] whitespace-nowrap">
                      기안자 연차 현황
                    </span>
                    <span className="font-mono font-bold whitespace-nowrap">
                      부여 {requesterLeaveCard.annualLeaveGranted}일 · 사용{" "}
                      {requesterLeaveCard.annualLeaveUsed}일 · 잔여{" "}
                      <strong className="text-[var(--hr-primary)]">
                        {requesterLeaveCard.annualLeaveRemaining}일
                      </strong>
                    </span>
                  </div>
                ) : null}

                <div className="flex flex-col gap-1">
                  <span className="hr-label">상신 사유 및 품의 내용</span>
                  <div className="hr-subbar p-3 text-xs leading-relaxed whitespace-pre-wrap min-h-[96px]">
                    {selectedRequest.reason || "-"}
                  </div>
                </div>

                {selectedRequest.attachmentName ? (
                  <div className="text-xs text-[var(--hr-ink-sub)] whitespace-nowrap">
                    첨부파일명: <strong>{selectedRequest.attachmentName}</strong>
                  </div>
                ) : null}

                {selectedRequest.approverName ? (
                  <div className="text-xs text-[var(--hr-ink-sub)] whitespace-nowrap">
                    처리 결재자: <strong>{selectedRequest.approverName}</strong>
                  </div>
                ) : null}
              </div>

              {canDecideSelected || selectedRequest.approverComment ? (
                <div className="pt-2 border-t border-[var(--hr-border)]">
                  <HrField label="결재자 검토 의견">
                    <input
                      type="text"
                      value={approverComment}
                      onChange={(e) => setApproverComment(e.target.value)}
                      disabled={!canDecideSelected}
                      className="hr-input w-full"
                    />
                  </HrField>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      {/* 4. 우하단 대차대조 감사 바 */}
      <div className="hr-audit-bar">
        <div className="whitespace-nowrap">
          상신총계 {auditCounts.total}건 = 승인 {auditCounts.approved}건 + 반려{" "}
          {auditCounts.rejected}건 + 대기 {auditCounts.pending}건
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canCancelSelected ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCancelRequest()}
              className="hr-btn"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>신청 취소</span>
            </button>
          ) : null}

          {canDecideSelected ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDecide("REJECTED")}
                className="hr-btn hr-btn-danger"
              >
                <XCircle className="w-4 h-4" />
                <span>반려 처리</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDecide("APPROVED")}
                className="hr-btn hr-btn-success"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>승인 확정</span>
              </button>
            </>
          ) : null}
        </div>
      </div>

      {/* 근태·기안 신청서 작성 모달 */}
      {createOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <form
            onSubmit={handleCreateSubmit}
            className="hr-panel w-full max-w-xl p-4 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                근태·기안 신청서 작성
              </span>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <HrField label="문서구분" required>
                <select
                  value={newCategory}
                  onChange={(e) =>
                    handleCategoryChange(e.target.value as HrRequestCategory)
                  }
                  className="hr-select w-full"
                >
                  <option value="ATTENDANCE">근태신청</option>
                  <option value="GENERAL">일반기안</option>
                </select>
              </HrField>

              <HrField label="신청유형" required>
                <select
                  value={newType}
                  onChange={(e) =>
                    handleNewTypeChange(e.target.value as HrRequestType)
                  }
                  className="hr-select w-full"
                >
                  {newCategory === "ATTENDANCE" ? (
                    <>
                      <option value="ANNUAL">연차</option>
                      <option value="HALF_AM">오전반차</option>
                      <option value="HALF_PM">오후반차</option>
                      <option value="FAMILY_EVENT">경조휴가</option>
                      <option value="MATERNITY_LEAVE">출산휴가</option>
                      <option value="SICK_LEAVE">병가</option>
                      <option value="MILITARY_TRAINING">병역(예비군)</option>
                      <option value="PARENTAL_LEAVE">육아휴직</option>
                      <option value="MILITARY_LOA">병역휴직</option>
                      <option value="SICK_LOA">병가휴직</option>
                      <option
                        value="SUBSTITUTE_LEAVE"
                        disabled={!data.substituteLeaveStatus?.eligible}
                      >
                        {!data.substituteLeaveStatus?.isWeeklyApprovalDept
                          ? "대체휴무 (불가 · 주간승인 조직 전용)"
                          : data.substituteLeaveStatus.eligible
                          ? `대체휴무 (가능 · 가용 ${data.substituteLeaveStatus.availableDays}일)`
                          : `대체휴무 (불가 · 지난 1주 ${data.substituteLeaveStatus.lastWeekWorkDays}일 근무)`}
                      </option>
                      <option value="EARLY_LEAVE_REQ">조퇴신청</option>
                      <option value="FIELD_WORK">외근</option>
                      <option value="REMOTE_WORK">재택근무</option>
                      <option value="OVERTIME">초과근무</option>
                    </>
                  ) : (
                    <option value="GENERAL_DOC">일반기안</option>
                  )}
                </select>
              </HrField>
              {newCategory === "ATTENDANCE" && data.substituteLeaveStatus ? (
                <div className="col-span-2 px-3 py-2 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-subtle)] text-xs flex flex-col gap-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-[var(--hr-ink)]">
                      <span>대체휴무 가능여부 판단</span>
                      <HrBadge
                        label={
                          data.substituteLeaveStatus.eligible ? "신청 가능" : "신청 불가"
                        }
                        tone={
                          data.substituteLeaveStatus.eligible ? "accent" : "alert"
                        }
                      />
                    </div>
                    <span className="text-[11px] text-[var(--hr-ink-muted)]">
                      {data.substituteLeaveStatus.isWeeklyApprovalDept
                        ? `주간 팀장 승인 조직 (${data.substituteLeaveStatus.departmentName || "-"})`
                        : `통상 근태 확정 조직 (${data.substituteLeaveStatus.departmentName || "-"})`}
                    </span>
                  </div>
                  {data.substituteLeaveStatus.isWeeklyApprovalDept ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span>
                        지난 1주({data.substituteLeaveStatus.lastWeekStart}~
                        {data.substituteLeaveStatus.lastWeekEnd}) 근로일{" "}
                        <strong>{data.substituteLeaveStatus.lastWeekWorkDays}일</strong>{" "}
                        · 발생 <strong>{data.substituteLeaveStatus.earnedDays}일</strong> · 사용/대기{" "}
                        <strong>{data.substituteLeaveStatus.usedOrPendingDays}일</strong> · 가용{" "}
                        <strong>{data.substituteLeaveStatus.availableDays}일</strong>
                      </span>
                      <span
                        className={
                          data.substituteLeaveStatus.eligible
                            ? "font-bold text-[var(--hr-accent)]"
                            : "text-[var(--hr-danger)] font-semibold"
                        }
                      >
                        {data.substituteLeaveStatus.eligible
                          ? "5일 초과 충족 · 결재 상신 가능"
                          : data.substituteLeaveStatus.ineligibleReason}
                      </span>
                    </div>
                  ) : (
                    <div className="text-[11px] text-[var(--hr-ink-muted)]">
                      {data.substituteLeaveStatus.ineligibleReason}
                    </div>
                  )}
                </div>
              ) : null}

              <HrField label="시작일자" required>
                <input
                  type="date"
                  value={newStartDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setNewStartDate(nextStart);
                    if (
                      nextStart > newEndDate ||
                      newType === "HALF_AM" ||
                      newType === "HALF_PM" ||
                      newType === "EARLY_LEAVE_REQ"
                    ) {
                      setNewEndDate(nextStart);
                    }
                  }}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="종료일자" required>
                <input
                  type="date"
                  value={
                    newType === "HALF_AM" ||
                    newType === "HALF_PM" ||
                    newType === "EARLY_LEAVE_REQ"
                      ? newStartDate
                      : newEndDate
                  }
                  min={newStartDate}
                  disabled={
                    newType === "HALF_AM" ||
                    newType === "HALF_PM" ||
                    newType === "EARLY_LEAVE_REQ"
                  }
                  onChange={(e) => setNewEndDate(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="시작시각">
                <input
                  type="time"
                  value={newStartTime}
                  onChange={(e) => setNewStartTime(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="종료시각">
                <input
                  type="time"
                  value={newEndTime}
                  onChange={(e) => setNewEndTime(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="연차 차감일수">
                <input
                  type="text"
                  readOnly
                  value={`${computedDeductDays}일`}
                  className="hr-input w-full font-mono"
                />
              </HrField>

              <HrField label="적용 시간">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={newHours}
                  onChange={(e) => setNewHours(Number(e.target.value))}
                  className="hr-input w-full"
                />
              </HrField>
            </div>

            <HrField label="문서 제목">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>

            <HrField label="신청·품의 사유" required>
              <textarea
                rows={3}
                value={newReason}
                onChange={(e) => setNewReason(e.target.value)}
                className="hr-textarea w-full"
              />
            </HrField>

            <HrField label="첨부 증빙 파일명">
              <input
                type="text"
                value={newAttachment}
                onChange={(e) => setNewAttachment(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>

            {/* 사전 설계 결재선 선택 (제한조건에 부합하는 결재선만 표시) */}
            <div className="p-3 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-subtle)] flex flex-col gap-2.5">
              {availableLines.length > 0 ? (
                <>
                  <HrField label="결재선 선택" required>
                    <select
                      value={selectedLineId}
                      onChange={(e) => setSelectedLineId(Number(e.target.value))}
                      className="hr-select w-full"
                    >
                      {availableLines.map((line) => (
                        <option key={line.id} value={line.id}>
                          {line.name} ({line.resolvedSteps.length}단계)
                        </option>
                      ))}
                    </select>
                  </HrField>

                  {selectedAvailableLine ? (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {selectedAvailableLine.resolvedSteps.map((st, idx) => (
                        <React.Fragment key={st.stepOrder}>
                          {idx > 0 ? (
                            <span className="text-[var(--hr-ink-muted)]">→</span>
                          ) : null}
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--hr-border-strong)] bg-[var(--hr-bg-panel)]">
                            <span className="font-mono text-[11px] text-[var(--hr-ink-muted)]">
                              {st.stepOrder}차
                            </span>
                            <span className="font-bold">{st.approverName}</span>
                            <span className="text-[11px] text-[var(--hr-ink-muted)]">
                              ({st.roleLabel}
                              {st.approverId === data.user.id ? " · 전결" : ""})
                            </span>
                          </span>
                        </React.Fragment>
                      ))}
                    </div>
                  ) : null}
                </>
              ) : (
                <>
                  {isApprover ? (
                    <HrField label="결재 처리 방식" required>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setNewApprovalMode("UPPER_APPROVER")}
                          className={`hr-btn justify-center whitespace-nowrap ${
                            newApprovalMode === "UPPER_APPROVER" ? "hr-btn-primary" : ""
                          }`}
                        >
                          차상위권자 상신
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewApprovalMode("SELF")}
                          className={`hr-btn justify-center whitespace-nowrap ${
                            newApprovalMode === "SELF" ? "hr-btn-primary" : ""
                          }`}
                        >
                          셀프결재 (전결)
                        </button>
                      </div>
                    </HrField>
                  ) : null}

                  {!isApprover || newApprovalMode === "UPPER_APPROVER" ? (
                    <HrField label={isApprover ? "차상위 결재자" : "결재자 지정"}>
                      <select
                        value={newApproverId}
                        onChange={(e) => setNewApproverId(Number(e.target.value))}
                        className="hr-select w-full"
                      >
                        <option value={0}>지정 안 함 (결재권자 공용 수신)</option>
                        {upperApprovers.map((apr) => (
                          <option key={apr.id} value={apr.id}>
                            {apr.id === defaultDeptApproverId ? "[조직 결재자] " : ""}
                            {apr.name} ({apr.positionName || apr.dutyName || apr.roleCode} ·{" "}
                            {apr.companyName ? `${apr.companyName} ` : ""}
                            {apr.departmentName})
                          </option>
                        ))}
                      </select>
                    </HrField>
                  ) : (
                    <div className="text-xs text-[var(--hr-ink-sub)]">
                      본인 전결({data.user.name})로 즉시 승인 처리됩니다.
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hr-border)]">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="hr-btn"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={busy}
                className="hr-btn hr-btn-primary"
              >
                {selectedAvailableLine &&
                selectedAvailableLine.resolvedSteps.length === 1 &&
                selectedAvailableLine.resolvedSteps[0]?.approverId === data.user.id
                  ? "전결 승인 등록"
                  : "결재 상신"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
        </>
      )}
    </div>
  );
}

export default DesktopApprovalInboxView;

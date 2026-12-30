"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import type {
  HrApprovalLineTemplate,
  HrApprovalStatus,
  HrBootstrapPayload,
  HrLeavePlanEntry,
  HrLeavePromotionRecord,
  HrRequestApprovalStep,
  HrRequestType,
} from "@/lib/hrStandaloneTypes";
import {
  HR_APPROVAL_STATUS_LABELS,
  HR_LEAVE_PLAN_REVIEW_LABELS,
  HR_LEAVE_PROMOTION_STATUS_LABELS,
  HR_REQUEST_TYPE_LABELS,
} from "@/lib/hrStandaloneTypes";
import {
  calculateLeaveDeductDays,
  getKstTodayYmd,
} from "@/lib/hrStandaloneDomain";
import { hrApiFetch } from "@/lib/hrClientApi";
import { HrBadge, HrField, HrMobileSelect, type HrMobileSelectOption } from "../shared/HrSharedUi";

export interface MobileRequestTabProps {
  data: HrBootstrapPayload;
  onRefresh: (opts?: { ym?: string; date?: string }) => Promise<void>;
  onError: (message: string) => void;
  onNotify: (message: string) => void;
}

const REQUEST_TYPE_OPTIONS: HrRequestType[] = [
  "ANNUAL",
  "HALF_AM",
  "HALF_PM",
  "FAMILY_EVENT",
  "MATERNITY_LEAVE",
  "SICK_LEAVE",
  "MILITARY_TRAINING",
  "PARENTAL_LEAVE",
  "MILITARY_LOA",
  "SICK_LOA",
  "OVERTIME",
  "GENERAL_DOC",
];

const TIME_REQUIRED_TYPES = new Set<HrRequestType>(["OVERTIME"]);

function computeHoursFromHm(startHm: string, endHm: string): number {
  const [sh, sm] = startHm.split(":").map(Number);
  const [eh, em] = endHm.split(":").map(Number);
  if (
    !Number.isFinite(sh) ||
    !Number.isFinite(sm) ||
    !Number.isFinite(eh) ||
    !Number.isFinite(em)
  ) {
    return 0;
  }
  const diffMin = eh * 60 + em - (sh * 60 + sm);
  if (diffMin <= 0) return 0;
  return Number((diffMin / 60).toFixed(1));
}

export function MobileRequestTab({
  data,
  onRefresh,
  onError,
  onNotify,
}: MobileRequestTabProps) {
  const todayYmd = data.selectedDate || getKstTodayYmd();
  const isManagerOrAdmin = data.user.roleCode !== "EMPLOYEE";

  const [requestType, setRequestType] = useState<HrRequestType>("ANNUAL");
  const [title, setTitle] = useState("연차 신청");
  const [startDate, setStartDate] = useState(todayYmd);
  const [endDate, setEndDate] = useState(todayYmd);
  const [startTime, setStartTime] = useState("14:00");
  const [endTime, setEndTime] = useState("18:00");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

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

  const [approvalMode, setApprovalMode] = useState<"UPPER_APPROVER" | "SELF">(() =>
    isManagerOrAdmin && upperApprovers.length === 0 ? "SELF" : "UPPER_APPROVER"
  );
  const [selectedApproverId, setSelectedApproverId] = useState<number>(
    () => defaultDeptApproverId || (upperApprovers[0]?.id ?? 0)
  );
  const [availableLines, setAvailableLines] = useState<
    Array<HrApprovalLineTemplate & { resolvedSteps: HrRequestApprovalStep[] }>
  >([]);
  const [selectedLineId, setSelectedLineId] = useState<number>(0);

  useEffect(() => {
    let alive = true;
    hrApiFetch<{
      success: true;
      availableTemplates: Array<
        HrApprovalLineTemplate & { resolvedSteps: HrRequestApprovalStep[] }
      >;
    }>("/api/hr/approval-lines")
      .then((res) => {
        if (!alive) return;
        const list = res.availableTemplates || [];
        setAvailableLines(list);
        setSelectedLineId((prev) =>
          prev > 0 && list.some((l) => l.id === prev) ? prev : list[0]?.id ?? 0
        );
      })
      .catch(() => {
        // ignore
      });
    return () => {
      alive = false;
    };
  }, [data.user.id]);

  const selectedAvailableLine = useMemo(
    () => availableLines.find((l) => l.id === selectedLineId) || null,
    [availableLines, selectedLineId]
  );

  const [statusFilter, setStatusFilter] = useState<"ALL" | HrApprovalStatus>("PENDING");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [commentById, setCommentById] = useState<Record<number, string>>({});

  // 분기말 연차사용 촉진 및 3분기말 사용계획서 입력 상태
  const myPromotions = useMemo(
    () =>
      (data.leavePromotions ?? []).filter(
        (p) =>
          p.employeeId === data.user.id &&
          Boolean(p.displayStartDate && p.displayEndDate) &&
          todayYmd >= (p.displayStartDate || "") &&
          todayYmd <= (p.displayEndDate || "")
      ),
    [data.leavePromotions, data.user.id, todayYmd]
  );
  const [editingPromoId, setEditingPromoId] = useState<number | null>(null);
  const [planItems, setPlanItems] = useState<HrLeavePlanEntry[]>([]);
  const [planNote, setPlanNote] = useState("");
  const [newPlanStartDate, setNewPlanStartDate] = useState(todayYmd);
  const [newPlanEndDate, setNewPlanEndDate] = useState(todayYmd);
  const [newPlanType, setNewPlanType] = useState<HrLeavePlanEntry["type"]>("ANNUAL");
  const [excludeWeekend, setExcludeWeekend] = useState(true);
  const [promoBusy, setPromoBusy] = useState(false);

  const openMobilePlanEditor = (promo: HrLeavePromotionRecord) => {
    setEditingPromoId(promo.id);
    setPlanItems(promo.planItems.map((i) => ({ ...i })));
    setPlanNote(promo.planNote || "");
    const defaultStart =
      todayYmd > `${promo.promoYear}-10-01` ? todayYmd : `${promo.promoYear}-10-01`;
    setNewPlanStartDate(defaultStart);
    setNewPlanEndDate(defaultStart);
    setNewPlanType("ANNUAL");
    setExcludeWeekend(true);
  };

  const handleAddMobilePlanRange = (promo: HrLeavePromotionRecord) => {
    if (!newPlanStartDate) {
      onError("사용 예정일을 선택하십시오.");
      return;
    }
    const endYmd =
      newPlanType === "ANNUAL" && newPlanEndDate >= newPlanStartDate
        ? newPlanEndDate
        : newPlanStartDate;

    const toAdd: HrLeavePlanEntry[] = [];
    const cur = new Date(`${newPlanStartDate}T00:00:00Z`);
    const end = new Date(`${endYmd}T00:00:00Z`);
    const existingDates = new Set(planItems.map((i) => `${i.date}:${i.type}`));

    let guard = 0;
    while (cur <= end && guard < 62) {
      guard += 1;
      const dow = cur.getUTCDay();
      const ymd = cur.toISOString().slice(0, 10);
      cur.setUTCDate(cur.getUTCDate() + 1);
      if (newPlanType === "ANNUAL" && excludeWeekend && (dow === 0 || dow === 6)) {
        continue;
      }
      if (existingDates.has(`${ymd}:${newPlanType}`)) {
        continue;
      }
      const days = newPlanType === "ANNUAL" ? 1 : 0.5;
      toAdd.push({ date: ymd, type: newPlanType, days });
    }

    if (toAdd.length === 0) {
      onError("추가할 유효한 평일 일정이 없거나 이미 등록된 날짜입니다.");
      return;
    }

    const nextItems = [...planItems, ...toAdd].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    const nextTotal =
      Math.round(nextItems.reduce((s, i) => s + i.days, 0) * 10) / 10;
    if (nextTotal > promo.remainingDays + 0.01) {
      onError(
        `계획 합계(${nextTotal}일)가 잔여 연차(${promo.remainingDays}일)를 초과합니다.`
      );
      return;
    }
    setPlanItems(nextItems);
  };

  const handlePromoAcknowledge = async (promoId: number) => {
    if (promoBusy) return;
    setPromoBusy(true);
    try {
      await hrApiFetch("/api/hr/leave-promotions", {
        method: "POST",
        body: JSON.stringify({ action: "ACKNOWLEDGE", id: promoId }),
      });
      await onRefresh();
      onNotify("연차촉진 안내 열람 확인 완료");
    } catch (err) {
      onError(err instanceof Error ? err.message : "열람 확인 실패");
    } finally {
      setPromoBusy(false);
    }
  };

  const handlePromoSubmitPlan = async (promo: HrLeavePromotionRecord) => {
    if (promoBusy) return;
    if (planItems.length === 0) {
      onError("사용 예정일을 1건 이상 추가하십시오.");
      return;
    }
    const totalDays =
      Math.round(planItems.reduce((s, i) => s + i.days, 0) * 10) / 10;
    if (totalDays > promo.remainingDays + 0.01) {
      onError(
        `계획 합계(${totalDays}일)가 잔여 연차(${promo.remainingDays}일)를 초과했습니다.`
      );
      return;
    }
    setPromoBusy(true);
    try {
      await hrApiFetch("/api/hr/leave-promotions", {
        method: "POST",
        body: JSON.stringify({
          action: "SUBMIT_PLAN",
          id: promo.id,
          planItems,
          planNote: planNote.trim(),
        }),
      });
      setEditingPromoId(null);
      await onRefresh();
      onNotify("잔여연차 사용계획서 제출 완료");
    } catch (err) {
      onError(err instanceof Error ? err.message : "사용계획서 제출 실패");
    } finally {
      setPromoBusy(false);
    }
  };

  const needsTime = TIME_REQUIRED_TYPES.has(requestType);

  const deductDays = useMemo(
    () => calculateLeaveDeductDays(requestType, startDate, endDate),
    [requestType, startDate, endDate]
  );

  const calculatedHours = useMemo(() => {
    if (needsTime) {
      return computeHoursFromHm(startTime, endTime);
    }
    if (requestType === "HALF_AM" || requestType === "HALF_PM") {
      return 4;
    }
    if (requestType === "ANNUAL") {
      return deductDays * 8;
    }
    if (requestType === "REMOTE_WORK") {
      return 8;
    }
    return 0;
  }, [needsTime, startTime, endTime, requestType, deductDays]);

  const scopedRequests = useMemo(() => {
    if (isManagerOrAdmin) {
      return data.requests;
    }
    return data.requests.filter((r) => r.employeeId === data.user.id);
  }, [data.requests, data.user.id, isManagerOrAdmin]);

const filteredRequests = useMemo(() => {
    if (statusFilter === "ALL") return scopedRequests;
    return scopedRequests.filter((r) => r.status === statusFilter);
  }, [scopedRequests, statusFilter]);

  const handleTypeChange = (nextType: HrRequestType) => {
    setRequestType(nextType);
    setTitle(`${HR_REQUEST_TYPE_LABELS[nextType]} 신청`);
    if (
      nextType === "HALF_AM" ||
      nextType === "HALF_PM" ||
      nextType === "EARLY_LEAVE_REQ"
    ) {
      setEndDate(startDate);
    }
  };

  const handleStartDateChange = (nextStart: string) => {
    setStartDate(nextStart);
    if (
      endDate < nextStart ||
      requestType === "HALF_AM" ||
      requestType === "HALF_PM" ||
      requestType === "EARLY_LEAVE_REQ"
    ) {
      setEndDate(nextStart);
    }
  };

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!title.trim()) {
      onError("제목을 입력하십시오.");
      return;
    }
    if (!startDate || !endDate || endDate < startDate) {
      onError("시작일과 종료일을 확인하십시오.");
      return;
    }
    if (needsTime && (!startTime || !endTime || endTime <= startTime)) {
      onError("시작시각과 종료시각을 확인하십시오.");
      return;
    }
    if (!reason.trim()) {
      onError("신청사유를 입력하십시오.");
      return;
    }

    setSubmitting(true);
    try {
      const effectiveMode = isManagerOrAdmin ? approvalMode : "UPPER_APPROVER";
      const res = await hrApiFetch<{
        autoApproved?: boolean;
        approverName?: string;
        approvalLineName?: string;
      }>("/api/hr/requests", {
        method: "POST",
        body: JSON.stringify({
          action: "CREATE",
          category: requestType === "GENERAL_DOC" ? "GENERAL" : "ATTENDANCE",
          requestType,
          title: title.trim(),
          startDate,
          endDate:
            requestType === "HALF_AM" ||
            requestType === "HALF_PM" ||
            requestType === "EARLY_LEAVE_REQ"
              ? startDate
              : endDate,
          startTime: needsTime ? startTime : "",
          endTime: needsTime ? endTime : "",
          deductDays,
          hours: calculatedHours,
          reason: reason.trim(),
          approvalLineId: selectedLineId > 0 ? selectedLineId : null,
          approvalMode: effectiveMode,
          approverId:
            selectedLineId === 0 &&
            effectiveMode === "UPPER_APPROVER" &&
            selectedApproverId > 0
              ? selectedApproverId
              : null,
        }),
      });
      await onRefresh();
      setReason("");
      onNotify(
        res.autoApproved
          ? "셀프결재 완료"
          : res.approvalLineName
          ? `[${res.approvalLineName}] 상신 완료`
          : res.approverName
          ? `${res.approverName} 결재자 상신 완료`
          : "결재 상신 완료"
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : "요청 처리 실패");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelRequest = async (requestId: number) => {
    if (busyId !== null) return;
    setBusyId(requestId);
    try {
      await hrApiFetch("/api/hr/requests", {
        method: "POST",
        body: JSON.stringify({
          action: "CANCEL",
          requestId,
          id: requestId,
        }),
      });
      await onRefresh();
      onNotify("신청 취소 완료");
    } catch (err) {
      onError(err instanceof Error ? err.message : "요청 처리 실패");
    } finally {
      setBusyId(null);
    }
  };

  const handleDecideRequest = async (
    requestId: number,
    nextStatus: "APPROVED" | "REJECTED"
  ) => {
    if (busyId !== null) return;
    const commentText =
      commentById[requestId]?.trim() ||
      (nextStatus === "APPROVED" ? "승인 완료" : "반려 처리");
    setBusyId(requestId);
    try {
      await hrApiFetch("/api/hr/requests", {
        method: "POST",
        body: JSON.stringify({
          action: "DECIDE",
          requestId,
          id: requestId,
          status: nextStatus,
          decision: nextStatus,
          approverComment: commentText,
          comment: commentText,
        }),
      });
      await onRefresh();
      onNotify(nextStatus === "APPROVED" ? "결재 승인 완료" : "결재 반려 완료");
    } catch (err) {
      onError(err instanceof Error ? err.message : "요청 처리 실패");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <section className="py-3 border-b border-[var(--hr-line)]">
        <div className="grid grid-cols-3 border-t border-l border-[var(--hr-border)] text-center">
          <div className="p-2 border-r border-b border-[var(--hr-border)] flex flex-col gap-0.5">
            <span className="text-[10px] font-bold text-[var(--hr-ink-muted)] whitespace-nowrap">
              부여연차
            </span>
            <span className="text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
              {data.myCard.annualLeaveGranted}일
            </span>
          </div>
          <div className="p-2 border-r border-b border-[var(--hr-border)] flex flex-col gap-0.5">
            <span className="text-[10px] font-bold text-[var(--hr-ink-muted)] whitespace-nowrap">
              사용연차
            </span>
            <span className="text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
              {data.myCard.annualLeaveUsed}일
            </span>
          </div>
          <div className="p-2 border-r border-b border-[var(--hr-border)] flex flex-col gap-0.5">
            <span className="text-[10px] font-bold text-[var(--hr-ink-muted)] whitespace-nowrap">
              잔여연차
            </span>
            <span className="text-xs font-bold text-[var(--hr-primary)] whitespace-nowrap">
              {data.myCard.annualLeaveRemaining}일
            </span>
          </div>
          
        </div>
      </section>

      {myPromotions.length > 0 ? (
        <section className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-2.5">
          <span className="text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
            연차사용 촉진 안내 ({myPromotions.length}건)
          </span>
          {myPromotions.map((promo) => {
            const isEditing = editingPromoId === promo.id;
            const totalPlanned =
              Math.round(planItems.reduce((s, i) => s + i.days, 0) * 10) / 10;
            const isDone = promo.planRequired
              ? promo.status === "PLAN_SUBMITTED"
              : promo.status === "ACKNOWLEDGED" || promo.status === "PLAN_SUBMITTED";
            return (
              <div
                key={promo.id}
                className={`border rounded p-2.5 flex flex-col gap-2 text-xs ${
                  isDone ? "border-[var(--hr-line)]" : "border-[var(--hr-alert)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--hr-ink)] truncate">
                    {promo.promoYear}년 {promo.quarter}분기말 ·{" "}
                    {promo.planRequired ? "사용계획서" : "촉진안내"}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <HrBadge
                      label={HR_LEAVE_PROMOTION_STATUS_LABELS[promo.status]}
                      tone={isDone ? "accent" : "alert"}
                    />
                    {promo.planRequired && promo.reviewStatus !== "PENDING" ? (
                      <HrBadge
                        label={HR_LEAVE_PLAN_REVIEW_LABELS[promo.reviewStatus]}
                        tone={promo.reviewStatus === "APPROVED" ? "accent" : "alert"}
                      />
                    ) : null}
                  </div>
                </div>
                {promo.planRequired && promo.reviewComment ? (
                  <div className="text-[11px] text-[var(--hr-alert)]">
                    인사팀 검토 의견: {promo.reviewComment}
                  </div>
                ) : null}
                <div className="text-[11px] text-[var(--hr-muted)] whitespace-pre-line leading-relaxed">
                  {promo.noticeBody}
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                  <span>
                    잔여 {promo.remainingDays}일 (사용 {promo.usedDays}/{promo.grantedDays}일)
                  </span>
                  <span>기한 {promo.dueDate || "-"}</span>
                </div>

                {!promo.planRequired && promo.status === "SENT" ? (
                  <button
                    type="button"
                    disabled={promoBusy}
                    onClick={() => void handlePromoAcknowledge(promo.id)}
                    className="hr-btn hr-btn-primary h-9 text-xs w-full"
                  >
                    열람 확인
                  </button>
                ) : null}

                {promo.planRequired ? (
                  isEditing ? (
                    <div className="flex flex-col gap-2 pt-2 border-t border-[var(--hr-line)]">
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span>
                          잔여 {promo.remainingDays}일 · 계획{" "}
                          <strong className="text-[var(--hr-accent)]">{totalPlanned}일</strong>
                        </span>
                        <span
                          className={
                            Math.round((promo.remainingDays - totalPlanned) * 10) / 10 === 0
                              ? "text-[var(--hr-accent)] font-bold"
                              : "text-[var(--hr-muted)]"
                          }
                        >
                          미배정{" "}
                          {Math.max(
                            0,
                            Math.round((promo.remainingDays - totalPlanned) * 10) / 10
                          )}
                          일
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { key: "ANNUAL", label: "연차 1일" },
                            { key: "HALF_AM", label: "오전 0.5일" },
                            { key: "HALF_PM", label: "오후 0.5일" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => {
                              setNewPlanType(opt.key);
                              if (opt.key !== "ANNUAL") {
                                setNewPlanEndDate(newPlanStartDate);
                              }
                            }}
                            className={`hr-btn h-8 text-[11px] ${
                              newPlanType === opt.key ? "hr-btn-primary" : ""
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <HrField label={newPlanType === "ANNUAL" ? "시작일" : "예정일"}>
                          <input
                            type="date"
                            value={newPlanStartDate}
                            onChange={(e) => {
                              setNewPlanStartDate(e.target.value);
                              if (newPlanEndDate < e.target.value || newPlanType !== "ANNUAL") {
                                setNewPlanEndDate(e.target.value);
                              }
                            }}
                            className="hr-input w-full text-xs"
                          />
                        </HrField>
                        {newPlanType === "ANNUAL" ? (
                          <HrField label="종료일 (연속 추가)">
                            <input
                              type="date"
                              value={newPlanEndDate}
                              min={newPlanStartDate}
                              onChange={(e) => setNewPlanEndDate(e.target.value)}
                              className="hr-input w-full text-xs"
                            />
                          </HrField>
                        ) : (
                          <div className="flex items-end pb-2 text-[11px] text-[var(--hr-muted)]">
                            단일일 0.5일 추가
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        {newPlanType === "ANNUAL" ? (
                          <label className="flex items-center gap-1.5 text-[11px] text-[var(--hr-muted)] whitespace-nowrap">
                            <input
                              type="checkbox"
                              checked={excludeWeekend}
                              onChange={(e) => setExcludeWeekend(e.target.checked)}
                            />
                            <span>주말(토·일) 제외</span>
                          </label>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          onClick={() => handleAddMobilePlanRange(promo)}
                          className="hr-btn h-9 px-3 text-xs whitespace-nowrap"
                        >
                          일정 추가
                        </button>
                      </div>

                      {planItems.length > 0 ? (
                        <div className="flex flex-col divide-y divide-[var(--hr-line)] border border-[var(--hr-line)] rounded">
                          <div className="px-2 py-1 flex items-center justify-between text-[11px] text-[var(--hr-muted)]">
                            <span>등록 일정 ({planItems.length}건)</span>
                            <button
                              type="button"
                              onClick={() => setPlanItems([])}
                              className="text-[var(--hr-alert)]"
                            >
                              전체 비우기
                            </button>
                          </div>
                          {planItems.map((it, idx) => (
                            <div
                              key={`${it.date}-${it.type}-${idx}`}
                              className="px-2 py-1.5 flex items-center justify-between text-[11px]"
                            >
                              <span className="font-mono">
                                {it.date} ·{" "}
                                {it.type === "ANNUAL"
                                  ? "연차(1일)"
                                  : it.type === "HALF_AM"
                                  ? "오전반차(0.5일)"
                                  : "오후반차(0.5일)"}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setPlanItems((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="text-[var(--hr-alert)] px-1"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : null}

                      <input
                        type="text"
                        value={planNote}
                        onChange={(e) => setPlanNote(e.target.value)}
                        placeholder="비고"
                        className="hr-input w-full text-xs"
                      />

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingPromoId(null)}
                          className="hr-btn h-9 text-xs"
                        >
                          취소
                        </button>
                        <button
                          type="button"
                          disabled={promoBusy || planItems.length === 0}
                          onClick={() => void handlePromoSubmitPlan(promo)}
                          className="hr-btn hr-btn-primary h-9 text-xs"
                        >
                          계획서 제출
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {promo.planItems.length > 0 ? (
                        <div className="text-[11px] font-mono text-[var(--hr-muted)]">
                          제출 계획({promo.plannedDays}일):{" "}
                          {promo.planItems.map((i) => i.date).join(", ")}
                        </div>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => openMobilePlanEditor(promo)}
                        className={`hr-btn h-9 text-xs w-full ${
                          promo.status === "PLAN_SUBMITTED" ? "" : "hr-btn-primary"
                        }`}
                      >
                        {promo.status === "PLAN_SUBMITTED"
                          ? "사용계획서 수정"
                          : "잔여연차 사용계획서 입력"}
                      </button>
                    </div>
                  )
                ) : null}
              </div>
            );
          })}
        </section>
      ) : null}

      <form onSubmit={handleSubmitCreate} className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--hr-border)]">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
            <span>근태·기안 신청서 작성</span>
          </div>
          <HrBadge label={`차감일수 ${deductDays}일`} tone="primary" />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <HrField label="신청유형" required>
            <HrMobileSelect
              title="신청유형 선택"
              value={requestType}
              onChange={(val) => handleTypeChange(val as HrRequestType)}
              options={[
                ...REQUEST_TYPE_OPTIONS.map((opt): HrMobileSelectOption => {
                  const group =
                    opt === "ANNUAL" || opt === "HALF_AM" || opt === "HALF_PM"
                      ? "연차·반차"
                      : opt === "FAMILY_EVENT" ||
                        opt === "MATERNITY_LEAVE" ||
                        opt === "SICK_LEAVE" ||
                        opt === "MILITARY_TRAINING"
                      ? "휴무 신청"
                      : opt === "PARENTAL_LEAVE" ||
                        opt === "MILITARY_LOA" ||
                        opt === "SICK_LOA"
                      ? "휴직 신청"
                      : "근무·일반";
                  const description =
                    opt === "ANNUAL"
                      ? "연차 1일 차감"
                      : opt === "HALF_AM" || opt === "HALF_PM"
                      ? "연차 0.5일 차감"
                      : opt === "OVERTIME" || opt === "GENERAL_DOC"
                      ? undefined
                      : "연차 미차감";
                  return {
                    value: opt,
                    label: HR_REQUEST_TYPE_LABELS[opt],
                    group,
                    description,
                  };
                }),
                {
                  value: "SUBSTITUTE_LEAVE",
                  label: "대체휴무",
                  group: "휴무 신청",
                  disabled: !data.substituteLeaveStatus?.eligible,
                  description: !data.substituteLeaveStatus?.isWeeklyApprovalDept
                    ? "불가 · 주간승인 조직 전용"
                    : data.substituteLeaveStatus.eligible
                    ? `가능 · 가용 ${data.substituteLeaveStatus.availableDays}일`
                    : `불가 · 지난 1주 ${data.substituteLeaveStatus.lastWeekWorkDays}일 근무`,
                },
              ]}
            />
          </HrField>

          <HrField label="차감일수">
            <input
              type="text"
              readOnly
              value={
                requestType === "SUBSTITUTE_LEAVE"
                  ? "대체휴무 차감"
                  : `${deductDays}일${calculatedHours > 0 ? ` · ${calculatedHours}시간` : ""}`
              }
              className="hr-input w-full font-bold text-[var(--hr-primary)]"
            />
          </HrField>
        </div>

        {data.substituteLeaveStatus ? (
          <div className="px-2.5 py-2 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-subtle)] text-[11px] flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-[var(--hr-ink)]">
                <span>대체휴무 가능여부 판단</span>
                <HrBadge
                  label={
                    data.substituteLeaveStatus.eligible ? "신청 가능" : "신청 불가"
                  }
                  tone={data.substituteLeaveStatus.eligible ? "accent" : "alert"}
                />
              </div>
              <span className="text-[10px] text-[var(--hr-ink-muted)]">
                {data.substituteLeaveStatus.isWeeklyApprovalDept
                  ? "주간 팀장 승인"
                  : "통상 근태 확정"}
              </span>
            </div>
            {data.substituteLeaveStatus.isWeeklyApprovalDept ? (
              <>
                <div>
                  지난 1주({data.substituteLeaveStatus.lastWeekStart}~
                  {data.substituteLeaveStatus.lastWeekEnd}) 근로일{" "}
                  <strong>{data.substituteLeaveStatus.lastWeekWorkDays}일</strong> · 발생{" "}
                  <strong>{data.substituteLeaveStatus.earnedDays}일</strong> · 사용/대기{" "}
                  <strong>{data.substituteLeaveStatus.usedOrPendingDays}일</strong> · 가용{" "}
                  <strong>{data.substituteLeaveStatus.availableDays}일</strong>
                </div>
                <div
                  className={
                    data.substituteLeaveStatus.eligible
                      ? "font-bold text-[var(--hr-accent)]"
                      : "font-semibold text-[var(--hr-danger)]"
                  }
                >
                  {data.substituteLeaveStatus.eligible
                    ? "5일 초과 충족 · 결재 상신 가능"
                    : data.substituteLeaveStatus.ineligibleReason}
                </div>
              </>
            ) : (
              <div className="text-[var(--hr-ink-muted)]">
                {data.substituteLeaveStatus.ineligibleReason}
              </div>
            )}
          </div>
        ) : null}

        <HrField label="제목" required>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="결재 문서 제목 입력"
            className="hr-input w-full"
          />
        </HrField>

        <div className="grid grid-cols-2 gap-2">
          <HrField label="시작일" required>
            <input
              type="date"
              value={startDate}
              onChange={(e) => handleStartDateChange(e.target.value)}
              className="hr-input w-full"
            />
          </HrField>
          <HrField label="종료일" required>
            <input
              type="date"
              value={endDate}
              min={startDate}
              disabled={
                requestType === "HALF_AM" ||
                requestType === "HALF_PM" ||
                requestType === "EARLY_LEAVE_REQ"
              }
              onChange={(e) => setEndDate(e.target.value)}
              className="hr-input w-full"
            />
          </HrField>
        </div>

        {needsTime ? (
          <div className="grid grid-cols-2 gap-2">
            <HrField label="시작시각" required>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>
            <HrField label="종료시각" required>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>
          </div>
        ) : null}

        <HrField label="신청사유" required>
          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="구체적 사유 또는 업무 계획 기재"
            className="hr-textarea w-full"
          />
        </HrField>

        {/* 사전 설계 결재선 선택 (제한조건에 부합하는 결재선만 표시) */}
        <div className="p-2.5 rounded border border-[var(--hr-line)] flex flex-col gap-2">
          {availableLines.length > 0 ? (
            <>
              <HrField label="결재선 선택" required>
                <HrMobileSelect
                  title="결재선 선택"
                  value={String(selectedLineId)}
                  onChange={(val) => setSelectedLineId(Number(val))}
                  options={availableLines.map((line) => ({
                    value: String(line.id),
                    label: `${line.name} (${line.resolvedSteps.length}단계)`,
                    description: line.resolvedSteps
                      .map((s) => `${s.stepOrder}차 ${s.approverName}`)
                      .join(" → "),
                  }))}
                />
              </HrField>
              {selectedAvailableLine ? (
                <div className="flex flex-wrap items-center gap-1 text-[11px]">
                  {selectedAvailableLine.resolvedSteps.map((st, idx) => (
                    <React.Fragment key={st.stepOrder}>
                      {idx > 0 ? <span className="text-[var(--hr-muted)]">→</span> : null}
                      <span className="px-1.5 py-0.5 rounded border border-[var(--hr-line)]">
                        {st.stepOrder}차 {st.approverName}({st.roleLabel}
                        {st.approverId === data.user.id ? "·전결" : ""})
                      </span>
                    </React.Fragment>
                  ))}
                </div>
              ) : null}
            </>
          ) : (
            <>
              {isManagerOrAdmin ? (
                <HrField label="결재 처리 방식" required>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setApprovalMode("UPPER_APPROVER")}
                      className={`hr-btn h-9 text-xs justify-center whitespace-nowrap ${
                        approvalMode === "UPPER_APPROVER" ? "hr-btn-primary" : ""
                      }`}
                    >
                      차상위권자 상신
                    </button>
                    <button
                      type="button"
                      onClick={() => setApprovalMode("SELF")}
                      className={`hr-btn h-9 text-xs justify-center whitespace-nowrap ${
                        approvalMode === "SELF" ? "hr-btn-primary" : ""
                      }`}
                    >
                      셀프결재 (전결)
                    </button>
                  </div>
                </HrField>
              ) : null}

              {!isManagerOrAdmin || approvalMode === "UPPER_APPROVER" ? (
                <HrField label={isManagerOrAdmin ? "차상위 결재자" : "결재자 지정"}>
                  <HrMobileSelect
                    title={isManagerOrAdmin ? "차상위 결재자 선택" : "결재자 선택"}
                    value={String(selectedApproverId)}
                    onChange={(val) => setSelectedApproverId(Number(val))}
                    options={[
                      {
                        value: "0",
                        label: "지정 안 함",
                        description: "결재권자 공용 수신",
                      },
                      ...upperApprovers.map((apr) => ({
                        value: String(apr.id),
                        label: `${apr.id === defaultDeptApproverId ? "[조직 결재자] " : ""}${apr.name}`,
                        description: `${apr.positionName || apr.dutyName || apr.roleCode} · ${apr.departmentName}`,
                      })),
                    ]}
                  />
                </HrField>
              ) : (
                <div className="text-[11px] text-[var(--hr-muted)]">
                  본인 전결({data.user.name})로 즉시 승인 처리됩니다.
                </div>
              )}
            </>
          )}
        </div>

        <div
          className="hr-no-print fixed inset-x-0 z-20 border-t border-[var(--hr-line)] bg-[var(--hr-paper)]"
          style={{ bottom: "calc(3.5rem + env(safe-area-inset-bottom, 0px))" }}
        >
          <div className="max-w-xl mx-auto px-3 py-2">
            <button
              type="submit"
              disabled={submitting}
              className="hr-btn hr-btn-primary w-full !h-11 !text-[15px]"
            >
              <span>
                {submitting
                  ? "처리중"
                  : selectedAvailableLine &&
                    selectedAvailableLine.resolvedSteps.length === 1 &&
                    selectedAvailableLine.resolvedSteps[0]?.approverId === data.user.id
                  ? "전결 승인 등록"
                  : "결재 상신"}
              </span>
            </button>
          </div>
        </div>
      </form>

      <section className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
            {isManagerOrAdmin ? "결재·신청 내역" : "내 신청 내역"}
          </span>
          <div className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                { key: "ALL", label: "전체" },
                { key: "PENDING", label: "대기" },
                { key: "APPROVED", label: "승인" },
                { key: "REJECTED", label: "반려" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`hr-btn hr-btn-sm ${
                  statusFilter === tab.key ? "hr-btn-primary" : ""
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredRequests.length === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--hr-ink-muted)] border-t border-[var(--hr-border)]">
            조회된 결재 신청 내역이 없습니다.
          </div>
        ) : (
          <div className="flex flex-col divide-y divide-[var(--hr-border)] border-t border-[var(--hr-border)]">
            {filteredRequests.map((req) => {
              const statusTone =
                req.status === "APPROVED"
                  ? "success"
                  : req.status === "REJECTED"
                  ? "danger"
                  : "warning";
              const isOwnPending =
                req.employeeId === data.user.id && req.status === "PENDING";
              const canApprove =
                req.status === "PENDING" &&
                req.employeeId !== data.user.id &&
                (req.approverId === data.user.id ||
                  data.user.roleCode === "ADMIN" ||
                  (req.approverId === null && isManagerOrAdmin));

              return (
                <div key={req.id} className="py-2.5 flex flex-col gap-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <HrBadge
                        label={HR_REQUEST_TYPE_LABELS[req.requestType]}
                        tone="primary"
                      />
                      <span className="font-bold text-[var(--hr-ink)] truncate">
                        {req.title}
                      </span>
                    </div>
                    <HrBadge
                      label={HR_APPROVAL_STATUS_LABELS[req.status]}
                      tone={statusTone}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--hr-ink-sub)]">
                    <span className="whitespace-nowrap">
                      {req.employeeName} · {req.departmentName}
                    </span>
                    <span className="font-bold whitespace-nowrap shrink-0">
                      {req.startDate === req.endDate
                        ? req.startDate
                        : `${req.startDate} ~ ${req.endDate}`}
                      {req.startTime && req.endTime
                        ? ` · ${req.startTime}~${req.endTime}`
                        : ""}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[var(--hr-ink)] break-words">
                      {req.reason || "-"}
                    </span>
                    <span className="font-bold text-[var(--hr-ink-sub)] whitespace-nowrap shrink-0">
                      차감 {req.deductDays}일
                    </span>
                  </div>

                  {req.approverName || req.approverComment ? (
                    <div className="text-[11px] text-[var(--hr-ink-muted)] flex items-center justify-between gap-2">
                      <span className="truncate">
                        결재자: {req.approverName || "-"}
                        {req.approverComment ? ` · ${req.approverComment}` : ""}
                      </span>
                      {req.decidedAt ? (
                        <span className="whitespace-nowrap shrink-0">
                          {req.decidedAt.slice(0, 10)}
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  {isOwnPending || canApprove ? (
                    <div className="pt-1.5 flex flex-col gap-1.5">
                      {canApprove ? (
                        <HrField label="결재 의견">
                          <input
                            type="text"
                            value={commentById[req.id] ?? ""}
                            onChange={(e) =>
                              setCommentById((prev) => ({
                                ...prev,
                                [req.id]: e.target.value,
                              }))
                            }
                            placeholder="결재 의견 입력"
                            className="hr-input w-full"
                          />
                        </HrField>
                      ) : null}
                      <div className="flex items-center justify-end gap-1.5">
                        {isOwnPending ? (
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => handleCancelRequest(req.id)}
                            className="hr-btn hr-btn-sm"
                          >
                            <span>신청 취소</span>
                          </button>
                        ) : null}
                        {canApprove ? (
                          <>
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => handleDecideRequest(req.id, "APPROVED")}
                              className="hr-btn hr-btn-sm hr-btn-primary"
                            >
                              <span>승인</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => handleDecideRequest(req.id, "REJECTED")}
                              className="hr-btn hr-btn-sm hr-btn-danger"
                            >
                              <X className="w-3 h-3 shrink-0" />
                              <span>반려</span>
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="h-20 shrink-0" aria-hidden="true" />
    </div>
  );
}

"use client";

import React, { useMemo, useState } from "react";
import { X } from "lucide-react";
import type {
  HrApprovalStatus,
  HrBootstrapPayload,
  HrRequestType,
} from "@/lib/hrStandaloneTypes";
import {
  HR_APPROVAL_STATUS_LABELS,
  HR_REQUEST_TYPE_LABELS,
} from "@/lib/hrStandaloneTypes";
import {
  calculateLeaveDeductDays,
  getKstTodayYmd,
} from "@/lib/hrStandaloneDomain";
import { hrApiFetch } from "@/lib/hrClientApi";
import { HrBadge, HrField } from "../shared/HrSharedUi";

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

  const [statusFilter, setStatusFilter] = useState<"ALL" | HrApprovalStatus>("ALL");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [commentById, setCommentById] = useState<Record<number, string>>({});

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
      const res = await hrApiFetch<{ autoApproved?: boolean }>("/api/hr/requests", {
        method: "POST",
        body: JSON.stringify({
          action: "CREATE",
          category: requestType === "GENERAL_DOC" ? "GENERAL" : "ATTENDANCE",
          requestType,
          title: title.trim(),
          startDate,
          endDate,
          startTime: needsTime ? startTime : "",
          endTime: needsTime ? endTime : "",
          deductDays,
          hours: calculatedHours,
          reason: reason.trim(),
        }),
      });
      await onRefresh();
      setReason("");
      onNotify(res.autoApproved ? "셀프결재 완료" : "결재 상신 완료");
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

      <form onSubmit={handleSubmitCreate} className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--hr-border)]">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
            <span>근태·기안 신청서 작성</span>
          </div>
          <HrBadge label={`차감일수 ${deductDays}일`} tone="primary" />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <HrField label="신청유형" required>
            <select
              value={requestType}
              onChange={(e) => handleTypeChange(e.target.value as HrRequestType)}
              className="hr-select w-full"
            >
              {REQUEST_TYPE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {HR_REQUEST_TYPE_LABELS[opt]}
                </option>
              ))}
            </select>
          </HrField>

          <HrField label="차감일수">
            <input
              type="text"
              readOnly
              value={`${deductDays}일${calculatedHours > 0 ? ` · ${calculatedHours}시간` : ""}`}
              className="hr-input w-full font-bold text-[var(--hr-primary)]"
            />
          </HrField>
        </div>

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

        <button
          type="submit"
          disabled={submitting}
          className="hr-btn hr-btn-primary w-full"
        >
          <span>
            {submitting
              ? "처리중"
              : isManagerOrAdmin
              ? "셀프결재 등록"
              : "결재 상신"}
          </span>
        </button>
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
              const canApprove = isManagerOrAdmin && req.status === "PENDING";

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
    </div>
  );
}

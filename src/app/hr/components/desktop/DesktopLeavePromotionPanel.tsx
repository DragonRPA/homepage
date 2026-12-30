"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { CalendarCheck2, CheckCircle2, Download, FileSpreadsheet, Plus, Send, Trash2, Upload, X } from "lucide-react";
import { exportHrRowsToXlsx, hrApiFetch } from "@/lib/hrClientApi";
import {
  downloadAnnualLeaveTemplateXlsx,
  parseAnnualLeaveUploadXlsx,
  type ParsedAnnualLeaveUploadResult,
} from "@/lib/hrAnnualLeaveExcel";
import {
  HR_LEAVE_PLAN_REVIEW_LABELS,
  HR_LEAVE_PROMOTION_STATUS_LABELS,
  type HrLeavePlanEntry,
  type HrLeavePlanReviewStatus,
  type HrLeavePromotionRecord,
  type HrLeavePromotionStatus,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";
import type { HrDesktopViewProps } from "./DesktopAttendanceLedgerView";

const PLAN_TYPE_LABELS: Record<HrLeavePlanEntry["type"], string> = {
  ANNUAL: "연차 (1일)",
  HALF_AM: "오전반차 (0.5일)",
  HALF_PM: "오후반차 (0.5일)",
};

function getDefaultPromoTemplate(year: number, quarter: 1 | 2 | 3) {
  if (quarter === 3) {
    return {
      title: `${year}년 3분기말 잔여연차 사용촉진 및 사용계획서 제출 안내`,
      body: `${year}년 3분기말 기준 미사용 연차 일수를 안내드립니다. 기한 내 잔여연차 사용계획서(사용 예정일)를 입력하여 제출해 주시기 바랍니다.`,
      dueDate: `${year}-10-10`,
      displayStartDate: `${year}-09-25`,
      displayEndDate: `${year}-10-10`,
    };
  }
  return {
    title: `${year}년 ${quarter}분기말 연차사용 현황 및 사용촉진 안내`,
    body: `${year}년 ${quarter}분기말 기준 연차 사용 현황을 안내드립니다. 계획적인 휴가 사용을 위해 잔여 연차를 확인하시고 활용해 주시기 바랍니다.`,
    dueDate: quarter === 1 ? `${year}-04-10` : `${year}-07-10`,
    displayStartDate: quarter === 1 ? `${year}-03-25` : `${year}-06-25`,
    displayEndDate: quarter === 1 ? `${year}-04-10` : `${year}-07-10`,
  };
}

function formatKstShort(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "-";
  return new Date(d.getTime() + 9 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16)
    .replace("T", " ");
}

export function DesktopLeavePromotionPanel({
  data,
  onRefresh,
  onError,
  onNotify,
}: HrDesktopViewProps) {
  const isManagerOrAdmin =
    data.user.roleCode === "ADMIN" || data.user.roleCode === "MANAGER";
  const currentYear = Number(data.yearMonth.slice(0, 4)) || new Date().getFullYear();

  const allPromos = useMemo(() => data.leavePromotions ?? [], [data.leavePromotions]);

  const [yearFilter, setYearFilter] = useState<string>(String(currentYear));
  const [quarterFilter, setQuarterFilter] = useState<string>("ALL");
  const [companyFilter, setCompanyFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | HrLeavePromotionStatus>("ALL");
  const [reviewFilter, setReviewFilter] = useState<"ALL" | HrLeavePlanReviewStatus>("ALL");
  const [keyword, setKeyword] = useState("");
  const [busy, setBusy] = useState(false);
  const [q1Enabled, setQ1Enabled] = useState(true);
  const [q2Enabled, setQ2Enabled] = useState(true);

  useEffect(() => {
    if (!isManagerOrAdmin) return;
    let alive = true;
    hrApiFetch<{
      success: true;
      leavePromoQ1Enabled?: boolean;
      leavePromoQ2Enabled?: boolean;
    }>("/api/hr/settings")
      .then((res) => {
        if (!alive) return;
        if (typeof res.leavePromoQ1Enabled === "boolean") {
          setQ1Enabled(res.leavePromoQ1Enabled);
        }
        if (typeof res.leavePromoQ2Enabled === "boolean") {
          setQ2Enabled(res.leavePromoQ2Enabled);
        }
      })
      .catch(() => {
        // ignore
      });
    return () => {
      alive = false;
    };
  }, [isManagerOrAdmin]);

  const toggleQuarterPolicy = async (quarter: 1 | 2, nextVal: boolean) => {
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/settings", {
        method: "POST",
        body: JSON.stringify(
          quarter === 1
            ? { leavePromoQ1Enabled: nextVal }
            : { leavePromoQ2Enabled: nextVal }
        ),
      });
      if (quarter === 1) setQ1Enabled(nextVal);
      else setQ2Enabled(nextVal);
      onNotify(
        `${quarter}분기말 연차사용 촉진 고지가 ${nextVal ? "사용" : "미사용"}으로 저장되었습니다.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : "고지 설정 저장 실패");
    } finally {
      setBusy(false);
    }
  };

  // 분기말 일괄 발송 모달 상태
  const [sendOpen, setSendOpen] = useState(false);
  const [sendYear, setSendYear] = useState<number>(currentYear);
  const [sendQuarter, setSendQuarter] = useState<1 | 2 | 3>(3);
  const [sendCompanyId, setSendCompanyId] = useState<string>("");
  const [sendDueDate, setSendDueDate] = useState<string>(`${currentYear}-10-10`);
  const [sendDisplayStart, setSendDisplayStart] = useState<string>(`${currentYear}-09-25`);
  const [sendDisplayEnd, setSendDisplayEnd] = useState<string>(`${currentYear}-10-10`);
  const [sendTitle, setSendTitle] = useState<string>(
    getDefaultPromoTemplate(currentYear, 3).title
  );
  const [sendBody, setSendBody] = useState<string>(
    getDefaultPromoTemplate(currentYear, 3).body
  );
  const [includeZero, setIncludeZero] = useState(false);

  // 노출 기간 변경·내리기 모달 상태
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [periodYear, setPeriodYear] = useState<number>(currentYear);
  const [periodQuarter, setPeriodQuarter] = useState<1 | 2 | 3>(3);
  const [periodStart, setPeriodStart] = useState<string>("");
  const [periodEnd, setPeriodEnd] = useState<string>("");

  // 상세 / 사용계획서 입력 및 인사담당자 검토 모달 상태
  const [activePromo, setActivePromo] = useState<HrLeavePromotionRecord | null>(null);
  const [draftItems, setDraftItems] = useState<HrLeavePlanEntry[]>([]);
  const [draftNote, setDraftNote] = useState("");
  const [newPlanDate, setNewPlanDate] = useState(`${currentYear}-10-15`);
  const [newPlanType, setNewPlanType] = useState<HrLeavePlanEntry["type"]>("ANNUAL");
  const [reviewComment, setReviewComment] = useState("");

  // 회계연도 기준 전 임직원 연차 일괄 업데이트 모달 상태
  const [bulkLeaveOpen, setBulkLeaveOpen] = useState(false);
  const [bulkTargetYear, setBulkTargetYear] = useState<number>(currentYear + 1);
  const [bulkCompanyId, setBulkCompanyId] = useState<string>("");
  const [bulkFileName, setBulkFileName] = useState("");
  const [bulkParsed, setBulkParsed] = useState<ParsedAnnualLeaveUploadResult | null>(null);
  const [bulkParsing, setBulkParsing] = useState(false);
  const bulkFileRef = useRef<HTMLInputElement | null>(null);

  const yearOptions = useMemo(() => {
    const set = new Set<number>([currentYear, currentYear - 1, currentYear + 1]);
    for (const p of allPromos) set.add(p.promoYear);
    return Array.from(set).sort((a, b) => b - a);
  }, [allPromos, currentYear]);

  const filteredPromos = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return allPromos.filter((p) => {
      if (yearFilter !== "ALL" && String(p.promoYear) !== yearFilter) return false;
      if (quarterFilter !== "ALL" && String(p.quarter) !== quarterFilter) return false;
      if (companyFilter !== "ALL" && String(p.companyId ?? "") !== companyFilter) {
        return false;
      }
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (reviewFilter !== "ALL") {
        if (!p.planRequired || p.reviewStatus !== reviewFilter) return false;
      }
      if (kw) {
        const hay = `${p.employeeNo} ${p.employeeName} ${p.departmentName} ${p.companyName}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [allPromos, yearFilter, quarterFilter, companyFilter, statusFilter, reviewFilter, keyword]);

  const auditCounts = useMemo(() => {
    const total = filteredPromos.length;
    let done = 0;
    let pending = 0;
    for (const p of filteredPromos) {
      const isDone = p.planRequired
        ? p.status === "PLAN_SUBMITTED"
        : p.status === "ACKNOWLEDGED" || p.status === "PLAN_SUBMITTED";
      if (isDone) done += 1;
      else pending += 1;
    }
    return { total, done, pending };
  }, [filteredPromos]);

  const openBulkLeaveModal = () => {
    const nextFiscalYear =
      Number(data.yearMonth.slice(5, 7)) >= 10 ? currentYear + 1 : currentYear;
    setBulkTargetYear(nextFiscalYear);
    setBulkCompanyId("");
    setBulkFileName("");
    setBulkParsed(null);
    if (bulkFileRef.current) bulkFileRef.current.value = "";
    setBulkLeaveOpen(true);
  };

  const handleDownloadLeaveTemplate = async () => {
    setBusy(true);
    try {
      const targetEmps = bulkCompanyId
        ? data.employeeCards.filter((e) => String(e.companyId ?? "") === bulkCompanyId)
        : data.employeeCards;
      const compName = bulkCompanyId
        ? data.companies.find((c) => String(c.id) === bulkCompanyId)?.name || ""
        : "전사";
      const count = await downloadAnnualLeaveTemplateXlsx({
        targetYear: bulkTargetYear,
        employees: targetEmps,
        companyLabel: compName,
      });
      onNotify(`${bulkTargetYear}년 연차 업데이트 양식(${count}명)을 내려받았습니다.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "양식 생성에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleBulkLeaveFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBulkParsing(true);
    try {
      const parsed = await parseAnnualLeaveUploadXlsx(file, data.employeeCards);
      setBulkFileName(file.name);
      setBulkParsed(parsed);
    } catch (err) {
      setBulkFileName("");
      setBulkParsed(null);
      onError(err instanceof Error ? err.message : "엑셀 파일 읽기에 실패했습니다.");
    } finally {
      setBulkParsing(false);
      e.target.value = "";
    }
  };

  const handleApplyBulkLeave = async () => {
    if (!bulkParsed || bulkParsed.updates.length === 0) {
      onError("반영할 연차 변경 데이터가 없습니다.");
      return;
    }
    if (bulkParsed.invalid.length > 0) {
      onError("오류가 있는 행을 수정한 뒤 다시 업로드하십시오.");
      return;
    }
    if (
      !window.confirm(
        `${bulkTargetYear}년 기준 ${bulkParsed.updates.length}명의 부여 연차를 일괄 업데이트합니다.`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await hrApiFetch<{
        success: true;
        updatedCount: number;
        notFoundEmployeeNos: string[];
      }>("/api/hr/organization", {
        method: "POST",
        body: JSON.stringify({
          action: "BULK_UPDATE_ANNUAL_LEAVE",
          targetYear: bulkTargetYear,
          items: bulkParsed.updates.map((u) => ({
            employeeNo: u.employeeNo,
            annualLeaveGranted: u.nextDays,
          })),
        }),
      });
      setBulkLeaveOpen(false);
      onNotify(`임직원 ${res.updatedCount}명의 부여 연차가 일괄 업데이트되었습니다.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "연차 일괄 업데이트에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const openSendModal = () => {
    const tpl = getDefaultPromoTemplate(currentYear, 3);
    setSendYear(currentYear);
    setSendQuarter(3);
    setSendCompanyId("");
    setSendDueDate(tpl.dueDate);
    setSendDisplayStart(tpl.displayStartDate);
    setSendDisplayEnd(tpl.displayEndDate);
    setSendTitle(tpl.title);
    setSendBody(tpl.body);
    setIncludeZero(false);
    setSendOpen(true);
  };

  const openPeriodModal = () => {
    const first = filteredPromos[0] ?? allPromos[0] ?? null;
    const y = first ? first.promoYear : currentYear;
    const q = first ? first.quarter : 3;
    setPeriodYear(y);
    setPeriodQuarter(q);
    setPeriodStart(first?.displayStartDate || "");
    setPeriodEnd(first?.displayEndDate || "");
    setPeriodModalOpen(true);
  };

  const handleSaveDisplayPeriod = async (clear: boolean) => {
    setBusy(true);
    try {
      const nextStart = clear ? "" : periodStart.trim();
      const nextEnd = clear ? "" : periodEnd.trim();
      const res = await hrApiFetch<{ success: true; updatedCount: number }>(
        "/api/hr/leave-promotions",
        {
          method: "POST",
          body: JSON.stringify({
            action: "UPDATE_DISPLAY_PERIOD",
            promoYear: periodYear,
            quarter: periodQuarter,
            displayStartDate: nextStart,
            displayEndDate: nextEnd,
          }),
        }
      );
      setPeriodModalOpen(false);
      onNotify(
        clear
          ? `${periodYear}년 ${periodQuarter}분기말 연차촉진 안내를 비노출 처리했습니다 (${res.updatedCount}건).`
          : `${periodYear}년 ${periodQuarter}분기말 안내 노출 기간이 ${nextStart} ~ ${nextEnd}로 저장되었습니다 (${res.updatedCount}건).`
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "노출 기간 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const applyTemplateFor = (year: number, q: 1 | 2 | 3) => {
    const tpl = getDefaultPromoTemplate(year, q);
    setSendDueDate(tpl.dueDate);
    setSendDisplayStart(tpl.displayStartDate);
    setSendDisplayEnd(tpl.displayEndDate);
    setSendTitle(tpl.title);
    setSendBody(tpl.body);
  };

  const handleSendBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await hrApiFetch<{
        success: true;
        sentCount: number;
        skippedZero: number;
      }>("/api/hr/leave-promotions", {
        method: "POST",
        body: JSON.stringify({
          action: "SEND_BATCH",
          promoYear: sendYear,
          quarter: sendQuarter,
          companyId: sendCompanyId ? Number(sendCompanyId) : null,
          dueDate: sendDueDate,
          displayStartDate: sendDisplayStart,
          displayEndDate: sendDisplayEnd,
          noticeTitle: sendTitle.trim(),
          noticeBody: sendBody.trim(),
          includeZeroRemaining: includeZero,
        }),
      });
      setSendOpen(false);
      setYearFilter(String(sendYear));
      setQuarterFilter(String(sendQuarter));
      onNotify(
        `${sendYear}년 ${sendQuarter}분기말 연차촉진 사내공지 등록 및 ${res.sentCount}명 발송 완료${
          res.skippedZero > 0 ? ` (잔여 0일 ${res.skippedZero}명 제외)` : ""
        }`
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "연차촉진 발송에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleAcknowledge = async (promo: HrLeavePromotionRecord) => {
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/leave-promotions", {
        method: "POST",
        body: JSON.stringify({ action: "ACKNOWLEDGE", id: promo.id }),
      });
      onNotify("연차사용 촉진 안내 열람 확인이 기록되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "열람 확인 처리에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const openDetailModal = (promo: HrLeavePromotionRecord) => {
    setActivePromo(promo);
    setDraftItems(promo.planItems.map((i) => ({ ...i })));
    setDraftNote(promo.planNote || "");
    setReviewComment(promo.reviewComment || "");
    setNewPlanDate(`${promo.promoYear}-12-26`);
    setNewPlanType("ANNUAL");
  };

  const handleReviewPlan = async (
    decision: "APPROVED" | "REVISION_REQUIRED"
  ) => {
    if (!activePromo) return;
    if (decision === "REVISION_REQUIRED" && !reviewComment.trim()) {
      onError("보완 요청 시 검토 의견을 입력하십시오.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/leave-promotions", {
        method: "POST",
        body: JSON.stringify({
          action: "REVIEW_PLAN",
          id: activePromo.id,
          reviewStatus: decision,
          reviewComment: reviewComment.trim(),
        }),
      });
      setActivePromo(null);
      onNotify(
        decision === "APPROVED"
          ? "연차사용계획서 검토가 완료되었습니다."
          : "연차사용계획서 보완 요청이 전달되었습니다."
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "계획서 검토 처리에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const draftPlannedDays = useMemo(
    () =>
      Math.round(draftItems.reduce((sum, item) => sum + item.days, 0) * 10) / 10,
    [draftItems]
  );

  const handleAddDraftItem = () => {
    if (!newPlanDate) {
      onError("사용 예정일을 선택하십시오.");
      return;
    }
    const days = newPlanType === "ANNUAL" ? 1 : 0.5;
    setDraftItems((prev) =>
      [...prev, { date: newPlanDate, type: newPlanType, days }].sort((a, b) =>
        a.date.localeCompare(b.date)
      )
    );
  };

  const handleRemoveDraftItem = (idx: number) => {
    setDraftItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmitPlan = async () => {
    if (!activePromo) return;
    if (draftItems.length === 0) {
      onError("연차 사용 예정일을 1건 이상 추가하십시오.");
      return;
    }
    if (draftPlannedDays > activePromo.remainingDays + 0.01) {
      onError(
        `계획 합계(${draftPlannedDays}일)가 잔여 연차(${activePromo.remainingDays}일)를 초과했습니다.`
      );
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/leave-promotions", {
        method: "POST",
        body: JSON.stringify({
          action: "SUBMIT_PLAN",
          id: activePromo.id,
          planItems: draftItems,
          planNote: draftNote.trim(),
        }),
      });
      setActivePromo(null);
      onNotify("잔여연차 사용계획서가 제출되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "사용계획서 제출에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleExportExcel = () => {
    const rows = filteredPromos.map((p) => {
      const rate =
        p.grantedDays > 0 ? Math.round((p.usedDays / p.grantedDays) * 100) : 0;
      return {
        연도: p.promoYear,
        분기: `${p.quarter}분기말`,
        회사: p.companyName || "-",
        사번: p.employeeNo,
        성명: p.employeeName,
        부서: p.departmentName,
        부여연차: p.grantedDays,
        사용연차: p.usedDays,
        잔여연차: p.remainingDays,
        사용률: `${rate}%`,
        구분: p.planRequired ? "촉진+계획서" : "촉진안내",
        상태: HR_LEAVE_PROMOTION_STATUS_LABELS[p.status],
        검토상태: p.planRequired
          ? HR_LEAVE_PLAN_REVIEW_LABELS[p.reviewStatus]
          : "-",
        검토자: p.reviewedByName || "-",
        검토의견: p.reviewComment || "-",
        계획일수: p.plannedDays,
        사용계획일정: p.planItems
          .map((i) => `${i.date}(${PLAN_TYPE_LABELS[i.type]})`)
          .join(", "),
        비고: p.planNote || "-",
        열람시각: formatKstShort(p.acknowledgedAt),
        제출시각: formatKstShort(p.planSubmittedAt),
      };
    });
    exportHrRowsToXlsx(`연차사용촉진_${yearFilter}`, "연차사용촉진", rows);
    onNotify("엑셀 파일이 생성되었습니다.");
  };

  const isOwnActive = Boolean(activePromo && activePromo.employeeId === data.user.id);

  return (
    <div className="flex flex-col gap-3 h-full">
      <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <HrField label="연도">
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="hr-select w-28"
            >
              <option value="ALL">전체</option>
              {yearOptions.map((y) => (
                <option key={y} value={String(y)}>
                  {y}년
                </option>
              ))}
            </select>
          </HrField>

          <HrField label="분기">
            <select
              value={quarterFilter}
              onChange={(e) => setQuarterFilter(e.target.value)}
              className="hr-select w-32"
            >
              <option value="ALL">전체</option>
              <option value="1">1분기말 (3월)</option>
              <option value="2">2분기말 (6월)</option>
              <option value="3">3분기말 (9월)</option>
            </select>
          </HrField>

          {isManagerOrAdmin ? (
            <HrField label="회사">
              <select
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value)}
                className="hr-select w-40"
              >
                <option value="ALL">전체</option>
                {data.companies.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </HrField>
          ) : null}

          <HrField label="진행상태">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | HrLeavePromotionStatus)
              }
              className="hr-select w-32"
            >
              <option value="ALL">전체</option>
              <option value="SENT">발송완료</option>
              <option value="ACKNOWLEDGED">열람확인</option>
              <option value="PLAN_SUBMITTED">계획서제출</option>
            </select>
          </HrField>

          <HrField label="검토상태">
            <select
              value={reviewFilter}
              onChange={(e) =>
                setReviewFilter(e.target.value as "ALL" | HrLeavePlanReviewStatus)
              }
              className="hr-select w-32"
            >
              <option value="ALL">전체</option>
              <option value="PENDING">검토대기</option>
              <option value="APPROVED">검토완료</option>
              <option value="REVISION_REQUIRED">보완요청</option>
            </select>
          </HrField>

          <HrField label="검색">
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              className="hr-input w-40"
            />
          </HrField>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isManagerOrAdmin ? (
            <button
              type="button"
              onClick={openBulkLeaveModal}
              className="hr-btn whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>연차 일괄 업데이트</span>
            </button>
          ) : null}
          {isManagerOrAdmin ? (
            <button
              type="button"
              onClick={openPeriodModal}
              className="hr-btn whitespace-nowrap"
            >
              <CalendarCheck2 className="w-3.5 h-3.5" />
              <span>노출 기간 설정</span>
            </button>
          ) : null}
          {isManagerOrAdmin ? (
            <button
              type="button"
              onClick={openSendModal}
              className="hr-btn hr-btn-primary whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>분기말 촉진 일괄 발송</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={handleExportExcel}
            className="hr-btn whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>엑셀 내보내기</span>
          </button>
        </div>
      </div>

      {isManagerOrAdmin ? (
        <div className="hr-subbar px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-bold text-[var(--hr-ink)] whitespace-nowrap">
              분기별 고지 정책 (사내공지 게시판 등록)
            </span>
            <label className="flex items-center gap-1.5 whitespace-nowrap">
              <input
                type="checkbox"
                disabled={busy}
                checked={q1Enabled}
                onChange={(e) => void toggleQuarterPolicy(1, e.target.checked)}
              />
              <span>1분기말 고지 (선택)</span>
            </label>
            <label className="flex items-center gap-1.5 whitespace-nowrap">
              <input
                type="checkbox"
                disabled={busy}
                checked={q2Enabled}
                onChange={(e) => void toggleQuarterPolicy(2, e.target.checked)}
              />
              <span>2분기말 고지 (선택)</span>
            </label>
            <span className="inline-flex items-center gap-1 font-bold text-[var(--hr-primary)] whitespace-nowrap">
              3분기말 고지 + 잔여연차 사용계획서 (필수)
            </span>
          </div>
        </div>
      ) : null}

      <div className="hr-grid-wrap flex-1 min-h-[380px]">
        <table className="hr-grid">
          <thead>
            <tr>
              <th className="whitespace-nowrap">조치</th>
              <th className="whitespace-nowrap">분기</th>
              <th className="whitespace-nowrap">회사</th>
              <th className="whitespace-nowrap">사번</th>
              <th className="whitespace-nowrap">성명</th>
              <th className="whitespace-nowrap">부서</th>
              <th className="whitespace-nowrap">부여</th>
              <th className="whitespace-nowrap">사용</th>
              <th className="whitespace-nowrap">잔여</th>
              <th className="whitespace-nowrap">사용률</th>
              <th className="whitespace-nowrap">구분</th>
              <th className="whitespace-nowrap">상태</th>
              <th className="whitespace-nowrap">검토상태</th>
              <th className="whitespace-nowrap">계획일수</th>
              <th className="whitespace-nowrap">기한</th>
              <th className="whitespace-nowrap">확인·제출시각</th>
            </tr>
          </thead>
          <tbody>
            {filteredPromos.length === 0 ? (
              <tr>
                <td
                  colSpan={16}
                  className="text-center text-[var(--hr-ink-muted)] whitespace-nowrap"
                >
                  발송된 연차사용 촉진 이력이 없습니다.
                </td>
              </tr>
            ) : (
              filteredPromos.map((p) => {
                const rate =
                  p.grantedDays > 0
                    ? Math.round((p.usedDays / p.grantedDays) * 100)
                    : 0;
                const isOwn = p.employeeId === data.user.id;
                const tone =
                  p.status === "PLAN_SUBMITTED"
                    ? "accent"
                    : p.status === "ACKNOWLEDGED"
                    ? p.planRequired
                      ? "alert"
                      : "accent"
                    : "alert";
                return (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {isOwn && !p.planRequired && p.status === "SENT" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleAcknowledge(p)}
                            className="hr-btn hr-btn-primary hr-btn-sm whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>열람 확인</span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => openDetailModal(p)}
                          className={`hr-btn hr-btn-sm whitespace-nowrap ${
                            isOwn && p.planRequired && p.status !== "PLAN_SUBMITTED"
                              ? "hr-btn-primary"
                              : ""
                          }`}
                        >
                          <CalendarCheck2 className="w-3 h-3" />
                          <span>
                            {isOwn && p.planRequired
                              ? p.status === "PLAN_SUBMITTED"
                                ? "계획서 수정"
                                : "계획서 입력"
                              : isManagerOrAdmin && p.planRequired && p.planItems.length > 0
                              ? "계획서 검토"
                              : "상세"}
                          </span>
                        </button>
                      </div>
                    </td>
                    <td className="whitespace-nowrap font-bold">
                      {p.promoYear}년 {p.quarter}분기말
                    </td>
                    <td className="whitespace-nowrap">{p.companyName || "-"}</td>
                    <td className="whitespace-nowrap font-mono">{p.employeeNo}</td>
                    <td className="whitespace-nowrap font-bold">{p.employeeName}</td>
                    <td className="whitespace-nowrap">{p.departmentName}</td>
                    <td className="whitespace-nowrap font-mono">{p.grantedDays}일</td>
                    <td className="whitespace-nowrap font-mono">{p.usedDays}일</td>
                    <td className="whitespace-nowrap font-mono font-bold text-[var(--hr-primary)]">
                      {p.remainingDays}일
                    </td>
                    <td className="whitespace-nowrap font-mono">{rate}%</td>
                    <td className="whitespace-nowrap">
                      <HrBadge
                        label={p.planRequired ? "촉진+계획서" : "촉진안내"}
                        tone={p.planRequired ? "accent" : "neutral"}
                      />
                    </td>
                    <td className="whitespace-nowrap">
                      <HrBadge
                        label={HR_LEAVE_PROMOTION_STATUS_LABELS[p.status]}
                        tone={tone}
                      />
                    </td>
                    <td className="whitespace-nowrap">
                      {p.planRequired ? (
                        <HrBadge
                          label={HR_LEAVE_PLAN_REVIEW_LABELS[p.reviewStatus]}
                          tone={
                            p.reviewStatus === "APPROVED"
                              ? "accent"
                              : p.reviewStatus === "REVISION_REQUIRED"
                              ? "alert"
                              : "neutral"
                          }
                        />
                      ) : (
                        <span className="text-[var(--hr-ink-muted)]">-</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap font-mono">
                      {p.planRequired ? `${p.plannedDays}일` : "-"}
                    </td>
                    <td className="whitespace-nowrap font-mono">{p.dueDate || "-"}</td>
                    <td className="whitespace-nowrap font-mono">
                      {formatKstShort(p.planSubmittedAt || p.acknowledgedAt)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="hr-audit-bar">
        <div className="whitespace-nowrap">
          발송대상 {auditCounts.total}명 = 완료(확인·제출) {auditCounts.done}명 +
          미완료 {auditCounts.pending}명
        </div>
      </div>

      {/* 회계연도 기준 전 임직원 연차 일괄 업데이트(엑셀) 모달 */}
      {bulkLeaveOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <div className="hr-panel w-full max-w-4xl p-4 flex flex-col gap-3.5">
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                회계연도 연차 일괄 업데이트 (엑셀)
              </span>
              <button
                type="button"
                onClick={() => setBulkLeaveOpen(false)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="hr-subbar p-2.5 text-xs text-[var(--hr-ink-sub)] leading-relaxed">
              회계연도(1월 1일) 기준으로 사용연차는 자동 초기화됩니다. 아래 양식을 내려받아{" "}
              <strong>입사연도·법정참고연차</strong>를 참고해 <strong>부여연차</strong> 열만 입력 후 업로드하십시오.
              (빈 칸으로 둔 임직원은 기존 값 유지)
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <HrField label="적용 회계연도">
                <input
                  type="number"
                  min={2020}
                  max={2100}
                  value={bulkTargetYear}
                  onChange={(e) =>
                    setBulkTargetYear(Number(e.target.value) || currentYear + 1)
                  }
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="양식 대상 회사">
                <select
                  value={bulkCompanyId}
                  onChange={(e) => setBulkCompanyId(e.target.value)}
                  className="hr-select w-full"
                >
                  <option value="">전사 (본사·자회사 전체)</option>
                  {data.companies.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </HrField>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDownloadLeaveTemplate()}
                className="hr-btn whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>업데이트 양식 내려받기</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                ref={bulkFileRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={(e) => void handleBulkLeaveFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={bulkParsing}
                onClick={() => bulkFileRef.current?.click()}
                className="hr-btn hr-btn-primary whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{bulkParsing ? "읽는 중" : "작성 엑셀 업로드"}</span>
              </button>
              <span className="text-xs text-[var(--hr-ink-muted)] truncate">
                {bulkFileName || "선택된 파일 없음"}
              </span>
            </div>

            {bulkParsed ? (
              <div className="flex flex-col gap-2">
                <div className="hr-subbar px-3 py-2 flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-bold text-[var(--hr-primary)]">
                    변경 예정 {bulkParsed.updates.length}명
                  </span>
                  <span>미입력(유지) {bulkParsed.skippedBlank}명</span>
                  {bulkParsed.unmatched.length > 0 ? (
                    <span className="text-[var(--hr-danger)] font-bold">
                      미매칭 사번 {bulkParsed.unmatched.length}건 ({bulkParsed.unmatched.slice(0, 5).join(", ")})
                    </span>
                  ) : null}
                  {bulkParsed.invalid.length > 0 ? (
                    <span className="text-[var(--hr-danger)] font-bold">
                      오류 값 {bulkParsed.invalid.length}건 ({bulkParsed.invalid.slice(0, 3).join(", ")})
                    </span>
                  ) : null}
                </div>

                <div className="hr-grid-wrap max-h-64 overflow-auto">
                  <table className="hr-grid">
                    <thead>
                      <tr>
                        <th className="whitespace-nowrap">사번</th>
                        <th className="whitespace-nowrap">회사</th>
                        <th className="whitespace-nowrap">부서</th>
                        <th className="whitespace-nowrap">성명</th>
                        <th className="whitespace-nowrap">입사연도</th>
                        <th className="whitespace-nowrap">기존 연차</th>
                        <th className="whitespace-nowrap">변경 연차</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bulkParsed.updates.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="text-center text-[var(--hr-ink-muted)]">
                            부여연차 열에 입력된 변경 대상이 없습니다.
                          </td>
                        </tr>
                      ) : (
                        bulkParsed.updates.map((u) => (
                          <tr key={u.employeeNo}>
                            <td className="font-mono whitespace-nowrap">{u.employeeNo}</td>
                            <td className="whitespace-nowrap">{u.companyName}</td>
                            <td className="whitespace-nowrap">{u.departmentName}</td>
                            <td className="font-bold whitespace-nowrap">{u.name}</td>
                            <td className="font-mono whitespace-nowrap">{u.hireYear}</td>
                            <td className="font-mono whitespace-nowrap">{u.prevDays}일</td>
                            <td className="font-mono font-bold text-[var(--hr-primary)] whitespace-nowrap">
                              {u.nextDays}일
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hr-border)]">
              <button
                type="button"
                onClick={() => setBulkLeaveOpen(false)}
                className="hr-btn"
              >
                취소
              </button>
              <button
                type="button"
                disabled={
                  busy ||
                  !bulkParsed ||
                  bulkParsed.updates.length === 0 ||
                  bulkParsed.invalid.length > 0
                }
                onClick={() => void handleApplyBulkLeave()}
                className="hr-btn hr-btn-primary"
              >
                일괄 반영
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 안내 노출 기간 설정·내리기 모달 */}
      {periodModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <div className="hr-panel w-full max-w-md p-4 flex flex-col gap-3.5">
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                연차촉진 안내 노출 기간 설정
              </span>
              <button
                type="button"
                onClick={() => setPeriodModalOpen(false)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <HrField label="대상 연도" required>
                <input
                  type="number"
                  min={2020}
                  max={2100}
                  value={periodYear}
                  onChange={(e) => setPeriodYear(Number(e.target.value) || currentYear)}
                  className="hr-input w-full"
                />
              </HrField>
              <HrField label="대상 분기" required>
                <select
                  value={periodQuarter}
                  onChange={(e) =>
                    setPeriodQuarter(
                      (Number(e.target.value) === 1
                        ? 1
                        : Number(e.target.value) === 2
                        ? 2
                        : 3) as 1 | 2 | 3
                    )
                  }
                  className="hr-select w-full"
                >
                  <option value={1}>1분기말</option>
                  <option value={2}>2분기말</option>
                  <option value={3}>3분기말</option>
                </select>
              </HrField>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <HrField label="노출 시작일">
                <input
                  type="date"
                  value={periodStart}
                  onChange={(e) => setPeriodStart(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>
              <HrField label="노출 종료일">
                <input
                  type="date"
                  value={periodEnd}
                  min={periodStart}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--hr-border)]">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveDisplayPeriod(true)}
                className="hr-btn hr-btn-danger whitespace-nowrap"
              >
                안내 내리기 (비노출)
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPeriodModalOpen(false)}
                  className="hr-btn"
                >
                  취소
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSaveDisplayPeriod(false)}
                  className="hr-btn hr-btn-primary"
                >
                  기간 저장
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* 분기말 연차촉진 일괄 발송 모달 */}
      {sendOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <form
            onSubmit={handleSendBatch}
            className="hr-panel w-full max-w-xl p-4 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                분기말 연차사용 촉진 일괄 발송
              </span>
              <button
                type="button"
                onClick={() => setSendOpen(false)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <HrField label="연도" required>
                <input
                  type="number"
                  min={2020}
                  max={2100}
                  value={sendYear}
                  onChange={(e) => {
                    const y = Number(e.target.value) || currentYear;
                    setSendYear(y);
                    applyTemplateFor(y, sendQuarter);
                  }}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="분기" required>
                <select
                  value={sendQuarter}
                  onChange={(e) => {
                    const q = (Number(e.target.value) === 1
                      ? 1
                      : Number(e.target.value) === 2
                      ? 2
                      : 3) as 1 | 2 | 3;
                    setSendQuarter(q);
                    applyTemplateFor(sendYear, q);
                  }}
                  className="hr-select w-full"
                >
                  <option value={1} disabled={!q1Enabled}>
                    1분기말 (선택 고지{q1Enabled ? "" : " · 미사용"})
                  </option>
                  <option value={2} disabled={!q2Enabled}>
                    2분기말 (선택 고지{q2Enabled ? "" : " · 미사용"})
                  </option>
                  <option value={3}>3분기말 (필수 고지 + 사용계획서)</option>
                </select>
              </HrField>

              <HrField label="확인·제출 기한">
                <input
                  type="date"
                  value={sendDueDate}
                  onChange={(e) => setSendDueDate(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <HrField label="안내 노출 시작일 (모바일 트리거)" required>
                <input
                  type="date"
                  value={sendDisplayStart}
                  onChange={(e) => setSendDisplayStart(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>
              <HrField label="안내 노출 종료일 (모바일 트리거)" required>
                <input
                  type="date"
                  value={sendDisplayEnd}
                  min={sendDisplayStart}
                  onChange={(e) => setSendDisplayEnd(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <HrField label="대상 회사">
                <select
                  value={sendCompanyId}
                  onChange={(e) => setSendCompanyId(e.target.value)}
                  className="hr-select w-full"
                >
                  <option value="">전사 (본사·자회사 전체)</option>
                  {data.companies.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </HrField>
              <div className="flex items-end pb-1.5">
                <label className="flex items-center gap-1.5 text-xs whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={includeZero}
                    onChange={(e) => setIncludeZero(e.target.checked)}
                  />
                  <span>잔여연차 0일 임직원 포함</span>
                </label>
              </div>
            </div>

            <HrField label="안내 제목" required>
              <input
                type="text"
                value={sendTitle}
                onChange={(e) => setSendTitle(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>

            <HrField label="안내 내용" required>
              <textarea
                rows={4}
                value={sendBody}
                onChange={(e) => setSendBody(e.target.value)}
                className="hr-textarea w-full text-xs leading-relaxed"
              />
            </HrField>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hr-border)]">
              <button
                type="button"
                onClick={() => setSendOpen(false)}
                className="hr-btn"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={busy}
                className="hr-btn hr-btn-primary"
              >
                <Send className="w-3.5 h-3.5" />
                <span>일괄 발송</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* 촉진 상세 및 3분기말 잔여연차 사용계획서 입력 모달 */}
      {activePromo ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <div className="hr-panel w-full max-w-2xl p-4 flex flex-col gap-3.5">
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                {activePromo.promoYear}년 {activePromo.quarter}분기말 연차사용 촉진 ·{" "}
                {activePromo.employeeName} ({activePromo.employeeNo})
              </span>
              <button
                type="button"
                onClick={() => setActivePromo(null)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="hr-subbar p-2 flex flex-col gap-0.5">
                <span className="text-[var(--hr-ink-muted)]">부여 연차</span>
                <span className="font-mono font-bold">{activePromo.grantedDays}일</span>
              </div>
              <div className="hr-subbar p-2 flex flex-col gap-0.5">
                <span className="text-[var(--hr-ink-muted)]">사용 연차</span>
                <span className="font-mono font-bold">{activePromo.usedDays}일</span>
              </div>
              <div className="hr-subbar p-2 flex flex-col gap-0.5">
                <span className="text-[var(--hr-ink-muted)]">잔여 연차</span>
                <span className="font-mono font-bold text-[var(--hr-primary)]">
                  {activePromo.remainingDays}일
                </span>
              </div>
            </div>

            <div className="hr-subbar p-3 text-xs leading-relaxed whitespace-pre-line">
              <div className="font-bold mb-1">{activePromo.noticeTitle}</div>
              <div>{activePromo.noticeBody}</div>
            </div>

            {activePromo.planRequired ? (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold whitespace-nowrap">
                    잔여연차 사용계획서 (사용 예정일)
                  </span>
                  <span className="font-mono whitespace-nowrap">
                    잔여 {activePromo.remainingDays}일 = 계획 {draftPlannedDays}일 +
                    미배정{" "}
                    {Math.max(
                      0,
                      Math.round((activePromo.remainingDays - draftPlannedDays) * 10) / 10
                    )}
                    일
                  </span>
                </div>

                {isOwnActive ? (
                  <div className="flex flex-wrap items-end gap-2">
                    <HrField label="사용 예정일">
                      <input
                        type="date"
                        value={newPlanDate}
                        onChange={(e) => setNewPlanDate(e.target.value)}
                        className="hr-input w-40"
                      />
                    </HrField>
                    <HrField label="구분">
                      <select
                        value={newPlanType}
                        onChange={(e) =>
                          setNewPlanType(e.target.value as HrLeavePlanEntry["type"])
                        }
                        className="hr-select w-40"
                      >
                        <option value="ANNUAL">연차 (1일)</option>
                        <option value="HALF_AM">오전반차 (0.5일)</option>
                        <option value="HALF_PM">오후반차 (0.5일)</option>
                      </select>
                    </HrField>
                    <button
                      type="button"
                      onClick={handleAddDraftItem}
                      className="hr-btn whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>일정 추가</span>
                    </button>
                  </div>
                ) : null}

                <div className="hr-grid-wrap max-h-48 overflow-auto">
                  <table className="hr-grid">
                    <thead>
                      <tr>
                        <th className="whitespace-nowrap">예정일</th>
                        <th className="whitespace-nowrap">구분</th>
                        <th className="whitespace-nowrap">일수</th>
                        {isOwnActive ? <th className="whitespace-nowrap">삭제</th> : null}
                      </tr>
                    </thead>
                    <tbody>
                      {draftItems.length === 0 ? (
                        <tr>
                          <td
                            colSpan={isOwnActive ? 4 : 3}
                            className="text-center text-[var(--hr-ink-muted)]"
                          >
                            등록된 사용 예정일이 없습니다.
                          </td>
                        </tr>
                      ) : (
                        draftItems.map((item, idx) => (
                          <tr key={`${item.date}-${item.type}-${idx}`}>
                            <td className="font-mono whitespace-nowrap">{item.date}</td>
                            <td className="whitespace-nowrap">
                              {PLAN_TYPE_LABELS[item.type]}
                            </td>
                            <td className="font-mono whitespace-nowrap">{item.days}일</td>
                            {isOwnActive ? (
                              <td>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveDraftItem(idx)}
                                  className="hr-btn hr-btn-sm"
                                >
                                  <Trash2 className="w-3 h-3 text-[var(--hr-danger)]" />
                                </button>
                              </td>
                            ) : null}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <HrField label="비고">
                  <input
                    type="text"
                    value={draftNote}
                    disabled={!isOwnActive}
                    onChange={(e) => setDraftNote(e.target.value)}
                    className="hr-input w-full"
                  />
                </HrField>

                {isManagerOrAdmin && activePromo.planItems.length > 0 ? (
                  <div className="pt-2 border-t border-[var(--hr-border)] flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold whitespace-nowrap">
                        인사담당자 계획서 검토
                      </span>
                      <HrBadge
                        label={HR_LEAVE_PLAN_REVIEW_LABELS[activePromo.reviewStatus]}
                        tone={
                          activePromo.reviewStatus === "APPROVED"
                            ? "accent"
                            : activePromo.reviewStatus === "REVISION_REQUIRED"
                            ? "alert"
                            : "neutral"
                        }
                      />
                    </div>
                    <HrField label="검토 의견 (보완 요청 시 필수)">
                      <input
                        type="text"
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        className="hr-input w-full"
                      />
                    </HrField>
                    {activePromo.reviewedByName ? (
                      <div className="text-[11px] text-[var(--hr-ink-muted)]">
                        최근 검토: {activePromo.reviewedByName} ·{" "}
                        {formatKstShort(activePromo.reviewedAt)}
                      </div>
                    ) : null}
                  </div>
                ) : activePromo.reviewComment ? (
                  <div className="hr-subbar p-2.5 text-xs">
                    <span className="font-bold">인사담당자 검토 의견:</span>{" "}
                    {activePromo.reviewComment}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hr-border)]">
              <button
                type="button"
                onClick={() => setActivePromo(null)}
                className="hr-btn"
              >
                닫기
              </button>
              {isManagerOrAdmin &&
              activePromo.planRequired &&
              activePromo.planItems.length > 0 ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleReviewPlan("REVISION_REQUIRED")}
                    className="hr-btn hr-btn-danger"
                  >
                    보완 요청
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleReviewPlan("APPROVED")}
                    className="hr-btn hr-btn-success"
                  >
                    검토 완료
                  </button>
                </>
              ) : null}
              {isOwnActive && !activePromo.planRequired && activePromo.status === "SENT" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    void handleAcknowledge(activePromo).then(() => setActivePromo(null));
                  }}
                  className="hr-btn hr-btn-primary"
                >
                  열람 확인
                </button>
              ) : null}
              {isOwnActive && activePromo.planRequired ? (
                <button
                  type="button"
                  disabled={busy || draftItems.length === 0}
                  onClick={() => void handleSubmitPlan()}
                  className="hr-btn hr-btn-primary"
                >
                  사용계획서 제출
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default DesktopLeavePromotionPanel;

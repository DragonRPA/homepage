"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Download,
  History,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Undo2,
  X,
} from "lucide-react";
import { exportHrRowsToXlsx, hrApiFetch } from "@/lib/hrClientApi";
import {
  calculateLeaveDeductDays,
  getKstTodayYmd,
} from "@/lib/hrStandaloneDomain";
import {
  HR_APPROVAL_STATUS_LABELS,
  HR_COMPANY_TYPE_LABELS,
  HR_REQUEST_TYPE_LABELS,
  type HrApprovalStatus,
  type HrRequestType,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";
import type { HrDesktopViewProps } from "./DesktopAttendanceLedgerView";
import { DesktopAnnualLeaveRenewModal } from "./DesktopAnnualLeaveRenewModal";

interface LeaveSummaryRow {
  employeeId: number;
  employeeNo: string;
  name: string;
  companyId: number | null;
  companyName: string;
  departmentName: string;
  positionName: string;
  hireDate: string;
  grantedDays: number;
  usedDays: number;
  pendingDays: number;
  remainingDays: number;
  familyEventDays: number;
  substituteUsedDays: number;
  usageCount: number;
  lastUsedDate: string;
  lastResetAt: string | null;
}

interface LeaveUsageRow {
  id: number;
  employeeId: number;
  employeeNo: string;
  employeeName: string;
  companyName: string;
  departmentName: string;
  requestType: HrRequestType;
  title: string;
  startDate: string;
  endDate: string;
  deductDays: number;
  days?: number;
  status: HrApprovalStatus;
  reason: string;
  approverName: string;
  approverComment: string;
  decidedAt: string | null;
  createdAt: string;
}

interface LeaveResetLogRow {
  id: number;
  employeeId: number;
  employeeNo: string;
  employeeName: string;
  companyName: string;
  departmentName: string;
  targetYear: number;
  actionType: string;
  prevGrantedDays: number;
  newGrantedDays: number;
  clearedUsedDays: number;
  clearedRequestCount: number;
  reason: string;
  actorName: string;
  createdAt: string;
}

const RESET_ACTION_LABELS: Record<string, string> = {
  RESET: "개인 초기화",
  ANNUAL_RENEW: "회계연도 일괄갱신",
  ADJUST_GRANT: "부여일수 조정",
  MANUAL_USE: "사용 수기등록",
  CANCEL_USE: "사용이력 취소",
};

function formatKstShort(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "-";
  return new Date(d.getTime() + 9 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16)
    .replace("T", " ");
}

export function DesktopLeaveHistoryPanel({
  data,
  onRefresh,
  onError,
  onNotify,
}: HrDesktopViewProps) {
  const isManagerOrAdmin =
    data.user.roleCode === "ADMIN" || data.user.roleCode === "MANAGER";

  const defaultYear =
    Number(data.yearMonth.slice(0, 4)) || Number(getKstTodayYmd().slice(0, 4)) || 2026;
  const yearOptions = useMemo(() => {
    const base = defaultYear;
    return [base - 2, base - 1, base, base + 1];
  }, [defaultYear]);

  const [targetYear, setTargetYear] = useState<number>(defaultYear);
  const [companyFilter, setCompanyFilter] = useState<string>("ALL");
  const [deptFilter, setDeptFilter] = useState<string>("ALL");
  const [balanceFilter, setBalanceFilter] = useState<
    "ALL" | "HAS_REMAIN" | "EXHAUSTED" | "UNUSED"
  >("ALL");
  const [keyword, setKeyword] = useState<string>("");

  const [loading, setLoading] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [summaries, setSummaries] = useState<LeaveSummaryRow[]>([]);
  const [usages, setUsages] = useState<LeaveUsageRow[]>([]);
  const [resetLogs, setResetLogs] = useState<LeaveResetLogRow[]>([]);

  const [selectedEmpId, setSelectedEmpId] = useState<number | null>(null);
  const [detailTab, setDetailTab] = useState<"USAGE" | "RESET_LOG">("USAGE");

  // 개인 연차 초기화 모달 상태
  const [resetModalEmp, setResetModalEmp] = useState<LeaveSummaryRow | null>(null);
  const [resetGrantedDays, setResetGrantedDays] = useState<string>("15");
  const [resetClearUsage, setResetClearUsage] = useState<boolean>(false);
  const [resetReason, setResetReason] = useState<string>("");

  // 연차 사용이력 수기 등록 모달 상태
  const [manualModalOpen, setManualModalOpen] = useState<boolean>(false);
  const [renewModalOpen, setRenewModalOpen] = useState<boolean>(false);
  const [manualEmpId, setManualEmpId] = useState<number>(0);
  const [manualType, setManualType] = useState<HrRequestType>("ANNUAL");
  const [manualStartDate, setManualStartDate] = useState<string>(() => getKstTodayYmd());
  const [manualEndDate, setManualEndDate] = useState<string>(() => getKstTodayYmd());
  const [manualReason, setManualReason] = useState<string>("");

  const loadLeaveData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hrApiFetch<{
        success: true;
        year: number;
        summaries: LeaveSummaryRow[];
        usages: LeaveUsageRow[];
        resetLogs: LeaveResetLogRow[];
      }>(`/api/hr/leaves?year=${targetYear}`);
      setSummaries(res.summaries || []);
      setUsages(res.usages || []);
      setResetLogs(res.resetLogs || []);
      setSelectedEmpId((prev) => {
        if (prev && (res.summaries || []).some((s) => s.employeeId === prev)) {
          return prev;
        }
        return res.summaries?.[0]?.employeeId ?? null;
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : "연차 이력 조회에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  }, [targetYear, onError]);

  useEffect(() => {
    void loadLeaveData();
  }, [loadLeaveData]);

  const deptOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of summaries) {
      if (companyFilter !== "ALL" && String(s.companyId || "") !== companyFilter) {
        continue;
      }
      if (s.departmentName) set.add(s.departmentName);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "ko"));
  }, [summaries, companyFilter]);

  const filteredSummaries = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return summaries.filter((s) => {
      if (companyFilter !== "ALL" && String(s.companyId || "") !== companyFilter) {
        return false;
      }
      if (deptFilter !== "ALL" && s.departmentName !== deptFilter) {
        return false;
      }
      if (balanceFilter === "HAS_REMAIN" && s.remainingDays <= 0) return false;
      if (balanceFilter === "EXHAUSTED" && s.remainingDays > 0) return false;
      if (balanceFilter === "UNUSED" && s.usedDays > 0) return false;
      if (q) {
        const hay = `${s.employeeNo} ${s.name} ${s.companyName} ${s.departmentName} ${s.positionName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [summaries, companyFilter, deptFilter, balanceFilter, keyword]);

  const selectedSummary = useMemo(() => {
    if (filteredSummaries.length === 0) return null;
    return (
      filteredSummaries.find((s) => s.employeeId === selectedEmpId) ||
      filteredSummaries[0]
    );
  }, [filteredSummaries, selectedEmpId]);

  const selectedUsages = useMemo(() => {
    if (!selectedSummary) return [];
    return usages.filter((u) => u.employeeId === selectedSummary.employeeId);
  }, [usages, selectedSummary]);

  const selectedResetLogs = useMemo(() => {
    if (!selectedSummary) return [];
    return resetLogs.filter((l) => l.employeeId === selectedSummary.employeeId);
  }, [resetLogs, selectedSummary]);

  const auditTotals = useMemo(() => {
    let granted = 0;
    let used = 0;
    let pending = 0;
    let remaining = 0;
    let familyEvent = 0;
    let substituteUsed = 0;
    for (const s of filteredSummaries) {
      granted += s.grantedDays;
      used += s.usedDays;
      pending += s.pendingDays;
      remaining += s.remainingDays;
      familyEvent += s.familyEventDays || 0;
      substituteUsed += s.substituteUsedDays || 0;
    }
    return {
      count: filteredSummaries.length,
      granted: Math.round(granted * 10) / 10,
      used: Math.round(used * 10) / 10,
      pending: Math.round(pending * 10) / 10,
      remaining: Math.round(remaining * 10) / 10,
      familyEvent: Math.round(familyEvent * 10) / 10,
      substituteUsed: Math.round(substituteUsed * 10) / 10,
    };
  }, [filteredSummaries]);

  const openResetModal = (emp: LeaveSummaryRow) => {
    if (!isManagerOrAdmin) {
      onError("연차 초기화는 인사담당자 또는 관리자 권한이 필요합니다.");
      return;
    }
    setResetModalEmp(emp);
    setResetGrantedDays(String(emp.grantedDays));
    setResetClearUsage(false);
    setResetReason(`${targetYear}년 개인 연차 초기화`);
  };

  const handleConfirmReset = async () => {
    if (!resetModalEmp) return;
    const days = Number(resetGrantedDays);
    if (!Number.isFinite(days) || days < 0 || days > 60) {
      onError("부여 연차 일수는 0일 이상 60일 이하 숫자로 입력하십시오.");
      return;
    }
    if (!resetReason.trim()) {
      onError("초기화 사유를 입력하십시오.");
      return;
    }
    setBusy(true);
    try {
      const res = await hrApiFetch<{
        success: true;
        employeeName: string;
        newGrantedDays: number;
        clearedUsedDays: number;
      }>("/api/hr/leaves", {
        method: "POST",
        body: JSON.stringify({
          action: "RESET_INDIVIDUAL",
          employeeId: resetModalEmp.employeeId,
          targetYear,
          newGrantedDays: days,
          clearUsageHistory: resetClearUsage,
          reason: resetReason.trim(),
        }),
      });
      setResetModalEmp(null);
      onNotify(
        `${res.employeeName} 연차 초기화 완료 (부여 ${res.newGrantedDays}일${
          resetClearUsage ? `, 사용이력 ${res.clearedUsedDays}일 초기화` : ""
        }).`
      );
      await Promise.all([loadLeaveData(), onRefresh()]);
    } catch (err) {
      onError(err instanceof Error ? err.message : "연차 초기화에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const openManualModal = (emp?: LeaveSummaryRow | null) => {
    if (!isManagerOrAdmin) {
      onError("연차 수기등록은 인사담당자 또는 관리자 권한이 필요합니다.");
      return;
    }
    setManualEmpId(emp?.employeeId || selectedSummary?.employeeId || summaries[0]?.employeeId || 0);
    setManualType("ANNUAL");
    const today = getKstTodayYmd();
    setManualStartDate(today);
    setManualEndDate(today);
    setManualReason("");
    setManualModalOpen(true);
  };

  const manualDeductDays = useMemo(
    () => calculateLeaveDeductDays(manualType, manualStartDate, manualEndDate),
    [manualType, manualStartDate, manualEndDate]
  );

  const handleAddManualUsage = async () => {
    if (!manualEmpId) {
      onError("대상 구성원을 선택하십시오.");
      return;
    }
    if (!manualReason.trim()) {
      onError("등록 사유를 입력하십시오.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/leaves", {
        method: "POST",
        body: JSON.stringify({
          action: "ADD_MANUAL_USAGE",
          employeeId: manualEmpId,
          requestType: manualType,
          startDate: manualStartDate,
          endDate: manualType === "ANNUAL" ? manualEndDate : manualStartDate,
          reason: manualReason.trim(),
        }),
      });
      setManualModalOpen(false);
      onNotify("연차 사용이력이 등록되었습니다.");
      await Promise.all([loadLeaveData(), onRefresh()]);
    } catch (err) {
      onError(err instanceof Error ? err.message : "연차 수기등록에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleCancelUsage = async (usage: LeaveUsageRow) => {
    if (!isManagerOrAdmin) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `${usage.employeeName} (${usage.startDate}~${usage.endDate}, ${usage.deductDays}일) 연차 사용이력을 취소하고 잔여 연차를 복원하시겠습니까?`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/leaves", {
        method: "POST",
        body: JSON.stringify({
          action: "CANCEL_USAGE",
          requestId: usage.id,
          reason: "관리자 사용이력 취소·복원",
        }),
      });
      onNotify(`${usage.employeeName} 연차 ${usage.deductDays}일이 복원되었습니다.`);
      await Promise.all([loadLeaveData(), onRefresh()]);
    } catch (err) {
      onError(err instanceof Error ? err.message : "사용이력 취소에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleExportExcel = () => {
    const rows = filteredSummaries.map((s) => ({
      기준연도: targetYear,
      사번: s.employeeNo,
      성명: s.name,
      회사: s.companyName || "-",
      부서: s.departmentName,
      직급: s.positionName || "-",
      입사일: s.hireDate || "-",
      부여연차: s.grantedDays,
      총사용연차: s.usedDays,
      결재대기: s.pendingDays,
      잔여연차: s.remainingDays,
      경조휴가: s.familyEventDays || 0,
      대체휴무사용일수: s.substituteUsedDays || 0,
      사용건수: s.usageCount,
      최근사용일: s.lastUsedDate || "-",
    }));
    exportHrRowsToXlsx(`연차현황_${targetYear}`, "연차현황", rows);
    onNotify("연차 현황 엑셀 파일이 생성되었습니다.");
  };

  return (
    <>
      {/* 1. 좌상단 Scope 필터 + 2. 우상단 작업 버튼 */}
      <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <HrField label="기준연도">
            <select
              value={targetYear}
              onChange={(e) => setTargetYear(Number(e.target.value))}
              className="hr-select w-28"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}년
                </option>
              ))}
            </select>
          </HrField>

          {isManagerOrAdmin ? (
            <>
              <HrField label="회사">
                <select
                  value={companyFilter}
                  onChange={(e) => {
                    setCompanyFilter(e.target.value);
                    setDeptFilter("ALL");
                  }}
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

              <HrField label="부서">
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="hr-select w-36"
                >
                  <option value="ALL">전체</option>
                  {deptOptions.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </HrField>

              <HrField label="잔여상태">
                <select
                  value={balanceFilter}
                  onChange={(e) =>
                    setBalanceFilter(
                      e.target.value as "ALL" | "HAS_REMAIN" | "EXHAUSTED" | "UNUSED"
                    )
                  }
                  className="hr-select w-32"
                >
                  <option value="ALL">전체</option>
                  <option value="HAS_REMAIN">잔여 있음</option>
                  <option value="EXHAUSTED">소진 (0일)</option>
                  <option value="UNUSED">미사용 (0일)</option>
                </select>
              </HrField>

              <HrField label="구성원 검색">
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="사번·성명·부서"
                  className="hr-input w-40"
                />
              </HrField>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isManagerOrAdmin ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => setRenewModalOpen(true)}
                className="hr-btn hr-btn-success whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>연차 일괄갱신</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => openManualModal(selectedSummary)}
                className="hr-btn hr-btn-primary whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>연차 수기등록</span>
              </button>
            </>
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

      {/* 3. 중앙 본문: 좌측 구성원 연차 현황 그리드 + 우측 사용이력·초기화 상세 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 flex-1 min-h-[420px]">
        {/* 좌측: 구성원별 연차 현황 */}
        <div className="xl:col-span-7 hr-grid-wrap">
          <table className="hr-grid">
            <thead>
              <tr>
                <th>조치</th>
                <th>사번</th>
                <th>성명</th>
                <th>회사</th>
                <th>부서</th>
                <th>입사일</th>
                <th className="text-right">부여</th>
                <th className="text-right">총 사용연차</th>
                <th className="text-right">대기</th>
                <th className="text-right">잔여</th>
                <th className="text-right">경조휴가</th>
                <th className="text-right">대체휴무</th>
                <th className="text-right">건수</th>
              </tr>
            </thead>
            <tbody>
              {loading && filteredSummaries.length === 0 ? (
                <tr>
                  <td colSpan={13} className="text-center text-[var(--hr-ink-muted)]">
                    불러오는 중
                  </td>
                </tr>
              ) : filteredSummaries.length === 0 ? (
                <tr>
                  <td colSpan={13} className="text-center text-[var(--hr-ink-muted)]">
                    내용 없음
                  </td>
                </tr>
              ) : (
                filteredSummaries.map((emp) => {
                  const isSelected = selectedSummary?.employeeId === emp.employeeId;
                  return (
                    <tr
                      key={emp.employeeId}
                      onClick={() => setSelectedEmpId(emp.employeeId)}
                      className={`cursor-pointer ${
                        isSelected ? "bg-[var(--hr-accent-soft)]" : ""
                      }`}
                    >
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedEmpId(emp.employeeId)}
                            className={`hr-btn hr-btn-sm ${
                              isSelected ? "hr-btn-primary" : ""
                            }`}
                          >
                            선택
                          </button>
                          {isManagerOrAdmin ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => openResetModal(emp)}
                              className="hr-btn hr-btn-sm whitespace-nowrap"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>초기화</span>
                            </button>
                          ) : null}
                        </div>
                      </td>
                      <td className="font-mono text-[var(--hr-ink-sub)]">
                        {emp.employeeNo}
                      </td>
                      <td className="font-bold">{emp.name}</td>
                      <td>{emp.companyName || "-"}</td>
                      <td>{emp.departmentName}</td>
                      <td className="font-mono text-[var(--hr-ink-sub)]">
                        {emp.hireDate || "-"}
                      </td>
                      <td className="text-right font-mono">{emp.grantedDays}일</td>
                      <td className="text-right font-mono font-bold">{emp.usedDays}일</td>
                      <td className="text-right font-mono text-[var(--hr-ink-muted)]">
                        {emp.pendingDays > 0 ? `${emp.pendingDays}일` : "-"}
                      </td>
                      <td className="text-right font-mono font-bold text-[var(--hr-accent)]">
                        {emp.remainingDays}일
                      </td>
                      <td className="text-right font-mono">
                        {emp.familyEventDays > 0 ? `${emp.familyEventDays}일` : "-"}
                      </td>
                      <td className="text-right font-mono">
                        {emp.substituteUsedDays > 0 ? `${emp.substituteUsedDays}일` : "-"}
                      </td>
                      <td className="text-right font-mono">{emp.usageCount}건</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 우측: 선택 구성원 연차 사용이력 + 초기화 이력 */}
        <div className="xl:col-span-5 hr-panel p-3 flex flex-col gap-3 min-h-[420px]">
          {!selectedSummary ? (
            <div className="flex-1 flex items-center justify-center text-xs text-[var(--hr-ink-muted)]">
              구성원을 선택하십시오.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--hr-border)]">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[var(--hr-ink)] truncate">
                    {selectedSummary.name} ({selectedSummary.employeeNo})
                  </div>
                  <div className="text-xs text-[var(--hr-ink-muted)] truncate">
                    {selectedSummary.companyName} · {selectedSummary.departmentName} ·{" "}
                    {selectedSummary.positionName || "-"}
                  </div>
                </div>
                {isManagerOrAdmin ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openResetModal(selectedSummary)}
                      className="hr-btn hr-btn-sm hr-btn-primary whitespace-nowrap"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>개인 연차 초기화</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openManualModal(selectedSummary)}
                      className="hr-btn hr-btn-sm whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" />
                      <span>수기등록</span>
                    </button>
                  </div>
                ) : null}
              </div>

              {/* 6지표 요약 */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                <div className="px-2.5 py-2 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-subtle)]">
                  <div className="text-[11px] text-[var(--hr-ink-muted)] whitespace-nowrap">부여</div>
                  <div className="text-sm font-bold font-mono">
                    {selectedSummary.grantedDays}일
                  </div>
                </div>
                <div className="px-2.5 py-2 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-subtle)]">
                  <div className="text-[11px] text-[var(--hr-ink-muted)] whitespace-nowrap">총 사용연차</div>
                  <div className="text-sm font-bold font-mono">
                    {selectedSummary.usedDays}일
                  </div>
                </div>
                <div className="px-2.5 py-2 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-subtle)]">
                  <div className="text-[11px] text-[var(--hr-ink-muted)] whitespace-nowrap">대기</div>
                  <div className="text-sm font-bold font-mono">
                    {selectedSummary.pendingDays}일
                  </div>
                </div>
                <div className="px-2.5 py-2 rounded border border-[var(--hr-accent)] bg-[var(--hr-accent-soft)]">
                  <div className="text-[11px] text-[var(--hr-accent)] whitespace-nowrap">잔여</div>
                  <div className="text-sm font-bold font-mono text-[var(--hr-accent)]">
                    {selectedSummary.remainingDays}일
                  </div>
                </div>
                <div className="px-2.5 py-2 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-subtle)]">
                  <div className="text-[11px] text-[var(--hr-ink-muted)] whitespace-nowrap">경조휴가</div>
                  <div className="text-sm font-bold font-mono">
                    {selectedSummary.familyEventDays || 0}일
                  </div>
                </div>
                <div className="px-2.5 py-2 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-subtle)]">
                  <div className="text-[11px] text-[var(--hr-ink-muted)] whitespace-nowrap">대체휴무</div>
                  <div className="text-sm font-bold font-mono">
                    {selectedSummary.substituteUsedDays || 0}일
                  </div>
                </div>
              </div>

              {/* 상세 탭 전환 */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDetailTab("USAGE")}
                  className={`hr-btn hr-btn-sm whitespace-nowrap ${
                    detailTab === "USAGE" ? "hr-btn-primary" : ""
                  }`}
                >
                  <CalendarDays className="w-3 h-3" />
                  <span>연차 사용이력 ({selectedUsages.length}건)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab("RESET_LOG")}
                  className={`hr-btn hr-btn-sm whitespace-nowrap ${
                    detailTab === "RESET_LOG" ? "hr-btn-primary" : ""
                  }`}
                >
                  <History className="w-3 h-3" />
                  <span>초기화·조정 이력 ({selectedResetLogs.length}건)</span>
                </button>
              </div>

              {/* 상세 목록 */}
              <div className="hr-grid-wrap flex-1 min-h-[220px]">
                {detailTab === "USAGE" ? (
                  <table className="hr-grid">
                    <thead>
                      <tr>
                        {isManagerOrAdmin ? <th>조치</th> : null}
                        <th>상태</th>
                        <th>유형</th>
                        <th>사용기간</th>
                        <th className="text-right">차감</th>
                        <th>사유·비고</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedUsages.length === 0 ? (
                        <tr>
                          <td
                            colSpan={isManagerOrAdmin ? 6 : 5}
                            className="text-center text-[var(--hr-ink-muted)]"
                          >
                            {targetYear}년 연차 사용이력 없음
                          </td>
                        </tr>
                      ) : (
                        selectedUsages.map((u) => (
                          <tr key={u.id}>
                            {isManagerOrAdmin ? (
                              <td>
                                {u.status === "APPROVED" ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleCancelUsage(u)}
                                    className="hr-btn hr-btn-sm whitespace-nowrap"
                                  >
                                    <Undo2 className="w-3 h-3" />
                                    <span>취소·복원</span>
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-[var(--hr-ink-muted)]">
                                    -
                                  </span>
                                )}
                              </td>
                            ) : null}
                            <td>
                              <HrBadge
                                label={HR_APPROVAL_STATUS_LABELS[u.status]}
                                tone={
                                  u.status === "APPROVED"
                                    ? "accent"
                                    : u.status === "REJECTED"
                                    ? "neutral"
                                    : "alert"
                                }
                              />
                            </td>
                            <td>{HR_REQUEST_TYPE_LABELS[u.requestType]}</td>
                            <td className="font-mono">
                              {u.startDate === u.endDate
                                ? u.startDate
                                : `${u.startDate}~${u.endDate}`}
                            </td>
                            <td className="text-right font-mono font-bold">
                              {u.days ?? u.deductDays}일
                            </td>
                            <td className="max-w-[180px] truncate" title={`${u.reason}${u.approverComment ? ` (${u.approverComment})` : ""}`}>
                              {u.reason}
                              {u.approverComment ? ` · ${u.approverComment}` : ""}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="hr-grid">
                    <thead>
                      <tr>
                        <th>처리시각</th>
                        <th>구분</th>
                        <th>변경내용</th>
                        <th>처리자</th>
                        <th>사유</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedResetLogs.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="text-center text-[var(--hr-ink-muted)]"
                          >
                            {targetYear}년 초기화·조정 이력 없음
                          </td>
                        </tr>
                      ) : (
                        selectedResetLogs.map((log) => (
                          <tr key={log.id}>
                            <td className="font-mono text-[var(--hr-ink-sub)]">
                              {formatKstShort(log.createdAt)}
                            </td>
                            <td>
                              <HrBadge
                                label={RESET_ACTION_LABELS[log.actionType] || log.actionType}
                                tone={log.actionType === "RESET" ? "alert" : "neutral"}
                              />
                            </td>
                            <td className="font-mono">
                              {log.actionType === "RESET" ||
                              log.actionType === "ANNUAL_RENEW"
                                ? `${log.prevGrantedDays}→${log.newGrantedDays}일${
                                    log.clearedUsedDays > 0
                                      ? ` (사용 ${log.clearedUsedDays}일 초기화)`
                                      : ""
                                  }`
                                : `${log.clearedUsedDays}일`}
                            </td>
                            <td>{log.actorName || "-"}</td>
                            <td className="max-w-[180px] truncate" title={log.reason}>
                              {log.reason}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* 4. 최하단 대차대조 감사 바 */}
      <div className="hr-audit-bar">
        <div className="flex flex-wrap items-center gap-2 whitespace-nowrap">
          <span>
            {targetYear}년 대상 {auditTotals.count}명 | 총 부여 {auditTotals.granted}일 =
            총 사용연차 {auditTotals.used}일 + 총 잔여 {auditTotals.remaining}일 |
            경조휴가 {auditTotals.familyEvent}일 · 대체휴무 사용 {auditTotals.substituteUsed}일
          </span>
          {auditTotals.pending > 0 ? (
            <HrBadge label={`결재대기 ${auditTotals.pending}일`} tone="alert" />
          ) : null}
        </div>
      </div>

      {/* 개인별 연차 초기화 모달 */}
      {resetModalEmp ? (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="hr-panel w-full max-w-md flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--hr-border)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-[var(--hr-accent)]" />
                <span className="text-sm font-bold">개인 연차 초기화</span>
              </div>
              <button
                type="button"
                onClick={() => setResetModalEmp(null)}
                className="hr-btn hr-btn-sm"
                aria-label="닫기"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-4 flex flex-col gap-3">
              <div className="px-3 py-2 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-subtle)] text-xs">
                <div className="font-bold text-[var(--hr-ink)]">
                  {resetModalEmp.name} ({resetModalEmp.employeeNo}) ·{" "}
                  {resetModalEmp.companyName} {resetModalEmp.departmentName}
                </div>
                <div className="mt-1 font-mono text-[var(--hr-ink-sub)]">
                  현재 ({targetYear}년): 부여 {resetModalEmp.grantedDays}일 / 사용{" "}
                  {resetModalEmp.usedDays}일 / 잔여 {resetModalEmp.remainingDays}일
                </div>
              </div>

              <HrField label="초기화 후 부여연차 (일)">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="60"
                  value={resetGrantedDays}
                  onChange={(e) => setResetGrantedDays(e.target.value)}
                  className="hr-input"
                />
              </HrField>

              <HrField label="당해연도 사용이력 처리">
                <div className="flex flex-col gap-1.5 text-xs">
                  <label className="flex items-center gap-2 px-2.5 py-2 rounded border border-[var(--hr-border)] cursor-pointer">
                    <input
                      type="radio"
                      name="reset-clear-mode"
                      checked={!resetClearUsage}
                      onChange={() => setResetClearUsage(false)}
                    />
                    <span>부여연차만 재설정 (기존 사용이력 유지)</span>
                  </label>
                  <label className="flex items-center gap-2 px-2.5 py-2 rounded border border-[var(--hr-border)] cursor-pointer">
                    <input
                      type="radio"
                      name="reset-clear-mode"
                      checked={resetClearUsage}
                      onChange={() => setResetClearUsage(true)}
                    />
                    <span>
                      부여연차 재설정 + {targetYear}년 사용이력 초기화 (사용 0일)
                    </span>
                  </label>
                </div>
              </HrField>

              <HrField label="초기화 사유">
                <input
                  type="text"
                  value={resetReason}
                  onChange={(e) => setResetReason(e.target.value)}
                  placeholder="초기화 사유 입력"
                  className="hr-input"
                />
              </HrField>
            </div>

            <div className="px-4 py-3 border-t border-[var(--hr-border)] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetModalEmp(null)}
                className="hr-btn"
              >
                취소
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmReset()}
                className="hr-btn hr-btn-primary"
              >
                <Save className="w-3.5 h-3.5" />
                <span>초기화 실행</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 연차 사용이력 수기 등록 모달 */}
      {manualModalOpen ? (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="hr-panel w-full max-w-md flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--hr-border)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-[var(--hr-accent)]" />
                <span className="text-sm font-bold">연차 사용이력 수기등록</span>
              </div>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="hr-btn hr-btn-sm"
                aria-label="닫기"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-4 flex flex-col gap-3">
              <HrField label="대상 구성원">
                <select
                  value={manualEmpId}
                  onChange={(e) => setManualEmpId(Number(e.target.value))}
                  className="hr-select"
                >
                  {summaries.map((s) => (
                    <option key={s.employeeId} value={s.employeeId}>
                      [{s.employeeNo}] {s.name} ({s.companyName} · {s.departmentName})
                    </option>
                  ))}
                </select>
              </HrField>

              <HrField label="연차 유형">
                <select
                  value={manualType}
                  onChange={(e) => {
                    const next = e.target.value as HrRequestType;
                    setManualType(next);
                    if (next !== "ANNUAL") setManualEndDate(manualStartDate);
                  }}
                  className="hr-select"
                >
                  <option value="ANNUAL">연차 (1일)</option>
                  <option value="HALF_AM">오전반차 (0.5일)</option>
                  <option value="HALF_PM">오후반차 (0.5일)</option>
                </select>
              </HrField>

              <div className="grid grid-cols-2 gap-2">
                <HrField label="시작일">
                  <input
                    type="date"
                    value={manualStartDate}
                    onChange={(e) => {
                      setManualStartDate(e.target.value);
                      if (manualType !== "ANNUAL" || manualEndDate < e.target.value) {
                        setManualEndDate(e.target.value);
                      }
                    }}
                    className="hr-input"
                  />
                </HrField>
                <HrField label="종료일">
                  <input
                    type="date"
                    disabled={manualType !== "ANNUAL"}
                    value={manualType === "ANNUAL" ? manualEndDate : manualStartDate}
                    onChange={(e) => setManualEndDate(e.target.value)}
                    className="hr-input"
                  />
                </HrField>
              </div>

              <div className="text-xs font-mono text-[var(--hr-accent)] font-bold">
                차감 예정 일수: {manualDeductDays}일
              </div>

              <HrField label="사유">
                <input
                  type="text"
                  value={manualReason}
                  onChange={(e) => setManualReason(e.target.value)}
                  placeholder="수기 등록 사유 입력"
                  className="hr-input"
                />
              </HrField>
            </div>

            <div className="px-4 py-3 border-t border-[var(--hr-border)] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="hr-btn"
              >
                취소
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAddManualUsage()}
                className="hr-btn hr-btn-primary"
              >
                <Save className="w-3.5 h-3.5" />
                <span>등록</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 매년초 전 임직원 법정 연차 일괄갱신 모달 */}
      <DesktopAnnualLeaveRenewModal
        open={renewModalOpen}
        defaultYear={targetYear + 1}
        companies={data.companies}
        employees={summaries}
        onClose={() => setRenewModalOpen(false)}
        onSuccess={async (msg) => {
          onNotify(msg);
          await Promise.all([loadLeaveData(), onRefresh()]);
        }}
        onError={onError}
      />
    </>
  );
}

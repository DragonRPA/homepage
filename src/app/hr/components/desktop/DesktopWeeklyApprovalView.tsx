"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import { formatMinutesAsHoursText } from "@/lib/hrStandaloneDomain";
import {
  HR_APPROVAL_STATUS_LABELS,
  type HrApprovalStatus,
  type HrWeeklyApprovalRow,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";
import type { HrDesktopViewProps } from "./DesktopAttendanceLedgerView";

interface WeeklyDeptOption {
  id: number;
  name: string;
  companyId: number | null;
  companyName: string;
  leaderEmployeeId: number | null;
  leaderName: string;
}

interface WeeklyApprovalApiResponse {
  success: true;
  weekStart: string;
  weekEnd: string;
  weeklyDepartments: WeeklyDeptOption[];
  rows: HrWeeklyApprovalRow[];
  summary: {
    totalMembers: number;
    pendingCount: number;
    approvedCount: number;
    rejectedCount: number;
    overFiveDaysCount: number;
    totalSubstituteEarned: number;
  };
}

function addDaysYmd(ymd: string, deltaDays: number): string {
  const dt = new Date(`${ymd}T00:00:00Z`);
  if (!Number.isFinite(dt.getTime())) return ymd;
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export function DesktopWeeklyApprovalView({
  onError,
  onNotify,
}: HrDesktopViewProps) {
  const [weekStart, setWeekStart] = useState<string>("");
  const [weekEnd, setWeekEnd] = useState<string>("");
  const [weeklyDepartments, setWeeklyDepartments] = useState<WeeklyDeptOption[]>([]);
  const [rows, setRows] = useState<HrWeeklyApprovalRow[]>([]);
  const [deptFilter, setDeptFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | HrApprovalStatus>("ALL");
  const [keyword, setKeyword] = useState<string>("");
  const [selectedEmpIds, setSelectedEmpIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(
    async (targetWeekStart?: string) => {
      setLoading(true);
      try {
        const qs = new URLSearchParams();
        const w = targetWeekStart !== undefined ? targetWeekStart : weekStart;
        if (w) qs.set("weekStart", w);
        const res = await hrApiFetch<WeeklyApprovalApiResponse>(
          `/api/hr/weekly-approvals${qs.toString() ? `?${qs.toString()}` : ""}`
        );
        setWeekStart(res.weekStart);
        setWeekEnd(res.weekEnd);
        setWeeklyDepartments(res.weeklyDepartments || []);
        setRows(res.rows || []);
        setSelectedEmpIds([]);
      } catch (err) {
        onError(
          err instanceof Error
            ? err.message
            : "주간 근태 승인 목록 조회에 실패했습니다."
        );
      } finally {
        setLoading(false);
      }
    },
    [weekStart, onError]
  );

  useEffect(() => {
    void loadData("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredRows = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return rows.filter((r) => {
      if (deptFilter !== "ALL" && String(r.departmentId ?? "") !== deptFilter) {
        return false;
      }
      if (statusFilter !== "ALL" && r.status !== statusFilter) {
        return false;
      }
      if (q) {
        const hay = `${r.employeeName} ${r.employeeNo} ${r.departmentName} ${r.companyName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, deptFilter, statusFilter, keyword]);

  const audit = useMemo(() => {
    const total = filteredRows.length;
    const approved = filteredRows.filter((r) => r.status === "APPROVED").length;
    const pending = filteredRows.filter((r) => r.status === "PENDING").length;
    const rejected = filteredRows.filter((r) => r.status === "REJECTED").length;
    const overFive = filteredRows.filter((r) => r.workDays > 5).length;
    const earned = filteredRows.reduce((s, r) => s + r.substituteEarnedDays, 0);
    return { total, approved, pending, rejected, overFive, earned };
  }, [filteredRows]);

  const dayHeaders = useMemo(() => {
    if (rows[0]?.dailyLogs?.length === 7) {
      return rows[0].dailyLogs.map((d) => ({
        workDate: d.workDate,
        label: `${d.workDate.slice(5)} (${d.dowLabel})`,
        isWeekend: d.isWeekend,
      }));
    }
    if (!weekStart) return [];
    const dowLabels = ["월", "화", "수", "목", "금", "토", "일"];
    return dowLabels.map((dow, i) => {
      const ymd = addDaysYmd(weekStart, i);
      return {
        workDate: ymd,
        label: `${ymd.slice(5)} (${dow})`,
        isWeekend: i >= 5,
      };
    });
  }, [rows, weekStart]);

  const selectableIds = useMemo(
    () => filteredRows.map((r) => r.employeeId),
    [filteredRows]
  );
  const isAllChecked =
    selectableIds.length > 0 &&
    selectableIds.every((id) => selectedEmpIds.includes(id));

  const toggleAll = () => {
    if (isAllChecked) {
      setSelectedEmpIds([]);
    } else {
      setSelectedEmpIds(selectableIds);
    }
  };

  const toggleOne = (empId: number) => {
    setSelectedEmpIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const handleDecideSingle = async (
    row: HrWeeklyApprovalRow,
    decision: HrApprovalStatus
  ) => {
    if (!weekStart) return;
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/weekly-approvals", {
        method: "POST",
        body: JSON.stringify({
          action: "DECIDE",
          employeeId: row.employeeId,
          weekStart,
          decision,
        }),
      });
      onNotify(
        `${row.employeeName} 주간 근태가 '${HR_APPROVAL_STATUS_LABELS[decision]}' 처리되었습니다.`
      );
      await loadData(weekStart);
    } catch (err) {
      onError(err instanceof Error ? err.message : "주간 근태 승인 처리에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleBatchApprove = async () => {
    if (!weekStart) return;
    const targetIds =
      selectedEmpIds.length > 0
        ? selectedEmpIds
        : filteredRows
            .filter((r) => r.status === "PENDING")
            .map((r) => r.employeeId);
    if (targetIds.length === 0) {
      onError("승인할 대상 구성원이 없습니다.");
      return;
    }
    setBusy(true);
    try {
      const res = await hrApiFetch<{ success: true; updatedCount: number }>(
        "/api/hr/weekly-approvals",
        {
          method: "POST",
          body: JSON.stringify({
            action: "BATCH_APPROVE",
            employeeIds: targetIds,
            weekStart,
          }),
        }
      );
      onNotify(`${res.updatedCount}명의 주간 근태가 일괄 승인되었습니다.`);
      await loadData(weekStart);
    } catch (err) {
      onError(err instanceof Error ? err.message : "일괄 승인에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 flex-1 min-h-0">
      {/* 1. 좌상단 Scope 필터 + 2. 우상단 Pipeline 버튼 */}
      <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <HrField label="대상 주간 (월~일)">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={loading || !weekStart}
                onClick={() => void loadData(addDaysYmd(weekStart, -7))}
                className="hr-btn hr-btn-sm"
                title="이전 주"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2.5 h-8 inline-flex items-center rounded border border-[var(--hr-border)] bg-[var(--hr-surface)] text-xs font-mono font-bold whitespace-nowrap">
                {weekStart && weekEnd ? `${weekStart} ~ ${weekEnd}` : "-"}
              </span>
              <button
                type="button"
                disabled={loading || !weekStart}
                onClick={() => void loadData(addDaysYmd(weekStart, 7))}
                className="hr-btn hr-btn-sm"
                title="다음 주"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadData("")}
                className="hr-btn hr-btn-sm whitespace-nowrap"
              >
                지난 1주
              </button>
            </div>
          </HrField>

          <HrField label="주간 승인 조직">
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="hr-select w-48"
            >
              <option value="ALL">전체 ({weeklyDepartments.length}개 조직)</option>
              {weeklyDepartments.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.companyName ? `[${d.companyName}] ` : ""}
                  {d.name}
                </option>
              ))}
            </select>
          </HrField>

          <HrField label="승인상태">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | HrApprovalStatus)
              }
              className="hr-select w-28"
            >
              <option value="ALL">전체</option>
              <option value="PENDING">대기</option>
              <option value="APPROVED">승인</option>
              <option value="REJECTED">반려</option>
            </select>
          </HrField>

          <HrField label="구성원 검색">
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="성명·사번"
              className="hr-input w-36"
            />
          </HrField>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadData(weekStart)}
            className="hr-btn whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>새로고침</span>
          </button>
          <button
            type="button"
            disabled={busy || (selectedEmpIds.length === 0 && audit.pending === 0)}
            onClick={() => void handleBatchApprove()}
            className="hr-btn hr-btn-success whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              {selectedEmpIds.length > 0
                ? `선택 승인 (${selectedEmpIds.length}명)`
                : `대기 일괄승인 (${audit.pending}명)`}
            </span>
          </button>
        </div>
      </div>

      {/* 3. 중앙 고밀도 주간 근태 승인 그리드 */}
      {weeklyDepartments.length === 0 && !loading ? (
        <div className="hr-panel p-6 text-center text-sm text-[var(--hr-ink-muted)]">
          주간 팀장 승인 조직으로 지정된 부서가 없습니다. [결재함 &gt; 조직별 결재자 지정]에서 부서 근태 확정 방식을 &apos;주간 팀장 승인&apos;으로 지정하십시오.
        </div>
      ) : (
        <div className="hr-grid-wrap flex-1 min-h-[380px]">
          <table className="hr-grid">
            <thead>
              <tr>
                <th className="w-9 text-center">
                  <input
                    type="checkbox"
                    checked={isAllChecked}
                    onChange={toggleAll}
                  />
                </th>
                <th>조치</th>
                <th>조직</th>
                <th>성명</th>
                {dayHeaders.map((dh) => (
                  <th
                    key={dh.workDate}
                    className={`text-center ${
                      dh.isWeekend ? "text-[var(--hr-danger)]" : ""
                    }`}
                  >
                    {dh.label}
                  </th>
                ))}
                <th className="text-right">근로일수</th>
                <th className="text-right">휴일근무</th>
                <th className="text-right">총 근로시간</th>
                <th className="text-right">대체휴무 발생</th>
                <th>승인상태</th>
              </tr>
            </thead>
            <tbody>
              {loading && filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={16} className="text-center text-[var(--hr-ink-muted)]">
                    불러오는 중
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={16} className="text-center text-[var(--hr-ink-muted)]">
                    대상 구성원 없음
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr
                    key={row.employeeId}
                    className={
                      row.workDays > 5 ? "bg-[var(--hr-accent-soft)]/50" : ""
                    }
                  >
                    <td className="text-center">
                      <input
                        type="checkbox"
                        checked={selectedEmpIds.includes(row.employeeId)}
                        onChange={() => toggleOne(row.employeeId)}
                      />
                    </td>
                    <td>
                      <div className="flex items-center gap-1">
                        {row.status !== "APPROVED" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDecideSingle(row, "APPROVED")}
                            className="hr-btn hr-btn-primary hr-btn-sm whitespace-nowrap"
                          >
                            <CalendarCheck className="w-3 h-3" />
                            <span>승인</span>
                          </button>
                        ) : null}
                        {row.status !== "REJECTED" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDecideSingle(row, "REJECTED")}
                            className="hr-btn hr-btn-sm whitespace-nowrap"
                          >
                            <XCircle className="w-3 h-3" />
                            <span>반려</span>
                          </button>
                        ) : null}
                        {row.status !== "PENDING" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDecideSingle(row, "PENDING")}
                            className="hr-btn hr-btn-sm whitespace-nowrap"
                            title="대기 상태로 되돌리기"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                    <td>
                      <div className="text-xs font-bold">{row.departmentName}</div>
                      <div className="text-[11px] text-[var(--hr-ink-muted)]">
                        {row.companyName}
                      </div>
                    </td>
                    <td>
                      <div className="font-bold">{row.employeeName}</div>
                      <div className="text-[11px] text-[var(--hr-ink-muted)]">
                        {row.positionName || "-"} · {row.employeeNo}
                      </div>
                    </td>
                    {row.dailyLogs.map((d) => {
                      const isPendingOff = d.dayOffStatus === "PENDING";
                      const offLabel =
                        d.dayOffType === "SUBSTITUTE_LEAVE"
                          ? isPendingOff
                            ? "대체휴무(대기)"
                            : "대체휴무"
                          : d.dayOffType === "ANNUAL"
                          ? isPendingOff
                            ? "연차(대기)"
                            : "연차"
                          : d.dayOffType === "HALF_AM"
                          ? isPendingOff
                            ? "오전반차(대기)"
                            : "오전반차"
                          : d.dayOffType === "HALF_PM"
                          ? isPendingOff
                            ? "오후반차(대기)"
                            : "오후반차"
                          : "";
                      return (
                        <td
                          key={d.workDate}
                          className={`text-center font-mono text-[11px] !py-1.5 !px-1.5 ${
                            d.isWeekend ? "bg-[var(--hr-bg-subtle)]" : ""
                          }`}
                        >
                          {d.worked ? (
                            <div className="flex flex-col items-center gap-0.5 leading-tight">
                              <span className="font-bold text-[var(--hr-accent)]">
                                출 {d.clockInHm}
                              </span>
                              <span className="font-semibold text-[var(--hr-ink)]">
                                {d.clockOutHm !== "-" ? `퇴 ${d.clockOutHm}` : "미퇴근"}
                              </span>
                              {d.workMinutes > 0 ? (
                                <span className="text-[10px] text-[var(--hr-ink-muted)]">
                                  ({formatMinutesAsHoursText(d.workMinutes)})
                                </span>
                              ) : null}
                              {offLabel ? (
                                <HrBadge label={offLabel} tone="neutral" />
                              ) : null}
                            </div>
                          ) : offLabel ? (
                            <HrBadge
                              label={offLabel}
                              tone={
                                isPendingOff
                                  ? "neutral"
                                  : d.dayOffType === "SUBSTITUTE_LEAVE"
                                  ? "accent"
                                  : "primary"
                              }
                            />
                          ) : (
                            <span className="text-[var(--hr-ink-muted)]">휴무</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="text-right font-mono font-bold">
                      {row.workDays > 5 ? (
                        <HrBadge label={`${row.workDays}일`} tone="alert" />
                      ) : (
                        <span>{row.workDays}일</span>
                      )}
                    </td>
                    <td className="text-right font-mono">
                      {row.holidayWorkDays > 0 ? `${row.holidayWorkDays}일` : "-"}
                    </td>
                    <td className="text-right font-mono">
                      {formatMinutesAsHoursText(row.totalWorkMinutes)}
                    </td>
                    <td className="text-right font-mono font-bold">
                      {row.substituteEarnedDays > 0 ? (
                        <HrBadge
                          label={`+${row.substituteEarnedDays}일`}
                          tone="accent"
                        />
                      ) : (
                        <span className="text-[var(--hr-ink-muted)]">0일</span>
                      )}
                    </td>
                    <td>
                      <div className="flex flex-col gap-0.5">
                        <HrBadge
                          label={HR_APPROVAL_STATUS_LABELS[row.status]}
                          tone={
                            row.status === "APPROVED"
                              ? "accent"
                              : row.status === "REJECTED"
                              ? "alert"
                              : "neutral"
                          }
                        />
                        {row.approvedByName ? (
                          <span className="text-[10px] text-[var(--hr-ink-muted)]">
                            {row.approvedByName}
                          </span>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* 4. 우하단 대차대조 합계 바 */}
      <div className="hr-audit-bar">
        <div className="flex flex-wrap items-center gap-2 whitespace-nowrap">
          <span>
            대상 {audit.total}명 = 승인 {audit.approved}명 + 대기 {audit.pending}명 + 반려{" "}
            {audit.rejected}명
          </span>
          <HrBadge
            label={`5일 초과 ${audit.overFive}명 · 대체휴무 발생 ${audit.earned}일`}
            tone={audit.overFive > 0 ? "accent" : "neutral"}
          />
        </div>
        <button
          type="button"
          disabled={busy || (selectedEmpIds.length === 0 && audit.pending === 0)}
          onClick={() => void handleBatchApprove()}
          className="hr-btn hr-btn-success whitespace-nowrap"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>주간 근태 일괄 승인</span>
        </button>
      </div>
    </div>
  );
}

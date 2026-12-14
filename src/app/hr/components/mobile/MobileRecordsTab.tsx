"use client";

import React, { useMemo, useState } from "react";

import type {
  HrAttendanceRecord,
  HrBootstrapPayload,
} from "@/lib/hrStandaloneTypes";
import { HR_VERIFY_STATUS_LABELS } from "@/lib/hrStandaloneTypes";
import {
  formatKstTimeHm,
  formatMinutesAsHoursText,
  getKstCurrentYm,
} from "@/lib/hrStandaloneDomain";
import { HrBadge, HrField } from "../shared/HrSharedUi";

export interface MobileRecordsTabProps {
  data: HrBootstrapPayload;
  onRefresh: (opts?: { ym?: string; date?: string }) => Promise<void>;
  onError: (message: string) => void;
  onNotify: (message: string) => void;
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function buildMonthCalendarCells(ym: string): Array<{
  day: number | null;
  ymd: string;
}> {
  const [yStr, mStr] = ym.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return [];
  }
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: Array<{ day: number | null; ymd: string }> = [];
  for (let i = 0; i < firstDow; i += 1) {
    cells.push({ day: null, ymd: "" });
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dd = String(d).padStart(2, "0");
    const mm = String(month).padStart(2, "0");
    cells.push({ day: d, ymd: `${year}-${mm}-${dd}` });
  }
  return cells;
}

export function MobileRecordsTab({
  data,
  onRefresh,
  onError,
}: MobileRecordsTabProps) {
  const activeYm = data.yearMonth || getKstCurrentYm();
  const [changingYm, setChangingYm] = useState(false);
  const [sortDesc, setSortDesc] = useState(true);

  const myMonthlyLogs = useMemo(
    () =>
      data.attendanceLogs.filter(
        (log) =>
          log.employeeId === data.user.id && log.workDate.startsWith(activeYm)
      ),
    [data.attendanceLogs, data.user.id, activeYm]
  );

  const sortedLogs = useMemo(() => {
    const copy = [...myMonthlyLogs];
    copy.sort((a, b) =>
      sortDesc
        ? b.workDate.localeCompare(a.workDate)
        : a.workDate.localeCompare(b.workDate)
    );
    return copy;
  }, [myMonthlyLogs, sortDesc]);

  const logByDate = useMemo(() => {
    const map = new Map<string, HrAttendanceRecord>();
    for (const log of myMonthlyLogs) {
      map.set(log.workDate, log);
    }
    return map;
  }, [myMonthlyLogs]);

  const leaveDates = useMemo(() => {
    const set = new Set<string>();
    const approvedLeaves = data.requests.filter(
      (r) =>
        r.employeeId === data.user.id &&
        r.status === "APPROVED" &&
        (r.requestType === "ANNUAL" ||
          r.requestType === "HALF_AM" ||
          r.requestType === "HALF_PM")
    );
    for (const req of approvedLeaves) {
      const s = new Date(`${req.startDate}T00:00:00Z`);
      const e = new Date(`${req.endDate}T00:00:00Z`);
      if (!Number.isFinite(s.getTime()) || !Number.isFinite(e.getTime())) continue;
      const cur = new Date(s);
      while (cur <= e) {
        const ymd = cur.toISOString().slice(0, 10);
        if (ymd.startsWith(activeYm)) {
          set.add(ymd);
        }
        cur.setUTCDate(cur.getUTCDate() + 1);
      }
    }
    return set;
  }, [data.requests, data.user.id, activeYm]);

  const summary = useMemo(() => {
    let workDays = 0;
    let earlyLeaveCount = 0;
    let totalMinutes = 0;
    let verifyRequiredCount = 0;

    for (const log of myMonthlyLogs) {
      if (log.clockInAt) workDays += 1;
      if (log.earlyLeaveAt || log.lastPunchType === "EARLY_LEAVE") {
        earlyLeaveCount += 1;
      }
      totalMinutes += Math.max(0, log.workMinutes || 0);
      if (log.verifyStatus === "VERIFY_REQUIRED") {
        verifyRequiredCount += 1;
      }
    }
    return {
      workDays,
      earlyLeaveCount,
      totalMinutes,
      verifyRequiredCount,
    };
  }, [myMonthlyLogs]);

  const weeklyMaxMinutes = 52 * 60;
  const weeklyRatio = Math.min(
    100,
    Math.round((Math.max(0, data.myWeeklyMinutes) / weeklyMaxMinutes) * 100)
  );
  const weeklyBarColor =
    data.myWeeklyMinutes > weeklyMaxMinutes
      ? "var(--hr-alert)"
      : data.myWeeklyMinutes >= 45 * 60
      ? "var(--hr-alert)"
      : "var(--hr-accent)";

  const calendarCells = useMemo(
    () => buildMonthCalendarCells(activeYm),
    [activeYm]
  );

  const handleYmChange = async (nextYm: string) => {
    if (!nextYm || changingYm) return;
    setChangingYm(true);
    try {
      await onRefresh({ ym: nextYm });
    } catch (err) {
      onError(err instanceof Error ? err.message : "요청 처리 실패");
    } finally {
      setChangingYm(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <section className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-3">
        <div className="grid grid-cols-1 gap-2">
          <HrField label="조회연월">
            <input
              type="month"
              value={activeYm}
              disabled={changingYm}
              onChange={(e) => handleYmChange(e.target.value)}
              className="hr-input w-full"
            />
          </HrField>
        </div>

        <div className="pt-2.5 border-t border-[var(--hr-border)] flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-bold text-[var(--hr-ink)] whitespace-nowrap">
              <span>주간 누적 근로시간</span>
            </span>
            <span className="font-bold text-[var(--hr-ink)] whitespace-nowrap">
              {formatMinutesAsHoursText(data.myWeeklyMinutes)} / 52시간 · {weeklyRatio}%
            </span>
          </div>
          <div className="w-full h-2.5 rounded bg-[var(--hr-bg-sub)] border border-[var(--hr-border)] overflow-hidden">
            <div
              style={{
                width: `${weeklyRatio}%`,
                backgroundColor: weeklyBarColor,
              }}
              className="h-full transition-all duration-150 ease-out"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-l border-[var(--hr-border)] text-center">
          <div className="p-2 border-r border-b border-[var(--hr-border)] flex flex-col gap-0.5">
            <span className="text-[10px] font-bold text-[var(--hr-ink-muted)] whitespace-nowrap">
              출근일수
            </span>
            <span className="text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
              {summary.workDays}일
            </span>
          </div>
          <div className="p-2 border-r border-b border-[var(--hr-border)] flex flex-col gap-0.5">
            <span className="text-[10px] font-bold text-[var(--hr-ink-muted)] whitespace-nowrap">
              조퇴건수
            </span>
            <span className="text-xs font-bold text-[var(--hr-alert)] whitespace-nowrap">
              {summary.earlyLeaveCount}건
            </span>
          </div>
          <div className="p-2 border-r border-b border-[var(--hr-border)] flex flex-col gap-0.5">
            <span className="text-[10px] font-bold text-[var(--hr-ink-muted)] whitespace-nowrap">
              총근무시간
            </span>
            <span className="text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
              {formatMinutesAsHoursText(summary.totalMinutes)}
            </span>
          </div>
          <div className="p-2 border-r border-b border-[var(--hr-border)] flex flex-col gap-0.5">
            <span className="text-[10px] font-bold text-[var(--hr-ink-muted)] whitespace-nowrap">
              확인필요 건수
            </span>
            <span className="text-xs font-bold text-[var(--hr-alert)] whitespace-nowrap">
              {summary.verifyRequiredCount}건
            </span>
          </div>
        </div>
      </section>

      <section className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
            <span>달력</span>
          </span>
          <div className="flex items-center gap-2 text-[10px] font-bold whitespace-nowrap">
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span
                className="w-2 h-2 rounded-full inline-block shrink-0"
                style={{ backgroundColor: "var(--hr-accent)" }}
              />
              출근
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span
                className="w-2 h-2 rounded-full inline-block shrink-0"
                style={{ backgroundColor: "var(--hr-muted)" }}
              />
              조퇴
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span
                className="w-2 h-2 rounded-full inline-block shrink-0"
                style={{ backgroundColor: "var(--hr-muted)" }}
              />
              휴가
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span
                className="w-2 h-2 rounded-full inline-block shrink-0"
                style={{ backgroundColor: "var(--hr-alert)" }}
              />
              확인필요
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 border-t border-l border-[var(--hr-border)] text-center">
          {WEEKDAYS.map((wd, idx) => (
            <div
              key={wd}
              className={`py-1 text-[10px] font-bold border-r border-b border-[var(--hr-border)] bg-[var(--hr-bg-sub)] whitespace-nowrap ${
                idx === 0
                  ? "text-[var(--hr-alert)]"
                  : idx === 6
                  ? "text-[var(--hr-muted)]"
                  : "text-[var(--hr-ink-sub)]"
              }`}
            >
              {wd}
            </div>
          ))}
          {calendarCells.map((cell, idx) => {
            if (!cell.day) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="h-10 border-r border-b border-[var(--hr-border)] bg-[var(--hr-bg-sub)]/40"
                />
              );
            }
            const log = logByDate.get(cell.ymd);
            const isLeave = leaveDates.has(cell.ymd);
            const hasVerifyReq = log?.verifyStatus === "VERIFY_REQUIRED";
            const hasEarly = Boolean(
              log?.earlyLeaveAt || log?.lastPunchType === "EARLY_LEAVE"
            );
            const hasAttend = Boolean(log?.clockInAt);

            return (
              <div
                key={cell.ymd}
                className="h-10 px-1 py-1 border-r border-b border-[var(--hr-border)] flex flex-col items-center justify-between"
              >
                <span className="text-[11px] font-bold text-[var(--hr-ink)] leading-none whitespace-nowrap">
                  {cell.day}
                </span>
                <div className="flex items-center justify-center gap-0.5 h-2">
                  {hasAttend ? (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: "var(--hr-accent)" }}
                    />
                  ) : null}
                  {hasEarly ? (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: "var(--hr-muted)" }}
                    />
                  ) : null}
                  {isLeave ? (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: "var(--hr-muted)" }}
                    />
                  ) : null}
                  {hasVerifyReq ? (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: "var(--hr-alert)" }}
                    />
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
            일별 기록 · {sortedLogs.length}건
          </span>
          <button
            type="button"
            onClick={() => setSortDesc((v) => !v)}
            className="hr-btn hr-btn-sm"
          >
            <span>{sortDesc ? "최신순" : "일자순"}</span>
          </button>
        </div>

        {sortedLogs.length === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--hr-ink-muted)] border-t border-[var(--hr-border)]">
            해당 연월에 기록된 근태 내역이 없습니다.
          </div>
        ) : (
          <div className="hr-grid-wrap">
            <table className="hr-grid">
              <thead>
                <tr>
                  <th>일자</th>
                  <th>출근</th>
                  <th>조퇴</th>
                  <th>퇴근</th>
                  <th>근로시간</th>
                  <th>근무지·거리</th>
                  <th>인증상태</th>
                  <th>사유</th>
                </tr>
              </thead>
              <tbody>
                {sortedLogs.map((log) => {
                  const reasonText =
                    [log.outOfRangeReason, log.earlyLeaveReason, log.note]
                      .filter(Boolean)
                      .join(" / ") || "-";
                  const locDistance = log.locationName
                    ? `${log.locationName}${
                        log.distanceMeters !== null
                          ? ` · ${log.distanceMeters}m`
                          : ""
                      }`
                    : "-";
                  return (
                    <tr key={log.id}>
                      <td className="font-bold">{log.workDate}</td>
                      <td>{formatKstTimeHm(log.clockInAt)}</td>
                      <td>{formatKstTimeHm(log.earlyLeaveAt)}</td>
                      <td>{formatKstTimeHm(log.clockOutAt)}</td>
                      <td>{formatMinutesAsHoursText(log.workMinutes)}</td>
                      <td>{locDistance}</td>
                      <td>
                        <HrBadge
                          label={HR_VERIFY_STATUS_LABELS[log.verifyStatus]}
                          tone={
                            log.verifyStatus === "VERIFIED"
                              ? "success"
                              : "warning"
                          }
                        />
                      </td>
                      <td>{reasonText}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

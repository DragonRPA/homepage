"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, Download, Edit3, PlusSquare, X } from "lucide-react";
import { exportHrRowsToXlsx, hrApiFetch } from "@/lib/hrClientApi";
import {
  formatKstTimeHm,
  formatMinutesAsHoursText,
  getKstTodayYmd,
} from "@/lib/hrStandaloneDomain";
import {
  HR_VERIFY_METHOD_LABELS,
  HR_VERIFY_STATUS_LABELS,
  type HrAttendanceRecord,
  type HrBootstrapPayload,
  type HrVerifyStatus,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";

export interface HrDesktopViewProps {
  data: HrBootstrapPayload;
  onRefresh: (override?: { ym?: string; date?: string }) => Promise<void>;
  onError: (msg: string) => void;
  onNotify: (msg: string) => void;
}

function buildKstIsoOrNull(workDate: string, hm: string): string | null {
  const trimmed = hm.trim();
  if (!workDate || !trimmed) return null;
  return `${workDate}T${trimmed.slice(0, 5)}:00+09:00`;
}

export function DesktopAttendanceLedgerView({
  data,
  onRefresh,
  onError,
  onNotify,
}: HrDesktopViewProps) {
  const isManagerOrAdmin =
    data.user.roleCode === "ADMIN" || data.user.roleCode === "MANAGER";

  const [deptFilter, setDeptFilter] = useState<string>("ALL");
  const [verifyFilter, setVerifyFilter] = useState<"ALL" | HrVerifyStatus>("ALL");
  const [keyword, setKeyword] = useState<string>("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  // 관리자 수기 등록·시각 보정 모달 상태
  const [upsertModalOpen, setUpsertModalOpen] = useState(false);
  const [upsertLogId, setUpsertLogId] = useState<number | null>(null);
  const [upsertEmployeeId, setUpsertEmployeeId] = useState<number>(data.user.id);
  const [upsertWorkDate, setUpsertWorkDate] = useState<string>(() => getKstTodayYmd());
  const [upsertClockInHm, setUpsertClockInHm] = useState<string>("09:00");
  const [upsertEarlyLeaveHm, setUpsertEarlyLeaveHm] = useState<string>("");
  const [upsertClockOutHm, setUpsertClockOutHm] = useState<string>("18:00");
  const [upsertVerifyStatus, setUpsertVerifyStatus] =
    useState<HrVerifyStatus>("VERIFIED");
  const [upsertNote, setUpsertNote] = useState<string>("");

  const todayYmd = useMemo(() => getKstTodayYmd(), []);

  const filteredLogs = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return data.attendanceLogs.filter((row) => {
      if (deptFilter !== "ALL" && row.departmentName !== deptFilter) {
        return false;
      }
      if (verifyFilter !== "ALL" && row.verifyStatus !== verifyFilter) {
        return false;
      }
      if (kw) {
        const hay = `${row.employeeNo} ${row.employeeName} ${row.departmentName}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [data.attendanceLogs, deptFilter, verifyFilter, keyword]);

  const auditCounts = useMemo(() => {
    const total = filteredLogs.length;
    let verified = 0;
    let unverified = 0;
    for (const r of filteredLogs) {
      if (r.verifyStatus === "VERIFIED") verified += 1;
      else unverified += 1;
    }
    return { total, verified, unverified };
  }, [filteredLogs]);

  const openNewUpsertModal = () => {
    if (!isManagerOrAdmin) {
      onError("관리자 또는 부서관리자 권한이 필요합니다.");
      return;
    }
    setUpsertLogId(null);
    setUpsertEmployeeId(data.directory[0]?.id ?? data.user.id);
    setUpsertWorkDate(todayYmd);
    setUpsertClockInHm("09:00");
    setUpsertEarlyLeaveHm("");
    setUpsertClockOutHm("18:00");
    setUpsertVerifyStatus("VERIFIED");
    setUpsertNote("관리자 수기등록");
    setUpsertModalOpen(true);
  };

  const openEditRowModal = (row: HrAttendanceRecord) => {
    if (!isManagerOrAdmin) {
      onError("관리자 또는 부서관리자 권한이 필요합니다.");
      return;
    }
    const toHm = (iso: string | null) => {
      const formatted = formatKstTimeHm(iso);
      return formatted === "-" ? "" : formatted;
    };
    setUpsertLogId(row.id);
    setUpsertEmployeeId(row.employeeId);
    setUpsertWorkDate(row.workDate);
    setUpsertClockInHm(toHm(row.clockInAt));
    setUpsertEarlyLeaveHm(toHm(row.earlyLeaveAt));
    setUpsertClockOutHm(toHm(row.clockOutAt));
    setUpsertVerifyStatus(row.verifyStatus);
    setUpsertNote(row.note || "");
    setUpsertModalOpen(true);
  };

  const handleSubmitUpsert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upsertWorkDate) {
      onError("근무일자를 선택하십시오.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/attendance", {
        method: "POST",
        body: JSON.stringify({
          action: "ADMIN_UPSERT",
          id: upsertLogId,
          employeeId: upsertEmployeeId,
          workDate: upsertWorkDate,
          clockInTime: upsertClockInHm.trim(),
          earlyLeaveTime: upsertEarlyLeaveHm.trim(),
          clockOutTime: upsertClockOutHm.trim(),
          clockInAt: buildKstIsoOrNull(upsertWorkDate, upsertClockInHm),
          earlyLeaveAt: buildKstIsoOrNull(upsertWorkDate, upsertEarlyLeaveHm),
          clockOutAt: buildKstIsoOrNull(upsertWorkDate, upsertClockOutHm),
          verifyStatus: upsertVerifyStatus,
          note: upsertNote.trim(),
        }),
      });
      setUpsertModalOpen(false);
      onNotify("출퇴근 시각이 저장되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "수기 등록 처리에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyRows = async (ids: number[]) => {
    if (!isManagerOrAdmin) {
      onError("관리자 또는 부서관리자 권한이 필요합니다.");
      return;
    }
    if (ids.length === 0) {
      onError("정상 확정할 근태 기록을 선택하십시오.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/attendance", {
        method: "POST",
        body: JSON.stringify({
          action: "ADMIN_VERIFY_BATCH",
          ids,
          logIds: ids,
        }),
      });
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
      onNotify(`${ids.length}건 정상인증 확정 처리되었습니다.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "정상 확정 처리에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleExportExcel = () => {
    const rows = filteredLogs.map((r) => ({
      근무일자: r.workDate,
      사번: r.employeeNo,
      성명: r.employeeName,
      부서: r.departmentName,
      근무스케줄: r.scheduleName,
      출근시각: formatKstTimeHm(r.clockInAt),
      조퇴시각: formatKstTimeHm(r.earlyLeaveAt),
      퇴근시각: formatKstTimeHm(r.clockOutAt),
      근로시간: formatMinutesAsHoursText(r.workMinutes),
      초과시간: formatMinutesAsHoursText(r.overtimeMinutes),
      근무지: r.locationName || "-",
      거리m: r.distanceMeters !== null ? r.distanceMeters : "-",
      접속IP: r.clientIp || "-",
      인증상태: HR_VERIFY_STATUS_LABELS[r.verifyStatus],
      인증방식: HR_VERIFY_METHOD_LABELS[r.verifyMethod],
      사유비고:
        [r.earlyLeaveReason, r.outOfRangeReason, r.note]
          .filter(Boolean)
          .join(" / ") || "-",
    }));
    exportHrRowsToXlsx(`근태목록_${data.yearMonth}`, "근태목록", rows);
    onNotify("엑셀 파일이 생성되었습니다.");
  };

  const allSelectableIds = useMemo(
    () => filteredLogs.map((r) => r.id),
    [filteredLogs]
  );
  const isAllChecked =
    allSelectableIds.length > 0 &&
    allSelectableIds.every((id) => selectedIds.includes(id));

  const toggleAll = () => {
    if (isAllChecked) {
      setSelectedIds([]);
    } else {
      setSelectedIds(allSelectableIds);
    }
  };

  const toggleOne = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id]
    );
  };

  return (
    <div className="flex flex-col gap-3 h-full">
      {/* 1. 좌상단 Scope 필터 + 2. 우상단 Pipeline 버튼 */}
      <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <HrField label="조회연월">
            <input
              type="month"
              value={data.yearMonth}
              onChange={(e) => {
                if (e.target.value) {
                  void onRefresh({ ym: e.target.value });
                }
              }}
              className="hr-input w-36"
            />
          </HrField>

          <HrField label="부서">
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="hr-select w-36"
            >
              <option value="ALL">전체</option>
              {data.departments.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </HrField>

          <HrField label="인증상태">
            <select
              value={verifyFilter}
              onChange={(e) =>
                setVerifyFilter(e.target.value as "ALL" | HrVerifyStatus)
              }
              className="hr-select w-32"
            >
              <option value="ALL">전체</option>
              <option value="VERIFIED">정상인증</option>
              <option value="VERIFY_REQUIRED">확인필요</option>
            </select>
          </HrField>

          <HrField label="구성원 검색">
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              className="hr-input w-44"
            />
          </HrField>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isManagerOrAdmin ? (
            <button
              type="button"
              onClick={openNewUpsertModal}
              className="hr-btn"
            >
              <PlusSquare className="w-3.5 h-3.5" />
              <span>수기 등록</span>
            </button>
          ) : null}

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

      {/* 3. 중앙 본문 고밀도 근태 목록 그리드 (조치 컬럼 최좌측 배치) */}
      <div className="hr-grid-wrap flex-1 min-h-[380px]">
        <table className="hr-grid">
          <thead>
            <tr>
              <th>조치</th>
              <th className="w-9 text-center">
                <input
                  type="checkbox"
                  aria-label="전체 선택"
                  checked={isAllChecked}
                  onChange={toggleAll}
                />
              </th>
              <th>근무일자</th>
              <th>사번</th>
              <th>성명</th>
              <th>부서</th>
              <th>근무스케줄</th>
              <th>출근시각</th>
              <th>조퇴시각</th>
              <th>퇴근시각</th>
              <th>근로시간</th>
              <th>초과시간</th>
              <th>근무지·거리</th>
              <th>접속IP</th>
              <th>인증상태</th>
              <th>사유·비고</th>
            </tr>
          </thead>
          <tbody>
            {filteredLogs.length === 0 ? (
              <tr>
                <td colSpan={16} className="text-center text-[var(--hr-ink-muted)]">
                  내용 없음
                </td>
              </tr>
            ) : (
              filteredLogs.map((row) => {
                const reasonSummary = [
                  row.earlyLeaveReason ? `조퇴: ${row.earlyLeaveReason}` : "",
                  row.outOfRangeReason ? `위치사유: ${row.outOfRangeReason}` : "",
                  row.note,
                ]
                  .filter(Boolean)
                  .join(" | ");
                const locDistance = row.locationName
                  ? row.distanceMeters !== null
                    ? `${row.locationName} · ${row.distanceMeters}m`
                    : row.locationName
                  : "-";

                return (
                  <tr key={row.id}>
                    <td>
                      <div className="flex items-center gap-1">
                        {isManagerOrAdmin &&
                        row.verifyStatus === "VERIFY_REQUIRED" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleVerifyRows([row.id])}
                            className="hr-btn hr-btn-success hr-btn-sm"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>정상 확정</span>
                          </button>
                        ) : null}
                        {isManagerOrAdmin ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openEditRowModal(row)}
                            className="hr-btn hr-btn-sm"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>시각 보정</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[var(--hr-ink-muted)]">
                            열람
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="text-center">
                      <input
                        type="checkbox"
                        aria-label={`${row.employeeName} ${row.workDate} 선택`}
                        checked={selectedIds.includes(row.id)}
                        onChange={() => toggleOne(row.id)}
                      />
                    </td>
                    <td className="font-mono">{row.workDate}</td>
                    <td className="font-mono text-[var(--hr-ink-sub)]">
                      {row.employeeNo}
                    </td>
                    <td className="font-bold">{row.employeeName}</td>
                    <td>{row.departmentName}</td>
                    <td>{row.scheduleName}</td>
                    <td className="font-mono font-bold">
                      {formatKstTimeHm(row.clockInAt)}
                    </td>
                    <td className="font-mono text-[var(--hr-warning)]">
                      {formatKstTimeHm(row.earlyLeaveAt)}
                    </td>
                    <td className="font-mono font-bold">
                      {formatKstTimeHm(row.clockOutAt)}
                    </td>
                    <td>{formatMinutesAsHoursText(row.workMinutes)}</td>
                    <td
                      className={
                        row.overtimeMinutes > 0
                          ? "font-bold text-[var(--hr-primary)]"
                          : "text-[var(--hr-ink-muted)]"
                      }
                    >
                      {formatMinutesAsHoursText(row.overtimeMinutes)}
                    </td>
                    <td>{locDistance}</td>
                    <td className="font-mono text-[var(--hr-ink-sub)]">
                      {row.clientIp || "-"}
                    </td>
                    <td>
                      <HrBadge
                        label={`${HR_VERIFY_STATUS_LABELS[row.verifyStatus]} · ${
                          HR_VERIFY_METHOD_LABELS[row.verifyMethod]
                        }`}
                        tone={
                          row.verifyStatus === "VERIFIED" ? "accent" : "alert"
                        }
                      />
                    </td>
                    <td title={reasonSummary}>{reasonSummary || "-"}</td>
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
            조회건수 {auditCounts.total}건 = 정상인증 {auditCounts.verified}건 +
            확인필요 {auditCounts.unverified}건
          </span>
          {selectedIds.length > 0 ? (
            <HrBadge label={`선택 ${selectedIds.length}건`} tone="accent" />
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy || !isManagerOrAdmin || selectedIds.length === 0}
            onClick={() => void handleVerifyRows(selectedIds)}
            className="hr-btn hr-btn-success"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>선택건 일괄 정상확정</span>
          </button>
        </div>
      </div>

      {/* 관리자 수기 등록·시각 보정 모달 */}
      {upsertModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <form
            onSubmit={handleSubmitUpsert}
            className="hr-panel w-full max-w-lg p-4 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                {upsertLogId ? "출퇴근 시각 보정" : "수기 등록"}
              </span>
              <button
                type="button"
                onClick={() => setUpsertModalOpen(false)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <HrField label="대상 구성원" required>
                <select
                  value={upsertEmployeeId}
                  onChange={(e) => setUpsertEmployeeId(Number(e.target.value))}
                  disabled={Boolean(upsertLogId)}
                  className="hr-select w-full"
                >
                  {data.directory.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} · {emp.departmentName}
                    </option>
                  ))}
                </select>
              </HrField>

              <HrField label="근무일자" required>
                <input
                  type="date"
                  value={upsertWorkDate}
                  onChange={(e) => setUpsertWorkDate(e.target.value)}
                  disabled={Boolean(upsertLogId)}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="출근시각">
                <input
                  type="time"
                  value={upsertClockInHm}
                  onChange={(e) => setUpsertClockInHm(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="조퇴시각">
                <input
                  type="time"
                  value={upsertEarlyLeaveHm}
                  onChange={(e) => setUpsertEarlyLeaveHm(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="퇴근시각">
                <input
                  type="time"
                  value={upsertClockOutHm}
                  onChange={(e) => setUpsertClockOutHm(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="인증상태" required>
                <select
                  value={upsertVerifyStatus}
                  onChange={(e) =>
                    setUpsertVerifyStatus(e.target.value as HrVerifyStatus)
                  }
                  className="hr-select w-full"
                >
                  <option value="VERIFIED">정상인증</option>
                  <option value="VERIFY_REQUIRED">확인필요</option>
                </select>
              </HrField>
            </div>

            <HrField label="보정 사유·비고">
              <input
                type="text"
                value={upsertNote}
                onChange={(e) => setUpsertNote(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hr-border)]">
              <button
                type="button"
                onClick={() => setUpsertModalOpen(false)}
                className="hr-btn"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={busy}
                className="hr-btn hr-btn-primary"
              >
                저장 확정
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

export default DesktopAttendanceLedgerView;

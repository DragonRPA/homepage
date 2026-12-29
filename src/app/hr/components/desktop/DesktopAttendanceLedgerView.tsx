"use client";

import React, { useMemo, useState } from "react";
import { CalendarCheck2, CalendarDays, CalendarRange, CheckCircle2, Clock, Download, Edit3, PlusSquare, SearchCheck, ShieldAlert, X, XCircle } from "lucide-react";
import { exportHrRowsToXlsx, hrApiFetch } from "@/lib/hrClientApi";
import {
  formatKstTimeHm,
  formatMinutesAsHoursText,
  getKstTodayYmd,
} from "@/lib/hrStandaloneDomain";
import {
  HR_DEVICE_MATCH_STATUS_LABELS,
  HR_OVERTIME_STATUS_LABELS,
  HR_PUNCH_TYPE_LABELS,
  HR_RULE_SOURCE_LABELS,
  HR_VERIFY_METHOD_LABELS,
  HR_VERIFY_STATUS_LABELS,
  type HrAttendanceRecord,
  type HrBootstrapPayload,
  type HrDeviceMatchStatus,
  type HrVerifyStatus,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";
import { DesktopLeaveCalendarDashboard } from "./DesktopLeaveCalendarDashboard";
import { DesktopLeaveHistoryPanel } from "./DesktopLeaveHistoryPanel";
import { DesktopLeavePromotionPanel } from "./DesktopLeavePromotionPanel";
import { DesktopWeeklyApprovalView } from "./DesktopWeeklyApprovalView";

export interface HrDesktopViewProps {
  data: HrBootstrapPayload;
  onRefresh: (override?: {
    ym?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
  }) => Promise<void>;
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
  const isFullScopeWeeklyAdmin = useMemo(() => {
    if (data.user.roleCode === "ADMIN") return true;
    const permGroup = data.permissionGroups.find(
      (g) => g.id === data.myCard?.permissionGroupId
    );
    if (permGroup?.code === "SYS_ADMIN" || permGroup?.code === "HR_MANAGER") {
      return true;
    }
    if (String(data.user.dutyName || "").includes("인사")) {
      return true;
    }
    return false;
  }, [data.user.roleCode, data.user.dutyName, data.myCard?.permissionGroupId, data.permissionGroups]);

  const visibleWeeklyApprovalDepts = useMemo(() => {
    const allWeekly = data.departments.filter(
      (d) => d.attendanceMode === "WEEKLY_APPROVAL"
    );
    if (isFullScopeWeeklyAdmin) return allWeekly;
    return allWeekly.filter((d) => d.leaderEmployeeId === data.user.id);
  }, [data.departments, isFullScopeWeeklyAdmin, data.user.id]);

  const canManageWeeklyApproval =
    isFullScopeWeeklyAdmin || visibleWeeklyApprovalDepts.length > 0;
  const weeklyApprovalDeptCount = visibleWeeklyApprovalDepts.length;

  const [attendanceSubTab, setAttendanceSubTab] = useState<
    "LEDGER" | "WEEKLY_APPROVAL" | "CALENDAR" | "LEAVE_HISTORY" | "PROMOTION"
  >("LEDGER");
  const pendingPromoCount = useMemo(
    () =>
      (data.leavePromotions ?? []).filter((p) =>
        p.planRequired ? p.status !== "PLAN_SUBMITTED" : p.status === "SENT"
      ).length,
    [data.leavePromotions]
  );

  const [companyFilter, setCompanyFilter] = useState<string>("ALL");
  const [deptFilter, setDeptFilter] = useState<string>("ALL");
  const [verifyFilter, setVerifyFilter] = useState<"ALL" | HrVerifyStatus>("ALL");
  const [deviceFilter, setDeviceFilter] = useState<"ALL" | HrDeviceMatchStatus>("ALL");
  const [attemptModalOpen, setAttemptModalOpen] = useState(false);

  // 모바일 로그인 고지문구 편집 모달 상태
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeBody, setNoticeBody] = useState("");
  const [noticeDefaults, setNoticeDefaults] = useState<{ title: string; body: string }>({
    title: "",
    body: "",
  });
  const [noticeLoading, setNoticeLoading] = useState(false);

  // 부정근태 자동검사 모달 상태
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [auditRunning, setAuditRunning] = useState(false);
  const [auditResult, setAuditResult] = useState<{
    yearMonth: string;
    scannedLogs: number;
    scannedAttempts: number;
    highCount: number;
    mediumCount: number;
    findings: Array<{
      id: string;
      severity: "HIGH" | "MEDIUM";
      ruleCode: string;
      ruleLabel: string;
      employeeNo: string;
      employeeName: string;
      departmentName: string;
      occurredAt: string;
      evidence: string;
    }>;
  } | null>(null);
  const [overtimeFilter, setOvertimeFilter] = useState<
    "ALL" | "PENDING" | "APPROVED" | "REJECTED"
  >("ALL");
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

  // 초과근무 건별 승인·반려 모달 상태
  const [otModalRow, setOtModalRow] = useState<HrAttendanceRecord | null>(null);
  const [otApprovedMin, setOtApprovedMin] = useState<number>(0);
  const [otApprovedNightMin, setOtApprovedNightMin] = useState<number>(0);
  const [otDecisionNote, setOtDecisionNote] = useState<string>("");

  const todayYmd = useMemo(() => getKstTodayYmd(), []);
  const [startDate, setStartDate] = useState<string>(() => getKstTodayYmd());
  const [endDate, setEndDate] = useState<string>(() => getKstTodayYmd());

  const empCompanyIdMap = useMemo(() => {
    const map = new Map<number, number | null>();
    for (const e of data.employeeCards) {
      map.set(e.id, e.companyId ?? null);
    }
    for (const e of data.directory) {
      if (!map.has(e.id)) {
        map.set(e.id, e.companyId ?? null);
      }
    }
    return map;
  }, [data.employeeCards, data.directory]);

  const companyNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const c of data.companies) {
      map.set(c.id, c.name);
    }
    return map;
  }, [data.companies]);

  const filteredDepartments = useMemo(() => {
    if (companyFilter === "ALL") return data.departments;
    return data.departments.filter(
      (d) => String(d.companyId ?? "") === companyFilter
    );
  }, [data.departments, companyFilter]);

  const filteredLogs = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return data.attendanceLogs.filter((row) => {
      if (startDate && row.workDate < startDate) {
        return false;
      }
      if (endDate && row.workDate > endDate) {
        return false;
      }
      if (companyFilter !== "ALL") {
        const empCompanyId = empCompanyIdMap.get(row.employeeId);
        if (String(empCompanyId ?? "") !== companyFilter) {
          return false;
        }
      }
      if (deptFilter !== "ALL" && row.departmentName !== deptFilter) {
        return false;
      }
      if (verifyFilter !== "ALL" && row.verifyStatus !== verifyFilter) {
        return false;
      }
      if (deviceFilter !== "ALL") {
        const st = row.deviceMatchStatus || "UNREGISTERED";
        if (st !== deviceFilter) return false;
      }
      if (overtimeFilter !== "ALL" && row.overtimeStatus !== overtimeFilter) {
        return false;
      }
      if (kw) {
        const hay = `${row.employeeNo} ${row.employeeName} ${row.departmentName}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [
    data.attendanceLogs,
    startDate,
    endDate,
    companyFilter,
    empCompanyIdMap,
    deptFilter,
    verifyFilter,
    deviceFilter,
    overtimeFilter,
    keyword,
  ]);

  const punchAttemptLogs = data.punchAttemptLogs ?? [];

  const auditCounts = useMemo(() => {
    const total = filteredLogs.length;
    let verified = 0;
    let unverified = 0;
    let otPending = 0;
    for (const r of filteredLogs) {
      if (r.verifyStatus === "VERIFIED") verified += 1;
      else unverified += 1;
      if (r.overtimeStatus === "PENDING") otPending += 1;
    }
    return { total, verified, unverified, otPending };
  }, [filteredLogs]);

  const selectedPendingOtIds = useMemo(() => {
    const pendingSet = new Set(
      filteredLogs
        .filter((r) => r.overtimeStatus === "PENDING")
        .map((r) => r.id)
    );
    return selectedIds.filter((id) => pendingSet.has(id));
  }, [filteredLogs, selectedIds]);

  const handleRunFraudAudit = async () => {
    if (!isManagerOrAdmin) {
      onError("인사담당자 또는 관리자 권한이 필요합니다.");
      return;
    }
    setAuditModalOpen(true);
    setAuditRunning(true);
    try {
      const res = await hrApiFetch<{
        success: true;
        yearMonth: string;
        scannedLogs: number;
        scannedAttempts: number;
        highCount: number;
        mediumCount: number;
        findings: Array<{
          id: string;
          severity: "HIGH" | "MEDIUM";
          ruleCode: string;
          ruleLabel: string;
          employeeNo: string;
          employeeName: string;
          departmentName: string;
          occurredAt: string;
          evidence: string;
        }>;
      }>("/api/hr/attendance", {
        method: "POST",
        body: JSON.stringify({
          action: "AUDIT_FRAUD",
          yearMonth: data.yearMonth,
          companyId: companyFilter !== "ALL" ? Number(companyFilter) : null,
        }),
      });
      setAuditResult(res);
    } catch (err) {
      onError(err instanceof Error ? err.message : "부정근태 자동검사에 실패했습니다.");
      setAuditModalOpen(false);
    } finally {
      setAuditRunning(false);
    }
  };

  const handleExportAuditExcel = () => {
    if (!auditResult) return;
    const rows = auditResult.findings.map((f) => ({
      위험도: f.severity === "HIGH" ? "위험" : "주의",
      적발유형: f.ruleLabel,
      사번: f.employeeNo,
      성명: f.employeeName,
      부서: f.departmentName,
      발생일시: f.occurredAt,
      비교근거: f.evidence,
    }));
    exportHrRowsToXlsx(`부정근태_자동검사_${auditResult.yearMonth}`, "자동검사결과", rows);
    onNotify("자동검사 결과 엑셀 파일이 생성되었습니다.");
  };

  const openNoticeModal = async () => {
    if (!isManagerOrAdmin) {
      onError("인사담당자 또는 관리자 권한이 필요합니다.");
      return;
    }
    setNoticeModalOpen(true);
    setNoticeLoading(true);
    try {
      const res = await hrApiFetch<{
        success: true;
        mobileFraudNoticeTitle: string;
        mobileFraudNoticeBody: string;
        defaults?: {
          mobileFraudNoticeTitle: string;
          mobileFraudNoticeBody: string;
        };
      }>("/api/hr/settings");
      setNoticeTitle(res.mobileFraudNoticeTitle || "");
      setNoticeBody(res.mobileFraudNoticeBody || "");
      if (res.defaults) {
        setNoticeDefaults({
          title: res.defaults.mobileFraudNoticeTitle,
          body: res.defaults.mobileFraudNoticeBody,
        });
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : "고지문구 조회에 실패했습니다.");
    } finally {
      setNoticeLoading(false);
    }
  };

  const handleSaveNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/settings", {
        method: "POST",
        body: JSON.stringify({
          mobileFraudNoticeTitle: noticeTitle.trim(),
          mobileFraudNoticeBody: noticeBody.trim(),
        }),
      });
      setNoticeModalOpen(false);
      onNotify("모바일 로그인 고지문구가 저장되었습니다.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "고지문구 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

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

  const openOvertimeModal = (row: HrAttendanceRecord) => {
    if (!isManagerOrAdmin) {
      onError("관리자 또는 부서관리자 권한이 필요합니다.");
      return;
    }
    setOtModalRow(row);
    setOtApprovedMin(
      row.overtimeStatus === "APPROVED"
        ? row.approvedOvertimeMinutes
        : row.overtimeMinutes
    );
    setOtApprovedNightMin(
      row.overtimeStatus === "APPROVED"
        ? row.approvedNightMinutes
        : row.nightMinutes
    );
    setOtDecisionNote(row.overtimeDecisionNote || "");
  };

  const handleOvertimeDecideSingle = async (decision: "APPROVED" | "REJECTED") => {
    if (!otModalRow) return;
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/attendance", {
        method: "POST",
        body: JSON.stringify({
          action: "ADMIN_OVERTIME_DECIDE",
          id: otModalRow.id,
          decision,
          approvedOvertimeMinutes:
            decision === "APPROVED" ? Math.max(0, Math.round(otApprovedMin)) : 0,
          approvedNightMinutes:
            decision === "APPROVED" ? Math.max(0, Math.round(otApprovedNightMin)) : 0,
          note: otDecisionNote.trim(),
        }),
      });
      setOtModalRow(null);
      onNotify(
        decision === "APPROVED"
          ? "초과근무 승인이 확정되었습니다."
          : "초과근무가 반려 처리되었습니다."
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "초과근무 승인 처리에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleOvertimeBatchApprove = async (ids: number[]) => {
    if (!isManagerOrAdmin) {
      onError("관리자 또는 부서관리자 권한이 필요합니다.");
      return;
    }
    if (ids.length === 0) {
      onError("일괄 승인할 초과 승인대기 건을 선택하십시오.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/attendance", {
        method: "POST",
        body: JSON.stringify({
          action: "ADMIN_OVERTIME_DECIDE",
          ids,
          decision: "APPROVED",
        }),
      });
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
      onNotify(`${ids.length}건 초과근무 일괄 승인이 완료되었습니다.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "초과근무 일괄 승인에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleExportExcel = () => {
    const rows = filteredLogs.map((r) => ({
      근무일자: r.workDate,
      회사: companyNameById.get(empCompanyIdMap.get(r.employeeId) ?? -1) || "-",
      사번: r.employeeNo,
      성명: r.employeeName,
      부서: r.departmentName,
      근무기준: HR_RULE_SOURCE_LABELS[r.ruleSource] || "기본기준",
      적용기준: `${HR_RULE_SOURCE_LABELS[r.ruleSource]} · 일 ${Number(
        ((r.scheduledMinutes || 480) / 60).toFixed(1)
      )}h`,
      출근시각: formatKstTimeHm(r.clockInAt),
      퇴근시각: formatKstTimeHm(r.clockOutAt),
      근로시간: formatMinutesAsHoursText(r.workMinutes),
      발생초과: formatMinutesAsHoursText(r.overtimeMinutes),
      야간시간: formatMinutesAsHoursText(r.nightMinutes),
      초과승인: HR_OVERTIME_STATUS_LABELS[r.overtimeStatus],
      인정초과: formatMinutesAsHoursText(r.approvedOvertimeMinutes),
      인정야간: formatMinutesAsHoursText(r.approvedNightMinutes),
      근무지: r.locationName || "-",
      거리m: r.distanceMeters !== null ? r.distanceMeters : "-",
      접속IP: r.clientIp || "-",
      단말기상태: HR_DEVICE_MATCH_STATUS_LABELS[r.deviceMatchStatus || "UNREGISTERED"],
      단말기ID: r.deviceUid || "-",
      단말기명: r.deviceLabel || "-",
      인증상태: HR_VERIFY_STATUS_LABELS[r.verifyStatus],
      인증방식: HR_VERIFY_METHOD_LABELS[r.verifyMethod],
      사유비고:
        [r.outOfRangeReason, r.overtimeDecisionNote, r.note]
          .filter(Boolean)
          .join(" / ") || "-",
    }));
    exportHrRowsToXlsx(`근태목록_${startDate}_${endDate}`, "근태목록", rows);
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
      {/* 상단 서브탭 전환 바 */}
      <div className="hr-subbar p-1.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setAttendanceSubTab("LEDGER")}
          className={`hr-btn whitespace-nowrap ${
            attendanceSubTab === "LEDGER" ? "hr-btn-primary" : ""
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>출퇴근 현황</span>
        </button>
        {canManageWeeklyApproval ? (
          <button
            type="button"
            onClick={() => setAttendanceSubTab("WEEKLY_APPROVAL")}
            className={`hr-btn whitespace-nowrap ${
              attendanceSubTab === "WEEKLY_APPROVAL" ? "hr-btn-primary" : ""
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>주간 근태 승인</span>
            {weeklyApprovalDeptCount > 0 ? (
              <HrBadge label={`${weeklyApprovalDeptCount}개 조직`} tone="accent" />
            ) : null}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setAttendanceSubTab("CALENDAR")}
          className={`hr-btn whitespace-nowrap ${
            attendanceSubTab === "CALENDAR" ? "hr-btn-primary" : ""
          }`}
        >
          <CalendarRange className="w-3.5 h-3.5" />
          <span>휴가·휴직 캘린더</span>
        </button>
        <button
          type="button"
          onClick={() => setAttendanceSubTab("LEAVE_HISTORY")}
          className={`hr-btn whitespace-nowrap ${
            attendanceSubTab === "LEAVE_HISTORY" ? "hr-btn-primary" : ""
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" />
          <span>연차 관리·사용이력</span>
        </button>
        <button
          type="button"
          onClick={() => setAttendanceSubTab("PROMOTION")}
          className={`hr-btn whitespace-nowrap ${
            attendanceSubTab === "PROMOTION" ? "hr-btn-primary" : ""
          }`}
        >
          <CalendarCheck2 className="w-3.5 h-3.5" />
          <span>연차사용 촉진</span>
          {pendingPromoCount > 0 ? (
            <HrBadge label={`${pendingPromoCount}건`} tone="alert" />
          ) : null}
        </button>
      </div>

      {attendanceSubTab === "WEEKLY_APPROVAL" && canManageWeeklyApproval ? (
        <DesktopWeeklyApprovalView
          data={data}
          onRefresh={onRefresh}
          onError={onError}
          onNotify={onNotify}
        />
      ) : attendanceSubTab === "CALENDAR" ? (
        <DesktopLeaveCalendarDashboard
          data={data}
          onRefresh={onRefresh}
          onError={onError}
          onNotify={onNotify}
        />
      ) : attendanceSubTab === "LEAVE_HISTORY" ? (
        <DesktopLeaveHistoryPanel
          data={data}
          onRefresh={onRefresh}
          onError={onError}
          onNotify={onNotify}
        />
      ) : attendanceSubTab === "PROMOTION" ? (
        <DesktopLeavePromotionPanel
          data={data}
          onRefresh={onRefresh}
          onError={onError}
          onNotify={onNotify}
        />
      ) : (
        <>
      {/* 1. 좌상단 Scope 필터 + 2. 우상단 Pipeline 버튼 */}
      <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <HrField label="시작일">
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                const nextStart = e.target.value;
                if (!nextStart) return;
                const nextEnd = endDate && endDate < nextStart ? nextStart : endDate;
                setStartDate(nextStart);
                if (nextEnd !== endDate) setEndDate(nextEnd);
                void onRefresh({ startDate: nextStart, endDate: nextEnd });
              }}
              className="hr-input w-36"
            />
          </HrField>

          <HrField label="종료일">
            <input
              type="date"
              value={endDate}
              min={startDate}
              onChange={(e) => {
                const nextEnd = e.target.value;
                if (!nextEnd) return;
                const nextStart = startDate && startDate > nextEnd ? nextEnd : startDate;
                setEndDate(nextEnd);
                if (nextStart !== startDate) setStartDate(nextStart);
                void onRefresh({ startDate: nextStart, endDate: nextEnd });
              }}
              className="hr-input w-36"
            />
          </HrField>

          <HrField label="회사">
            <select
              value={companyFilter}
              onChange={(e) => {
                setCompanyFilter(e.target.value);
                setDeptFilter("ALL");
              }}
              className="hr-select w-44"
            >
              <option value="ALL">전체</option>
              {data.companies.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  [{c.companyType === "HQ" ? "본사" : "자회사"}] {c.name}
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
              {filteredDepartments.map((d) => (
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

          <HrField label="단말기">
            <select
              value={deviceFilter}
              onChange={(e) =>
                setDeviceFilter(e.target.value as "ALL" | HrDeviceMatchStatus)
              }
              className="hr-select w-32"
            >
              <option value="ALL">전체</option>
              <option value="MATCHED">단말일치</option>
              <option value="UNREGISTERED">미등록</option>
              <option value="DEVICE_MISMATCH">단말불일치</option>
              <option value="SHARED_DEVICE">타인기기</option>
            </select>
          </HrField>

          <HrField label="초과승인 상태">
            <select
              value={overtimeFilter}
              onChange={(e) =>
                setOvertimeFilter(
                  e.target.value as "ALL" | "PENDING" | "APPROVED" | "REJECTED"
                )
              }
              className="hr-select w-36"
            >
              <option value="ALL">전체</option>
              <option value="PENDING">초과 승인대기</option>
              <option value="APPROVED">초과 승인완료</option>
              <option value="REJECTED">초과 반려</option>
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
              disabled={auditRunning}
              onClick={() => void handleRunFraudAudit()}
              className="hr-btn hr-btn-primary whitespace-nowrap"
            >
              <SearchCheck className="w-3.5 h-3.5" />
              <span>{auditRunning ? "검사 중" : "부정근태 자동검사"}</span>
            </button>
          ) : null}

          {isManagerOrAdmin ? (
            <button
              type="button"
              onClick={() => void openNoticeModal()}
              className="hr-btn whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>고지문구 편집</span>
            </button>
          ) : null}

          {isManagerOrAdmin ? (
            <button
              type="button"
              onClick={() => setAttemptModalOpen(true)}
              className={`hr-btn whitespace-nowrap ${
                punchAttemptLogs.length > 0 ? "hr-btn-danger" : ""
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>차단 시도이력 {punchAttemptLogs.length}건</span>
            </button>
          ) : null}

          {isManagerOrAdmin ? (
            <button
              type="button"
              onClick={openNewUpsertModal}
              className="hr-btn whitespace-nowrap"
            >
              <PlusSquare className="w-3.5 h-3.5" />
              <span>수기 등록</span>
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

      {/* 3. 중앙 본문 고밀도 근태 목록 그리드 (조치 컬럼 최좌측 배치) */}
      <div className="hr-grid-wrap flex-1 min-h-[380px]">
        <table className="hr-grid">
          <thead>
            <tr>
              <th className="whitespace-nowrap">조치</th>
              <th className="w-9 text-center whitespace-nowrap">
                <input
                  type="checkbox"
                  aria-label="전체 선택"
                  checked={isAllChecked}
                  onChange={toggleAll}
                />
              </th>
              <th className="whitespace-nowrap">근무일자</th>
              <th className="whitespace-nowrap">사번</th>
              <th className="whitespace-nowrap">성명</th>
              <th className="whitespace-nowrap">부서</th>
              <th className="whitespace-nowrap">적용기준</th>
              <th className="whitespace-nowrap">출근시각</th>
              <th className="whitespace-nowrap">퇴근시각</th>
              <th className="whitespace-nowrap">근로시간</th>
              <th className="whitespace-nowrap">발생초과</th>
              <th className="whitespace-nowrap">야간</th>
              <th className="whitespace-nowrap">초과승인</th>
              <th className="whitespace-nowrap">근무지·거리</th>
              <th className="whitespace-nowrap">접속IP</th>
              <th className="whitespace-nowrap">단말기</th>
              <th className="whitespace-nowrap">인증상태</th>
              <th className="whitespace-nowrap">사유·비고</th>
            </tr>
          </thead>
          <tbody>
            {filteredLogs.length === 0 ? (
              <tr>
                <td
                  colSpan={18}
                  className="text-center text-[var(--hr-ink-muted)] whitespace-nowrap"
                >
                  내용 없음
                </td>
              </tr>
            ) : (
              filteredLogs.map((row) => {
                const reasonSummary = [
                  row.outOfRangeReason ? `위치사유: ${row.outOfRangeReason}` : "",
                  row.overtimeDecisionNote
                    ? `초과결정: ${row.overtimeDecisionNote}`
                    : "",
                  row.note,
                ]
                  .filter(Boolean)
                  .join(" | ");
                const locDistance = row.locationName
                  ? row.distanceMeters !== null
                    ? `${row.locationName} · ${row.distanceMeters}m`
                    : row.locationName
                  : "-";
                const scheduledHoursLabel = Number(
                  ((row.scheduledMinutes || 480) / 60).toFixed(1)
                );
                const approvedTotalText = [
                  row.approvedOvertimeMinutes > 0
                    ? `연장 ${formatMinutesAsHoursText(row.approvedOvertimeMinutes)}`
                    : "",
                  row.approvedNightMinutes > 0
                    ? `야간 ${formatMinutesAsHoursText(row.approvedNightMinutes)}`
                    : "",
                ]
                  .filter(Boolean)
                  .join(" / ");

                return (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap">
                      <div className="flex items-center gap-1 whitespace-nowrap">
                        {isManagerOrAdmin && row.overtimeStatus !== "NONE" ? (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => openOvertimeModal(row)}
                              className="hr-btn hr-btn-primary hr-btn-sm whitespace-nowrap"
                            >
                              <Clock className="w-3 h-3" />
                              <span>초과승인</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => openOvertimeModal(row)}
                              className="hr-btn hr-btn-danger hr-btn-sm whitespace-nowrap"
                            >
                              <XCircle className="w-3 h-3" />
                              <span>반려</span>
                            </button>
                          </>
                        ) : null}
                        {isManagerOrAdmin &&
                        row.verifyStatus === "VERIFY_REQUIRED" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleVerifyRows([row.id])}
                            className="hr-btn hr-btn-success hr-btn-sm whitespace-nowrap"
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
                            className="hr-btn hr-btn-sm whitespace-nowrap"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>시각 보정</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[var(--hr-ink-muted)] whitespace-nowrap">
                            열람
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="text-center whitespace-nowrap">
                      <input
                        type="checkbox"
                        aria-label={`${row.employeeName} ${row.workDate} 선택`}
                        checked={selectedIds.includes(row.id)}
                        onChange={() => toggleOne(row.id)}
                      />
                    </td>
                    <td className="font-mono whitespace-nowrap">{row.workDate}</td>
                    <td className="font-mono text-[var(--hr-ink-sub)] whitespace-nowrap">
                      {row.employeeNo}
                    </td>
                    <td className="font-bold whitespace-nowrap">
                      {row.employeeName}
                    </td>
                    <td className="whitespace-nowrap">{row.departmentName}</td>
                    <td
                      className="whitespace-nowrap"
                      title={HR_RULE_SOURCE_LABELS[row.ruleSource] || "기본기준"}
                    >
                      <span className="text-xs font-semibold">
                        {HR_RULE_SOURCE_LABELS[row.ruleSource]}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--hr-ink-sub)] ml-1">
                        일 {scheduledHoursLabel}h
                      </span>
                    </td>
                    <td className="font-mono font-bold whitespace-nowrap">
                      {formatKstTimeHm(row.clockInAt)}
                    </td>
                    <td className="font-mono font-bold whitespace-nowrap">
                      {formatKstTimeHm(row.clockOutAt)}
                    </td>
                    <td className="whitespace-nowrap">
                      {formatMinutesAsHoursText(row.workMinutes)}
                    </td>
                    <td
                      className={`whitespace-nowrap ${
                        row.overtimeMinutes > 0
                          ? "font-bold text-[var(--hr-primary)]"
                          : "text-[var(--hr-ink-muted)]"
                      }`}
                    >
                      {row.overtimeMinutes > 0
                        ? formatMinutesAsHoursText(row.overtimeMinutes)
                        : "-"}
                      {row.isHolidayWork ? (
                        <span className="ml-1 inline-flex items-center px-1 h-4 rounded text-[10px] font-semibold border border-amber-500 text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/40 whitespace-nowrap">
                          휴일
                        </span>
                      ) : null}
                    </td>
                    <td
                      className={`whitespace-nowrap ${
                        row.nightMinutes > 0
                          ? "font-bold text-[var(--hr-primary)]"
                          : "text-[var(--hr-ink-muted)]"
                      }`}
                    >
                      {row.nightMinutes > 0
                        ? formatMinutesAsHoursText(row.nightMinutes)
                        : "-"}
                    </td>
                    <td className="whitespace-nowrap">
                      {row.overtimeStatus === "NONE" ? (
                        <span className="text-[var(--hr-ink-muted)]">-</span>
                      ) : row.overtimeStatus === "PENDING" ? (
                        <span className="inline-flex items-center px-1.5 h-5 rounded text-[11px] font-semibold border border-amber-500 text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/40 whitespace-nowrap shrink-0">
                          {HR_OVERTIME_STATUS_LABELS[row.overtimeStatus]}
                        </span>
                      ) : row.overtimeStatus === "APPROVED" ? (
                        <span className="inline-flex items-center px-1.5 h-5 rounded text-[11px] font-semibold border border-emerald-600 text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/40 whitespace-nowrap shrink-0">
                          {HR_OVERTIME_STATUS_LABELS[row.overtimeStatus]}
                          {approvedTotalText ? ` · ${approvedTotalText}` : ""}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-1.5 h-5 rounded text-[11px] font-semibold border border-red-600 text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-950/40 whitespace-nowrap shrink-0">
                          {HR_OVERTIME_STATUS_LABELS[row.overtimeStatus]}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap">{locDistance}</td>
                    <td className="font-mono text-[var(--hr-ink-sub)] whitespace-nowrap">
                      {row.clientIp || "-"}
                    </td>
                    <td className="whitespace-nowrap">
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        <HrBadge
                          label={
                            HR_DEVICE_MATCH_STATUS_LABELS[
                              row.deviceMatchStatus || "UNREGISTERED"
                            ]
                          }
                          tone={
                            row.deviceMatchStatus === "MATCHED"
                              ? "accent"
                              : row.deviceMatchStatus === "DEVICE_MISMATCH" ||
                                row.deviceMatchStatus === "SHARED_DEVICE"
                              ? "alert"
                              : "neutral"
                          }
                        />
                        {row.deviceUid ? (
                          <span
                            className="text-[11px] font-mono text-[var(--hr-ink-muted)]"
                            title={`${row.deviceLabel || ""} (${row.deviceUid})`}
                          >
                            {row.deviceUid}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="whitespace-nowrap">
                      <HrBadge
                        label={`${HR_VERIFY_STATUS_LABELS[row.verifyStatus]} · ${
                          HR_VERIFY_METHOD_LABELS[row.verifyMethod]
                        }`}
                        tone={
                          row.verifyStatus === "VERIFIED" ? "accent" : "alert"
                        }
                      />
                    </td>
                    <td className="whitespace-nowrap" title={reasonSummary}>
                      {reasonSummary || "-"}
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
            조회건수 {auditCounts.total}건 = 정상인증 {auditCounts.verified}건 +
            확인필요 {auditCounts.unverified}건
          </span>
          <span
            className={`inline-flex items-center px-1.5 h-5 rounded text-[11px] font-semibold border whitespace-nowrap ${
              auditCounts.otPending > 0
                ? "border-amber-500 text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/40"
                : "border-[var(--hr-border)] text-[var(--hr-ink-muted)]"
            }`}
          >
            초과 승인대기 {auditCounts.otPending}건
          </span>
          {selectedIds.length > 0 ? (
            <HrBadge label={`선택 ${selectedIds.length}건`} tone="accent" />
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={
              busy || !isManagerOrAdmin || selectedPendingOtIds.length === 0
            }
            onClick={() =>
              void handleOvertimeBatchApprove(selectedPendingOtIds)
            }
            className="hr-btn hr-btn-primary whitespace-nowrap"
          >
            <Clock className="w-4 h-4" />
            <span>
              선택 초과근무 일괄승인
              {selectedPendingOtIds.length > 0
                ? ` (${selectedPendingOtIds.length})`
                : ""}
            </span>
          </button>
          <button
            type="button"
            disabled={busy || !isManagerOrAdmin || selectedIds.length === 0}
            onClick={() => void handleVerifyRows(selectedIds)}
            className="hr-btn hr-btn-success whitespace-nowrap"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>선택건 일괄 정상확정</span>
          </button>
        </div>
      </div>

      {/* 초과근무 건별 승인·반려 모달 */}
      {otModalRow ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <div className="hr-panel w-full max-w-md p-4 flex flex-col gap-3.5">
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                초과근무 승인 · {otModalRow.employeeName} ({otModalRow.workDate})
              </span>
              <button
                type="button"
                onClick={() => setOtModalRow(null)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-mono p-2.5 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-sub)]">
              <div className="whitespace-nowrap">
                발생 초과분: {otModalRow.overtimeMinutes}분 (
                {formatMinutesAsHoursText(otModalRow.overtimeMinutes)})
              </div>
              <div className="whitespace-nowrap">
                발생 야간분: {otModalRow.nightMinutes}분 (
                {formatMinutesAsHoursText(otModalRow.nightMinutes)})
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <HrField label="인정 초과분">
                <input
                  type="number"
                  min={0}
                  step={10}
                  value={otApprovedMin}
                  onChange={(e) => setOtApprovedMin(Number(e.target.value))}
                  className="hr-input w-full font-mono"
                />
              </HrField>

              <HrField label="인정 야간분">
                <input
                  type="number"
                  min={0}
                  step={10}
                  value={otApprovedNightMin}
                  onChange={(e) => setOtApprovedNightMin(Number(e.target.value))}
                  className="hr-input w-full font-mono"
                />
              </HrField>
            </div>

            <HrField label="결정 사유">
              <input
                type="text"
                value={otDecisionNote}
                onChange={(e) => setOtDecisionNote(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hr-border)]">
              <button
                type="button"
                onClick={() => setOtModalRow(null)}
                className="hr-btn whitespace-nowrap"
              >
                취소
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleOvertimeDecideSingle("REJECTED")}
                className="hr-btn hr-btn-danger whitespace-nowrap"
              >
                반려 확정
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleOvertimeDecideSingle("APPROVED")}
                className="hr-btn hr-btn-primary whitespace-nowrap"
              >
                승인 확정
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 부정근태 자동검사 결과 모달 */}
      {auditModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <div className="hr-panel w-full max-w-6xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                부정근태 자동검사 결과 ({auditResult?.yearMonth || data.yearMonth})
              </span>
              <div className="flex items-center gap-2">
                {auditResult && auditResult.findings.length > 0 ? (
                  <button
                    type="button"
                    onClick={handleExportAuditExcel}
                    className="hr-btn hr-btn-sm whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>결과 엑셀</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setAuditModalOpen(false)}
                  className="hr-btn hr-btn-sm"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {auditRunning || !auditResult ? (
              <div className="py-10 text-center text-xs text-[var(--hr-ink-muted)]">
                단말기 ID · 차단 이력 · 기기변경 · 위치이탈 · 시각패턴 교차 검사 중
              </div>
            ) : (
              <>
                <div className="hr-subbar px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="whitespace-nowrap">
                    검사 대상: 근태 {auditResult.scannedLogs}건 · 차단 시도{" "}
                    {auditResult.scannedAttempts}건
                  </span>
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <HrBadge
                      label={`위험 ${auditResult.highCount}건`}
                      tone={auditResult.highCount > 0 ? "alert" : "neutral"}
                    />
                    <HrBadge
                      label={`주의 ${auditResult.mediumCount}건`}
                      tone={auditResult.mediumCount > 0 ? "accent" : "neutral"}
                    />
                  </div>
                </div>

                <div className="hr-grid-wrap max-h-[60vh] overflow-auto">
                  <table className="hr-grid">
                    <thead>
                      <tr>
                        <th className="whitespace-nowrap">위험도</th>
                        <th className="whitespace-nowrap">적발 유형</th>
                        <th className="whitespace-nowrap">대상 임직원</th>
                        <th className="whitespace-nowrap">부서</th>
                        <th className="whitespace-nowrap">발생일시</th>
                        <th className="whitespace-nowrap">비교 근거 (단말ID · IP · 관련자)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditResult.findings.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="text-center text-[var(--hr-ink-muted)] py-6"
                          >
                            이상 징후가 발견되지 않았습니다.
                          </td>
                        </tr>
                      ) : (
                        auditResult.findings.map((f) => (
                          <tr key={f.id}>
                            <td className="whitespace-nowrap">
                              <HrBadge
                                label={f.severity === "HIGH" ? "위험" : "주의"}
                                tone={f.severity === "HIGH" ? "alert" : "accent"}
                              />
                            </td>
                            <td className="whitespace-nowrap font-bold">{f.ruleLabel}</td>
                            <td className="whitespace-nowrap font-bold">
                              {f.employeeName} ({f.employeeNo})
                            </td>
                            <td className="whitespace-nowrap">{f.departmentName}</td>
                            <td className="whitespace-nowrap font-mono">{f.occurredAt}</td>
                            <td className="!whitespace-pre-wrap text-xs">{f.evidence}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}

      {/* 모바일 로그인 고지문구 편집 모달 */}
      {noticeModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <form
            onSubmit={handleSaveNotice}
            className="hr-panel w-full max-w-xl p-4 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                모바일 로그인 고지문구 편집
              </span>
              <button
                type="button"
                onClick={() => setNoticeModalOpen(false)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {noticeLoading ? (
              <div className="py-6 text-center text-xs text-[var(--hr-ink-muted)]">
                불러오는 중
              </div>
            ) : (
              <>
                <HrField label="고지 제목">
                  <input
                    type="text"
                    value={noticeTitle}
                    onChange={(e) => setNoticeTitle(e.target.value)}
                    className="hr-input w-full"
                  />
                </HrField>

                <HrField label="고지 내용 (비워두면 모바일 로그인 화면에서 숨김)">
                  <textarea
                    rows={7}
                    value={noticeBody}
                    onChange={(e) => setNoticeBody(e.target.value)}
                    className="hr-textarea w-full text-xs leading-relaxed"
                  />
                </HrField>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--hr-border)]">
                  <button
                    type="button"
                    disabled={busy || !noticeDefaults.body}
                    onClick={() => {
                      setNoticeTitle(noticeDefaults.title);
                      setNoticeBody(noticeDefaults.body);
                    }}
                    className="hr-btn"
                  >
                    기본 문구 복원
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setNoticeModalOpen(false)}
                      className="hr-btn"
                    >
                      취소
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="hr-btn hr-btn-primary"
                    >
                      저장
                    </button>
                  </div>
                </div>
              </>
            )}
          </form>
        </div>
      ) : null}

      {/* 차단된 단말기 불일치·타인기기 시도 이력 모달 */}
      {attemptModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <div className="hr-panel w-full max-w-6xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                단말기 불일치·부정 출퇴근 차단 이력 ({punchAttemptLogs.length}건)
              </span>
              <button
                type="button"
                onClick={() => setAttemptModalOpen(false)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="hr-grid-wrap max-h-[65vh] overflow-auto">
              <table className="hr-grid">
                <thead>
                  <tr>
                    <th className="whitespace-nowrap">시도 시각</th>
                    <th className="whitespace-nowrap">대상 계정</th>
                    <th className="whitespace-nowrap">부서</th>
                    <th className="whitespace-nowrap">구분</th>
                    <th className="whitespace-nowrap">차단 사유</th>
                    <th className="whitespace-nowrap">단말기 소유자</th>
                    <th className="whitespace-nowrap">시도 단말기</th>
                    <th className="whitespace-nowrap">등록 단말기</th>
                    <th className="whitespace-nowrap">접속IP</th>
                    <th className="whitespace-nowrap">상세 내역</th>
                  </tr>
                </thead>
                <tbody>
                  {punchAttemptLogs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        className="text-center text-[var(--hr-ink-muted)] whitespace-nowrap"
                      >
                        차단된 시도 이력이 없습니다.
                      </td>
                    </tr>
                  ) : (
                    punchAttemptLogs.map((log) => {
                      const kst = new Date(
                        new Date(log.createdAt).getTime() + 9 * 60 * 60 * 1000
                      )
                        .toISOString()
                        .slice(0, 16)
                        .replace("T", " ");
                      const reasonLabel =
                        log.blockReason === "SHARED_DEVICE"
                          ? "타인기기 공유"
                          : log.blockReason === "BIOMETRIC_FAILED"
                          ? "생체인증 실패"
                          : "단말기 불일치";
                      return (
                        <tr key={log.id}>
                          <td className="whitespace-nowrap font-mono">{kst}</td>
                          <td className="whitespace-nowrap font-bold">
                            {log.employeeName} ({log.employeeNo})
                          </td>
                          <td className="whitespace-nowrap">{log.departmentName}</td>
                          <td className="whitespace-nowrap">
                            {HR_PUNCH_TYPE_LABELS[log.punchType] || log.punchType}
                          </td>
                          <td className="whitespace-nowrap">
                            <HrBadge label={reasonLabel} tone="alert" />
                          </td>
                          <td className="whitespace-nowrap font-bold text-[var(--hr-danger)]">
                            {log.deviceOwnerName || "-"}
                          </td>
                          <td className="whitespace-nowrap font-mono">
                            {log.attemptedDeviceUid || "-"}{" "}
                            {log.attemptedDeviceLabel ? `(${log.attemptedDeviceLabel})` : ""}
                          </td>
                          <td className="whitespace-nowrap font-mono">
                            {log.registeredDeviceUid || "-"}
                          </td>
                          <td className="whitespace-nowrap font-mono">
                            {log.clientIp || "-"}
                          </td>
                          <td className="whitespace-nowrap">{log.detailMessage}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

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
                className="hr-btn whitespace-nowrap"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={busy}
                className="hr-btn hr-btn-primary whitespace-nowrap"
              >
                저장 확정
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

export default DesktopAttendanceLedgerView;

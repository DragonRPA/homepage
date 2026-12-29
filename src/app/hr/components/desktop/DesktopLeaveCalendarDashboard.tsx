"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Baby,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  PauseCircle,
  Plus,
  RefreshCw,
  Shield,
  Users,
  X,
} from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import {
  calculateLeaveDeductDays,
  getKstTodayYmd,
} from "@/lib/hrStandaloneDomain";
import {
  HR_APPROVAL_STATUS_LABELS,
  HR_REQUEST_TYPE_LABELS,
  type HrRequestType,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";
import type { HrDesktopViewProps } from "./DesktopAttendanceLedgerView";

type CalendarViewMode = "MONTH" | "WEEK" | "DAY";
type CategoryFilter = "ALL" | "ANNUAL_HALF" | "SPECIAL_LEAVE" | "LOA";
type StatusFilter = "APPROVED" | "APPROVED_PENDING" | "ALL";

const LEAVE_CALENDAR_TYPES: HrRequestType[] = [
  "ANNUAL",
  "HALF_AM",
  "HALF_PM",
  "FAMILY_EVENT",
  "SUBSTITUTE_LEAVE",
  "MATERNITY_LEAVE",
  "SICK_LEAVE",
  "MILITARY_TRAINING",
  "PARENTAL_LEAVE",
  "MILITARY_LOA",
  "SICK_LOA",
];

const LEAVE_CALENDAR_TYPE_SET = new Set<HrRequestType>(LEAVE_CALENDAR_TYPES);

const ANNUAL_HALF_TYPES = new Set<HrRequestType>([
  "ANNUAL",
  "HALF_AM",
  "HALF_PM",
]);

const SPECIAL_LEAVE_TYPES = new Set<HrRequestType>([
  "FAMILY_EVENT",
  "SUBSTITUTE_LEAVE",
  "MATERNITY_LEAVE",
  "SICK_LEAVE",
  "MILITARY_TRAINING",
]);

const LOA_TYPES = new Set<HrRequestType>([
  "PARENTAL_LEAVE",
  "MILITARY_LOA",
  "SICK_LOA",
]);

interface TypeVisualStyle {
  label: string;
  shortLabel: string;
  dotColor: string;
  chipBg: string;
  chipText: string;
  barBg: string;
  barBorder: string;
  barText: string;
  kind: "dot" | "half_am" | "half_pm" | "square" | "diamond" | "baby" | "shield" | "pause" | "refresh";
}

const TYPE_STYLES: Record<string, TypeVisualStyle> = {
  ANNUAL: {
    label: "연차",
    shortLabel: "연차",
    dotColor: "#7c3aed",
    chipBg: "#f5f3ff",
    chipText: "#5b21b6",
    barBg: "#ede9fe",
    barBorder: "#c4b5fd",
    barText: "#5b21b6",
    kind: "dot",
  },
  HALF_AM: {
    label: "오전반차",
    shortLabel: "오전반차",
    dotColor: "#7c3aed",
    chipBg: "#f5f3ff",
    chipText: "#5b21b6",
    barBg: "#ede9fe",
    barBorder: "#c4b5fd",
    barText: "#5b21b6",
    kind: "half_am",
  },
  HALF_PM: {
    label: "오후반차",
    shortLabel: "오후반차",
    dotColor: "#7c3aed",
    chipBg: "#f5f3ff",
    chipText: "#5b21b6",
    barBg: "#ede9fe",
    barBorder: "#c4b5fd",
    barText: "#5b21b6",
    kind: "half_pm",
  },
  SICK_LEAVE: {
    label: "병가",
    shortLabel: "병가",
    dotColor: "#16a34a",
    chipBg: "#f0fdf4",
    chipText: "#166534",
    barBg: "#dcfce7",
    barBorder: "#86efac",
    barText: "#166534",
    kind: "square",
  },
  FAMILY_EVENT: {
    label: "경조휴가",
    shortLabel: "경조",
    dotColor: "#ea580c",
    chipBg: "#fff7ed",
    chipText: "#9a3412",
    barBg: "#ffedd5",
    barBorder: "#fdba74",
    barText: "#9a3412",
    kind: "diamond",
  },
  SUBSTITUTE_LEAVE: {
    label: "대체휴무",
    shortLabel: "대체휴무",
    dotColor: "#0284c7",
    chipBg: "#f0f9ff",
    chipText: "#075985",
    barBg: "#e0f2fe",
    barBorder: "#7dd3fc",
    barText: "#075985",
    kind: "refresh",
  },
  MATERNITY_LEAVE: {
    label: "출산휴가",
    shortLabel: "출산",
    dotColor: "#db2777",
    chipBg: "#fdf2f8",
    chipText: "#9d174d",
    barBg: "#fce7f3",
    barBorder: "#f9a8d4",
    barText: "#9d174d",
    kind: "baby",
  },
  MILITARY_TRAINING: {
    label: "병역(예비군)",
    shortLabel: "병역",
    dotColor: "#475569",
    chipBg: "#f1f5f9",
    chipText: "#334155",
    barBg: "#e2e8f0",
    barBorder: "#94a3b8",
    barText: "#1e293b",
    kind: "shield",
  },
  PARENTAL_LEAVE: {
    label: "육아휴직",
    shortLabel: "육아휴직",
    dotColor: "#e11d48",
    chipBg: "#fff1f2",
    chipText: "#9f1239",
    barBg: "#fce7f3",
    barBorder: "#f9a8d4",
    barText: "#9d174d",
    kind: "baby",
  },
  MILITARY_LOA: {
    label: "병역휴직",
    shortLabel: "병역휴직",
    dotColor: "#2563eb",
    chipBg: "#eff6ff",
    chipText: "#1e40af",
    barBg: "#dbeafe",
    barBorder: "#93c5fd",
    barText: "#1e3a8a",
    kind: "shield",
  },
  SICK_LOA: {
    label: "병가휴직",
    shortLabel: "병가휴직",
    dotColor: "#0d9488",
    chipBg: "#f0fdfa",
    chipText: "#115e59",
    barBg: "#ccfbf1",
    barBorder: "#5eead4",
    barText: "#115e59",
    kind: "pause",
  },
};

function TypeGlyph({ type, size = 12 }: { type: HrRequestType; size?: number }) {
  const st = TYPE_STYLES[type] || TYPE_STYLES.ANNUAL;
  if (st.kind === "dot") {
    return (
      <span
        className="inline-block rounded-full shrink-0"
        style={{ width: size, height: size, backgroundColor: st.dotColor }}
      />
    );
  }
  if (st.kind === "half_am") {
    return (
      <span
        className="inline-block rounded-full shrink-0"
        style={{
          width: size,
          height: size,
          border: `1.5px solid ${st.dotColor}`,
          background: `linear-gradient(90deg, ${st.dotColor} 50%, #ffffff 50%)`,
        }}
      />
    );
  }
  if (st.kind === "half_pm") {
    return (
      <span
        className="inline-block rounded-full shrink-0"
        style={{
          width: size,
          height: size,
          border: `1.5px solid ${st.dotColor}`,
          background: `linear-gradient(90deg, #ffffff 50%, ${st.dotColor} 50%)`,
        }}
      />
    );
  }
  if (st.kind === "square") {
    return (
      <span
        className="inline-block rounded-[3px] shrink-0"
        style={{ width: size, height: size, backgroundColor: st.dotColor }}
      />
    );
  }
  if (st.kind === "diamond") {
    return (
      <span
        className="inline-block shrink-0"
        style={{
          width: Math.max(8, size - 2),
          height: Math.max(8, size - 2),
          backgroundColor: st.dotColor,
          transform: "rotate(45deg)",
          borderRadius: 2,
          margin: "0 1px",
        }}
      />
    );
  }
  if (st.kind === "baby") {
    return <Baby style={{ width: size + 2, height: size + 2, color: st.dotColor }} className="shrink-0" />;
  }
  if (st.kind === "shield") {
    return <Shield style={{ width: size + 1, height: size + 1, color: st.dotColor }} className="shrink-0" />;
  }
  if (st.kind === "refresh") {
    return <RefreshCw style={{ width: size + 1, height: size + 1, color: st.dotColor }} className="shrink-0" />;
  }
  return <PauseCircle style={{ width: size + 2, height: size + 2, color: st.dotColor }} className="shrink-0" />;
}

function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map((v) => Number(v));
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function formatYmd(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(ymd: string, delta: number): string {
  const dt = parseYmd(ymd);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return formatYmd(dt);
}

function formatMmDd(ymd: string): string {
  if (!ymd || ymd.length < 10) return ymd;
  return `${ymd.slice(5, 7)}.${ymd.slice(8, 10)}`;
}

function formatShortRange(startDate: string, endDate: string): string {
  if (!startDate) return "-";
  if (!endDate || startDate === endDate) return formatMmDd(startDate);
  if (startDate.slice(0, 4) === endDate.slice(0, 4)) {
    return `${formatMmDd(startDate)} ~ ${formatMmDd(endDate)}`;
  }
  return `${startDate.slice(5, 7)}.${startDate.slice(8, 10)} ~ ${endDate.replace(/-/g, ".")}`;
}

function getMondayOfWeek(ymd: string): string {
  const dt = parseYmd(ymd);
  const dow = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  dt.setUTCDate(dt.getUTCDate() + diffToMon);
  return formatYmd(dt);
}

function getSundayOfWeek(ymd: string): string {
  const dt = parseYmd(ymd);
  const dow = dt.getUTCDay();
  dt.setUTCDate(dt.getUTCDate() - dow);
  return formatYmd(dt);
}

function overlapsRange(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const sA = startA;
  const eA = endA && endA >= startA ? endA : startA;
  return sA <= endB && eA >= startB;
}

function buildMonthWeeks(year: number, monthIndex0: number): string[][] {
  const firstDay = new Date(Date.UTC(year, monthIndex0, 1));
  const lastDay = new Date(Date.UTC(year, monthIndex0 + 1, 0));
  const startOffset = firstDay.getUTCDay(); // 0=Sun
  const gridStart = new Date(Date.UTC(year, monthIndex0, 1 - startOffset));

  const weeks: string[][] = [];
  const cursor = new Date(gridStart.getTime());
  for (let w = 0; w < 6; w += 1) {
    const row: string[] = [];
    for (let d = 0; d < 7; d += 1) {
      row.push(formatYmd(cursor));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    weeks.push(row);
    if (cursor > lastDay && w >= 4) break;
  }
  return weeks;
}

interface AvailableApprovalLineOption {
  id: number;
  name: string;
  scopeType: string;
  submitterType: string;
  stepCount: number;
  resolvedSteps: Array<{
    stepOrder: number;
    roleLabel: string;
    approverId: number | null;
    approverName: string;
  }>;
  missingStepOrders: number[];
}

export function DesktopLeaveCalendarDashboard({
  data,
  onRefresh,
  onError,
  onNotify,
}: HrDesktopViewProps) {
  const todayYmd = useMemo(() => getKstTodayYmd(), []);
  const [selectedYmd, setSelectedYmd] = useState<string>(todayYmd);
  const [cursorYear, setCursorYear] = useState<number>(() => Number(todayYmd.slice(0, 4)) || 2026);
  const [cursorMonth0, setCursorMonth0] = useState<number>(() => (Number(todayYmd.slice(5, 7)) || 1) - 1);
  const [viewMode, setViewMode] = useState<CalendarViewMode>("MONTH");

  // 조회 필터 (전체 -> 회사 -> 부서 -> 구분 -> 상태)
  const [companyFilter, setCompanyFilter] = useState<string>("ALL");
  const [deptFilter, setDeptFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("APPROVED");
  const [keyword, setKeyword] = useState<string>("");

  // 빠른 휴가·휴직 신청 모달
  const [applyOpen, setApplyOpen] = useState(false);
  const [applyType, setApplyType] = useState<HrRequestType>("ANNUAL");
  const [applyTitle, setApplyTitle] = useState("연차 신청");
  const [applyStartDate, setApplyStartDate] = useState(todayYmd);
  const [applyEndDate, setApplyEndDate] = useState(todayYmd);
  const [applyReason, setApplyReason] = useState("");
  const [applyBusy, setApplyBusy] = useState(false);
  const [availableLines, setAvailableLines] = useState<AvailableApprovalLineOption[]>([]);
  const [selectedLineId, setSelectedLineId] = useState<string>("");
  const [linesLoading, setLinesLoading] = useState(false);

  const empMetaMap = useMemo(() => {
    const map = new Map<
      number,
      {
        companyId: number | null;
        companyName: string;
        departmentName: string;
        positionName: string;
        employmentStatus: string;
      }
    >();
    for (const e of data.directory) {
      map.set(e.id, {
        companyId: e.companyId ?? null,
        companyName: e.companyName || "",
        departmentName: e.departmentName || "미배정",
        positionName: e.positionName || "",
        employmentStatus: e.employmentStatus || "ACTIVE",
      });
    }
    for (const e of data.employeeCards) {
      map.set(e.id, {
        companyId: e.companyId ?? null,
        companyName: e.companyName || "",
        departmentName: e.departmentName || "미배정",
        positionName: e.positionName || "",
        employmentStatus: e.employmentStatus || "ACTIVE",
      });
    }
    return map;
  }, [data.directory, data.employeeCards]);

  const filteredDepartments = useMemo(() => {
    if (companyFilter === "ALL") return data.departments;
    return data.departments.filter(
      (d) => String(d.companyId ?? "") === companyFilter
    );
  }, [data.departments, companyFilter]);

  // 필터링된 휴가·휴직 신청 목록
  const leaveRequests = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return data.requests
      .filter((r) => LEAVE_CALENDAR_TYPE_SET.has(r.requestType))
      .filter((r) => {
        if (statusFilter === "APPROVED" && r.status !== "APPROVED") return false;
        if (
          statusFilter === "APPROVED_PENDING" &&
          r.status !== "APPROVED" &&
          r.status !== "PENDING"
        ) {
          return false;
        }
        const meta = empMetaMap.get(r.employeeId);
        const rowCompanyId = r.companyId ?? meta?.companyId ?? null;
        if (
          companyFilter !== "ALL" &&
          String(rowCompanyId ?? "") !== companyFilter
        ) {
          return false;
        }
        if (deptFilter !== "ALL" && r.departmentName !== deptFilter) {
          return false;
        }
        if (categoryFilter === "ANNUAL_HALF" && !ANNUAL_HALF_TYPES.has(r.requestType)) {
          return false;
        }
        if (categoryFilter === "SPECIAL_LEAVE" && !SPECIAL_LEAVE_TYPES.has(r.requestType)) {
          return false;
        }
        if (categoryFilter === "LOA" && !LOA_TYPES.has(r.requestType)) {
          return false;
        }
        if (kw) {
          const hay = `${r.employeeName} ${r.employeeNo} ${r.departmentName} ${r.companyName || meta?.companyName || ""}`.toLowerCase();
          if (!hay.includes(kw)) return false;
        }
        return true;
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.id - b.id);
  }, [
    data.requests,
    statusFilter,
    companyFilter,
    deptFilter,
    categoryFilter,
    keyword,
    empMetaMap,
  ]);

  // 현재 주(월~일) 계산 (KPI용: 오늘 기준, 우측 하단 카드용: 선택일 기준)
  const todayWeekMon = useMemo(() => getMondayOfWeek(todayYmd), [todayYmd]);
  const todayWeekSun = useMemo(() => addDays(todayWeekMon, 6), [todayWeekMon]);

  const selectedWeekMon = useMemo(() => getMondayOfWeek(selectedYmd), [selectedYmd]);
  const selectedWeekSun = useMemo(() => addDays(selectedWeekMon, 6), [selectedWeekMon]);

  // 상단 4대 KPI 집계 (필터 범위 반영)
  const kpi = useMemo(() => {
    const todayLeaveEmpSet = new Set<number>();
    const todayHalfEmpSet = new Set<number>();
    const loaEmpSet = new Set<number>();
    const weekLeaveEmpSet = new Set<number>();

    for (const r of leaveRequests) {
      const endDate = r.endDate && r.endDate >= r.startDate ? r.endDate : r.startDate;
      if (overlapsRange(r.startDate, endDate, todayYmd, todayYmd)) {
        if (r.requestType === "HALF_AM" || r.requestType === "HALF_PM") {
          todayHalfEmpSet.add(r.employeeId);
        } else if (LOA_TYPES.has(r.requestType)) {
          loaEmpSet.add(r.employeeId);
        } else {
          todayLeaveEmpSet.add(r.employeeId);
        }
      }
      if (overlapsRange(r.startDate, endDate, todayWeekMon, todayWeekSun)) {
        weekLeaveEmpSet.add(r.employeeId);
      }
    }

    // 인사카드상 재직상태가 LEAVE(휴직)인 인원도 필터 범위 내에서 보강 집계
    for (const emp of data.directory) {
      if (emp.employmentStatus !== "LEAVE") continue;
      if (companyFilter !== "ALL" && String(emp.companyId ?? "") !== companyFilter) {
        continue;
      }
      if (deptFilter !== "ALL" && emp.departmentName !== deptFilter) {
        continue;
      }
      loaEmpSet.add(emp.id);
    }

    return {
      todayLeave: todayLeaveEmpSet.size,
      todayHalf: todayHalfEmpSet.size,
      onLoa: loaEmpSet.size,
      weekLeave: weekLeaveEmpSet.size,
    };
  }, [
    leaveRequests,
    todayYmd,
    todayWeekMon,
    todayWeekSun,
    data.directory,
    companyFilter,
    deptFilter,
  ]);

  // 월간 캘린더 주간 행 생성
  const monthWeeks = useMemo(
    () => buildMonthWeeks(cursorYear, cursorMonth0),
    [cursorYear, cursorMonth0]
  );

  // 주간 뷰 7일(일~토)
  const weekViewDays = useMemo(() => {
    const sun = getSundayOfWeek(selectedYmd);
    return Array.from({ length: 7 }, (_, i) => addDays(sun, i));
  }, [selectedYmd]);

  // 선택일 휴가·휴직 목록
  const selectedDayItems = useMemo(() => {
    return leaveRequests.filter((r) =>
      overlapsRange(r.startDate, r.endDate || r.startDate, selectedYmd, selectedYmd)
    );
  }, [leaveRequests, selectedYmd]);

  // 선택 주간(월~일) 휴가·휴직 목록
  const selectedWeekItems = useMemo(() => {
    return leaveRequests.filter((r) =>
      overlapsRange(
        r.startDate,
        r.endDate || r.startDate,
        selectedWeekMon,
        selectedWeekSun
      )
    );
  }, [leaveRequests, selectedWeekMon, selectedWeekSun]);

  // 이전/다음 이동
  const handlePrev = () => {
    if (viewMode === "MONTH") {
      if (cursorMonth0 === 0) {
        setCursorYear((y) => y - 1);
        setCursorMonth0(11);
      } else {
        setCursorMonth0((m) => m - 1);
      }
    } else if (viewMode === "WEEK") {
      const next = addDays(selectedYmd, -7);
      setSelectedYmd(next);
      setCursorYear(Number(next.slice(0, 4)));
      setCursorMonth0(Number(next.slice(5, 7)) - 1);
    } else {
      const next = addDays(selectedYmd, -1);
      setSelectedYmd(next);
      setCursorYear(Number(next.slice(0, 4)));
      setCursorMonth0(Number(next.slice(5, 7)) - 1);
    }
  };

  const handleNext = () => {
    if (viewMode === "MONTH") {
      if (cursorMonth0 === 11) {
        setCursorYear((y) => y + 1);
        setCursorMonth0(0);
      } else {
        setCursorMonth0((m) => m + 1);
      }
    } else if (viewMode === "WEEK") {
      const next = addDays(selectedYmd, 7);
      setSelectedYmd(next);
      setCursorYear(Number(next.slice(0, 4)));
      setCursorMonth0(Number(next.slice(5, 7)) - 1);
    } else {
      const next = addDays(selectedYmd, 1);
      setSelectedYmd(next);
      setCursorYear(Number(next.slice(0, 4)));
      setCursorMonth0(Number(next.slice(5, 7)) - 1);
    }
  };

  const handleGoToday = () => {
    setSelectedYmd(todayYmd);
    setCursorYear(Number(todayYmd.slice(0, 4)));
    setCursorMonth0(Number(todayYmd.slice(5, 7)) - 1);
  };

  // 신청 모달 열릴 때 결재선 로드
  useEffect(() => {
    if (!applyOpen) return;
    let active = true;
    setLinesLoading(true);
    hrApiFetch<{
      success: true;
      templates: AvailableApprovalLineOption[];
    }>("/api/hr/approval-lines?mode=available")
      .then((res) => {
        if (!active) return;
        const list = res.templates || [];
        setAvailableLines(list);
        if (list.length > 0) {
          setSelectedLineId(String(list[0].id));
        } else {
          setSelectedLineId("");
        }
      })
      .catch(() => {
        if (!active) return;
        setAvailableLines([]);
        setSelectedLineId("");
      })
      .finally(() => {
        if (active) setLinesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyOpen]);

  const applyDeductDays = useMemo(
    () => calculateLeaveDeductDays(applyType, applyStartDate, applyEndDate),
    [applyType, applyStartDate, applyEndDate]
  );

  const openApplyModal = () => {
    setApplyType("ANNUAL");
    setApplyTitle("연차 신청");
    setApplyStartDate(selectedYmd || todayYmd);
    setApplyEndDate(selectedYmd || todayYmd);
    setApplyReason("");
    setApplyOpen(true);
  };

  const handleSubmitApply = async () => {
    if (!applyTitle.trim()) {
      onError("신청 제목을 입력하십시오.");
      return;
    }
    if (!applyStartDate || !applyEndDate) {
      onError("시작일과 종료일을 입력하십시오.");
      return;
    }
    if (applyEndDate < applyStartDate) {
      onError("종료일은 시작일 이후여야 합니다.");
      return;
    }
    setApplyBusy(true);
    try {
      await hrApiFetch("/api/hr/requests", {
        method: "POST",
        body: JSON.stringify({
          action: "CREATE",
          category: "ATTENDANCE",
          requestType: applyType,
          title: applyTitle.trim(),
          startDate: applyStartDate,
          endDate: applyEndDate,
          reason: applyReason.trim(),
          approvalLineId: selectedLineId ? Number(selectedLineId) : undefined,
        }),
      });
      setApplyOpen(false);
      onNotify("휴가·휴직 신청이 상신되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "휴가·휴직 신청 실패");
    } finally {
      setApplyBusy(false);
    }
  };

  const calendarTitle = useMemo(() => {
    if (viewMode === "MONTH") {
      return `${cursorYear}년 ${String(cursorMonth0 + 1).padStart(2, "0")}월`;
    }
    if (viewMode === "WEEK") {
      return `${weekViewDays[0]} ~ ${weekViewDays[6]}`;
    }
    return selectedYmd;
  }, [viewMode, cursorYear, cursorMonth0, weekViewDays, selectedYmd]);

  const currentMonthPrefix = `${cursorYear}-${String(cursorMonth0 + 1).padStart(2, "0")}`;

  return (
    <div className="flex flex-col gap-3 flex-1 min-h-0">
      {/* 상단 조회 필터 바 (전체 -> 회사 -> 부서 -> 구분 -> 상태) */}
      <div className="hr-subbar p-3 flex flex-wrap items-end justify-between gap-2.5">
        <div className="flex flex-wrap items-end gap-2.5">
          <HrField label="소속 회사">
            <select
              className="hr-input min-w-[140px]"
              value={companyFilter}
              onChange={(e) => {
                setCompanyFilter(e.target.value);
                setDeptFilter("ALL");
              }}
            >
              <option value="ALL">전체 회사 ({data.companies.length}개사)</option>
              {data.companies.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.companyType === "HQ" ? "[본사] " : "[자회사] "}
                  {c.name}
                </option>
              ))}
            </select>
          </HrField>

          <HrField label="부서">
            <select
              className="hr-input min-w-[150px]"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
            >
              <option value="ALL">전체 부서 ({filteredDepartments.length})</option>
              {filteredDepartments.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </HrField>

          <HrField label="유형 구분">
            <select
              className="hr-input min-w-[150px]"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
            >
              <option value="ALL">전체 유형</option>
              <option value="ANNUAL_HALF">연차·반차</option>
              <option value="SPECIAL_LEAVE">휴무(경조·대체·출산·병가·병역)</option>
              <option value="LOA">휴직(육아·병역·병가)</option>
            </select>
          </HrField>

          <HrField label="결재 상태">
            <select
              className="hr-input min-w-[115px]"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            >
              <option value="APPROVED">승인 완료</option>
              <option value="APPROVED_PENDING">승인 + 대기</option>
              <option value="ALL">전체 상태</option>
            </select>
          </HrField>

          <HrField label="성명·사번">
            <input
              className="hr-input w-[140px]"
              placeholder="검색어"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </HrField>
        </div>

        <button
          type="button"
          onClick={openApplyModal}
          className="hr-btn hr-btn-primary whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>휴가·휴직 신청</span>
        </button>
      </div>

      {/* 상단 4대 KPI 요약 바 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="hr-surface p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-[4px] bg-[#f5f3ff] border border-[#ddd6fe] flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4 text-[#7c3aed]" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[var(--hr-text-muted)] whitespace-nowrap">
              오늘 휴가
            </div>
            <div className="text-[18px] font-bold text-[var(--hr-text)] tabular-nums leading-tight">
              {kpi.todayLeave}명
            </div>
          </div>
        </div>

        <div className="hr-surface p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-[4px] bg-[#fffbeb] border border-[#fde68a] flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4 text-[#d97706]" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[var(--hr-text-muted)] whitespace-nowrap">
              오늘 반차
            </div>
            <div className="text-[18px] font-bold text-[var(--hr-text)] tabular-nums leading-tight">
              {kpi.todayHalf}명
            </div>
          </div>
        </div>

        <div className="hr-surface p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-[4px] bg-[#f0fdf4] border border-[#bbf7d0] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4 text-[#16a34a]" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[var(--hr-text-muted)] whitespace-nowrap">
              휴직 중
            </div>
            <div className="text-[18px] font-bold text-[var(--hr-text)] tabular-nums leading-tight">
              {kpi.onLoa}명
            </div>
          </div>
        </div>

        <div className="hr-surface p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-[4px] bg-[#eff6ff] border border-[#bfdbfe] flex items-center justify-center shrink-0">
            <CalendarDays className="w-4 h-4 text-[#2563eb]" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[var(--hr-text-muted)] whitespace-nowrap">
              이번 주 휴가
            </div>
            <div className="text-[18px] font-bold text-[var(--hr-text)] tabular-nums leading-tight">
              {kpi.weekLeave}명
            </div>
          </div>
        </div>
      </div>

      {/* 본문 2단 레이아웃: 좌측 캘린더(8) + 우측 요약 사이드바(4) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 flex-1 min-h-0">
        {/* 좌측 메인 캘린더 */}
        <div className="xl:col-span-8 hr-surface flex flex-col min-h-[540px] overflow-hidden">
          {/* 캘린더 상단 컨트롤 */}
          <div className="px-3.5 py-2.5 border-b border-[var(--hr-border)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrev}
                className="hr-btn px-2 py-1"
                aria-label="이전"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="hr-btn px-2 py-1"
                aria-label="다음"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <span className="text-[15px] font-bold text-[var(--hr-text)] ml-1.5 tabular-nums whitespace-nowrap">
                {calendarTitle}
              </span>
              <button
                type="button"
                onClick={handleGoToday}
                className="hr-btn text-[11px] px-2 py-1 ml-1 whitespace-nowrap"
              >
                오늘
              </button>
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  ["MONTH", "월"],
                  ["WEEK", "주"],
                  ["DAY", "일"],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`hr-btn text-[12px] px-2.5 py-1 whitespace-nowrap ${
                    viewMode === mode ? "hr-btn-primary" : ""
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 월간 뷰 */}
          {viewMode === "MONTH" ? (
            <div className="flex-1 flex flex-col overflow-auto">
              {/* 요일 헤더 */}
              <div className="grid grid-cols-7 border-b border-[var(--hr-border)] bg-[var(--hr-surface-alt)]">
                {["일", "월", "화", "수", "목", "금", "토"].map((dayLabel, idx) => (
                  <div
                    key={dayLabel}
                    className={`py-1.5 text-center text-[12px] font-semibold whitespace-nowrap ${
                      idx === 0
                        ? "text-[#dc2626]"
                        : idx === 6
                          ? "text-[#2563eb]"
                          : "text-[var(--hr-text-muted)]"
                    }`}
                  >
                    {dayLabel}
                  </div>
                ))}
              </div>

              {/* 주별 행 */}
              <div className="flex-1 flex flex-col divide-y divide-[var(--hr-border)]">
                {monthWeeks.map((weekDays) => {
                  const weekStart = weekDays[0];
                  const weekEnd = weekDays[6];
                  const weekLoaItems = leaveRequests.filter(
                    (r) =>
                      LOA_TYPES.has(r.requestType) &&
                      overlapsRange(
                        r.startDate,
                        r.endDate || r.startDate,
                        weekStart,
                        weekEnd
                      )
                  );

                  return (
                    <div key={weekStart} className="flex flex-col flex-1 min-h-[104px]">
                      {/* 7일 셀 */}
                      <div className="grid grid-cols-7 divide-x divide-[var(--hr-border)] flex-1">
                        {weekDays.map((ymd, colIdx) => {
                          const isCurrentMonth = ymd.startsWith(currentMonthPrefix);
                          const isToday = ymd === todayYmd;
                          const isSelected = ymd === selectedYmd;
                          const dayLeaves = leaveRequests.filter(
                            (r) =>
                              !LOA_TYPES.has(r.requestType) &&
                              overlapsRange(
                                r.startDate,
                                r.endDate || r.startDate,
                                ymd,
                                ymd
                              )
                          );

                          return (
                            <button
                              key={ymd}
                              type="button"
                              onClick={() => setSelectedYmd(ymd)}
                              className={`text-left p-1.5 flex flex-col gap-1 transition-colors align-top ${
                                isSelected
                                  ? "bg-[#eff6ff] ring-1 ring-inset ring-[#2563eb]"
                                  : isCurrentMonth
                                    ? "bg-[var(--hr-surface)] hover:bg-[var(--hr-surface-alt)]"
                                    : "bg-[#fafaf8] text-[var(--hr-text-muted)]"
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span
                                  className={`text-[12px] font-semibold tabular-nums leading-none px-1 py-0.5 rounded ${
                                    isToday
                                      ? "bg-[#2563eb] text-white"
                                      : !isCurrentMonth
                                        ? "text-[#9ca3af]"
                                        : colIdx === 0
                                          ? "text-[#dc2626]"
                                          : colIdx === 6
                                            ? "text-[#2563eb]"
                                            : "text-[var(--hr-text)]"
                                  }`}
                                >
                                  {Number(ymd.slice(8, 10))}
                                </span>
                                {dayLeaves.length > 0 ? (
                                  <span className="text-[10px] font-medium text-[var(--hr-text-muted)] tabular-nums">
                                    {dayLeaves.length}
                                  </span>
                                ) : null}
                              </div>

                              <div className="flex flex-col gap-0.5 w-full overflow-hidden">
                                {dayLeaves.slice(0, 3).map((item) => {
                                  const st =
                                    TYPE_STYLES[item.requestType] ||
                                    TYPE_STYLES.ANNUAL;
                                  return (
                                    <div
                                      key={`${ymd}-${item.id}`}
                                      className="flex items-center gap-1 px-1 py-0.5 rounded-[3px] text-[11px] leading-tight truncate"
                                      style={{
                                        backgroundColor: st.chipBg,
                                        color: st.chipText,
                                      }}
                                      title={`${item.employeeName} (${HR_REQUEST_TYPE_LABELS[item.requestType]}) · ${item.departmentName}`}
                                    >
                                      <TypeGlyph type={item.requestType} size={10} />
                                      <span className="font-semibold truncate">
                                        {item.employeeName}
                                      </span>
                                      <span className="text-[10px] opacity-80 whitespace-nowrap">
                                        ({st.shortLabel})
                                      </span>
                                    </div>
                                  );
                                })}
                                {dayLeaves.length > 3 ? (
                                  <div className="text-[10px] font-medium text-[#2563eb] px-1">
                                    +{dayLeaves.length - 3}건
                                  </div>
                                ) : null}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* 해당 주 장기 휴직 가로 스팬 바 */}
                      {weekLoaItems.length > 0 ? (
                        <div className="px-1.5 pb-1.5 pt-0.5 flex flex-col gap-1 bg-[var(--hr-surface)]">
                          {weekLoaItems.map((loa) => {
                            const loaEnd =
                              loa.endDate && loa.endDate >= loa.startDate
                                ? loa.endDate
                                : loa.startDate;
                            const startCol = Math.max(
                              0,
                              weekDays.findIndex((d) => d >= loa.startDate)
                            );
                            let endCol = 6;
                            for (let i = 6; i >= 0; i -= 1) {
                              if (weekDays[i] <= loaEnd) {
                                endCol = i;
                                break;
                              }
                            }
                            const leftPct = (startCol / 7) * 100;
                            const widthPct = ((endCol - startCol + 1) / 7) * 100;
                            const continuesNext = loaEnd > weekEnd;
                            const st =
                              TYPE_STYLES[loa.requestType] ||
                              TYPE_STYLES.PARENTAL_LEAVE;

                            return (
                              <div
                                key={`${weekStart}-loa-${loa.id}`}
                                className="relative h-[22px] w-full"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedYmd(
                                      loa.startDate >= weekStart
                                        ? loa.startDate
                                        : weekStart
                                    )
                                  }
                                  className="absolute top-0 bottom-0 rounded-[4px] px-2 flex items-center justify-between gap-1 text-[11px] font-semibold truncate border"
                                  style={{
                                    left: `${leftPct}%`,
                                    width: `${widthPct}%`,
                                    backgroundColor: st.barBg,
                                    borderColor: st.barBorder,
                                    color: st.barText,
                                  }}
                                  title={`${loa.employeeName} ${loa.positionName} (${HR_REQUEST_TYPE_LABELS[loa.requestType]}) ${loa.startDate} ~ ${loaEnd}`}
                                >
                                  <span className="flex items-center gap-1.5 truncate">
                                    <TypeGlyph type={loa.requestType} size={11} />
                                    <span className="truncate">
                                      {loa.employeeName} ({st.label}){" "}
                                      {formatShortRange(loa.startDate, loaEnd)}
                                    </span>
                                  </span>
                                  {continuesNext ? (
                                    <span className="shrink-0 text-[11px]">→</span>
                                  ) : null}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : viewMode === "WEEK" ? (
            /* 주간 뷰 */
            <div className="flex-1 grid grid-cols-7 divide-x divide-[var(--hr-border)] overflow-auto">
              {weekViewDays.map((ymd, idx) => {
                const isToday = ymd === todayYmd;
                const isSelected = ymd === selectedYmd;
                const items = leaveRequests.filter((r) =>
                  overlapsRange(r.startDate, r.endDate || r.startDate, ymd, ymd)
                );
                const dayName = ["일", "월", "화", "수", "목", "금", "토"][idx];
                return (
                  <div
                    key={ymd}
                    onClick={() => setSelectedYmd(ymd)}
                    className={`p-2 flex flex-col gap-1.5 cursor-pointer min-h-[420px] ${
                      isSelected ? "bg-[#eff6ff]" : "bg-[var(--hr-surface)]"
                    }`}
                  >
                    <div className="pb-1.5 border-b border-[var(--hr-border)] flex items-center justify-between">
                      <span
                        className={`text-[12px] font-bold ${
                          idx === 0
                            ? "text-[#dc2626]"
                            : idx === 6
                              ? "text-[#2563eb]"
                              : "text-[var(--hr-text)]"
                        }`}
                      >
                        {dayName} {formatMmDd(ymd)}
                      </span>
                      {isToday ? <HrBadge label="오늘" tone="accent" /> : null}
                    </div>

                    {items.length === 0 ? (
                      <div className="text-[11px] text-[var(--hr-text-muted)] py-2">
                        없음
                      </div>
                    ) : (
                      items.map((item) => {
                        const st =
                          TYPE_STYLES[item.requestType] || TYPE_STYLES.ANNUAL;
                        return (
                          <div
                            key={`${ymd}-${item.id}`}
                            className="p-1.5 rounded-[4px] border text-[11px] flex flex-col gap-0.5"
                            style={{
                              backgroundColor: st.chipBg,
                              borderColor: st.barBorder,
                              color: st.chipText,
                            }}
                          >
                            <div className="flex items-center gap-1 font-semibold">
                              <TypeGlyph type={item.requestType} size={10} />
                              <span className="truncate">{item.employeeName}</span>
                            </div>
                            <div className="text-[10px] opacity-85 truncate">
                              {item.departmentName} · {st.label}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            /* 일간 뷰 */
            <div className="flex-1 overflow-auto">
              <table className="hr-grid-table w-full">
                <thead>
                  <tr>
                    <th className="whitespace-nowrap">유형</th>
                    <th className="whitespace-nowrap">성명</th>
                    <th className="whitespace-nowrap">직급</th>
                    <th className="whitespace-nowrap">회사</th>
                    <th className="whitespace-nowrap">부서</th>
                    <th className="whitespace-nowrap">기간</th>
                    <th className="whitespace-nowrap">상태</th>
                    <th className="whitespace-nowrap">사유</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedDayItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="text-center py-10 text-[var(--hr-text-muted)]"
                      >
                        {selectedYmd} 기준 휴가·휴직 인원이 없습니다.
                      </td>
                    </tr>
                  ) : (
                    selectedDayItems.map((item) => {
                      const st =
                        TYPE_STYLES[item.requestType] || TYPE_STYLES.ANNUAL;
                      const meta = empMetaMap.get(item.employeeId);
                      return (
                        <tr key={item.id}>
                          <td className="whitespace-nowrap">
                            <span
                              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] text-[11px] font-semibold"
                              style={{
                                backgroundColor: st.chipBg,
                                color: st.chipText,
                              }}
                            >
                              <TypeGlyph type={item.requestType} size={10} />
                              {HR_REQUEST_TYPE_LABELS[item.requestType]}
                            </span>
                          </td>
                          <td className="whitespace-nowrap font-semibold">
                            {item.employeeName}
                          </td>
                          <td className="whitespace-nowrap">
                            {item.positionName || "-"}
                          </td>
                          <td className="whitespace-nowrap">
                            {item.companyName || meta?.companyName || "-"}
                          </td>
                          <td className="whitespace-nowrap">
                            {item.departmentName}
                          </td>
                          <td className="whitespace-nowrap tabular-nums">
                            {item.startDate} ~ {item.endDate || item.startDate}
                          </td>
                          <td className="whitespace-nowrap">
                            <HrBadge
                              label={HR_APPROVAL_STATUS_LABELS[item.status]}
                              tone={
                                item.status === "APPROVED"
                                  ? "success"
                                  : item.status === "REJECTED"
                                    ? "alert"
                                    : "warning"
                              }
                            />
                          </td>
                          <td className="max-w-[260px] truncate">
                            {item.reason || item.title || "-"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* 우측 3단 요약 사이드바 */}
        <div className="xl:col-span-4 flex flex-col gap-3 min-h-0">
          {/* 1. 휴가·휴직 표시 안내 */}
          <div className="hr-surface p-3.5">
            <div className="text-[13px] font-bold text-[var(--hr-text)] pb-2 mb-2 border-b border-[var(--hr-border)]">
              휴가·휴직 표시 안내
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px]">
              {LEAVE_CALENDAR_TYPES.map((t) => {
                const st = TYPE_STYLES[t];
                return (
                  <div key={t} className="flex items-center gap-2 whitespace-nowrap">
                    <TypeGlyph type={t} size={12} />
                    <span className="text-[var(--hr-text)] font-medium">
                      {st.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. 선택일(오늘) 휴가·휴직자 */}
          <div className="hr-surface p-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--hr-border)]">
              <span className="text-[13px] font-bold text-[var(--hr-text)] whitespace-nowrap">
                {selectedYmd === todayYmd ? "오늘" : "선택일"} (
                {formatMmDd(selectedYmd)}) 휴가·휴직자
              </span>
              <span className="text-[12px] font-bold text-[#2563eb] tabular-nums whitespace-nowrap">
                {selectedDayItems.length}명
              </span>
            </div>

            {selectedDayItems.length === 0 ? (
              <div className="text-[12px] text-[var(--hr-text-muted)] py-3 text-center">
                해당 일자 휴가·휴직자가 없습니다.
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-[var(--hr-border)] max-h-[210px] overflow-auto">
                {selectedDayItems.map((item) => {
                  const st =
                    TYPE_STYLES[item.requestType] || TYPE_STYLES.ANNUAL;
                  return (
                    <div
                      key={`sel-${item.id}`}
                      className="py-1.5 flex items-center justify-between gap-2 text-[12px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <TypeGlyph type={item.requestType} size={12} />
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--hr-text)] truncate">
                            {item.employeeName} {item.positionName}
                          </div>
                          <div className="text-[11px] text-[var(--hr-text-muted)] truncate">
                            {item.departmentName}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-[var(--hr-text-muted)] whitespace-nowrap shrink-0">
                        {st.label}
                        {LOA_TYPES.has(item.requestType) ? " (진행중)" : ""}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. 이번 주 현황 */}
          <div className="hr-surface p-3.5 flex flex-col gap-2 flex-1 min-h-[180px]">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--hr-border)]">
              <span className="text-[13px] font-bold text-[var(--hr-text)] whitespace-nowrap">
                주간 ({formatMmDd(selectedWeekMon)} ~ {formatMmDd(selectedWeekSun)}) 현황
              </span>
              <span className="text-[12px] font-bold text-[var(--hr-text-muted)] tabular-nums whitespace-nowrap">
                {selectedWeekItems.length}건
              </span>
            </div>

            {selectedWeekItems.length === 0 ? (
              <div className="text-[12px] text-[var(--hr-text-muted)] py-3 text-center">
                해당 주간 휴가·휴직 내역이 없습니다.
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-[var(--hr-border)] max-h-[260px] overflow-auto">
                {selectedWeekItems.map((item) => {
                  const st =
                    TYPE_STYLES[item.requestType] || TYPE_STYLES.ANNUAL;
                  return (
                    <div
                      key={`wk-${item.id}`}
                      className="py-1.5 flex items-center justify-between gap-2 text-[12px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <TypeGlyph type={item.requestType} size={12} />
                        <span className="font-semibold text-[var(--hr-text)] truncate">
                          {item.employeeName} {item.positionName}
                        </span>
                      </div>
                      <span className="text-[11px] text-[var(--hr-text-muted)] whitespace-nowrap tabular-nums shrink-0">
                        {st.label} ({formatShortRange(item.startDate, item.endDate || item.startDate)})
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 빠른 휴가·휴직 신청 모달 */}
      {applyOpen ? (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="hr-surface w-full max-w-[520px] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--hr-border)]">
              <div className="text-[14px] font-bold text-[var(--hr-text)]">
                휴가·휴직 신청
              </div>
              <button
                type="button"
                onClick={() => setApplyOpen(false)}
                className="hr-btn px-2 py-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <HrField label="신청 유형" required>
                <select
                  className="hr-input"
                  value={applyType}
                  onChange={(e) => {
                    const nextType = e.target.value as HrRequestType;
                    setApplyType(nextType);
                    setApplyTitle(`${HR_REQUEST_TYPE_LABELS[nextType]} 신청`);
                    if (nextType === "HALF_AM" || nextType === "HALF_PM") {
                      setApplyEndDate(applyStartDate);
                    }
                  }}
                >
                  <optgroup label="연차·반차">
                    <option value="ANNUAL">연차</option>
                    <option value="HALF_AM">오전반차</option>
                    <option value="HALF_PM">오후반차</option>
                  </optgroup>
                  <optgroup label="휴무 신청">
                    <option value="FAMILY_EVENT">경조휴가</option>
                    <option value="SUBSTITUTE_LEAVE">대체휴무</option>
                    <option value="MATERNITY_LEAVE">출산휴가</option>
                    <option value="SICK_LEAVE">병가</option>
                    <option value="MILITARY_TRAINING">병역(예비군)</option>
                  </optgroup>
                  <optgroup label="휴직 신청">
                    <option value="PARENTAL_LEAVE">육아휴직</option>
                    <option value="MILITARY_LOA">병역휴직</option>
                    <option value="SICK_LOA">병가휴직</option>
                  </optgroup>
                </select>
              </HrField>

              <HrField label="연차 차감일수">
                <input
                  className="hr-input bg-[var(--hr-surface-alt)]"
                  readOnly
                  value={applyDeductDays > 0 ? `${applyDeductDays}일 차감` : "연차 미차감 (0일)"}
                />
              </HrField>

              <HrField label="시작일" required>
                <input
                  type="date"
                  className="hr-input"
                  value={applyStartDate}
                  onChange={(e) => {
                    setApplyStartDate(e.target.value);
                    if (
                      applyType === "HALF_AM" ||
                      applyType === "HALF_PM" ||
                      applyEndDate < e.target.value
                    ) {
                      setApplyEndDate(e.target.value);
                    }
                  }}
                />
              </HrField>

              <HrField label="종료일" required>
                <input
                  type="date"
                  className="hr-input"
                  value={applyEndDate}
                  min={applyStartDate}
                  disabled={applyType === "HALF_AM" || applyType === "HALF_PM"}
                  onChange={(e) => setApplyEndDate(e.target.value)}
                />
              </HrField>
            </div>

            <HrField label="제목" required>
              <input
                className="hr-input"
                value={applyTitle}
                onChange={(e) => setApplyTitle(e.target.value)}
              />
            </HrField>

            <HrField label="결재선 선택">
              <select
                className="hr-input"
                value={selectedLineId}
                disabled={linesLoading}
                onChange={(e) => setSelectedLineId(e.target.value)}
              >
                {availableLines.length === 0 ? (
                  <option value="">기본 조직 결재자</option>
                ) : (
                  availableLines.map((ln) => (
                    <option key={ln.id} value={String(ln.id)}>
                      {ln.name} (
                      {ln.resolvedSteps
                        .map((s) => `${s.stepOrder}차:${s.approverName || "미지정"}`)
                        .join(" → ")}
                      )
                    </option>
                  ))
                )}
              </select>
            </HrField>

            <HrField label="사유">
              <textarea
                className="hr-input min-h-[76px]"
                placeholder="신청 사유 입력"
                value={applyReason}
                onChange={(e) => setApplyReason(e.target.value)}
              />
            </HrField>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--hr-border)]">
              <button
                type="button"
                onClick={() => setApplyOpen(false)}
                className="hr-btn"
              >
                취소
              </button>
              <button
                type="button"
                disabled={applyBusy}
                onClick={handleSubmitApply}
                className="hr-btn hr-btn-primary"
              >
                {applyBusy ? "상신 중..." : "결재 상신"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

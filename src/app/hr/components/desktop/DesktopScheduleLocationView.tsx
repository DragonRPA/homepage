"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Building2, CalendarClock, CheckCircle2, ChevronDown, ChevronRight, Edit3, MapPin, Plus, Save, Search, ShieldCheck, Trash2, Wifi, X } from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import { toIpWildcardBand } from "@/lib/hrStandaloneDomain";
import {
  HR_COMPANY_TYPE_LABELS,
  HR_EMPLOYMENT_TYPE_LABELS,
  HR_SCHEDULE_TYPE_LABELS,
  HR_WAGE_TYPE_LABELS,
  type HrEmploymentPolicy,
  type HrEmploymentType,
  type HrScheduleType,
  type HrWageType,
  type HrWorkLocation,
  type HrWorkSchedule,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";
import type { HrDesktopViewProps } from "./DesktopAttendanceLedgerView";
import { DesktopWorkLocationAssignPanel } from "./DesktopWorkLocationAssignPanel";

const HrLocationMap = dynamic(() => import("../shared/HrLocationMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[260px] rounded border border-[var(--hr-border)] flex items-center justify-center text-xs text-[var(--hr-ink-muted)]">
      지도 불러오는 중
    </div>
  ),
});

export function DesktopScheduleLocationView({
  data,
  onRefresh,
  onError,
  onNotify,
}: HrDesktopViewProps) {
  const isManagerOrAdmin =
    data.user.roleCode === "ADMIN" || data.user.roleCode === "MANAGER";

  const [subTab, setSubTab] = useState<
    "SCHEDULE" | "WORKPLACE_ASSIGN" | "LOCATION" | "POLICY"
  >("SCHEDULE");
  const [busy, setBusy] = useState(false);

  // 탭 1: 구성원 근무스케줄 배정 상태
  const [deptFilter, setDeptFilter] = useState<string>("ALL");
  const [scheduleFilter, setScheduleFilter] = useState<string>("ALL");
  const [scheduleCriteriaOpen, setScheduleCriteriaOpen] = useState(false);
  const [selectedEmpIds, setSelectedEmpIds] = useState<number[]>([]);
  const [bulkScheduleId, setBulkScheduleId] = useState<number>(
    data.schedules[0]?.id ?? 0
  );
  const [rowTargetSchedules, setRowTargetSchedules] = useState<
    Record<number, number>
  >({});

  // 신규·수정 스케줄 모달 상태
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [editScheduleId, setEditScheduleId] = useState<number>(0);
  const [schName, setSchName] = useState("");
  const [schType, setSchType] = useState<HrScheduleType>("FIXED");
  const [schStart, setSchStart] = useState("09:00");
  const [schEnd, setSchEnd] = useState("18:00");
  const [schBreak, setSchBreak] = useState<number>(60);
  const [schWorkDays, setSchWorkDays] = useState("월,화,수,목,금");
  const [schWeeklyHours, setSchWeeklyHours] = useState<number>(40);
  const [schDefault, setSchDefault] = useState(false);

  // 탭 2: 근무지·사내IP 마스터-디테일 상태
  const [locCompanyFilter, setLocCompanyFilter] = useState<string>("ALL");
  const [locStatusFilter, setLocStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [selectedLocId, setSelectedLocId] = useState<number>(
    data.locations[0]?.id ?? 0
  );
  const [locCompanyId, setLocCompanyId] = useState<string>(
    data.locations[0]?.companyId ? String(data.locations[0].companyId) : ""
  );
  const [locName, setLocName] = useState("");
  const [locAddress, setLocAddress] = useState("");
  const [locLat, setLocLat] = useState<string>("37.3943");
  const [locLng, setLocLng] = useState<string>("126.9568");
  const [locRadius, setLocRadius] = useState<number>(30);
  const [locIpsText, setLocIpsText] = useState<string>("127.0.0.1");
  const [locWifiSsidsText, setLocWifiSsidsText] = useState<string>("");
  const [locWifiNote, setLocWifiNote] = useState<string>("");
  const [locOpenTime, setLocOpenTime] = useState<string>("09:00");
  const [locCloseTime, setLocCloseTime] = useState<string>("18:00");
  const [locDefaultBreak, setLocDefaultBreak] = useState<number>(60);
  const [locWorkDays, setLocWorkDays] = useState<string>("월,화,수,목,금");
  const [locActive, setLocActive] = useState<boolean>(true);
  const [gpsFetching, setGpsFetching] = useState(false);
  const [geocoding, setGeocoding] = useState(false);

  // 탭 3: 채용유형 근로정책 편집 상태
  const [selectedPolicyId, setSelectedPolicyId] = useState<number>(
    data.employmentPolicies[0]?.id ?? 0
  );
  const [polType, setPolType] = useState<HrEmploymentType>("REGULAR");
  const [polName, setPolName] = useState<string>("정규직");
  const [polWageType, setPolWageType] = useState<HrWageType>("MONTHLY");
  const [polDailyMin, setPolDailyMin] = useState<number>(480);
  const [polWeeklyHours, setPolWeeklyHours] = useState<number>(40);
  const [polBreakMin, setPolBreakMin] = useState<number>(60);
  const [polOtMult, setPolOtMult] = useState<number>(1.5);
  const [polNightMult, setPolNightMult] = useState<number>(0.5);
  const [polHolMult, setPolHolMult] = useState<number>(1.5);
  const [polWeeklyHolPay, setPolWeeklyHolPay] = useState<boolean>(true);
  const [polOtApprovalReq, setPolOtApprovalReq] = useState<boolean>(true);
  const [polNote, setPolNote] = useState<string>("");

  useEffect(() => {
    if (!bulkScheduleId && data.schedules[0]) {
      setBulkScheduleId(data.schedules[0].id);
    }
  }, [data.schedules, bulkScheduleId]);

  const loadLocationToForm = (loc: HrWorkLocation | null) => {
    if (!loc) {
      setSelectedLocId(0);
      setLocCompanyId(
        locCompanyFilter !== "ALL"
          ? locCompanyFilter
          : data.companies[0]
          ? String(data.companies[0].id)
          : ""
      );
      setLocName("");
      setLocAddress("");
      setLocLat("37.3943");
      setLocLng("126.9568");
      setLocRadius(30);
      setLocIpsText(toIpWildcardBand(data.clientIp) || "127.0.0.1");
      setLocWifiSsidsText("");
      setLocWifiNote("");
      setLocOpenTime("09:00");
      setLocCloseTime("18:00");
      setLocDefaultBreak(60);
      setLocWorkDays("월,화,수,목,금");
      setLocActive(true);
      return;
    }
    setSelectedLocId(loc.id);
    setLocCompanyId(loc.companyId ? String(loc.companyId) : "");
    setLocName(loc.name);
    setLocAddress(loc.address);
    setLocLat(String(loc.latitude));
    setLocLng(String(loc.longitude));
    setLocRadius(loc.radiusMeters);
    setLocIpsText(loc.allowedIps.join(", "));
    setLocWifiSsidsText((loc.wifiSsids || []).join(", "));
    setLocWifiNote(loc.wifiNote || "");
    setLocOpenTime(loc.openTime || "09:00");
    setLocCloseTime(loc.closeTime || "18:00");
    setLocDefaultBreak(loc.defaultBreakMinutes ?? 60);
    setLocWorkDays(loc.workDays || "월,화,수,목,금");
    setLocActive(loc.isActive);
  };

  const loadPolicyToForm = (pol: HrEmploymentPolicy) => {
    setSelectedPolicyId(pol.id);
    setPolType(pol.employmentType);
    setPolName(pol.name);
    setPolWageType(pol.defaultWageType);
    setPolDailyMin(pol.dailyMinutes);
    setPolWeeklyHours(pol.weeklyHours);
    setPolBreakMin(pol.breakMinutes);
    setPolOtMult(pol.overtimeMultiplier);
    setPolNightMult(pol.nightMultiplier);
    setPolHolMult(pol.holidayMultiplier);
    setPolWeeklyHolPay(pol.weeklyHolidayPayYn);
    setPolOtApprovalReq(pol.otApprovalRequired);
    setPolNote(pol.note || "");
  };

  useEffect(() => {
    if (selectedPolicyId > 0) {
      const found = data.employmentPolicies.find((p) => p.id === selectedPolicyId);
      if (found) loadPolicyToForm(found);
    } else if (data.employmentPolicies[0]) {
      loadPolicyToForm(data.employmentPolicies[0]);
    }
  }, [data.employmentPolicies]);

  useEffect(() => {
    if (selectedLocId > 0) {
      const found = data.locations.find((l) => l.id === selectedLocId);
      if (found) {
        loadLocationToForm(found);
      }
    } else if (data.locations[0] && locName === "") {
      loadLocationToForm(data.locations[0]);
    }
  }, [data.locations]);

  const activeEmployees = useMemo(
    () => data.directory.filter((e) => e.employmentStatus !== "RESIGNED"),
    [data.directory]
  );

  const filteredEmployees = useMemo(() => {
    return activeEmployees.filter((emp) => {
      if (deptFilter !== "ALL" && emp.departmentName !== deptFilter) {
        return false;
      }
      if (scheduleFilter !== "ALL") {
        if (scheduleFilter === "UNASSIGNED" && emp.scheduleId !== null) {
          return false;
        }
        if (
          scheduleFilter !== "UNASSIGNED" &&
          String(emp.scheduleId || "") !== scheduleFilter
        ) {
          return false;
        }
      }
      return true;
    });
  }, [activeEmployees, deptFilter, scheduleFilter]);

  const scheduleAudit = useMemo(() => {
    const total = activeEmployees.length;
    const assigned = activeEmployees.filter((e) => e.scheduleId !== null).length;
    const unassigned = total - assigned;
    return { total, assigned, unassigned };
  }, [activeEmployees]);

  const filteredLocations = useMemo(() => {
    return data.locations.filter((loc) => {
      if (locCompanyFilter !== "ALL" && String(loc.companyId || "") !== locCompanyFilter) {
        return false;
      }
      if (locStatusFilter === "ACTIVE" && !loc.isActive) return false;
      if (locStatusFilter === "INACTIVE" && loc.isActive) return false;
      return true;
    });
  }, [data.locations, locCompanyFilter, locStatusFilter]);

  const locationAudit = useMemo(() => {
    const total = data.locations.length;
    const active = data.locations.filter((l) => l.isActive).length;
    const inactive = total - active;
    return { total, active, inactive };
  }, [data.locations]);

  const openScheduleModal = (target?: HrWorkSchedule) => {
    if (!isManagerOrAdmin) {
      onError("스케줄 관리는 관리자 권한이 필요합니다.");
      return;
    }
    if (target) {
      setEditScheduleId(target.id);
      setSchName(target.name);
      setSchType(target.scheduleType);
      setSchStart(target.startTime);
      setSchEnd(target.endTime);
      setSchBreak(target.breakMinutes);
      setSchWorkDays(target.workDays);
      setSchWeeklyHours(target.weeklyHours);
      setSchDefault(target.isDefault);
    } else {
      setEditScheduleId(0);
      setSchName("");
      setSchType("FIXED");
      setSchStart("09:00");
      setSchEnd("18:00");
      setSchBreak(60);
      setSchWorkDays("월,화,수,목,금");
      setSchWeeklyHours(40);
      setSchDefault(false);
    }
    setScheduleModalOpen(true);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schName.trim()) {
      onError("근무스케줄 명칭을 입력하십시오.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/schedules", {
        method: "POST",
        body: JSON.stringify({
          action: "SAVE_SCHEDULE",
          id: editScheduleId,
          name: schName.trim(),
          scheduleType: schType,
          startTime: schStart,
          endTime: schEnd,
          breakMinutes: Number(schBreak || 0),
          workDays: schWorkDays.trim(),
          weeklyHours: Number(schWeeklyHours || 40),
          isDefault: schDefault,
        }),
      });
      setScheduleModalOpen(false);
      onNotify("근무스케줄이 저장되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "스케줄 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleAssignSchedule = async (
    targetScheduleId: number,
    employeeIds: number[]
  ) => {
    if (!isManagerOrAdmin) {
      onError("스케줄 배정은 관리자 권한이 필요합니다.");
      return;
    }
    if (!targetScheduleId || employeeIds.length === 0) {
      onError("적용할 근무스케줄과 대상 구성원을 선택하십시오.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/schedules", {
        method: "POST",
        body: JSON.stringify({
          action: "ASSIGN_SCHEDULE",
          scheduleId: targetScheduleId,
          employeeIds,
        }),
      });
      setSelectedEmpIds((prev) =>
        prev.filter((id) => !employeeIds.includes(id))
      );
      onNotify(`${employeeIds.length}명의 근무스케줄이 배정되었습니다.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "스케줄 배정에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleGeocodeAddress = async () => {
    const q = locAddress.trim();
    if (!q) {
      onError("검색할 주소를 입력하십시오.");
      return;
    }
    setGeocoding(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
        { headers: { Accept: "application/json" } }
      );
      if (!res.ok) throw new Error("주소 검색 응답 오류");
      const items = (await res.json()) as Array<{ lat?: string; lon?: string }>;
      const first = items[0];
      if (!first?.lat || !first?.lon) {
        onError("해당 주소의 좌표를 찾지 못했습니다. 지도에서 직접 클릭하여 지정하십시오.");
        return;
      }
      setLocLat(Number(first.lat).toFixed(6));
      setLocLng(Number(first.lon).toFixed(6));
      onNotify("주소 좌표가 지도에 반영되었습니다.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "주소 좌표 검색에 실패했습니다.");
    } finally {
      setGeocoding(false);
    }
  };

  const handleApplyBrowserGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      onError("현재 브라우저에서 GPS 위치 조회를 지원하지 않습니다.");
      return;
    }
    setGpsFetching(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsFetching(false);
        setLocLat(pos.coords.latitude.toFixed(6));
        setLocLng(pos.coords.longitude.toFixed(6));
        onNotify("현재 브라우저 GPS 좌표가 반영되었습니다.");
      },
      (err) => {
        setGpsFetching(false);
        onError(`GPS 좌표 조회 실패: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const clientIpBand = toIpWildcardBand(data.clientIp);

  const handleAppendClientIp = () => {
    const currentTokens = locIpsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!currentTokens.includes(clientIpBand)) {
      const next = [...currentTokens, clientIpBand].join(", ");
      setLocIpsText(next);
      onNotify(`접속IP 대역 ${clientIpBand} 항목이 추가되었습니다.`);
    } else {
      onNotify("현재 접속IP 대역이 이미 허용 목록에 포함되어 있습니다.");
    }
  };

  const handleSaveLocation = async () => {
    if (!isManagerOrAdmin) {
      onError("근무지 설정은 관리자 권한이 필요합니다.");
      return;
    }
    if (!locName.trim()) {
      onError("근무지명을 입력하십시오.");
      return;
    }
    const latNum = Number(locLat);
    const lngNum = Number(locLng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
      onError("유효한 위도 및 경도 숫자를 입력하십시오.");
      return;
    }
    setBusy(true);
    try {
      const res = await hrApiFetch<{ success: true; id: number }>(
        "/api/hr/schedules",
        {
          method: "POST",
          body: JSON.stringify({
            action: "SAVE_LOCATION",
            id: selectedLocId,
            companyId: locCompanyId ? Number(locCompanyId) : null,
            name: locName.trim(),
            address: locAddress.trim(),
            latitude: latNum,
            longitude: lngNum,
            radiusMeters: Number(locRadius || 30),
            allowedIps: locIpsText
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            wifiSsids: locWifiSsidsText
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            wifiNote: locWifiNote.trim(),
            openTime: locOpenTime.trim() || "09:00",
            closeTime: locCloseTime.trim() || "18:00",
            defaultBreakMinutes: Math.max(0, Math.round(Number(locDefaultBreak || 0))),
            workDays: locWorkDays.trim() || "월,화,수,목,금",
            isActive: locActive,
          }),
        }
      );
      setSelectedLocId(res.id);
      onNotify("근무지 및 허용IP 설정이 저장되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "근무지 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLocation = async (id: number) => {
    if (!isManagerOrAdmin) {
      onError("근무지 삭제는 관리자 권한이 필요합니다.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/schedules", {
        method: "POST",
        body: JSON.stringify({
          action: "DELETE_LOCATION",
          id,
        }),
      });
      if (selectedLocId === id) {
        loadLocationToForm(null);
      }
      onNotify("근무지가 삭제되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "근무지 삭제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEmploymentPolicy = async () => {
    if (!isManagerOrAdmin) {
      onError("채용유형 근로정책 저장은 관리자 권한이 필요합니다.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/schedules", {
        method: "POST",
        body: JSON.stringify({
          action: "SAVE_EMPLOYMENT_POLICY",
          id: selectedPolicyId,
          employmentType: polType,
          name: polName.trim() || HR_EMPLOYMENT_TYPE_LABELS[polType],
          defaultWageType: polWageType,
          dailyMinutes: Math.max(60, Math.round(Number(polDailyMin || 480))),
          weeklyHours: Math.max(1, Number(polWeeklyHours || 40)),
          breakMinutes: Math.max(0, Math.round(Number(polBreakMin || 0))),
          overtimeMultiplier: Number(polOtMult || 1.5),
          nightMultiplier: Number(polNightMult || 0.5),
          holidayMultiplier: Number(polHolMult || 1.5),
          weeklyHolidayPayYn: polWeeklyHolPay,
          otApprovalRequired: polOtApprovalReq,
          note: polNote.trim(),
        }),
      });
      onNotify(`${HR_EMPLOYMENT_TYPE_LABELS[polType]} 근로정책이 저장되었습니다.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "근로정책 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const allFilteredEmpIds = useMemo(
    () => filteredEmployees.map((e) => e.id),
    [filteredEmployees]
  );
  const isAllEmpSelected =
    allFilteredEmpIds.length > 0 &&
    allFilteredEmpIds.every((id) => selectedEmpIds.includes(id));

  return (
    <div className="flex flex-col gap-3 h-full">
      {/* 상단 서브탭 전환 바 */}
      <div className="hr-subbar p-1.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSubTab("SCHEDULE")}
          className={`hr-btn whitespace-nowrap ${
            subTab === "SCHEDULE" ? "hr-btn-primary" : ""
          }`}
        >
          <CalendarClock className="w-3.5 h-3.5" />
          <span>구성원 근무스케줄 배정</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("WORKPLACE_ASSIGN")}
          className={`hr-btn whitespace-nowrap ${
            subTab === "WORKPLACE_ASSIGN" ? "hr-btn-primary" : ""
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>구성원 근무지 배정</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("LOCATION")}
          className={`hr-btn whitespace-nowrap ${
            subTab === "LOCATION" ? "hr-btn-primary" : ""
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>출퇴근 근무지·사내IP 설정</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("POLICY")}
          className={`hr-btn whitespace-nowrap ${
            subTab === "POLICY" ? "hr-btn-primary" : ""
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>채용유형 근로정책</span>
        </button>
      </div>

      {subTab === "SCHEDULE" ? (
        <>
          {/* 1. 좌상단 Scope 필터 + 2. 우상단 신규 스케줄 등록 */}
          <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-2.5">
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

              <HrField label="스케줄 필터">
                <select
                  value={scheduleFilter}
                  onChange={(e) => setScheduleFilter(e.target.value)}
                  className="hr-select w-56"
                >
                  <option value="ALL">전체</option>
                  {data.schedules.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.name}
                    </option>
                  ))}
                  <option value="UNASSIGNED">미지정</option>
                </select>
              </HrField>

              <HrField label="일괄 배정 대상 스케줄">
                <select
                  value={bulkScheduleId}
                  onChange={(e) => setBulkScheduleId(Number(e.target.value))}
                  className="hr-select w-60"
                >
                  {data.schedules.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </HrField>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openScheduleModal()}
                className="hr-btn hr-btn-primary"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>신규 스케줄 등록</span>
              </button>
            </div>
          </div>

          {/* 등록 스케줄 기준표 (접기/펼치기) */}
          <div className="hr-subbar px-3 py-2 flex flex-col">
            <button
              type="button"
              onClick={() => setScheduleCriteriaOpen((prev) => !prev)}
              aria-expanded={scheduleCriteriaOpen}
              className="w-full flex items-center justify-between gap-2 text-left"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--hr-ink-sub)] whitespace-nowrap">
                {scheduleCriteriaOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>등록 스케줄 기준</span>
                <span className="font-mono text-[var(--hr-ink-muted)]">
                  {data.schedules.length}건
                </span>
              </span>
              <span className="text-[11px] font-medium text-[var(--hr-ink-muted)] whitespace-nowrap">
                {scheduleCriteriaOpen ? "접기" : "펼치기"}
              </span>
            </button>

            {scheduleCriteriaOpen ? (
              <div className="mt-2 pt-2 border-t border-[var(--hr-border)] flex flex-wrap items-center gap-2 max-h-40 overflow-y-auto">
                {data.schedules.map((sch) => (
                  <div
                    key={sch.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--hr-border-strong)] bg-[var(--hr-bg-panel)] text-xs whitespace-nowrap"
                  >
                    <span className="font-bold">{sch.name}</span>
                    <span className="text-[var(--hr-ink-muted)] font-mono">
                      {sch.startTime}~{sch.endTime} · {sch.assignedCount}명
                    </span>
                    {sch.isDefault ? (
                      <HrBadge label="기본" tone="accent" />
                    ) : null}
                    {isManagerOrAdmin ? (
                      <button
                        type="button"
                        onClick={() => openScheduleModal(sch)}
                        className="hr-btn hr-btn-sm !h-5 !px-1.5"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>편집</span>
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          {/* 3. 중앙 본문 구성원 근무스케줄 배정 그리드 */}
          <div className="hr-grid-wrap flex-1 min-h-[380px]">
            <table className="hr-grid">
              <thead>
                <tr>
                  <th>조치</th>
                  <th className="w-9 text-center">
                    <input
                      type="checkbox"
                      aria-label="전체 구성원 선택"
                      checked={isAllEmpSelected}
                      onChange={() =>
                        setSelectedEmpIds(
                          isAllEmpSelected ? [] : allFilteredEmpIds
                        )
                      }
                    />
                  </th>
                  <th>사번</th>
                  <th>성명</th>
                  <th>부서</th>
                  <th>직급·직책</th>
                  <th>현재 근무스케줄</th>
                  <th>소정 출퇴근시각</th>
                  <th>변경 대상 스케줄</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="text-center text-[var(--hr-ink-muted)]"
                    >
                      내용 없음
                    </td>
                  </tr>
                ) : (
                  filteredEmployees.map((emp) => {
                    const rowTarget =
                      rowTargetSchedules[emp.id] ??
                      emp.scheduleId ??
                      bulkScheduleId;
                    return (
                      <tr key={emp.id}>
                        <td>
                          <button
                            type="button"
                            disabled={busy || !isManagerOrAdmin}
                            onClick={() =>
                              void handleAssignSchedule(rowTarget, [emp.id])
                            }
                            className="hr-btn hr-btn-sm hr-btn-primary"
                          >
                            적용
                          </button>
                        </td>
                        <td className="text-center">
                          <input
                            type="checkbox"
                            aria-label={`${emp.name} 선택`}
                            checked={selectedEmpIds.includes(emp.id)}
                            onChange={() =>
                              setSelectedEmpIds((prev) =>
                                prev.includes(emp.id)
                                  ? prev.filter((id) => id !== emp.id)
                                  : [...prev, emp.id]
                              )
                            }
                          />
                        </td>
                        <td className="font-mono text-[var(--hr-ink-sub)]">
                          {emp.employeeNo}
                        </td>
                        <td className="font-bold">{emp.name}</td>
                        <td>{emp.departmentName}</td>
                        <td>
                          {emp.positionName} · {emp.dutyName}
                        </td>
                        <td className="font-bold">{emp.scheduleName}</td>
                        <td className="font-mono">
                          {emp.scheduledStart} ~ {emp.scheduledEnd}
                        </td>
                        <td>
                          <select
                            value={rowTarget}
                            onChange={(e) =>
                              setRowTargetSchedules((prev) => ({
                                ...prev,
                                [emp.id]: Number(e.target.value),
                              }))
                            }
                            className="hr-select !h-7 !py-0.5 text-xs w-56"
                          >
                            {data.schedules.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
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
            <div className="flex items-center gap-2 whitespace-nowrap">
              <span>
                전체 재직인원 {scheduleAudit.total}명 = 스케줄 지정{" "}
                {scheduleAudit.assigned}명 + 미지정 {scheduleAudit.unassigned}명
              </span>
              {selectedEmpIds.length > 0 ? (
                <HrBadge
                  label={`선택 ${selectedEmpIds.length}명`}
                  tone="accent"
                />
              ) : null}
            </div>

            <button
              type="button"
              disabled={
                busy ||
                !isManagerOrAdmin ||
                selectedEmpIds.length === 0 ||
                !bulkScheduleId
              }
              onClick={() =>
                void handleAssignSchedule(bulkScheduleId, selectedEmpIds)
              }
              className="hr-btn hr-btn-success"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>선택 구성원 스케줄 일괄적용</span>
            </button>
          </div>
        </>
      ) : subTab === "WORKPLACE_ASSIGN" ? (
        <DesktopWorkLocationAssignPanel
          data={data}
          onRefresh={onRefresh}
          onError={onError}
          onNotify={onNotify}
        />
      ) : subTab === "LOCATION" ? (
        <>
          {/* 탭 2: 근무지·사내IP 설정 */}
          <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-2.5">
              <HrField label="회사(본사·자회사)">
                <select
                  value={locCompanyFilter}
                  onChange={(e) => setLocCompanyFilter(e.target.value)}
                  className="hr-select w-48"
                >
                  <option value="ALL">전체 ({data.companies.length}개사)</option>
                  {data.companies.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      [{HR_COMPANY_TYPE_LABELS[c.companyType]}] {c.name} ({c.locationCount}개소)
                    </option>
                  ))}
                </select>
              </HrField>

              <HrField label="사용상태 필터">
                <select
                  value={locStatusFilter}
                  onChange={(e) =>
                    setLocStatusFilter(
                      e.target.value as "ALL" | "ACTIVE" | "INACTIVE"
                    )
                  }
                  className="hr-select w-36"
                >
                  <option value="ALL">전체</option>
                  <option value="ACTIVE">사용중</option>
                  <option value="INACTIVE">미사용</option>
                </select>
              </HrField>
            </div>

            <button
              type="button"
              onClick={() => loadLocationToForm(null)}
              className="hr-btn hr-btn-primary"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>신규 근무지 작성</span>
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 flex-1 min-h-[400px]">
            <div className="xl:col-span-6 hr-grid-wrap">
              <table className="hr-grid">
                <thead>
                  <tr>
                    <th className="whitespace-nowrap">조치</th>
                    <th className="whitespace-nowrap">소속 회사</th>
                    <th className="whitespace-nowrap">근무지명</th>
                    <th className="whitespace-nowrap">영업시간</th>
                    <th className="whitespace-nowrap">허용반경 m</th>
                    <th className="whitespace-nowrap">위도·경도</th>
                    <th className="whitespace-nowrap">WiFi SSID</th>
                    <th className="whitespace-nowrap">허용 공인IP</th>
                    <th className="whitespace-nowrap">사용상태</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLocations.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="text-center text-[var(--hr-ink-muted)] whitespace-nowrap"
                      >
                        내용 없음
                      </td>
                    </tr>
                  ) : (
                    filteredLocations.map((loc) => {
                      const isSel = selectedLocId === loc.id;
                      return (
                        <tr
                          key={loc.id}
                          onClick={() => loadLocationToForm(loc)}
                          className={
                            isSel
                              ? "!bg-[var(--hr-primary-tint)] cursor-pointer"
                              : "cursor-pointer"
                          }
                        >
                          <td className="whitespace-nowrap">
                            <div className="flex items-center gap-1 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  loadLocationToForm(loc);
                                }}
                                className={`hr-btn hr-btn-sm whitespace-nowrap ${
                                  isSel ? "hr-btn-primary" : ""
                                }`}
                              >
                                편집
                              </button>
                              {isManagerOrAdmin ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleDeleteLocation(loc.id);
                                  }}
                                  className="hr-btn hr-btn-danger hr-btn-sm whitespace-nowrap"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>삭제</span>
                                </button>
                              ) : null}
                            </div>
                          </td>
                          <td className="whitespace-nowrap text-[var(--hr-ink-sub)]">
                            {loc.companyName || "-"}
                          </td>
                          <td className="font-bold whitespace-nowrap">{loc.name}</td>
                          <td className="font-mono whitespace-nowrap">
                            {loc.openTime || "09:00"}~{loc.closeTime || "18:00"}
                          </td>
                          <td className="font-mono whitespace-nowrap">{loc.radiusMeters}m</td>
                          <td className="font-mono text-[var(--hr-ink-sub)] whitespace-nowrap">
                            {loc.latitude.toFixed(4)}, {loc.longitude.toFixed(4)}
                          </td>
                          <td className="whitespace-nowrap">
                            {(loc.wifiSsids || []).join(", ") || "-"}
                          </td>
                          <td className="font-mono whitespace-nowrap">
                            {loc.allowedIps.join(", ") || "-"}
                          </td>
                          <td className="whitespace-nowrap">
                            <HrBadge
                              label={loc.isActive ? "사용중" : "미사용"}
                              tone={loc.isActive ? "accent" : "neutral"}
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* 우측 근무지 상세 편집 상세 */}
            <div className="xl:col-span-6 hr-panel p-4 flex flex-col justify-between gap-3">
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--hr-border)]">
                  <span className="text-sm font-bold whitespace-nowrap">
                    {selectedLocId > 0
                      ? `근무지 상세 편집 · ID #${selectedLocId}`
                      : "신규 출퇴근 근무지 등록"}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={gpsFetching}
                      onClick={handleApplyBrowserGps}
                      className="hr-btn hr-btn-sm"
                    >
                      <MapPin className="w-3 h-3" />
                      <span>
                        {gpsFetching
                          ? "좌표 수신 중"
                          : "현재 브라우저 GPS 좌표 반영"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAppendClientIp}
                      className="hr-btn hr-btn-sm"
                    >
                      <Wifi className="w-3 h-3" />
                      <span>접속IP 대역 {clientIpBand} 추가</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <HrField label="소속 회사" required>
                    <select
                      value={locCompanyId}
                      onChange={(e) => setLocCompanyId(e.target.value)}
                      className="hr-select w-full"
                    >
                      <option value="">미지정</option>
                      {data.companies.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          [{HR_COMPANY_TYPE_LABELS[c.companyType]}] {c.name}
                        </option>
                      ))}
                    </select>
                  </HrField>

                  <HrField label="근무지명" required>
                    <input
                      type="text"
                      value={locName}
                      onChange={(e) => setLocName(e.target.value)}
                      className="hr-input w-full"
                    />
                  </HrField>

                  <HrField label="사용상태" required>
                    <select
                      value={locActive ? "ACTIVE" : "INACTIVE"}
                      onChange={(e) =>
                        setLocActive(e.target.value === "ACTIVE")
                      }
                      className="hr-select w-full"
                    >
                      <option value="ACTIVE">사용중</option>
                      <option value="INACTIVE">미사용</option>
                    </select>
                  </HrField>
                </div>

                <HrField label="주소">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={locAddress}
                      onChange={(e) => setLocAddress(e.target.value)}
                      className="hr-input flex-1 min-w-0"
                    />
                    <button
                      type="button"
                      disabled={geocoding}
                      onClick={() => void handleGeocodeAddress()}
                      className="hr-btn hr-btn-sm shrink-0 whitespace-nowrap"
                    >
                      <Search className="w-3 h-3" />
                      <span>{geocoding ? "검색중" : "주소 좌표검색"}</span>
                    </button>
                  </div>
                </HrField>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <HrField label="위도" required>
                    <input
                      type="number"
                      step="0.000001"
                      value={locLat}
                      onChange={(e) => setLocLat(e.target.value)}
                      className="hr-input w-full font-mono"
                    />
                  </HrField>

                  <HrField label="경도" required>
                    <input
                      type="number"
                      step="0.000001"
                      value={locLng}
                      onChange={(e) => setLocLng(e.target.value)}
                      className="hr-input w-full font-mono"
                    />
                  </HrField>

                  <HrField label="허용반경 m" required>
                    <input
                      type="number"
                      min={30}
                      max={5000}
                      step={10}
                      value={locRadius}
                      onChange={(e) => setLocRadius(Number(e.target.value))}
                      className="hr-input w-full font-mono"
                    />
                  </HrField>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <HrField label="개점시각">
                    <input
                      type="time"
                      value={locOpenTime}
                      onChange={(e) => setLocOpenTime(e.target.value)}
                      className="hr-input w-full font-mono"
                    />
                  </HrField>

                  <HrField label="폐점시각">
                    <input
                      type="time"
                      value={locCloseTime}
                      onChange={(e) => setLocCloseTime(e.target.value)}
                      className="hr-input w-full font-mono"
                    />
                  </HrField>

                  <HrField label="기본 휴게 분">
                    <input
                      type="number"
                      min={0}
                      step={10}
                      value={locDefaultBreak}
                      onChange={(e) => setLocDefaultBreak(Number(e.target.value))}
                      className="hr-input w-full font-mono"
                    />
                  </HrField>

                  <HrField label="영업요일">
                    <input
                      type="text"
                      value={locWorkDays}
                      onChange={(e) => setLocWorkDays(e.target.value)}
                      className="hr-input w-full"
                    />
                  </HrField>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <HrField label="WiFi SSID 목록">
                    <input
                      type="text"
                      value={locWifiSsidsText}
                      onChange={(e) => setLocWifiSsidsText(e.target.value)}
                      className="hr-input w-full"
                    />
                  </HrField>

                  <HrField label="WiFi 공유기·BSSID 메모">
                    <input
                      type="text"
                      value={locWifiNote}
                      onChange={(e) => setLocWifiNote(e.target.value)}
                      className="hr-input w-full"
                    />
                  </HrField>
                </div>

                <HrField label="허용 공인IP 목록">
                  <textarea
                    rows={2}
                    value={locIpsText}
                    onChange={(e) => setLocIpsText(e.target.value)}
                    className="hr-textarea w-full font-mono"
                  />
                </HrField>

                <HrField label="사업장 위치 · 허용반경 지도">
                  <HrLocationMap
                    latitude={Number(locLat)}
                    longitude={Number(locLng)}
                    radiusMeters={Number(locRadius || 30)}
                    interactive={isManagerOrAdmin}
                    onSelectCoords={(lat, lng) => {
                      setLocLat(lat.toFixed(6));
                      setLocLng(lng.toFixed(6));
                    }}
                    heightClass="h-[270px]"
                  />
                </HrField>
              </div>
            </div>
          </div>

          <div className="hr-audit-bar">
            <div className="whitespace-nowrap">
              등록 근무지 {locationAudit.total}개소 = 사용중{" "}
              {locationAudit.active}개소 + 미사용 {locationAudit.inactive}개소
            </div>

            <button
              type="button"
              disabled={busy || !isManagerOrAdmin}
              onClick={() => void handleSaveLocation()}
              className="hr-btn hr-btn-primary whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>근무지 저장</span>
            </button>
          </div>
        </>
      ) : (
        <>
          {/* 탭 3: 채용유형 근로정책 */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 flex-1 min-h-[420px]">
            <div className="xl:col-span-7 hr-grid-wrap">
              <table className="hr-grid">
                <thead>
                  <tr>
                    <th className="whitespace-nowrap">조치</th>
                    <th className="whitespace-nowrap">채용유형</th>
                    <th className="whitespace-nowrap">기본 임금형태</th>
                    <th className="whitespace-nowrap">1일 소정</th>
                    <th className="whitespace-nowrap">주 소정</th>
                    <th className="whitespace-nowrap">기본 휴게</th>
                    <th className="whitespace-nowrap">가산배율(연장/야간/휴일)</th>
                    <th className="whitespace-nowrap">주휴수당</th>
                    <th className="whitespace-nowrap">초과 건별승인</th>
                  </tr>
                </thead>
                <tbody>
                  {data.employmentPolicies.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="text-center text-[var(--hr-ink-muted)] whitespace-nowrap"
                      >
                        내용 없음
                      </td>
                    </tr>
                  ) : (
                    data.employmentPolicies.map((pol) => {
                      const isSel = selectedPolicyId === pol.id;
                      return (
                        <tr
                          key={pol.id}
                          onClick={() => loadPolicyToForm(pol)}
                          className={
                            isSel
                              ? "!bg-[var(--hr-primary-tint)] cursor-pointer"
                              : "cursor-pointer"
                          }
                        >
                          <td className="whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                loadPolicyToForm(pol);
                              }}
                              className={`hr-btn hr-btn-sm whitespace-nowrap ${
                                isSel ? "hr-btn-primary" : ""
                              }`}
                            >
                              편집
                            </button>
                          </td>
                          <td className="font-bold whitespace-nowrap">
                            {HR_EMPLOYMENT_TYPE_LABELS[pol.employmentType]}
                          </td>
                          <td className="whitespace-nowrap">
                            <HrBadge
                              label={HR_WAGE_TYPE_LABELS[pol.defaultWageType]}
                              tone="neutral"
                            />
                          </td>
                          <td className="font-mono whitespace-nowrap">
                            {pol.dailyMinutes}분 ({Number((pol.dailyMinutes / 60).toFixed(1))}h)
                          </td>
                          <td className="font-mono whitespace-nowrap">
                            {pol.weeklyHours}h
                          </td>
                          <td className="font-mono whitespace-nowrap">
                            {pol.breakMinutes}분
                          </td>
                          <td className="font-mono whitespace-nowrap">
                            {pol.overtimeMultiplier}x / {pol.nightMultiplier}x /{" "}
                            {pol.holidayMultiplier}x
                          </td>
                          <td className="whitespace-nowrap">
                            <HrBadge
                              label={pol.weeklyHolidayPayYn ? "적용" : "미적용"}
                              tone={pol.weeklyHolidayPayYn ? "accent" : "neutral"}
                            />
                          </td>
                          <td className="whitespace-nowrap">
                            <HrBadge
                              label={pol.otApprovalRequired ? "필수" : "자동"}
                              tone={pol.otApprovalRequired ? "alert" : "neutral"}
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="xl:col-span-5 hr-panel p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
                <span className="text-sm font-bold whitespace-nowrap">
                  채용유형 근로정책 편집 · {HR_EMPLOYMENT_TYPE_LABELS[polType]}
                </span>
                <HrBadge label={HR_WAGE_TYPE_LABELS[polWageType]} tone="accent" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <HrField label="정책명" required>
                  <input type="text" value={polName} onChange={(e) => setPolName(e.target.value)} disabled={!isManagerOrAdmin} className="hr-input w-full" />
                </HrField>
                <HrField label="기본 임금형태" required>
                  <select value={polWageType} onChange={(e) => setPolWageType(e.target.value as HrWageType)} disabled={!isManagerOrAdmin} className="hr-select w-full">
                    {(Object.keys(HR_WAGE_TYPE_LABELS) as HrWageType[]).map((k) => (
                      <option key={k} value={k}>{HR_WAGE_TYPE_LABELS[k]}</option>
                    ))}
                  </select>
                </HrField>
                <HrField label="1일 소정근로 분" required>
                  <input type="number" min={60} step={30} value={polDailyMin} onChange={(e) => setPolDailyMin(Number(e.target.value))} disabled={!isManagerOrAdmin} className="hr-input w-full font-mono" />
                </HrField>
                <HrField label="주 소정근로 시간" required>
                  <input type="number" min={1} step={0.5} value={polWeeklyHours} onChange={(e) => setPolWeeklyHours(Number(e.target.value))} disabled={!isManagerOrAdmin} className="hr-input w-full font-mono" />
                </HrField>
                <HrField label="기본 휴게 분" required>
                  <input type="number" min={0} step={10} value={polBreakMin} onChange={(e) => setPolBreakMin(Number(e.target.value))} disabled={!isManagerOrAdmin} className="hr-input w-full font-mono" />
                </HrField>
                <HrField label="연장 가산배율" required>
                  <input type="number" min={1} step={0.1} value={polOtMult} onChange={(e) => setPolOtMult(Number(e.target.value))} disabled={!isManagerOrAdmin} className="hr-input w-full font-mono" />
                </HrField>
                <HrField label="야간 가산배율" required>
                  <input type="number" min={0} step={0.1} value={polNightMult} onChange={(e) => setPolNightMult(Number(e.target.value))} disabled={!isManagerOrAdmin} className="hr-input w-full font-mono" />
                </HrField>
                <HrField label="휴일 가산배율" required>
                  <input type="number" min={1} step={0.1} value={polHolMult} onChange={(e) => setPolHolMult(Number(e.target.value))} disabled={!isManagerOrAdmin} className="hr-input w-full font-mono" />
                </HrField>
                <HrField label="주휴수당 적용">
                  <select value={polWeeklyHolPay ? "YES" : "NO"} onChange={(e) => setPolWeeklyHolPay(e.target.value === "YES")} disabled={!isManagerOrAdmin} className="hr-select w-full">
                    <option value="YES">적용</option>
                    <option value="NO">미적용</option>
                  </select>
                </HrField>
                <HrField label="초과근무 건별승인">
                  <select value={polOtApprovalReq ? "YES" : "NO"} onChange={(e) => setPolOtApprovalReq(e.target.value === "YES")} disabled={!isManagerOrAdmin} className="hr-select w-full">
                    <option value="YES">건별승인 필수</option>
                    <option value="NO">자동인정</option>
                  </select>
                </HrField>
              </div>
              <HrField label="정책 비고">
                <input type="text" value={polNote} onChange={(e) => setPolNote(e.target.value)} disabled={!isManagerOrAdmin} className="hr-input w-full" />
              </HrField>
            </div>
          </div>

          <div className="hr-audit-bar">
            <div className="whitespace-nowrap">
              등록 채용유형 근로정책 {data.employmentPolicies.length}종
            </div>

            <button
              type="button"
              disabled={busy || !isManagerOrAdmin || selectedPolicyId === 0}
              onClick={() => void handleSaveEmploymentPolicy()}
              className="hr-btn hr-btn-primary whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>정책 저장</span>
            </button>
          </div>
        </>
      )}

      {/* 신규·편집 근무스케줄 모달 */}
      {scheduleModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <form
            onSubmit={handleSaveSchedule}
            className="hr-panel w-full max-w-lg p-4 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                {editScheduleId > 0 ? "근무스케줄 편집" : "신규 근무스케줄 등록"}
              </span>
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <HrField label="근무스케줄 명칭" required>
              <input
                type="text"
                value={schName}
                onChange={(e) => setSchName(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <HrField label="근무유형" required>
                <select
                  value={schType}
                  onChange={(e) => setSchType(e.target.value as HrScheduleType)}
                  className="hr-select w-full"
                >
                  {(Object.keys(HR_SCHEDULE_TYPE_LABELS) as HrScheduleType[]).map(
                    (k) => (
                      <option key={k} value={k}>
                        {HR_SCHEDULE_TYPE_LABELS[k]}
                      </option>
                    )
                  )}
                </select>
              </HrField>

              <HrField label="기본 스케줄 지정">
                <select
                  value={schDefault ? "YES" : "NO"}
                  onChange={(e) => setSchDefault(e.target.value === "YES")}
                  className="hr-select w-full"
                >
                  <option value="NO">일반</option>
                  <option value="YES">전사 기본 스케줄</option>
                </select>
              </HrField>

              <HrField label="출근시각" required>
                <input
                  type="time"
                  value={schStart}
                  onChange={(e) => setSchStart(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="퇴근시각" required>
                <input
                  type="time"
                  value={schEnd}
                  onChange={(e) => setSchEnd(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="휴게시간 분" required>
                <input
                  type="number"
                  min={0}
                  step={10}
                  value={schBreak}
                  onChange={(e) => setSchBreak(Number(e.target.value))}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="주소정 근로시간" required>
                <input
                  type="number"
                  min={1}
                  step={0.5}
                  value={schWeeklyHours}
                  onChange={(e) => setSchWeeklyHours(Number(e.target.value))}
                  className="hr-input w-full"
                />
              </HrField>
            </div>

            <HrField label="근무요일" required>
              <input
                type="text"
                value={schWorkDays}
                onChange={(e) => setSchWorkDays(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hr-border)]">
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="hr-btn"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={busy}
                className="hr-btn hr-btn-primary"
              >
                스케줄 저장
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

export default DesktopScheduleLocationView;

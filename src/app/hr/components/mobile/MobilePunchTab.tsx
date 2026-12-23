"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import type {
  HrBootstrapPayload,
  HrMobileTabKey,
  HrPunchType,
} from "@/lib/hrStandaloneTypes";
import { HR_VERIFY_STATUS_LABELS } from "@/lib/hrStandaloneTypes";
import {
  evaluateAttendanceVerification,
  formatKstTimeHm,
  formatMinutesAsHoursText,
  getKstTodayYmd,
} from "@/lib/hrStandaloneDomain";
import { hrApiFetch } from "@/lib/hrClientApi";
import {
  getOrCreateHrDeviceUid,
  verifyHrBiometricForPunch,
} from "@/lib/hrWebAuthnClient";
import { HrField } from "../shared/HrSharedUi";

const HrLocationMap = dynamic(() => import("../shared/HrLocationMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[180px] rounded border border-[var(--hr-line)] flex items-center justify-center text-xs text-[var(--hr-muted)]">
      지도 불러오는 중
    </div>
  ),
});

export interface MobilePunchTabProps {
  data: HrBootstrapPayload;
  onRefresh: (opts?: { ym?: string; date?: string }) => Promise<void>;
  onError: (message: string) => void;
  onNotify: (message: string) => void;
  onNavigateTab?: (tab: HrMobileTabKey) => void;
}

const WEEKDAY_KO = ["일", "월", "화", "수", "목", "금", "토"];

function formatKstClock(now: Date): { dateText: string; timeText: string } {
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const ymd = kst.toISOString().slice(0, 10);
  const hms = kst.toISOString().slice(11, 19);
  const dow = WEEKDAY_KO[kst.getUTCDay()] ?? "";
  return { dateText: `${ymd} ${dow}`, timeText: hms };
}

export function MobilePunchTab({
  data,
  onRefresh,
  onError,
  onNotify,
  onNavigateTab,
}: MobilePunchTabProps) {
  const [clock, setClock] = useState<{ dateText: string; timeText: string }>(() => ({
    dateText: data.selectedDate || getKstTodayYmd(),
    timeText: "--:--:--",
  }));
  const [coords, setCoords] = useState<{
    lat: number;
    lng: number;
    accuracy: number | null;
  } | null>(null);
  const [locating, setLocating] = useState(false);
  const [outOfRangeReason, setOutOfRangeReason] = useState("");
  const [submittingPunch, setSubmittingPunch] = useState<HrPunchType | null>(null);
  const [unregistering, setUnregistering] = useState(false);
  const [currentDeviceUid, setCurrentDeviceUid] = useState("");
  const hasBiometric = Boolean(data.myCard.hasBiometricCredential);
  const registeredDeviceUid = data.myCard.registeredDeviceUid || "";
  const hasRegisteredDevice = Boolean(hasBiometric || registeredDeviceUid);
  const isDeviceMismatch = Boolean(
    hasRegisteredDevice &&
      currentDeviceUid &&
      registeredDeviceUid !== currentDeviceUid
  );

  const handleUnregisterDevice = async () => {
    if (unregistering) return;
    if (!window.confirm("등록된 단말기 정보를 취소(초기화)합니다. 계속하시겠습니까?")) {
      return;
    }
    setUnregistering(true);
    try {
      await hrApiFetch("/api/hr/webauthn", {
        method: "POST",
        body: JSON.stringify({ action: "UNREGISTER_DEVICE" }),
      });
      await onRefresh();
      onNotify("기기등록이 취소되었습니다.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "기기등록 취소에 실패했습니다.");
    } finally {
      setUnregistering(false);
    }
  };

  useEffect(() => {
    setCurrentDeviceUid(getOrCreateHrDeviceUid());
  }, []);

  useEffect(() => {
    const tick = () => setClock(formatKstClock(new Date()));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const unreadNotices = useMemo(
    () => data.posts.filter((p) => p.boardCategory === "NOTICE" && !p.isReadByMe),
    [data.posts]
  );

  const pendingPlanPromo = useMemo(
    () =>
      (data.leavePromotions ?? []).find(
        (p) =>
          p.employeeId === data.user.id &&
          p.planRequired &&
          (p.status !== "PLAN_SUBMITTED" || p.reviewStatus === "REVISION_REQUIRED")
      ) ?? null,
    [data.leavePromotions, data.user.id]
  );

  const assignedLocations = useMemo(() => {
    const ids = new Set<number>();
    if (data.myCard.workLocationId) ids.add(data.myCard.workLocationId);
    for (const lid of data.myCard.workLocationIds ?? []) {
      if (lid > 0) ids.add(lid);
    }
    if (ids.size === 0) return [];
    return data.locations.filter((l) => ids.has(l.id));
  }, [data.myCard.workLocationId, data.myCard.workLocationIds, data.locations]);

  const [selectedLocationId, setSelectedLocationId] = useState<number | null>(
    () => assignedLocations[0]?.id ?? null
  );

  useEffect(() => {
    if (assignedLocations.length === 0) {
      setSelectedLocationId(null);
    } else if (
      !selectedLocationId ||
      !assignedLocations.some((l) => l.id === selectedLocationId)
    ) {
      setSelectedLocationId(assignedLocations[0].id);
    }
  }, [assignedLocations, selectedLocationId]);

  const targetLocationsForEval = useMemo(() => {
    if (assignedLocations.length === 0) return data.locations;
    if (selectedLocationId) {
      const picked = assignedLocations.find((l) => l.id === selectedLocationId);
      if (picked) return [picked];
    }
    return assignedLocations;
  }, [assignedLocations, selectedLocationId, data.locations]);

  const evaluation = useMemo(
    () =>
      evaluateAttendanceVerification({
        lat: coords?.lat,
        lng: coords?.lng,
        clientIp: data.clientIp,
        locations: targetLocationsForEval,
      }),
    [coords, data.clientIp, targetLocationsForEval]
  );

  const today = data.todayAttendance;
  const hasClockIn = Boolean(today?.clockInAt);
  const hasClockOut = Boolean(today?.clockOutAt);
  const hasEarlyLeave = Boolean(today?.earlyLeaveAt);

  const statusText = !hasClockIn
    ? "출근전"
    : hasEarlyLeave
    ? "조퇴"
    : hasClockOut
    ? "퇴근"
    : "근무중";

  const needReason = evaluation.verifyStatus === "VERIFY_REQUIRED";

  const handleMeasureGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      onError("위치 확인을 지원하지 않는 기기입니다.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Number.isFinite(pos.coords.accuracy)
            ? Math.round(pos.coords.accuracy)
            : null,
        });
        onNotify("위치 확인 완료");
      },
      (err) => {
        setLocating(false);
        onError(`위치 확인 실패: ${err.message || "위치 권한 확인 필요"}`);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  };

  const handlePunch = async (punchType: "CLOCK_IN" | "CLOCK_OUT") => {
    if (submittingPunch) return;

    if (needReason && !outOfRangeReason.trim()) {
      onError("범위 외 사유를 입력하십시오.");
      return;
    }

    setSubmittingPunch(punchType);
    try {
      const deviceUid = currentDeviceUid || getOrCreateHrDeviceUid();
      let biometricToken = "";
      if (hasBiometric && !isDeviceMismatch) {
        biometricToken = await verifyHrBiometricForPunch();
      }
      const res = await hrApiFetch<{ isEarlyLeave?: boolean }>(
        "/api/hr/attendance",
        {
          method: "POST",
          body: JSON.stringify({
            action: "PUNCH",
            punchType,
            biometricToken,
            deviceUid,
            workLocationId: selectedLocationId,
            lat: coords?.lat ?? null,
            lng: coords?.lng ?? null,
            latitude: coords?.lat ?? null,
            longitude: coords?.lng ?? null,
            outOfRangeReason: outOfRangeReason.trim(),
          }),
        }
      );
      await onRefresh();
      onNotify(
        punchType === "CLOCK_IN"
          ? "출근 완료"
          : res.isEarlyLeave
          ? "조퇴 처리 완료"
          : "퇴근 완료"
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : "요청 처리 실패");
    } finally {
      setSubmittingPunch(null);
    }
  };

  return (
    <div className="flex flex-col">
      {unreadNotices.length > 0 ? (
        <button
          type="button"
          onClick={() => onNavigateTab?.("BOARD")}
          className="w-full h-11 flex items-center justify-between gap-2 text-left text-xs text-[var(--hr-alert)] border-b border-[var(--hr-line)]"
        >
          <span className="whitespace-nowrap shrink-0">
            미열람 공지 {unreadNotices.length}건
          </span>
          <span className="truncate">{unreadNotices[0]?.title}</span>
        </button>
      ) : null}

      {pendingPlanPromo ? (
        <button
          type="button"
          onClick={() => onNavigateTab?.("REQUEST")}
          className="w-full h-11 flex items-center justify-between gap-2 text-left text-xs text-[var(--hr-accent)] border-b border-[var(--hr-line)]"
        >
          <span className="font-bold whitespace-nowrap shrink-0">
            {pendingPlanPromo.quarter}분기말 연차사용계획서 미제출
          </span>
          <span className="truncate font-mono">
            잔여 {pendingPlanPromo.remainingDays}일 · 입력하기
          </span>
        </button>
      ) : null}

      <section className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-2">
        <div className="flex items-end justify-between gap-2">
          <div className="flex flex-col min-w-0">
            <span className="text-xs text-[var(--hr-muted)] whitespace-nowrap">
              {clock.dateText}
            </span>
            <span className="text-2xl font-bold text-[var(--hr-ink)] whitespace-nowrap">
              {clock.timeText}
            </span>
          </div>
          <span className="text-sm font-bold text-[var(--hr-ink)] whitespace-nowrap shrink-0">
            {statusText}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-[var(--hr-muted)] truncate">
            {data.myCard.scheduleName}
          </span>
          <span className="text-[var(--hr-ink)] whitespace-nowrap shrink-0">
            {data.myCard.scheduledStart} ~ {data.myCard.scheduledEnd}
          </span>
        </div>
      </section>

      <section className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-3">
        {assignedLocations.length === 1 ? (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--hr-muted)] whitespace-nowrap shrink-0">
              지정 근무지
            </span>
            <span className="font-bold text-[var(--hr-ink)] truncate">
              {assignedLocations[0].name}
            </span>
          </div>
        ) : assignedLocations.length > 1 ? (
          <HrField label={`출퇴근 근무지 선택 (지정 ${assignedLocations.length}곳)`} required>
            <select
              value={selectedLocationId ?? ""}
              onChange={(e) => setSelectedLocationId(Number(e.target.value) || null)}
              className="hr-select w-full"
            >
              {assignedLocations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </HrField>
        ) : null}

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 text-xs whitespace-nowrap">
            <span
              className={`font-bold shrink-0 ${
                needReason ? "text-[var(--hr-alert)]" : "text-[var(--hr-accent)]"
              }`}
            >
              {needReason ? "확인필요" : "정상인증"}
            </span>
            {coords ? (
              <span className="text-[var(--hr-muted)] truncate">
                {evaluation.matchedLocationName} · {evaluation.distanceMeters ?? 0}m
              </span>
            ) : null}
          </div>
          <button
            type="button"
            disabled={locating}
            onClick={handleMeasureGps}
            className="hr-btn h-11 px-4 whitespace-nowrap shrink-0"
          >
            {locating ? "확인중" : "위치 확인"}
          </button>
        </div>

        {coords ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--hr-muted)] font-mono">
              <span className="truncate">
                {coords.lat.toFixed(6)}, {coords.lng.toFixed(6)}
                {coords.accuracy !== null ? ` · ±${coords.accuracy}m` : ""}
              </span>
              <span className="shrink-0 whitespace-nowrap">
                청색:사업장 · 적색:현재위치
              </span>
            </div>
            {(() => {
              const targetLoc =
                targetLocationsForEval.find(
                  (l) => l.name === evaluation.matchedLocationName
                ) ??
                targetLocationsForEval.find((l) => l.isActive) ??
                targetLocationsForEval[0];
              return (
                <HrLocationMap
                  latitude={targetLoc ? targetLoc.latitude : coords.lat}
                  longitude={targetLoc ? targetLoc.longitude : coords.lng}
                  radiusMeters={targetLoc ? targetLoc.radiusMeters : 0}
                  userCoords={targetLoc ? { lat: coords.lat, lng: coords.lng } : null}
                  interactive={false}
                  heightClass="h-[180px]"
                />
              );
            })()}
          </div>
        ) : null}

        {needReason ? (
          <HrField label="범위 외 사유" required>
            <input
              type="text"
              value={outOfRangeReason}
              onChange={(e) => setOutOfRangeReason(e.target.value)}
              className="hr-input w-full"
            />
          </HrField>
        ) : null}

        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex flex-col min-w-0">
            {isDeviceMismatch ? (
              <span className="font-bold text-[var(--hr-alert)] whitespace-nowrap">
                단말기 불일치 · 상단 기기변경등록 필요
              </span>
            ) : hasBiometric ? (
              <span className="font-bold text-[var(--hr-accent)] truncate">
                등록 단말 · {data.myCard.biometricDeviceLabel || data.myCard.registeredDeviceLabel || "본인 단말"}
              </span>
            ) : (
              <span className="text-[var(--hr-muted)] whitespace-nowrap">
                본인 단말기 미등록 · 상단 기기 등록 필요
              </span>
            )}
            <span className="text-[11px] font-mono text-[var(--hr-muted)] truncate">
              단말ID: {currentDeviceUid || "-"}
            </span>
          </div>
          {hasRegisteredDevice ? (
            <button
              type="button"
              disabled={unregistering}
              onClick={() => void handleUnregisterDevice()}
              className="hr-btn h-8 px-2.5 text-xs whitespace-nowrap shrink-0 text-[var(--hr-alert)]"
            >
              {unregistering ? "취소중" : "기기등록 취소"}
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={Boolean(submittingPunch) || hasClockIn}
            onClick={() => handlePunch("CLOCK_IN")}
            className="hr-btn hr-btn-primary h-11 whitespace-nowrap"
          >
            {submittingPunch === "CLOCK_IN" ? "처리중" : "출근"}
          </button>
          <button
            type="button"
            disabled={Boolean(submittingPunch) || !hasClockIn || hasClockOut}
            onClick={() => handlePunch("CLOCK_OUT")}
            className="hr-btn h-11 whitespace-nowrap"
          >
            {submittingPunch === "CLOCK_OUT" ? "처리중" : "퇴근"}
          </button>
        </div>
      </section>

      <section className="py-3 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-[var(--hr-ink)] whitespace-nowrap">
            오늘 기록
          </span>
          <span
            className={`text-xs whitespace-nowrap ${
              today && today.verifyStatus !== "VERIFIED"
                ? "text-[var(--hr-alert)]"
                : "text-[var(--hr-muted)]"
            }`}
          >
            {today ? HR_VERIFY_STATUS_LABELS[today.verifyStatus] : "기록없음"}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          {[
            { label: "출근", value: formatKstTimeHm(today?.clockInAt), alert: false },
            {
              label: "조퇴",
              value: formatKstTimeHm(today?.earlyLeaveAt),
              alert: Boolean(today?.earlyLeaveAt),
            },
            { label: "퇴근", value: formatKstTimeHm(today?.clockOutAt), alert: false },
            {
              label: "근무시간",
              value: today ? formatMinutesAsHoursText(today.workMinutes) : "-",
              alert: false,
            },
          ].map(({ label, value, alert }) => (
            <div
              key={label}
              className="flex items-center justify-between gap-2 border-b border-[var(--hr-line)] pb-1 text-xs"
            >
              <span className="text-[var(--hr-muted)] whitespace-nowrap shrink-0">
                {label}
              </span>
              <span
                className={`whitespace-nowrap ${
                  alert ? "font-bold text-[var(--hr-alert)]" : "text-[var(--hr-ink)]"
                }`}
              >
                {value}
              </span>
            </div>
          ))}
        </div>

        {today && (today.outOfRangeReason || today.earlyLeaveReason) ? (
          <div className="text-xs text-[var(--hr-muted)] flex flex-col gap-0.5">
            {today.outOfRangeReason ? (
              <div className="truncate">사유: {today.outOfRangeReason}</div>
            ) : null}
            {today.earlyLeaveReason ? (
              <div className="truncate">조퇴사유: {today.earlyLeaveReason}</div>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}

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
  registerHrBiometricDevice,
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
  const [earlyLeaveReason, setEarlyLeaveReason] = useState("");
  const [showEarlyLeaveField, setShowEarlyLeaveField] = useState(false);
  const [submittingPunch, setSubmittingPunch] = useState<HrPunchType | null>(null);
  const [registeringBio, setRegisteringBio] = useState(false);
  const hasBiometric = Boolean(data.myCard.hasBiometricCredential);

  const handleRegisterBiometric = async () => {
    if (registeringBio) return;
    setRegisteringBio(true);
    try {
      const res = await registerHrBiometricDevice();
      await onRefresh();
      onNotify(`생체인증 등록 완료 (${res.deviceLabel})`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "생체인증 등록 실패");
    } finally {
      setRegisteringBio(false);
    }
  };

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

  const evaluation = useMemo(
    () =>
      evaluateAttendanceVerification({
        lat: coords?.lat,
        lng: coords?.lng,
        clientIp: data.clientIp,
        locations: data.locations,
      }),
    [coords, data.clientIp, data.locations]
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

  const handlePunch = async (punchType: HrPunchType) => {
    if (submittingPunch) return;

    if (punchType === "EARLY_LEAVE") {
      if (!showEarlyLeaveField && !earlyLeaveReason.trim()) {
        setShowEarlyLeaveField(true);
        return;
      }
      if (!earlyLeaveReason.trim()) {
        onError("조퇴 사유를 입력하십시오.");
        return;
      }
    }

    if (needReason && !outOfRangeReason.trim()) {
      onError("범위 외 사유를 입력하십시오.");
      return;
    }

    setSubmittingPunch(punchType);
    try {
      let biometricToken = "";
      if (hasBiometric) {
        biometricToken = await verifyHrBiometricForPunch();
      }
      await hrApiFetch("/api/hr/attendance", {
        method: "POST",
        body: JSON.stringify({
          action: "PUNCH",
          punchType,
          biometricToken,
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
          latitude: coords?.lat ?? null,
          longitude: coords?.lng ?? null,
          outOfRangeReason: outOfRangeReason.trim(),
          earlyLeaveReason:
            punchType === "EARLY_LEAVE" ? earlyLeaveReason.trim() : "",
        }),
      });
      await onRefresh();
      onNotify(
        punchType === "CLOCK_IN"
          ? "출근 완료"
          : punchType === "EARLY_LEAVE"
          ? "조퇴 완료"
          : "퇴근 완료"
      );
      if (punchType === "EARLY_LEAVE") {
        setShowEarlyLeaveField(false);
      }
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
                data.locations.find(
                  (l) => l.name === evaluation.matchedLocationName
                ) ?? data.locations.find((l) => l.isActive) ?? data.locations[0];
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

        {showEarlyLeaveField && hasClockIn && !hasClockOut ? (
          <HrField label="조퇴 사유" required>
            <input
              type="text"
              value={earlyLeaveReason}
              onChange={(e) => setEarlyLeaveReason(e.target.value)}
              className="hr-input w-full"
            />
          </HrField>
        ) : null}

        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="whitespace-nowrap">
            {hasBiometric ? (
              <span className="font-bold text-[var(--hr-accent)]">
                생체인증 등록됨 · {data.myCard.biometricDeviceLabel || "본인 단말"}
              </span>
            ) : (
              <span className="text-[var(--hr-muted)]">생체인증 미등록</span>
            )}
          </span>
          {!hasBiometric ? (
            <button
              type="button"
              disabled={registeringBio}
              onClick={() => void handleRegisterBiometric()}
              className="hr-btn h-9 px-3 text-xs whitespace-nowrap shrink-0"
            >
              {registeringBio ? "등록중" : "지문·Face ID 등록"}
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-3 gap-2">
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
            onClick={() => handlePunch("EARLY_LEAVE")}
            className="hr-btn h-11 whitespace-nowrap"
          >
            {submittingPunch === "EARLY_LEAVE" ? "처리중" : "조퇴"}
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
            ["출근", formatKstTimeHm(today?.clockInAt)],
            ["조퇴", formatKstTimeHm(today?.earlyLeaveAt)],
            ["퇴근", formatKstTimeHm(today?.clockOutAt)],
            ["근무시간", today ? formatMinutesAsHoursText(today.workMinutes) : "-"],
          ].map(([label, value]) => (
            <div
              key={label}
              className="flex items-center justify-between gap-2 border-b border-[var(--hr-line)] pb-1 text-xs"
            >
              <span className="text-[var(--hr-muted)] whitespace-nowrap shrink-0">
                {label}
              </span>
              <span className="text-[var(--hr-ink)] whitespace-nowrap">{value}</span>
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

"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Fingerprint, MapPin } from "lucide-react";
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
  checkDeviceBiometricAvailable,
  getOrCreateHrDeviceUid,
  type HrBiometricDeviceOs,
} from "@/lib/hrWebAuthnClient";
import { HrField, HrMobileSelect } from "../shared/HrSharedUi";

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
  const [currentDeviceUid, setCurrentDeviceUid] = useState("");
  const [bioGuideState, setBioGuideState] = useState<{
    open: boolean;
    deviceOs: HrBiometricDeviceOs;
    pendingPunchType: "CLOCK_IN" | "CLOCK_OUT";
  } | null>(null);
  const [gpsGuideState, setGpsGuideState] = useState<{
    open: boolean;
    reason: "DENIED" | "UNAVAILABLE" | "TIMEOUT";
    envKind: "IOS" | "INAPP" | "ANDROID";
  } | null>(null);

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

  const todayYmd = getKstTodayYmd();
  const pendingPlanPromo = useMemo(
    () =>
      (data.leavePromotions ?? []).find(
        (p) =>
          p.employeeId === data.user.id &&
          p.planRequired &&
          Boolean(p.displayStartDate && p.displayEndDate) &&
          todayYmd >= (p.displayStartDate || "") &&
          todayYmd <= (p.displayEndDate || "") &&
          (p.status !== "PLAN_SUBMITTED" || p.reviewStatus === "REVISION_REQUIRED")
      ) ?? null,
    [data.leavePromotions, data.user.id, todayYmd]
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

  const statusText = !hasClockIn
    ? "출근전"
    : hasClockOut
    ? "퇴근"
    : "근무중";

  const needReason = evaluation.verifyStatus === "VERIFY_REQUIRED";

  const detectMobileBrowserEnv = (): "IOS" | "INAPP" | "ANDROID" => {
    if (typeof navigator === "undefined") return "ANDROID";
    const ua = navigator.userAgent || "";
    if (/KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\//i.test(ua)) return "INAPP";
    if (/iPhone|iPad|iPod/i.test(ua)) return "IOS";
    return "ANDROID";
  };

  const handleMeasureGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsGuideState({
        open: true,
        reason: "UNAVAILABLE",
        envKind: detectMobileBrowserEnv(),
      });
      return;
    }
    setLocating(true);
    const onSuccess = (pos: GeolocationPosition) => {
      setLocating(false);
      setGpsGuideState(null);
      setCoords({
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
        accuracy: Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : null,
      });
      onNotify("위치 확인 완료");
    };
    const handleFailure = (err: GeolocationPositionError) => {
      setLocating(false);
      const reason =
        err.code === 1
          ? "DENIED"
          : err.code === 3
          ? "TIMEOUT"
          : "UNAVAILABLE";
      setGpsGuideState({
        open: true,
        reason,
        envKind: detectMobileBrowserEnv(),
      });
    };

    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (err) => {
        // 실내 GPS 타임아웃/수신불가 시 Wi-Fi·기지국 저전력 측위로 1회 자동 재시도
        if (err.code === 2 || err.code === 3) {
          navigator.geolocation.getCurrentPosition(onSuccess, handleFailure, {
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 30000,
          });
          return;
        }
        handleFailure(err);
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

    // 기기에 지문·Face ID 미등록 시 오류 대신 기기별 등록 안내 표시
    const bioCheck = await checkDeviceBiometricAvailable();
    if (!bioCheck.available) {
      setBioGuideState({
        open: true,
        deviceOs: bioCheck.deviceOs,
        pendingPunchType: punchType,
      });
      return;
    }

    setSubmittingPunch(punchType);
    try {
      const deviceUid = currentDeviceUid || getOrCreateHrDeviceUid();
      const res = await hrApiFetch<{ isEarlyLeave?: boolean }>(
        "/api/hr/attendance",
        {
          method: "POST",
          body: JSON.stringify({
            action: "PUNCH",
            punchType,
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
      onNotify(punchType === "CLOCK_IN" ? "출근 완료" : "퇴근 완료");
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

        {!hasClockIn ? (
          <div className="rounded-xl border border-[var(--hr-accent)]/50 bg-[var(--hr-accent)]/10 px-3 py-3 flex items-center gap-3">
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="w-9 h-9 rounded-full bg-[var(--hr-accent)] text-[var(--hr-on-accent)] inline-flex items-center justify-center shrink-0">
                <MapPin className="w-[18px] h-[18px]" />
              </span>
              <span className="text-[13px] font-bold text-[var(--hr-ink)] leading-snug whitespace-nowrap">
                출근 체크 순서
              </span>
            </div>
            <span className="self-stretch w-px bg-[var(--hr-line-strong)] shrink-0" />
            <ol className="flex flex-col gap-1.5 min-w-0 text-[12px] text-[var(--hr-ink)]">
              <li className="flex items-start gap-2">
                <span className="w-[18px] h-[18px] rounded-full bg-[#fbd24d] text-[#3d2c06] text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-px">
                  1
                </span>
                <span className="leading-snug">
                  위치 확인 버튼을 눌러 근무지 여부를 확인
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-[18px] h-[18px] rounded-full bg-[#fbd24d] text-[#3d2c06] text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-px">
                  2
                </span>
                <span className="leading-snug">
                  근무지 확인 후 &lsquo;출근&rsquo;을 클릭
                </span>
              </li>
            </ol>
          </div>
        ) : null}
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
            <HrMobileSelect
              title="출퇴근 근무지 선택"
              value={selectedLocationId ? String(selectedLocationId) : ""}
              onChange={(val) => setSelectedLocationId(Number(val) || null)}
              options={assignedLocations.map((loc) => ({
                value: String(loc.id),
                label: loc.name,
                description: loc.address || undefined,
              }))}
            />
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

        <div className="grid grid-cols-3 gap-x-3 gap-y-2">
          {[
            { label: "출근", value: formatKstTimeHm(today?.clockInAt) },
            { label: "퇴근", value: formatKstTimeHm(today?.clockOutAt) },
            {
              label: "근무시간",
              value: today ? formatMinutesAsHoursText(today.workMinutes) : "-",
            },
          ].map(({ label, value }) => (
            <div
              key={label}
              className="flex items-center justify-between gap-1.5 border-b border-[var(--hr-line)] pb-1 text-xs"
            >
              <span className="text-[var(--hr-muted)] whitespace-nowrap shrink-0">
                {label}
              </span>
              <span className="whitespace-nowrap text-[var(--hr-ink)]">
                {value}
              </span>
            </div>
          ))}
        </div>

        {today && today.outOfRangeReason ? (
          <div className="text-xs text-[var(--hr-muted)] flex flex-col gap-0.5">
            <div className="truncate">사유: {today.outOfRangeReason}</div>
          </div>
        ) : null}
      </section>

      {gpsGuideState?.open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="위치 권한 허용 안내"
          onClick={() => setGpsGuideState(null)}
          className="fixed inset-0 z-[95] bg-black/65 flex items-end justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[480px] rounded-t-2xl border-t border-x border-[var(--hr-line-strong)] bg-[var(--hr-paper)] text-[var(--hr-ink)] p-4 flex flex-col gap-3"
            style={{
              paddingBottom: "max(20px, env(safe-area-inset-bottom))",
            }}
          >
            <div className="w-10 h-1 rounded-full bg-[var(--hr-line-strong)] mx-auto" />
            <div className="flex items-center justify-between border-b border-[var(--hr-line)] pb-2.5">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-full bg-[var(--hr-accent)]/15 text-[var(--hr-accent)] inline-flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </span>
                <span className="text-sm font-bold whitespace-nowrap">
                  {gpsGuideState.reason === "DENIED"
                    ? "위치 권한 허용 안내"
                    : "위치 신호 확인 안내"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setGpsGuideState(null)}
                className="hr-btn hr-btn-sm"
              >
                닫기
              </button>
            </div>

            <p className="text-xs text-[var(--hr-muted)] leading-relaxed">
              {gpsGuideState.reason === "DENIED"
                ? "브라우저의 위치 권한이 차단되어 현재 위치를 확인할 수 없습니다. 아래 순서로 위치 권한을 허용한 뒤 다시 시도해 주십시오."
                : "현재 위치(GPS) 신호를 수신하지 못했습니다. 스마트폰의 위치(GPS) 기능이 켜져 있는지 확인한 뒤 다시 시도해 주십시오."}
            </p>

            {gpsGuideState.envKind === "INAPP" ? (
              <ol className="rounded-xl border border-[var(--hr-line)] bg-[var(--hr-tint)] p-3 flex flex-col gap-2 text-xs text-[var(--hr-ink)] leading-relaxed list-decimal pl-7">
                <li>
                  카카오톡·네이버 등 인앱 브라우저에서는 위치 권한이 차단될 수 있습니다.
                </li>
                <li>
                  우측 메뉴(<strong>⋮</strong>)에서 <strong>다른 브라우저로 열기</strong>(Chrome 또는 Safari)를 선택해 접속합니다.
                </li>
                <li>
                  위치 권한 팝업이 나타나면 <strong>허용</strong>을 선택한 뒤 출근을 진행합니다.
                </li>
              </ol>
            ) : gpsGuideState.envKind === "IOS" ? (
              <ol className="rounded-xl border border-[var(--hr-line)] bg-[var(--hr-tint)] p-3 flex flex-col gap-2 text-xs text-[var(--hr-ink)] leading-relaxed list-decimal pl-7">
                <li>
                  아이폰 <strong>설정 → 개인정보 보호 및 보안 → 위치 서비스</strong>가 켜져 있는지 확인합니다.
                </li>
                <li>
                  같은 화면에서 <strong>Safari 웹사이트</strong>를 선택해 <strong>앱을 사용하는 동안</strong>으로 변경합니다.
                </li>
                <li>
                  돌아와 아래 <strong>다시 위치 확인</strong> 버튼을 누릅니다.
                </li>
              </ol>
            ) : (
              <ol className="rounded-xl border border-[var(--hr-line)] bg-[var(--hr-tint)] p-3 flex flex-col gap-2 text-xs text-[var(--hr-ink)] leading-relaxed list-decimal pl-7">
                <li>
                  브라우저 주소창 왼쪽의 <strong>자물쇠(또는 설정) 아이콘</strong>을 누릅니다.
                </li>
                <li>
                  <strong>권한 → 위치</strong>를 <strong>허용</strong>으로 변경합니다.
                </li>
                <li>
                  스마트폰 상단바의 <strong>위치(GPS)</strong>를 켠 뒤 아래 <strong>다시 위치 확인</strong> 버튼을 누릅니다.
                </li>
              </ol>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setGpsGuideState(null)}
                className="hr-btn w-full"
              >
                닫기
              </button>
              <button
                type="button"
                onClick={() => {
                  setGpsGuideState(null);
                  handleMeasureGps();
                }}
                className="hr-btn hr-btn-primary w-full"
              >
                다시 위치 확인
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {bioGuideState?.open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="생체인증 등록 안내"
          onClick={() => setBioGuideState(null)}
          className="fixed inset-0 z-[95] bg-black/65 flex items-end justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[480px] rounded-t-2xl border-t border-x border-[var(--hr-line-strong)] bg-[var(--hr-paper)] text-[var(--hr-ink)] p-4 flex flex-col gap-3"
            style={{
              paddingBottom: "max(20px, env(safe-area-inset-bottom))",
            }}
          >
            <div className="w-10 h-1 rounded-full bg-[var(--hr-line-strong)] mx-auto" />
            <div className="flex items-center justify-between border-b border-[var(--hr-line)] pb-2.5">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-full bg-[var(--hr-accent)]/15 text-[var(--hr-accent)] inline-flex items-center justify-center shrink-0">
                  <Fingerprint className="w-4 h-4" />
                </span>
                <span className="text-sm font-bold whitespace-nowrap">
                  {bioGuideState.deviceOs === "IOS"
                    ? "Face ID · Touch ID 등록 안내"
                    : "지문 · 생체인증 등록 안내"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setBioGuideState(null)}
                className="hr-btn hr-btn-sm"
              >
                닫기
              </button>
            </div>

            <p className="text-xs text-[var(--hr-muted)] leading-relaxed">
              {bioGuideState.deviceOs === "IOS"
                ? "사용 중인 아이폰에 Face ID 또는 Touch ID가 등록되어 있지 않습니다. 기기에 등록을 완료한 후 다시 시도해 주십시오."
                : bioGuideState.deviceOs === "ANDROID"
                ? "사용 중인 스마트폰에 지문 또는 생체인증이 등록되어 있지 않습니다. 기기에 등록을 완료한 후 다시 시도해 주십시오."
                : "현재 기기에 지문 또는 Face ID가 등록되어 있지 않습니다. 기기 설정에서 생체인증을 등록한 후 다시 시도해 주십시오."}
            </p>

            {bioGuideState.deviceOs === "IOS" ? (
              <ol className="rounded-xl border border-[var(--hr-line)] bg-[var(--hr-tint)] p-3 flex flex-col gap-2 text-xs text-[var(--hr-ink)] leading-relaxed list-decimal pl-7">
                <li>
                  아이폰 <strong>설정</strong> 앱에서 <strong>Face ID 및 암호</strong>(또는 Touch ID 및 암호)를 엽니다.
                </li>
                <li>
                  <strong>Face ID 설정</strong>(또는 지문 추가)을 완료합니다.
                </li>
                <li>
                  등록을 마친 뒤 아래 <strong>다시 시도</strong> 버튼을 눌러{" "}
                  {bioGuideState.pendingPunchType === "CLOCK_IN" ? "출근" : "퇴근"}을 진행합니다.
                </li>
              </ol>
            ) : bioGuideState.deviceOs === "ANDROID" ? (
              <ol className="rounded-xl border border-[var(--hr-line)] bg-[var(--hr-tint)] p-3 flex flex-col gap-2 text-xs text-[var(--hr-ink)] leading-relaxed list-decimal pl-7">
                <li>
                  스마트폰 <strong>설정</strong> 앱에서 <strong>보안 및 개인정보 보호 → 생체 인식</strong>을 엽니다.
                </li>
                <li>
                  <strong>지문</strong>(또는 얼굴 인식)을 등록합니다.
                </li>
                <li>
                  등록을 마친 뒤 아래 <strong>다시 시도</strong> 버튼을 눌러{" "}
                  {bioGuideState.pendingPunchType === "CLOCK_IN" ? "출근" : "퇴근"}을 진행합니다.
                </li>
              </ol>
            ) : (
              <ol className="rounded-xl border border-[var(--hr-line)] bg-[var(--hr-tint)] p-3 flex flex-col gap-2 text-xs text-[var(--hr-ink)] leading-relaxed list-decimal pl-7">
                <li>
                  기기의 보안 설정에서 <strong>지문 또는 Face ID</strong>를 등록합니다.
                </li>
                <li>
                  등록을 마친 뒤 아래 <strong>다시 시도</strong> 버튼을 눌러{" "}
                  {bioGuideState.pendingPunchType === "CLOCK_IN" ? "출근" : "퇴근"}을 진행합니다.
                </li>
              </ol>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBioGuideState(null)}
                className="hr-btn w-full"
              >
                닫기
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = bioGuideState.pendingPunchType;
                  setBioGuideState(null);
                  void handlePunch(target);
                }}
                className="hr-btn hr-btn-primary w-full"
              >
                다시 시도
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

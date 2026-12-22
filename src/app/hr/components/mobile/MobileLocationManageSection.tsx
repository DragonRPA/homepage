"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  HR_COMPANY_TYPE_LABELS,
  type HrBootstrapPayload,
  type HrWorkLocation,
} from "@/lib/hrStandaloneTypes";
import { toIpWildcardBand } from "@/lib/hrStandaloneDomain";
import { hrApiFetch } from "@/lib/hrClientApi";
import { HrField } from "../shared/HrSharedUi";

const HrLocationMap = dynamic(() => import("../shared/HrLocationMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[220px] rounded border border-[var(--hr-line)] flex items-center justify-center text-xs text-[var(--hr-muted)]">
      지도 불러오는 중
    </div>
  ),
});

export interface MobileLocationManageSectionProps {
  data: HrBootstrapPayload;
  onRefresh: (opts?: { ym?: string; date?: string }) => Promise<void>;
  onError: (message: string) => void;
  onNotify: (message: string) => void;
}

export function MobileLocationManageSection({
  data,
  onRefresh,
  onError,
  onNotify,
}: MobileLocationManageSectionProps) {
  const clientIpBand = toIpWildcardBand(data.clientIp);

  const [selectedLocId, setSelectedLocId] = useState<number>(
    data.locations[0]?.id ?? 0
  );
  const [locCompanyId, setLocCompanyId] = useState<string>(
    data.locations[0]?.companyId ? String(data.locations[0].companyId) : ""
  );
  const [locName, setLocName] = useState("");
  const [locAddress, setLocAddress] = useState("");
  const [locLat, setLocLat] = useState("37.3943");
  const [locLng, setLocLng] = useState("126.9568");
  const [locRadius, setLocRadius] = useState<number>(250);
  const [locIpsText, setLocIpsText] = useState(clientIpBand || "127.0.0.1");
  const [locWifiSsidsText, setLocWifiSsidsText] = useState("");
  const [locWifiNote, setLocWifiNote] = useState("");
  const [locOpenTime, setLocOpenTime] = useState("09:00");
  const [locCloseTime, setLocCloseTime] = useState("18:00");
  const [locDefaultBreak, setLocDefaultBreak] = useState<number>(60);
  const [locWorkDays, setLocWorkDays] = useState("월,화,수,목,금");
  const [locActive, setLocActive] = useState(true);
  const [gpsFetching, setGpsFetching] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadLocation = (loc: HrWorkLocation | null) => {
    if (!loc) {
      setSelectedLocId(0);
      setLocCompanyId(data.companies[0] ? String(data.companies[0].id) : "");
      setLocName("");
      setLocAddress("");
      setLocLat("37.3943");
      setLocLng("126.9568");
      setLocRadius(250);
      setLocIpsText(clientIpBand || "127.0.0.1");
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

  useEffect(() => {
    if (selectedLocId > 0) {
      const found = data.locations.find((l) => l.id === selectedLocId);
      if (found) loadLocation(found);
    } else if (data.locations[0] && locName === "") {
      loadLocation(data.locations[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.locations]);

  const handleApplyGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      onError("위치 확인을 지원하지 않는 기기입니다.");
      return;
    }
    setGpsFetching(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsFetching(false);
        setLocLat(pos.coords.latitude.toFixed(6));
        setLocLng(pos.coords.longitude.toFixed(6));
        onNotify("현재 GPS 좌표 반영 완료");
      },
      (err) => {
        setGpsFetching(false);
        onError(`GPS 좌표 조회 실패: ${err.message || "위치 권한 확인 필요"}`);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  };

  const handleAppendIpBand = () => {
    const tokens = locIpsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!tokens.includes(clientIpBand)) {
      setLocIpsText([...tokens, clientIpBand].join(", "));
      onNotify(`접속IP 대역 ${clientIpBand} 추가 완료`);
    } else {
      onNotify("현재 접속IP 대역이 이미 포함되어 있습니다.");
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
        onError("주소 좌표를 찾지 못했습니다. 지도에서 직접 지정하십시오.");
        return;
      }
      setLocLat(Number(first.lat).toFixed(6));
      setLocLng(Number(first.lon).toFixed(6));
      onNotify("주소 좌표 반영 완료");
    } catch (err) {
      onError(err instanceof Error ? err.message : "주소 좌표 검색 실패");
    } finally {
      setGeocoding(false);
    }
  };

  const handleSave = async () => {
    if (!locName.trim()) {
      onError("근무지명을 입력하십시오.");
      return;
    }
    const latNum = Number(locLat);
    const lngNum = Number(locLng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
      onError("유효한 위도와 경도를 입력하십시오.");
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
            radiusMeters: Number(locRadius || 250),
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
      onNotify("근무지 저장 완료");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "근무지 저장 실패");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedLocId) return;
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/schedules", {
        method: "POST",
        body: JSON.stringify({
          action: "DELETE_LOCATION",
          id: selectedLocId,
        }),
      });
      loadLocation(null);
      onNotify("근무지 삭제 완료");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "근무지 삭제 실패");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="py-2 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
          등록 근무지 · {data.locations.length}개소
        </span>
        <button
          type="button"
          onClick={() => loadLocation(null)}
          className="hr-btn h-9 px-3 text-xs whitespace-nowrap shrink-0"
        >
          신규 근무지
        </button>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {data.locations.map((loc) => {
          const isSel = selectedLocId === loc.id;
          return (
            <button
              key={loc.id}
              type="button"
              onClick={() => loadLocation(loc)}
              className={`h-9 px-3 rounded border text-xs whitespace-nowrap shrink-0 ${
                isSel
                  ? "border-[var(--hr-accent)] text-[var(--hr-accent)] font-bold"
                  : "border-[var(--hr-line)] text-[var(--hr-muted)]"
              }`}
            >
              {loc.name} · {loc.radiusMeters}m
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={gpsFetching}
          onClick={handleApplyGps}
          className="hr-btn h-11 text-xs whitespace-nowrap"
        >
          {gpsFetching ? "좌표 수신중" : "현재 GPS 반영"}
        </button>
        <button
          type="button"
          onClick={handleAppendIpBand}
          className="hr-btn h-11 text-xs whitespace-nowrap truncate"
        >
          IP 대역 {clientIpBand}
        </button>
      </div>

      <HrLocationMap
        latitude={Number(locLat)}
        longitude={Number(locLng)}
        radiusMeters={Number(locRadius || 250)}
        interactive={true}
        onSelectCoords={(lat, lng) => {
          setLocLat(lat.toFixed(6));
          setLocLng(lng.toFixed(6));
        }}
        heightClass="h-[220px]"
      />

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

      <div className="grid grid-cols-2 gap-2">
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
            onChange={(e) => setLocActive(e.target.value === "ACTIVE")}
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
            className="hr-btn h-10 px-3 text-xs shrink-0 whitespace-nowrap"
          >
            {geocoding ? "검색중" : "좌표검색"}
          </button>
        </div>
      </HrField>

      <div className="grid grid-cols-3 gap-2">
        <HrField label="위도" required>
          <input
            type="number"
            step="0.000001"
            value={locLat}
            onChange={(e) => setLocLat(e.target.value)}
            className="hr-input w-full font-mono text-xs"
          />
        </HrField>

        <HrField label="경도" required>
          <input
            type="number"
            step="0.000001"
            value={locLng}
            onChange={(e) => setLocLng(e.target.value)}
            className="hr-input w-full font-mono text-xs"
          />
        </HrField>

        <HrField label="반경 m" required>
          <input
            type="number"
            min={30}
            max={5000}
            step={10}
            value={locRadius}
            onChange={(e) => setLocRadius(Number(e.target.value))}
            className="hr-input w-full font-mono text-xs"
          />
        </HrField>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <HrField label="개점시각">
          <input
            type="time"
            value={locOpenTime}
            onChange={(e) => setLocOpenTime(e.target.value)}
            className="hr-input w-full font-mono text-xs"
          />
        </HrField>

        <HrField label="폐점시각">
          <input
            type="time"
            value={locCloseTime}
            onChange={(e) => setLocCloseTime(e.target.value)}
            className="hr-input w-full font-mono text-xs"
          />
        </HrField>

        <HrField label="기본 휴게 분">
          <input
            type="number"
            min={0}
            step={10}
            value={locDefaultBreak}
            onChange={(e) => setLocDefaultBreak(Number(e.target.value))}
            className="hr-input w-full font-mono text-xs"
          />
        </HrField>

        <HrField label="영업요일">
          <input
            type="text"
            value={locWorkDays}
            onChange={(e) => setLocWorkDays(e.target.value)}
            className="hr-input w-full text-xs"
          />
        </HrField>
      </div>

      <HrField label="WiFi SSID 목록">
        <input
          type="text"
          value={locWifiSsidsText}
          onChange={(e) => setLocWifiSsidsText(e.target.value)}
          className="hr-input w-full"
        />
      </HrField>

      <HrField label="WiFi 메모">
        <input
          type="text"
          value={locWifiNote}
          onChange={(e) => setLocWifiNote(e.target.value)}
          className="hr-input w-full"
        />
      </HrField>

      <HrField label="허용 공인IP 대역">
        <textarea
          rows={2}
          value={locIpsText}
          onChange={(e) => setLocIpsText(e.target.value)}
          className="hr-textarea w-full font-mono text-xs"
        />
      </HrField>

      <div className="flex items-center gap-2 pt-1">
        {selectedLocId > 0 ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDelete()}
            className="hr-btn h-11 px-4 text-xs text-[var(--hr-alert)] whitespace-nowrap shrink-0"
          >
            삭제
          </button>
        ) : null}
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSave()}
          className="hr-btn hr-btn-primary h-11 flex-1 text-xs whitespace-nowrap"
        >
          {busy ? "저장중" : "근무지 저장"}
        </button>
      </div>
    </section>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Clock,
  FileCheck2,
  FolderKanban,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  Smartphone,
} from "lucide-react";
import type {
  HrBootstrapPayload,
  HrMobileTabKey,
  HrPermissionMenuKey,
} from "@/lib/hrStandaloneTypes";
import { HR_MOBILE_TABS } from "@/lib/hrStandaloneTypes";
import {
  getOrCreateHrDeviceUid,
  registerHrBiometricDevice,
} from "@/lib/hrWebAuthnClient";
import { hrApiFetch } from "@/lib/hrClientApi";
import { MobilePunchTab } from "./MobilePunchTab";
import { MobileRequestTab } from "./MobileRequestTab";
import { MobileRecordsTab } from "./MobileRecordsTab";
import { MobileBoardTab } from "./MobileBoardTab";
import { MobileDocsAndOrgTab } from "./MobileDocsAndOrgTab";

export interface HrMobileAppShellProps {
  data: HrBootstrapPayload;
  activeTab: HrMobileTabKey;
  onChangeTab: (t: HrMobileTabKey) => void;
  onRefresh: (o?: { ym?: string; date?: string }) => Promise<void>;
  onLogout: () => Promise<void>;
  onError: (m: string) => void;
  onNotify: (m: string) => void;
  onOpenChangePassword?: () => void;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
}

const TAB_ICONS: Record<
  HrMobileTabKey,
  React.ComponentType<{ className?: string }>
> = {
  PUNCH: Clock,
  REQUEST: FileCheck2,
  RECORDS: CalendarDays,
  BOARD: MessageSquare,
  DOCS: FolderKanban,
};

export function HrMobileAppShell({
  data,
  activeTab,
  onChangeTab,
  onRefresh,
  onLogout,
  onError,
  onNotify,
  onOpenChangePassword,
  canInstallPwa,
  onInstallPwa,
}: HrMobileAppShellProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [locationOpenNonce, setLocationOpenNonce] = useState(0);
  const [currentDeviceUid, setCurrentDeviceUid] = useState("");
  const [registeringDevice, setRegisteringDevice] = useState(false);
  const [pwdBannerDismissed, setPwdBannerDismissed] = useState(false);

  const handleUnregisterDevice = async () => {
    if (registeringDevice) return;
    if (!window.confirm("등록된 단말기 정보를 취소(초기화)합니다. 계속하시겠습니까?")) {
      return;
    }
    setRegisteringDevice(true);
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
      setRegisteringDevice(false);
    }
  };

  useEffect(() => {
    setCurrentDeviceUid(getOrCreateHrDeviceUid());
  }, []);

  const hasRegisteredDevice = Boolean(
    data.myCard.hasBiometricCredential || data.myCard.registeredDeviceUid
  );
  const isDeviceUnregistered = !hasRegisteredDevice;
  const isDeviceMismatch = Boolean(
    hasRegisteredDevice &&
      currentDeviceUid &&
      (data.myCard.registeredDeviceUid || "") !== currentDeviceUid
  );

  const handleDeviceRegisterOrChange = async (mode: "REGISTER" | "CHANGE") => {
    if (registeringDevice) return;
    if (
      mode === "CHANGE" &&
      !window.confirm(
        "현재 단말기로 기기변경등록을 진행합니다. 기존 단말기 인증은 폐기되며 지문 또는 Face ID 확인이 필요합니다."
      )
    ) {
      return;
    }
    setRegisteringDevice(true);
    try {
      const res = await registerHrBiometricDevice(mode);
      setCurrentDeviceUid(res.deviceUid);
      await onRefresh();
      onNotify(
        mode === "CHANGE"
          ? `기기변경등록 완료 (${res.deviceLabel} · ${res.deviceUid})`
          : `기기등록 완료 (${res.deviceLabel} · ${res.deviceUid})`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : "기기 등록 처리에 실패했습니다.");
    } finally {
      setRegisteringDevice(false);
    }
  };
  const isManagerOrAdmin =
    data.user.roleCode === "ADMIN" || data.user.roleCode === "MANAGER";
  const canViewMobileLocation =
    data.myMenuPermissions?.MOBILE_LOCATION?.canView ?? isManagerOrAdmin;

  const visibleTabs = useMemo(
    () =>
      HR_MOBILE_TABS.filter((tab) => {
        const permKey = `MOBILE_${tab.key}` as HrPermissionMenuKey;
        return data.myMenuPermissions?.[permKey]?.canView !== false;
      }),
    [data.myMenuPermissions]
  );

  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.some((t) => t.key === activeTab)) {
      onChangeTab(visibleTabs[0].key);
    }
  }, [visibleTabs, activeTab, onChangeTab]);

  const unreadNoticeCount = useMemo(
    () =>
      data.posts.filter((p) => p.boardCategory === "NOTICE" && !p.isReadByMe)
        .length,
    [data.posts]
  );

  const pendingContractCount = useMemo(
    () =>
      data.contracts.filter(
        (c) => c.employeeId === data.user.id && c.status === "SENT"
      ).length,
    [data.contracts, data.user.id]
  );

  const handleManualRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await onRefresh();
      onNotify("데이터 새로고침 완료");
    } catch (err) {
      onError(err instanceof Error ? err.message : "요청 처리 실패");
    } finally {
      setRefreshing(false);
    }
  };

  const handleLogoutClick = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await onLogout();
    } catch (err) {
      onError(err instanceof Error ? err.message : "요청 처리 실패");
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="flex-1 min-h-screen lg:min-h-full flex flex-col">
      <header className="hr-no-print sticky top-0 z-30 border-b border-[var(--hr-line)] bg-[var(--hr-paper)]">
        <div className="max-w-xl mx-auto px-3 h-11 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 min-w-0 whitespace-nowrap">
            <span className="text-sm font-bold text-[var(--hr-ink)] shrink-0">
              인사·근태
            </span>
            <span className="text-xs text-[var(--hr-muted)] truncate">
              {data.user.name}
            </span>
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {canInstallPwa && onInstallPwa ? (
              <button
                type="button"
                onClick={onInstallPwa}
                className="h-9 px-2 text-xs whitespace-nowrap text-[var(--hr-accent)]"
              >
                앱 설치
              </button>
            ) : null}
            <button
              type="button"
              aria-label="새로고침"
              disabled={refreshing}
              onClick={handleManualRefresh}
              className="h-9 w-9 inline-flex items-center justify-center text-[var(--hr-ink)]"
            >
              <RefreshCw
                className={`w-4 h-4 shrink-0 ${refreshing ? "animate-spin" : ""}`}
              />
            </button>
            {canViewMobileLocation ? (
              <button
                type="button"
                onClick={() => {
                  setLocationOpenNonce((n) => n + 1);
                  onChangeTab("DOCS");
                }}
                className="h-9 px-2 text-xs whitespace-nowrap text-[var(--hr-accent)] font-bold"
              >
                근무지
              </button>
            ) : null}
            {onOpenChangePassword ? (
              <button
                type="button"
                onClick={onOpenChangePassword}
                className="h-9 px-2 text-xs whitespace-nowrap text-[var(--hr-ink)]"
              >
                비번변경
              </button>
            ) : null}
            <button
              type="button"
              disabled={loggingOut}
              onClick={handleLogoutClick}
              className="h-9 px-2 text-xs whitespace-nowrap text-[var(--hr-ink)]"
            >
              로그아웃
            </button>
          </div>
        </div>

        {data.myCard.mustChangePassword && !pwdBannerDismissed ? (
          <div className="bg-[#D97706] text-white border-t border-[#F59E0B]">
            <div className="max-w-xl mx-auto px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold truncate">
                초기 비밀번호(1111) 사용 중 · 변경 권장
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {onOpenChangePassword ? (
                  <button
                    type="button"
                    onClick={onOpenChangePassword}
                    className="h-7 px-2.5 rounded bg-white text-[#B45309] text-[11px] font-bold whitespace-nowrap"
                  >
                    변경
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setPwdBannerDismissed(true)}
                  className="h-7 px-2 rounded border border-white/60 text-white text-[11px] whitespace-nowrap"
                >
                  닫기
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {isDeviceUnregistered ? (
          <div className="bg-[#2563EB] text-white border-t border-[#3B82F6]">
            <div className="max-w-xl mx-auto px-3 py-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Smartphone className="w-4 h-4 shrink-0" />
                <span className="text-xs font-bold truncate">
                  단말기 미등록 · 지문·Face ID 등록 필요
                </span>
              </div>
              <button
                type="button"
                disabled={registeringDevice}
                onClick={() => void handleDeviceRegisterOrChange("REGISTER")}
                className="h-8 px-3 rounded bg-white text-[#1D4ED8] text-xs font-bold whitespace-nowrap shrink-0"
              >
                {registeringDevice ? "인증중" : "기기 등록"}
              </button>
            </div>
          </div>
        ) : isDeviceMismatch ? (
          <div className="bg-[#DC2626] text-white border-t border-[#EF4444]">
            <div className="max-w-xl mx-auto px-3 py-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span className="text-xs font-bold truncate">
                  미등록 단말기 · 기기변경등록 필요
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={registeringDevice}
                  onClick={() => void handleUnregisterDevice()}
                  className="h-8 px-2 rounded border border-white/70 text-white text-xs whitespace-nowrap"
                >
                  등록취소
                </button>
                <button
                  type="button"
                  disabled={registeringDevice}
                  onClick={() => void handleDeviceRegisterOrChange("CHANGE")}
                  className="h-8 px-3 rounded bg-white text-[#B91C1C] text-xs font-bold whitespace-nowrap"
                >
                  {registeringDevice ? "인증중" : "기기변경등록"}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </header>

      <main className="flex-1 w-full max-w-xl mx-auto px-3 pt-3 pb-20 lg:pb-6">
        {activeTab === "PUNCH" ? (
          <MobilePunchTab
            data={data}
            onRefresh={onRefresh}
            onError={onError}
            onNotify={onNotify}
            onNavigateTab={onChangeTab}
          />
        ) : null}

        {activeTab === "REQUEST" ? (
          <MobileRequestTab
            data={data}
            onRefresh={onRefresh}
            onError={onError}
            onNotify={onNotify}
          />
        ) : null}

        {activeTab === "RECORDS" ? (
          <MobileRecordsTab
            data={data}
            onRefresh={onRefresh}
            onError={onError}
            onNotify={onNotify}
          />
        ) : null}

        {activeTab === "BOARD" ? (
          <MobileBoardTab
            data={data}
            onRefresh={onRefresh}
            onError={onError}
            onNotify={onNotify}
          />
        ) : null}

        {activeTab === "DOCS" ? (
          <MobileDocsAndOrgTab
            data={data}
            onRefresh={onRefresh}
            onError={onError}
            onNotify={onNotify}
            openLocationNonce={locationOpenNonce}
          />
        ) : null}
      </main>

      <nav
        aria-label="하단 메뉴"
        className="hr-no-print fixed bottom-0 inset-x-0 lg:sticky lg:inset-x-auto lg:w-full z-30 border-t border-[var(--hr-line)] bg-[var(--hr-paper)]"
      >
        <div
          className="max-w-xl mx-auto grid"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, visibleTabs.length)}, minmax(0, 1fr))`,
          }}
        >
          {visibleTabs.map((tab) => {
            const Icon = TAB_ICONS[tab.key];
            const isActive = activeTab === tab.key;
            const badgeCount =
              tab.key === "BOARD"
                ? unreadNoticeCount
                : tab.key === "DOCS"
                ? pendingContractCount
                : 0;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onChangeTab(tab.key)}
                className={`relative h-14 min-w-0 px-1 flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 ease-out ${
                  isActive
                    ? "text-[var(--hr-accent)] font-bold"
                    : "text-[var(--hr-muted)]"
                }`}
              >
                <div className="relative flex items-center justify-center">
                  <Icon className="w-4 h-4 shrink-0" />
                  {badgeCount > 0 ? (
                    <span className="absolute -top-1.5 -right-3 px-1 min-w-[15px] h-[15px] rounded-full bg-[var(--hr-alert)] text-[var(--hr-on-accent)] text-[9px] font-bold inline-flex items-center justify-center leading-none whitespace-nowrap shrink-0">
                      {badgeCount}
                    </span>
                  ) : null}
                </div>
                <span className="text-[11px] leading-tight whitespace-nowrap shrink-0">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

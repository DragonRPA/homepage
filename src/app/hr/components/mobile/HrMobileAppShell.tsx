"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Clock,
  FileCheck2,
  FolderKanban,
  MessageSquare,
  RefreshCw,
} from "lucide-react";
import type {
  HrBootstrapPayload,
  HrMobileTabKey,
  HrPermissionMenuKey,
} from "@/lib/hrStandaloneTypes";
import { HR_MOBILE_TABS } from "@/lib/hrStandaloneTypes";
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
  onOpenAccountSwitch?: () => void;
  onRestoreAccount?: () => Promise<void>;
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
  onOpenAccountSwitch,
  onRestoreAccount,
  canInstallPwa,
  onInstallPwa,
}: HrMobileAppShellProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [locationOpenNonce, setLocationOpenNonce] = useState(0);
  const [pwdBannerDismissed, setPwdBannerDismissed] = useState(false);
  const [viewportWidth, setViewportWidth] = useState<number>(390);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncViewport = () => {
      const vv = window.visualViewport;
      const w = Math.round(vv?.width || window.innerWidth || 390);
      setViewportWidth(w);
    };
    syncViewport();
    window.addEventListener("resize", syncViewport);
    window.visualViewport?.addEventListener("resize", syncViewport);
    return () => {
      window.removeEventListener("resize", syncViewport);
      window.visualViewport?.removeEventListener("resize", syncViewport);
    };
  }, []);

  const isCompactPhone = viewportWidth < 385;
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
    <div className="flex-1 min-h-[100dvh] lg:min-h-full w-full max-w-full overflow-x-hidden flex flex-col">
      <header className="hr-no-print hr-safe-top sticky top-0 z-30 w-full overflow-x-hidden border-b border-[var(--hr-line)] bg-[var(--hr-paper)]">
        <div
          className={`max-w-xl mx-auto h-11 flex items-center justify-between gap-1.5 min-w-0 ${
            isCompactPhone ? "px-2" : "px-3"
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0 whitespace-nowrap overflow-hidden">
            {(() => {
              const myComp = data.companies.find(
                (c) => c.id === data.myCard?.companyId
              );
              const ciUrl = myComp?.ciImageDataUrl || "";
              return ciUrl ? (
                <span className="rounded bg-white/95 px-1.5 py-0.5 inline-flex items-center shrink-0">
                  <img
                    src={ciUrl}
                    alt={myComp?.name || "회사 CI"}
                    className={`object-contain ${
                      isCompactPhone ? "h-4 max-w-[72px]" : "h-5 max-w-[92px]"
                    }`}
                  />
                </span>
              ) : (
                <span
                  className={`font-bold text-[var(--hr-ink)] shrink-0 ${
                    isCompactPhone ? "text-[13px]" : "text-sm"
                  }`}
                >
                  인사·근태
                </span>
              );
            })()}
            <span className="text-xs text-[var(--hr-muted)] truncate">
              {data.user.name}
            </span>
          </span>
          <div className="flex items-center gap-0.5 shrink-0">
            {canInstallPwa && onInstallPwa ? (
              <button
                type="button"
                onClick={onInstallPwa}
                className={`h-9 whitespace-nowrap text-[var(--hr-accent)] ${
                  isCompactPhone ? "px-1 text-[11px]" : "px-2 text-xs"
                }`}
              >
                설치
              </button>
            ) : null}
            <button
              type="button"
              aria-label="새로고침"
              disabled={refreshing}
              onClick={handleManualRefresh}
              className={`h-9 inline-flex items-center justify-center text-[var(--hr-ink)] ${
                isCompactPhone ? "w-7" : "w-9"
              }`}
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
                className={`h-9 whitespace-nowrap text-[var(--hr-accent)] font-bold ${
                  isCompactPhone ? "px-1 text-[11px]" : "px-2 text-xs"
                }`}
              >
                근무지
              </button>
            ) : null}
            {onOpenAccountSwitch ? (
              <button
                type="button"
                onClick={onOpenAccountSwitch}
                className={`h-9 whitespace-nowrap text-[var(--hr-accent)] font-bold ${
                  isCompactPhone ? "px-1 text-[11px]" : "px-2 text-xs"
                }`}
              >
                전환
              </button>
            ) : null}
            {onOpenChangePassword ? (
              <button
                type="button"
                onClick={onOpenChangePassword}
                className={`h-9 whitespace-nowrap text-[var(--hr-ink)] ${
                  isCompactPhone ? "px-1 text-[11px]" : "px-2 text-xs"
                }`}
              >
                {isCompactPhone ? "비번" : "비번변경"}
              </button>
            ) : null}
            <button
              type="button"
              disabled={loggingOut}
              onClick={handleLogoutClick}
              className={`h-9 whitespace-nowrap text-[var(--hr-ink)] ${
                isCompactPhone ? "px-1 text-[11px]" : "px-2 text-xs"
              }`}
            >
              로그아웃
            </button>
          </div>
        </div>

        {data.impersonator ? (
          <div className="bg-[#1D4ED8] text-white border-t border-[#3B82F6]">
            <div className="max-w-xl mx-auto px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold truncate">
                전환 중: {data.user.name} (원래: {data.impersonator.name})
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {onOpenAccountSwitch ? (
                  <button
                    type="button"
                    onClick={onOpenAccountSwitch}
                    className="h-7 px-2 rounded border border-white/60 text-white text-[11px] whitespace-nowrap"
                  >
                    변경
                  </button>
                ) : null}
                {onRestoreAccount ? (
                  <button
                    type="button"
                    onClick={() => void onRestoreAccount()}
                    className="h-7 px-2.5 rounded bg-white text-[#1D4ED8] text-[11px] font-bold whitespace-nowrap"
                  >
                    복귀
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {data.myCard.mustChangePassword && !pwdBannerDismissed ? (
          <div className="bg-[#D97706] text-white border-t border-[#F59E0B]">
            <div className="max-w-xl mx-auto px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold truncate">
                초기 비밀번호(1111) 사용 중 · 변경 권장
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {onOpenAccountSwitch ? (
              <button
                type="button"
                onClick={onOpenAccountSwitch}
                className={`h-9 whitespace-nowrap text-[var(--hr-accent)] font-bold ${
                  isCompactPhone ? "px-1 text-[11px]" : "px-2 text-xs"
                }`}
              >
                전환
              </button>
            ) : null}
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
      </header>

      <main
        className={`flex-1 w-full max-w-xl mx-auto min-w-0 overflow-x-hidden pt-3 pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:pb-6 ${
          isCompactPhone ? "px-2.5" : "px-3"
        }`}
      >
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
        className="hr-no-print hr-safe-bottom fixed bottom-0 inset-x-0 lg:sticky lg:inset-x-auto lg:w-full z-30 border-t border-[var(--hr-line)] bg-[var(--hr-paper)]"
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

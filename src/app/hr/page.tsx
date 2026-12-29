"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  HR_DESKTOP_MENUS,
  HR_MOBILE_TABS,
  HR_ROLE_LABELS,
  type HrBootstrapPayload,
  type HrDesktopMenuKey,
  type HrMobileTabKey,
  type HrPermissionMenuKey,
  type HrSessionUser,
} from "@/lib/hrStandaloneTypes";
import { getKstCurrentYm, getKstTodayYmd } from "@/lib/hrStandaloneDomain";
import { hrApiFetch } from "@/lib/hrClientApi";
import { HrErrorModal } from "./components/shared/HrSharedUi";
import { HrChangePasswordModal } from "./components/shared/HrChangePasswordModal";
import { HrAccountSwitchModal } from "./components/shared/HrAccountSwitchModal";

const ViewLoadingFallback = () => (
  <div className="p-6 text-sm text-[var(--hr-muted)]">
    불러오는 중
  </div>
);

const HrLoginScreen = dynamic(
  () => import("./components/desktop/HrLoginScreen").then((m) => m.HrLoginScreen),
  { ssr: false, loading: ViewLoadingFallback }
);

const HrMobileAppShell = dynamic(
  () => import("./components/mobile/HrMobileAppShell").then((m) => m.HrMobileAppShell),
  { ssr: false, loading: ViewLoadingFallback }
);

const DesktopAttendanceLedgerView = dynamic(
  () =>
    import("./components/desktop/DesktopAttendanceLedgerView").then(
      (m) => m.DesktopAttendanceLedgerView
    ),
  { ssr: false, loading: ViewLoadingFallback }
);

const DesktopScheduleLocationView = dynamic(
  () =>
    import("./components/desktop/DesktopScheduleLocationView").then(
      (m) => m.DesktopScheduleLocationView
    ),
  { ssr: false, loading: ViewLoadingFallback }
);

const DesktopApprovalInboxView = dynamic(
  () =>
    import("./components/desktop/DesktopApprovalInboxView").then(
      (m) => m.DesktopApprovalInboxView
    ),
  { ssr: false, loading: ViewLoadingFallback }
);

const DesktopOrgDirectoryView = dynamic(
  () =>
    import("./components/desktop/DesktopOrgDirectoryView").then(
      (m) => m.DesktopOrgDirectoryView
    ),
  { ssr: false, loading: ViewLoadingFallback }
);

const DesktopContractCertView = dynamic(
  () =>
    import("./components/desktop/DesktopContractCertView").then(
      (m) => m.DesktopContractCertView
    ),
  { ssr: false, loading: ViewLoadingFallback }
);

const DesktopPayrollSlipView = dynamic(
  () =>
    import("./components/desktop/DesktopPayrollSlipView").then(
      (m) => m.DesktopPayrollSlipView
    ),
  { ssr: false, loading: ViewLoadingFallback }
);

const DesktopNoticeBoardRoomView = dynamic(
  () =>
    import("./components/desktop/DesktopNoticeBoardRoomView").then(
      (m) => m.DesktopNoticeBoardRoomView
    ),
  { ssr: false, loading: ViewLoadingFallback }
);

const DesktopRegulationView = dynamic(
  () =>
    import("./components/desktop/DesktopRegulationView").then(
      (m) => m.DesktopRegulationView
    ),
  { ssr: false, loading: ViewLoadingFallback }
);

const DesktopPermissionAdminView = dynamic(
  () =>
    import("./components/desktop/DesktopPermissionAdminView").then(
      (m) => m.DesktopPermissionAdminView
    ),
  { ssr: false, loading: ViewLoadingFallback }
);

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function HrStandalonePage() {
  const [surfaceMode, setSurfaceMode] = useState<"DESKTOP" | "MOBILE">("DESKTOP");
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  const [authChecked, setAuthChecked] = useState(false);
  const [sessionUser, setSessionUser] = useState<HrSessionUser | null>(null);
  const [bootstrapData, setBootstrapData] = useState<HrBootstrapPayload | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  const [yearMonth, setYearMonth] = useState<string>(() => getKstCurrentYm());
  const [selectedDate, setSelectedDate] = useState<string>(() => getKstTodayYmd());
  const [attendanceStartDate, setAttendanceStartDate] = useState<string>(() =>
    getKstTodayYmd()
  );
  const [attendanceEndDate, setAttendanceEndDate] = useState<string>(() =>
    getKstTodayYmd()
  );

  const [desktopMenu, setDesktopMenu] = useState<HrDesktopMenuKey>("NOTICE_BOARD_ROOM");
  const [mobileTab, setMobileTab] = useState<HrMobileTabKey>("PUNCH");

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [pwdBannerDismissed, setPwdBannerDismissed] = useState(false);
  const [switchModalOpen, setSwitchModalOpen] = useState(false);
  const [restoringAccount, setRestoringAccount] = useState(false);
  const [deferredPwaPrompt, setDeferredPwaPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const modeParam = (params.get("mode") || "").toLowerCase();
    if (modeParam === "mobile" || modeParam === "app" || modeParam === "pwa") {
      setSurfaceMode("MOBILE");
    } else if (modeParam === "pc" || modeParam === "desktop") {
      setSurfaceMode("DESKTOP");
    }

    const handleResize = () => {
      const vvWidth = window.visualViewport?.width || window.innerWidth;
      const isTouchPhone =
        window.matchMedia("(pointer: coarse)").matches &&
        Math.min(window.screen.width, window.screen.height) <= 900;
      const mobileNow = vvWidth < 1024 || isTouchPhone;
      setIsMobileViewport(mobileNow);
      if (mobileNow && modeParam !== "pc" && modeParam !== "desktop") {
        setSurfaceMode("MOBILE");
      }
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    window.visualViewport?.addEventListener("resize", handleResize);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/hr-sw.js", { scope: "/hr" }).catch(() => {});
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPwaPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    return () => {
      window.removeEventListener("resize", handleResize);
      window.visualViewport?.removeEventListener("resize", handleResize);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const loadBootstrap = useCallback(
    async (override?: {
      ym?: string;
      date?: string;
      startDate?: string;
      endDate?: string;
    }) => {
      const targetYm = override?.ym || yearMonth;
      const targetDate = override?.date || selectedDate;
      const targetStart = override?.startDate || attendanceStartDate;
      const targetEnd = override?.endDate || attendanceEndDate;
      if (override?.ym) setYearMonth(override.ym);
      if (override?.date) setSelectedDate(override.date);
      if (override?.startDate) setAttendanceStartDate(override.startDate);
      if (override?.endDate) setAttendanceEndDate(override.endDate);

      const useDateRange =
        Boolean(override?.startDate || override?.endDate) ||
        (surfaceMode !== "MOBILE" && !override?.ym);

      const qs = new URLSearchParams({
        ym: targetYm,
        date: targetDate,
      });
      if (useDateRange && targetStart && targetEnd) {
        qs.set("startDate", targetStart);
        qs.set("endDate", targetEnd);
      }

      setLoadingData(true);
      try {
        const res = await hrApiFetch<HrBootstrapPayload>(
          `/api/hr/bootstrap?${qs.toString()}`
        );
        setBootstrapData(res);
        setSessionUser(res.user);
        setPwdBannerDismissed(false);

        const nextDesktopMenus = HR_DESKTOP_MENUS.filter(
          (item) => res.myMenuPermissions?.[item.key]?.canView !== false
        );
        if (nextDesktopMenus.length > 0) {
          setDesktopMenu((prev) =>
            nextDesktopMenus.some((m) => m.key === prev)
              ? prev
              : nextDesktopMenus[0].key
          );
        }

        const nextMobileTabs = HR_MOBILE_TABS.filter((tab) => {
          const permKey = `MOBILE_${tab.key}` as HrPermissionMenuKey;
          return res.myMenuPermissions?.[permKey]?.canView !== false;
        });
        if (nextMobileTabs.length > 0) {
          setMobileTab((prev) =>
            nextMobileTabs.some((t) => t.key === prev)
              ? prev
              : nextMobileTabs[0].key
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "데이터 조회 실패";
        if (msg.includes("인증") || msg.includes("401")) {
          setSessionUser(null);
          setBootstrapData(null);
        } else {
          setErrorMessage(msg);
        }
      } finally {
        setLoadingData(false);
        setAuthChecked(true);
      }
    },
    [yearMonth, selectedDate, attendanceStartDate, attendanceEndDate, surfaceMode]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const sessionRes = await hrApiFetch<{
          success: true;
          authenticated: boolean;
          user: HrSessionUser | null;
        }>("/api/hr/auth/session");
        if (!active) return;
        if (sessionRes.authenticated && sessionRes.user) {
          setSessionUser(sessionRes.user);
          if (typeof window !== "undefined") {
            const mp = new URLSearchParams(window.location.search).get("mode")?.toLowerCase();
            if (mp === "mobile" || mp === "app" || mp === "pwa") {
              setSurfaceMode("MOBILE");
            } else if (mp === "pc" || mp === "desktop") {
              setSurfaceMode("DESKTOP");
            } else if (window.innerWidth < 1024) {
              setSurfaceMode("MOBILE");
            }
          }
          await loadBootstrap();
        } else {
          setSessionUser(null);
          setAuthChecked(true);
        }
      } catch {
        if (active) {
          setSessionUser(null);
          setAuthChecked(true);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [loadBootstrap]);

  const handleLogout = async () => {
    try {
      await hrApiFetch("/api/hr/auth/logout", { method: "POST" });
      setSessionUser(null);
      setBootstrapData(null);
      showToast("로그아웃 처리되었습니다.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "로그아웃 실패");
    }
  };

  const handleInstallPwa = async () => {
    if (!deferredPwaPrompt) return;
    await deferredPwaPrompt.prompt();
    await deferredPwaPrompt.userChoice;
    setDeferredPwaPrompt(null);
  };

  const visibleDesktopMenus = bootstrapData
    ? HR_DESKTOP_MENUS.filter(
        (item) => bootstrapData.myMenuPermissions?.[item.key]?.canView !== false
      )
    : HR_DESKTOP_MENUS;

  useEffect(() => {
    if (!bootstrapData || visibleDesktopMenus.length === 0) return;
    if (!visibleDesktopMenus.some((m) => m.key === desktopMenu)) {
      setDesktopMenu(visibleDesktopMenus[0].key);
    }
  }, [bootstrapData, visibleDesktopMenus, desktopMenu]);

  const renderDesktopContent = (data: HrBootstrapPayload) => {
    if (data.myMenuPermissions?.[desktopMenu]?.canView === false) {
      return (
        <div className="p-6 text-sm text-[var(--hr-muted)]">
          표시 권한이 부여되지 않은 메뉴입니다. 권한관리자에게 문의하십시오.
        </div>
      );
    }

    const commonProps = {
      data,
      onRefresh: loadBootstrap,
      onError: setErrorMessage,
      onNotify: showToast,
    };

    switch (desktopMenu) {
      case "ATTENDANCE_LEDGER":
        return <DesktopAttendanceLedgerView {...commonProps} />;
      case "SCHEDULE_LOCATION":
        return <DesktopScheduleLocationView {...commonProps} />;
      case "APPROVAL_INBOX":
        return <DesktopApprovalInboxView {...commonProps} />;
      case "ORG_DIRECTORY":
        return <DesktopOrgDirectoryView {...commonProps} />;
      case "CONTRACT_CERT":
        return <DesktopContractCertView {...commonProps} />;
      case "PAYROLL_SLIP":
        return <DesktopPayrollSlipView {...commonProps} />;
      case "NOTICE_BOARD_ROOM":
        return <DesktopNoticeBoardRoomView {...commonProps} />;
      case "REGULATION":
        return <DesktopRegulationView {...commonProps} />;
      case "PERMISSION_ADMIN":
        return <DesktopPermissionAdminView {...commonProps} />;
      default:
        return <DesktopAttendanceLedgerView {...commonProps} />;
    }
  };

  const handleRestoreAccount = async () => {
    if (restoringAccount) return;
    setRestoringAccount(true);
    try {
      const res = await hrApiFetch<{ success: true; targetName: string }>(
        "/api/hr/auth/switch",
        {
          method: "POST",
          body: JSON.stringify({ action: "RESTORE" }),
        }
      );
      showToast(`원래 계정(${res.targetName})으로 복귀했습니다.`);
      await loadBootstrap();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "원래 계정 복귀에 실패했습니다."
      );
    } finally {
      setRestoringAccount(false);
    }
  };

  const isAppSurface =
    surfaceMode === "MOBILE" || (!sessionUser && isMobileViewport);

  return (
    <div
      suppressHydrationWarning
      data-hr-surface={isAppSurface ? "app" : "pc"}
      className={`hr-root w-full flex flex-col ${
        !isAppSurface && sessionUser && bootstrapData
          ? "h-screen overflow-hidden print:h-auto print:overflow-visible"
          : "min-h-screen"
      }`}
    >
      <HrErrorModal
        message={errorMessage}
        onClose={() => setErrorMessage(null)}
      />

      <HrChangePasswordModal
        open={pwdModalOpen}
        onClose={() => setPwdModalOpen(false)}
        onSuccess={() => loadBootstrap()}
        onError={setErrorMessage}
        onNotify={showToast}
      />

      {bootstrapData ? (
        <HrAccountSwitchModal
          open={switchModalOpen}
          currentUid={bootstrapData.user.id}
          companies={bootstrapData.companies}
          impersonator={bootstrapData.impersonator ?? null}
          onClose={() => setSwitchModalOpen(false)}
          onSwitched={() => loadBootstrap()}
          onError={setErrorMessage}
          onNotify={showToast}
        />
      ) : null}

      {toastMessage ? (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 h-10 inline-flex items-center rounded bg-[var(--hr-ink)] text-[var(--hr-paper)] text-sm font-semibold whitespace-nowrap"
        >
          {toastMessage}
        </div>
      ) : null}

      {!authChecked ? (
        <div className="flex-1 flex items-center justify-center p-6 text-sm text-[var(--hr-muted)]">
          불러오는 중
        </div>
      ) : !sessionUser || !bootstrapData ? (
        <HrLoginScreen
          isMobileMode={isAppSurface}
          onLoginSuccess={async () => {
            if (typeof window !== "undefined") {
              const mp = new URLSearchParams(window.location.search).get("mode")?.toLowerCase();
              if (mp === "mobile" || mp === "app" || mp === "pwa") {
                setSurfaceMode("MOBILE");
              } else if (mp === "pc" || mp === "desktop") {
                setSurfaceMode("DESKTOP");
              } else if (window.innerWidth < 1024) {
                setSurfaceMode("MOBILE");
              }
            }
            await loadBootstrap();
          }}
          onError={setErrorMessage}
        />
      ) : surfaceMode === "MOBILE" ? (
        <div className="flex-1 flex flex-col w-full max-w-[480px] mx-auto lg:border-x lg:border-[var(--hr-line)]">
          <HrMobileAppShell
            key={bootstrapData.user.id}
            data={bootstrapData}
            activeTab={mobileTab}
            onChangeTab={setMobileTab}
            onRefresh={loadBootstrap}
            onLogout={handleLogout}
            onError={setErrorMessage}
            onNotify={showToast}
            onOpenChangePassword={() => setPwdModalOpen(true)}
            onOpenAccountSwitch={
              bootstrapData.canSwitchAccount
                ? () => setSwitchModalOpen(true)
                : undefined
            }
            onRestoreAccount={
              bootstrapData.impersonator ? handleRestoreAccount : undefined
            }
            canInstallPwa={Boolean(deferredPwaPrompt)}
            onInstallPwa={handleInstallPwa}
          />
        </div>
      ) : (
        <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden print:h-auto print:overflow-visible">
          <header className="hr-no-print h-14 shrink-0 px-6 flex items-center justify-between border-b border-[var(--hr-line)] bg-[var(--hr-paper)]">
            {(() => {
              const myComp = bootstrapData.companies.find(
                (c) => c.id === bootstrapData.myCard?.companyId
              );
              const ciUrl = myComp?.ciImageDataUrl || "";
              return (
                <div className="flex items-center gap-2.5 min-w-0">
                  {ciUrl ? (
                    <img
                      src={ciUrl}
                      alt={myComp?.name || "회사 CI"}
                      className="h-7 max-w-[140px] object-contain shrink-0"
                    />
                  ) : null}
                  {ciUrl ? (
                    <span className="h-4 w-px bg-[var(--hr-line-strong)] shrink-0" />
                  ) : null}
                  <span className="text-base font-bold text-[var(--hr-ink)] whitespace-nowrap">
                    인사·근태
                  </span>
                </div>
              );
            })()}

            <div className="flex items-center gap-2">
              {deferredPwaPrompt ? (
                <button
                  type="button"
                  onClick={handleInstallPwa}
                  className="hr-btn hr-btn-sm"
                >
                  앱 설치
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => loadBootstrap()}
                disabled={loadingData}
                className="hr-btn hr-btn-sm"
              >
                새로고침
              </button>
              <span className="hidden md:inline px-3 text-sm text-[var(--hr-muted)] whitespace-nowrap">
                {sessionUser.name} · {HR_ROLE_LABELS[sessionUser.roleCode]}
              </span>
              {bootstrapData.canSwitchAccount ? (
                <button
                  type="button"
                  onClick={() => setSwitchModalOpen(true)}
                  className="hr-btn hr-btn-primary hr-btn-sm whitespace-nowrap"
                >
                  계정 전환
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setPwdModalOpen(true)}
                className="hr-btn hr-btn-sm whitespace-nowrap"
              >
                비밀번호 변경
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="hr-btn hr-btn-sm"
              >
                로그아웃
              </button>
            </div>
          </header>

          {bootstrapData.impersonator ? (
            <div className="hr-no-print shrink-0 px-6 py-2 bg-blue-50 border-b border-blue-300 text-blue-950 flex items-center justify-between gap-3 text-xs">
              <span className="font-bold">
                테스트 계정 전환 중: {sessionUser.name} ({bootstrapData.myCard.companyName ? `${bootstrapData.myCard.companyName} · ` : ""}{sessionUser.departmentName} · {HR_ROLE_LABELS[sessionUser.roleCode]}) — 원래 계정: {bootstrapData.impersonator.name}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setSwitchModalOpen(true)}
                  className="hr-btn hr-btn-sm whitespace-nowrap"
                >
                  다른 계정 전환
                </button>
                <button
                  type="button"
                  disabled={restoringAccount}
                  onClick={() => void handleRestoreAccount()}
                  className="hr-btn hr-btn-primary hr-btn-sm whitespace-nowrap"
                >
                  원래 계정 복귀
                </button>
              </div>
            </div>
          ) : null}

          {bootstrapData.myCard.mustChangePassword && !pwdBannerDismissed ? (
            <div className="hr-no-print shrink-0 px-6 py-2 bg-amber-50 border-b border-amber-300 text-amber-900 flex items-center justify-between gap-3 text-xs">
              <span className="font-semibold">
                초기 비밀번호(1111)를 사용 중입니다. 보안을 위해 비밀번호 변경을 권장합니다.
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPwdModalOpen(true)}
                  className="hr-btn hr-btn-primary hr-btn-sm whitespace-nowrap"
                >
                  비밀번호 변경
                </button>
                <button
                  type="button"
                  onClick={() => setPwdBannerDismissed(true)}
                  className="hr-btn hr-btn-sm whitespace-nowrap"
                >
                  닫기
                </button>
              </div>
            </div>
          ) : null}

          <div className="flex-1 flex min-h-0 overflow-hidden print:overflow-visible">
            <aside className="hr-no-print w-52 shrink-0 border-r border-[var(--hr-line)] py-3 px-2 overflow-y-auto bg-[var(--hr-paper)]">
              <nav className="flex flex-col gap-0.5" aria-label="메뉴">
                {visibleDesktopMenus.map((item) => {
                  const active = desktopMenu === item.key;
                  const pendingCount =
                    item.key === "APPROVAL_INBOX"
                      ? bootstrapData.requests.filter((r) => r.status === "PENDING").length
                      : item.key === "ATTENDANCE_LEDGER"
                      ? bootstrapData.attendanceLogs.filter(
                          (a) => a.verifyStatus === "VERIFY_REQUIRED"
                        ).length
                      : 0;

                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setDesktopMenu(item.key)}
                      className={`w-full h-10 flex items-center justify-between px-3 rounded text-left text-sm whitespace-nowrap transition-colors ${
                        active
                          ? "bg-[var(--hr-primary-tint)] text-[var(--hr-accent)] font-bold"
                          : "text-[var(--hr-ink)] hover:bg-[var(--hr-hover)]"
                      }`}
                    >
                      <span className="truncate">{item.label}</span>
                      {pendingCount > 0 ? (
                        <span className="text-xs font-bold text-[var(--hr-alert)] shrink-0">
                          {pendingCount}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </nav>
            </aside>

            <main
              key={`${bootstrapData.user.id}:${desktopMenu}`}
              className="flex-1 min-w-0 min-h-0 p-6 overflow-y-auto overflow-x-hidden print:overflow-visible"
            >
              {renderDesktopContent(bootstrapData)}
            </main>
          </div>
        </div>
      )}
    </div>
  );
}

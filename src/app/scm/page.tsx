"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  SCM_ROLE_LABELS,
  type ScmBootstrapPayload,
  type ScmHqMenuKey,
  type ScmNotiLog,
  type ScmOrdererMenuKey,
} from "@/lib/scmDemoTypes";
import {
  fetchScmBootstrap,
  postScmAction,
  type ScmActionResult,
} from "@/lib/scmClientApi";
import { ScmErrorModal } from "./components/shared/ScmSharedUi";

const OrdererWorkspace = dynamic(
  () => import("./components/orderer/OrdererWorkspace"),
  { ssr: false }
);
const VendorMobileWorkspace = dynamic(
  () => import("./components/vendor/VendorMobileWorkspace"),
  { ssr: false }
);
const AlimtalkDrawer = dynamic(
  () => import("./components/shared/AlimtalkDrawer"),
  { ssr: false }
);
const HqDashboardAndApproval = dynamic(
  () => import("./components/hq/HqDashboardAndApproval"),
  { ssr: false }
);
const HqInboundAndSettlement = dynamic(
  () => import("./components/hq/HqInboundAndSettlement"),
  { ssr: false }
);
const HqPriceRankMaster = dynamic(
  () => import("./components/hq/HqPriceRankMaster"),
  { ssr: false }
);

const LEGACY_HQ_MENUS = [
  "사용자 관리",
  "사업장 관리",
  "상품 마스터",
  "수주 관리",
  "생산 계획",
  "제조 공정",
  "주간 정산",
];

export default function ScmDemoMainPage() {
  const [data, setData] = useState<ScmBootstrapPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [theme, setTheme] = useState<"paper" | "crisp">("crisp");
  const [demoBarCollapsed, setDemoBarCollapsed] = useState<boolean>(false);
  const [mobilePreviewFrame, setMobilePreviewFrame] = useState<boolean>(false);
  const [alimtalkOpen, setAlimtalkOpen] = useState<boolean>(false);
  const [resetModalOpen, setResetModalOpen] = useState<boolean>(false);
  const [showLegacyMenus, setShowLegacyMenus] = useState<boolean>(false);

  const [ordererMenu, setOrdererMenu] = useState<ScmOrdererMenuKey>("A01_HOME");
  const [hqMenu, setHqMenu] = useState<ScmHqMenuKey>("B01_DASHBOARD");
  const [focusPoNo, setFocusPoNo] = useState<string | null>(null);
  const [hqNavFilter, setHqNavFilter] = useState<{
    statusFilter?: string;
    focusPoNo?: string | null;
  } | null>(null);
  const [tokenBoundVendorCd, setTokenBoundVendorCd] = useState<string | null>(
    null
  );

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const loadBootstrap = useCallback(
    async (opts?: {
      userId?: string;
      vendorToken?: string;
      preserveMenu?: boolean;
    }) => {
      try {
        setLoading(true);
        const payload = await fetchScmBootstrap({
          userId: opts?.userId,
          vendorToken: opts?.vendorToken,
        });
        setData(payload);
        if (opts?.vendorToken && payload.activeUser.roleCd === "R06") {
          setTokenBoundVendorCd(payload.activeUser.orgCd);
        }
        if (!opts?.preserveMenu) {
          if (payload.activeUser.roleCd === "R04") {
            setOrdererMenu("A01_HOME");
            setMobilePreviewFrame(false);
          } else if (payload.activeUser.roleCd === "R06") {
            setMobilePreviewFrame(true);
          } else if (payload.activeUser.roleCd === "R03") {
            setHqMenu("B06_SETTLEMENT");
            setMobilePreviewFrame(false);
          } else {
            setHqMenu("B01_DASHBOARD");
            setMobilePreviewFrame(false);
          }
        }
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error ? err.message : "데모 초기 데이터 조회 오류"
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const token = sp.get("token") || undefined;
    const user = sp.get("user") || undefined;
    const po = sp.get("po") || null;
    if (po) setFocusPoNo(po);
    void loadBootstrap({ userId: user, vendorToken: token });
  }, [loadBootstrap]);

  const handleSwitchPersona = useCallback(
    async (userId: string, opts?: { preserveMenu?: boolean; bindTokenVendor?: string | null }) => {
      setTokenBoundVendorCd(opts?.bindTokenVendor ?? null);
      await loadBootstrap({
        userId,
        preserveMenu: opts?.preserveMenu,
      });
    },
    [loadBootstrap]
  );

  const handleAction = useCallback(
    async (
      action: string,
      body?: Record<string, unknown>
    ): Promise<ScmActionResult> => {
      if (!data) {
        return { ok: false, error: "초기 데이터가 로드되지 않았습니다." };
      }
      try {
        setBusy(true);
        const res = await postScmAction(action, data.activeUser.userId, body);
        if (!res.ok) {
          setErrorMsg(res.error || "요청 처리 중 오류가 발생했습니다.");
          return res;
        }
        if (res.payload) {
          setData(res.payload);
        } else if (action !== "PREVIEW_RETRO_PRICE") {
          const refreshed = await fetchScmBootstrap({
            userId: data.activeUser.userId,
          });
          setData(refreshed);
        }
        if (res.message) {
          showToast(res.message);
        }
        return res;
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : "서버 통신 오류가 발생했습니다.";
        setErrorMsg(msg);
        return { ok: false, error: msg };
      } finally {
        setBusy(false);
      }
    },
    [data, showToast]
  );

  const handleNavigateOrderer = useCallback(
    (menu: ScmOrdererMenuKey, poNo?: string | null) => {
      setOrdererMenu(menu);
      setFocusPoNo(poNo ?? null);
    },
    []
  );

  const handleNavigateHq = useCallback(
    (
      menu: ScmHqMenuKey,
      opts?: { statusFilter?: string; focusPoNo?: string | null }
    ) => {
      setHqMenu(menu);
      setHqNavFilter(opts || null);
      if (opts?.focusPoNo !== undefined) {
        setFocusPoNo(opts.focusPoNo ?? null);
      }
    },
    []
  );

  const handleJumpFromNoti = useCallback(
    async (noti: ScmNotiLog) => {
      if (!data) return;
      setAlimtalkOpen(false);
      if (noti.targetRole === "VENDOR" && noti.targetVendorCd) {
        const vendorUser = data.personas.find(
          (p) => p.roleCd === "R06" && p.orgCd === noti.targetVendorCd
        );
        if (vendorUser) {
          setFocusPoNo(noti.poNo);
          await handleSwitchPersona(vendorUser.userId, {
            bindTokenVendor: noti.targetVendorCd,
          });
          showToast(
            `${vendorUser.orgNm} (${vendorUser.userNm}) 알림톡 링크로 접속했습니다.`
          );
          return;
        }
      }
      if (noti.targetRole === "ORDERER" && noti.targetUserId) {
        const orderer = data.personas.find(
          (p) => p.userId === noti.targetUserId
        );
        if (orderer) {
          await handleSwitchPersona(orderer.userId, { preserveMenu: true });
          setOrdererMenu("A03_ORDER_LIST");
          setFocusPoNo(noti.poNo);
          return;
        }
      }
      const hqUser =
        data.personas.find((p) => p.roleCd === "R02") ||
        data.personas.find((p) => p.roleCd === "R01");
      if (hqUser) {
        await handleSwitchPersona(hqUser.userId, { preserveMenu: true });
        setHqMenu("B02_APPROVAL");
        setHqNavFilter({ focusPoNo: noti.poNo });
      }
    },
    [data, handleSwitchPersona, showToast]
  );

  const handleConfirmReset = useCallback(async () => {
    setResetModalOpen(false);
    const res = await handleAction("RESET_DEMO_DATA", {});
    if (res.ok) {
      setFocusPoNo(null);
      setHqNavFilter(null);
    }
  }, [handleAction]);

  const hqCounts = useMemo(() => {
    if (!data) return { req: 0, nodlv: 0, rcv: 0, sentVendor: 0 };
    let req = 0;
    let nodlv = 0;
    let rcv = 0;
    let sentVendor = 0;
    for (const po of data.pos) {
      if (po.status === "REQ") req++;
      if (po.status === "NODLV") nodlv++;
      if (po.status === "RCV") rcv++;
      if (po.status === "SENT") sentVendor++;
    }
    return { req, nodlv, rcv, sentVendor };
  }, [data]);

  if (loading && !data) {
    return (
      <div
        className="scm-root flex items-center justify-center min-h-screen p-6"
        data-scm-theme={theme}
      >
        <div className="scm-panel p-6 text-center">
          <div className="text-sm font-bold mb-1">
            식자재 구매관리(SCM) 데모 환경 로드 중
          </div>
          <div className="text-xs text-slate-600">
            독립 데모 스키마(scm_demo_*) 및 기준 데이터를 확인하고 있습니다.
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div
        className="scm-root flex items-center justify-center min-h-screen p-6"
        data-scm-theme={theme}
      >
        <div className="scm-panel p-6 max-w-md">
          <div className="text-sm font-bold text-red-700 mb-2">
            데모 초기화 오류
          </div>
          <div className="text-xs text-slate-800 mb-4">
            {errorMsg || "데이터를 불러오지 못했습니다."}
          </div>
          <button
            type="button"
            onClick={() => void loadBootstrap()}
            className="scm-btn scm-btn-primary"
          >
            다시 시도
          </button>
        </div>
      </div>
    );
  }

  const activeUser = data.activeUser;
  const isOrderer = activeUser.roleCd === "R04";
  const isVendor = activeUser.roleCd === "R06";
  const isHq =
    activeUser.roleCd === "R01" ||
    activeUser.roleCd === "R02" ||
    activeUser.roleCd === "R03";
  const hasPriceAuth =
    activeUser.priceAuthYn === "Y" || activeUser.roleCd === "R01";

  const ordererPersonas = data.personas.filter((p) => p.roleCd === "R04");
  const hqPersonas = data.personas.filter(
    (p) => p.roleCd === "R01" || p.roleCd === "R02" || p.roleCd === "R03"
  );
  const vendorPersonas = data.personas.filter((p) => p.roleCd === "R06");

  return (
    <div className="scm-root flex flex-col min-h-screen" data-scm-theme={theme}>
      {/* 상단 영업 시연 컨트롤 바 */}
      <div className="bg-slate-900 text-slate-100 border-b border-slate-700 px-3 py-2 scm-no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 text-[11px] font-bold bg-blue-600 text-white rounded whitespace-nowrap">
              SCM 영업 시연 모드
            </span>
            <span className="text-xs font-bold whitespace-nowrap">
              현재 접속: {activeUser.userNm} ({activeUser.orgNm} ·{" "}
              {SCM_ROLE_LABELS[activeUser.roleCd]}
              {isHq
                ? activeUser.priceAuthYn === "Y"
                  ? " · 단가권한 ON"
                  : " · 단가권한 OFF"
                : ""}
              )
            </span>
            <button
              type="button"
              onClick={() => setDemoBarCollapsed((v) => !v)}
              className="px-2 py-0.5 text-[11px] font-bold border border-slate-600 rounded bg-slate-800 hover:bg-slate-700 whitespace-nowrap"
            >
              {demoBarCollapsed ? "역할 전환 바 펼치기 ▼" : "역할 전환 바 접기 ▲"}
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {(isVendor || isOrderer) && (
              <button
                type="button"
                onClick={() => setMobilePreviewFrame((v) => !v)}
                className={`px-2.5 py-1 text-[11px] font-bold border rounded whitespace-nowrap ${
                  mobilePreviewFrame
                    ? "bg-amber-500 text-slate-950 border-amber-400"
                    : "bg-slate-800 text-slate-200 border-slate-600 hover:bg-slate-700"
                }`}
              >
                {mobilePreviewFrame ? "모바일 프레임(440px)" : "전체 화면 폭"}
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setTheme((t) => (t === "crisp" ? "paper" : "crisp"))
              }
              className="px-2.5 py-1 text-[11px] font-bold border border-slate-600 rounded bg-slate-800 hover:bg-slate-700 whitespace-nowrap"
            >
              테마: {theme === "crisp" ? "화이트" : "페이퍼"}
            </button>
            <button
              type="button"
              onClick={() => setAlimtalkOpen(true)}
              className="px-2.5 py-1 text-[11px] font-bold border border-yellow-400 rounded bg-yellow-400 text-slate-950 hover:bg-yellow-300 whitespace-nowrap"
            >
              카카오 알림톡 수신함 ({data.notiLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setResetModalOpen(true)}
              disabled={busy}
              className="px-2.5 py-1 text-[11px] font-bold border border-red-500 rounded bg-red-600 text-white hover:bg-red-500 whitespace-nowrap"
            >
              데모 데이터 초기화
            </button>
          </div>
        </div>

        {!demoBarCollapsed && (
          <div className="mt-2 pt-2 border-t border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-slate-400 font-bold whitespace-nowrap mr-1">
                1. 발주자(WF-A):
              </span>
              {ordererPersonas.map((p) => (
                <button
                  key={p.userId}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSwitchPersona(p.userId)}
                  className={`px-2 py-0.5 rounded border font-bold whitespace-nowrap ${
                    p.userId === activeUser.userId
                      ? "bg-blue-600 text-white border-blue-400"
                      : "bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700"
                  }`}
                >
                  {p.userNm}({p.orgNm})
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-slate-400 font-bold whitespace-nowrap mr-1">
                2. 본사 구매(WF-B):
              </span>
              {hqPersonas.map((p) => (
                <button
                  key={p.userId}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSwitchPersona(p.userId)}
                  className={`px-2 py-0.5 rounded border font-bold whitespace-nowrap ${
                    p.userId === activeUser.userId
                      ? "bg-emerald-600 text-white border-emerald-400"
                      : "bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700"
                  }`}
                >
                  {p.userNm}({SCM_ROLE_LABELS[p.roleCd]}
                  {p.roleCd === "R02"
                    ? p.priceAuthYn === "Y"
                      ? "·단가ON"
                      : "·단가OFF"
                    : ""}
                  )
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-slate-400 font-bold whitespace-nowrap mr-1">
                3. 협력업체 모바일(WF-C):
              </span>
              {vendorPersonas.map((p) => (
                <button
                  key={p.userId}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void handleSwitchPersona(p.userId, {
                      bindTokenVendor: p.orgCd,
                    })
                  }
                  className={`px-2 py-0.5 rounded border font-bold whitespace-nowrap ${
                    p.userId === activeUser.userId
                      ? "bg-amber-500 text-slate-950 border-amber-300"
                      : "bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700"
                  }`}
                >
                  {p.orgNm}({p.userNm})
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 토스트 알림 */}
      {toastMsg && (
        <div className="fixed bottom-4 right-4 z-40 bg-slate-900 text-white border border-slate-600 px-4 py-2.5 rounded text-xs font-bold scm-no-print">
          {toastMsg}
        </div>
      )}

      {/* 역할별 본문 워크스페이스 */}
      {isOrderer && (
        <div
          className={`flex-1 ${
            mobilePreviewFrame
              ? "max-w-[460px] w-full mx-auto my-3 border-2 border-slate-700 rounded-lg overflow-hidden bg-white"
              : "w-full"
          }`}
        >
          <OrdererWorkspace
            data={data}
            activeMenu={ordererMenu}
            onNavigate={handleNavigateOrderer}
            focusPoNo={focusPoNo}
            busy={busy}
            onAction={handleAction}
            onShowError={setErrorMsg}
          />
        </div>
      )}

      {isVendor && (
        <div
          className={`flex-1 ${
            mobilePreviewFrame
              ? "max-w-[460px] w-full mx-auto my-3 border-2 border-slate-700 rounded-lg overflow-hidden"
              : "w-full max-w-4xl mx-auto py-3 px-3"
          }`}
        >
          <VendorMobileWorkspace
            data={data}
            focusPoNo={focusPoNo}
            tokenBoundVendorCd={tokenBoundVendorCd}
            busy={busy}
            onSelectVendorUser={(uid) =>
              void handleSwitchPersona(uid, { bindTokenVendor: null })
            }
            onAction={handleAction}
            onShowError={setErrorMsg}
          />
        </div>
      )}

      {isHq && (
        <div className="flex-1 flex flex-col md:flex-row min-h-0">
          {/* WF-B B-00 본사 좌측 다크 LNB */}
          <aside
            className="w-full md:w-56 flex-shrink-0 text-slate-100 flex flex-col border-r border-slate-700 scm-no-print"
            style={{ backgroundColor: "var(--scm-lnb-bg)" }}
          >
            <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between">
              <div>
                <div className="text-sm font-extrabold tracking-tight whitespace-nowrap">
                  드래곤푸드 SCM
                </div>
                <div className="text-[11px] text-slate-400 whitespace-nowrap">
                  본사 통합관리 v1.0
                </div>
              </div>
              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-slate-700 text-slate-200 rounded">
                본사
              </span>
            </div>

            <div className="px-2 py-2 border-b border-slate-800">
              <button
                type="button"
                onClick={() => setShowLegacyMenus((v) => !v)}
                className="w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] font-bold text-slate-400 hover:text-slate-200 rounded"
              >
                <span>기존 기간계 메뉴 (14개)</span>
                <span>{showLegacyMenus ? "⌄" : "‹"}</span>
              </button>
              {showLegacyMenus && (
                <div className="mt-1 space-y-0.5 pl-2">
                  {LEGACY_HQ_MENUS.map((m) => (
                    <div
                      key={m}
                      className="px-2.5 py-1 text-[11px] text-slate-500 flex items-center justify-between whitespace-nowrap"
                    >
                      <span>■ {m}</span>
                      <span>‹</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <nav className="p-2 flex-1 space-y-1">
              <div className="px-2.5 py-1.5 text-xs font-extrabold text-amber-300 flex items-center justify-between whitespace-nowrap">
                <span>■ 구매관리</span>
                <span>⌄</span>
              </div>

              {(
                [
                  {
                    key: "B01_DASHBOARD" as ScmHqMenuKey,
                    label: "대시보드",
                    badge:
                      hqCounts.nodlv > 0 ? `불가 ${hqCounts.nodlv}` : null,
                    badgeDanger: true,
                    visible: true,
                  },
                  {
                    key: "B06_SETTLEMENT" as ScmHqMenuKey,
                    label: "마감 / 정산",
                    badge: null,
                    badgeDanger: false,
                    visible: true,
                  },
                  {
                    key: "B02_APPROVAL" as ScmHqMenuKey,
                    label: "발주 승인 관리",
                    badge:
                      hqCounts.req + hqCounts.nodlv > 0
                        ? `${hqCounts.req + hqCounts.nodlv}`
                        : null,
                    badgeDanger: hqCounts.nodlv > 0,
                    visible: true,
                  },
                  {
                    key: "B03_INBOUND_CHECK" as ScmHqMenuKey,
                    label: "입고 현황 확인",
                    badge: hqCounts.rcv > 0 ? `${hqCounts.rcv}` : null,
                    badgeDanger: false,
                    visible: true,
                  },
                  {
                    key: "B04_PRICE_CHANGE" as ScmHqMenuKey,
                    label: "단가 변동 관리 🔒",
                    badge: null,
                    badgeDanger: false,
                    visible: hasPriceAuth,
                  },
                  {
                    key: "B05_VENDOR_RANK" as ScmHqMenuKey,
                    label: "공급업체 순위",
                    badge: null,
                    badgeDanger: false,
                    visible: true,
                  },
                  {
                    key: "B07_MASTER" as ScmHqMenuKey,
                    label: "기준정보 관리",
                    badge: null,
                    badgeDanger: false,
                    visible: true,
                  },
                ] as const
              )
                .filter((item) => item.visible)
                .map((item) => {
                  const active = hqMenu === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleNavigateHq(item.key)}
                      className={`w-full flex items-center justify-between px-3 py-2 text-xs font-bold rounded transition-colors whitespace-nowrap ${
                        active
                          ? "bg-blue-600 text-white"
                          : "text-slate-200 hover:bg-slate-800"
                      }`}
                    >
                      <span>
                        {active ? "▶ " : ""}
                        {item.label}
                      </span>
                      {item.badge ? (
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-bold rounded ${
                            item.badgeDanger
                              ? "bg-red-600 text-white"
                              : "bg-slate-700 text-slate-100"
                          }`}
                        >
                          {item.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}

              {!hasPriceAuth && (
                <div className="px-3 py-2 text-[11px] text-slate-400 border border-slate-700 rounded mt-2">
                  🔒 단가 변동 관리 메뉴는 단가조정 권한(Y) 보유자에게만 노출됨
                </div>
              )}
            </nav>
          </aside>

          {/* 본사 우측 메인 컨텐츠 */}
          <div className="flex-1 min-w-0 flex flex-col">
            <header className="scm-panel rounded-none border-x-0 border-t-0 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 scm-no-print">
              <div className="text-xs font-bold text-slate-700 whitespace-nowrap">
                구매관리 &gt;{" "}
                {hqMenu === "B01_DASHBOARD"
                  ? "대시보드"
                  : hqMenu === "B06_SETTLEMENT"
                  ? "마감 / 정산"
                  : hqMenu === "B02_APPROVAL"
                  ? "발주 승인 관리"
                  : hqMenu === "B03_INBOUND_CHECK"
                  ? "입고 현황 확인"
                  : hqMenu === "B04_PRICE_CHANGE"
                  ? "단가 변동 관리"
                  : hqMenu === "B05_VENDOR_RANK"
                  ? "공급업체 순위"
                  : "기준정보 관리"}
              </div>
              <div className="text-xs font-bold text-slate-800 whitespace-nowrap">
                👤 {activeUser.userNm}({activeUser.orgNm}) ·{" "}
                {SCM_ROLE_LABELS[activeUser.roleCd]} | 기준일:{" "}
                {data.currentDateKst}
              </div>
            </header>

            <main className="flex-1 p-3 md:p-4 overflow-x-hidden">
              {(hqMenu === "B01_DASHBOARD" || hqMenu === "B02_APPROVAL") && (
                <HqDashboardAndApproval
                  data={data}
                  activeMenu={hqMenu}
                  onNavigate={handleNavigateHq}
                  navFilter={hqNavFilter}
                  busy={busy}
                  onAction={handleAction}
                  onShowError={setErrorMsg}
                />
              )}
              {(hqMenu === "B03_INBOUND_CHECK" ||
                hqMenu === "B06_SETTLEMENT") && (
                <HqInboundAndSettlement
                  data={data}
                  activeMenu={hqMenu}
                  onNavigate={handleNavigateHq}
                  navFilter={hqNavFilter}
                  busy={busy}
                  onAction={handleAction}
                  onShowError={setErrorMsg}
                />
              )}
              {(hqMenu === "B04_PRICE_CHANGE" ||
                hqMenu === "B05_VENDOR_RANK" ||
                hqMenu === "B07_MASTER") && (
                <HqPriceRankMaster
                  data={data}
                  activeMenu={hqMenu}
                  onNavigate={handleNavigateHq}
                  navFilter={hqNavFilter}
                  busy={busy}
                  onAction={handleAction}
                  onShowError={setErrorMsg}
                />
              )}
            </main>
          </div>
        </div>
      )}

      {/* 카카오 알림톡 시뮬레이터 드로어 */}
      <AlimtalkDrawer
        open={alimtalkOpen}
        notiLogs={data.notiLogs}
        onClose={() => setAlimtalkOpen(false)}
        onJumpFromNoti={(noti) => void handleJumpFromNoti(noti)}
      />

      {/* 데모 데이터 초기화 2단계 확인 모달 */}
      {resetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 scm-no-print">
          <div className="scm-panel w-full max-w-md p-4">
            <div className="text-sm font-bold pb-2 mb-3 border-b border-slate-300">
              데모 데이터 초기화 확인
            </div>
            <p className="text-xs text-slate-800 leading-relaxed mb-4">
              시연 중 입력·변경한 발주, 입고, 단가 변동, 세금계산서 대사 데이터를
              표준 초기 시드 상태로 복원합니다. (운영 /erp 및 /hr 데이터에는 영향을
              주지 않습니다.)
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="scm-btn"
              >
                취소
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmReset()}
                className="scm-btn scm-btn-danger"
              >
                초기화 실행
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 공통 오류 표시 모달 (헌장 5.2 무음 실패 금지) */}
      <ScmErrorModal message={errorMsg} onClose={() => setErrorMsg(null)} />
    </div>
  );
}

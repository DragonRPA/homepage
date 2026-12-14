"use client";

import React, { useMemo, useState } from "react";
import type {
  ScmBootstrapPayload,
  ScmOrdererMenuKey,
  ScmPoHeader,
  ScmPoStatus,
} from "@/lib/scmDemoTypes";
import {
  fmtKrw,
  fmtNum,
  type ScmActionResult,
} from "@/lib/scmClientApi";
import { ScmStatusBadge } from "../shared/ScmSharedUi";
import OrdererNewOrderView from "./OrdererNewOrderView";
import OrdererListView, {
  type OrderListStatusFilter,
} from "./OrdererListView";
import { OrdererInboundProcSection } from "./OrdererInboundView";
import OrdererInboundHistView from "./OrdererInboundHistView";

export interface OrdererWorkspaceProps {
  data: ScmBootstrapPayload;
  activeMenu: ScmOrdererMenuKey;
  onNavigate: (menu: ScmOrdererMenuKey, focusPoNo?: string | null) => void;
  focusPoNo: string | null;
  busy: boolean;
  onAction: (
    action: string,
    body?: Record<string, unknown>
  ) => Promise<ScmActionResult>;
  onShowError: (msg: string) => void;
}

const ORDERER_MENUS: Array<{ key: ScmOrdererMenuKey; label: string }> = [
  { key: "A01_HOME", label: "홈" },
  { key: "A02_NEW_ORDER", label: "발주 등록" },
  { key: "A03_ORDER_LIST", label: "발주 현황" },
  { key: "A05_INBOUND_PROC", label: "입고 확인 처리" },
  { key: "A06_INBOUND_HIST", label: "입고 내역" },
];

const LEGACY_TOP_MENUS = ["상품", "주간정산", "소모품", "HR", "고객센터"];

const ACTION_NEEDED_STATUSES = new Set<ScmPoStatus>([
  "REQ",
  "REJ",
  "NODLV",
  "ACK",
  "PART",
]);

export default function OrdererWorkspace({
  data,
  activeMenu,
  onNavigate,
  focusPoNo,
  busy,
  onAction,
  onShowError,
}: OrdererWorkspaceProps) {
  const [gnbDropdownOpen, setGnbDropdownOpen] = useState(false);
  const [listStatusPreset, setListStatusPreset] =
    useState<OrderListStatusFilter>("ALL");
  const [resumeDraftPoNo, setResumeDraftPoNo] = useState<string | null>(null);

  const isStrictOrgScope = useMemo(() => {
    if (data.activeUser.roleCd === "R04") return true;
    return data.pos.some((p) => p.orgCd === data.activeUser.orgCd);
  }, [data.activeUser, data.pos]);

  const orgPos = useMemo(() => {
    return data.pos.filter((p) => {
      if (isStrictOrgScope && p.orgCd !== data.activeUser.orgCd) return false;
      if (
        p.status === "DRAFT" &&
        p.reqUserId !== data.activeUser.userId
      ) {
        return false;
      }
      return true;
    });
  }, [data.pos, isStrictOrgScope, data.activeUser]);

  const orgGrs = useMemo(() => {
    return data.grs.filter((g) =>
      isStrictOrgScope ? g.orgCd === data.activeUser.orgCd : true
    );
  }, [data.grs, isStrictOrgScope, data.activeUser.orgCd]);

  const orgPoLogs = useMemo(() => {
    return [...data.poLogs]
      .filter((l) =>
        isStrictOrgScope ? l.orgCd === data.activeUser.orgCd : true
      )
      .sort((a, b) => b.logId - a.logId);
  }, [data.poLogs, isStrictOrgScope, data.activeUser.orgCd]);

  const jumpToListWithFilter = (
    statusPreset: OrderListStatusFilter,
    poNo?: string | null
  ) => {
    setListStatusPreset(statusPreset);
    onNavigate("A03_ORDER_LIST", poNo ?? null);
  };

  const handleResumeDraft = (poNo: string) => {
    setResumeDraftPoNo(poNo);
    onNavigate("A02_NEW_ORDER", poNo);
  };

  return (
    <div className="space-y-3">
      {/* A-00 상단 GNB 바 */}
      <header className="scm-panel overflow-visible scm-no-print">
        <div className="px-3.5 py-2 bg-slate-900 text-white rounded-t flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate("A01_HOME", null)}
              className="text-sm font-bold tracking-tight text-white whitespace-nowrap cursor-pointer"
            >
              드래곤푸드 SCM
            </button>

            <span className="text-slate-600 hidden sm:inline">|</span>

            <nav className="flex flex-wrap items-center gap-1">
              {LEGACY_TOP_MENUS.map((menuNm) => (
                <span
                  key={menuNm}
                  aria-disabled="true"
                  className="px-2.5 py-1 text-xs font-bold text-slate-400 bg-slate-800/70 border border-slate-700 rounded whitespace-nowrap select-none cursor-not-allowed"
                >
                  {menuNm}
                </span>
              ))}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setGnbDropdownOpen((prev) => !prev)}
                  className="px-3 py-1 text-xs font-bold bg-blue-600 text-white border border-blue-400 rounded whitespace-nowrap inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>구매관리</span>
                  <span className="text-[10px]">
                    {gnbDropdownOpen ? "▲" : "▼"}
                  </span>
                </button>

                {gnbDropdownOpen ? (
                  <div className="absolute left-0 mt-1 w-44 bg-white text-slate-900 border-2 border-slate-700 rounded z-30 py-1">
                    {ORDERER_MENUS.map((m) => (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => {
                          setGnbDropdownOpen(false);
                          if (m.key === "A03_ORDER_LIST") {
                            setListStatusPreset("ALL");
                          }
                          onNavigate(m.key, null);
                        }}
                        className={`w-full text-left px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                          activeMenu === m.key
                            ? "bg-blue-100 text-blue-900"
                            : "hover:bg-slate-100 text-slate-800"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </nav>
          </div>

          <div className="text-xs font-bold text-slate-200 whitespace-nowrap">
            {data.activeUser.userNm}({data.activeUser.orgNm}) · 발주담당
          </div>
        </div>

        <div className="px-3 py-1.5 bg-slate-100 border-t border-slate-300 rounded-b flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {ORDERER_MENUS.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => {
                  setGnbDropdownOpen(false);
                  if (m.key === "A03_ORDER_LIST") {
                    setListStatusPreset("ALL");
                  }
                  onNavigate(m.key, null);
                }}
                className={`scm-btn scm-btn-sm ${
                  activeMenu === m.key ? "scm-btn-primary" : ""
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">
            기준일: {data.currentDateKst}
          </span>
        </div>
      </header>

      {activeMenu === "A01_HOME" ? (
        <OrdererHomeSection
          data={data}
          orgPos={orgPos}
          orgPoLogs={orgPoLogs}
          onNavigate={onNavigate}
          onJumpToList={jumpToListWithFilter}
        />
      ) : null}

      {activeMenu === "A02_NEW_ORDER" ? (
        <OrdererNewOrderView
          data={data}
          orgPos={orgPos}
          resumeDraftPoNo={resumeDraftPoNo}
          onClearResumeDraft={() => setResumeDraftPoNo(null)}
          busy={busy}
          onAction={onAction}
          onNavigate={onNavigate}
          onShowError={onShowError}
        />
      ) : null}

      {activeMenu === "A03_ORDER_LIST" ? (
        <OrdererListView
          data={data}
          orgPos={orgPos}
          focusPoNo={focusPoNo}
          statusPreset={listStatusPreset}
          onChangeStatusPreset={setListStatusPreset}
          onResumeDraft={handleResumeDraft}
          busy={busy}
          onAction={onAction}
          onNavigate={onNavigate}
          onShowError={onShowError}
        />
      ) : null}

      {activeMenu === "A05_INBOUND_PROC" ? (
        <OrdererInboundProcSection
          data={data}
          orgPos={orgPos}
          orgGrs={orgGrs}
          focusPoNo={focusPoNo}
          busy={busy}
          onAction={onAction}
          onNavigate={onNavigate}
          onShowError={onShowError}
        />
      ) : null}

      {activeMenu === "A06_INBOUND_HIST" ? (
        <OrdererInboundHistView
          data={data}
          orgGrs={orgGrs}
          focusPoNo={focusPoNo}
          busy={busy}
          onAction={onAction}
          onShowError={onShowError}
        />
      ) : null}
    </div>
  );
}

/* ==========================================================================
   A-01 구매관리 홈 (OrdererHomeSection)
   ========================================================================== */

function OrdererHomeSection({
  data,
  orgPos,
  orgPoLogs,
  onNavigate,
  onJumpToList,
}: {
  data: ScmBootstrapPayload;
  orgPos: ScmPoHeader[];
  orgPoLogs: ScmBootstrapPayload["poLogs"];
  onNavigate: (menu: ScmOrdererMenuKey, focusPoNo?: string | null) => void;
  onJumpToList: (
    preset: OrderListStatusFilter,
    poNo?: string | null
  ) => void;
}) {
  const [logsExpanded, setLogsExpanded] = useState(false);
  const [logVisibleCount, setLogVisibleCount] = useState(20);

  const currentYm = data.currentDateKst.slice(0, 7);

  const metrics = useMemo(() => {
    let reqCnt = 0;
    let sentCnt = 0;
    let inboundWaitCnt = 0;
    let delayCnt = 0;
    let rejCnt = 0;
    let nodlvCnt = 0;
    let completedCnt = 0;
    let monthPoAmt = 0;
    let monthConfAmt = 0;

    for (const po of orgPos) {
      if (po.status === "REQ") reqCnt += 1;
      else if (po.status === "SENT") sentCnt += 1;
      else if (po.status === "ACK" || po.status === "PART") {
        inboundWaitCnt += 1;
        if (po.delayDays > 0 || Boolean(po.delayLabel)) {
          delayCnt += 1;
        }
      } else if (po.status === "REJ") rejCnt += 1;
      else if (po.status === "NODLV") nodlvCnt += 1;
      else if (po.status === "RCV" || po.status === "DONE") {
        completedCnt += 1;
      }

      if (
        po.poDt.startsWith(currentYm) &&
        po.status !== "DRAFT" &&
        po.status !== "CANCEL"
      ) {
        monthPoAmt += po.poAmt;
        monthConfAmt += po.confAmt ?? 0;
      }
    }

    return {
      reqCnt,
      sentCnt,
      inboundWaitCnt,
      delayCnt,
      rejCnt,
      nodlvCnt,
      completedCnt,
      monthPoAmt,
      monthConfAmt,
    };
  }, [orgPos, currentYm]);

  const actionNeededPos = useMemo(() => {
    const priorityMap: Record<string, number> = {
      REJ: 1,
      NODLV: 2,
      PART: 3,
      ACK: 4,
      REQ: 5,
    };
    return orgPos
      .filter((p) => ACTION_NEEDED_STATUSES.has(p.status))
      .sort((a, b) => {
        const pa = priorityMap[a.status] || 9;
        const pb = priorityMap[b.status] || 9;
        if (pa !== pb) return pa - pb;
        return a.dueDt.localeCompare(b.dueDt);
      });
  }, [orgPos]);

  return (
    <div className="space-y-3">
      <section className="scm-panel p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <div className="text-[11px] font-bold text-slate-600">
              소속 조직: {data.activeUser.orgNm}
            </div>
            <h1 className="text-sm font-bold text-slate-950 whitespace-nowrap">
              구매관리 홈 ({currentYm})
            </h1>
          </div>
          <div className="scm-subbar px-3 py-1.5 flex flex-wrap items-center gap-3 text-xs">
            <span className="whitespace-nowrap">
              당월 발주금액(VAT 포함):{" "}
              <strong className="text-slate-950">
                {fmtKrw(metrics.monthPoAmt)}
              </strong>
            </span>
            <span>|</span>
            <span className="whitespace-nowrap">
              당월 확정금액(입고 기준 · VAT 포함):{" "}
              <strong className="text-blue-900">
                {fmtKrw(metrics.monthConfAmt)}
              </strong>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate("A02_NEW_ORDER", null)}
          className="scm-btn scm-btn-primary"
        >
          + 새 발주 등록
        </button>
      </section>

      <section className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() => onJumpToList("REQ")}
          className="scm-panel p-3 text-left hover:bg-amber-50 transition-colors cursor-pointer"
        >
          <div className="text-xs font-bold text-slate-600 whitespace-nowrap">
            승인대기
          </div>
          <div className="mt-1 text-xl font-bold text-amber-800 whitespace-nowrap">
            {fmtNum(metrics.reqCnt)}건
          </div>
        </button>

        <button
          type="button"
          onClick={() => onJumpToList("SENT")}
          className="scm-panel p-3 text-left hover:bg-sky-50 transition-colors cursor-pointer"
        >
          <div className="text-xs font-bold text-slate-600 whitespace-nowrap">
            업체 확인대기
          </div>
          <div className="mt-1 text-xl font-bold text-sky-900 whitespace-nowrap">
            {fmtNum(metrics.sentCnt)}건
          </div>
        </button>

        <button
          type="button"
          onClick={() => onJumpToList("INBOUND_WAIT")}
          className="scm-panel p-3 text-left hover:bg-blue-50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-600 whitespace-nowrap">
              입고 대기
            </span>
            {metrics.delayCnt > 0 ? (
              <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded bg-red-600 text-white border-red-700 whitespace-nowrap">
                지연 {metrics.delayCnt}건
              </span>
            ) : null}
          </div>
          <div className="mt-1 text-xl font-bold text-blue-900 whitespace-nowrap">
            {fmtNum(metrics.inboundWaitCnt)}건
          </div>
        </button>

        <button
          type="button"
          onClick={() => onJumpToList("REJ")}
          className="scm-panel p-3 text-left hover:bg-red-50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-600 whitespace-nowrap">
              반려
            </span>
            {metrics.nodlvCnt > 0 ? (
              <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded bg-red-100 text-red-900 border-red-600 whitespace-nowrap">
                납품불가 {metrics.nodlvCnt}건
              </span>
            ) : null}
          </div>
          <div className="mt-1 text-xl font-bold text-red-700 whitespace-nowrap">
            {fmtNum(metrics.rejCnt)}건
          </div>
        </button>

        <button
          type="button"
          onClick={() => onJumpToList("COMPLETED")}
          className="scm-panel p-3 text-left hover:bg-emerald-50 transition-colors cursor-pointer"
        >
          <div className="text-xs font-bold text-slate-600 whitespace-nowrap">
            입고완료
          </div>
          <div className="mt-1 text-xl font-bold text-emerald-800 whitespace-nowrap">
            {fmtNum(metrics.completedCnt)}건
          </div>
        </button>
      </section>

      <section className="scm-panel p-3 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-slate-900 whitespace-nowrap">
            처리가 필요한 발주 ({actionNeededPos.length}건)
          </h2>
          <button
            type="button"
            onClick={() => onJumpToList("ALL")}
            className="scm-btn scm-btn-sm"
          >
            전체 발주 현황 보기
          </button>
        </div>

        <div className="scm-grid-wrap">
          <table className="scm-grid">
            <thead>
              <tr>
                <th className="w-24 text-center">조치</th>
                <th>발주번호</th>
                <th className="text-center">발주일</th>
                <th>공급업체</th>
                <th>품목 요약</th>
                <th className="text-center">입고예정일</th>
                <th className="text-right">발주금액(VAT포함)</th>
                <th>진행상태</th>
                <th className="text-center">발주자</th>
                <th>사유 · 회신 메모</th>
              </tr>
            </thead>
            <tbody>
              {actionNeededPos.length === 0 ? (
                <tr className="scm-row">
                  <td colSpan={10} className="text-center text-slate-500">
                    당면 조치가 필요한 발주가 없습니다.
                  </td>
                </tr>
              ) : (
                actionNeededPos.map((po) => {
                  const isInboundTarget =
                    po.status === "ACK" || po.status === "PART";
                  const noteText =
                    po.rejectReason ||
                    po.nodlvReason ||
                    po.vendorReplyNote ||
                    po.memo ||
                    "-";

                  return (
                    <tr
                      key={po.poNo}
                      className={`scm-row ${
                        po.status === "REJ" || po.status === "NODLV"
                          ? "scm-row-alert"
                          : ""
                      }`}
                    >
                      <td className="text-center">
                        {isInboundTarget ? (
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate("A05_INBOUND_PROC", po.poNo)
                            }
                            className="scm-btn scm-btn-sm scm-btn-primary"
                          >
                            입고 확인
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onJumpToList("ALL", po.poNo)}
                            className="scm-btn scm-btn-sm"
                          >
                            상세
                          </button>
                        )}
                      </td>
                      <td className="font-bold text-blue-900">{po.poNo}</td>
                      <td className="text-center">{po.poDt}</td>
                      <td className="font-bold">{po.vendorNm}</td>
                      <td>{po.repItemNm}</td>
                      <td className="text-center font-bold">{po.dueDt}</td>
                      <td className="text-right font-bold">
                        {fmtKrw(po.poAmt)}
                      </td>
                      <td>
                        <ScmStatusBadge
                          status={po.status}
                          closeYn={po.closeYn}
                          delayLabel={po.delayLabel}
                        />
                      </td>
                      <td className="text-center">{po.reqUserNm}</td>
                      <td className="text-slate-700">{noteText}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="scm-panel p-3 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-slate-900 whitespace-nowrap">
            처리 내역 ({orgPoLogs.length}건)
          </h2>
          <button
            type="button"
            onClick={() => setLogsExpanded((prev) => !prev)}
            className="scm-btn scm-btn-sm"
          >
            {logsExpanded ? "접기 ▲" : "펼치기 ▼"}
          </button>
        </div>

        {logsExpanded ? (
          <div className="space-y-2">
            <div className="scm-grid-wrap">
              <table className="scm-grid">
                <thead>
                  <tr>
                    <th>일시</th>
                    <th>발주번호</th>
                    <th>처리구분</th>
                    <th>상태변경</th>
                    <th className="text-center">처리자</th>
                    <th>상세 내역</th>
                  </tr>
                </thead>
                <tbody>
                  {orgPoLogs.slice(0, logVisibleCount).map((lg) => (
                    <tr key={lg.logId} className="scm-row">
                      <td className="text-slate-600">{lg.createdAt}</td>
                      <td className="font-bold text-blue-900">{lg.poNo}</td>
                      <td className="font-bold">{lg.actionType}</td>
                      <td>
                        {lg.prevStatus || "-"} → {lg.nextStatus || "-"}
                      </td>
                      <td className="text-center">{lg.actorNm}</td>
                      <td>{lg.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {orgPoLogs.length > logVisibleCount ? (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setLogVisibleCount((c) => c + 20)}
                  className="scm-btn scm-btn-sm"
                >
                  20건 더보기
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}

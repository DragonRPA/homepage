"use client";

import React from "react";
import type { ScmBootstrapPayload, ScmHqMenuKey, ScmPoHeader, ScmPoStatus } from "@/lib/scmDemoTypes";
import { fmtKrw, fmtNum } from "@/lib/scmClientApi";
import { ScmField, ScmStatusBadge } from "@/app/scm/components/shared/ScmSharedUi";
import { hqPortalBadgeInfo } from "./HqApprovalModals";

export interface HqDashboardStats {
  curYm: string;
  reqCnt: number;
  reqDelayCnt: number;
  sentNodlvCnt: number;
  sentDelayCnt: number;
  nodlvCnt: number;
  ackPartCnt: number;
  ackDelayCnt: number;
  partCnt: number;
  rcvCnt: number;
  rcvCloseCnt: number;
  rejCancelCnt: number;
  rejCnt: number;
  cancelCnt: number;
  monthPoCnt: number;
  monthPoAmt: number;
  monthConfAmt: number;
  monthClaimAmt: number;
  actionTargets: ScmPoHeader[];
}

export default function HqDashboardPanel({
  data,
  stats,
  fromDt,
  toDt,
  orgFilter,
  vendorFilter,
  keyword,
  onChangeFromDt,
  onChangeToDt,
  onChangeOrgFilter,
  onChangeVendorFilter,
  onChangeKeyword,
  onResetFilters,
  onNavigate,
  mapStatusToTab,
}: {
  data: ScmBootstrapPayload;
  stats: HqDashboardStats;
  fromDt: string;
  toDt: string;
  orgFilter: string;
  vendorFilter: string;
  keyword: string;
  onChangeFromDt: (v: string) => void;
  onChangeToDt: (v: string) => void;
  onChangeOrgFilter: (v: string) => void;
  onChangeVendorFilter: (v: string) => void;
  onChangeKeyword: (v: string) => void;
  onResetFilters: () => void;
  onNavigate: (
    menu: ScmHqMenuKey,
    opts?: { statusFilter?: string; focusPoNo?: string | null }
  ) => void;
  mapStatusToTab: (s: ScmPoStatus) => string;
}) {
  return (
    <div className="space-y-3">
      <div className="scm-panel p-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <ScmField label="조회 시작일">
            <input
              type="date"
              value={fromDt}
              onChange={(e) => onChangeFromDt(e.target.value)}
              className="scm-input w-[136px]"
            />
          </ScmField>
          <ScmField label="조회 종료일">
            <input
              type="date"
              value={toDt}
              onChange={(e) => onChangeToDt(e.target.value)}
              className="scm-input w-[136px]"
            />
          </ScmField>
          <ScmField label="발주처">
            <select
              value={orgFilter}
              onChange={(e) => onChangeOrgFilter(e.target.value)}
              className="scm-select w-[170px]"
            >
              <option value="ALL">전체 발주처</option>
              {data.orgs.map((o) => (
                <option key={o.orgCd} value={o.orgCd}>
                  [{o.orgType}] {o.orgNm}
                </option>
              ))}
            </select>
          </ScmField>
          <ScmField label="공급업체">
            <select
              value={vendorFilter}
              onChange={(e) => onChangeVendorFilter(e.target.value)}
              className="scm-select w-[180px]"
            >
              <option value="ALL">전체 공급업체</option>
              {data.vendors.map((v) => (
                <option key={v.vendorCd} value={v.vendorCd}>
                  {v.vendorNm}
                </option>
              ))}
            </select>
          </ScmField>
          <ScmField label="발주번호·품목 검색">
            <input
              type="text"
              value={keyword}
              onChange={(e) => onChangeKeyword(e.target.value)}
              placeholder="발주번호, 품목명"
              className="scm-input w-[170px]"
            />
          </ScmField>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onResetFilters} className="scm-btn">
            초기화
          </button>
          <button
            type="button"
            onClick={() =>
              onNavigate("B02_APPROVAL", { statusFilter: "REQ", focusPoNo: null })
            }
            className="scm-btn scm-btn-primary"
          >
            발주 승인 관리 ({stats.reqCnt})
          </button>
        </div>
      </div>

      {/* 상태 요약 카드 5개 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() =>
            onNavigate("B02_APPROVAL", { statusFilter: "REQ", focusPoNo: null })
          }
          className="scm-panel p-3 text-left hover:bg-amber-50/70 transition-colors border-l-4 border-l-amber-600"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 whitespace-nowrap">
              승인대기
            </span>
            <span
              className={`px-1.5 py-0.5 text-[11px] font-bold rounded whitespace-nowrap flex-shrink-0 ${
                stats.reqDelayCnt > 0
                  ? "bg-red-600 text-white"
                  : "bg-amber-100 text-amber-900 border border-amber-400"
              }`}
            >
              지연 {stats.reqDelayCnt}건
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-slate-900 whitespace-nowrap">
              {fmtNum(stats.reqCnt)}건
            </span>
            <span className="text-[11px] font-bold text-blue-700 whitespace-nowrap">
              승인 이동 →
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onNavigate("B02_APPROVAL", { statusFilter: "SENT_NODLV", focusPoNo: null })
          }
          className={`scm-panel p-3 text-left transition-colors border-l-4 ${
            stats.nodlvCnt > 0
              ? "border-l-red-600 bg-red-50/60 hover:bg-red-100/60"
              : "border-l-sky-600 hover:bg-sky-50/70"
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-700 whitespace-nowrap">
              업체 확인대기
            </span>
            {stats.nodlvCnt > 0 ? (
              <span className="px-1.5 py-0.5 text-[11px] font-bold rounded bg-red-600 text-white whitespace-nowrap">
                납품불가 {stats.nodlvCnt}
              </span>
            ) : null}
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-slate-900 whitespace-nowrap">
              {fmtNum(stats.sentNodlvCnt)}건
            </span>
            <span className="text-[11px] font-bold text-slate-700 whitespace-nowrap">
              지연 {stats.sentDelayCnt} · 불가 {stats.nodlvCnt}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onNavigate("B02_APPROVAL", { statusFilter: "ACK_PART", focusPoNo: null })
          }
          className="scm-panel p-3 text-left hover:bg-blue-50/70 transition-colors border-l-4 border-l-blue-600"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 whitespace-nowrap">
              입고대기
            </span>
            <span
              className={`px-1.5 py-0.5 text-[11px] font-bold rounded whitespace-nowrap flex-shrink-0 ${
                stats.ackDelayCnt > 0
                  ? "bg-red-600 text-white"
                  : "bg-blue-100 text-blue-900 border border-blue-400"
              }`}
            >
              지연 {stats.ackDelayCnt}건
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-slate-900 whitespace-nowrap">
              {fmtNum(stats.ackPartCnt)}건
            </span>
            <span className="text-[11px] font-bold text-blue-700 whitespace-nowrap">
              부분입고 {stats.partCnt}건
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onNavigate("B03_INBOUND_CHECK", { statusFilter: "RCV", focusPoNo: null })
          }
          className="scm-panel p-3 text-left hover:bg-emerald-50/70 transition-colors border-l-4 border-l-emerald-600"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 whitespace-nowrap">
              본사 확인대기
            </span>
            <span className="px-1.5 py-0.5 text-[11px] font-bold rounded bg-emerald-100 text-emerald-900 border border-emerald-500 whitespace-nowrap flex-shrink-0">
              RCV
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-slate-900 whitespace-nowrap">
              {fmtNum(stats.rcvCnt)}건
            </span>
            <span className="text-[11px] font-bold text-emerald-800 whitespace-nowrap">
              잔량마감 {stats.rcvCloseCnt}건 →
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onNavigate("B02_APPROVAL", { statusFilter: "REJ_CANCEL", focusPoNo: null })
          }
          className="scm-panel p-3 text-left hover:bg-slate-100 transition-colors border-l-4 border-l-slate-600"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 whitespace-nowrap">
              반려 · 취소
            </span>
            <span className="px-1.5 py-0.5 text-[11px] font-bold rounded bg-slate-200 text-slate-800 border border-slate-400 whitespace-nowrap flex-shrink-0">
              이력
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-slate-900 whitespace-nowrap">
              {fmtNum(stats.rejCancelCnt)}건
            </span>
            <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">
              반려 {stats.rejCnt} · 취소 {stats.cancelCnt}
            </span>
          </div>
        </button>
      </div>

      {/* 당월 발주금액 / 확정금액 요약 바 */}
      <div className="scm-subbar px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-5 text-xs">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="px-2 py-0.5 font-bold rounded bg-slate-800 text-white">
              당월 ({stats.curYm})
            </span>
            <span className="text-slate-700 font-bold">
              발주 {fmtNum(stats.monthPoCnt)}건
            </span>
          </div>
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-slate-600 font-bold">당월 발주금액(VAT 포함):</span>
            <span className="text-sm font-extrabold text-slate-900">
              {fmtKrw(stats.monthPoAmt)}
            </span>
          </div>
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-slate-600 font-bold">
              확정금액(입고 기준 · VAT 포함):
            </span>
            <span className="text-sm font-extrabold text-emerald-800">
              {fmtKrw(stats.monthConfAmt)}
            </span>
          </div>
          {stats.monthClaimAmt > 0 ? (
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="text-slate-600 font-bold">사후 반품차감액:</span>
              <span className="text-xs font-extrabold text-red-700">
                -{fmtKrw(stats.monthClaimAmt)}
              </span>
            </div>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => onNavigate("B06_SETTLEMENT")}
          className="scm-btn scm-btn-sm"
        >
          마감 · 정산 이동
        </button>
      </div>

      {/* 처리 필요 목록 그리드 */}
      <div className="scm-panel">
        <div className="px-3 py-2 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-extrabold text-slate-900 whitespace-nowrap">
              처리 필요 목록
            </h2>
            <span className="px-2 py-0.5 text-[11px] font-bold rounded bg-slate-800 text-white whitespace-nowrap">
              총 {fmtNum(stats.actionTargets.length)}건
            </span>
            {stats.nodlvCnt > 0 ? (
              <span className="px-2 py-0.5 text-[11px] font-bold rounded bg-red-600 text-white whitespace-nowrap">
                납품 불가 {stats.nodlvCnt}건 최상단 고정
              </span>
            ) : null}
          </div>
          <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">
            정렬: 납품 불가 최상단 → 지연 순 → 발주일 오래된 순
          </span>
        </div>

        <div className="scm-grid-wrap border-0 rounded-none">
          <table className="scm-grid">
            <thead>
              <tr>
                <th className="w-[80px]">조치</th>
                <th>발주번호</th>
                <th>진행상태</th>
                <th>발주일</th>
                <th>입고희망일</th>
                <th>발주처</th>
                <th>공급업체</th>
                <th>전송방식</th>
                <th>품목 요약</th>
                <th className="text-right">발주금액(VAT포함)</th>
                <th>사유 · 비고</th>
              </tr>
            </thead>
            <tbody>
              {stats.actionTargets.length === 0 ? (
                <tr className="scm-row">
                  <td colSpan={11} className="text-center text-slate-500 py-6">
                    처리 필요 대상 발주가 없습니다.
                  </td>
                </tr>
              ) : (
                stats.actionTargets.map((po) => {
                  const isNodlv = po.status === "NODLV";
                  const isRcv = po.status === "RCV";
                  const isAction = po.status === "REQ" || po.status === "NODLV";
                  const portal = hqPortalBadgeInfo(po.vendorPortalType);

                  const handleJump = () => {
                    if (isRcv) {
                      onNavigate("B03_INBOUND_CHECK", {
                        statusFilter: "RCV",
                        focusPoNo: po.poNo,
                      });
                    } else {
                      onNavigate("B02_APPROVAL", {
                        statusFilter: mapStatusToTab(po.status),
                        focusPoNo: po.poNo,
                      });
                    }
                  };

                  return (
                    <tr
                      key={po.poNo}
                      className={`scm-row ${isNodlv ? "scm-row-alert font-bold" : ""}`}
                    >
                      <td>
                        <button
                          type="button"
                          onClick={handleJump}
                          className={`scm-btn scm-btn-sm ${
                            isNodlv
                              ? "scm-btn-danger"
                              : isAction
                              ? "scm-btn-primary"
                              : isRcv
                              ? "scm-btn-success"
                              : ""
                          }`}
                        >
                          {isAction ? "처리" : isRcv ? "확인" : "보기"}
                        </button>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={handleJump}
                          className="font-bold text-blue-800 hover:underline whitespace-nowrap"
                        >
                          {po.poNo}
                        </button>
                      </td>
                      <td>
                        <ScmStatusBadge
                          status={po.status}
                          closeYn={po.closeYn}
                          delayLabel={po.delayLabel}
                        />
                      </td>
                      <td>{po.poDt}</td>
                      <td>{po.dueDt}</td>
                      <td>
                        {po.orgNm}{" "}
                        <span className="text-[11px] text-slate-500">({po.brand})</span>
                      </td>
                      <td className="font-bold">{po.vendorNm}</td>
                      <td>
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 text-[11px] font-bold border rounded whitespace-nowrap ${portal.cls}`}
                        >
                          {portal.label}
                        </span>
                      </td>
                      <td>{po.repItemNm}</td>
                      <td className="text-right font-bold">{fmtKrw(po.poAmt)}</td>
                      <td>
                        {isNodlv ? (
                          <span className="text-red-800 font-bold">
                            사유: {po.nodlvReason || "납품 불가"}
                          </span>
                        ) : po.minOk === "미달" ? (
                          <span className="text-amber-800 font-bold">
                            최소발주 미달 (기준 {fmtKrw(po.vendorMinAmt)})
                          </span>
                        ) : po.closeYn === "Y" ? (
                          <span className="text-emerald-800 font-bold">
                            잔량 마감: {po.closeReason || "-"}
                          </span>
                        ) : (
                          <span className="text-slate-600">{po.memo || "-"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="scm-audit-bar">
        <div className="flex flex-wrap items-center gap-3">
          <span>처리 대상 {fmtNum(stats.actionTargets.length)}건</span>
          <span className="text-slate-400">|</span>
          <span className="text-red-700">납품 불가 {stats.nodlvCnt}건</span>
          <span className="text-slate-400">|</span>
          <span className="text-amber-800">승인대기 {stats.reqCnt}건</span>
          <span className="text-slate-400">|</span>
          <span className="text-emerald-800">본사 확인대기 {stats.rcvCnt}건</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onNavigate("B03_INBOUND_CHECK", { statusFilter: "RCV", focusPoNo: null })
            }
            className="scm-btn scm-btn-success"
          >
            입고 현황 확인 ({stats.rcvCnt})
          </button>
          <button
            type="button"
            onClick={() =>
              onNavigate("B02_APPROVAL", { statusFilter: "REQ", focusPoNo: null })
            }
            className="scm-btn scm-btn-primary"
          >
            발주 승인 관리 ({stats.reqCnt})
          </button>
        </div>
      </div>
    </div>
  );
}

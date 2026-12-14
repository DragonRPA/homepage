"use client";

import React from "react";
import {
  SCM_STATUS_LABELS,
  type ScmBootstrapPayload,
  type ScmPoHeader,
  type ScmVendor,
  type ScmVendorPortalType,
} from "@/lib/scmDemoTypes";
import { checkShipDayMatch, fmtKrw, fmtNum } from "@/lib/scmClientApi";
import { ScmField } from "@/app/scm/components/shared/ScmSharedUi";

export function hqPortalBadgeInfo(portalType: ScmVendorPortalType): {
  label: string;
  cls: string;
} {
  switch (portalType) {
    case "RPA_PORTAL":
      return {
        label: "외부몰 RPA",
        cls: "bg-indigo-100 text-indigo-900 border-indigo-500",
      };
    case "PHONE_MANUAL":
      return {
        label: "유선·대리접수",
        cls: "bg-amber-100 text-amber-900 border-amber-500",
      };
    case "ALIMTALK":
    default:
      return {
        label: "알림톡",
        cls: "bg-sky-100 text-sky-900 border-sky-500",
      };
  }
}

export interface AltVendorCandidate {
  vendor: ScmVendor;
  matchedLineCnt: number;
  totalLineCnt: number;
  bestRank: number | null;
  estSupplyAmt: number;
  estVatAmt: number;
  estTotalAmt: number;
  diffAmt: number;
  minMet: boolean;
}

export function HqBatchRejectModal({
  open,
  targets,
  pos,
  reason,
  busy,
  onChangeReason,
  onExcludeTarget,
  onClose,
  onSubmit,
}: {
  open: boolean;
  targets: string[];
  pos: ScmPoHeader[];
  reason: string;
  busy: boolean;
  onChangeReason: (v: string) => void;
  onExcludeTarget: (poNo: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 scm-no-print">
      <div className="scm-panel w-full max-w-2xl p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-300 pb-2">
          <h3 className="text-sm font-extrabold text-slate-900 whitespace-nowrap">
            선택 발주 일괄 반려 ({targets.length}건)
          </h3>
          <button type="button" onClick={onClose} className="scm-btn scm-btn-sm">
            닫기
          </button>
        </div>

        <div className="scm-grid-wrap max-h-[260px] overflow-y-auto">
          <table className="scm-grid">
            <thead>
              <tr>
                <th className="w-[74px]">제외</th>
                <th>발주번호</th>
                <th>발주처</th>
                <th>공급업체</th>
                <th>대표품목</th>
                <th className="text-right">발주금액</th>
              </tr>
            </thead>
            <tbody>
              {targets.length === 0 ? (
                <tr className="scm-row">
                  <td colSpan={6} className="text-center text-slate-500">
                    선택된 반려 대상이 없습니다.
                  </td>
                </tr>
              ) : (
                targets.map((no) => {
                  const p = pos.find((x) => x.poNo === no);
                  if (!p) return null;
                  return (
                    <tr key={no} className="scm-row">
                      <td>
                        <button
                          type="button"
                          onClick={() => onExcludeTarget(no)}
                          className="scm-btn scm-btn-sm"
                        >
                          ✕ 제외
                        </button>
                      </td>
                      <td className="font-bold">{p.poNo}</td>
                      <td>{p.orgNm}</td>
                      <td>{p.vendorNm}</td>
                      <td>{p.repItemNm}</td>
                      <td className="text-right font-bold">{fmtKrw(p.poAmt)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <ScmField label="일괄 반려 사유" required>
          <input
            type="text"
            value={reason}
            onChange={(e) => onChangeReason(e.target.value)}
            placeholder="반려 사유 입력"
            className="scm-input w-full"
          />
        </ScmField>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="scm-btn">
            취소
          </button>
          <button
            type="button"
            disabled={busy || targets.length === 0}
            onClick={onSubmit}
            className="scm-btn scm-btn-danger"
          >
            반려 확정 ({targets.length}건)
          </button>
        </div>
      </div>
    </div>
  );
}

export function HqPoPrintPreviewModal({
  po,
  onClose,
}: {
  po: ScmPoHeader | null;
  onClose: () => void;
}) {
  if (!po) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="scm-panel scm-print-sheet w-full max-w-3xl max-h-[90vh] overflow-y-auto p-5 space-y-4 bg-white">
        <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900 whitespace-nowrap">
              식자재 구매 발주서 (PURCHASE ORDER)
            </h3>
            <div className="text-xs text-slate-600 font-bold mt-0.5">
              발주번호: {po.poNo} | 발주일: {po.poDt} | 납품희망일: {po.dueDt}
            </div>
          </div>
          <div className="flex items-center gap-2 scm-no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="scm-btn scm-btn-primary"
            >
              인쇄
            </button>
            <button type="button" onClick={onClose} className="scm-btn">
              닫기
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="border border-slate-400 p-3 space-y-1">
            <div className="font-extrabold text-slate-900 border-b border-slate-300 pb-1">
              공급받는자 (발주처)
            </div>
            <div>
              조직명: {po.orgNm} ({po.brand})
            </div>
            <div>
              발주담당: {po.reqUserNm} ({po.reqUserMobileMasked})
            </div>
            <div>납품장소: {po.shipAddr}</div>
          </div>
          <div className="border border-slate-400 p-3 space-y-1">
            <div className="font-extrabold text-slate-900 border-b border-slate-300 pb-1">
              공급자 (공급업체)
            </div>
            <div>
              업체명: {po.vendorNm} ({po.vendorCd})
            </div>
            <div>
              담당자: {po.vendorContactNm} ({po.vendorMobileMasked})
            </div>
            <div>
              배송요일: {po.vendorShipDays} | 전송방식:{" "}
              {hqPortalBadgeInfo(po.vendorPortalType).label}
            </div>
          </div>
        </div>

        <div className="scm-grid-wrap">
          <table className="scm-grid">
            <thead>
              <tr>
                <th>No</th>
                <th>품목코드</th>
                <th>품목명</th>
                <th>규격</th>
                <th>단위</th>
                <th>과세</th>
                <th className="text-right">수량</th>
                <th className="text-right">단가</th>
                <th className="text-right">공급가액</th>
                <th className="text-right">부가세</th>
                <th className="text-right">합계금액</th>
              </tr>
            </thead>
            <tbody>
              {po.lines.map((l) => (
                <tr key={l.lineNo} className="scm-row">
                  <td>{l.lineNo}</td>
                  <td className="font-mono">{l.itemCd}</td>
                  <td className="font-bold">{l.itemNm}</td>
                  <td>{l.spec}</td>
                  <td>{l.unit}</td>
                  <td>{l.taxType === "TAX" ? "과세" : "면세"}</td>
                  <td className="text-right font-bold">{fmtNum(l.qty)}</td>
                  <td className="text-right">{fmtKrw(l.unitPrice)}</td>
                  <td className="text-right">{fmtKrw(l.supplyAmt)}</td>
                  <td className="text-right">{fmtKrw(l.vatAmt)}</td>
                  <td className="text-right font-bold">{fmtKrw(l.amt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="scm-audit-bar">
          <span>요청사항: {po.memo || "없음"}</span>
          <div className="flex flex-wrap items-center gap-3">
            <span>공급가액 {fmtKrw(po.poSupplyAmt)}</span>
            <span>+ 부가세 {fmtKrw(po.poVatAmt)}</span>
            <span className="text-blue-900 text-sm">
              = 합계 {fmtKrw(po.poAmt)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function HqProxyAckModal({
  po,
  promisedDt,
  note,
  busy,
  onChangePromisedDt,
  onChangeNote,
  onClose,
  onSubmit,
}: {
  po: ScmPoHeader | null;
  promisedDt: string;
  note: string;
  busy: boolean;
  onChangePromisedDt: (v: string) => void;
  onChangeNote: (v: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  if (!po) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 scm-no-print">
      <div className="scm-panel w-full max-w-md p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-300 pb-2">
          <h3 className="text-sm font-extrabold text-slate-900 whitespace-nowrap">
            본사 대리접수 처리 ({po.poNo})
          </h3>
          <button type="button" onClick={onClose} className="scm-btn scm-btn-sm">
            닫기
          </button>
        </div>
        <div className="text-xs text-slate-700 space-y-1">
          <div>
            공급업체: <strong>{po.vendorNm}</strong> (
            {hqPortalBadgeInfo(po.vendorPortalType).label})
          </div>
          <div>
            발주처: {po.orgNm} | 발주금액: <strong>{fmtKrw(po.poAmt)}</strong>
          </div>
        </div>
        <ScmField label="약속 납품예정일" required>
          <input
            type="date"
            value={promisedDt}
            onChange={(e) => onChangePromisedDt(e.target.value)}
            className="scm-input w-full"
          />
        </ScmField>
        <ScmField label="대리접수 확인 메모" required>
          <input
            type="text"
            value={note}
            onChange={(e) => onChangeNote(e.target.value)}
            placeholder="유선 확인 담당자 및 납품 확약 내용"
            className="scm-input w-full"
          />
        </ScmField>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="scm-btn">
            취소
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onSubmit}
            className="scm-btn scm-btn-primary"
          >
            대리접수 확정
          </button>
        </div>
      </div>
    </div>
  );
}

export function HqCancelPoModal({
  po,
  reason,
  busy,
  onChangeReason,
  onClose,
  onSubmit,
}: {
  po: ScmPoHeader | null;
  reason: string;
  busy: boolean;
  onChangeReason: (v: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  if (!po) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 scm-no-print">
      <div className="scm-panel w-full max-w-md p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-300 pb-2">
          <h3 className="text-sm font-extrabold text-red-800 whitespace-nowrap">
            발주 취소 ({po.poNo})
          </h3>
          <button type="button" onClick={onClose} className="scm-btn scm-btn-sm">
            닫기
          </button>
        </div>
        <div className="text-xs text-slate-700 space-y-1">
          <div>
            발주처: <strong>{po.orgNm}</strong> | 공급업체:{" "}
            <strong>{po.vendorNm}</strong>
          </div>
          <div>
            현재상태: {SCM_STATUS_LABELS[po.status]} | 발주금액:{" "}
            <strong>{fmtKrw(po.poAmt)}</strong>
          </div>
        </div>
        <ScmField label="발주 취소 사유" required>
          <input
            type="text"
            value={reason}
            onChange={(e) => onChangeReason(e.target.value)}
            placeholder="취소 사유 입력"
            className="scm-input w-full"
          />
        </ScmField>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="scm-btn">
            닫기
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onSubmit}
            className="scm-btn scm-btn-danger"
          >
            발주 취소 확정
          </button>
        </div>
      </div>
    </div>
  );
}

export function HqReorderAltVendorModal({
  po,
  candidates,
  selectedVendorCd,
  dueDt,
  reason,
  busy,
  data,
  onSelectVendor,
  onChangeDueDt,
  onChangeReason,
  onClose,
  onSubmit,
}: {
  po: ScmPoHeader | null;
  candidates: AltVendorCandidate[];
  selectedVendorCd: string;
  dueDt: string;
  reason: string;
  busy: boolean;
  data: ScmBootstrapPayload;
  onSelectVendor: (v: string) => void;
  onChangeDueDt: (v: string) => void;
  onChangeReason: (v: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  if (!po) return null;
  void data;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 scm-no-print">
      <div className="scm-panel w-full max-w-3xl max-h-[92vh] overflow-y-auto p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-300 pb-2">
          <h3 className="text-sm font-extrabold text-slate-900 whitespace-nowrap">
            다른 업체로 재발주 — 원 발주 {po.poNo}
          </h3>
          <button type="button" onClick={onClose} className="scm-btn scm-btn-sm">
            닫기
          </button>
        </div>

        <div className="scm-subbar p-3 text-xs space-y-1 border-red-400 bg-red-50/70">
          <div className="font-extrabold text-red-900">
            A. 원 발주 요약 (재발주 실행 시 원 발주는 취소(CANCEL)로 전환되고 대체 발주가 즉시 전송됩니다)
          </div>
          <div className="flex flex-wrap items-center gap-4 text-slate-900">
            <span>
              발주처: <strong>{po.orgNm}</strong>
            </span>
            <span>
              기존 공급업체: <strong>{po.vendorNm}</strong>
            </span>
            <span>
              원 발주금액(VAT포함): <strong>{fmtKrw(po.poAmt)}</strong>
            </span>
          </div>
          <div className="text-red-800 font-bold">
            납품 불가 사유: {po.nodlvReason || "-"}
          </div>
          <div className="text-slate-700">
            대상 품목:{" "}
            {po.lines
              .map(
                (l) =>
                  `${l.itemNm} (${fmtNum(l.qty)}${l.unit} × ${fmtKrw(l.unitPrice)})`
              )
              .join(", ")}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-extrabold text-slate-900">
            B. 후순위 대체 공급업체 선택 (단가 · 배송요일 · 원 발주 대비 차액)
          </div>
          <div className="scm-grid-wrap">
            <table className="scm-grid">
              <thead>
                <tr>
                  <th className="w-[44px] text-center">선택</th>
                  <th>순위</th>
                  <th>대체 공급업체</th>
                  <th>전송방식</th>
                  <th>배송요일</th>
                  <th>품목매핑</th>
                  <th className="text-right">재발주 예상금액</th>
                  <th className="text-right">원 발주 대비 차액</th>
                  <th>최소발주</th>
                </tr>
              </thead>
              <tbody>
                {candidates.length === 0 ? (
                  <tr className="scm-row">
                    <td colSpan={9} className="text-center text-slate-500 py-5">
                      해당 품목에 매핑된 대체 공급업체가 없습니다. 공급업체 순위 메뉴에서 후순위 업체를 등록해 주십시오.
                    </td>
                  </tr>
                ) : (
                  candidates.map((cand) => {
                    const checked = selectedVendorCd === cand.vendor.vendorCd;
                    const shipMatch = checkShipDayMatch(
                      dueDt,
                      cand.vendor.shipDays
                    );
                    const portal = hqPortalBadgeInfo(cand.vendor.portalType);
                    return (
                      <tr
                        key={cand.vendor.vendorCd}
                        onClick={() => onSelectVendor(cand.vendor.vendorCd)}
                        className={`scm-row cursor-pointer ${
                          checked ? "scm-row-active" : ""
                        }`}
                      >
                        <td className="text-center">
                          <input
                            type="radio"
                            name="altVendor"
                            checked={checked}
                            onChange={() => onSelectVendor(cand.vendor.vendorCd)}
                          />
                        </td>
                        <td className="font-bold">
                          {cand.bestRank ? `${cand.bestRank}순위` : "-"}
                        </td>
                        <td className="font-bold">{cand.vendor.vendorNm}</td>
                        <td>
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-bold border rounded ${portal.cls}`}
                          >
                            {portal.label}
                          </span>
                        </td>
                        <td>
                          <span>{cand.vendor.shipDays}</span>
                          {dueDt && !shipMatch.matched ? (
                            <span className="ml-1 text-[10px] font-bold text-red-700">
                              ({shipMatch.dayName}요일 외)
                            </span>
                          ) : null}
                        </td>
                        <td>
                          {cand.matchedLineCnt} / {cand.totalLineCnt}건
                        </td>
                        <td className="text-right font-extrabold">
                          {fmtKrw(cand.estTotalAmt)}
                        </td>
                        <td
                          className={`text-right font-extrabold ${
                            cand.diffAmt > 0
                              ? "text-red-700"
                              : cand.diffAmt < 0
                              ? "text-emerald-800"
                              : "text-slate-700"
                          }`}
                        >
                          {cand.diffAmt > 0
                            ? `+${fmtKrw(cand.diffAmt)}`
                            : cand.diffAmt < 0
                            ? `-${fmtKrw(Math.abs(cand.diffAmt))}`
                            : "₩0 (동일)"}
                        </td>
                        <td>
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-bold border rounded ${
                              cand.minMet
                                ? "bg-emerald-100 text-emerald-900 border-emerald-500"
                                : "bg-amber-100 text-amber-900 border-amber-500"
                            }`}
                          >
                            {cand.minMet
                              ? "충족"
                              : `미달(${fmtKrw(cand.vendor.minAmt)})`}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <ScmField label="변경 입고희망일" required>
            <input
              type="date"
              value={dueDt}
              onChange={(e) => onChangeDueDt(e.target.value)}
              className="scm-input w-full"
            />
          </ScmField>
          <ScmField label="재발주 사유" required className="sm:col-span-2">
            <input
              type="text"
              value={reason}
              onChange={(e) => onChangeReason(e.target.value)}
              placeholder="후순위 공급업체 재발주 사유 입력"
              className="scm-input w-full"
            />
          </ScmField>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="scm-btn">
            취소
          </button>
          <button
            type="button"
            disabled={busy || !selectedVendorCd}
            onClick={onSubmit}
            className="scm-btn scm-btn-primary"
          >
            대체 업체 재발주 실행
          </button>
        </div>
      </div>
    </div>
  );
}

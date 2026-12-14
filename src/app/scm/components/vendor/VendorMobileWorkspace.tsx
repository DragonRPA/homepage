"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type {
  ScmBootstrapPayload,
  ScmPoHeader,
} from "@/lib/scmDemoTypes";
import {
  fmtKrw,
  fmtNum,
  type ScmActionResult,
} from "@/lib/scmClientApi";
import { ScmField } from "../shared/ScmSharedUi";

export interface VendorMobileWorkspaceProps {
  data: ScmBootstrapPayload;
  focusPoNo: string | null;
  tokenBoundVendorCd: string | null;
  busy: boolean;
  onSelectVendorUser: (userId: string) => void;
  onAction: (
    action: string,
    body?: Record<string, unknown>
  ) => Promise<ScmActionResult>;
  onShowError: (msg: string) => void;
}

type VendorStatusFilter = "ALL" | "WAIT" | "CONFIRMED";
type NodlvCategory = "품절" | "수급 불가" | "배송 불가" | "기타";

const VENDOR_VISIBLE_STATUSES = new Set([
  "SENT",
  "NODLV",
  "ACK",
  "PART",
  "RCV",
  "DONE",
]);

function addDaysIso(isoDate: string, diffDays: number): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2] + diffDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function VendorMobileWorkspace({
  data,
  focusPoNo,
  tokenBoundVendorCd,
  busy,
  onSelectVendorUser,
  onAction,
  onShowError,
}: VendorMobileWorkspaceProps) {
  const vendorPersonas = useMemo(
    () => data.personas.filter((u) => u.roleCd === "R06" && u.useYn === "Y"),
    [data.personas]
  );

  const activeVendorCd = useMemo(() => {
    if (tokenBoundVendorCd) return tokenBoundVendorCd;
    if (data.activeUser.roleCd === "R06") return data.activeUser.orgCd;
    if (focusPoNo) {
      const matched = data.pos.find((p) => p.poNo === focusPoNo);
      if (matched) return matched.vendorCd;
    }
    return vendorPersonas[0]?.orgCd || data.vendors[0]?.vendorCd || "";
  }, [
    tokenBoundVendorCd,
    data.activeUser,
    focusPoNo,
     data.pos,
    vendorPersonas,
    data.vendors,
  ]);

  const currentVendor = useMemo(
    () => data.vendors.find((v) => v.vendorCd === activeVendorCd) || null,
    [data.vendors, activeVendorCd]
  );

  const currentVendorPersona = useMemo(
    () =>
      vendorPersonas.find((u) => u.orgCd === activeVendorCd) ||
      (data.activeUser.roleCd === "R06" ? data.activeUser : null),
    [vendorPersonas, activeVendorCd, data.activeUser]
  );

  const [frameMode, setFrameMode] = useState<"MOBILE" | "FULL">("MOBILE");
  const [statusFilter, setStatusFilter] = useState<VendorStatusFilter>("ALL");
  const [fromDt, setFromDt] = useState(() =>
    addDaysIso(data.currentDateKst, -30)
  );
  const [toDt, setToDt] = useState(() => addDaysIso(data.currentDateKst, 14));
  const [expandedPoNo, setExpandedPoNo] = useState<string | null>(focusPoNo);

  // 납품 불가 회신 모달 상태
  const [nodlvModalPo, setNodlvModalPo] = useState<ScmPoHeader | null>(null);
  const [nodlvCategory, setNodlvCategory] = useState<NodlvCategory>("품절");
  const [nodlvMemo, setNodlvMemo] = useState("");

  // 조건변경 회신 모달 상태
  const [condModalPo, setCondModalPo] = useState<ScmPoHeader | null>(null);
  const [condPromisedDt, setCondPromisedDt] = useState("");
  const [condAvailQtys, setCondAvailQtys] = useState<Record<number, number>>(
    {}
  );
  const [condMemo, setCondMemo] = useState("");

  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // 해당 협력업체에 전송된 전체 발주서 목록
  const vendorAllPos = useMemo(() => {
    return data.pos
      .filter(
        (po) =>
          po.vendorCd === activeVendorCd &&
          VENDOR_VISIBLE_STATUSES.has(po.status)
      )
      .sort((a, b) => {
        const aWait = a.status === "SENT" ? 0 : 1;
        const bWait = b.status === "SENT" ? 0 : 1;
        if (aWait !== bWait) return aWait - bWait;
        if (a.poDt !== b.poDt) return b.poDt.localeCompare(a.poDt);
        return b.poNo.localeCompare(a.poNo);
      });
  }, [data.pos, activeVendorCd]);

  const unconfirmedPos = useMemo(
    () => vendorAllPos.filter((po) => po.status === "SENT"),
    [vendorAllPos]
  );

  const filteredPos = useMemo(() => {
    return vendorAllPos.filter((po) => {
      if (statusFilter === "WAIT" && po.status !== "SENT") return false;
      if (statusFilter === "CONFIRMED" && po.status === "SENT") return false;
      if (fromDt && po.poDt < fromDt) return false;
      if (toDt && po.poDt > toDt) return false;
      return true;
    });
  }, [vendorAllPos, statusFilter, fromDt, toDt]);

  const scrollToPo = (targetPoNo: string) => {
    window.setTimeout(() => {
      const el = rowRefs.current[targetPoNo];
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 80);
  };

  useEffect(() => {
    if (focusPoNo) {
      setExpandedPoNo(focusPoNo);
      scrollToPo(focusPoNo);
    }
  }, [focusPoNo]);

  // 협력업체 변경 시 첫 미확인 건 자동 오픈 보조
  useEffect(() => {
    if (focusPoNo && vendorAllPos.some((p) => p.poNo === focusPoNo)) {
      return;
    }
    if (
      expandedPoNo &&
      vendorAllPos.some((p) => p.poNo === expandedPoNo)
    ) {
      return;
    }
    const firstSent = vendorAllPos.find((p) => p.status === "SENT");
    setExpandedPoNo(firstSent ? firstSent.poNo : vendorAllPos[0]?.poNo || null);
  }, [activeVendorCd, vendorAllPos, focusPoNo, expandedPoNo]);

  const advanceToNextUnconfirmed = (
    justProcessedPoNo: string,
    nextPayload?: ScmBootstrapPayload
  ) => {
    const sourcePos = nextPayload ? nextPayload.pos : data.pos;
    const remainSent = sourcePos
      .filter(
        (p) =>
          p.vendorCd === activeVendorCd &&
          p.status === "SENT" &&
          p.poNo !== justProcessedPoNo
      )
      .sort((a, b) => {
        if (a.poDt !== b.poDt) return b.poDt.localeCompare(a.poDt);
        return b.poNo.localeCompare(a.poNo);
      });

    if (remainSent.length > 0) {
      const nextPoNo = remainSent[0].poNo;
      setExpandedPoNo(nextPoNo);
      scrollToPo(nextPoNo);
    } else {
      setExpandedPoNo(justProcessedPoNo);
    }
  };

  const handleDirectConfirm = async (po: ScmPoHeader) => {
    const res = await onAction("VENDOR_CONFIRM_PO", {
      poNo: po.poNo,
      vendorToken: po.vendorToken,
      conditionalYn: "N",
    });
    if (!res.ok) {
      onShowError(res.error || "발주 확인 처리에 실패했습니다.");
      return;
    }
    advanceToNextUnconfirmed(po.poNo, res.payload);
  };

  const openNodlvModal = (po: ScmPoHeader) => {
    setNodlvModalPo(po);
    setNodlvCategory("품절");
    setNodlvMemo("");
  };

  const handleSubmitNodlv = async () => {
    if (!nodlvModalPo) return;
    const trimmed = nodlvMemo.trim();
    if (!trimmed) {
      onShowError("납품 불가 상세 사유를 입력해주세요.");
      return;
    }
    const targetPoNo = nodlvModalPo.poNo;
    const res = await onAction("VENDOR_NODLV_PO", {
      poNo: targetPoNo,
      vendorToken: nodlvModalPo.vendorToken,
      reasonCategory: nodlvCategory,
      reasonMemo: trimmed,
      memo: trimmed,
    });
    if (!res.ok) {
      onShowError(res.error || "납품 불가 회신 저장에 실패했습니다.");
      return;
    }
    setNodlvModalPo(null);
    advanceToNextUnconfirmed(targetPoNo, res.payload);
  };

  const openCondModal = (po: ScmPoHeader) => {
    const initMap: Record<number, number> = {};
    for (const ln of po.lines) {
      initMap[ln.lineNo] =
        ln.vendorAvailQty !== null ? ln.vendorAvailQty : ln.qty;
    }
    setCondModalPo(po);
    setCondPromisedDt(po.promisedDt || po.dueDt);
    setCondAvailQtys(initMap);
    setCondMemo(po.vendorReplyNote || "");
  };

  const handleSubmitConditional = async () => {
    if (!condModalPo) return;
    if (!condPromisedDt) {
      onShowError("납품 가능일을 선택해주세요.");
      return;
    }
    const note = condMemo.trim();
    if (!note) {
      onShowError("조건변경 회신 메모를 입력해주세요.");
      return;
    }
    const linePayload = condModalPo.lines.map((ln) => {
      const avail = Math.max(
        0,
        Math.trunc(Number(condAvailQtys[ln.lineNo] ?? ln.qty))
      );
      return {
        lineNo: ln.lineNo,
        itemCd: ln.itemCd,
        vendorAvailQty: avail,
        availQty: avail,
      };
    });
    const targetPoNo = condModalPo.poNo;
    const res = await onAction("VENDOR_CONFIRM_PO", {
      poNo: targetPoNo,
      vendorToken: condModalPo.vendorToken,
      conditionalYn: "Y",
      promisedDt: condPromisedDt,
      replyNote: note,
      vendorReplyNote: note,
      lineAvailQtys: linePayload,
      lines: linePayload,
    });
    if (!res.ok) {
      onShowError(res.error || "조건변경 회신 저장에 실패했습니다.");
      return;
    }
    setCondModalPo(null);
    advanceToNextUnconfirmed(targetPoNo, res.payload);
  };

  const renderVendorStatusTag = (po: ScmPoHeader) => {
    if (po.status === "SENT") {
      return (
        <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-bold border rounded bg-red-600 text-white border-red-700 whitespace-nowrap flex-shrink-0">
          확인대기
        </span>
      );
    }
    if (po.status === "NODLV") {
      return (
        <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-bold border rounded bg-red-100 text-red-900 border-red-600 whitespace-nowrap flex-shrink-0">
          납품불가 회신
        </span>
      );
    }
    const hasCond =
      Boolean(po.promisedDt && po.promisedDt !== po.dueDt) ||
      po.lines.some(
        (l) => l.vendorAvailQty !== null && l.vendorAvailQty !== l.qty
      );
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap flex-shrink-0">
        <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-bold border rounded bg-emerald-100 text-emerald-900 border-emerald-600">
          확인완료
        </span>
        {hasCond ? (
          <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded bg-amber-100 text-amber-900 border-amber-500">
            조건변경
          </span>
        ) : null}
      </span>
    );
  };

  return (
    <div
      className={
        frameMode === "MOBILE"
          ? "max-w-2xl mx-auto w-full pb-10 space-y-2.5"
          : "w-full pb-10 space-y-2.5"
      }
    >
      {/* C-01 토큰 바인딩 / 협력업체 전환 헤더 */}
      <section className="scm-panel p-3 scm-no-print">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-300">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-bold rounded bg-slate-900 text-white whitespace-nowrap flex-shrink-0">
              외부 협력업체 포털
            </span>
            <h1 className="text-sm font-bold text-slate-900 whitespace-nowrap">
              {currentVendor?.vendorNm || "협력업체 미선택"}
            </h1>
            <span className="text-xs text-slate-600 whitespace-nowrap">
              담당: {currentVendorPersona?.userNm || currentVendor?.contactNm || "-"}
            </span>
            {tokenBoundVendorCd || focusPoNo ? (
              <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-bold border rounded bg-emerald-100 text-emerald-900 border-emerald-600 whitespace-nowrap flex-shrink-0">
                알림톡 보안 토큰 인증됨
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              onClick={() => setFrameMode("MOBILE")}
              className={`scm-btn scm-btn-sm ${
                frameMode === "MOBILE" ? "scm-btn-primary" : ""
              }`}
            >
              모바일 폭
            </button>
            <button
              type="button"
              onClick={() => setFrameMode("FULL")}
              className={`scm-btn scm-btn-sm ${
                frameMode === "FULL" ? "scm-btn-primary" : ""
              }`}
            >
              전체 폭
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
          <ScmField label="협력업체 전환">
            <select
              value={currentVendorPersona?.userId || ""}
              onChange={(e) => {
                if (e.target.value) onSelectVendorUser(e.target.value);
              }}
              className="scm-select w-full"
            >
              {vendorPersonas.map((vp) => (
                <option key={vp.userId} value={vp.userId}>
                  {vp.orgNm} · {vp.userNm} ({vp.deptTitle})
                </option>
              ))}
            </select>
          </ScmField>
          <div className="scm-subbar px-2.5 py-1.5 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="whitespace-nowrap">
              배송요일: <strong>{currentVendor?.shipDays || "-"}</strong>
            </span>
            <span className="whitespace-nowrap">
              최소발주: <strong>{fmtKrw(currentVendor?.minAmt || 0)}</strong>
            </span>
          </div>
        </div>
      </section>

      {/* 상단 고정 미확인 건수 배너 (sticky top-0 z-10) */}
      <div className="sticky top-0 z-10 scm-no-print">
        {unconfirmedPos.length > 0 ? (
          <div className="px-3.5 py-2.5 rounded border-2 border-red-700 bg-red-600 text-white text-xs font-bold flex flex-wrap items-center justify-between gap-2">
            <span>
              ⚠ 확인하지 않은 발주서 {unconfirmedPos.length}건 — 행을 열어 [발주 확인]을 눌러주세요
            </span>
            <button
              type="button"
              onClick={() => {
                const target = unconfirmedPos[0].poNo;
                setStatusFilter("ALL");
                setExpandedPoNo(target);
                scrollToPo(target);
              }}
              className="scm-btn scm-btn-sm bg-white text-red-800 border-white hover:bg-red-50"
            >
              첫 미확인 열기
            </button>
          </div>
        ) : (
          <div className="px-3.5 py-2.5 rounded border border-emerald-700 bg-emerald-700 text-white text-xs font-bold">
            ✔ 모든 발주서를 확인했습니다 (확인대기 0건)
          </div>
        )}
      </div>

      {/* 필터 바 (헌장 3.4 상하 스택) */}
      <section className="scm-panel p-3 scm-no-print">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <ScmField label="확인 상태">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as VendorStatusFilter)
              }
              className="scm-select w-full"
            >
              <option value="ALL">전체 ({vendorAllPos.length}건)</option>
              <option value="WAIT">확인대기 ({unconfirmedPos.length}건)</option>
              <option value="CONFIRMED">
                확인완료 ({vendorAllPos.length - unconfirmedPos.length}건)
              </option>
            </select>
          </ScmField>
          <ScmField label="발주일 시작">
            <input
              type="date"
              value={fromDt}
              onChange={(e) => setFromDt(e.target.value)}
              className="scm-input w-full"
            />
          </ScmField>
          <ScmField label="발주일 종료">
            <input
              type="date"
              value={toDt}
              onChange={(e) => setToDt(e.target.value)}
              className="scm-input w-full"
            />
          </ScmField>
        </div>
      </section>

      {/* 발주서 아코디언 목록 (미확인 노란 강조 최상단 -> 확인완료 하단) */}
      <section className="space-y-2">
        {filteredPos.length === 0 ? (
          <div className="scm-panel p-8 text-center text-xs text-slate-600">
            조회 조건에 해당하는 수신 발주서가 없습니다.
          </div>
        ) : (
          filteredPos.map((po) => {
            const isExpanded = expandedPoNo === po.poNo;
            const isFocused = focusPoNo === po.poNo;
            const isWait = po.status === "SENT";

            return (
              <div
                key={po.poNo}
                ref={(el) => {
                  rowRefs.current[po.poNo] = el;
                }}
                className={`border rounded overflow-hidden ${
                  isFocused
                    ? "border-2 border-blue-700"
                    : isWait
                    ? "border-2 border-amber-500"
                    : "border-slate-400"
                } ${isWait ? "bg-amber-50" : "bg-white"}`}
              >
                {/* 요약 헤더 행 (클릭 시 단일 아코디언 펼침) */}
                <button
                  type="button"
                  onClick={() =>
                    setExpandedPoNo((prev) =>
                      prev === po.poNo ? null : po.poNo
                    )
                  }
                  className={`w-full text-left px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 transition-colors scm-no-print ${
                    isWait
                      ? "bg-amber-100/90 hover:bg-amber-200/70"
                      : "bg-slate-50 hover:bg-slate-100"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-bold text-slate-800 whitespace-nowrap flex-shrink-0">
                      {isExpanded ? "▼" : "▶"}
                    </span>
                    <span className="text-xs font-bold text-blue-900 whitespace-nowrap flex-shrink-0">
                      {po.poNo}
                    </span>
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {po.orgNm} · {po.repItemNm}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-[11px] text-slate-700 whitespace-nowrap">
                      납기 {po.dueDt}
                    </span>
                    <span className="text-xs font-bold text-slate-900 whitespace-nowrap">
                      {fmtKrw(po.poAmt)}
                    </span>
                    {renderVendorStatusTag(po)}
                  </div>
                </button>

                {/* 펼침 영역: 정식 발주서 (scm-print-sheet) — 확정금액 절대 비노출 */}
                {isExpanded ? (
                  <div className="p-3 sm:p-4 border-t border-slate-300 bg-white space-y-3">
                    <div className="scm-print-sheet border border-slate-400 rounded p-3 sm:p-4 bg-white space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b-2 border-slate-800">
                        <div>
                          <div className="text-[11px] font-bold text-slate-600">
                            식자재 구매 발주서
                          </div>
                          <h2 className="text-base font-bold text-slate-950">
                            발주번호: {po.poNo}
                          </h2>
                        </div>
                        <div className="text-right text-xs">
                          <div className="font-bold text-slate-900">
                            발주일자: {po.poDt}
                          </div>
                          <div className="text-slate-600">
                            수신처: {po.vendorNm}
                          </div>
                        </div>
                      </div>

                      {/* 발주 메타 테이블 */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs border border-slate-300 rounded p-2.5 bg-slate-50">
                        <div>
                          <span className="text-slate-500 font-bold mr-1.5">
                            발주처:
                          </span>
                          <span className="font-bold text-slate-900">
                            드래곤푸드 · {po.orgNm} ({po.brand})
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-bold mr-1.5">
                            입고예정일:
                          </span>
                          <span className="font-bold text-blue-900">
                            {po.dueDt}
                          </span>
                          {po.promisedDt && po.promisedDt !== po.dueDt ? (
                            <span className="ml-1.5 text-[11px] font-bold text-amber-800">
                              (회신 납품가능일: {po.promisedDt})
                            </span>
                          ) : null}
                        </div>
                        <div className="sm:col-span-2">
                          <span className="text-slate-500 font-bold mr-1.5">
                            배송지 주소:
                          </span>
                          <span className="text-slate-900">{po.shipAddr}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-bold mr-1.5">
                            발주 담당:
                          </span>
                          <span className="text-slate-900">
                            {po.reqUserNm} ({po.reqUserMobileMasked})
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-bold mr-1.5">
                            전송일시:
                          </span>
                          <span className="text-slate-900">
                            {po.sendAt || po.regAt}
                          </span>
                        </div>
                      </div>

                      {/* 품목표 (확정금액 절대 비노출!) */}
                      <div className="scm-grid-wrap">
                        <table className="scm-grid">
                          <thead>
                            <tr>
                              <th className="w-10 text-center">순번</th>
                              <th>품목명</th>
                              <th className="text-center">단위</th>
                              <th className="text-right">수량</th>
                              <th className="text-right">단가</th>
                              <th className="text-right">공급가</th>
                              <th className="text-right">부가세</th>
                              <th className="text-right">합계</th>
                              <th className="text-center">과세/면세</th>
                            </tr>
                          </thead>
                          <tbody>
                            {po.lines.map((ln) => (
                              <tr key={ln.lineNo} className="scm-row">
                                <td className="text-center font-bold">
                                  {ln.lineNo}
                                </td>
                                <td>
                                  <div className="font-bold text-slate-900">
                                    {ln.itemNm}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {ln.spec}
                                    {ln.vendorAvailQty !== null &&
                                    ln.vendorAvailQty !== ln.qty
                                      ? ` · 가능수량 ${fmtNum(ln.vendorAvailQty)}${ln.unit}`
                                      : ""}
                                  </div>
                                </td>
                                <td className="text-center">{ln.unit}</td>
                                <td className="text-right font-bold">
                                  {fmtNum(ln.qty)}
                                </td>
                                <td className="text-right">
                                  {fmtKrw(ln.unitPrice)}
                                </td>
                                <td className="text-right">
                                  {fmtKrw(ln.supplyAmt)}
                                </td>
                                <td className="text-right">
                                  {fmtKrw(ln.vatAmt)}
                                </td>
                                <td className="text-right font-bold">
                                  {fmtKrw(ln.amt)}
                                </td>
                                <td className="text-center">
                                  <span
                                    className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded ${
                                      ln.taxType === "TAX"
                                        ? "bg-slate-100 text-slate-800 border-slate-400"
                                        : "bg-emerald-50 text-emerald-800 border-emerald-400"
                                    }`}
                                  >
                                    {ln.taxType === "TAX" ? "과세" : "면세"}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* 발주 소계 및 발주 총 합계금액(부가세 포함) */}
                      <div className="border border-slate-400 rounded p-2.5 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="whitespace-nowrap">
                            공급가 소계:{" "}
                            <strong>{fmtKrw(po.poSupplyAmt)}</strong>
                          </span>
                          <span className="whitespace-nowrap">
                            부가세 소계: <strong>{fmtKrw(po.poVatAmt)}</strong>
                          </span>
                        </div>
                        <div className="text-sm font-bold text-blue-950 whitespace-nowrap">
                          발주 총 합계금액(부가세 포함): {fmtKrw(po.poAmt)}
                        </div>
                      </div>

                      {/* 요청사항 */}
                      <div className="border border-slate-300 rounded p-2.5 text-xs bg-white">
                        <div className="text-[11px] font-bold text-slate-600 mb-1">
                          요청사항
                        </div>
                        <div className="text-slate-900 whitespace-pre-wrap">
                          {po.memo || "등록된 요청사항 없음"}
                        </div>
                      </div>

                      {/* 업체 회신 기록 표시 */}
                      {po.nodlvReason || po.vendorReplyNote || po.ackAt ? (
                        <div className="border border-amber-400 rounded p-2.5 text-xs bg-amber-50 space-y-1">
                          <div className="font-bold text-amber-950">
                            협력업체 회신 기록
                          </div>
                          {po.ackAt ? (
                            <div className="text-slate-800">
                              접수 확인일시: {po.ackAt} ({po.ackNm || "담당자"})
                            </div>
                          ) : null}
                          {po.promisedDt ? (
                            <div className="text-slate-800">
                              납품 가능일: <strong>{po.promisedDt}</strong>
                            </div>
                          ) : null}
                          {po.nodlvReason ? (
                            <div className="text-red-800 font-bold">
                              납품 불가 사유: {po.nodlvReason}
                            </div>
                          ) : null}
                          {po.vendorReplyNote ? (
                            <div className="text-slate-800">
                              회신 메모: {po.vendorReplyNote}
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    {/* 하단 액션 바 */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 scm-no-print">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setExpandedPoNo(null)}
                          className="scm-btn"
                        >
                          접기
                        </button>
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="scm-btn"
                        >
                          인쇄 / PDF
                        </button>
                      </div>

                      {po.status === "SENT" ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openNodlvModal(po)}
                            className="scm-btn scm-btn-danger"
                          >
                            납품 불가 회신
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openCondModal(po)}
                            className="scm-btn scm-btn-warning"
                          >
                            조건변경 회신
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDirectConfirm(po)}
                            className="scm-btn scm-btn-primary"
                          >
                            발주 확인 (접수)
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </section>

      {/* 납품 불가 회신 모달 */}
      {nodlvModalPo ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 scm-no-print">
          <div className="scm-panel w-full max-w-md p-4 space-y-3 border-2 border-red-600">
            <div className="flex items-center justify-between pb-2 border-b border-slate-300">
              <h3 className="text-sm font-bold text-red-800 whitespace-nowrap">
                납품 불가 회신 ({nodlvModalPo.poNo})
              </h3>
              <button
                type="button"
                onClick={() => setNodlvModalPo(null)}
                className="scm-btn scm-btn-sm"
              >
                닫기
              </button>
            </div>
            <ScmField label="불가 사유 구분" required>
              <select
                value={nodlvCategory}
                onChange={(e) =>
                  setNodlvCategory(e.target.value as NodlvCategory)
                }
                className="scm-select w-full"
              >
                <option value="품절">품절</option>
                <option value="수급 불가">수급 불가</option>
                <option value="배송 불가">배송 불가</option>
                <option value="기타">기타</option>
              </select>
            </ScmField>
            <ScmField label="상세 사유 메모" required>
              <textarea
                rows={3}
                value={nodlvMemo}
                onChange={(e) => setNodlvMemo(e.target.value)}
                placeholder="본사 구매담당 및 발주처에 전달할 납품 불가 사유 입력"
                className="scm-textarea w-full"
              />
            </ScmField>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setNodlvModalPo(null)}
                className="scm-btn"
              >
                취소
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSubmitNodlv}
                className="scm-btn scm-btn-danger"
              >
                납품 불가 전송
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 조건변경 회신 모달 */}
      {condModalPo ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 scm-no-print">
          <div className="scm-panel w-full max-w-xl max-h-[90vh] overflow-y-auto p-4 space-y-3 border-2 border-amber-600">
            <div className="flex items-center justify-between pb-2 border-b border-slate-300">
              <h3 className="text-sm font-bold text-amber-900 whitespace-nowrap">
                조건변경 회신 ({condModalPo.poNo})
              </h3>
              <button
                type="button"
                onClick={() => setCondModalPo(null)}
                className="scm-btn scm-btn-sm"
              >
                닫기
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <ScmField label="요청 입고예정일">
                <input
                  type="text"
                  value={condModalPo.dueDt}
                  disabled
                  className="scm-input w-full opacity-75"
                />
              </ScmField>
              <ScmField label="납품 가능일" required>
                <input
                  type="date"
                  value={condPromisedDt}
                  onChange={(e) => setCondPromisedDt(e.target.value)}
                  className="scm-input w-full"
                />
              </ScmField>
            </div>

            <div className="scm-grid-wrap">
              <table className="scm-grid">
                <thead>
                  <tr>
                    <th>품목명</th>
                    <th className="text-center">단위</th>
                    <th className="text-right">발주수량</th>
                    <th className="text-right">납품 가능수량</th>
                  </tr>
                </thead>
                <tbody>
                  {condModalPo.lines.map((ln) => (
                    <tr key={ln.lineNo} className="scm-row">
                      <td className="font-bold">{ln.itemNm}</td>
                      <td className="text-center">{ln.unit}</td>
                      <td className="text-right">{fmtNum(ln.qty)}</td>
                      <td className="text-right">
                        <input
                          type="number"
                          min={0}
                          max={ln.qty}
                          value={condAvailQtys[ln.lineNo] ?? ln.qty}
                          onChange={(e) => {
                            const val = Math.max(
                              0,
                              Math.min(
                                ln.qty,
                                Math.trunc(Number(e.target.value) || 0)
                              )
                            );
                            setCondAvailQtys((prev) => ({
                              ...prev,
                              [ln.lineNo]: val,
                            }));
                          }}
                          className="scm-input w-24 text-right font-bold"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ScmField label="조건변경 회신 메모" required>
              <textarea
                rows={3}
                value={condMemo}
                onChange={(e) => setCondMemo(e.target.value)}
                placeholder="일정 조정 또는 부분 납품 가능 사유 입력"
                className="scm-textarea w-full"
              />
            </ScmField>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCondModalPo(null)}
                className="scm-btn"
              >
                취소
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSubmitConditional}
                className="scm-btn scm-btn-warning"
              >
                조건변경 접수 전송
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

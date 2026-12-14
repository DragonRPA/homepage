"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  SCM_STATUS_LABELS,
  type ScmGrRecord,
  type ScmPoHeader,
  type ScmPoStatus,
} from "@/lib/scmDemoTypes";
import {
  buildSampleStatementImage,
  ScmField,
  ScmStatementPreviewModal,
  ScmStatusBadge,
} from "@/app/scm/components/shared/ScmSharedUi";
import {
  calcLineAmounts,
  exportScmExcelSheets,
  fmtKrw,
  fmtNum,
} from "@/lib/scmClientApi";
import type { ScmHqViewProps } from "./HqDashboardAndApproval";
import HqSettlementPanel from "./HqSettlementPanel";

type InboundTabKey = "RCV" | "PART" | "DONE" | "ALL";

function mapInboundFilterToTab(raw?: string): InboundTabKey {
  if (!raw || raw === "RCV") return "RCV";
  if (raw === "PART") return "PART";
  if (raw === "DONE") return "DONE";
  if (raw === "ALL") return "ALL";
  return "RCV";
}

function matchInboundTab(status: ScmPoStatus, tab: InboundTabKey): boolean {
  if (status !== "RCV" && status !== "PART" && status !== "DONE") return false;
  if (tab === "ALL") return true;
  return status === tab;
}

function computeDefaultFromDt(pos: ScmPoHeader[], currentDateKst: string): string {
  const dates = pos
    .filter((p) => p.status !== "DRAFT" && (p.lastGrDt || p.poDt))
    .map((p) => p.lastGrDt || p.poDt)
    .sort();
  const fallback = `${currentDateKst.slice(0, 4)}-01-01`;
  if (dates.length === 0) return fallback;
  return dates[0] < fallback ? dates[0] : fallback;
}

function computeDefaultToDt(pos: ScmPoHeader[], currentDateKst: string): string {
  const dates = pos
    .filter((p) => p.status !== "DRAFT" && (p.lastGrDt || p.poDt))
    .map((p) => p.lastGrDt || p.poDt)
    .sort();
  if (dates.length === 0) return currentDateKst;
  const maxDt = dates[dates.length - 1];
  return maxDt > currentDateKst ? maxDt : currentDateKst;
}

export default function HqInboundAndSettlement(props: ScmHqViewProps) {
  const { data, activeMenu, navFilter, busy, onAction, onShowError } = props;

  const [fromDt, setFromDt] = useState<string>(() =>
    computeDefaultFromDt(data.pos, data.currentDateKst)
  );
  const [toDt, setToDt] = useState<string>(() =>
    computeDefaultToDt(data.pos, data.currentDateKst)
  );
  const [orgFilter, setOrgFilter] = useState<string>("ALL");
  const [vendorFilter, setVendorFilter] = useState<string>("ALL");
  const [keyword, setKeyword] = useState<string>("");
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const [inboundTab, setInboundTab] = useState<InboundTabKey>(() =>
    mapInboundFilterToTab(navFilter?.statusFilter)
  );
  const [expandedPoNo, setExpandedPoNo] = useState<string | null>(
    navFilter?.focusPoNo ?? null
  );
  const [selectedRcvPoNos, setSelectedRcvPoNos] = useState<string[]>([]);
  const [hqMemoMap, setHqMemoMap] = useState<Record<string, string>>({});

  const [statementPreview, setStatementPreview] = useState<{
    title: string;
    fileName: string;
    dataUrl: string;
    ocrSummary?: string | null;
  } | null>(null);

  const [returnTargetPo, setReturnTargetPo] = useState<ScmPoHeader | null>(null);
  const [returnLineNo, setReturnLineNo] = useState<number>(1);
  const [returnQty, setReturnQty] = useState<string>("1");
  const [returnDt, setReturnDt] = useState<string>(data.currentDateKst);
  const [returnReason, setReturnReason] = useState<string>("");

  useEffect(() => {
    if (!navFilter) return;
    if (navFilter.statusFilter) {
      setInboundTab(mapInboundFilterToTab(navFilter.statusFilter));
    }
    if (navFilter.focusPoNo) {
      const target = data.pos.find((p) => p.poNo === navFilter.focusPoNo);
      if (target) {
        const refDt = target.lastGrDt || target.poDt;
        if (fromDt && refDt < fromDt) setFromDt(refDt);
        if (toDt && refDt > toDt) setToDt(refDt);
        if (!navFilter.statusFilter) {
          setInboundTab(mapInboundFilterToTab(target.status));
        }
      }
      setExpandedPoNo(navFilter.focusPoNo);
    }
  }, [navFilter, data.pos, fromDt, toDt]);

  const inboundScopedPos = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return data.pos.filter((p) => {
      if (p.status !== "RCV" && p.status !== "PART" && p.status !== "DONE") {
        return false;
      }
      const refDt = p.lastGrDt || p.poDt;
      if (fromDt && refDt < fromDt) return false;
      if (toDt && refDt > toDt) return false;
      if (orgFilter !== "ALL" && p.orgCd !== orgFilter) return false;
      if (vendorFilter !== "ALL" && p.vendorCd !== vendorFilter) return false;
      if (kw) {
        const hit =
          p.poNo.toLowerCase().includes(kw) ||
          p.orgNm.toLowerCase().includes(kw) ||
          p.vendorNm.toLowerCase().includes(kw) ||
          p.repItemNm.toLowerCase().includes(kw) ||
          p.lines.some(
            (l) =>
              l.itemNm.toLowerCase().includes(kw) ||
              l.itemCd.toLowerCase().includes(kw)
          );
        if (!hit) return false;
      }
      return true;
    });
  }, [data.pos, fromDt, toDt, orgFilter, vendorFilter, keyword]);

  const inboundTabCounts = useMemo(
    () => ({
      RCV: inboundScopedPos.filter((p) => p.status === "RCV").length,
      PART: inboundScopedPos.filter((p) => p.status === "PART").length,
      DONE: inboundScopedPos.filter((p) => p.status === "DONE").length,
      ALL: inboundScopedPos.length,
    }),
    [inboundScopedPos]
  );

  const inboundRows = useMemo(() => {
    return inboundScopedPos
      .filter((p) => matchInboundTab(p.status, inboundTab))
      .sort((a, b) => {
        const dtA = a.lastGrDt || a.poDt;
        const dtB = b.lastGrDt || b.poDt;
        if (dtA !== dtB) return dtB.localeCompare(dtA);
        return b.poNo.localeCompare(a.poNo);
      });
  }, [inboundScopedPos, inboundTab]);

  const selectableRcvNos = useMemo(
    () => inboundRows.filter((p) => p.status === "RCV").map((p) => p.poNo),
    [inboundRows]
  );

  const validSelectedRcvNos = useMemo(() => {
    const rcvSet = new Set(
      data.pos.filter((p) => p.status === "RCV").map((p) => p.poNo)
    );
    return selectedRcvPoNos.filter((no) => rcvSet.has(no));
  }, [selectedRcvPoNos, data.pos]);

  if (activeMenu === "B06_SETTLEMENT") {
    return <HqSettlementPanel {...props} />;
  }

  const resetFilters = () => {
    setFromDt(computeDefaultFromDt(data.pos, data.currentDateKst));
    setToDt(computeDefaultToDt(data.pos, data.currentDateKst));
    setOrgFilter("ALL");
    setVendorFilter("ALL");
    setKeyword("");
  };

  const toggleSelectAllRcv = () => {
    if (selectableRcvNos.length === 0) return;
    const allChecked = selectableRcvNos.every((no) =>
      validSelectedRcvNos.includes(no)
    );
    if (allChecked) {
      const set = new Set(selectableRcvNos);
      setSelectedRcvPoNos((prev) => prev.filter((no) => !set.has(no)));
    } else {
      setSelectedRcvPoNos((prev) =>
        Array.from(new Set([...prev, ...selectableRcvNos]))
      );
    }
  };

  const handleHqConfirmInbound = async (poNos: string[], memo?: string) => {
    if (poNos.length === 0) return;
    const res = await onAction("HQ_CONFIRM_INBOUND", {
      poNos,
      hqMemo: memo ?? "",
    });
    if (!res.ok) return;
    setActionBanner(res.message || `본사 입고 확인 완료 (${poNos.length}건)`);
    setSelectedRcvPoNos((prev) => prev.filter((no) => !poNos.includes(no)));
  };

  const openStatementModal = (po: ScmPoHeader, gr: ScmGrRecord) => {
    if (gr.attachDataUrl) {
      setStatementPreview({
        title: `거래명세서 — ${po.poNo} (${gr.grNo})`,
        fileName: gr.attachName || `${gr.grNo}.png`,
        dataUrl: gr.attachDataUrl,
        ocrSummary: gr.ocrSummary,
      });
      return;
    }
    const sample = buildSampleStatementImage({
      poNo: po.poNo,
      vendorNm: po.vendorNm,
      orgNm: po.orgNm,
      grDt: gr.grDt,
      lines: po.lines,
    });
    setStatementPreview({
      title: `거래명세서 — ${po.poNo} (${gr.grNo})`,
      fileName: gr.attachName || sample.fileName,
      dataUrl: sample.dataUrl,
      ocrSummary: gr.ocrSummary,
    });
  };

  const openReturnDeductModal = (po: ScmPoHeader) => {
    if (po.status === "DONE") {
      onShowError("구매완료 확정 전표는 반품·차감을 등록할 수 없습니다.");
      return;
    }
    const eligibleLines = po.lines.filter((l) => l.netRcvQty > 0);
    if (eligibleLines.length === 0) {
      onShowError("차감 가능한 순입고 수량이 없습니다.");
      return;
    }
    setReturnTargetPo(po);
    setReturnLineNo(eligibleLines[0].lineNo);
    setReturnQty("1");
    setReturnDt(data.currentDateKst);
    setReturnReason("");
  };

  const submitReturnDeduct = async () => {
    if (!returnTargetPo) return;
    const targetLine = returnTargetPo.lines.find(
      (l) => l.lineNo === Number(returnLineNo)
    );
    const qtyNum = Math.trunc(Number(returnQty) || 0);
    if (!targetLine || qtyNum <= 0 || qtyNum > targetLine.netRcvQty) {
      onShowError(
        `차감 수량은 1 이상 ${targetLine?.netRcvQty ?? 0} 이하로 입력해 주십시오.`
      );
      return;
    }
    if (!returnReason.trim()) {
      onShowError("반품·차감 사유를 입력해 주십시오.");
      return;
    }
    const res = await onAction("REGISTER_RETURN_DEDUCT", {
      poNo: returnTargetPo.poNo,
      lineNo: targetLine.lineNo,
      returnQty: qtyNum,
      grDt: returnDt || data.currentDateKst,
      reason: returnReason.trim(),
    });
    if (!res.ok) return;
    setActionBanner(res.message || "사후 반품·차감 등록 완료");
    setReturnTargetPo(null);
  };

  const exportInboundExcel = async () => {
    try {
      const poSheet = inboundRows.map((p) => ({
        발주번호: p.poNo,
        진행상태:
          p.status === "RCV" && p.closeYn === "Y"
            ? "입고완료(잔량마감)"
            : SCM_STATUS_LABELS[p.status],
        발주일: p.poDt,
        최근입고일: p.lastGrDt || "",
        발주처: p.orgNm,
        공급업체: p.vendorNm,
        품목요약: p.repItemNm,
        최초발주금액: p.origPoAmt || p.poAmt,
        현행발주금액: p.poAmt,
        반품차감액: p.claimDeductAmt,
        확정금액: p.confAmt ?? 0,
        차액: (p.confAmt ?? 0) - p.poAmt,
        잔량마감여부: p.closeYn,
        잔량마감사유: p.closeReason || "",
      }));
      const poSet = new Set(inboundRows.map((p) => p.poNo));
      const grSheet = data.grs
        .filter((g) => poSet.has(g.poNo))
        .map((g) => ({
          입고번호: g.grNo,
          발주번호: g.poNo,
          회차: g.seq,
          구분: g.grType === "RETURN_DEDUCT" ? "반품차감" : "정상입고",
          입고일: g.grDt,
          품목코드: g.itemCd,
          품목명: g.itemNm,
          단위: g.unit,
          발주량: g.poQty,
          입고차감량: g.grQty,
          차이수량: g.diffQty,
          사유: g.diffReason,
          합계금액: g.grAmt,
          검수자: g.inspNm,
          OCR검증여부: g.ocrVerifiedYn,
        }));
      await exportScmExcelSheets(`입고현황확인_${data.currentDateKst}.xlsx`, [
        { sheetName: "입고현황목록", rows: poSheet },
        { sheetName: "회차별입고반품내역", rows: grSheet },
      ]);
    } catch (err: unknown) {
      onShowError(
        err instanceof Error ? err.message : "엑셀 파일 생성에 실패했습니다."
      );
    }
  };

  const allRcvChecked =
    selectableRcvNos.length > 0 &&
    selectableRcvNos.every((no) => validSelectedRcvNos.includes(no));
  const sumPoAmt = inboundRows.reduce((s, p) => s + p.poAmt, 0);
  const sumConfAmt = inboundRows.reduce((s, p) => s + (p.confAmt ?? 0), 0);
  const sumDeductAmt = inboundRows.reduce((s, p) => s + p.claimDeductAmt, 0);

  const selectedReturnLine = returnTargetPo?.lines.find(
    (l) => l.lineNo === Number(returnLineNo)
  );
  const estReturnAmounts = selectedReturnLine
    ? calcLineAmounts(
        Math.max(0, Math.trunc(Number(returnQty) || 0)),
        selectedReturnLine.unitPrice,
        selectedReturnLine.taxType
      )
    : null;

  return (
    <div className="space-y-3">
      {actionBanner ? (
        <div className="scm-subbar px-3 py-2 border-emerald-600 bg-emerald-50 flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-emerald-900">{actionBanner}</span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="scm-btn scm-btn-sm"
          >
            닫기
          </button>
        </div>
      ) : null}

      <div className="scm-panel p-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <ScmField label="입고 시작일">
            <input
              type="date"
              value={fromDt}
              onChange={(e) => setFromDt(e.target.value)}
              className="scm-input w-[136px]"
            />
          </ScmField>
          <ScmField label="입고 종료일">
            <input
              type="date"
              value={toDt}
              onChange={(e) => setToDt(e.target.value)}
              className="scm-input w-[136px]"
            />
          </ScmField>
          <ScmField label="발주처">
            <select
              value={orgFilter}
              onChange={(e) => setOrgFilter(e.target.value)}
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
              onChange={(e) => setVendorFilter(e.target.value)}
              className="scm-select w-[176px]"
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
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="발주번호, 품목명"
              className="scm-input w-[166px]"
            />
          </ScmField>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={resetFilters} className="scm-btn">
            초기화
          </button>
          <button type="button" onClick={exportInboundExcel} className="scm-btn">
            엑셀 다운로드
          </button>
        </div>
      </div>

      <div className="scm-panel p-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "RCV", label: "본사 확인대기(RCV)", cnt: inboundTabCounts.RCV },
              { key: "PART", label: "부분입고(PART)", cnt: inboundTabCounts.PART },
              { key: "DONE", label: "구매완료(DONE)", cnt: inboundTabCounts.DONE },
              { key: "ALL", label: "전체", cnt: inboundTabCounts.ALL },
            ] as Array<{ key: InboundTabKey; label: string; cnt: number }>
          ).map((t) => {
            const active = inboundTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setInboundTab(t.key)}
                className={`scm-btn scm-btn-sm ${active ? "scm-btn-primary" : ""}`}
              >
                <span>{t.label}</span>
                <span
                  className={`px-1.5 rounded text-[10px] font-extrabold ${
                    active ? "bg-white/25 text-white" : "bg-slate-200 text-slate-800"
                  }`}
                >
                  {t.cnt}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-700 whitespace-nowrap">
            선택 {fmtNum(validSelectedRcvNos.length)}건
          </span>
          <button
            type="button"
            disabled={busy || validSelectedRcvNos.length === 0}
            onClick={() =>
              handleHqConfirmInbound(validSelectedRcvNos, "본사 일괄 입고 확인")
            }
            className="scm-btn scm-btn-sm scm-btn-success"
          >
            선택 본사 확인
          </button>
        </div>
      </div>

      <div className="scm-grid-wrap">
        <table className="scm-grid">
          <thead>
            <tr>
              <th className="w-[36px] text-center">
                <input
                  type="checkbox"
                  checked={allRcvChecked}
                  disabled={selectableRcvNos.length === 0}
                  onChange={toggleSelectAllRcv}
                />
              </th>
              <th className="w-[70px]">상세</th>
              <th>발주번호</th>
              <th>진행상태</th>
              <th>발주일</th>
              <th>최근입고일</th>
              <th>발주처</th>
              <th>공급업체</th>
              <th>품목 요약</th>
              <th className="text-right">발주금액</th>
              <th className="text-right">반품차감액</th>
              <th className="text-right">확정금액(VAT포함)</th>
              <th className="text-right">차액(확정-발주)</th>
              <th>OCR · 마감</th>
            </tr>
          </thead>
          <tbody>
            {inboundRows.length === 0 ? (
              <tr className="scm-row">
                <td colSpan={14} className="text-center text-slate-500 py-8">
                  해당 조건에 일치하는 입고 내역이 없습니다.
                </td>
              </tr>
            ) : (
              inboundRows.map((po) => {
                const isExpanded = expandedPoNo === po.poNo;
                const isRcv = po.status === "RCV";
                const isChecked = validSelectedRcvNos.includes(po.poNo);
                const confAmt = po.confAmt ?? 0;
                const diffAmt = confAmt - po.poAmt;
                const poGrs = data.grs
                  .filter((g) => g.poNo === po.poNo)
                  .sort((a, b) => a.grId - b.grId);
                const ocrCnt = poGrs.filter((g) => g.ocrVerifiedYn === "Y").length;
                const memoVal =
                  hqMemoMap[po.poNo] !== undefined
                    ? hqMemoMap[po.poNo]
                    : po.hqMemo || "";

                return (
                  <React.Fragment key={po.poNo}>
                    <tr className={`scm-row ${isExpanded ? "scm-row-active" : ""}`}>
                      <td className="text-center">
                        <input
                          type="checkbox"
                          disabled={!isRcv}
                          checked={isChecked}
                          onChange={() =>
                            setSelectedRcvPoNos((prev) =>
                              prev.includes(po.poNo)
                                ? prev.filter((x) => x !== po.poNo)
                                : [...prev, po.poNo]
                            )
                          }
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => setExpandedPoNo(isExpanded ? null : po.poNo)}
                          className={`scm-btn scm-btn-sm ${
                            isExpanded ? "scm-btn-primary" : ""
                          }`}
                        >
                          {isExpanded ? "접기 ▲" : "상세 ▼"}
                        </button>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => setExpandedPoNo(isExpanded ? null : po.poNo)}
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
                      <td className="font-bold">{po.lastGrDt || "-"}</td>
                      <td>{po.orgNm}</td>
                      <td className="font-bold">{po.vendorNm}</td>
                      <td>{po.repItemNm}</td>
                      <td className="text-right">{fmtKrw(po.poAmt)}</td>
                      <td className="text-right font-bold text-red-700">
                        {po.claimDeductAmt > 0
                          ? `-${fmtKrw(po.claimDeductAmt)}`
                          : "₩0"}
                      </td>
                      <td className="text-right font-extrabold text-emerald-900">
                        {fmtKrw(confAmt)}
                      </td>
                      <td
                        className={`text-right font-bold ${
                          diffAmt === 0
                            ? "text-slate-600"
                            : diffAmt < 0
                            ? "text-red-700"
                            : "text-blue-800"
                        }`}
                      >
                        {diffAmt > 0
                          ? `+${fmtKrw(diffAmt)}`
                          : diffAmt < 0
                          ? `-${fmtKrw(Math.abs(diffAmt))}`
                          : "₩0"}
                      </td>
                      <td>
                        <div className="flex items-center gap-1">
                          {ocrCnt > 0 ? (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-emerald-100 text-emerald-900 border border-emerald-500">
                              OCR {ocrCnt}건
                            </span>
                          ) : null}
                          {po.closeYn === "Y" ? (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-amber-100 text-amber-900 border border-amber-500">
                              잔량마감
                            </span>
                          ) : null}
                        </div>
                      </td>
                    </tr>

                    {isExpanded ? (
                      <tr className="scm-expand-row">
                        <td colSpan={14}>
                          <div className="space-y-3">
                            {po.closeYn === "Y" ? (
                              <div className="scm-subbar px-3 py-2 border-amber-500 bg-amber-50 text-xs flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold text-amber-950">
                                  잔량 마감 사유: {po.closeReason || "-"}
                                </span>
                                <span className="text-amber-900 font-bold">
                                  처리자: {po.closeNm || "-"} | 일시: {po.closeAt || "-"}
                                </span>
                              </div>
                            ) : null}

                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                              <div className="scm-panel p-2.5">
                                <div className="text-slate-500 font-bold">최초발주금액</div>
                                <div className="text-sm font-extrabold mt-0.5">
                                  {fmtKrw(po.origPoAmt || po.poAmt)}
                                </div>
                              </div>
                              <div className="scm-panel p-2.5">
                                <div className="text-slate-500 font-bold">현행발주금액</div>
                                <div className="text-sm font-extrabold mt-0.5">
                                  {fmtKrw(po.poAmt)}
                                </div>
                              </div>
                              <div className="scm-panel p-2.5">
                                <div className="text-slate-500 font-bold">반품차감액</div>
                                <div className="text-sm font-extrabold text-red-700 mt-0.5">
                                  {po.claimDeductAmt > 0
                                    ? `-${fmtKrw(po.claimDeductAmt)}`
                                    : "₩0"}
                                </div>
                              </div>
                              <div className="scm-panel p-2.5 border-emerald-600">
                                <div className="text-emerald-800 font-bold">확정금액</div>
                                <div className="text-sm font-extrabold text-emerald-900 mt-0.5">
                                  {fmtKrw(confAmt)}
                                </div>
                              </div>
                              <div className="scm-panel p-2.5">
                                <div className="text-slate-500 font-bold">차액</div>
                                <div
                                  className={`text-sm font-extrabold mt-0.5 ${
                                    diffAmt < 0 ? "text-red-700" : ""
                                  }`}
                                >
                                  {diffAmt > 0
                                    ? `+${fmtKrw(diffAmt)}`
                                    : diffAmt < 0
                                    ? `-${fmtKrw(Math.abs(diffAmt))}`
                                    : "₩0"}
                                </div>
                              </div>
                            </div>

                            <div className="scm-panel p-2.5 space-y-1.5">
                              <div className="text-xs font-extrabold">
                                회차별 입고 · 반품차감 내역 ({poGrs.length}건)
                              </div>
                              <div className="scm-grid-wrap">
                                <table className="scm-grid">
                                  <thead>
                                    <tr>
                                      <th className="w-[96px]">거래명세서</th>
                                      <th>회차</th>
                                      <th>입고번호</th>
                                      <th>구분</th>
                                      <th>입고일</th>
                                      <th>품목</th>
                                      <th className="text-right">발주량</th>
                                      <th className="text-right">입고량</th>
                                      <th className="text-right">차이</th>
                                      <th>사유</th>
                                      <th className="text-right">금액</th>
                                      <th>검수자</th>
                                      <th>OCR검증</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {poGrs.map((gr) => {
                                      const isReturn = gr.grType === "RETURN_DEDUCT";
                                      return (
                                        <tr
                                          key={gr.grId}
                                          className={`scm-row ${
                                            isReturn ? "scm-row-alert" : ""
                                          }`}
                                        >
                                          <td>
                                            {!isReturn ? (
                                              <button
                                                type="button"
                                                onClick={() => openStatementModal(po, gr)}
                                                className="scm-btn scm-btn-sm"
                                              >
                                                명세서 보기
                                              </button>
                                            ) : (
                                              <span>-</span>
                                            )}
                                          </td>
                                          <td>{gr.seq}회차</td>
                                          <td className="font-mono font-bold">{gr.grNo}</td>
                                          <td>
                                            <span
                                              className={`px-1.5 py-0.5 text-[10px] font-bold border rounded ${
                                                isReturn
                                                  ? "bg-red-100 text-red-900 border-red-500"
                                                  : "bg-emerald-100 text-emerald-900 border-emerald-500"
                                              }`}
                                            >
                                              {isReturn ? "반품차감" : "정상입고"}
                                            </span>
                                          </td>
                                          <td>{gr.grDt}</td>
                                          <td className="font-bold">{gr.itemNm}</td>
                                          <td className="text-right">{fmtNum(gr.poQty)}</td>
                                          <td
                                            className={`text-right font-bold ${
                                              isReturn ? "text-red-700" : ""
                                            }`}
                                          >
                                            {fmtNum(gr.grQty)}
                                          </td>
                                          <td className="text-right">{fmtNum(gr.diffQty)}</td>
                                          <td>{gr.diffReason || "-"}</td>
                                          <td className="text-right font-bold">
                                            {fmtKrw(gr.grAmt)}
                                          </td>
                                          <td>{gr.inspNm}</td>
                                          <td>
                                            {gr.ocrVerifiedYn === "Y" ? (
                                              <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-emerald-100 text-emerald-900 border border-emerald-500">
                                                OCR 검증완료
                                              </span>
                                            ) : (
                                              <span className="text-[11px] text-slate-500">
                                                수기검수
                                              </span>
                                            )}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>

                            <div className="scm-subbar p-2.5 flex flex-wrap items-end justify-between gap-3">
                              <div className="flex flex-wrap items-end gap-3 flex-1 min-w-[240px]">
                                <ScmField label="본사 확인 메모" className="flex-1 max-w-md">
                                  <input
                                    type="text"
                                    value={memoVal}
                                    disabled={po.status === "DONE"}
                                    onChange={(e) =>
                                      setHqMemoMap((prev) => ({
                                        ...prev,
                                        [po.poNo]: e.target.value,
                                      }))
                                    }
                                    placeholder="거래명세서 및 수량 대조 메모"
                                    className="scm-input w-full"
                                  />
                                </ScmField>
                                {po.hqConfAt ? (
                                  <span className="text-xs font-bold text-emerald-900 pb-1.5">
                                    확인완료: {po.hqConfNm} ({po.hqConfAt})
                                  </span>
                                ) : null}
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={busy || po.status === "DONE"}
                                  onClick={() => openReturnDeductModal(po)}
                                  className="scm-btn scm-btn-danger"
                                >
                                  사후 반품·차감 등록
                                </button>
                                {po.status === "RCV" ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      handleHqConfirmInbound([po.poNo], memoVal)
                                    }
                                    className="scm-btn scm-btn-success"
                                  >
                                    본사 확인
                                  </button>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="scm-audit-bar">
        <div className="flex flex-wrap items-center gap-3">
          <span>조회 {fmtNum(inboundRows.length)}건</span>
          <span className="text-slate-400">|</span>
          <span>발주총액 {fmtKrw(sumPoAmt)}</span>
          <span className="text-slate-400">|</span>
          <span className="text-red-700">반품차감액 -{fmtKrw(sumDeductAmt)}</span>
          <span className="text-slate-400">|</span>
          <span className="text-emerald-900">
            확정총액(VAT포함) {fmtKrw(sumConfAmt)}
          </span>
        </div>
        <button
          type="button"
          disabled={busy || validSelectedRcvNos.length === 0}
          onClick={() =>
            handleHqConfirmInbound(validSelectedRcvNos, "본사 일괄 입고 확인")
          }
          className="scm-btn scm-btn-success"
        >
          선택 본사 확인 ({validSelectedRcvNos.length})
        </button>
      </div>

      {statementPreview ? (
        <ScmStatementPreviewModal
          title={statementPreview.title}
          fileName={statementPreview.fileName}
          dataUrl={statementPreview.dataUrl}
          ocrSummary={statementPreview.ocrSummary}
          onClose={() => setStatementPreview(null)}
        />
      ) : null}

      {returnTargetPo ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 scm-no-print">
          <div className="scm-panel w-full max-w-lg p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-300 pb-2">
              <h3 className="text-sm font-extrabold text-red-800">
                사후 반품·차감 등록 ({returnTargetPo.poNo})
              </h3>
              <button
                type="button"
                onClick={() => setReturnTargetPo(null)}
                className="scm-btn scm-btn-sm"
              >
                닫기
              </button>
            </div>

            <ScmField label="품목 선택" required>
              <select
                value={returnLineNo}
                onChange={(e) => setReturnLineNo(Number(e.target.value))}
                className="scm-select w-full"
              >
                {returnTargetPo.lines
                  .filter((l) => l.netRcvQty > 0)
                  .map((l) => (
                    <option key={l.lineNo} value={l.lineNo}>
                      [{l.itemCd}] {l.itemNm} — 순입고 {fmtNum(l.netRcvQty)}
                      {l.unit} (단가 {fmtKrw(l.unitPrice)})
                    </option>
                  ))}
              </select>
            </ScmField>

            <div className="grid grid-cols-2 gap-3">
              <ScmField label="차감일자" required>
                <input
                  type="date"
                  value={returnDt}
                  onChange={(e) => setReturnDt(e.target.value)}
                  className="scm-input w-full"
                />
              </ScmField>
              <ScmField
                label={`차감 수량 (최대 ${selectedReturnLine?.netRcvQty ?? 0})`}
                required
              >
                <input
                  type="number"
                  min={1}
                  max={selectedReturnLine?.netRcvQty ?? 1}
                  value={returnQty}
                  onChange={(e) => setReturnQty(e.target.value)}
                  className="scm-input w-full"
                />
              </ScmField>
            </div>

            {estReturnAmounts ? (
              <div className="scm-subbar px-3 py-2 text-xs flex items-center justify-between border-red-400 bg-red-50">
                <span className="font-bold text-red-900">차감액(VAT포함):</span>
                <span className="text-sm font-extrabold text-red-800">
                  -{fmtKrw(estReturnAmounts.totalAmt)}
                </span>
              </div>
            ) : null}

            <ScmField label="불량 · 반품 사유" required>
              <input
                type="text"
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="불량 또는 파손 반품 사유 입력"
                className="scm-input w-full"
              />
            </ScmField>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReturnTargetPo(null)}
                className="scm-btn"
              >
                취소
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={submitReturnDeduct}
                className="scm-btn scm-btn-danger"
              >
                반품·차감 확정
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  SCM_STATUS_LABELS,
  type ScmBootstrapPayload,
  type ScmOrdererMenuKey,
  type ScmPoHeader,
  type ScmPoStatus,
} from "@/lib/scmDemoTypes";
import {
  calcLineAmounts,
  exportScmExcelSheets,
  fmtKrw,
  fmtNum,
  type ScmActionResult,
} from "@/lib/scmClientApi";
import { createHangulMatcher } from "@/lib/hangulSearch";
import { ScmField, ScmStatusBadge } from "../shared/ScmSharedUi";

export type OrderListStatusFilter =
  | "ALL"
  | "INBOUND_WAIT"
  | "COMPLETED"
  | ScmPoStatus;

function addDaysIso(isoDate: string, diffDays: number): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2] + diffDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function OrdererListView({
  data,
  orgPos,
  focusPoNo,
  statusPreset,
  onChangeStatusPreset,
  onResumeDraft,
  busy,
  onAction,
  onNavigate,
  onShowError,
}: {
  data: ScmBootstrapPayload;
  orgPos: ScmPoHeader[];
  focusPoNo: string | null;
  statusPreset: OrderListStatusFilter;
  onChangeStatusPreset: (next: OrderListStatusFilter) => void;
  onResumeDraft: (poNo: string) => void;
  busy: boolean;
  onAction: (
    action: string,
    body?: Record<string, unknown>
  ) => Promise<ScmActionResult>;
  onNavigate: (menu: ScmOrdererMenuKey, focusPoNo?: string | null) => void;
  onShowError: (msg: string) => void;
}) {
  const [fromDt, setFromDt] = useState(() =>
    addDaysIso(data.currentDateKst, -30)
  );
  const [toDt, setToDt] = useState(() => addDaysIso(data.currentDateKst, 14));
  const [vendorFilter, setVendorFilter] = useState("ALL");
  const [keyword, setKeyword] = useState("");
  const [expandedPoNo, setExpandedPoNo] = useState<string | null>(focusPoNo);
  const [historyOpenMap, setHistoryOpenMap] = useState<Record<string, boolean>>(
    {}
  );

  const [editingPoNo, setEditingPoNo] = useState<string | null>(null);
  const [editDueDt, setEditDueDt] = useState("");
  const [editMemo, setEditMemo] = useState("");
  const [editQtys, setEditQtys] = useState<Record<number, number>>({});

  const [cancelModalPo, setCancelModalPo] = useState<ScmPoHeader | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});

  useEffect(() => {
    if (!focusPoNo) return;
    const target = orgPos.find((p) => p.poNo === focusPoNo);
    if (target) {
      if (target.poDt < fromDt) setFromDt(target.poDt);
      if (target.poDt > toDt) setToDt(target.poDt);
    }
    setExpandedPoNo(focusPoNo);
    window.setTimeout(() => {
      const el = rowRefs.current[focusPoNo];
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPoNo]);

  const filteredPos = useMemo(() => {
    const matcher = createHangulMatcher(keyword);
    return [...orgPos]
      .sort((a, b) => {
        if (a.poDt !== b.poDt) return b.poDt.localeCompare(a.poDt);
        return b.poNo.localeCompare(a.poNo);
      })
      .filter((po) => {
        if (fromDt && po.poDt < fromDt) return false;
        if (toDt && po.poDt > toDt) return false;
        if (vendorFilter !== "ALL" && po.vendorCd !== vendorFilter) {
          return false;
        }
        if (statusPreset === "INBOUND_WAIT") {
          if (po.status !== "ACK" && po.status !== "PART") return false;
        } else if (statusPreset === "COMPLETED") {
          if (po.status !== "RCV" && po.status !== "DONE") return false;
        } else if (statusPreset !== "ALL") {
          if (po.status !== statusPreset) return false;
        }
        return matcher.testAny([
          po.poNo,
          po.vendorNm,
          po.repItemNm,
          po.reqUserNm,
          ...po.lines.map((l) => l.itemNm),
        ]);
      });
  }, [orgPos, fromDt, toDt, vendorFilter, statusPreset, keyword]);

  const summary = useMemo(() => {
    let poAmt = 0;
    let confAmt = 0;
    for (const p of filteredPos) {
      if (p.status !== "DRAFT" && p.status !== "CANCEL") {
        poAmt += p.poAmt;
        confAmt += p.confAmt ?? 0;
      }
    }
    return { poAmt, confAmt };
  }, [filteredPos]);

  const handleExportExcel = async () => {
    try {
      await exportScmExcelSheets(
        `발주현황_${data.activeUser.orgNm}_${data.currentDateKst}.xlsx`,
        [
          {
            sheetName: "발주목록",
            rows: filteredPos.map((p) => ({
              발주번호: p.poNo,
              발주일: p.poDt,
              공급업체: p.vendorNm,
              품목수: p.lineCnt,
              대표품목: p.repItemNm,
              최초발주금액: p.origPoAmt,
              발주금액_VAT포함: p.poAmt,
              입고예정일: p.dueDt,
              진행상태: SCM_STATUS_LABELS[p.status],
              발주자: p.reqUserNm,
              확정금액_VAT포함: p.confAmt ?? 0,
            })),
          },
          {
            sheetName: "발주상세품목",
            rows: filteredPos.flatMap((p) =>
              p.lines.map((l) => ({
                발주번호: p.poNo,
                순번: l.lineNo,
                품목명: l.itemNm,
                규격: l.spec,
                단위: l.unit,
                과세구분: l.taxType === "TAX" ? "과세" : "면세",
                발주수량: l.qty,
                단가: l.unitPrice,
                발주금액_VAT포함: l.amt,
                순입고수량: l.netRcvQty,
                확정금액_VAT포함: l.confAmt,
              }))
            ),
          },
        ]
      );
    } catch (err) {
      onShowError(
        err instanceof Error
          ? err.message
          : "엑셀 내보내기 중 오류가 발생했습니다."
      );
    }
  };

  const startInlineEdit = (po: ScmPoHeader) => {
    const qMap: Record<number, number> = {};
    for (const ln of po.lines) {
      qMap[ln.lineNo] = ln.qty;
    }
    setEditingPoNo(po.poNo);
    setEditDueDt(po.dueDt);
    setEditMemo(po.memo || "");
    setEditQtys(qMap);
  };

  const handleSaveInlineEdit = async (po: ScmPoHeader) => {
    if (!editDueDt) {
      onShowError("입고희망일을 선택해주세요.");
      return;
    }
    const updatedLines = po.lines.map((ln) => ({
      lineNo: ln.lineNo,
      itemCd: ln.itemCd,
      qty: Math.max(1, Math.trunc(Number(editQtys[ln.lineNo] ?? ln.qty) || 1)),
      unitPrice: ln.unitPrice,
    }));

    const res = await onAction("UPDATE_PO", {
      poNo: po.poNo,
      dueDt: editDueDt,
      memo: editMemo.trim(),
      lines: updatedLines,
      items: updatedLines,
    });
    if (!res.ok) {
      onShowError(res.error || "발주 수정 및 재요청 저장에 실패했습니다.");
      return;
    }
    setEditingPoNo(null);
  };

  const handleConfirmCancelPo = async () => {
    if (!cancelModalPo) return;
    const reason = cancelReason.trim();
    if (!reason) {
      onShowError("발주 취소 사유를 입력해주세요.");
      return;
    }
    const res = await onAction("CANCEL_PO", {
      poNo: cancelModalPo.poNo,
      reason,
      cancelReason: reason,
    });
    if (!res.ok) {
      onShowError(res.error || "발주 취소 처리에 실패했습니다.");
      return;
    }
    setCancelModalPo(null);
    setCancelReason("");
  };

  const handleDeleteDraft = async (poNo: string) => {
    const res = await onAction("DELETE_DRAFT_PO", { poNo });
    if (!res.ok) {
      onShowError(res.error || "임시저장 삭제에 실패했습니다.");
    }
  };

  return (
    <div className="space-y-3">
      <section className="scm-panel p-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 flex-1 min-w-[280px]">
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
            <ScmField label="공급업체">
              <select
                value={vendorFilter}
                onChange={(e) => setVendorFilter(e.target.value)}
                className="scm-select w-full"
              >
                <option value="ALL">전체 업체</option>
                {data.vendors.map((v) => (
                  <option key={v.vendorCd} value={v.vendorCd}>
                    {v.vendorNm}
                  </option>
                ))}
              </select>
            </ScmField>
            <ScmField label="진행상태">
              <select
                value={statusPreset}
                onChange={(e) =>
                  onChangeStatusPreset(e.target.value as OrderListStatusFilter)
                }
                className="scm-select w-full"
              >
                <option value="ALL">전체 상태</option>
                <option value="DRAFT">임시저장</option>
                <option value="REQ">승인대기</option>
                <option value="REJ">반려</option>
                <option value="SENT">업체 확인대기</option>
                <option value="NODLV">납품 불가</option>
                <option value="INBOUND_WAIT">입고 대기 (전체)</option>
                <option value="ACK">입고대기</option>
                <option value="PART">부분입고</option>
                <option value="COMPLETED">입고완료 (전체)</option>
                <option value="RCV">입고완료</option>
                <option value="DONE">구매완료</option>
                <option value="CANCEL">취소</option>
              </select>
            </ScmField>
            <ScmField label="발주번호·품목 검색">
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="발주번호, 품목명, 초성"
                className="scm-input w-full"
              />
            </ScmField>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={handleExportExcel}
              className="scm-btn"
            >
              엑셀 다운로드
            </button>
            <button
              type="button"
              onClick={() => onNavigate("A02_NEW_ORDER", null)}
              className="scm-btn scm-btn-primary"
            >
              + 새 발주 등록
            </button>
          </div>
        </div>
      </section>

      <section className="scm-panel p-3 space-y-2">
        <div className="scm-grid-wrap">
          <table className="scm-grid">
            <thead>
              <tr>
                <th>발주번호</th>
                <th className="text-center">발주일</th>
                <th>업체명</th>
                <th className="text-right">품목수</th>
                <th className="text-right">최초발주금액</th>
                <th className="text-right">발주금액(VAT포함)</th>
                <th className="text-center">입고예정</th>
                <th>진행상태</th>
                <th className="text-center">발주자</th>
                <th className="text-right">확정금액(VAT포함)</th>
              </tr>
            </thead>
            <tbody>
              {filteredPos.length === 0 ? (
                <tr className="scm-row">
                  <td colSpan={10} className="text-center text-slate-500">
                    조회 조건에 해당하는 발주 내역이 없습니다.
                  </td>
                </tr>
              ) : (
                filteredPos.map((po) => {
                  const isExpanded = expandedPoNo === po.poNo;
                  const isAuthor = po.reqUserId === data.activeUser.userId;
                  const isEditing = editingPoNo === po.poNo;
                  const poLogs = data.poLogs
                    .filter((l) => l.poNo === po.poNo)
                    .sort((a, b) => a.logId - b.logId);
                  const historyOpen = Boolean(historyOpenMap[po.poNo]);

                  return (
                    <React.Fragment key={po.poNo}>
                      <tr
                        ref={(el) => {
                          rowRefs.current[po.poNo] = el;
                        }}
                        onClick={() => {
                          setExpandedPoNo((prev) =>
                            prev === po.poNo ? null : po.poNo
                          );
                          if (editingPoNo && editingPoNo !== po.poNo) {
                            setEditingPoNo(null);
                          }
                        }}
                        className={`scm-row cursor-pointer ${
                          isExpanded ? "scm-row-active" : ""
                        }`}
                      >
                        <td className="font-bold text-blue-900">
                          <span className="mr-1.5 text-slate-700">
                            {isExpanded ? "▼" : "▶"}
                          </span>
                          {po.poNo}
                        </td>
                        <td className="text-center">{po.poDt}</td>
                        <td className="font-bold">{po.vendorNm}</td>
                        <td className="text-right">{fmtNum(po.lineCnt)}종</td>
                        <td className="text-right text-slate-600">
                          {fmtKrw(po.origPoAmt)}
                        </td>
                        <td className="text-right font-bold">
                          {fmtKrw(po.poAmt)}
                        </td>
                        <td className="text-center">
                          {po.dueDt}
                          {po.promisedDt && po.promisedDt !== po.dueDt ? (
                            <span className="ml-1 text-[10px] font-bold text-amber-800">
                              (약속 {po.promisedDt})
                            </span>
                          ) : null}
                        </td>
                        <td>
                          <ScmStatusBadge
                            status={po.status}
                            closeYn={po.closeYn}
                            delayLabel={po.delayLabel}
                          />
                        </td>
                        <td className="text-center">
                          {po.reqUserNm}
                          {isAuthor ? (
                            <span className="ml-1 text-[10px] font-bold text-blue-800">
                              [본인]
                            </span>
                          ) : null}
                        </td>
                        <td className="text-right font-bold text-emerald-900">
                          {po.confAmt !== null ? fmtKrw(po.confAmt) : "-"}
                        </td>
                      </tr>

                      {isExpanded ? (
                        <tr className="scm-expand-row">
                          <td colSpan={10}>
                            <div className="space-y-3">
                              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                                <div className="p-2.5 rounded border border-blue-400 bg-blue-50 text-xs">
                                  <div className="font-bold text-blue-950">
                                    1단계 · 발주요청
                                  </div>
                                  <div className="text-[11px] text-slate-700 mt-0.5">
                                    {po.status === "DRAFT"
                                      ? `임시저장 (${po.regAt})`
                                      : `${po.regAt} · ${po.reqUserNm}`}
                                  </div>
                                </div>

                                <div
                                  className={`p-2.5 rounded border text-xs ${
                                    po.status === "REJ"
                                      ? "border-red-500 bg-red-50"
                                      : po.sendAt || po.apprAt
                                      ? "border-blue-400 bg-blue-50"
                                      : "border-slate-300 bg-slate-50"
                                  }`}
                                >
                                  <div className="font-bold text-slate-900">
                                    2단계 · 본사 승인·전송
                                  </div>
                                  <div className="text-[11px] text-slate-700 mt-0.5">
                                    {po.status === "REJ"
                                      ? `반려 (${po.apprAt || "-"})`
                                      : po.sendAt
                                      ? `${po.sendAt} (${po.sendNm || po.apprNm || "본사"})`
                                      : po.apprAt
                                      ? `${po.apprAt} (${po.apprNm || "본사"})`
                                      : "승인 대기"}
                                  </div>
                                </div>

                                <div
                                  className={`p-2.5 rounded border text-xs ${
                                    po.status === "NODLV"
                                      ? "border-red-500 bg-red-50"
                                      : po.ackAt
                                      ? "border-blue-400 bg-blue-50"
                                      : "border-slate-300 bg-slate-50"
                                  }`}
                                >
                                  <div className="font-bold text-slate-900">
                                    3단계 · 업체 확인
                                  </div>
                                  <div className="text-[11px] text-slate-700 mt-0.5">
                                    {po.status === "NODLV"
                                      ? `납품불가 (${po.nodlvAt || "-"})`
                                      : po.ackAt
                                      ? `${po.ackAt} (${po.ackNm || "업체 확인"})`
                                      : "확인 대기"}
                                  </div>
                                </div>

                                <div
                                  className={`p-2.5 rounded border text-xs ${
                                    po.status === "RCV" || po.status === "DONE"
                                      ? "border-emerald-500 bg-emerald-50"
                                      : po.status === "PART"
                                      ? "border-amber-500 bg-amber-50"
                                      : "border-slate-300 bg-slate-50"
                                  }`}
                                >
                                  <div className="font-bold text-slate-900">
                                    4단계 · 입고 완료
                                  </div>
                                  <div className="text-[11px] text-slate-700 mt-0.5">
                                    {po.status === "DONE"
                                      ? `구매확정 (${po.hqConfAt || po.lastGrDt || "-"})`
                                      : po.status === "RCV"
                                      ? `입고완료 (${po.lastGrDt || po.closeAt || "-"})`
                                      : po.status === "PART"
                                      ? `부분입고 (최근 ${po.lastGrDt || "-"})`
                                      : "입고 전"}
                                  </div>
                                </div>
                              </div>

                              {po.rejectReason ||
                              po.nodlvReason ||
                              po.originPoNo ||
                              po.replacementPoNo ||
                              po.vendorReplyNote ||
                              po.promisedDt ||
                              po.closeReason ||
                              po.cancelReason ? (
                                <div className="scm-subbar p-2.5 text-xs space-y-1">
                                  {po.rejectReason ? (
                                    <div className="text-red-800 font-bold">
                                      반려 사유: {po.rejectReason}
                                    </div>
                                  ) : null}
                                  {po.nodlvReason ? (
                                    <div className="text-red-800 font-bold">
                                      납품불가 사유: {po.nodlvReason}
                                    </div>
                                  ) : null}
                                  {po.originPoNo ? (
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-bold text-slate-700">
                                        원발주 번호:
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedPoNo(po.originPoNo)
                                        }
                                        className="text-blue-800 font-bold underline cursor-pointer"
                                      >
                                        {po.originPoNo}
                                      </button>
                                    </div>
                                  ) : null}
                                  {po.replacementPoNo ? (
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-bold text-slate-700">
                                        대체 재발주 번호:
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedPoNo(po.replacementPoNo)
                                        }
                                        className="text-blue-800 font-bold underline cursor-pointer"
                                      >
                                        {po.replacementPoNo}
                                      </button>
                                    </div>
                                  ) : null}
                                  {po.promisedDt ? (
                                    <div className="text-amber-900 font-bold">
                                      업체 회신 납품가능일: {po.promisedDt}
                                    </div>
                                  ) : null}
                                  {po.vendorReplyNote ? (
                                    <div className="text-slate-800">
                                      업체 회신 메모: {po.vendorReplyNote}
                                    </div>
                                  ) : null}
                                  {po.closeYn === "Y" && po.closeReason ? (
                                    <div className="text-amber-900">
                                      잔량 마감 사유: {po.closeReason} (
                                      {po.closeNm || "-"} · {po.closeAt || "-"})
                                    </div>
                                  ) : null}
                                  {po.cancelReason ? (
                                    <div className="text-slate-700">
                                      취소 사유: {po.cancelReason} (
                                      {po.cancelNm || "-"} ·{" "}
                                      {po.cancelAt || "-"})
                                    </div>
                                  ) : null}
                                </div>
                              ) : null}

                              {isEditing ? (
                                <div className="p-2.5 border-2 border-blue-600 rounded bg-blue-50/60 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                  <ScmField label="입고희망일 수정" required>
                                    <input
                                      type="date"
                                      min={data.currentDateKst}
                                      value={editDueDt}
                                      onChange={(e) =>
                                        setEditDueDt(e.target.value)
                                      }
                                      className="scm-input w-full"
                                    />
                                  </ScmField>
                                  <ScmField
                                    label="요청사항 수정"
                                    className="sm:col-span-2"
                                  >
                                    <input
                                      type="text"
                                      value={editMemo}
                                      onChange={(e) =>
                                        setEditMemo(e.target.value)
                                      }
                                      className="scm-input w-full"
                                    />
                                  </ScmField>
                                </div>
                              ) : null}

                              <div className="scm-grid-wrap">
                                <table className="scm-grid">
                                  <thead>
                                    <tr>
                                      <th className="w-10 text-center">순번</th>
                                      <th>품목명 · 규격</th>
                                      <th className="text-center">단위</th>
                                      <th className="text-center">과세</th>
                                      <th className="text-right">발주수량</th>
                                      <th className="text-right">단가</th>
                                      <th className="text-right">
                                        발주금액(VAT포함)
                                      </th>
                                      <th className="text-right">
                                        입고수량(순입고)
                                      </th>
                                      <th className="text-right">미입고잔량</th>
                                      <th className="text-right">
                                        확정금액(VAT포함)
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {po.lines.map((ln) => {
                                      const curQty = isEditing
                                        ? editQtys[ln.lineNo] ?? ln.qty
                                        : ln.qty;
                                      const calcAmt = isEditing
                                        ? calcLineAmounts(
                                            curQty,
                                            ln.unitPrice,
                                            ln.taxType
                                          ).totalAmt
                                        : ln.amt;

                                      return (
                                        <tr key={ln.lineNo} className="scm-row">
                                          <td className="text-center font-bold">
                                            {ln.lineNo}
                                          </td>
                                          <td>
                                            <span className="font-bold">
                                              {ln.itemNm}
                                            </span>
                                            <span className="ml-1.5 text-[11px] text-slate-500">
                                              ({ln.spec})
                                            </span>
                                          </td>
                                          <td className="text-center">
                                            {ln.unit}
                                          </td>
                                          <td className="text-center">
                                            {ln.taxType === "TAX"
                                              ? "과세"
                                              : "면세"}
                                          </td>
                                          <td className="text-right font-bold">
                                            {isEditing ? (
                                              <input
                                                type="number"
                                                min={1}
                                                value={curQty}
                                                onChange={(e) => {
                                                  const v = Math.max(
                                                    1,
                                                    Math.trunc(
                                                      Number(e.target.value) ||
                                                        1
                                                    )
                                                  );
                                                  setEditQtys((prev) => ({
                                                    ...prev,
                                                    [ln.lineNo]: v,
                                                  }));
                                                }}
                                                className="scm-input h-7 w-20 text-right font-bold"
                                              />
                                            ) : (
                                              fmtNum(ln.qty)
                                            )}
                                          </td>
                                          <td className="text-right">
                                            {fmtKrw(ln.unitPrice)}
                                          </td>
                                          <td className="text-right font-bold">
                                            {fmtKrw(calcAmt)}
                                          </td>
                                          <td className="text-right font-bold text-blue-900">
                                            {fmtNum(ln.netRcvQty)}
                                            {ln.returnQty > 0
                                              ? ` (반품 -${fmtNum(ln.returnQty)})`
                                              : ""}
                                          </td>
                                          <td className="text-right">
                                            {fmtNum(ln.remainQty)}
                                            {ln.closeQty > 0
                                              ? ` (마감 ${fmtNum(ln.closeQty)})`
                                              : ""}
                                          </td>
                                          <td className="text-right font-bold text-emerald-900">
                                            {fmtKrw(ln.confAmt)}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setHistoryOpenMap((prev) => ({
                                      ...prev,
                                      [po.poNo]: !prev[po.poNo],
                                    }))
                                  }
                                  className="scm-btn scm-btn-sm"
                                >
                                  처리 이력 ({poLogs.length}건){" "}
                                  {historyOpen ? "▲" : "▼"}
                                </button>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  {isAuthor && po.status === "DRAFT" ? (
                                    <>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          handleDeleteDraft(po.poNo)
                                        }
                                        className="scm-btn scm-btn-sm scm-btn-danger"
                                      >
                                        초안 삭제
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => onResumeDraft(po.poNo)}
                                        className="scm-btn scm-btn-sm scm-btn-primary"
                                      >
                                        이어서 작성
                                      </button>
                                    </>
                                  ) : null}

                                  {isAuthor &&
                                  (po.status === "REQ" ||
                                    po.status === "REJ") ? (
                                    isEditing ? (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => setEditingPoNo(null)}
                                          className="scm-btn scm-btn-sm"
                                        >
                                          수정 취소
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() =>
                                            handleSaveInlineEdit(po)
                                          }
                                          className="scm-btn scm-btn-sm scm-btn-primary"
                                        >
                                          {po.status === "REJ"
                                            ? "수정 후 재요청"
                                            : "수정 저장"}
                                        </button>
                                      </>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => startInlineEdit(po)}
                                          className="scm-btn scm-btn-sm"
                                        >
                                          수정
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => {
                                            setCancelModalPo(po);
                                            setCancelReason("");
                                          }}
                                          className="scm-btn scm-btn-sm scm-btn-danger"
                                        >
                                          발주 취소
                                        </button>
                                      </>
                                    )
                                  ) : null}

                                  {po.status === "ACK" ||
                                  po.status === "PART" ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onNavigate("A05_INBOUND_PROC", po.poNo)
                                      }
                                      className="scm-btn scm-btn-sm scm-btn-primary"
                                    >
                                      입고 확인
                                    </button>
                                  ) : null}
                                </div>
                              </div>

                              {historyOpen ? (
                                <div className="scm-grid-wrap">
                                  <table className="scm-grid">
                                    <thead>
                                      <tr>
                                        <th>일시</th>
                                        <th>구분</th>
                                        <th>상태</th>
                                        <th className="text-center">처리자</th>
                                        <th>상세</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {poLogs.map((lg) => (
                                        <tr key={lg.logId} className="scm-row">
                                          <td>{lg.createdAt}</td>
                                          <td className="font-bold">
                                            {lg.actionType}
                                          </td>
                                          <td>
                                            {lg.prevStatus || "-"} →{" "}
                                            {lg.nextStatus || "-"}
                                          </td>
                                          <td className="text-center">
                                            {lg.actorNm}
                                          </td>
                                          <td>{lg.detail}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              ) : null}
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
      </section>

      <div className="scm-audit-bar">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="whitespace-nowrap">
            조회 발주 <strong>{filteredPos.length}건</strong>
          </span>
          <span>|</span>
          <span className="whitespace-nowrap">
            발주금액 합계(VAT포함) <strong>{fmtKrw(summary.poAmt)}</strong>
          </span>
          <span>|</span>
          <span className="whitespace-nowrap text-emerald-900">
            확정금액 합계(VAT포함) <strong>{fmtKrw(summary.confAmt)}</strong>
          </span>
        </div>
        <span className="text-[11px] text-slate-600 whitespace-nowrap">
          발주번호 행 클릭 시 상세 아코디언 열림
        </span>
      </div>

      {cancelModalPo ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="scm-panel w-full max-w-md p-4 space-y-3 border-2 border-red-600">
            <div className="flex items-center justify-between pb-2 border-b border-slate-300">
              <h3 className="text-sm font-bold text-red-800 whitespace-nowrap">
                발주 취소 ({cancelModalPo.poNo})
              </h3>
              <button
                type="button"
                onClick={() => setCancelModalPo(null)}
                className="scm-btn scm-btn-sm"
              >
                닫기
              </button>
            </div>
            <ScmField label="발주 취소 사유" required>
              <textarea
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="메뉴 변경, 중복 발주 등 취소 사유 입력"
                className="scm-textarea w-full"
              />
            </ScmField>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelModalPo(null)}
                className="scm-btn"
              >
                닫기
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmCancelPo}
                className="scm-btn scm-btn-danger"
              >
                발주 취소 확정
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import type {
  ScmBootstrapPayload,
  ScmGrRecord,
} from "@/lib/scmDemoTypes";
import {
  exportScmExcelSheets,
  fmtKrw,
  fmtNum,
  type ScmActionResult,
} from "@/lib/scmClientApi";
import { createHangulMatcher } from "@/lib/hangulSearch";
import {
  ScmField,
  ScmStatementPreviewModal,
} from "../shared/ScmSharedUi";

export interface OrdererInboundHistProps {
  data: ScmBootstrapPayload;
  orgGrs: ScmGrRecord[];
  focusPoNo: string | null;
  busy: boolean;
  onAction: (
    action: string,
    body?: Record<string, unknown>
  ) => Promise<ScmActionResult>;
  onShowError: (msg: string) => void;
}

function addDaysIsoLocal(isoDate: string, diffDays: number): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2] + diffDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function OrdererInboundHistView({
  data,
  orgGrs,
  focusPoNo,
  busy,
  onAction,
  onShowError,
}: OrdererInboundHistProps) {
  const [fromDt, setFromDt] = useState(() =>
    addDaysIsoLocal(data.currentDateKst, -30)
  );
  const [toDt, setToDt] = useState(data.currentDateKst);
  const [vendorFilter, setVendorFilter] = useState("ALL");
  const [grTypeFilter, setGrTypeFilter] = useState<
    "ALL" | "INBOUND" | "RETURN_DEDUCT"
  >("ALL");
  const [diffFilter, setDiffFilter] = useState<
    "ALL" | "HAS_DIFF" | "CLOSED" | "BEFORE_HQ"
  >("ALL");
  const [keyword, setKeyword] = useState(focusPoNo || "");

  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    fileName: string;
    dataUrl: string;
    ocrSummary?: string | null;
  } | null>(null);

  const [editGr, setEditGr] = useState<ScmGrRecord | null>(null);
  const [editQty, setEditQty] = useState<number>(0);
  const [editReason, setEditReason] = useState("");

  useEffect(() => {
    if (focusPoNo) {
      setKeyword(focusPoNo);
    }
  }, [focusPoNo]);

  const filteredGrs = useMemo(() => {
    const matcher = createHangulMatcher(keyword);
    return [...orgGrs]
      .sort((a, b) => {
        if (a.grDt !== b.grDt) return b.grDt.localeCompare(a.grDt);
        return b.grId - a.grId;
      })
      .filter((gr) => {
        if (fromDt && gr.grDt < fromDt) return false;
        if (toDt && gr.grDt > toDt) return false;
        if (vendorFilter !== "ALL" && gr.vendorCd !== vendorFilter) {
          return false;
        }
        if (grTypeFilter !== "ALL" && gr.grType !== grTypeFilter) {
          return false;
        }
        if (diffFilter === "HAS_DIFF" && gr.diffQty === 0) return false;
        if (diffFilter === "CLOSED" && gr.closeYn !== "Y") return false;
        if (diffFilter === "BEFORE_HQ" && gr.hqConfYn !== "N") return false;
        return matcher.testAny([gr.grNo, gr.poNo, gr.itemNm, gr.vendorNm]);
      });
  }, [
    orgGrs,
    fromDt,
    toDt,
    vendorFilter,
    grTypeFilter,
    diffFilter,
    keyword,
  ]);

  const totals = useMemo(() => {
    let inboundAmt = 0;
    let deductAmt = 0;
    for (const gr of filteredGrs) {
      if (gr.grType === "RETURN_DEDUCT") {
        deductAmt += Math.abs(gr.grAmt);
      } else {
        inboundAmt += gr.grAmt;
      }
    }
    return {
      inboundAmt,
      deductAmt,
      netAmt: inboundAmt - deductAmt,
    };
  }, [filteredGrs]);

  const handleExportExcel = async () => {
    try {
      await exportScmExcelSheets(
        `입고내역_${data.activeUser.orgNm}_${data.currentDateKst}.xlsx`,
        [
          {
            sheetName: "입고내역",
            rows: filteredGrs.map((g) => ({
              입고번호: g.grNo,
              입고일: g.grDt,
              구분: g.grType === "RETURN_DEDUCT" ? "반품차감" : "정상입고",
              발주번호: g.poNo,
              공급업체: g.vendorNm,
              품목명: g.itemNm,
              단위: g.unit,
              발주량: g.poQty,
              입고량: g.grQty,
              차이수량: g.diffQty,
              잔량마감: g.closeYn === "Y" ? "잔량마감" : "-",
              차이사유: g.diffReason || "-",
              입고금액_VAT포함: g.grAmt,
              OCR검증: g.ocrVerifiedYn === "Y" ? "검증완료" : "미검증",
              본사확인: g.hqConfYn === "Y" ? "본사확정" : "확인전",
              검수자: g.inspNm,
            })),
          },
        ]
      );
    } catch (err) {
      onShowError(
        err instanceof Error
          ? err.message
          : "엑셀 내보내기 처리 중 오류가 발생했습니다."
      );
    }
  };

  const openEditModal = (gr: ScmGrRecord) => {
    setEditGr(gr);
    setEditQty(gr.grQty);
    setEditReason(gr.diffReason || "");
  };

  const handleSubmitEditGr = async () => {
    if (!editGr) return;
    const poObj = data.pos.find((p) => p.poNo === editGr.poNo);
    const poLine = poObj?.lines.find((l) => l.lineNo === editGr.lineNo);
    const otherInboundQty = orgGrs
      .filter(
        (g) =>
          g.poNo === editGr.poNo &&
          g.lineNo === editGr.lineNo &&
          g.grType === "INBOUND" &&
          g.grId !== editGr.grId
      )
      .reduce((acc, g) => acc + g.grQty, 0);
    const closeQty = poLine?.closeQty ?? 0;
    const maxAllowedQty = Math.max(
      0,
      editGr.poQty - otherInboundQty - closeQty
    );
    if (editQty <= 0 || editQty > maxAllowedQty) {
      onShowError(`수정 수량은 1 ~ ${maxAllowedQty} 범위로 입력해주세요.`);
      return;
    }
    if (editQty < maxAllowedQty && !editReason.trim()) {
      onShowError("잔여 발주량 대비 부족 입고 시 차이 사유를 입력해주세요.");
      return;
    }
    const res = await onAction("UPDATE_GR_BEFORE_HQ", {
      grId: editGr.grId,
      grNo: editGr.grNo,
      poNo: editGr.poNo,
      lineNo: editGr.lineNo,
      newGrQty: editQty,
      grQty: editQty,
      diffReason: editReason.trim(),
    });
    if (!res.ok) {
      onShowError(res.error || "입고 수량 수정에 실패했습니다.");
      return;
    }
    setEditGr(null);
  };

  return (
    <div className="space-y-3">
      <section className="scm-panel p-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 flex-1 min-w-[280px]">
            <ScmField label="입고일 시작">
              <input
                type="date"
                value={fromDt}
                onChange={(e) => setFromDt(e.target.value)}
                className="scm-input w-full"
              />
            </ScmField>
            <ScmField label="입고일 종료">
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
            <ScmField label="입고 구분">
              <select
                value={grTypeFilter}
                onChange={(e) =>
                  setGrTypeFilter(
                    e.target.value as "ALL" | "INBOUND" | "RETURN_DEDUCT"
                  )
                }
                className="scm-select w-full"
              >
                <option value="ALL">전체</option>
                <option value="INBOUND">정상입고</option>
                <option value="RETURN_DEDUCT">반품차감</option>
              </select>
            </ScmField>
            <ScmField label="차이·확인 필터">
              <select
                value={diffFilter}
                onChange={(e) =>
                  setDiffFilter(
                    e.target.value as
                      | "ALL"
                      | "HAS_DIFF"
                      | "CLOSED"
                      | "BEFORE_HQ"
                  )
                }
                className="scm-select w-full"
              >
                <option value="ALL">전체</option>
                <option value="HAS_DIFF">차이 있음</option>
                <option value="CLOSED">잔량마감 건</option>
                <option value="BEFORE_HQ">본사 확인 전</option>
              </select>
            </ScmField>
            <ScmField label="번호·품목 검색">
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
            {keyword ? (
              <button
                type="button"
                onClick={() => setKeyword("")}
                className="scm-btn"
              >
                검색 초기화
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleExportExcel}
              className="scm-btn"
            >
              엑셀 다운로드
            </button>
          </div>
        </div>
      </section>

      <section className="scm-panel p-3 space-y-2">
        <div className="scm-grid-wrap">
          <table className="scm-grid">
            <thead>
              <tr>
                <th className="text-center">명세서 · 수정</th>
                <th>입고번호</th>
                <th className="text-center">입고일</th>
                <th className="text-center">구분</th>
                <th>발주번호</th>
                <th>업체</th>
                <th>품목</th>
                <th className="text-right">발주량</th>
                <th className="text-right">입고량</th>
                <th className="text-right">차이</th>
                <th className="text-right">입고금액</th>
                <th className="text-center">OCR검증</th>
                <th className="text-center">본사확인</th>
              </tr>
            </thead>
            <tbody>
              {filteredGrs.length === 0 ? (
                <tr className="scm-row">
                  <td colSpan={13} className="text-center text-slate-500">
                    조회 조건에 해당하는 입고 내역이 없습니다.
                  </td>
                </tr>
              ) : (
                filteredGrs.map((gr) => (
                  <tr key={gr.grId} className="scm-row">
                    <td>
                      <div className="flex items-center gap-1">
                        {gr.attachDataUrl ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewDoc({
                                title: `거래명세서 (${gr.grNo})`,
                                fileName: gr.attachName,
                                dataUrl: gr.attachDataUrl,
                                ocrSummary: gr.ocrSummary,
                              })
                            }
                            className="scm-btn scm-btn-sm"
                          >
                            명세서 보기
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400 px-2">
                            첨부없음
                          </span>
                        )}
                        {gr.hqConfYn === "N" && gr.grType === "INBOUND" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openEditModal(gr)}
                            className="scm-btn scm-btn-sm scm-btn-warning"
                          >
                            수량 수정
                          </button>
                        ) : null}
                      </div>
                    </td>
                    <td className="font-bold">{gr.grNo}</td>
                    <td className="text-center">{gr.grDt}</td>
                    <td className="text-center">
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded ${
                          gr.grType === "RETURN_DEDUCT"
                            ? "bg-red-100 text-red-900 border-red-600"
                            : "bg-emerald-100 text-emerald-900 border-emerald-600"
                        }`}
                      >
                        {gr.grType === "RETURN_DEDUCT"
                          ? "반품차감"
                          : "정상입고"}
                      </span>
                    </td>
                    <td className="font-bold text-blue-900">{gr.poNo}</td>
                    <td>{gr.vendorNm}</td>
                    <td>
                      <span className="font-bold">{gr.itemNm}</span>
                      {gr.diffReason ? (
                        <span className="ml-1.5 text-[11px] text-amber-800">
                          [{gr.diffReason}]
                        </span>
                      ) : null}
                    </td>
                    <td className="text-right">
                      {fmtNum(gr.poQty)} {gr.unit}
                    </td>
                    <td className="text-right font-bold">
                      {fmtNum(gr.grQty)} {gr.unit}
                    </td>
                    <td className="text-right">
                      <span
                        className={`font-bold ${
                          gr.diffQty < 0 ? "text-amber-800" : "text-slate-700"
                        }`}
                      >
                        {fmtNum(gr.diffQty)}
                      </span>
                      {gr.closeYn === "Y" ? (
                        <span className="ml-1 inline-flex items-center px-1 py-0.5 text-[10px] font-bold border rounded bg-slate-200 text-slate-800 border-slate-500">
                          잔량마감
                        </span>
                      ) : null}
                    </td>
                    <td className="text-right font-bold">
                      {fmtKrw(gr.grAmt)}
                    </td>
                    <td className="text-center">
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded ${
                          gr.ocrVerifiedYn === "Y"
                            ? "bg-blue-100 text-blue-900 border-blue-600"
                            : "bg-slate-100 text-slate-600 border-slate-300"
                        }`}
                      >
                        {gr.ocrVerifiedYn === "Y" ? "OCR검증" : "일반첨부"}
                      </span>
                    </td>
                    <td className="text-center">
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded ${
                          gr.hqConfYn === "Y"
                            ? "bg-emerald-800 text-white border-emerald-900"
                            : "bg-amber-100 text-amber-900 border-amber-500"
                        }`}
                      >
                        {gr.hqConfYn === "Y" ? "본사확정" : "확인전"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="scm-audit-bar">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="whitespace-nowrap">
            조회 건수 <strong>{filteredGrs.length}건</strong>
          </span>
          <span>|</span>
          <span className="whitespace-nowrap">
            정상입고액 {fmtKrw(totals.inboundAmt)} − 반품차감액{" "}
            {fmtKrw(totals.deductAmt)} ={" "}
            <strong className="text-blue-950">
              순입고 확정금액(VAT포함) {fmtKrw(totals.netAmt)}
            </strong>
          </span>
        </div>
        <span className="text-[11px] text-slate-600 whitespace-nowrap">
          본사 확인 전 건만 수량 수정 가능
        </span>
      </div>

      {editGr ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="scm-panel w-full max-w-md p-4 space-y-3 border-2 border-amber-600">
            <div className="flex items-center justify-between pb-2 border-b border-slate-300">
              <h3 className="text-sm font-bold whitespace-nowrap">
                입고 수량 수정 ({editGr.grNo})
              </h3>
              <button
                type="button"
                onClick={() => setEditGr(null)}
                className="scm-btn scm-btn-sm"
              >
                닫기
              </button>
            </div>
            <div className="scm-subbar p-2.5 text-xs space-y-1">
              <div>
                품목: <strong>{editGr.itemNm}</strong> ({editGr.vendorNm})
              </div>
              <div>
                발주량: <strong>{fmtNum(editGr.poQty)}</strong> {editGr.unit} /
                현재 입고량: <strong>{fmtNum(editGr.grQty)}</strong>{" "}
                {editGr.unit}
              </div>
            </div>
            <ScmField label="변경 입고수량" required>
              <input
                type="number"
                min={1}
                max={editGr.poQty}
                value={editQty}
                onChange={(e) =>
                  setEditQty(
                    Math.max(0, Math.trunc(Number(e.target.value) || 0))
                  )
                }
                className="scm-input w-full font-bold"
              />
            </ScmField>
            <ScmField
              label="차이·수정 사유"
              required={editQty < editGr.poQty}
            >
              <input
                type="text"
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="검수 수량 정정 사유 입력"
                className="scm-input w-full"
              />
            </ScmField>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditGr(null)}
                className="scm-btn"
              >
                취소
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSubmitEditGr}
                className="scm-btn scm-btn-primary"
              >
                수량 수정 저장
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {previewDoc ? (
        <ScmStatementPreviewModal
          title={previewDoc.title}
          fileName={previewDoc.fileName}
          dataUrl={previewDoc.dataUrl}
          ocrSummary={previewDoc.ocrSummary}
          onClose={() => setPreviewDoc(null)}
        />
      ) : null}
    </div>
  );
}

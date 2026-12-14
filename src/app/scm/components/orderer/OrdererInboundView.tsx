"use client";

import React, { useEffect, useMemo, useState } from "react";
import type {
  ScmBootstrapPayload,
  ScmGrRecord,
  ScmOcrVerificationResult,
  ScmOrdererMenuKey,
  ScmPoHeader,
} from "@/lib/scmDemoTypes";
import {
  calcLineAmounts,
  fmtKrw,
  fmtNum,
  runScmStatementOcr,
  type ScmActionResult,
} from "@/lib/scmClientApi";
import { createHangulMatcher } from "@/lib/hangulSearch";
import {
  buildSampleStatementImage,
  ScmField,
  ScmStatementPreviewModal,
  ScmStatusBadge,
} from "../shared/ScmSharedUi";

export interface OrdererInboundProcProps {
  data: ScmBootstrapPayload;
  orgPos: ScmPoHeader[];
  orgGrs: ScmGrRecord[];
  focusPoNo: string | null;
  busy: boolean;
  onAction: (
    action: string,
    body?: Record<string, unknown>
  ) => Promise<ScmActionResult>;
  onNavigate: (menu: ScmOrdererMenuKey, focusPoNo?: string | null) => void;
  onShowError: (msg: string) => void;
}

export function OrdererInboundProcSection({
  data,
  orgPos,
  orgGrs,
  focusPoNo,
  busy,
  onAction,
  onNavigate,
  onShowError,
}: OrdererInboundProcProps) {
  const inboundTargetPos = useMemo(
    () =>
      orgPos
        .filter((p) => p.status === "ACK" || p.status === "PART")
        .sort((a, b) => a.dueDt.localeCompare(b.dueDt)),
    [orgPos]
  );

  const [poSearchKw, setPoSearchKw] = useState("");
  const [selectedPoNo, setSelectedPoNo] = useState<string>(() => {
    if (
      focusPoNo &&
      inboundTargetPos.some((p) => p.poNo === focusPoNo)
    ) {
      return focusPoNo;
    }
    return inboundTargetPos[0]?.poNo || "";
  });

  const [grDt, setGrDt] = useState(data.currentDateKst);
  const [lineInputs, setLineInputs] = useState<
    Record<number, { qty: number; reason: string }>
  >({});

  // 거래명세서 첨부 및 OCR 판독 상태
  const [attachName, setAttachName] = useState("");
  const [attachMime, setAttachMime] = useState("");
  const [attachDataUrl, setAttachDataUrl] = useState("");
  const [rawTextHint, setRawTextHint] = useState("");
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrResult, setOcrResult] = useState<ScmOcrVerificationResult | null>(
    null
  );

  // 명세서 미리보기 모달
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    fileName: string;
    dataUrl: string;
    ocrSummary?: string | null;
  } | null>(null);

  // 잔량 마감 모달
  const [shortCloseModalOpen, setShortCloseModalOpen] = useState(false);
  const [shortCloseReason, setShortCloseReason] = useState("");

  useEffect(() => {
    if (
      focusPoNo &&
      inboundTargetPos.some((p) => p.poNo === focusPoNo)
    ) {
      setSelectedPoNo(focusPoNo);
    } else if (
      !inboundTargetPos.some((p) => p.poNo === selectedPoNo)
    ) {
      setSelectedPoNo(inboundTargetPos[0]?.poNo || "");
    }
  }, [focusPoNo, inboundTargetPos, selectedPoNo]);

  const filteredTargetPos = useMemo(() => {
    const matcher = createHangulMatcher(poSearchKw);
    return inboundTargetPos.filter((p) =>
      matcher.testAny([p.poNo, p.vendorNm, p.repItemNm])
    );
  }, [inboundTargetPos, poSearchKw]);

  const selectedPo = useMemo(
    () => inboundTargetPos.find((p) => p.poNo === selectedPoNo) || null,
    [inboundTargetPos, selectedPoNo]
  );

  const savedDraft = useMemo(
    () =>
      selectedPo
        ? data.grDrafts.find((d) => d.poNo === selectedPo.poNo) || null
        : null,
    [data.grDrafts, selectedPo]
  );

  // 발주 선택 변경 시 임시저장 또는 남은 수량 초기화
  useEffect(() => {
    if (!selectedPo) {
      setLineInputs({});
      setAttachName("");
      setAttachMime("");
      setAttachDataUrl("");
      setRawTextHint("");
      setOcrResult(null);
      return;
    }

    const draft = data.grDrafts.find((d) => d.poNo === selectedPo.poNo);
    if (draft) {
      setGrDt(
        draft.grDt && draft.grDt <= data.currentDateKst
          ? draft.grDt
          : data.currentDateKst
      );
      const restored: Record<number, { qty: number; reason: string }> = {};
      for (const ln of selectedPo.lines) {
        const entry = draft.quantitiesJson[ln.lineNo];
        restored[ln.lineNo] = {
          qty: entry !== undefined ? entry.qty : ln.remainQty,
          reason: entry?.reason || "",
        };
      }
      setLineInputs(restored);
    } else {
      setGrDt(data.currentDateKst);
      const defaults: Record<number, { qty: number; reason: string }> = {};
      for (const ln of selectedPo.lines) {
        defaults[ln.lineNo] = { qty: ln.remainQty, reason: "" };
      }
      setLineInputs(defaults);
    }

    setAttachName("");
    setAttachMime("");
    setAttachDataUrl("");
    setRawTextHint("");
    setOcrResult(null);
  }, [selectedPo?.poNo, data.grDrafts, data.currentDateKst, selectedPo]);

  const poGrHistory = useMemo(() => {
    if (!selectedPo) return [];
    return orgGrs
      .filter((g) => g.poNo === selectedPo.poNo)
      .sort((a, b) => a.seq - b.seq || a.grId - b.grId);
  }, [orgGrs, selectedPo]);

  const handleBulkFillRemain = () => {
    if (!selectedPo) return;
    const next: Record<number, { qty: number; reason: string }> = {};
    for (const ln of selectedPo.lines) {
      next[ln.lineNo] = {
        qty: ln.remainQty,
        reason: "",
      };
    }
    setLineInputs(next);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === "string" ? reader.result : "";
      setAttachName(file.name);
      setAttachMime(file.type || "image/png");
      setAttachDataUrl(url);
      setRawTextHint("");
      setOcrResult(null);
    };
    reader.onerror = () => {
      onShowError("첨부파일 읽기에 실패했습니다.");
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateSampleStatement = () => {
    if (!selectedPo) {
      onShowError("입고 대상 발주서를 먼저 선택해주세요.");
      return;
    }
    const sample = buildSampleStatementImage({
      poNo: selectedPo.poNo,
      vendorNm: selectedPo.vendorNm,
      orgNm: selectedPo.orgNm,
      grDt: grDt || data.currentDateKst,
      lines: selectedPo.lines,
    });
    setAttachName(sample.fileName);
    setAttachMime("image/png");
    setAttachDataUrl(sample.dataUrl);
    setRawTextHint(sample.rawTextHint);
    setOcrResult(null);
  };

  const handleRunOcr = async () => {
    if (!selectedPo) {
      onShowError("입고 대상 발주서를 먼저 선택해주세요.");
      return;
    }
    if (!attachDataUrl) {
      onShowError("거래명세서 파일을 먼저 첨부하거나 시연용 명세서를 생성해주세요.");
      return;
    }
    setOcrLoading(true);
    try {
      const result = await runScmStatementOcr({
        poNo: selectedPo.poNo,
        fileDataUrl: attachDataUrl,
        fileName: attachName || "statement.png",
        rawTextHint: rawTextHint || undefined,
      });
      setOcrResult(result);
    } catch (err) {
      onShowError(
        err instanceof Error
          ? err.message
          : "거래명세서 OCR 판독 중 오류가 발생했습니다."
      );
    } finally {
      setOcrLoading(false);
    }
  };

  const handleApplyOcrQuantities = () => {
    if (!selectedPo || !ocrResult) return;
    setLineInputs((prev) => {
      const next = { ...prev };
      for (const item of ocrResult.items) {
        if (item.matchedLineNo !== null) {
          const ln = selectedPo.lines.find(
            (l) => l.lineNo === item.matchedLineNo
          );
          if (!ln) continue;
          const prevReason = next[ln.lineNo]?.reason || "";
          const detected = Math.max(0, Math.trunc(item.detectedQty));
          next[ln.lineNo] = {
            qty: detected,
            reason:
              detected < ln.remainQty && !prevReason
                ? "명세서 판독 수량 부족 입고"
                : prevReason,
          };
        }
      }
      return next;
    });
  };

  const summaryCalc = useMemo(() => {
    if (!selectedPo) {
      return {
        sumPoQty: 0,
        sumPrevQty: 0,
        sumRemainQty: 0,
        sumInputQty: 0,
        sumAfterRemain: 0,
        thisInboundAmt: 0,
        hasExceedError: false,
        hasMissingDiffReason: false,
      };
    }

    let sumPoQty = 0;
    let sumPrevQty = 0;
    let sumRemainQty = 0;
    let sumInputQty = 0;
    let thisInboundAmt = 0;
    let hasExceedError = false;
    let hasMissingDiffReason = false;

    for (const ln of selectedPo.lines) {
      const inp = lineInputs[ln.lineNo] || { qty: 0, reason: "" };
      const qty = Math.max(0, Math.trunc(Number(inp.qty) || 0));
      sumPoQty += ln.qty;
      sumPrevQty += ln.netRcvQty;
      sumRemainQty += ln.remainQty;
      sumInputQty += qty;

      if (qty > ln.remainQty) {
        hasExceedError = true;
      }
      if (ln.remainQty > 0 && qty < ln.remainQty && !inp.reason.trim()) {
        hasMissingDiffReason = true;
      }

      const amts = calcLineAmounts(qty, ln.unitPrice, ln.taxType);
      thisInboundAmt += amts.totalAmt;
    }

    return {
      sumPoQty,
      sumPrevQty,
      sumRemainQty,
      sumInputQty,
      sumAfterRemain: Math.max(0, sumRemainQty - sumInputQty),
      thisInboundAmt,
      hasExceedError,
      hasMissingDiffReason,
    };
  }, [selectedPo, lineInputs]);

  const buildOcrSummaryText = (): string | null => {
    if (!ocrResult) return null;
    const matchCnt = ocrResult.items.filter(
      (i) => i.matchStatus === "일치"
    ).length;
    const diffCnt = ocrResult.items.filter(
      (i) => i.matchStatus === "수량차이"
    ).length;
    const unmatchCnt = ocrResult.items.filter(
      (i) => i.matchStatus === "미매칭"
    ).length;
    return `문서 ${ocrResult.docNo} | 일치 ${matchCnt}건 · 수량차이 ${diffCnt}건 · 미매칭 ${unmatchCnt}건 (${ocrResult.engineMode})`;
  };

  const handleSaveDraft = async () => {
    if (!selectedPo) return;
    if (!grDt || grDt > data.currentDateKst) {
      onShowError("입고일자는 오늘 이하 날짜만 선택할 수 있습니다.");
      return;
    }
    if (summaryCalc.hasExceedError) {
      onShowError("남은 수량을 초과한 품목이 있어 저장할 수 없습니다.");
      return;
    }

    const quantitiesJson: Record<number, { qty: number; reason: string }> = {};
    const linesPayload = selectedPo.lines.map((ln) => {
      const inp = lineInputs[ln.lineNo] || { qty: 0, reason: "" };
      const safeQty = Math.max(0, Math.trunc(Number(inp.qty) || 0));
      quantitiesJson[ln.lineNo] = {
        qty: safeQty,
        reason: inp.reason.trim(),
      };
      return {
        lineNo: ln.lineNo,
        itemCd: ln.itemCd,
        grQty: safeQty,
        qty: safeQty,
        diffReason: inp.reason.trim(),
        reason: inp.reason.trim(),
      };
    });

    const res = await onAction("SAVE_GR_DRAFT", {
      poNo: selectedPo.poNo,
      orgCd: selectedPo.orgCd,
      grDt,
      quantitiesJson,
      lines: linesPayload,
    });

    if (!res.ok) {
      onShowError(res.error || "입고 임시저장에 실패했습니다.");
    }
  };

  const handleSubmitInbound = async () => {
    if (!selectedPo) return;
    if (!grDt || grDt > data.currentDateKst) {
      onShowError("입고일자는 오늘 이하 날짜만 입력할 수 있습니다.");
      return;
    }
    if (summaryCalc.hasExceedError) {
      onShowError(
        "실입고 수량이 남은 수량을 초과한 품목이 있습니다. 수량을 수정해주세요."
      );
      return;
    }
    if (summaryCalc.sumInputQty <= 0) {
      onShowError("금회 실입고 수량을 1개 이상 입력해주세요.");
      return;
    }
    if (summaryCalc.hasMissingDiffReason) {
      onShowError(
        "남은 수량보다 적게 입고된 품목의 차이 사유를 모두 입력해주세요."
      );
      return;
    }
    if (!attachDataUrl) {
      onShowError(
        "거래명세서 첨부가 필수입니다. 파일 업로드 또는 시연용 명세서 생성을 진행해주세요."
      );
      return;
    }

    const ocrSummary = buildOcrSummaryText();
    const quantitiesJson: Record<number, { qty: number; reason: string }> = {};
    const linesPayload = selectedPo.lines.map((ln) => {
      const inp = lineInputs[ln.lineNo] || { qty: 0, reason: "" };
      const safeQty = Math.max(0, Math.trunc(Number(inp.qty) || 0));
      const diffQty = safeQty - ln.remainQty;
      quantitiesJson[ln.lineNo] = {
        qty: safeQty,
        reason: inp.reason.trim(),
      };
      return {
        lineNo: ln.lineNo,
        itemCd: ln.itemCd,
        grQty: safeQty,
        qty: safeQty,
        diffQty,
        diffReason: inp.reason.trim(),
        reason: inp.reason.trim(),
      };
    });

    const res = await onAction("SUBMIT_INBOUND_GR", {
      poNo: selectedPo.poNo,
      orgCd: selectedPo.orgCd,
      grDt,
      attachName: attachName || `거래명세서_${selectedPo.poNo}.png`,
      attachMime: attachMime || "image/png",
      attachDataUrl,
      ocrVerifiedYn: ocrResult ? "Y" : "N",
      ocrSummary,
      quantitiesJson,
      lines: linesPayload,
    });

    if (!res.ok) {
      onShowError(res.error || "입고 확인 완료 처리에 실패했습니다.");
      return;
    }

    onNavigate("A06_INBOUND_HIST", selectedPo.poNo);
  };

  const handleSubmitShortClose = async () => {
    if (!selectedPo) return;
    const reason = shortCloseReason.trim();
    if (!reason) {
      onShowError("잔량 마감 사유를 입력해주세요.");
      return;
    }
    const res = await onAction("SHORT_CLOSE_PO", {
      poNo: selectedPo.poNo,
      reason,
      closeReason: reason,
    });
    if (!res.ok) {
      onShowError(res.error || "잔량 마감 처리에 실패했습니다.");
      return;
    }
    setShortCloseModalOpen(false);
    setShortCloseReason("");
    onNavigate("A03_ORDER_LIST", selectedPo.poNo);
  };

  return (
    <div className="space-y-3">
      {/* 상단 스코프 및 검수 정보 */}
      <section className="scm-panel p-3 space-y-2.5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 flex-1 min-w-[280px]">
            <ScmField label="발주번호·업체 검색">
              <input
                type="text"
                value={poSearchKw}
                onChange={(e) => setPoSearchKw(e.target.value)}
                placeholder="발주번호, 업체명, 초성"
                className="scm-input w-full"
              />
            </ScmField>
            <ScmField label="입고 대상 발주 선택" required>
              <select
                value={selectedPoNo}
                onChange={(e) => setSelectedPoNo(e.target.value)}
                className="scm-select w-full font-bold"
              >
                {filteredTargetPos.length === 0 ? (
                  <option value="">입고 대기 중인 발주 없음</option>
                ) : (
                  filteredTargetPos.map((p) => (
                    <option key={p.poNo} value={p.poNo}>
                      {p.poNo} · {p.vendorNm} ({p.dueDt})
                    </option>
                  ))
                )}
              </select>
            </ScmField>
            <ScmField label="입고일자" required>
              <input
                type="date"
                max={data.currentDateKst}
                value={grDt}
                onChange={(e) => setGrDt(e.target.value)}
                className="scm-input w-full"
              />
            </ScmField>
            <ScmField label="검수자">
              <input
                type="text"
                disabled
                value={`${data.activeUser.userNm} (${data.activeUser.orgNm})`}
                className="scm-input w-full opacity-80"
              />
            </ScmField>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            {savedDraft ? (
              <span className="inline-flex items-center px-2 py-1 text-[11px] font-bold border rounded bg-amber-100 text-amber-900 border-amber-500 whitespace-nowrap">
                임시저장 불러옴 ({savedDraft.savedAt})
              </span>
            ) : null}
            <button
              type="button"
              disabled={!selectedPo || busy}
              onClick={handleBulkFillRemain}
              className="scm-btn"
            >
              남은 수량 일괄 입력
            </button>
          </div>
        </div>

        {selectedPo ? (
          <div className="scm-subbar px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className="whitespace-nowrap">
                발주번호: <strong className="text-blue-900">{selectedPo.poNo}</strong>
              </span>
              <span className="whitespace-nowrap">
                공급업체: <strong>{selectedPo.vendorNm}</strong>
              </span>
              <span className="whitespace-nowrap">
                입고예정일: <strong>{selectedPo.dueDt}</strong>
              </span>
              <ScmStatusBadge
                status={selectedPo.status}
                closeYn={selectedPo.closeYn}
                delayLabel={selectedPo.delayLabel}
              />
            </div>
            <span className="font-bold whitespace-nowrap">
              발주금액(VAT포함): {fmtKrw(selectedPo.poAmt)}
            </span>
          </div>
        ) : null}
      </section>

      {!selectedPo ? (
        <section className="scm-panel p-8 text-center text-xs text-slate-600">
          현재 입고 확인 대기 상태인 발주 건이 없습니다.
        </section>
      ) : (
        <>
          {/* 입고 품목 검수 그리드 */}
          <section className="scm-panel p-3 space-y-2">
            <h2 className="text-xs font-bold text-slate-900 whitespace-nowrap">
              입고 검수 품목 내역
            </h2>
            <div className="scm-grid-wrap">
              <table className="scm-grid">
                <thead>
                  <tr>
                    <th className="w-12 text-center">순번</th>
                    <th>품목명</th>
                    <th className="text-center">단위</th>
                    <th className="text-right">발주수량</th>
                    <th className="text-right">이전 입고</th>
                    <th className="text-right">남은 수량</th>
                    <th className="text-center">실입고 입력</th>
                    <th className="text-right">차이</th>
                    <th>차이 사유</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedPo.lines.map((ln) => {
                    const inp = lineInputs[ln.lineNo] || {
                      qty: 0,
                      reason: "",
                    };
                    const inputQty = Math.max(
                      0,
                      Math.trunc(Number(inp.qty) || 0)
                    );
                    const diff = inputQty - ln.remainQty;
                    const isExceed = inputQty > ln.remainQty;
                    const needReason = ln.remainQty > 0 && diff < 0;

                    return (
                      <tr
                        key={ln.lineNo}
                        className={`scm-row ${
                          isExceed ? "scm-row-alert" : ""
                        }`}
                      >
                        <td className="text-center font-bold">{ln.lineNo}</td>
                        <td>
                          <span className="font-bold">{ln.itemNm}</span>
                          <span className="ml-1.5 text-[11px] text-slate-500">
                            ({ln.spec})
                          </span>
                        </td>
                        <td className="text-center">{ln.unit}</td>
                        <td className="text-right">{fmtNum(ln.qty)}</td>
                        <td className="text-right">{fmtNum(ln.netRcvQty)}</td>
                        <td className="text-right font-bold text-blue-900">
                          {fmtNum(ln.remainQty)}
                        </td>
                        <td className="text-center">
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              max={ln.remainQty}
                              disabled={ln.remainQty === 0}
                              value={inp.qty}
                              onChange={(e) => {
                                const val = Math.max(
                                  0,
                                  Math.trunc(Number(e.target.value) || 0)
                                );
                                setLineInputs((prev) => ({
                                  ...prev,
                                  [ln.lineNo]: {
                                    qty: val,
                                    reason: prev[ln.lineNo]?.reason || "",
                                  },
                                }));
                              }}
                              className={`scm-input h-7 w-20 text-right font-bold ${
                                isExceed ? "border-red-600 text-red-700" : ""
                              }`}
                            />
                            {isExceed ? (
                              <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded bg-red-600 text-white border-red-700 whitespace-nowrap">
                                남은 수량 초과
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td
                          className={`text-right font-bold ${
                            diff < 0
                              ? "text-amber-800"
                              : diff > 0
                              ? "text-red-700"
                              : "text-emerald-800"
                          }`}
                        >
                          {diff > 0 ? `+${fmtNum(diff)}` : fmtNum(diff)}
                        </td>
                        <td>
                          <input
                            type="text"
                            value={inp.reason}
                            onChange={(e) => {
                              const val = e.target.value;
                              setLineInputs((prev) => ({
                                ...prev,
                                [ln.lineNo]: {
                                  qty: prev[ln.lineNo]?.qty ?? ln.remainQty,
                                  reason: val,
                                },
                              }));
                            }}
                            placeholder={
                              needReason
                                ? "차이 사유 필수 입력 (분할배송/결품 등)"
                                : "특이사항 메모"
                            }
                            className={`scm-input h-7 w-full min-w-[180px] ${
                              needReason && !inp.reason.trim()
                                ? "border-red-600 bg-red-50"
                                : ""
                            }`}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* 거래명세서 첨부 & AI OCR 판독 대조 */}
          <section className="scm-panel p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-bold text-slate-900 whitespace-nowrap">
                  거래명세서 첨부 및 OCR 판독 대조
                </h2>
                <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded bg-red-100 text-red-900 border-red-500 whitespace-nowrap">
                  입고 완료 시 첨부 필수
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy || ocrLoading}
                  onClick={handleGenerateSampleStatement}
                  className="scm-btn scm-btn-sm"
                >
                  시연용 명세서 이미지 생성·첨부
                </button>
                <button
                  type="button"
                  disabled={busy || ocrLoading || !attachDataUrl}
                  onClick={handleRunOcr}
                  className="scm-btn scm-btn-sm scm-btn-primary"
                >
                  {ocrLoading ? "OCR 판독 중..." : "거래명세서 OCR 판독 대조"}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
              <div className="space-y-2">
                <ScmField label="거래명세서 파일 업로드" required>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleFileUpload}
                    className="scm-input w-full py-1"
                  />
                </ScmField>

                {attachDataUrl ? (
                  <div className="scm-subbar p-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="truncate font-bold text-emerald-900">
                      첨부됨: {attachName}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewDoc({
                          title: "첨부 거래명세서 확인",
                          fileName: attachName,
                          dataUrl: attachDataUrl,
                          ocrSummary: buildOcrSummaryText(),
                        })
                      }
                      className="scm-btn scm-btn-sm"
                    >
                      명세서 보기
                    </button>
                  </div>
                ) : (
                  <div className="scm-subbar p-2.5 text-xs text-slate-600">
                    첨부된 명세서가 없습니다. 파일을 선택하거나 우측 상단
                    [시연용 명세서 이미지 생성·첨부]를 실행하세요.
                  </div>
                )}
              </div>

              {/* OCR 판독 결과 대조 패널 */}
              <div className="space-y-2">
                {ocrResult ? (
                  <div className="border border-blue-500 rounded bg-white p-2.5 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded bg-blue-100 text-blue-900 border-blue-600 whitespace-nowrap">
                          OCR 판독 완료 ({ocrResult.engineMode})
                        </span>
                        <span className="font-bold whitespace-nowrap">
                          {ocrResult.docNo} · {ocrResult.vendorNm} ·{" "}
                          {fmtKrw(ocrResult.totalAmt)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleApplyOcrQuantities}
                        className="scm-btn scm-btn-sm scm-btn-success"
                      >
                        판독 수량 반영
                      </button>
                    </div>

                    <div className="scm-grid-wrap">
                      <table className="scm-grid">
                        <thead>
                          <tr>
                            <th>명세서 품목명</th>
                            <th className="text-right">판독 수량</th>
                            <th className="text-right">남은 수량</th>
                            <th className="text-center">대조 결과</th>
                          </tr>
                        </thead>
                        <tbody>
                          {ocrResult.items.map((row, idx) => (
                            <tr key={idx} className="scm-row">
                              <td className="font-bold">{row.itemNm}</td>
                              <td className="text-right font-bold">
                                {fmtNum(row.detectedQty)}
                              </td>
                              <td className="text-right">
                                {row.expectedRemainQty !== null
                                  ? fmtNum(row.expectedRemainQty)
                                  : "-"}
                              </td>
                              <td className="text-center">
                                <span
                                  className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded ${
                                    row.matchStatus === "일치"
                                      ? "bg-emerald-100 text-emerald-900 border-emerald-600"
                                      : row.matchStatus === "수량차이"
                                      ? "bg-amber-100 text-amber-900 border-amber-600"
                                      : "bg-red-100 text-red-900 border-red-600"
                                  }`}
                                >
                                  {row.matchStatus}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="scm-subbar p-4 text-xs text-slate-600">
                    거래명세서 첨부 후 [거래명세서 OCR 판독 대조] 버튼을 누르면
                    품목별 납품 수량과 발주 남은 수량의 일치 여부를 대조합니다.
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 회차별 입고 이력 그리드 */}
          <section className="scm-panel p-3 space-y-2">
            <h2 className="text-xs font-bold text-slate-900 whitespace-nowrap">
              해당 발주 회차별 입고 이력 ({poGrHistory.length}건)
            </h2>
            <div className="scm-grid-wrap">
              <table className="scm-grid">
                <thead>
                  <tr>
                    <th className="w-24 text-center">명세서</th>
                    <th>입고번호</th>
                    <th className="text-center">회차</th>
                    <th className="text-center">입고일</th>
                    <th className="text-center">구분</th>
                    <th>품목명</th>
                    <th className="text-right">입고수량</th>
                    <th className="text-right">입고금액</th>
                    <th className="text-center">검수자</th>
                    <th className="text-center">OCR검증</th>
                    <th className="text-center">본사확인</th>
                  </tr>
                </thead>
                <tbody>
                  {poGrHistory.length === 0 ? (
                    <tr className="scm-row">
                      <td colSpan={11} className="text-center text-slate-500">
                        이전 입고 내역이 없습니다.
                      </td>
                    </tr>
                  ) : (
                    poGrHistory.map((gr) => (
                      <tr key={gr.grId} className="scm-row">
                        <td className="text-center">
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
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="font-bold">{gr.grNo}</td>
                        <td className="text-center">{gr.seq}차</td>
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
                        <td className="font-bold">{gr.itemNm}</td>
                        <td className="text-right font-bold">
                          {fmtNum(gr.grQty)} {gr.unit}
                        </td>
                        <td className="text-right">{fmtKrw(gr.grAmt)}</td>
                        <td className="text-center">{gr.inspNm}</td>
                        <td className="text-center">
                          {gr.ocrVerifiedYn === "Y" ? "검증완료" : "-"}
                        </td>
                        <td className="text-center">
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded ${
                              gr.hqConfYn === "Y"
                                ? "bg-emerald-800 text-white border-emerald-900"
                                : "bg-slate-200 text-slate-800 border-slate-400"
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

          {/* 최하단 Z-패턴 수량 보존식 및 실행 버튼 */}
          <div className="scm-audit-bar">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="whitespace-nowrap">
                발주수량 <strong>{fmtNum(summaryCalc.sumPoQty)}</strong> = 이전
                입고 <strong>{fmtNum(summaryCalc.sumPrevQty)}</strong> + 금회
                실입고 <strong>{fmtNum(summaryCalc.sumInputQty)}</strong> + 잔여{" "}
                <strong>{fmtNum(summaryCalc.sumAfterRemain)}</strong>
              </span>
              <span>|</span>
              <span className="whitespace-nowrap text-blue-950">
                금회 입고금액(VAT포함):{" "}
                <strong>{fmtKrw(summaryCalc.thisInboundAmt)}</strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedPo.status === "PART" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setShortCloseReason("");
                    setShortCloseModalOpen(true);
                  }}
                  className="scm-btn scm-btn-warning"
                >
                  잔량 마감
                </button>
              ) : null}
              <button
                type="button"
                disabled={busy || summaryCalc.hasExceedError}
                onClick={handleSaveDraft}
                className="scm-btn"
              >
                임시저장
              </button>
              <button
                type="button"
                disabled={busy || summaryCalc.hasExceedError}
                onClick={handleSubmitInbound}
                className="scm-btn scm-btn-primary"
              >
                입고 확인 완료
              </button>
            </div>
          </div>
        </>
      )}

      {/* 잔량 마감 사유 입력 모달 */}
      {shortCloseModalOpen && selectedPo ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="scm-panel w-full max-w-md p-4 space-y-3 border-2 border-amber-600">
            <div className="flex items-center justify-between pb-2 border-b border-slate-300">
              <h3 className="text-sm font-bold text-amber-900 whitespace-nowrap">
                부분입고 잔량 마감 ({selectedPo.poNo})
              </h3>
              <button
                type="button"
                onClick={() => setShortCloseModalOpen(false)}
                className="scm-btn scm-btn-sm"
              >
                닫기
              </button>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              남은 미입고 잔량({fmtNum(summaryCalc.sumRemainQty)})을 추가 입고
              없이 마감하고 입고완료(잔량마감) 상태로 확정합니다.
            </p>
            <ScmField label="잔량 마감 사유" required>
              <textarea
                rows={3}
                value={shortCloseReason}
                onChange={(e) => setShortCloseReason(e.target.value)}
                placeholder="업체 재고 소진 합의 마감 등 사유 입력"
                className="scm-textarea w-full"
              />
            </ScmField>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShortCloseModalOpen(false)}
                className="scm-btn"
              >
                취소
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSubmitShortClose}
                className="scm-btn scm-btn-warning"
              >
                잔량 마감 확정
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 명세서 미리보기 모달 */}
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

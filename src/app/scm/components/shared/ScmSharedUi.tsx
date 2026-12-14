"use client";

import React from "react";
import {
  SCM_STATUS_LABELS,
  type ScmPoLine,
  type ScmPoStatus,
} from "@/lib/scmDemoTypes";
import { statusTone } from "@/lib/scmClientApi";

export function ScmField({
  label,
  required,
  children,
  className = "",
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`scm-field ${className}`}>
      <label className="scm-label">
        {label}
        {required ? <span className="text-red-600 ml-0.5">*</span> : null}
      </label>
      {children}
    </div>
  );
}

export function ScmStatusBadge({
  status,
  closeYn,
  delayLabel,
}: {
  status: ScmPoStatus;
  closeYn?: "Y" | "N";
  delayLabel?: string | null;
}) {
  const tone = statusTone(status);
  const toneClass: Record<string, string> = {
    neutral: "bg-slate-200 text-slate-800 border-slate-400",
    amber: "bg-amber-100 text-amber-900 border-amber-500",
    sky: "bg-sky-100 text-sky-900 border-sky-500",
    blue: "bg-blue-100 text-blue-900 border-blue-600",
    green: "bg-emerald-100 text-emerald-900 border-emerald-600",
    darkgreen: "bg-emerald-800 text-white border-emerald-900",
    red: "bg-red-100 text-red-900 border-red-600",
  };
  const prefix =
    status === "REQ"
      ? "⏳ "
      : status === "ACK"
      ? "📦 "
      : status === "NODLV"
      ? "⚠ "
      : "";
  const label =
    status === "RCV" && closeYn === "Y"
      ? "입고완료(잔량마감)"
      : SCM_STATUS_LABELS[status];

  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap flex-shrink-0">
      <span
        className={`inline-flex items-center px-2 py-0.5 text-[11px] font-bold border rounded ${toneClass[tone]}`}
      >
        {prefix}
        {label}
      </span>
      {delayLabel ? (
        <span className="inline-flex items-center px-1.5 py-0.5 text-[11px] font-bold border rounded bg-red-600 text-white border-red-700 whitespace-nowrap flex-shrink-0">
          ⚠ {delayLabel}
        </span>
      ) : null}
    </span>
  );
}

export function ScmErrorModal({
  message,
  onClose,
}: {
  message: string | null;
  onClose: () => void;
}) {
  if (!message) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 scm-no-print">
      <div className="scm-panel w-full max-w-md p-4 border-2 border-red-600">
        <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-300">
          <h3 className="text-sm font-bold text-red-700 whitespace-nowrap">
            오류 확인
          </h3>
          <button type="button" onClick={onClose} className="scm-btn scm-btn-sm">
            닫기
          </button>
        </div>
        <p className="text-xs text-slate-900 whitespace-pre-wrap leading-relaxed mb-4">
          {message}
        </p>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="scm-btn scm-btn-danger"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
}

export function ScmStatementPreviewModal({
  title,
  fileName,
  dataUrl,
  ocrSummary,
  onClose,
}: {
  title: string;
  fileName: string;
  dataUrl: string;
  ocrSummary?: string | null;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 scm-no-print">
      <div className="scm-panel w-full max-w-2xl max-h-[90vh] flex flex-col p-4">
        <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-300">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-sm font-bold whitespace-nowrap">{title}</h3>
            <span className="text-xs text-slate-600 truncate">{fileName}</span>
          </div>
          <button type="button" onClick={onClose} className="scm-btn scm-btn-sm">
            닫기
          </button>
        </div>
        {ocrSummary ? (
          <div className="scm-subbar p-2.5 mb-3 text-xs">
            <span className="font-bold mr-2">OCR 대조 기록:</span>
            <span>{ocrSummary}</span>
          </div>
        ) : null}
        <div className="flex-1 overflow-auto border border-slate-300 bg-white p-3 flex items-center justify-center min-h-[280px]">
          {dataUrl.startsWith("data:application/pdf") ? (
            <iframe
              src={dataUrl}
              title={fileName}
              className="w-full h-[460px] border-0"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={dataUrl}
              alt={fileName}
              className="max-w-full max-h-[460px] object-contain"
            />
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * 시연 현장에서 카메라가 없는 PC에서도 거래명세서 첨부 및 AI OCR 판독을 검증할 수 있도록
 * 선택된 발주서의 품목·남은수량 기반 거래명세서 PNG 데이터 URL과 텍스트 원문을 생성한다.
 */
export function buildSampleStatementImage(params: {
  poNo: string;
  vendorNm: string;
  orgNm: string;
  grDt: string;
  lines: ScmPoLine[];
}): { fileName: string; dataUrl: string; rawTextHint: string } {
  const activeLines = params.lines.filter((l) => l.remainQty > 0);
  const targetLines = activeLines.length > 0 ? activeLines : params.lines;

  const canvas = document.createElement("canvas");
  canvas.width = 760;
  canvas.height = 300 + targetLines.length * 42;
  const ctx = canvas.getContext("2d");

  const textRows: string[] = [
    `거래명세서`,
    `문서번호: ST-${params.grDt.replace(/-/g, "")}-${params.poNo.slice(-4)}`,
    `발주번호: ${params.poNo}`,
    `공급자: ${params.vendorNm}`,
    `공급받는자: ${params.orgNm}`,
    `납품일자: ${params.grDt}`,
  ];

  let sumAmt = 0;
  if (ctx) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 16, canvas.width - 32, canvas.height - 32);

    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 22px 'Malgun Gothic', sans-serif";
    ctx.fillText("거 래 명 세 서 (공급받는자 보관용)", 210, 56);

    ctx.font = "13px 'Malgun Gothic', sans-serif";
    ctx.fillText(`발주번호: ${params.poNo}`, 36, 94);
    ctx.fillText(`납품일자: ${params.grDt}`, 460, 94);
    ctx.fillText(`공급업체: ${params.vendorNm}`, 36, 118);
    ctx.fillText(`인수조직: ${params.orgNm}`, 460, 118);

    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(32, 140, canvas.width - 64, 32);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 12px 'Malgun Gothic', sans-serif";
    ctx.fillText("품목명", 44, 160);
    ctx.fillText("단위", 380, 160);
    ctx.fillText("납품수량", 450, 160);
    ctx.fillText("단가", 545, 160);
    ctx.fillText("공급가액", 635, 160);

    ctx.font = "12px 'Malgun Gothic', sans-serif";
    targetLines.forEach((line, idx) => {
      const y = 196 + idx * 36;
      const qty = line.remainQty > 0 ? line.remainQty : line.qty;
      const lineSupply = qty * line.unitPrice;
      sumAmt += lineSupply + (line.taxType === "TAX" ? Math.trunc(lineSupply * 0.1) : 0);
      ctx.fillText(line.itemNm, 44, y);
      ctx.fillText(line.unit, 380, y);
      ctx.fillText(String(qty), 460, y);
      ctx.fillText(line.unitPrice.toLocaleString("ko-KR"), 545, y);
      ctx.fillText(lineSupply.toLocaleString("ko-KR"), 635, y);

      textRows.push(
        `품목: ${line.itemNm} | 단위: ${line.unit} | 수량: ${qty} | 단가: ${line.unitPrice} | 금액: ${lineSupply}`
      );
    });

    const bottomY = 216 + targetLines.length * 36;
    ctx.strokeStyle = "#94a3b8";
    ctx.beginPath();
    ctx.moveTo(32, bottomY - 16);
    ctx.lineTo(canvas.width - 32, bottomY - 16);
    ctx.stroke();

    ctx.font = "bold 14px 'Malgun Gothic', sans-serif";
    ctx.fillText(
      `합계금액(VAT포함): ₩${sumAmt.toLocaleString("ko-KR")}`,
      440,
      bottomY + 12
    );
  }
  textRows.push(`합계금액: ${sumAmt}`);

  return {
    fileName: `거래명세서_${params.poNo}_${params.grDt}.png`,
    dataUrl: canvas.toDataURL("image/png"),
    rawTextHint: textRows.join("\n"),
  };
}

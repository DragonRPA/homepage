"use client";

import React, { useEffect, useRef, useState } from "react";
import { Eraser, X } from "lucide-react";

export type HrBadgeTone =
  | "neutral"
  | "accent"
  | "alert"
  | "primary"
  | "success"
  | "warning"
  | "danger";

/* 상태 표시는 3단계: 기본(neutral) · 강조(accent) · 경고(alert). 나머지 이름은 별칭 */
const TONE_NEUTRAL: React.CSSProperties = {
  color: "var(--hr-muted)",
  border: "1px solid var(--hr-line-strong)",
};
const TONE_ACCENT: React.CSSProperties = {
  color: "var(--hr-accent)",
  border: "1px solid var(--hr-accent)",
};
const TONE_ALERT: React.CSSProperties = {
  color: "var(--hr-alert)",
  border: "1px solid var(--hr-alert)",
};
const BADGE_STYLES: Record<HrBadgeTone, React.CSSProperties> = {
  neutral: TONE_NEUTRAL,
  accent: TONE_ACCENT,
  primary: TONE_ACCENT,
  success: TONE_ACCENT,
  alert: TONE_ALERT,
  warning: TONE_ALERT,
  danger: TONE_ALERT,
};

export function HrBadge({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: HrBadgeTone;
}) {
  return (
    <span
      style={BADGE_STYLES[tone]}
      className="inline-flex items-center px-1.5 h-5 rounded text-[11px] font-semibold whitespace-nowrap shrink-0"
    >
      {label}
    </span>
  );
}

export function HrField({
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
    <label className={`hr-field ${className}`}>
      <span className="hr-label">
        {label}
        {required ? <span className="text-[var(--hr-alert)] ml-0.5">*</span> : null}
      </span>
      {children}
    </label>
  );
}

/**
 * 저장 실패 및 요청 오류 표시
 */
export function HrErrorModal({
  message,
  onClose,
}: {
  message: string | null;
  onClose: () => void;
}) {
  if (!message) return null;
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 hr-overlay"
    >
      <div className="hr-panel w-full max-w-sm p-4">
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--hr-line)]">
          <span className="text-sm font-bold text-[var(--hr-alert)] whitespace-nowrap">
            오류
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="hr-btn hr-btn-sm"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <p className="text-sm leading-relaxed text-[var(--hr-ink)] break-words mb-4">
          {message}
        </p>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="hr-btn hr-btn-primary"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * 계약서 서명 입력. 서명 이미지는 문서용이므로 흰 바탕에 검은 선으로 저장한다.
 */
export function HrSignatureCanvas({
  onChange,
}: {
  onChange: (dataUrl: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);

  const resetSurface = (canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  };

  useEffect(() => {
    if (canvasRef.current) resetSurface(canvasRef.current);
  }, []);

  const getCoords = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): { x: number; y: number } => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getCoords(e);
    drawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (!hasStroke) setHasStroke(true);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (canvasRef.current) onChange(canvasRef.current.toDataURL("image/png"));
  };

  const handleClear = () => {
    if (canvasRef.current) resetSurface(canvasRef.current);
    setHasStroke(false);
    onChange("");
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="hr-label">서명</span>
        <button type="button" onClick={handleClear} className="hr-btn hr-btn-sm">
          <Eraser className="w-3.5 h-3.5" />
          <span>지우기</span>
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={480}
        height={150}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="w-full h-[130px] border border-[var(--hr-line-strong)] rounded touch-none cursor-crosshair"
      />
      <span className="text-xs text-[var(--hr-muted)] whitespace-nowrap">
        {hasStroke ? "서명 입력됨" : "서명 없음"}
      </span>
    </div>
  );
}

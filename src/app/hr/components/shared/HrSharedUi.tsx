"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Eraser, X } from "lucide-react";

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

export interface HrMobileSelectOption {
  value: string;
  label: string;
  description?: string;
  group?: string;
  disabled?: boolean;
}

export interface HrMobileSelectProps {
  value: string;
  options: HrMobileSelectOption[];
  onChange: (value: string) => void;
  title?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export function HrMobileSelect({
  value,
  options,
  onChange,
  title = "항목 선택",
  placeholder = "선택",
  disabled = false,
  className = "",
}: HrMobileSelectProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const selectedOption = options.find((o) => o.value === value) || null;

  // 그룹별 묶음 생성 (동일 group 자동 병합, 최초 등장 순서 유지)
  const groupedSections: Array<{ group: string; items: HrMobileSelectOption[] }> = [];
  const groupMap = new Map<string, { group: string; items: HrMobileSelectOption[] }>();
  for (const opt of options) {
    const g = opt.group || "";
    const existing = groupMap.get(g);
    if (existing) {
      existing.items.push(opt);
    } else {
      const sec = { group: g, items: [opt] };
      groupMap.set(g, sec);
      groupedSections.push(sec);
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`hr-input w-full flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-50 ${className}`}
      >
        <span
          className={`truncate text-sm ${
            selectedOption ? "text-[var(--hr-ink)] font-medium" : "text-[var(--hr-muted)]"
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown className="w-4 h-4 text-[var(--hr-muted)] shrink-0" />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-[90] bg-black/65 flex items-end justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[480px] rounded-t-2xl border-t border-x border-[var(--hr-line-strong)] bg-[var(--hr-paper)] text-[var(--hr-ink)] flex flex-col max-h-[76dvh]"
            style={{
              paddingBottom: "max(16px, env(safe-area-inset-bottom))",
            }}
          >
            <div className="w-10 h-1 rounded-full bg-[var(--hr-line-strong)] mx-auto mt-2.5 mb-1 shrink-0" />

            <div className="px-4 py-2.5 border-b border-[var(--hr-line)] flex items-center justify-between gap-2 shrink-0">
              <span className="text-sm font-bold text-[var(--hr-ink)] whitespace-nowrap">
                {title}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="닫기"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--hr-line)] text-[var(--hr-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              role="listbox"
              className="flex-1 overflow-y-auto px-3.5 py-3 flex flex-col gap-3"
            >
              {groupedSections.map((sec, secIdx) => (
                <div key={`${sec.group}-${secIdx}`} className="flex flex-col gap-1.5">
                  {sec.group ? (
                    <div className="px-1 text-[11px] font-bold text-[var(--hr-muted)] whitespace-nowrap">
                      {sec.group}
                    </div>
                  ) : null}
                  {sec.items.map((opt) => {
                    const isSelected = opt.value === value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={opt.disabled}
                        onClick={() => {
                          if (opt.disabled) return;
                          onChange(opt.value);
                          setOpen(false);
                        }}
                        className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-lg border flex items-center justify-between gap-3 text-left transition-colors ${
                          opt.disabled
                            ? "border-[var(--hr-line)] opacity-45 cursor-not-allowed"
                            : isSelected
                            ? "border-[var(--hr-accent)] bg-[var(--hr-accent)]/10"
                            : "border-[var(--hr-line)] active:bg-[var(--hr-line)]/40"
                        }`}
                      >
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span
                            className={`text-sm truncate ${
                              isSelected
                                ? "font-bold text-[var(--hr-accent)]"
                                : "font-medium text-[var(--hr-ink)]"
                            }`}
                          >
                            {opt.label}
                          </span>
                          {opt.description ? (
                            <span className="text-[11px] text-[var(--hr-muted)] truncate">
                              {opt.description}
                            </span>
                          ) : null}
                        </div>
                        {isSelected ? (
                          <span className="w-5 h-5 rounded-full bg-[var(--hr-accent)] text-[var(--hr-on-accent)] inline-flex items-center justify-center shrink-0">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        ) : (
                          <span className="w-5 h-5 rounded-full border border-[var(--hr-line-strong)] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

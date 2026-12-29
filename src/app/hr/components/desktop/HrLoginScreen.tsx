"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  LogIn,
  ShieldAlert,
} from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import { HrField } from "../shared/HrSharedUi";

export interface HrLoginScreenProps {
  isMobileMode?: boolean;
  onLoginSuccess: () => Promise<void>;
  onError: (msg: string) => void;
}

interface PhoneLookupEmployee {
  companyName: string;
  departmentName: string;
  name: string;
  positionName: string;
}

const HR_SAVED_LOGIN_PC_KEY = "hr_sa_saved_login_v1";
const HR_SAVED_LOGIN_MOBILE_KEY = "hr_sa_saved_login_mobile_v1";

function getStorageKey(isMobileMode: boolean): string {
  return isMobileMode ? HR_SAVED_LOGIN_MOBILE_KEY : HR_SAVED_LOGIN_PC_KEY;
}

function normalizeDigits(raw: string): string {
  return String(raw || "").replace(/[^0-9]/g, "").slice(0, 11);
}

function formatKoreanPhone(raw: string): string {
  const digits = normalizeDigits(raw);
  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

function loadSavedLogin(isMobileMode: boolean): { id: string; pw: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(getStorageKey(isMobileMode));
    if (!raw) return null;
    const decoded = decodeURIComponent(escape(window.atob(raw)));
    const parsed = JSON.parse(decoded) as { id?: unknown; pw?: unknown };
    if (typeof parsed.id === "string" && typeof parsed.pw === "string" && parsed.id) {
      return { id: parsed.id, pw: parsed.pw };
    }
    return null;
  } catch {
    return null;
  }
}

function persistSavedLogin(isMobileMode: boolean, id: string, pw: string): void {
  if (typeof window === "undefined") return;
  try {
    const encoded = window.btoa(unescape(encodeURIComponent(JSON.stringify({ id, pw }))));
    window.localStorage.setItem(getStorageKey(isMobileMode), encoded);
  } catch {
    // ignore storage quota errors
  }
}

function clearSavedLogin(isMobileMode: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(getStorageKey(isMobileMode));
  } catch {
    // ignore
  }
}

export function HrLoginScreen({
  isMobileMode = false,
  onLoginSuccess,
  onError,
}: HrLoginScreenProps) {
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [rememberCreds, setRememberCreds] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [guideOpen, setGuideOpen] = useState(true);

  // 모바일 휴대전화번호 입력 시 소속회사·부서·성명 확인 상태
  const [lookupStatus, setLookupStatus] = useState<
    "IDLE" | "LOADING" | "MATCHED" | "NOT_FOUND" | "MULTIPLE"
  >("IDLE");
  const [matchedEmployee, setMatchedEmployee] =
    useState<PhoneLookupEmployee | null>(null);

  const [noticeTitle, setNoticeTitle] = useState("근태 기록 및 단말기 이용 안내");
  const [noticeBody, setNoticeBody] = useState(
    [
      "· 본인 단말기 이용: 본인 스마트폰으로 출퇴근을 기록하며, 출퇴근 시 단말기 식별 정보·GPS 위치·접속 IP가 자동 기록됩니다.",
      "· 이상 기록 점검: 동일 단말기 복수 계정 사용이나 단말기 불일치 이력은 인사팀 자동검사 대상에 포함됩니다.",
      "· 초기 비밀번호 변경: 최초 로그인 후 보안을 위해 초기 비밀번호(1111)를 본인 비밀번호로 변경해 주십시오.",
    ].join("\n")
  );

  useEffect(() => {
    const saved = loadSavedLogin(isMobileMode);
    if (saved) {
      setLoginId(isMobileMode ? formatKoreanPhone(saved.id) : saved.id);
      setPassword(saved.pw);
      setRememberCreds(true);
    } else {
      setLoginId("");
      setPassword("");
      setRememberCreds(false);
    }
  }, [isMobileMode]);

  useEffect(() => {
    let alive = true;
    fetch("/api/hr/settings", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!alive || !payload || !payload.success) return;
        if (typeof payload.mobileFraudNoticeTitle === "string") {
          setNoticeTitle(payload.mobileFraudNoticeTitle);
        }
        if (typeof payload.mobileFraudNoticeBody === "string") {
          setNoticeBody(payload.mobileFraudNoticeBody);
        }
      })
      .catch(() => {
        // 기본 안내 문구 유지
      });
    return () => {
      alive = false;
    };
  }, []);

  // 모바일 휴대전화번호 실시간(디바운스) 본인 확인 조회
  useEffect(() => {
    if (!isMobileMode) {
      setLookupStatus("IDLE");
      setMatchedEmployee(null);
      return;
    }

    const digits = normalizeDigits(loginId);
    if (digits.length < 10) {
      setLookupStatus("IDLE");
      setMatchedEmployee(null);
      return;
    }

    let alive = true;
    setLookupStatus("LOADING");

    const timer = window.setTimeout(() => {
      fetch(`/api/hr/auth/login?phone=${encodeURIComponent(digits)}`, {
        cache: "no-store",
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((payload) => {
          if (!alive) return;
          if (!payload || !payload.success) {
            setLookupStatus("NOT_FOUND");
            setMatchedEmployee(null);
            return;
          }
          if (payload.multiple) {
            setLookupStatus("MULTIPLE");
            setMatchedEmployee(null);
            return;
          }
          if (payload.matched && payload.employee) {
            setLookupStatus("MATCHED");
            setMatchedEmployee(payload.employee as PhoneLookupEmployee);
            return;
          }
          setLookupStatus("NOT_FOUND");
          setMatchedEmployee(null);
        })
        .catch(() => {
          if (!alive) return;
          setLookupStatus("IDLE");
          setMatchedEmployee(null);
        });
    }, 180);

    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [isMobileMode, loginId]);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedId = loginId.trim();
    if (!trimmedId || !password) {
      onError(
        isMobileMode
          ? "휴대전화번호와 비밀번호를 모두 입력하십시오."
          : "아이디와 비밀번호를 모두 입력하십시오."
      );
      return;
    }

    setSubmitting(true);
    try {
      await hrApiFetch<{ success: true }>("/api/hr/auth/login", {
        method: "POST",
        body: JSON.stringify({
          loginId: trimmedId,
          password,
          loginMode: isMobileMode ? "MOBILE" : "DESKTOP",
        }),
      });
      if (rememberCreds) {
        persistSavedLogin(isMobileMode, trimmedId, password);
      } else {
        clearSavedLogin(isMobileMode);
      }
      await onLoginSuccess();
    } catch (err) {
      onError(
        err instanceof Error ? err.message : "로그인 요청 처리에 실패했습니다."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4">
      <div className="w-full max-w-md hr-panel p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between pb-3 border-b border-[var(--hr-line)]">
          <h1 className="text-base font-bold text-[var(--hr-ink)] whitespace-nowrap">
            인사·근태
          </h1>
          <span className="text-[11px] font-medium text-[var(--hr-muted)] whitespace-nowrap">
            {isMobileMode ? "모바일" : "PC"}
          </span>
        </div>

        <form onSubmit={handleFormSubmit} className="flex flex-col gap-3.5">
          {isMobileMode ? (
            <div className="flex flex-col gap-1.5">
              <HrField label="휴대전화번호" required>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="010-0000-0000"
                  value={loginId}
                  onChange={(e) => setLoginId(formatKoreanPhone(e.target.value))}
                  className="hr-input w-full tabular-nums"
                />
              </HrField>

              {lookupStatus === "LOADING" ? (
                <div className="px-2.5 py-2 rounded border border-[var(--hr-line)] bg-[var(--hr-surface-alt)] text-[11px] text-[var(--hr-muted)]">
                  소속 정보 확인 중
                </div>
              ) : null}

              {lookupStatus === "MATCHED" && matchedEmployee ? (
                <div className="px-3 py-2.5 rounded border border-[#93c5fd] bg-[#eff6ff] flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#2563eb] shrink-0 mt-0.5" />
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <div className="text-[12px] font-bold text-[#1e3a8a] truncate">
                      {matchedEmployee.companyName || "소속 미지정"} ·{" "}
                      {matchedEmployee.departmentName}
                    </div>
                    <div className="text-[13px] font-bold text-[#1e40af]">
                      {matchedEmployee.name}
                      {matchedEmployee.positionName
                        ? ` ${matchedEmployee.positionName}`
                        : ""}
                    </div>
                  </div>
                </div>
              ) : null}

              {lookupStatus === "NOT_FOUND" ? (
                <div className="px-2.5 py-2 rounded border border-[#fca5a5] bg-[#fef2f2] flex items-center gap-1.5 text-[11px] text-[#b91c1c]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>등록된 휴대전화번호가 없습니다. 번호를 확인하십시오.</span>
                </div>
              ) : null}

              {lookupStatus === "MULTIPLE" ? (
                <div className="px-2.5 py-2 rounded border border-[#fca5a5] bg-[#fef2f2] flex items-center gap-1.5 text-[11px] text-[#b91c1c]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    동일 번호 계정이 복수 존재합니다. 인사담당자에게 문의하십시오.
                  </span>
                </div>
              ) : null}
            </div>
          ) : (
            <HrField label="아이디" required>
              <input
                type="text"
                autoComplete="username"
                placeholder="아이디 입력"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>
          )}

          <HrField label="비밀번호" required>
            <input
              type="password"
              autoComplete="current-password"
              placeholder="비밀번호 입력"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="hr-input w-full"
            />
          </HrField>

          <label className="flex items-center gap-2 text-xs text-[var(--hr-ink)] select-none cursor-pointer">
            <input
              type="checkbox"
              checked={rememberCreds}
              onChange={(e) => {
                const checked = e.target.checked;
                setRememberCreds(checked);
                if (!checked) {
                  clearSavedLogin(isMobileMode);
                }
              }}
            />
            <span className="whitespace-nowrap">
              {isMobileMode ? "휴대전화번호·비밀번호 저장" : "아이디·비밀번호 저장"}
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="hr-btn hr-btn-primary w-full"
          >
            <LogIn className="w-4 h-4" />
            <span>{submitting ? "처리 중" : "로그인"}</span>
          </button>
        </form>

        {/* 모바일 웹앱 전용 사용안내 및 부정방지 고지 */}
        {isMobileMode ? (
          <div className="pt-3 border-t border-[var(--hr-line)] flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => setGuideOpen((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 text-left"
            >
              <span className="text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
                웹앱 사용안내 · 부정방지 고지
              </span>
              {guideOpen ? (
                <ChevronUp className="w-4 h-4 text-[var(--hr-muted)] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[var(--hr-muted)] shrink-0" />
              )}
            </button>

            {guideOpen ? (
              <div className="flex flex-col gap-3 text-xs leading-relaxed">
                <div className="flex flex-col gap-1.5 border border-[var(--hr-line)] rounded p-2.5">
                  <span className="font-bold text-[var(--hr-ink)] whitespace-nowrap">
                    신규입사자 이용 순서 및 지원 기능
                  </span>
                  <ul className="flex flex-col gap-1 text-[11px] text-[var(--hr-muted)]">
                    <li>
                      <strong className="text-[var(--hr-ink)]">1. 출퇴근</strong> :
                      지정 근무지 GPS 반경(30m) 또는 사내 Wi-Fi에서 위치 확인 후
                      출근·퇴근 처리 (소정 퇴근시각 이전 퇴근 시 조퇴 자동 기록)
                    </li>
                    <li>
                      <strong className="text-[var(--hr-ink)]">2. 근태신청</strong> :
                      연차·반차·경조·대체휴무·출산·병가·병역·휴직·초과근무 신청 및
                      잔여 연차 확인
                    </li>
                    <li>
                      <strong className="text-[var(--hr-ink)]">
                        3. 내 기록 · 소통
                      </strong>{" "}
                      : 일별 출퇴근·근무시간 조회, 사내공지 열람 확인 및 게시판 확인
                    </li>
                    <li>
                      <strong className="text-[var(--hr-ink)]">4. 내 문서</strong> :
                      근로계약서·비밀유지서약서 전자서명, 통장사본·주민등록등본 제출,
                      급여명세서·증명서 및 사내규정 조회·검색
                    </li>
                  </ul>
                </div>

                {noticeBody.trim() ? (
                  <div className="flex flex-col gap-1.5 border border-[var(--hr-alert)] rounded p-2.5">
                    <div className="flex items-center gap-1.5 text-[var(--hr-alert)] font-bold whitespace-nowrap">
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      <span>{noticeTitle || "근태 기록 및 단말기 이용 안내"}</span>
                    </div>
                    <div className="text-[11px] text-[var(--hr-muted)] whitespace-pre-line leading-relaxed">
                      {noticeBody}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default HrLoginScreen;

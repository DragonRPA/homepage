"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarCheck,
  CheckCircle2,
  FileText,
  KeyRound,
  Lock,
  LogIn,
  MapPin,
  Phone,
  ShieldCheck,
  Users,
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
  companyCiUrl?: string;
  departmentName: string;
  name: string;
  positionName: string;
}

const HR_SAVED_LOGIN_PHONE_KEY = "hr_sa_saved_login_phone_v1";

const SERVICE_GUIDE_ITEMS: Array<{
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  desc: string;
}> = [
  {
    icon: MapPin,
    title: "출퇴근 관리",
    desc: "지정 근무지 반경 30m 이내 또는 사내 Wi-Fi에서 출퇴근 기록",
  },
  {
    icon: CalendarCheck,
    title: "근태 및 휴가 관리",
    desc: "연차·반차·휴무·휴직 신청, 초과근무 신청 및 잔여 연차 확인",
  },
  {
    icon: Users,
    title: "근무기록 및 사내 소통",
    desc: "출근·근무시간 조회, 사내 공지사항 및 게시판 확인",
  },
  {
    icon: FileText,
    title: "인사문서 관리",
    desc: "근로계약서·서약서 전자서명, 입사서류 제출, 급여명세서·증명서·사내규정 조회",
  },
];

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

function loadSavedLogin(): { id: string; pw: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(HR_SAVED_LOGIN_PHONE_KEY);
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

function persistSavedLogin(id: string, pw: string): void {
  if (typeof window === "undefined") return;
  try {
    const encoded = window.btoa(unescape(encodeURIComponent(JSON.stringify({ id, pw }))));
    window.localStorage.setItem(HR_SAVED_LOGIN_PHONE_KEY, encoded);
  } catch {
    // ignore storage quota errors
  }
}

function clearSavedLogin(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(HR_SAVED_LOGIN_PHONE_KEY);
  } catch {
    // ignore
  }
}

function parseNoticeLines(body: string): Array<{ title: string; text: string }> {
  return body
    .split("\n")
    .map((line) => line.replace(/^[\s·•\-]+/, "").trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.indexOf(":");
      if (idx > 0 && idx < 24) {
        return { title: line.slice(0, idx).trim(), text: line.slice(idx + 1).trim() };
      }
      return { title: "", text: line };
    });
}

export function HrLoginScreen({
  isMobileMode = false,
  onLoginSuccess,
  onError,
}: HrLoginScreenProps) {
  const [phoneInput, setPhoneInput] = useState("");
  const [password, setPassword] = useState("");
  const [rememberCreds, setRememberCreds] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // PC·모바일 공통: 휴대전화번호 입력 시 소속회사·부서·성명 사전 확인
  const [lookupStatus, setLookupStatus] = useState<
    "IDLE" | "LOADING" | "MATCHED" | "NOT_FOUND" | "MULTIPLE"
  >("IDLE");
  const [matchedEmployee, setMatchedEmployee] =
    useState<PhoneLookupEmployee | null>(null);

  const [noticeTitle, setNoticeTitle] = useState("이용 및 보안 안내");
  const [noticeBody, setNoticeBody] = useState(
    [
      "· 본인 단말기 사용: 출퇴근 기록은 본인 스마트폰으로 처리하며, 단말기 정보·GPS 위치·접속 IP가 기록됩니다.",
      "· 근태기록 관리: 동일 단말기 복수 계정 사용 등 이상 기록은 인사팀 자동검사 대상에 포함됩니다.",
      "· 초기 비밀번호 변경: 최초 로그인 후 초기 비밀번호를 본인 비밀번호로 변경해 주십시오.",
    ].join("\n")
  );

  useEffect(() => {
    const saved = loadSavedLogin();
    if (saved) {
      setPhoneInput(formatKoreanPhone(saved.id));
      setPassword(saved.pw);
      setRememberCreds(true);
    }
  }, []);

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

  // 휴대전화번호 입력 시 소속회사·부서·성명 사전 조회 (PC·모바일 공통)
  useEffect(() => {
    const digits = normalizeDigits(phoneInput);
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
  }, [phoneInput]);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedPhone = phoneInput.trim();
    if (!trimmedPhone || !password) {
      onError("휴대전화번호와 비밀번호를 모두 입력하십시오.");
      return;
    }

    setSubmitting(true);
    try {
      await hrApiFetch<{ success: true }>("/api/hr/auth/login", {
        method: "POST",
        body: JSON.stringify({
          loginId: trimmedPhone,
          password,
        }),
      });
      if (rememberCreds) {
        persistSavedLogin(trimmedPhone, password);
      } else {
        clearSavedLogin();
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

  const lookupBlock = (
    <>
      {lookupStatus === "LOADING" ? (
        <div className="px-3 py-2 rounded-[10px] border border-[var(--hr-line)] bg-[var(--hr-tint)] text-[12px] text-[var(--hr-muted)]">
          소속 정보 확인 중
        </div>
      ) : null}

      {lookupStatus === "MATCHED" && matchedEmployee ? (
        <div className="px-3 py-2.5 rounded-[10px] border border-[var(--hr-accent)] bg-[var(--hr-accent)]/10 flex items-center justify-between gap-2.5">
          <div className="flex items-start gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[var(--hr-accent)] shrink-0 mt-0.5" />
            <div className="flex flex-col gap-0.5 min-w-0">
              <div className="text-[12px] font-bold text-[var(--hr-muted)] truncate">
                {matchedEmployee.companyName || "소속 미지정"} ·{" "}
                {matchedEmployee.departmentName}
              </div>
              <div className="text-[14px] font-bold text-[var(--hr-ink)]">
                {matchedEmployee.name}
                {matchedEmployee.positionName
                  ? ` ${matchedEmployee.positionName}`
                  : ""}
              </div>
            </div>
          </div>
          {matchedEmployee.companyCiUrl ? (
            <span className="rounded-md bg-white px-1.5 py-1 inline-flex items-center shrink-0">
              <img
                src={matchedEmployee.companyCiUrl}
                alt={matchedEmployee.companyName || "회사 CI"}
                className="h-6 max-w-[88px] object-contain"
              />
            </span>
          ) : null}
        </div>
      ) : null}

      {lookupStatus === "NOT_FOUND" ? (
        <div className="px-3 py-2 rounded-[10px] border border-[var(--hr-alert)] bg-[var(--hr-alert)]/10 flex items-center gap-1.5 text-[12px] text-[var(--hr-alert)]">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>등록된 휴대전화번호가 없습니다. 번호를 확인하십시오.</span>
        </div>
      ) : null}

      {lookupStatus === "MULTIPLE" ? (
        <div className="px-3 py-2 rounded-[10px] border border-[var(--hr-alert)] bg-[var(--hr-alert)]/10 flex items-center gap-1.5 text-[12px] text-[var(--hr-alert)]">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>동일 번호 계정이 복수 존재합니다. 인사담당자에게 문의하십시오.</span>
        </div>
      ) : null}
    </>
  );

  const noticeItems = parseNoticeLines(noticeBody);

  if (isMobileMode) {
    return (
      <div className="min-h-[100dvh] w-full flex justify-center px-4 pt-8 pb-10">
        <div className="w-full max-w-[440px] flex flex-col gap-5">
          <div className="flex flex-col items-center gap-1">
            <h1 className="text-2xl font-bold text-[var(--hr-ink)] whitespace-nowrap">
              인사·근태
            </h1>
            <p className="text-[12px] text-[var(--hr-muted)] whitespace-nowrap">
              근태 · 휴가 · 인사문서
            </p>
          </div>

          <form onSubmit={handleFormSubmit} className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <HrField label="휴대전화번호" required>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[var(--hr-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="010-0000-0000"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(formatKoreanPhone(e.target.value))}
                    className="hr-input w-full tabular-nums !pl-10"
                  />
                </div>
              </HrField>
              {lookupBlock}
            </div>

            <HrField label="비밀번호" required>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--hr-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="password"
                  autoComplete="current-password"
                  placeholder="비밀번호 입력"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="hr-input w-full !pl-10"
                />
              </div>
            </HrField>

            <div className="rounded-[10px] bg-[#fbe6a2] text-[#4a3410] px-3 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <KeyRound className="w-4 h-4 shrink-0" />
                <span className="text-[13px] font-bold whitespace-nowrap">처음 로그인</span>
              </div>
              <div className="flex items-center gap-1.5 text-[13px] whitespace-nowrap">
                <span>초기 비밀번호</span>
                <span className="px-2 py-0.5 rounded-md bg-white text-[#1e3a8a] font-bold tabular-nums">
                  1111
                </span>
              </div>
            </div>

            <label className="flex items-center gap-2 text-[13px] text-[var(--hr-ink)] select-none cursor-pointer">
              <input
                type="checkbox"
                checked={rememberCreds}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setRememberCreds(checked);
                  if (!checked) {
                    clearSavedLogin();
                  }
                }}
                className="w-4 h-4"
              />
              <span className="whitespace-nowrap">로그인 정보 저장</span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="hr-btn hr-btn-primary w-full !h-12 !text-[15px]"
            >
              <LogIn className="w-4 h-4" />
              <span>{submitting ? "처리 중" : "로그인"}</span>
            </button>
          </form>

          <section className="flex flex-col gap-2">
            <h2 className="text-[13px] font-bold text-[var(--hr-ink)] whitespace-nowrap">
              주요 서비스 안내
            </h2>
            <div className="rounded-xl border border-[var(--hr-line)] bg-[var(--hr-tint)] divide-y divide-[var(--hr-line)]">
              {SERVICE_GUIDE_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="px-3 py-3 flex items-start gap-3">
                    <span className="w-9 h-9 rounded-[10px] bg-[var(--hr-accent)]/15 text-[var(--hr-accent)] inline-flex items-center justify-center shrink-0">
                      <Icon className="w-[18px] h-[18px]" />
                    </span>
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-[13px] font-bold text-[var(--hr-ink)]">
                        {item.title}
                      </span>
                      <span className="text-[12px] text-[var(--hr-muted)] leading-relaxed">
                        {item.desc}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {noticeItems.length > 0 ? (
            <section className="rounded-xl bg-[#e7eefc] text-[#12213f] px-3.5 py-3 flex flex-col gap-2.5">
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#1d4ed8]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{noticeTitle || "이용 및 보안 안내"}</span>
              </div>
              <div className="flex flex-col divide-y divide-[#c9d6f2]">
                {noticeItems.map((item, idx) => (
                  <div key={idx} className="py-2 first:pt-0 last:pb-0 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#2563eb] shrink-0 mt-0.5" />
                    <div className="flex flex-col gap-0.5 min-w-0 text-[12px] leading-relaxed">
                      {item.title ? (
                        <span className="font-bold text-[#12213f]">{item.title}</span>
                      ) : null}
                      <span className="text-[#33415f]">{item.text}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4">
      <div className="w-full max-w-md hr-panel p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between pb-3 border-b border-[var(--hr-line)]">
          <h1 className="text-base font-bold text-[var(--hr-ink)] whitespace-nowrap">
            인사·근태
          </h1>
          <span className="text-[11px] font-medium text-[var(--hr-muted)] whitespace-nowrap">
            PC
          </span>
        </div>

        <form onSubmit={handleFormSubmit} className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-1.5">
            <HrField label="휴대전화번호" required>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="010-0000-0000"
                value={phoneInput}
                onChange={(e) => setPhoneInput(formatKoreanPhone(e.target.value))}
                className="hr-input w-full tabular-nums"
              />
            </HrField>
            {lookupBlock}
          </div>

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
                  clearSavedLogin();
                }
              }}
            />
            <span className="whitespace-nowrap">휴대전화번호·비밀번호 저장</span>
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
      </div>
    </div>
  );
}

export default HrLoginScreen;

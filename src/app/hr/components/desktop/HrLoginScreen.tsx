"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, LogIn, ShieldAlert } from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import { HR_ROLE_LABELS, type HrRoleCode } from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";

export interface HrLoginScreenProps {
  onLoginSuccess: () => Promise<void>;
  onError: (msg: string) => void;
}

interface QuickAccountItem {
  loginId: string;
  employeeNo: string;
  name: string;
  companyName: string;
  departmentName: string;
  positionName: string;
  roleCode: HrRoleCode;
  roleBadgeLabel: string;
}

const TEST_ACCOUNTS: QuickAccountItem[] = [
  {
    loginId: "hradmin",
    employeeNo: "HR-2024-001",
    name: "이정용",
    companyName: "(주)원데이타",
    departmentName: "IT사업본부 SI팀",
    positionName: "개발자",
    roleCode: "ADMIN",
    roleBadgeLabel: HR_ROLE_LABELS.ADMIN,
  },
  {
    loginId: "hrmanager",
    employeeNo: "TEST-HR-001",
    name: "박인사",
    companyName: "(주)원데이타",
    departmentName: "경영지원팀",
    positionName: "과장 · 인사관리자",
    roleCode: "MANAGER",
    roleBadgeLabel: "인사관리자",
  },
  {
    loginId: "approver01",
    employeeNo: "TEST-APR-001",
    name: "정승인",
    companyName: "(주)원데이타",
    departmentName: "경영지원팀",
    positionName: "팀장 · 결재승인자",
    roleCode: "MANAGER",
    roleBadgeLabel: "결재승인자",
  },
  {
    loginId: "tester01",
    employeeNo: "TEST-EMP-001",
    name: "김테스트",
    companyName: "(주)원데이타",
    departmentName: "경영지원팀",
    positionName: "사원",
    roleCode: "EMPLOYEE",
    roleBadgeLabel: "일반임직원",
  },
  {
    loginId: "tester02",
    employeeNo: "TEST-EMP-002",
    name: "이테스트",
    companyName: "베이글리스트",
    departmentName: "베이글본점",
    positionName: "사원",
    roleCode: "EMPLOYEE",
    roleBadgeLabel: "일반임직원",
  },
  {
    loginId: "tester03",
    employeeNo: "TEST-EMP-003",
    name: "박테스트",
    companyName: "베이글리스트",
    departmentName: "롯데평촌",
    positionName: "파트너(파트타임)",
    roleCode: "EMPLOYEE",
    roleBadgeLabel: "일반임직원",
  },
  {
    loginId: "tester04",
    employeeNo: "TEST-EMP-004",
    name: "최테스트",
    companyName: "라크루뜨 서울",
    departmentName: "라크루뜨 서울",
    positionName: "사원",
    roleCode: "EMPLOYEE",
    roleBadgeLabel: "일반임직원",
  },
];

const HR_SAVED_LOGIN_KEY = "hr_sa_saved_login_v1";

function loadSavedLogin(): { id: string; pw: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(HR_SAVED_LOGIN_KEY);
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
    window.localStorage.setItem(HR_SAVED_LOGIN_KEY, encoded);
  } catch {
    // ignore storage quota errors
  }
}

function clearSavedLogin(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(HR_SAVED_LOGIN_KEY);
  } catch {
    // ignore
  }
}

export function HrLoginScreen({ onLoginSuccess, onError }: HrLoginScreenProps) {
  const [loginId, setLoginId] = useState("hradmin");
  const [password, setPassword] = useState("hr1234!");
  const [rememberCreds, setRememberCreds] = useState(false);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(true);
  const [noticeTitle, setNoticeTitle] = useState("근태 기록 및 단말기 이용 안내");
  const [noticeBody, setNoticeBody] = useState(
    [
      "· 본인 단말기 이용: 등록된 본인 스마트폰(1인 1단말기)에서 출퇴근을 기록합니다.",
      "· 단말기 불일치 시 제한: 등록된 기기와 다른 단말기에서는 출퇴근 처리가 제한되며, 확인을 위해 시도 이력이 기록됩니다.",
      "· 기기 교체 안내: 스마트폰을 교체한 경우 지문 또는 Face ID 확인을 거쳐 기기 변경 후 이용하십시오.",
      "· 위치·IP 확인: 정확한 근태 관리를 위해 출퇴근 시 GPS 위치와 접속 IP가 함께 기록됩니다.",
    ].join("\n")
  );

  useEffect(() => {
    const saved = loadSavedLogin();
    if (saved) {
      setLoginId(saved.id);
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

  const executeLogin = async (targetId: string, targetPassword: string) => {
    const trimmedId = targetId.trim();
    if (!trimmedId || !targetPassword) {
      onError("아이디와 비밀번호를 모두 입력하십시오.");
      return;
    }
    setSubmittingId(trimmedId);
    try {
      await hrApiFetch<{ success: true }>("/api/hr/auth/login", {
        method: "POST",
        body: JSON.stringify({
          loginId: trimmedId,
          password: targetPassword,
        }),
      });
      if (rememberCreds) {
        persistSavedLogin(trimmedId, targetPassword);
      } else {
        clearSavedLogin();
      }
      await onLoginSuccess();
    } catch (err) {
      onError(err instanceof Error ? err.message : "로그인 요청 처리에 실패했습니다.");
    } finally {
      setSubmittingId(null);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeLogin(loginId, password);
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4">
      <div className="w-full max-w-4xl hr-panel p-5">
        <h1 className="text-base font-bold text-[var(--hr-ink)] whitespace-nowrap pb-4 mb-4 border-b border-[var(--hr-line)]">
          인사·근태
        </h1>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleFormSubmit}
            className="lg:col-span-5 flex flex-col justify-between gap-4 lg:pr-5 lg:border-r border-[var(--hr-line)]"
          >
            <div className="flex flex-col gap-3">
              <HrField label="아이디" required>
                <input
                  type="text"
                  autoComplete="username"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>
              <HrField label="비밀번호" required>
                <input
                  type="password"
                  autoComplete="current-password"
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
                <span className="whitespace-nowrap">아이디·비밀번호 저장</span>
              </label>
            </div>
            <button
              type="submit"
              disabled={submittingId !== null}
              className="hr-btn hr-btn-primary w-full"
            >
              <LogIn className="w-4 h-4" />
              <span>{submittingId !== null ? "처리 중" : "로그인"}</span>
            </button>
          </form>

          <div className="lg:col-span-7 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
                테스트 계정 ({TEST_ACCOUNTS.length}명)
              </span>
              <span className="text-[11px] font-mono text-[var(--hr-muted)] whitespace-nowrap">
                공통 비밀번호: hr1234!
              </span>
            </div>

            {/* 모바일 웹앱용 1열 리스트 */}
            <div className="flex flex-col divide-y divide-[var(--hr-line)] border border-[var(--hr-line)] rounded sm:hidden">
              {TEST_ACCOUNTS.map((acc) => {
                const isBusy = submittingId === acc.loginId;
                const roleTone =
                  acc.roleCode === "ADMIN"
                    ? "alert"
                    : acc.roleCode === "MANAGER"
                    ? "accent"
                    : "neutral";
                return (
                  <div
                    key={acc.loginId}
                    className="p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
                          {acc.name}
                        </span>
                        <span className="text-[11px] font-mono text-[var(--hr-muted)] whitespace-nowrap">
                          {acc.loginId}
                        </span>
                        <HrBadge label={acc.roleBadgeLabel} tone={roleTone} />
                      </div>
                      <span className="text-[11px] text-[var(--hr-muted)] truncate">
                        {acc.companyName} · {acc.departmentName} · {acc.positionName}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={submittingId !== null}
                      onClick={() => {
                        setLoginId(acc.loginId);
                        setPassword("hr1234!");
                        void executeLogin(acc.loginId, "hr1234!");
                      }}
                      className="hr-btn hr-btn-primary hr-btn-sm shrink-0"
                    >
                      <LogIn className="w-3 h-3" />
                      <span>{isBusy ? "접속 중" : "접속"}</span>
                    </button>
                  </div>
                );
              })}
            </div>

            {/* 모바일 웹앱 전용 사용안내 및 부정방지 고지 */}
            <div className="sm:hidden mt-2 pt-3 border-t border-[var(--hr-line)] flex flex-col gap-2.5">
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
                        <strong className="text-[var(--hr-ink)]">1. 기기 등록</strong> : 로그인 후{" "}
                        <span className="text-[var(--hr-ink)]">출퇴근</span> 탭에서 지문 또는 Face ID로 본인 단말기 등록 (1인 1단말기)
                      </li>
                      <li>
                        <strong className="text-[var(--hr-ink)]">2. 출퇴근</strong> : 근무지 GPS 반경(30m) 또는 사내 Wi-Fi에서 출근·퇴근 처리 (소정 퇴근시각 이전 퇴근 시 조퇴 자동 기록)
                      </li>
                      <li>
                        <strong className="text-[var(--hr-ink)]">3. 근태신청</strong> : 연차·오전반차·오후반차·초과근무·일반기안 신청 및 잔여 연차 확인
                      </li>
                      <li>
                        <strong className="text-[var(--hr-ink)]">4. 내 기록 · 소통</strong> : 일별 출퇴근·근무시간 조회, 사내공지 열람 확인 및 게시판 확인
                      </li>
                      <li>
                        <strong className="text-[var(--hr-ink)]">5. 내 문서</strong> : 근로계약서·비밀유지서약서 생체 전자서명, 통장사본·주민등록등본 제출, 급여명세서·증명서 및 사내규정 조회·검색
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

            {/* PC용 고밀도 테이블 */}
            <div className="hidden sm:block hr-grid-wrap">
              <table className="hr-grid">
                <thead>
                  <tr>
                    <th>접속</th>
                    <th>아이디</th>
                    <th>성명</th>
                    <th>소속</th>
                    <th>부서</th>
                    <th>직급·직책</th>
                    <th>구분</th>
                  </tr>
                </thead>
                <tbody>
                  {TEST_ACCOUNTS.map((acc) => {
                    const isBusy = submittingId === acc.loginId;
                    const roleTone =
                      acc.roleCode === "ADMIN"
                        ? "alert"
                        : acc.roleCode === "MANAGER"
                        ? "accent"
                        : "neutral";
                    return (
                      <tr key={acc.loginId}>
                        <td>
                          <button
                            type="button"
                            disabled={submittingId !== null}
                            onClick={() => {
                              setLoginId(acc.loginId);
                              setPassword("hr1234!");
                              void executeLogin(acc.loginId, "hr1234!");
                            }}
                            className="hr-btn hr-btn-primary hr-btn-sm"
                          >
                            <LogIn className="w-3 h-3" />
                            <span>{isBusy ? "접속 중" : "접속"}</span>
                          </button>
                        </td>
                        <td className="font-mono">{acc.loginId}</td>
                        <td className="font-bold">{acc.name}</td>
                        <td>{acc.companyName}</td>
                        <td>{acc.departmentName}</td>
                        <td>{acc.positionName}</td>
                        <td>
                          <HrBadge label={acc.roleBadgeLabel} tone={roleTone} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default HrLoginScreen;

"use client";

import React, { useState } from "react";
import { LogIn } from "lucide-react";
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
  departmentName: string;
  positionName: string;
  roleCode: HrRoleCode;
}

const TEST_ACCOUNTS: QuickAccountItem[] = [
  {
    loginId: "hradmin",
    employeeNo: "HR-2024-001",
    name: "이정용",
    departmentName: "경영총괄본부",
    positionName: "대표이사",
    roleCode: "ADMIN",
  },
  {
    loginId: "hrmanager",
    employeeNo: "HR-2024-002",
    name: "박서연",
    departmentName: "인사총무팀",
    positionName: "인사팀장",
    roleCode: "MANAGER",
  },
  {
    loginId: "emp01",
    employeeNo: "HR-2025-003",
    name: "김민준",
    departmentName: "기술개발팀",
    positionName: "선임연구원",
    roleCode: "EMPLOYEE",
  },
  {
    loginId: "emp02",
    employeeNo: "HR-2025-004",
    name: "정하윤",
    departmentName: "현장운영팀",
    positionName: "대리",
    roleCode: "EMPLOYEE",
  },
  {
    loginId: "emp03",
    employeeNo: "HR-2026-005",
    name: "최도현",
    departmentName: "기업영업팀",
    positionName: "사원",
    roleCode: "EMPLOYEE",
  },
];

export function HrLoginScreen({ onLoginSuccess, onError }: HrLoginScreenProps) {
  const [loginId, setLoginId] = useState("hradmin");
  const [password, setPassword] = useState("hr1234!");
  const [submittingId, setSubmittingId] = useState<string | null>(null);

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
            <div className="text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">테스트 계정</div>
            <div className="hr-grid-wrap">
              <table className="hr-grid">
                <thead>
                  <tr>
                    <th>접속</th>
                    <th>아이디</th>
                    <th>성명</th>
                    <th>부서</th>
                    <th>직책·직급</th>
                    <th>권한</th>
                    <th>사번</th>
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
                        <td>{acc.name}</td>
                        <td>{acc.departmentName}</td>
                        <td>{acc.positionName}</td>
                        <td>
                          <HrBadge label={HR_ROLE_LABELS[acc.roleCode]} tone={roleTone} />
                        </td>
                        <td className="font-mono">{acc.employeeNo}</td>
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

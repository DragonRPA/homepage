"use client";

import React, { useEffect, useMemo, useState } from "react";
import { RotateCcw, Search, UserCheck, Users, X } from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import {
  HR_ROLE_LABELS,
  type HrCompany,
  type HrRoleCode,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "./HrSharedUi";

interface SwitchEmployeeItem {
  id: number;
  employeeNo: string;
  loginId: string;
  name: string;
  companyId: number | null;
  companyName: string;
  departmentName: string;
  positionName: string;
  dutyName: string;
  roleCode: HrRoleCode;
  permissionGroupName: string;
}

export interface HrAccountSwitchModalProps {
  open: boolean;
  currentUid: number;
  companies: HrCompany[];
  impersonator: { id: number; name: string } | null;
  onClose: () => void;
  onSwitched: () => Promise<void>;
  onError: (msg: string) => void;
  onNotify: (msg: string) => void;
}

export function HrAccountSwitchModal({
  open,
  currentUid,
  companies,
  impersonator,
  onClose,
  onSwitched,
  onError,
  onNotify,
}: HrAccountSwitchModalProps) {
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [employees, setEmployees] = useState<SwitchEmployeeItem[]>([]);
  const [companyFilter, setCompanyFilter] = useState<string>("ALL");
  const [roleFilter, setRoleFilter] = useState<"ALL" | HrRoleCode>("ALL");
  const [keyword, setKeyword] = useState<string>("");

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    hrApiFetch<{
      success: true;
      employees: SwitchEmployeeItem[];
    }>("/api/hr/auth/switch")
      .then((res) => {
        if (!alive) return;
        setEmployees(res.employees || []);
      })
      .catch((err) => {
        if (!alive) return;
        onError(
          err instanceof Error
            ? err.message
            : "계정 전환 대상 목록을 불러오지 못했습니다."
        );
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, onError]);

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return employees.filter((emp) => {
      if (companyFilter !== "ALL" && String(emp.companyId || "") !== companyFilter) {
        return false;
      }
      if (roleFilter !== "ALL" && emp.roleCode !== roleFilter) {
        return false;
      }
      if (q) {
        const hay = `${emp.name} ${emp.employeeNo} ${emp.loginId} ${emp.companyName} ${emp.departmentName} ${emp.positionName} ${emp.dutyName} ${emp.permissionGroupName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [employees, companyFilter, roleFilter, keyword]);

  const handleSwitch = async (target: SwitchEmployeeItem) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await hrApiFetch<{
        success: true;
        restored: boolean;
        targetName: string;
      }>("/api/hr/auth/switch", {
        method: "POST",
        body: JSON.stringify({
          action: "SWITCH",
          targetEmployeeId: target.id,
        }),
      });
      onClose();
      onNotify(
        res.restored
          ? `원래 계정(${res.targetName})으로 복귀했습니다.`
          : `${res.targetName} 계정으로 전환했습니다.`
      );
      await onSwitched();
    } catch (err) {
      onError(err instanceof Error ? err.message : "계정 전환에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await hrApiFetch<{ success: true; targetName: string }>(
        "/api/hr/auth/switch",
        {
          method: "POST",
          body: JSON.stringify({ action: "RESTORE" }),
        }
      );
      onClose();
      onNotify(`원래 계정(${res.targetName})으로 복귀했습니다.`);
      await onSwitched();
    } catch (err) {
      onError(err instanceof Error ? err.message : "계정 복귀에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 hr-overlay flex items-center justify-center p-3"
    >
      <div className="hr-panel w-full max-w-2xl max-h-[85dvh] flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--hr-border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Users className="w-4 h-4 shrink-0 text-[var(--hr-accent)]" />
            <span className="text-sm font-bold whitespace-nowrap">
              테스트 계정 전환
            </span>
            <span className="text-xs text-[var(--hr-muted)] truncate">
              총 {filtered.length}명
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {impersonator ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRestore()}
                className="hr-btn hr-btn-primary hr-btn-sm whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>원래 계정 복귀 ({impersonator.name})</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="hr-btn hr-btn-sm"
              aria-label="닫기"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 필터 바 */}
        <div className="p-3 border-b border-[var(--hr-border)] grid grid-cols-1 sm:grid-cols-3 gap-2">
          <HrField label="회사">
            <select
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              className="hr-select w-full"
            >
              <option value="ALL">전체 ({companies.length}개사)</option>
              {companies.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>
          </HrField>

          <HrField label="역할">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as "ALL" | HrRoleCode)}
              className="hr-select w-full"
            >
              <option value="ALL">전체</option>
              <option value="ADMIN">총괄관리자</option>
              <option value="MANAGER">부서관리자</option>
              <option value="EMPLOYEE">일반구성원</option>
            </select>
          </HrField>

          <HrField label="구성원 검색">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--hr-muted)]" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="성명·사번·부서·직급"
                className="hr-input w-full !pl-8"
              />
            </div>
          </HrField>
        </div>

        {/* 구성원 목록 */}
        <div className="flex-1 overflow-y-auto divide-y divide-[var(--hr-border)]">
          {loading ? (
            <div className="p-6 text-center text-xs text-[var(--hr-muted)]">
              불러오는 중
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--hr-muted)]">
              조건에 맞는 구성원이 없습니다.
            </div>
          ) : (
            filtered.map((emp) => {
              const isCurrent = emp.id === currentUid;
              const isOriginal = impersonator && emp.id === impersonator.id;
              return (
                <div
                  key={emp.id}
                  className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                    isCurrent ? "bg-[var(--hr-primary-tint)]" : ""
                  }`}
                >
                  <div className="min-w-0 flex flex-col gap-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-[var(--hr-ink)]">
                        {emp.name}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--hr-muted)]">
                        {emp.employeeNo}
                      </span>
                      <HrBadge
                        label={HR_ROLE_LABELS[emp.roleCode]}
                        tone={emp.roleCode === "EMPLOYEE" ? "neutral" : "accent"}
                      />
                      {isCurrent ? <HrBadge label="현재 계정" tone="accent" /> : null}
                      {isOriginal ? <HrBadge label="원래 계정" tone="alert" /> : null}
                    </div>
                    <div className="text-[11px] text-[var(--hr-muted)] truncate">
                      {emp.companyName ? `${emp.companyName} · ` : ""}
                      {emp.departmentName} · {emp.positionName || "-"}
                      {emp.dutyName ? ` (${emp.dutyName})` : ""}
                      {emp.permissionGroupName ? ` · ${emp.permissionGroupName}` : ""}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busy || isCurrent}
                    onClick={() => void handleSwitch(emp)}
                    className={`hr-btn hr-btn-sm shrink-0 whitespace-nowrap ${
                      isCurrent ? "" : "hr-btn-primary"
                    }`}
                  >
                    <UserCheck className="w-3 h-3" />
                    <span>{isCurrent ? "사용중" : isOriginal ? "복귀" : "전환"}</span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

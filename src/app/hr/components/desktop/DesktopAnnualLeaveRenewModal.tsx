"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, RefreshCw, RotateCcw, X } from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import {
  calculateFiscalYearAnnualLeave,
  type HrProRataRoundingMode,
} from "@/lib/hrStandaloneDomain";
import {
  HR_COMPANY_TYPE_LABELS,
  type HrCompany,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";

export interface AnnualRenewTargetEmployee {
  employeeId: number;
  employeeNo: string;
  name: string;
  companyId: number | null;
  companyName: string;
  departmentName: string;
  positionName: string;
  hireDate: string;
  grantedDays: number;
}

interface DesktopAnnualLeaveRenewModalProps {
  open: boolean;
  defaultYear: number;
  companies: HrCompany[];
  employees: AnnualRenewTargetEmployee[];
  onClose: () => void;
  onSuccess: (message: string) => Promise<void>;
  onError: (message: string) => void;
}

export function DesktopAnnualLeaveRenewModal({
  open,
  defaultYear,
  companies,
  employees,
  onClose,
  onSuccess,
  onError,
}: DesktopAnnualLeaveRenewModalProps) {
  const [renewYear, setRenewYear] = useState<number>(defaultYear);
  const [roundingMode, setRoundingMode] =
    useState<HrProRataRoundingMode>("HALF_STEP_UP");
  const [companyFilter, setCompanyFilter] = useState<string>("ALL");
  const [rowFilter, setRowFilter] = useState<
    "ALL" | "CHANGED" | "OVERRIDDEN" | "REVIEW"
  >("ALL");
  const [searchText, setSearchText] = useState<string>("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [overrideDaysByEmp, setOverrideDaysByEmp] = useState<
    Record<number, string>
  >({});
  const [noteByEmp, setNoteByEmp] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState<boolean>(false);

  const yearOptions = useMemo(() => {
    const base = defaultYear;
    return [base - 1, base, base + 1, base + 2];
  }, [defaultYear]);

  useEffect(() => {
    if (!open) return;
    setRenewYear(defaultYear);
    setSelectedIds(employees.map((e) => e.employeeId));
    setOverrideDaysByEmp({});
    setNoteByEmp({});
    setCompanyFilter("ALL");
    setRowFilter("ALL");
    setSearchText("");
  }, [open, defaultYear, employees]);

  const computedRows = useMemo(() => {
    return employees.map((emp) => {
      const calc = calculateFiscalYearAnnualLeave(
        emp.hireDate,
        renewYear,
        roundingMode
      );
      const rawOverride = overrideDaysByEmp[emp.employeeId];
      const hasOverride =
        rawOverride !== undefined &&
        rawOverride.trim() !== "" &&
        Number.isFinite(Number(rawOverride));
      const finalDays = hasOverride
        ? Math.round(Number(rawOverride) * 10) / 10
        : calc.calculatedDays;
      const isOverridden =
        hasOverride && Math.abs(finalDays - calc.calculatedDays) > 0.001;
      const diffFromCurrent =
        Math.round((finalDays - emp.grantedDays) * 10) / 10;

      return {
        ...emp,
        calc,
        finalDays,
        isOverridden,
        diffFromCurrent,
        note: noteByEmp[emp.employeeId] ?? "",
      };
    });
  }, [employees, renewYear, roundingMode, overrideDaysByEmp, noteByEmp]);

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return computedRows.filter((row) => {
      if (
        companyFilter !== "ALL" &&
        String(row.companyId || "") !== companyFilter
      ) {
        return false;
      }
      if (rowFilter === "CHANGED" && Math.abs(row.diffFromCurrent) < 0.001) {
        return false;
      }
      if (rowFilter === "OVERRIDDEN" && !row.isOverridden) {
        return false;
      }
      if (rowFilter === "REVIEW" && !row.calc.needsReview) {
        return false;
      }
      if (q) {
        const hay = `${row.employeeNo} ${row.name} ${row.companyName} ${row.departmentName} ${row.hireDate} ${row.calc.formulaNote}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [computedRows, companyFilter, rowFilter, searchText]);

  const allFilteredIds = useMemo(
    () => filteredRows.map((r) => r.employeeId),
    [filteredRows]
  );
  const isAllFilteredSelected =
    allFilteredIds.length > 0 &&
    allFilteredIds.every((id) => selectedIds.includes(id));

  const auditSummary = useMemo(() => {
    const selectedSet = new Set(selectedIds);
    let count = 0;
    let currentSum = 0;
    let calcSum = 0;
    let finalSum = 0;
    let overriddenCount = 0;
    for (const r of computedRows) {
      if (!selectedSet.has(r.employeeId)) continue;
      count += 1;
      currentSum += r.grantedDays;
      calcSum += r.calc.calculatedDays;
      finalSum += r.finalDays;
      if (r.isOverridden) overriddenCount += 1;
    }
    return {
      count,
      currentSum: Math.round(currentSum * 10) / 10,
      calcSum: Math.round(calcSum * 10) / 10,
      finalSum: Math.round(finalSum * 10) / 10,
      overriddenCount,
    };
  }, [computedRows, selectedIds]);

  const handleToggleAllFiltered = () => {
    if (isAllFilteredSelected) {
      const rm = new Set(allFilteredIds);
      setSelectedIds((prev) => prev.filter((id) => !rm.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...allFilteredIds])));
    }
  };

  const handleResetOverrides = () => {
    setOverrideDaysByEmp({});
    setNoteByEmp({});
  };

  const handleSubmitRenew = async () => {
    const selectedSet = new Set(selectedIds);
    const targets = computedRows.filter((r) => selectedSet.has(r.employeeId));
    if (targets.length === 0) {
      onError("갱신할 대상 구성원을 1명 이상 선택하십시오.");
      return;
    }
    for (const t of targets) {
      if (!Number.isFinite(t.finalDays) || t.finalDays < 0 || t.finalDays > 60) {
        onError(
          `${t.name}(${t.employeeNo})의 적용 연차는 0일~60일 사이여야 합니다.`
        );
        return;
      }
    }

    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `${renewYear}년 회계연도 기준 ${targets.length}명의 부여연차를 일괄 갱신하시겠습니까?${
          auditSummary.overriddenCount > 0
            ? ` (개별 조정 ${auditSummary.overriddenCount}명 포함)`
            : ""
        }`
      )
    ) {
      return;
    }

    setSubmitting(true);
    try {
      const items = targets.map((t) => {
        const baseReason = `${renewYear}년 회계연도 일괄갱신 (${t.calc.formulaNote})`;
        const customNote = t.note.trim();
        const reason = t.isOverridden
          ? `${baseReason} · 개별조정 ${t.calc.calculatedDays}→${t.finalDays}일${
              customNote ? ` (${customNote})` : ""
            }`
          : customNote
          ? `${baseReason} · ${customNote}`
          : baseReason;
        return {
          employeeId: t.employeeId,
          grantedDays: t.finalDays,
          reason,
          isOverridden: t.isOverridden,
        };
      });

      const res = await hrApiFetch<{
        success: true;
        updatedCount: number;
        overriddenCount: number;
      }>("/api/hr/leaves", {
        method: "POST",
        body: JSON.stringify({
          action: "BULK_RENEW_ANNUAL_LEAVE",
          targetYear: renewYear,
          roundingMode,
          items,
        }),
      });

      await onSuccess(
        `${renewYear}년 전 임직원 연차 일괄갱신 완료 (${res.updatedCount}명 반영${
          res.overriddenCount > 0 ? `, 개별조정 ${res.overriddenCount}명` : ""
        }).`
      );
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : "연차 일괄갱신에 실패했습니다.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3">
      <div className="hr-panel w-full max-w-6xl h-[88vh] flex flex-col overflow-hidden">
        {/* 헤더 */}
        <div className="px-4 py-3 border-b border-[var(--hr-border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <RefreshCw className="w-4 h-4 shrink-0 text-[var(--hr-accent)]" />
            <span className="text-sm font-bold whitespace-nowrap">
              연차 일괄갱신 (근로기준법 회계연도 기준)
            </span>
            <span className="text-xs text-[var(--hr-ink-muted)] truncate">
              기본 15일 + 만 3년차부터 2년마다 +1일 (최대 25일) · 전년도 중도입사 비례연차 (0.5 미만→0.5일, 0.5 이상→1일)
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="hr-btn hr-btn-sm"
            aria-label="닫기"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 상단 조건 및 필터 바 */}
        <div className="px-4 py-3 border-b border-[var(--hr-border)] bg-[var(--hr-bg-subtle)] flex flex-wrap items-end justify-between gap-2.5">
          <div className="flex flex-wrap items-end gap-2.5">
            <HrField label="갱신 기준연도">
              <select
                value={renewYear}
                onChange={(e) => {
                  setRenewYear(Number(e.target.value));
                  setOverrideDaysByEmp({});
                }}
                className="hr-select w-28"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}년 (1/1)
                  </option>
                ))}
              </select>
            </HrField>

            <HrField label="비례연차 소수점 처리">
              <select
                value={roundingMode}
                onChange={(e) => {
                  setRoundingMode(e.target.value as HrProRataRoundingMode);
                  setOverrideDaysByEmp({});
                }}
                className="hr-select w-48"
              >
                <option value="HALF_STEP_UP">0.5 미만→0.5일 / 0.5 이상→1일</option>
                <option value="CEIL_INT">정수 올림</option>
                <option value="ROUND_1">소수 1자리 반올림</option>
              </select>
            </HrField>

            <HrField label="회사">
              <select
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value)}
                className="hr-select w-40"
              >
                <option value="ALL">전체 ({companies.length}개사)</option>
                {companies.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    [{HR_COMPANY_TYPE_LABELS[c.companyType]}] {c.name}
                  </option>
                ))}
              </select>
            </HrField>

            <HrField label="검토 필터">
              <select
                value={rowFilter}
                onChange={(e) =>
                  setRowFilter(
                    e.target.value as "ALL" | "CHANGED" | "OVERRIDDEN" | "REVIEW"
                  )
                }
                className="hr-select w-36"
              >
                <option value="ALL">전체 ({computedRows.length}명)</option>
                <option value="CHANGED">변동 대상</option>
                <option value="OVERRIDDEN">개별수정 건</option>
                <option value="REVIEW">확인필요 (당해입사·미등록)</option>
              </select>
            </HrField>

            <HrField label="구성원 검색">
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="사번·성명·부서"
                className="hr-input w-36"
              />
            </HrField>
          </div>

          <button
            type="button"
            onClick={handleResetOverrides}
            disabled={auditSummary.overriddenCount === 0}
            className="hr-btn whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>계산값 일괄복원</span>
          </button>
        </div>

        {/* 중앙 검토 및 개별수정 그리드 */}
        <div className="hr-grid-wrap flex-1 overflow-auto">
          <table className="hr-grid">
            <thead>
              <tr>
                <th className="w-9 text-center">
                  <input
                    type="checkbox"
                    aria-label="전체 선택"
                    checked={isAllFilteredSelected}
                    onChange={handleToggleAllFiltered}
                  />
                </th>
                <th>사번</th>
                <th>성명</th>
                <th>회사</th>
                <th>부서</th>
                <th>입사일</th>
                <th className="text-right">현재부여</th>
                <th className="text-right">법정산출</th>
                <th>산출근거</th>
                <th>최종 적용(일)</th>
                <th>특이사항·개별조정 사유</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="text-center text-[var(--hr-ink-muted)]">
                    내용 없음
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const checked = selectedIds.includes(row.employeeId);
                  const inputVal =
                    overrideDaysByEmp[row.employeeId] !== undefined
                      ? overrideDaysByEmp[row.employeeId]
                      : String(row.calc.calculatedDays);
                  return (
                    <tr
                      key={row.employeeId}
                      className={row.isOverridden ? "bg-[var(--hr-accent-soft)]" : ""}
                    >
                      <td className="text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              prev.includes(row.employeeId)
                                ? prev.filter((id) => id !== row.employeeId)
                                : [...prev, row.employeeId]
                            )
                          }
                        />
                      </td>
                      <td className="font-mono text-[var(--hr-ink-sub)]">
                        {row.employeeNo}
                      </td>
                      <td className="font-bold">
                        <div className="flex items-center gap-1">
                          <span>{row.name}</span>
                          {row.isOverridden ? (
                            <HrBadge label="개별수정" tone="accent" />
                          ) : row.calc.needsReview ? (
                            <HrBadge label="확인" tone="alert" />
                          ) : null}
                        </div>
                      </td>
                      <td>{row.companyName || "-"}</td>
                      <td>{row.departmentName}</td>
                      <td className="font-mono text-[var(--hr-ink-sub)]">
                        {row.hireDate || "미등록"}
                      </td>
                      <td className="text-right font-mono">{row.grantedDays}일</td>
                      <td className="text-right font-mono font-bold text-[var(--hr-accent)]">
                        {row.calc.calculatedDays}일
                      </td>
                      <td className="text-xs text-[var(--hr-ink-sub)]">
                        {row.calc.formulaNote}
                      </td>
                      <td>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max="60"
                            value={inputVal}
                            onChange={(e) =>
                              setOverrideDaysByEmp((prev) => ({
                                ...prev,
                                [row.employeeId]: e.target.value,
                              }))
                            }
                            className="hr-input !h-7 w-20 text-right font-mono font-bold"
                          />
                          {row.diffFromCurrent !== 0 ? (
                            <span
                              className={`text-[11px] font-mono whitespace-nowrap ${
                                row.diffFromCurrent > 0
                                  ? "text-[var(--hr-accent)]"
                                  : "text-[var(--hr-alert)]"
                              }`}
                            >
                              {row.diffFromCurrent > 0
                                ? `+${row.diffFromCurrent}`
                                : row.diffFromCurrent}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td>
                        <input
                          type="text"
                          value={row.note}
                          onChange={(e) =>
                            setNoteByEmp((prev) => ({
                              ...prev,
                              [row.employeeId]: e.target.value,
                            }))
                          }
                          placeholder="육아휴직·경력인정 등 특이사항"
                          className="hr-input !h-7 w-52 text-xs"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 최하단 대차 요약 + 일괄 반영 버튼 */}
        <div className="px-4 py-3 border-t border-[var(--hr-border)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium whitespace-nowrap">
            <span>
              선택 {auditSummary.count}명 | 현재 {auditSummary.currentSum}일 → 법정산출{" "}
              {auditSummary.calcSum}일 → 최종적용 {auditSummary.finalSum}일
            </span>
            {auditSummary.overriddenCount > 0 ? (
              <HrBadge
                label={`개별수정 ${auditSummary.overriddenCount}명`}
                tone="accent"
              />
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="hr-btn">
              취소
            </button>
            <button
              type="button"
              disabled={submitting || auditSummary.count === 0}
              onClick={() => void handleSubmitRenew()}
              className="hr-btn hr-btn-success whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {submitting
                  ? "반영중"
                  : `전 임직원 연차 일괄반영 (${auditSummary.count}명)`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

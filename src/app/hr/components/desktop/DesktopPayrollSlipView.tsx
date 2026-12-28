"use client";

import React, { useMemo, useState } from "react";
import { Calculator, CheckCircle2, Download, Edit3, FileText, Printer, Send, X } from "lucide-react";
import {
  exportHrRowsToXlsx,
  formatKrCurrency,
  hrApiFetch,
} from "@/lib/hrClientApi";
import {
  HR_EMPLOYMENT_TYPE_LABELS,
  HR_PAYROLL_STATUS_LABELS,
  HR_WAGE_TYPE_LABELS,
  type HrPayrollItem,
  type HrPayrollStatus,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";
import type { HrDesktopViewProps } from "./DesktopAttendanceLedgerView";

export function DesktopPayrollSlipView({
  data,
  onRefresh,
  onError,
  onNotify,
}: HrDesktopViewProps) {
  const isManagerOrAdmin =
    data.user.roleCode === "ADMIN" || data.user.roleCode === "MANAGER";

  const [deptFilter, setDeptFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | HrPayrollStatus>(
    "ALL"
  );
  const [busy, setBusy] = useState(false);

  // 항목보정 모달 상태
  const [editItem, setEditItem] = useState<HrPayrollItem | null>(null);
  const [editOtHours, setEditOtHours] = useState<number>(0);
  const [editUnpaidDays, setEditUnpaidDays] = useState<number>(0);
  const [editOtherAllow, setEditOtherAllow] = useState<number>(0);
  const [editOtherDeduct, setEditOtherDeduct] = useState<number>(0);
  const [editNote, setEditNote] = useState<string>("");

  // 개별 급여명세서 보기 모달 상태
  const [slipItem, setSlipItem] = useState<HrPayrollItem | null>(null);

  const filteredPayrolls = useMemo(() => {
    return data.payrolls.filter((p) => {
      if (deptFilter !== "ALL" && p.departmentName !== deptFilter) {
        return false;
      }
      if (statusFilter !== "ALL" && p.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [data.payrolls, deptFilter, statusFilter]);

  const totals = useMemo(() => {
    let gross = 0;
    let net = 0;
    let ded = 0;
    for (const row of filteredPayrolls) {
      gross += Number(row.grossPay || 0);
      net += Number(row.netPay || 0);
      ded += Number(row.deductionTotal || 0);
    }
    const diff = gross - (net + ded);
    return { gross, net, ded, diff };
  }, [filteredPayrolls]);

  const handleCalculateMonth = async () => {
    if (!isManagerOrAdmin) {
      onError("급여 산출은 관리자 권한이 필요합니다.");
      return;
    }
    setBusy(true);
    try {
      const res = await hrApiFetch<{
        success: true;
        calculatedCount: number;
      }>("/api/hr/payroll", {
        method: "POST",
        body: JSON.stringify({
          action: "CALCULATE_MONTH",
          yearMonth: data.yearMonth,
        }),
      });
      onNotify(
        `${data.yearMonth} 귀속 ${res.calculatedCount}명 급여 산출이 완료되었습니다.`
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "급여 산출에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const openEditModal = (item: HrPayrollItem) => {
    if (!isManagerOrAdmin) {
      onError("급여 항목보정은 관리자 권한이 필요합니다.");
      return;
    }
    setEditItem(item);
    setEditOtHours(item.overtimeHours);
    setEditUnpaidDays(item.unpaidDeductDays);
    setEditOtherAllow(item.otherAllowance);
    setEditOtherDeduct(item.otherDeduction);
    setEditNote(item.note || "");
  };

  const handleUpdateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/payroll", {
        method: "POST",
        body: JSON.stringify({
          action: "UPDATE_ITEM",
          id: editItem.id,
          overtimeHours: Number(editOtHours || 0),
          unpaidDeductDays: Number(editUnpaidDays || 0),
          otherAllowance: Number(editOtherAllow || 0),
          otherDeduction: Number(editOtherDeduct || 0),
          note: editNote.trim(),
        }),
      });
      setEditItem(null);
      onNotify("급여 항목보정이 재산출 반영되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "항목보정에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateStatus = async (status: "CONFIRMED" | "PUBLISHED") => {
    if (!isManagerOrAdmin) {
      onError("급여 확정 및 배포는 관리자 권한이 필요합니다.");
      return;
    }
    if (data.payrolls.length === 0) {
      onError("먼저 근태연동 급여산출을 실행하십시오.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/payroll", {
        method: "POST",
        body: JSON.stringify({
          action: "UPDATE_STATUS",
          yearMonth: data.yearMonth,
          status,
        }),
      });
      onNotify(
        status === "CONFIRMED"
          ? `${data.yearMonth} 급여정산이 확정되었습니다.`
          : `${data.yearMonth} 급여명세서가 배포되었습니다.`
      );
      await onRefresh();
    } catch (err) {
      onError(
        err instanceof Error ? err.message : "급여 상태 전환에 실패했습니다."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExportExcel = () => {
    const companyNameByEmpId = new Map(
      data.directory.map((e) => [e.id, e.companyName || "-"])
    );
    const rows = filteredPayrolls.map((r) => ({
      귀속연월: r.yearMonth,
      회사: companyNameByEmpId.get(r.employeeId) || "-",
      사번: r.employeeNo,
      성명: r.employeeName,
      부서: r.departmentName,
      채용유형: HR_EMPLOYMENT_TYPE_LABELS[r.employmentType],
      임금형태: HR_WAGE_TYPE_LABELS[r.wageType],
      근무일수: r.workDays,
      승인초과h: r.overtimeHours,
      야간h: r.nightHours,
      미승인대기h: r.pendingOvertimeHours,
      포괄포함h: r.fixedOtHours,
      기본급: r.basePay,
      초과수당: r.overtimePay,
      식대: r.mealAllowance,
      기타수당: r.otherAllowance,
      지급총액: r.grossPay,
      국민연금: r.nationalPension,
      건강장기요양: r.healthInsurance + r.longTermCare,
      고용보험: r.employmentInsurance,
      소득지방소득세: r.incomeTax + r.localIncomeTax,
      기타공제: r.otherDeduction,
      공제총액: r.deductionTotal,
      실지급액: r.netPay,
      상태: HR_PAYROLL_STATUS_LABELS[r.status],
    }));
    exportHrRowsToXlsx(`급여정산목록_${data.yearMonth}`, "급여정산", rows);
    onNotify("급여정산 엑셀 파일이 생성되었습니다.");
  };

  const statusTone = (st: HrPayrollStatus) =>
    st === "PUBLISHED"
      ? "accent"
      : st === "CONFIRMED"
      ? "accent"
      : "alert";

  return (
    <div className="flex flex-col gap-3 h-full">
      {/* 1. 좌상단 Scope 필터 + 2. 우상단 급여산출·엑셀 내보내기 */}
      <div className="hr-no-print hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <HrField label="귀속연월">
            <input
              type="month"
              value={data.yearMonth}
              onChange={(e) => {
                if (e.target.value) {
                  void onRefresh({ ym: e.target.value });
                }
              }}
              className="hr-input w-36"
            />
          </HrField>

          <HrField label="부서 필터">
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="hr-select w-36"
            >
              <option value="ALL">전체</option>
              {data.departments.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </HrField>

          <HrField label="정산상태">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | HrPayrollStatus)
              }
              className="hr-select w-32"
            >
              <option value="ALL">전체</option>
              <option value="DRAFT">산출대기</option>
              <option value="CONFIRMED">정산확정</option>
              <option value="PUBLISHED">명세서배포</option>
            </select>
          </HrField>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isManagerOrAdmin ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCalculateMonth()}
              className="hr-btn hr-btn-primary"
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>근태연동 급여산출</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={handleExportExcel}
            className="hr-btn"
          >
            <Download className="w-3.5 h-3.5" />
            <span>엑셀 내보내기</span>
          </button>
        </div>
      </div>

      {/* 3. 중앙 본문 고밀도 급여정산 목록 (최좌측 조치 컬럼 배치) */}
      <div className="hr-no-print hr-grid-wrap flex-1 min-h-[410px]">
        <table className="hr-grid">
          <thead>
            <tr>
              <th className="whitespace-nowrap">조치</th>
              <th className="whitespace-nowrap">사번</th>
              <th className="whitespace-nowrap">성명</th>
              <th className="whitespace-nowrap">부서</th>
              <th className="whitespace-nowrap">채용·임금</th>
              <th className="whitespace-nowrap">근무일수</th>
              <th className="whitespace-nowrap">승인초과(h)</th>
              <th className="whitespace-nowrap">야간(h)</th>
              <th className="whitespace-nowrap">미승인대기(h)</th>
              <th className="whitespace-nowrap">기본급</th>
              <th className="whitespace-nowrap">초과수당</th>
              <th className="whitespace-nowrap">식대</th>
              <th className="whitespace-nowrap">기타수당</th>
              <th className="whitespace-nowrap">지급총액</th>
              <th className="whitespace-nowrap">국민연금</th>
              <th className="whitespace-nowrap">건강·장기요양</th>
              <th className="whitespace-nowrap">고용보험</th>
              <th className="whitespace-nowrap">소득·지방소득세</th>
              <th className="whitespace-nowrap">기타공제</th>
              <th className="whitespace-nowrap">공제총액</th>
              <th className="whitespace-nowrap">실지급액</th>
              <th className="whitespace-nowrap">상태</th>
            </tr>
          </thead>
          <tbody>
            {filteredPayrolls.length === 0 ? (
              <tr>
                <td
                  colSpan={22}
                  className="text-center text-[var(--hr-ink-muted)] whitespace-nowrap"
                >
                  내용 없음
                </td>
              </tr>
            ) : (
              filteredPayrolls.map((row) => {
                const healthPlusCare = row.healthInsurance + row.longTermCare;
                const taxTotal = row.incomeTax + row.localIncomeTax;
                return (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap">
                      <div className="flex items-center gap-1 whitespace-nowrap">
                        {isManagerOrAdmin ? (
                          <button
                            type="button"
                            onClick={() => openEditModal(row)}
                            className="hr-btn hr-btn-sm whitespace-nowrap"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>항목보정</span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setSlipItem(row)}
                          className="hr-btn hr-btn-primary hr-btn-sm whitespace-nowrap"
                        >
                          <FileText className="w-3 h-3" />
                          <span>명세서 보기</span>
                        </button>
                      </div>
                    </td>
                    <td className="font-mono text-[var(--hr-ink-sub)] whitespace-nowrap">
                      {row.employeeNo}
                    </td>
                    <td className="font-bold whitespace-nowrap">{row.employeeName}</td>
                    <td className="whitespace-nowrap">{row.departmentName}</td>
                    <td className="whitespace-nowrap">
                      <HrBadge
                        label={`${HR_EMPLOYMENT_TYPE_LABELS[row.employmentType]}·${
                          HR_WAGE_TYPE_LABELS[row.wageType]
                        }`}
                        tone={
                          row.wageType === "COMPREHENSIVE"
                            ? "accent"
                            : "neutral"
                        }
                      />
                    </td>
                    <td className="font-mono text-right whitespace-nowrap">{row.workDays}일</td>
                    <td className="font-mono text-right whitespace-nowrap">{row.overtimeHours}h</td>
                    <td className="font-mono text-right whitespace-nowrap">{row.nightHours}h</td>
                    <td
                      className={`font-mono text-right whitespace-nowrap ${
                        row.pendingOvertimeHours > 0
                          ? "font-bold text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/40"
                          : "text-[var(--hr-ink-muted)]"
                      }`}
                    >
                      {row.pendingOvertimeHours > 0
                        ? `${row.pendingOvertimeHours}h`
                        : "-"}
                    </td>
                    <td className="font-mono text-right whitespace-nowrap">
                      {formatKrCurrency(row.basePay)}
                    </td>
                    <td className="font-mono text-right whitespace-nowrap">
                      {formatKrCurrency(row.overtimePay)}
                    </td>
                    <td className="font-mono text-right whitespace-nowrap">
                      {formatKrCurrency(row.mealAllowance)}
                    </td>
                    <td className="font-mono text-right whitespace-nowrap">
                      {formatKrCurrency(row.otherAllowance)}
                    </td>
                    <td className="font-mono text-right font-bold text-[var(--hr-primary)] whitespace-nowrap">
                      {formatKrCurrency(row.grossPay)}
                    </td>
                    <td className="font-mono text-right whitespace-nowrap">
                      {formatKrCurrency(row.nationalPension)}
                    </td>
                    <td className="font-mono text-right whitespace-nowrap">
                      {formatKrCurrency(healthPlusCare)}
                    </td>
                    <td className="font-mono text-right whitespace-nowrap">
                      {formatKrCurrency(row.employmentInsurance)}
                    </td>
                    <td className="font-mono text-right whitespace-nowrap">
                      {formatKrCurrency(taxTotal)}
                    </td>
                    <td className="font-mono text-right whitespace-nowrap">
                      {formatKrCurrency(row.otherDeduction)}
                    </td>
                    <td className="font-mono text-right font-bold text-[var(--hr-danger)] whitespace-nowrap">
                      {formatKrCurrency(row.deductionTotal)}
                    </td>
                    <td className="font-mono text-right font-extrabold text-[var(--hr-success)] whitespace-nowrap">
                      {formatKrCurrency(row.netPay)}
                    </td>
                    <td className="whitespace-nowrap">
                      <HrBadge
                        label={HR_PAYROLL_STATUS_LABELS[row.status]}
                        tone={statusTone(row.status)}
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 4. 우하단 대차대조 보존식 감사 바 */}
      <div className="hr-no-print hr-audit-bar">
        <div className="font-mono whitespace-nowrap">
          지급총액 {formatKrCurrency(totals.gross)} = 실지급액{" "}
          {formatKrCurrency(totals.net)} + 공제총액{" "}
          {formatKrCurrency(totals.ded)} | 차액 ₩
          {Math.round(totals.diff).toLocaleString("ko-KR")}
        </div>

        {isManagerOrAdmin ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || data.payrolls.length === 0}
              onClick={() => void handleUpdateStatus("CONFIRMED")}
              className="hr-btn hr-btn-primary"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>급여정산 확정</span>
            </button>
            <button
              type="button"
              disabled={busy || data.payrolls.length === 0}
              onClick={() => void handleUpdateStatus("PUBLISHED")}
              className="hr-btn hr-btn-success"
            >
              <Send className="w-4 h-4" />
              <span>급여명세서 배포</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* 급여 항목보정 모달 */}
      {editItem ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <form
            onSubmit={handleUpdateItem}
            className="hr-panel w-full max-w-lg p-4 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                급여 항목보정 · {editItem.employeeName} ({editItem.yearMonth})
              </span>
              <button
                type="button"
                onClick={() => setEditItem(null)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <HrField label="초과근로 시간 h">
                <input
                  type="number"
                  step={0.5}
                  min={0}
                  value={editOtHours}
                  onChange={(e) => setEditOtHours(Number(e.target.value))}
                  className="hr-input w-full font-mono"
                />
              </HrField>

              <HrField label="무급 차감일수">
                <input
                  type="number"
                  step={0.5}
                  min={0}
                  value={editUnpaidDays}
                  onChange={(e) => setEditUnpaidDays(Number(e.target.value))}
                  className="hr-input w-full font-mono"
                />
              </HrField>

              <HrField label="기타수당 합계 원">
                <input
                  type="number"
                  step={10000}
                  min={0}
                  value={editOtherAllow}
                  onChange={(e) => setEditOtherAllow(Number(e.target.value))}
                  className="hr-input w-full font-mono"
                />
              </HrField>

              <HrField label="기타공제 합계 원">
                <input
                  type="number"
                  step={1000}
                  min={0}
                  value={editOtherDeduct}
                  onChange={(e) => setEditOtherDeduct(Number(e.target.value))}
                  className="hr-input w-full font-mono"
                />
              </HrField>
            </div>

            <HrField label="정산 비고">
              <input
                type="text"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hr-border)]">
              <button
                type="button"
                onClick={() => setEditItem(null)}
                className="hr-btn"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={busy}
                className="hr-btn hr-btn-primary"
              >
                재산출 저장
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* 개별 급여명세서 모달 */}
      {slipItem ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <div className="hr-panel hr-print-sheet w-full max-w-2xl p-5 bg-[var(--hr-paper)] text-[var(--hr-ink)] flex flex-col gap-4">
            <div className="hr-no-print flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                개인별 급여명세서
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="hr-btn hr-btn-primary hr-btn-sm"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>명세서 인쇄</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSlipItem(null)}
                  className="hr-btn hr-btn-sm"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="text-center py-2 border-b-2 border-[var(--hr-ink)]">
              <h3 className="text-lg font-extrabold">
                {slipItem.yearMonth} 귀속 급여명세서
              </h3>
              <p className="text-xs text-[var(--hr-muted)] mt-0.5">
                (주)드래곤알피에이 · {slipItem.departmentName}{" "}
                {slipItem.positionName} {slipItem.employeeName} (
                {slipItem.employeeNo})
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono bg-[var(--hr-tint)] p-2.5 rounded border border-[var(--hr-line)]">
              <div className="whitespace-nowrap">
                임금형태: {HR_EMPLOYMENT_TYPE_LABELS[slipItem.employmentType]} ·{" "}
                {HR_WAGE_TYPE_LABELS[slipItem.wageType]}
              </div>
              <div className="whitespace-nowrap">근무일수: {slipItem.workDays}일</div>
              <div className="whitespace-nowrap">무급차감: {slipItem.unpaidDeductDays}일</div>
              <div className="whitespace-nowrap">승인초과: {slipItem.overtimeHours}시간</div>
              <div className="whitespace-nowrap">야간근로: {slipItem.nightHours}시간</div>
              <div className="whitespace-nowrap">
                포괄포함: {slipItem.fixedOtHours}시간
                {slipItem.pendingOvertimeHours > 0
                  ? ` (미승인 ${slipItem.pendingOvertimeHours}h)`
                  : ""}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <table className="w-full border-collapse border border-[var(--hr-ink)]">
                <thead>
                  <tr className="bg-[var(--hr-tint)]">
                    <th className="border border-[var(--hr-ink)] p-2 text-left">
                      지급항목
                    </th>
                    <th className="border border-[var(--hr-ink)] p-2 text-right">
                      금액
                    </th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  <tr>
                    <td className="border border-[var(--hr-ink)] p-2 font-sans">
                      기본급
                    </td>
                    <td className="border border-[var(--hr-ink)] p-2 text-right">
                      {formatKrCurrency(slipItem.basePay)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[var(--hr-ink)] p-2 font-sans">
                      초과근로수당
                    </td>
                    <td className="border border-[var(--hr-ink)] p-2 text-right">
                      {formatKrCurrency(slipItem.overtimePay)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[var(--hr-ink)] p-2 font-sans">
                      식대
                    </td>
                    <td className="border border-[var(--hr-ink)] p-2 text-right">
                      {formatKrCurrency(slipItem.mealAllowance)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[var(--hr-ink)] p-2 font-sans">
                      직책·기타수당
                    </td>
                    <td className="border border-[var(--hr-ink)] p-2 text-right">
                      {formatKrCurrency(slipItem.otherAllowance)}
                    </td>
                  </tr>
                  <tr className="bg-[var(--hr-tint)] font-bold">
                    <td className="border border-[var(--hr-ink)] p-2 font-sans">
                      지급총액
                    </td>
                    <td className="border border-[var(--hr-ink)] p-2 text-right text-[var(--hr-accent)]">
                      {formatKrCurrency(slipItem.grossPay)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <table className="w-full border-collapse border border-[var(--hr-ink)]">
                <thead>
                  <tr className="bg-[var(--hr-tint)]">
                    <th className="border border-[var(--hr-ink)] p-2 text-left">
                      공제항목
                    </th>
                    <th className="border border-[var(--hr-ink)] p-2 text-right">
                      금액
                    </th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  <tr>
                    <td className="border border-[var(--hr-ink)] p-2 font-sans">
                      국민연금
                    </td>
                    <td className="border border-[var(--hr-ink)] p-2 text-right">
                      {formatKrCurrency(slipItem.nationalPension)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[var(--hr-ink)] p-2 font-sans">
                      건강보험 · 장기요양
                    </td>
                    <td className="border border-[var(--hr-ink)] p-2 text-right">
                      {formatKrCurrency(
                        slipItem.healthInsurance + slipItem.longTermCare
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[var(--hr-ink)] p-2 font-sans">
                      고용보험
                    </td>
                    <td className="border border-[var(--hr-ink)] p-2 text-right">
                      {formatKrCurrency(slipItem.employmentInsurance)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[var(--hr-ink)] p-2 font-sans">
                      소득세 · 지방소득세
                    </td>
                    <td className="border border-[var(--hr-ink)] p-2 text-right">
                      {formatKrCurrency(
                        slipItem.incomeTax + slipItem.localIncomeTax
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[var(--hr-ink)] p-2 font-sans">
                      기타공제
                    </td>
                    <td className="border border-[var(--hr-ink)] p-2 text-right">
                      {formatKrCurrency(slipItem.otherDeduction)}
                    </td>
                  </tr>
                  <tr className="bg-[var(--hr-tint)] font-bold">
                    <td className="border border-[var(--hr-ink)] p-2 font-sans">
                      공제총액
                    </td>
                    <td className="border border-[var(--hr-ink)] p-2 text-right text-[var(--hr-alert)]">
                      {formatKrCurrency(slipItem.deductionTotal)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="p-3 bg-[var(--hr-tint)] border border-[var(--hr-ink)] rounded flex items-center justify-between font-bold">
              <span className="text-sm text-[var(--hr-ink)]">차인지급액 · 실지급액</span>
              <span className="text-base font-mono text-[var(--hr-accent)]">
                {formatKrCurrency(slipItem.netPay)}
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default DesktopPayrollSlipView;

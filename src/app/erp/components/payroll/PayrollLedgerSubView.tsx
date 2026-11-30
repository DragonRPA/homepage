"use client";

import React from "react";
import { RefreshCw, Upload } from "lucide-react";
import {
  formatErpCurrency,
  formatErpInputNumber,
  formatErpNumber,
  toErpInputString,
} from "@/lib/erpFormat";
import { SortableTh } from "../SortableTh";
import type { PayrollRecord } from "./PayrollEditAndOcrModals";

export interface PayrollLedgerSubViewProps {
  selectedMonth: string;
  isAdmin: boolean;
  sortedRecords: PayrollRecord[];
  summary: {
    count: number;
    totalGrossSum: number;
    totalDeductionSum: number;
    netSalarySum: number;
    totalServiceContractSum: number;
    totalPersonalExpenseSum: number;
  };
  sortKey: string;
  sortDir: "asc" | "desc" | null;
  onSort: (key: string) => void;
  editingServiceAmts: Record<number, string>;
  setEditingServiceAmts: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  savingServiceAmtId: number | null;
  onSaveServiceContractAmount: (recordId: number) => void;
  onOpenEditModal: (r: PayrollRecord) => void;
  onOpenOcrModal: () => void;
  onAutoCalculate: () => void;
}

export const PayrollLedgerSubView: React.FC<PayrollLedgerSubViewProps> = ({
  selectedMonth,
  isAdmin,
  sortedRecords,
  summary,
  sortKey,
  sortDir,
  onSort,
  editingServiceAmts,
  setEditingServiceAmts,
  savingServiceAmtId,
  onSaveServiceContractAmount,
  onOpenEditModal,
  onOpenOcrModal,
  onAutoCalculate,
}) => {
  const renderSortTh = (
    label: string,
    key: string,
    align: "left" | "right" | "center" = "left",
    extraClass: string = ""
  ) => (
    <SortableTh
      label={label}
      colKey={key}
      sortKey={sortKey}
      sortDir={sortDir}
      onSort={onSort}
      align={align}
      className={`py-2 px-2.5 hover:bg-[#d0c6b4] dark:hover:bg-slate-700 ${extraClass} ${
        sortKey === key && sortDir !== null ? "text-[#1d4ed8] dark:text-blue-400 font-bold" : ""
      }`}
      iconClassName="w-3 h-3 text-blue-400"
    />
  );

  const netServiceMargin =
    Number(summary.totalServiceContractSum || 0) - Number(summary.totalGrossSum || 0);
  const reconciliationDiff = Math.abs(
    summary.totalGrossSum - (summary.totalDeductionSum + summary.netSalarySum)
  );

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* 2. Gutenberg Z-Pattern Step 3 (Body / High-Density Grid) */}
      <div className="flex-1 md:overflow-auto p-2.5 md:p-3">
        <div className="bg-[#f4efe4] border border-[#b5a894] dark:bg-slate-900 dark:border-slate-800 rounded shadow-sm overflow-hidden md:h-full flex flex-col">
          {/* 모바일 전용 임직원 급여 명세 카드 */}
          <div className="md:hidden divide-y divide-[#c4b6a0] dark:divide-slate-800">
            {sortedRecords.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#475569] flex flex-col items-center gap-3">
                <span>{selectedMonth} 급여 대장이 생성되지 않았습니다.</span>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenOcrModal}
                    className="px-3 py-1.5 rounded bg-[#0284c7] text-white font-bold inline-flex items-center gap-1"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>PDF OCR 등록</span>
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={onAutoCalculate}
                      className="px-3 py-1.5 rounded bg-[#1d4ed8] text-white font-bold inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>전달내역 기준 자동계산</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              sortedRecords.map((r) => (
                <div key={r.id} className="p-3 bg-[#f4efe4] dark:bg-slate-900 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-xs text-[#0f172a] dark:text-slate-100">
                        {r.employeeName}
                      </span>
                      <span className="text-[11px] text-[#475569] dark:text-slate-400">
                        ({r.department || "-"} · {r.position})
                      </span>
                      {r.wageProRataBadge && (
                        <span
                          title={r.wageProRataFormula || r.wageProRataBadge}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${
                            r.weeklyHolidayEligible
                              ? "bg-amber-100 text-amber-900 border-amber-400"
                              : "bg-slate-200 text-slate-800 border-slate-400"
                          }`}
                        >
                          {r.wageProRataBadge}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          r.status === "PAID"
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                            : r.status === "APPROVED"
                            ? "bg-blue-100 text-blue-800 border border-blue-300"
                            : "bg-amber-100 text-amber-800 border border-amber-300"
                        }`}
                      >
                        {r.status === "PAID" ? "지급완료" : r.status === "APPROVED" ? "승인완료" : "작성중"}
                      </span>
                      {isAdmin && (
                        <button
                          onClick={() => onOpenEditModal(r)}
                          className="px-2 py-0.5 bg-[#ebe5d8] text-[#334155] rounded border border-[#b5a894] text-[10px] font-bold"
                        >
                          수정
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 p-2 rounded bg-[#ebe5d8] border border-[#c4b6a0] text-[11px]">
                    <div>
                      <span className="block text-[10px] text-[#475569]">지급합계</span>
                      <span className="font-mono font-bold text-[#1d4ed8]">
                        {formatErpCurrency(r.totalGross)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-[#475569]">공제합계</span>
                      <span className="font-mono font-bold text-[#dc2626]">
                        {formatErpCurrency(r.totalDeduction)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-[#475569]">차인지급액</span>
                      <span className="font-mono font-extrabold text-[#047857]">
                        {formatErpCurrency(r.netSalary)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono text-[#475569]">
                    <span>기본급 {formatErpCurrency(r.baseSalary)}</span>
                    <span>식대 {formatErpCurrency(r.mealAllowance)}</span>
                    {r.vehicleAllowance > 0 && <span>차량 {formatErpCurrency(r.vehicleAllowance)}</span>}
                    {r.otPay > 0 && <span>초과근무 {formatErpCurrency(r.otPay)}</span>}
                    {r.annualLeaveAllowance > 0 && (
                      <span className="text-[#1d4ed8] font-bold">
                        연차수당 {formatErpCurrency(r.annualLeaveAllowance)}
                      </span>
                    )}
                    {Number(r.severancePay || 0) > 0 && (
                      <span className="text-[#6b21a8] font-bold">
                        퇴직급여 {formatErpCurrency(r.severancePay || 0)}
                      </span>
                    )}
                    {Number(r.personalExpenseAmount || 0) > 0 && (
                      <span className="text-[#047857] font-bold">
                        개인경비 {formatErpCurrency(r.personalExpenseAmount || 0)}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* PC 전용 고밀도 테이블 */}
          <div className="hidden md:block flex-1 overflow-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-[#e2dbcd] text-[#0f172a] uppercase tracking-wider font-semibold border-b border-[#b5a894] sticky top-0 z-10 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                <tr>
                  <th className="py-2 px-2.5 whitespace-nowrap text-center sticky left-0 bg-[#e2dbcd] z-20 border-r border-[#b5a894] dark:bg-slate-800 dark:border-slate-700">
                    관리
                  </th>
                  {renderSortTh("사번", "employeeNo")}
                  {renderSortTh("성명", "employeeName")}
                  {renderSortTh("입사/퇴사일", "joinDate", "center")}
                  {renderSortTh("부서", "department")}
                  {renderSortTh("직급/직책", "position")}

                  <th className="py-2 px-2.5 text-right whitespace-nowrap bg-[#fef3c7] text-[#92400e] font-bold border-l-2 border-r-2 border-[#f59e0b] dark:bg-amber-950/40 dark:text-amber-300">
                    용역 계약금액 (별도입력)
                  </th>

                  {renderSortTh("기본급", "baseSalary", "right")}
                  {renderSortTh("식대", "mealAllowance", "right")}
                  {renderSortTh("차량보조금", "vehicleAllowance", "right")}
                  {renderSortTh("초과근무수당", "otPay", "right")}
                  {renderSortTh("연차수당", "annualLeaveAllowance", "right")}
                  {renderSortTh("퇴직급여", "severancePay", "right")}
                  {renderSortTh("상여금", "bonus", "right")}
                  {renderSortTh("개인경비 정산", "personalExpenseAmount", "right", "text-[#047857] font-bold bg-[#ecfdf5]/70 dark:text-emerald-300")}
                  {renderSortTh("지급합계", "totalGross", "right", "text-[#1d4ed8] font-bold bg-[#e2dbcd]/70 dark:text-blue-300 dark:bg-slate-800/90")}
                  <th className="py-2 px-2.5 text-right whitespace-nowrap bg-[#ecfdf5] text-[#065f46] font-bold border-l border-r border-[#10b981] dark:bg-emerald-950/40 dark:text-emerald-300">
                    순 용역 수익
                  </th>

                  {renderSortTh("국민연금", "nationalPension", "right")}
                  {renderSortTh("건강보험", "healthInsurance", "right")}
                  {renderSortTh("고용보험", "employmentInsurance", "right")}
                  {renderSortTh("장기요양", "longTermCareInsurance", "right")}
                  {renderSortTh("소득세", "incomeTax", "right")}
                  {renderSortTh("지방소득세", "localTax", "right")}
                  {renderSortTh("정산/환급액", "employmentInsuranceSettlement", "right")}
                  {renderSortTh("공제합계", "totalDeduction", "right", "text-[#dc2626] font-bold bg-[#e2dbcd]/70 dark:text-rose-300 dark:bg-slate-800/90")}

                  {renderSortTh("차인지급액", "netSalary", "right", "text-[#047857] font-bold bg-[#e2dbcd]/70 dark:text-emerald-400 dark:bg-slate-800/90")}
                  {renderSortTh("상태", "status", "center")}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#c4b6a0] font-mono text-[11px] dark:divide-slate-800">
                {sortedRecords.length === 0 ? (
                  <tr>
                    <td colSpan={27} className="py-16 text-center text-[#475569] font-sans text-xs dark:text-slate-400">
                      <div className="flex flex-col items-center gap-3">
                        <span>
                          {selectedMonth} 급여 대장이 생성되지 않았습니다. 세무사 확정 PDF를 등록하거나 ① 세무사 전달 내역 기준으로 자동 계산하세요.
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={onOpenOcrModal}
                            className="px-3 py-1.5 rounded bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold inline-flex items-center gap-1"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>PDF OCR 등록</span>
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={onAutoCalculate}
                              className="px-3 py-1.5 rounded bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold inline-flex items-center gap-1"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>전달내역 기준 자동계산</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  sortedRecords.map((r) => {
                    const settlementsSum =
                      Number(r.yearEndIncomeTax || 0) +
                      Number(r.yearEndLocalTax || 0) +
                      Number(r.employmentInsuranceSettlement || 0) +
                      Number(r.nationalPensionSettlement || 0) +
                      Number(r.healthInsuranceSettlement || 0) +
                      Number(r.longTermCareSettlement || 0) +
                      Number(r.allowanceSettlement || 0) +
                      Number(r.expenseSettlement || 0);
                    const netMargin =
                      Number(r.serviceContractAmount || 0) - Number(r.totalGross || 0);

                    return (
                      <tr key={r.id} className="hover:bg-[#ebe5d8] dark:hover:bg-slate-800/40 transition">
                        <td className="py-1.5 px-2.5 text-center whitespace-nowrap font-sans sticky left-0 bg-[#f4efe4] dark:bg-slate-900 border-r border-[#b5a894] dark:border-slate-700">
                          {isAdmin && (
                            <button
                              onClick={() => onOpenEditModal(r)}
                              className="px-2 py-0.5 bg-[#ebe5d8] hover:bg-[#d0c6b4] text-[#334155] rounded border border-[#b5a894] text-[10px] font-bold transition dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 dark:border-slate-700"
                            >
                              수정
                            </button>
                          )}
                        </td>

                        <td className="py-1.5 px-2.5 text-[#475569] dark:text-slate-400 whitespace-nowrap font-sans font-medium">
                          {r.employeeNo}
                        </td>
                        <td className="py-1.5 px-2.5 font-bold text-[#0f172a] dark:text-slate-100 whitespace-nowrap font-sans">
                          {r.employeeName}
                        </td>
                        <td className="py-1.5 px-2.5 text-center text-[#475569] dark:text-slate-400 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1 whitespace-nowrap">
                            <span>{r.joinDate ? String(r.joinDate).slice(0, 10) : "-"}</span>
                            {r.leaveDate && (
                              <span className="px-1 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-300 text-[10px] font-sans font-bold">
                                퇴사 {String(r.leaveDate).slice(0, 10)}
                              </span>
                            )}
                            {r.wageProRataBadge && (
                              <span
                                title={r.wageProRataFormula || r.wageProRataBadge}
                                className={`px-1 py-0.5 rounded text-[10px] font-sans font-bold border ${
                                  r.weeklyHolidayEligible
                                    ? "bg-amber-100 text-amber-900 border-amber-400"
                                    : "bg-slate-200 text-slate-800 border-slate-400"
                                }`}
                              >
                                {r.wageProRataBadge}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 px-2.5 text-[#334155] dark:text-slate-300 whitespace-nowrap font-sans">
                          {r.department || "-"}
                        </td>
                        <td className="py-1.5 px-2.5 text-[#334155] dark:text-slate-300 whitespace-nowrap font-sans">
                          {r.position} {r.duty ? `(${r.duty})` : ""}
                        </td>

                        <td className="py-1 px-2 text-right whitespace-nowrap bg-[#fffbeb] border-l-2 border-r-2 border-[#f59e0b] dark:bg-amber-950/20">
                          <div className="flex items-center justify-end gap-1">
                            {r.serviceContractLabel && (
                              <span
                                className="px-1.5 py-0.5 rounded bg-[#fef3c7] border border-[#f59e0b] text-[#92400e] text-[10px] font-sans font-bold"
                                title={`연결 용역계약: ${r.serviceContractLabel}`}
                              >
                                {r.serviceContractLabel}
                              </span>
                            )}
                            <span className="text-[#92400e] text-[10px] font-bold">₩</span>
                            <input
                              type="text"
                              value={editingServiceAmts[r.id] ?? toErpInputString(r.serviceContractAmount)}
                              onChange={(e) => {
                                const formatted = formatErpInputNumber(e.target.value);
                                setEditingServiceAmts((prev) => ({ ...prev, [r.id]: formatted }));
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  onSaveServiceContractAmount(r.id);
                                }
                              }}
                              className="w-28 text-right bg-white border border-[#d97706] rounded px-1.5 py-0.5 text-xs font-mono font-bold text-[#b45309] focus:outline-none focus:ring-1 focus:ring-[#b45309] dark:bg-slate-900 dark:border-amber-600 dark:text-amber-400"
                              placeholder="0"
                            />
                            <button
                              onClick={() => onSaveServiceContractAmount(r.id)}
                              disabled={savingServiceAmtId === r.id}
                              className="px-1.5 py-0.5 bg-[#d97706] hover:bg-[#b45309] text-white text-[10px] font-bold rounded transition"
                              title="용역계약금액 저장"
                            >
                              {savingServiceAmtId === r.id ? "..." : "저장"}
                            </button>
                          </div>
                        </td>

                        <td className="py-1.5 px-2.5 text-right text-[#0f172a] dark:text-slate-300 whitespace-nowrap">
                          {formatErpCurrency(r.baseSalary)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-[#475569] dark:text-slate-400 whitespace-nowrap">
                          {formatErpCurrency(r.mealAllowance)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-[#475569] dark:text-slate-400 whitespace-nowrap">
                          {formatErpCurrency(r.vehicleAllowance)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-[#b45309] dark:text-amber-400 whitespace-nowrap">
                          {formatErpCurrency(r.otPay)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-[#0f172a] dark:text-slate-300 whitespace-nowrap">
                          {formatErpCurrency(r.annualLeaveAllowance)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-[#6b21a8] dark:text-purple-400 font-bold whitespace-nowrap">
                          {formatErpCurrency(r.severancePay || 0)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-[#475569] dark:text-slate-400 whitespace-nowrap">
                          {formatErpCurrency(r.bonus)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-bold text-[#047857] bg-[#ecfdf5]/50 dark:text-emerald-300 dark:bg-emerald-950/20 whitespace-nowrap">
                          {formatErpCurrency(r.personalExpenseAmount || 0)}
                          {(r.expenseReceiptCount || 0) > 0 && (
                            <span className="ml-1 text-[9px] font-sans px-1 py-0.5 bg-[#d1fae5] text-[#047857] rounded border border-[#6ee7b7]">
                              {r.expenseReceiptCount}건
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-bold text-[#1d4ed8] bg-[#dbeafe]/40 dark:text-blue-300 dark:bg-blue-950/20 whitespace-nowrap">
                          {formatErpCurrency(r.totalGross)}
                        </td>
                        <td
                          className={`py-1.5 px-2.5 text-right font-bold whitespace-nowrap border-l border-r border-[#10b981]/50 ${
                            netMargin > 0
                              ? "text-[#047857] bg-[#ecfdf5]/60 dark:text-emerald-400 dark:bg-emerald-950/20"
                              : netMargin < 0
                              ? "text-[#dc2626] bg-[#fef2f2]/60 dark:text-rose-400 dark:bg-rose-950/20"
                              : "text-[#64748b] bg-[#f8fafc] dark:text-slate-400"
                          }`}
                        >
                          {netMargin > 0 ? `+${formatErpCurrency(netMargin)}` : formatErpCurrency(netMargin)}
                        </td>

                        <td className="py-1.5 px-2.5 text-right text-[#475569] dark:text-slate-400 whitespace-nowrap">
                          {formatErpCurrency(r.nationalPension)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-[#475569] dark:text-slate-400 whitespace-nowrap">
                          {formatErpCurrency(r.healthInsurance)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-[#475569] dark:text-slate-400 whitespace-nowrap">
                          {formatErpCurrency(r.employmentInsurance)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-[#475569] dark:text-slate-400 whitespace-nowrap">
                          {formatErpCurrency(r.longTermCareInsurance)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-[#475569] dark:text-slate-400 whitespace-nowrap">
                          {formatErpCurrency(r.incomeTax)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-[#475569] dark:text-slate-400 whitespace-nowrap">
                          {formatErpCurrency(r.localTax)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-[#475569] dark:text-slate-400 whitespace-nowrap">
                          {settlementsSum !== 0 ? (
                            <span className={settlementsSum < 0 ? "text-[#0284c7] font-bold" : "text-[#dc2626]"}>
                              {formatErpCurrency(settlementsSum)}
                            </span>
                          ) : (
                            "0"
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-bold text-[#dc2626] bg-[#fee2e2]/40 dark:text-rose-300 dark:bg-rose-950/20 whitespace-nowrap">
                          {formatErpCurrency(r.totalDeduction)}
                        </td>

                        <td className="py-1.5 px-2.5 text-right font-bold text-[#047857] bg-[#d1fae5]/40 dark:text-emerald-400 dark:bg-emerald-950/20 whitespace-nowrap text-xs">
                          {formatErpCurrency(r.netSalary)}
                        </td>
                        <td className="py-1.5 px-2.5 text-center whitespace-nowrap font-sans">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              r.status === "DRAFT"
                                ? "bg-[#f1f5f9] text-[#475569] border border-[#cbd5e1] dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
                                : r.status === "APPROVED"
                                ? "bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0] dark:bg-emerald-500/20 dark:text-emerald-400 dark:border-emerald-500/30"
                                : "bg-[#f3e8ff] text-[#6b21a8] border border-[#d8b4fe] dark:bg-purple-500/20 dark:text-purple-400 dark:border-purple-500/30"
                            }`}
                          >
                            {r.status === "DRAFT" ? "작성중" : r.status === "APPROVED" ? "승인됨" : "지급완료"}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 3. Gutenberg Z-Pattern Step 4 */}
      <div className="p-3 bg-[#e2dbcd] border-t border-[#b5a894] dark:bg-slate-900 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <div className="flex items-center gap-2 bg-[#fffbeb] px-2.5 py-1 rounded border border-[#f59e0b] dark:bg-amber-950/40 whitespace-nowrap">
            <span>
              <span className="text-[#92400e] dark:text-amber-400 font-bold">💼 용역계약총액: </span>
              <span className="font-bold text-[#b45309] dark:text-amber-300">
                {formatErpCurrency(summary.totalServiceContractSum)}
              </span>
            </span>
            <span className="text-[#92400e] font-bold">-</span>
            <span>
              <span className="text-[#475569] dark:text-slate-400 font-bold">총지급액: </span>
              <span className="font-bold text-[#1d4ed8] dark:text-blue-400">
                {formatErpCurrency(summary.totalGrossSum)}
              </span>
            </span>
            <span className="text-[#92400e] font-bold">=</span>
            <span
              className={`px-1.5 py-0.5 rounded font-bold border ${
                netServiceMargin >= 0
                  ? "bg-[#ecfdf5] text-[#047857] border-[#10b981] dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "bg-[#fef2f2] text-[#dc2626] border-[#ef4444] dark:bg-rose-950/60 dark:text-rose-300"
              }`}
            >
              순 용역 수익:{" "}
              {netServiceMargin > 0
                ? `+${formatErpCurrency(netServiceMargin)}`
                : formatErpCurrency(netServiceMargin)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 bg-[#ecfdf5] px-2.5 py-1 rounded border border-[#10b981] dark:bg-emerald-950/40 whitespace-nowrap">
            <span className="text-[#047857] dark:text-emerald-400 font-bold">🧾 개인경비총액: </span>
            <span className="font-bold text-[#047857] dark:text-emerald-300">
              {formatErpCurrency(summary.totalPersonalExpenseSum || 0)}
            </span>
          </div>

          <span className="text-[#94a3b8] dark:text-slate-600">|</span>

          <div className="whitespace-nowrap">
            <span className="text-[#475569] dark:text-slate-400">📄 총지급액: </span>
            <span className="font-bold text-[#1d4ed8] dark:text-blue-400">
              {formatErpCurrency(summary.totalGrossSum)}
            </span>
          </div>
          <span className="text-[#94a3b8] dark:text-slate-600">=</span>
          <div className="whitespace-nowrap">
            <span className="text-[#475569] dark:text-slate-400">🛡️ 총공제액: </span>
            <span className="font-bold text-[#dc2626] dark:text-rose-400">
              {formatErpCurrency(summary.totalDeductionSum)}
            </span>
          </div>
          <span className="text-[#94a3b8] dark:text-slate-600">+</span>
          <div className="whitespace-nowrap">
            <span className="text-[#475569] dark:text-slate-400">💳 실지급총액: </span>
            <span className="font-bold text-[#047857] dark:text-emerald-400">
              {formatErpCurrency(summary.netSalarySum)}
            </span>
          </div>
          <span className="text-[#94a3b8] dark:text-slate-600">|</span>
          <div className="flex items-center gap-1 font-bold text-[#0f172a] dark:text-slate-300 whitespace-nowrap">
            <span>⚖️ 수지 차액:</span>
            <span className="text-[#047857] dark:text-emerald-400">
              {formatErpCurrency(reconciliationDiff)} (1원도 틀림없이 보존)
            </span>
          </div>
        </div>

        <div className="text-xs text-[#475569] dark:text-slate-400 whitespace-nowrap">
          대상 사원:{" "}
          <span className="text-[#0f172a] dark:text-slate-100 font-bold font-mono">
            {formatErpNumber(summary.count)}명
          </span>
        </div>
      </div>
    </div>
  );
};

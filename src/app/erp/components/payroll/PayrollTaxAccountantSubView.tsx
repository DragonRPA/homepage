"use client";

import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Download,
  FolderUp,
  Trash2,
} from "lucide-react";
import {
  formatErpCurrency,
  toErpInputString,
} from "@/lib/erpFormat";
import { getEmploymentTypeLabel } from "@/lib/erpHrLaborDomain";
import type { DirectoryPermissionState } from "@/lib/erpFolderAccessClient";
import type {
  PayrollSettlementItem,
  PayrollSettlementNoteBlock,
} from "@/lib/erpPayrollSettlementExcel";
import {
  PayrollSettlementFolderBar,
  PayrollSettlementNotesEditor,
} from "./PayrollSettlementFolderAndNotes";

export interface PayrollTaxAccountantSubViewProps {
  yearMonth: string;
  isAdmin: boolean;
  saving: boolean;
  items: PayrollSettlementItem[];
  extraNotes: PayrollSettlementNoteBlock[];
  setExtraNotes: (next: PayrollSettlementNoteBlock[]) => void;
  totals: {
    includedCount: number;
    baseSalary: number;
    mealAllowance: number;
    otPay: number;
    annualLeaveAllowance: number;
    bonus: number;
    personalExpense: number;
    vehicleAllowance: number;
    grandTotal: number;
  };
  alerts: {
    pendingOtCount: number;
    pendingExpenseCount: number;
    otDiffCount: number;
    expenseDiffCount: number;
    hasLiveDiff: boolean;
  };
  folderSubpathTemplate: string;
  setFolderSubpathTemplate: (val: string) => void;
  fileNameTemplate: string;
  setFileNameTemplate: (val: string) => void;
  createMonthSubfolder: boolean;
  setCreateMonthSubfolder: (val: boolean) => void;
  dirSupported: boolean;
  rootFolderName: string;
  dirPermission: DirectoryPermissionState;
  generatingExcel: boolean;
  previewFullPath: string;
  resolvedFileName: string;
  lastGeneratedPath: string | null;
  lastGeneratedAt: string | null;
  onPickFolder: () => void;
  onClearFolder: () => void;
  onRecalcLive: () => void;
  onUpdateItem: (id: string, patch: Partial<PayrollSettlementItem>) => void;
  onNumInput: (id: string, field: keyof PayrollSettlementItem, raw: string) => void;
  onRemoveManualRow: (id: string) => void;
  onDownloadExcel: () => void;
  onMarkSent: () => void;
  onGenerateInFolder: () => void;
  onGoToLedgerStage: () => void;
}

const NUMERIC_INPUT_CLS =
  "w-24 h-7 px-1.5 rounded border border-[#b5a894] bg-white text-right font-mono text-[11px] text-[#0f172a] focus:outline-none focus:border-[#1d4ed8] dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100";

export const PayrollTaxAccountantSubView: React.FC<PayrollTaxAccountantSubViewProps> = ({
  yearMonth,
  isAdmin,
  saving,
  items,
  extraNotes,
  setExtraNotes,
  totals,
  alerts,
  folderSubpathTemplate,
  setFolderSubpathTemplate,
  fileNameTemplate,
  setFileNameTemplate,
  createMonthSubfolder,
  setCreateMonthSubfolder,
  dirSupported,
  rootFolderName,
  dirPermission,
  generatingExcel,
  previewFullPath,
  resolvedFileName,
  lastGeneratedPath,
  lastGeneratedAt,
  onPickFolder,
  onClearFolder,
  onRecalcLive,
  onUpdateItem,
  onNumInput,
  onRemoveManualRow,
  onDownloadExcel,
  onMarkSent,
  onGenerateInFolder,
  onGoToLedgerStage,
}) => {
  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {(alerts.pendingOtCount > 0 || alerts.pendingExpenseCount > 0 || alerts.hasLiveDiff) && (
        <div className="px-3 py-1.5 bg-amber-50 border-b border-amber-300 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            {alerts.pendingOtCount > 0 && (
              <span>당월 미결재 초과근무 {alerts.pendingOtCount}건</span>
            )}
            {alerts.pendingExpenseCount > 0 && (
              <span>당월 미결재 개인경비 {alerts.pendingExpenseCount}건</span>
            )}
            {alerts.hasLiveDiff && (
              <span className="font-bold">
                저장 이후 승인된 OT·경비 변경 감지 (OT {alerts.otDiffCount}건, 경비{" "}
                {alerts.expenseDiffCount}건)
              </span>
            )}
          </div>
          {alerts.hasLiveDiff && (
            <button
              type="button"
              onClick={onRecalcLive}
              className="px-2 py-0.5 rounded bg-amber-700 text-white font-bold text-[11px] whitespace-nowrap"
            >
              승인내역 반영
            </button>
          )}
        </div>
      )}

      <PayrollSettlementFolderBar
        yearMonth={yearMonth}
        folderSubpathTemplate={folderSubpathTemplate}
        setFolderSubpathTemplate={setFolderSubpathTemplate}
        fileNameTemplate={fileNameTemplate}
        setFileNameTemplate={setFileNameTemplate}
        createMonthSubfolder={createMonthSubfolder}
        setCreateMonthSubfolder={setCreateMonthSubfolder}
        dirSupported={dirSupported}
        rootFolderName={rootFolderName}
        dirPermission={dirPermission}
        previewFullPath={previewFullPath}
        lastGeneratedPath={lastGeneratedPath}
        lastGeneratedAt={lastGeneratedAt}
        onPickFolder={onPickFolder}
        onClearFolder={onClearFolder}
      />

      {/* 중앙 본문: 세무사 전달용 정산 그리드 + 하단 주석 */}
      <div className="flex-1 overflow-auto p-2.5 md:p-3 flex flex-col gap-3">
        <div className="bg-[#f4efe4] border border-[#b5a894] dark:bg-slate-900 dark:border-slate-800 rounded shadow-sm overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse whitespace-nowrap">
            <thead className="bg-[#e2dbcd] text-[#0f172a] font-bold border-b border-[#b5a894] dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2 px-2 text-center">포함</th>
                <th className="py-2 px-2">이름</th>
                <th className="py-2 px-2">구분·일할기준</th>
                <th className="py-2 px-2 text-right">기본급</th>
                <th className="py-2 px-2 text-right">식대</th>
                <th className="py-2 px-2 text-right">연장근무수당</th>
                <th className="py-2 px-2 text-right">연차수당</th>
                <th className="py-2 px-2 text-right">상여금</th>
                <th className="py-2 px-2 text-right">개인경비</th>
                <th className="py-2 px-2 text-right">차량유지비</th>
                <th className="py-2 px-2 text-right text-[#1d4ed8] dark:text-blue-400">지급합계</th>
                <th className="py-2 px-2 text-center">입사일</th>
                <th className="py-2 px-2 text-center">퇴사일</th>
                <th className="py-2 px-2">비고</th>
                <th className="py-2 px-2 text-center">삭제</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#c4b6a0] dark:divide-slate-800">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={15} className="py-12 text-center text-[#475569] dark:text-slate-400">
                    해당 월 정산 대상 임직원이 없습니다.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const rowTotal =
                    Math.round(Number(item.baseSalary || 0)) +
                    Math.round(Number(item.mealAllowance || 0)) +
                    Math.round(Number(item.otPay || 0)) +
                    Math.round(Number(item.annualLeaveAllowance || 0)) +
                    Math.round(Number(item.bonus || 0)) +
                    Math.round(Number(item.personalExpense || 0)) +
                    Math.round(Number(item.vehicleAllowance || 0));
                  const isExcluded = item.isIncluded === false;

                  return (
                    <tr
                      key={item.id}
                      className={
                        isExcluded
                          ? "bg-slate-200/60 opacity-60 dark:bg-slate-800/40"
                          : "hover:bg-[#ebe5d8] dark:hover:bg-slate-800/40"
                      }
                    >
                      <td className="py-1.5 px-2 text-center">
                        <input
                          type="checkbox"
                          checked={!isExcluded}
                          onChange={(e) =>
                            onUpdateItem(item.id, { isIncluded: e.target.checked })
                          }
                          className="w-3.5 h-3.5 accent-blue-700"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => onUpdateItem(item.id, { name: e.target.value })}
                          className="w-24 h-7 px-1.5 rounded border border-[#b5a894] bg-white font-bold text-xs text-[#0f172a] dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <span
                          title={item.proRataFormula || item.proRataBadge}
                          className="px-1.5 py-0.5 rounded bg-[#ebe5d8] border border-[#b5a894] text-[10.5px] font-semibold text-[#334155] dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300"
                        >
                          {getEmploymentTypeLabel(item.employmentType)} · {item.proRataBadge}
                        </span>
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        <input
                          type="text"
                          value={toErpInputString(item.baseSalary)}
                          onChange={(e) => onNumInput(item.id, "baseSalary", e.target.value)}
                          className={NUMERIC_INPUT_CLS}
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        <input
                          type="text"
                          value={toErpInputString(item.mealAllowance)}
                          onChange={(e) => onNumInput(item.id, "mealAllowance", e.target.value)}
                          className={NUMERIC_INPUT_CLS}
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        <input
                          type="text"
                          value={toErpInputString(item.otPay)}
                          onChange={(e) => onNumInput(item.id, "otPay", e.target.value)}
                          className={`${NUMERIC_INPUT_CLS} text-[#b45309] font-bold`}
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        <input
                          type="text"
                          value={toErpInputString(item.annualLeaveAllowance)}
                          onChange={(e) =>
                            onNumInput(item.id, "annualLeaveAllowance", e.target.value)
                          }
                          className={NUMERIC_INPUT_CLS}
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        <input
                          type="text"
                          value={toErpInputString(item.bonus)}
                          onChange={(e) => onNumInput(item.id, "bonus", e.target.value)}
                          className={NUMERIC_INPUT_CLS}
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        <input
                          type="text"
                          value={toErpInputString(item.personalExpense)}
                          onChange={(e) =>
                            onNumInput(item.id, "personalExpense", e.target.value)
                          }
                          className={NUMERIC_INPUT_CLS}
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        <input
                          type="text"
                          value={toErpInputString(item.vehicleAllowance)}
                          onChange={(e) =>
                            onNumInput(item.id, "vehicleAllowance", e.target.value)
                          }
                          className={NUMERIC_INPUT_CLS}
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono font-bold text-[#1d4ed8] dark:text-blue-400">
                        {formatErpCurrency(rowTotal)}
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="date"
                          value={item.joinDate || ""}
                          onChange={(e) => onUpdateItem(item.id, { joinDate: e.target.value })}
                          className="h-7 px-1 rounded border border-[#b5a894] bg-white font-mono text-[11px] dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="date"
                          value={item.leaveDate || ""}
                          onChange={(e) => onUpdateItem(item.id, { leaveDate: e.target.value })}
                          className="h-7 px-1 rounded border border-[#b5a894] bg-white font-mono text-[11px] dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="text"
                          value={item.remark || ""}
                          onChange={(e) => onUpdateItem(item.id, { remark: e.target.value })}
                          placeholder="비고"
                          className="w-32 h-7 px-1.5 rounded border border-[#b5a894] bg-white text-[11px] dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100"
                        />
                      </td>
                      <td className="py-1.5 px-2 text-center">
                        {item.employeeId === null && (
                          <button
                            type="button"
                            onClick={() => onRemoveManualRow(item.id)}
                            className="p-1 text-rose-700 hover:bg-rose-100 rounded"
                            title="행 삭제"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {items.length > 0 && (
              <tfoot className="bg-[#e2dbcd] border-t-2 border-[#b5a894] font-mono font-bold text-[#0f172a] dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100">
                <tr>
                  <td className="py-2 px-2 text-center font-sans">{totals.includedCount}명</td>
                  <td className="py-2 px-2 font-sans">합계</td>
                  <td className="py-2 px-2" />
                  <td className="py-2 px-2 text-right">{formatErpCurrency(totals.baseSalary)}</td>
                  <td className="py-2 px-2 text-right">{formatErpCurrency(totals.mealAllowance)}</td>
                  <td className="py-2 px-2 text-right text-[#b45309] dark:text-amber-400">
                    {formatErpCurrency(totals.otPay)}
                  </td>
                  <td className="py-2 px-2 text-right">
                    {formatErpCurrency(totals.annualLeaveAllowance)}
                  </td>
                  <td className="py-2 px-2 text-right">{formatErpCurrency(totals.bonus)}</td>
                  <td className="py-2 px-2 text-right">
                    {formatErpCurrency(totals.personalExpense)}
                  </td>
                  <td className="py-2 px-2 text-right">
                    {formatErpCurrency(totals.vehicleAllowance)}
                  </td>
                  <td className="py-2 px-2 text-right text-[#1d4ed8] dark:text-blue-400 font-extrabold">
                    {formatErpCurrency(totals.grandTotal)}
                  </td>
                  <td colSpan={4} className="py-2 px-2" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <PayrollSettlementNotesEditor
          yearMonth={yearMonth}
          extraNotes={extraNotes}
          onChangeNotes={setExtraNotes}
        />
      </div>

      {/* 우하단 종결 액션 바 */}
      <div className="p-3 bg-[#e2dbcd] border-t border-[#b5a894] dark:bg-slate-900 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <span className="whitespace-nowrap">
            기본급 <strong>{formatErpCurrency(totals.baseSalary)}</strong>
          </span>
          <span>+</span>
          <span className="whitespace-nowrap">
            제수당·초과근무·경비{" "}
            <strong>{formatErpCurrency(totals.grandTotal - totals.baseSalary)}</strong>
          </span>
          <span>=</span>
          <span className="whitespace-nowrap text-[#1d4ed8] dark:text-blue-400 font-extrabold">
            지급합계 {formatErpCurrency(totals.grandTotal)} ({totals.includedCount}명)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onDownloadExcel}
            className="h-8 px-3 rounded font-bold text-xs border border-[#b5a894] bg-[#f4efe4] hover:bg-[#ebe5d8] text-[#0f172a] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>브라우저 다운로드</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onMarkSent}
              disabled={saving}
              className="h-8 px-3 rounded font-bold text-xs bg-[#047857] hover:bg-[#065f46] text-white inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              <span>세무사 전달완료</span>
            </button>
          )}

          <button
            type="button"
            onClick={onGenerateInFolder}
            disabled={generatingExcel}
            className="h-8 px-4 rounded font-bold text-xs bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-60 text-white inline-flex items-center gap-1.5 shadow-sm whitespace-nowrap"
          >
            <FolderUp className="w-3.5 h-3.5" />
            <span>
              {generatingExcel
                ? "파일 생성 중..."
                : `지정 폴더에 파일 생성 (${resolvedFileName})`}
            </span>
          </button>

          <button
            type="button"
            onClick={onGoToLedgerStage}
            className="h-8 px-3 rounded font-bold text-xs border border-[#b5a894] bg-[#f4efe4] hover:bg-[#ebe5d8] text-[#334155] inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>② 확정 급여대장</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

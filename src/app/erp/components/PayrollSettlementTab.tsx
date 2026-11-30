"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FolderUp,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import {
  cleanErpNumber,
  formatErpCurrency,
  formatErpInputNumber,
  toErpInputString,
} from "@/lib/erpFormat";
import { getEmploymentTypeLabel } from "@/lib/erpHrLaborDomain";
import {
  buildPayrollSettlementWorkbook,
  dedupeSubpathAgainstRootName,
  resolvePayrollFileName,
  resolvePayrollFolderTokens,
  type PayrollSettlementItem,
  type PayrollSettlementNoteBlock,
} from "@/lib/erpPayrollSettlementExcel";
import {
  clearSavedPayrollDirectoryHandle,
  isDirectoryPickerSupported,
  loadSavedPayrollDirectoryHandle,
  pickAndSavePayrollDirectoryHandle,
  writeWorkbookToDesignatedFolder,
} from "@/lib/erpFolderAccessClient";
import {
  PayrollSettlementFolderBar,
  PayrollSettlementNotesEditor,
} from "./payroll/PayrollSettlementFolderAndNotes";

export interface PayrollSettlementTabProps {
  currentUser: any;
  onNavigateToPayroll?: () => void;
}

const NUMERIC_INPUT_CLS =
  "w-24 h-7 px-1.5 rounded border border-[#b5a894] bg-white text-right font-mono text-[11px] text-[#0f172a] focus:outline-none focus:border-[#1d4ed8]";

export const PayrollSettlementTab: React.FC<PayrollSettlementTabProps> = ({
  currentUser,
  onNavigateToPayroll,
}) => {
  const isAdmin = currentUser?.role === "ADMIN" || currentUser?.loginId === "admin";
  const defaultMonth = new Date().toISOString().slice(0, 7);

  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [status, setStatus] = useState<"DRAFT" | "SENT" | "CONFIRMED">("DRAFT");
  const [items, setItems] = useState<PayrollSettlementItem[]>([]);
  const [extraNotes, setExtraNotes] = useState<PayrollSettlementNoteBlock[]>([]);
  const [folderSubpathTemplate, setFolderSubpathTemplate] = useState("지급내역/{yyyy}");
  const [fileNameTemplate, setFileNameTemplate] = useState("{yymm}.xlsx");
  const [createMonthSubfolder, setCreateMonthSubfolder] = useState(true);
  const [lastGeneratedPath, setLastGeneratedPath] = useState<string | null>(null);
  const [lastGeneratedAt, setLastGeneratedAt] = useState<string | null>(null);
  const [alerts, setAlerts] = useState({
    pendingOtCount: 0,
    pendingExpenseCount: 0,
    otDiffCount: 0,
    expenseDiffCount: 0,
    hasLiveDiff: false,
  });
  const [recentMonths, setRecentMonths] = useState<
    Array<{ yearMonth: string; status: string; lastGeneratedPath: string | null }>
  >([]);

  const [dirSupported, setDirSupported] = useState(false);
  const [dirHandle, setDirHandle] = useState<any>(null);
  const [toastMessage, setToastMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToastMessage({ type, text });
    setTimeout(() => setToastMessage(null), 3500);
  };

  useEffect(() => {
    setDirSupported(isDirectoryPickerSupported());
    loadSavedPayrollDirectoryHandle().then((h) => {
      if (h) setDirHandle(h);
    });
  }, []);

  const shiftMonth = (delta: number) => {
    const [y, m] = selectedMonth.split("-").map(Number);
    if (!y || !m) return;
    const d = new Date(y, m - 1 + delta, 1);
    setSelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  const fetchSettlement = async (targetMonth = selectedMonth, recalc = false) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/erp/payroll/settlement?yearMonth=${encodeURIComponent(targetMonth)}${
          recalc ? "&recalc=1" : ""
        }`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "급여 정산관리 조회 실패");
      }
      const st = data.settlement;
      setStatus(st.status || "DRAFT");
      setItems(Array.isArray(st.items) ? st.items : []);
      setExtraNotes(Array.isArray(st.extraNotes) ? st.extraNotes : []);
      setFolderSubpathTemplate(st.folderSubpathTemplate || "지급내역/{yyyy}");
      setFileNameTemplate(st.fileNameTemplate || "{yymm}.xlsx");
      setCreateMonthSubfolder(st.createMonthSubfolder !== false);
      setLastGeneratedPath(st.lastGeneratedPath || null);
      setLastGeneratedAt(st.lastGeneratedAt || null);
      if (data.alerts) setAlerts(data.alerts);
      if (Array.isArray(data.recentMonths)) setRecentMonths(data.recentMonths);
      if (recalc) {
        showToast(`${targetMonth} 근태·초과근무·경비·입퇴사 내역을 재집계했습니다.`);
      }
    } catch (err: any) {
      showToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettlement(selectedMonth, false);
  }, [selectedMonth]);

  const rootFolderName = String(dirHandle?.name || "").trim();
  const resolvedSegments = useMemo(
    () =>
      dedupeSubpathAgainstRootName(
        rootFolderName,
        resolvePayrollFolderTokens(folderSubpathTemplate, selectedMonth),
        selectedMonth
      ),
    [rootFolderName, folderSubpathTemplate, selectedMonth]
  );
  const resolvedFileName = useMemo(
    () => resolvePayrollFileName(fileNameTemplate, selectedMonth),
    [fileNameTemplate, selectedMonth]
  );
  const monthSubfolderName = createMonthSubfolder ? `${selectedMonth.slice(5, 7)}월` : null;

  const previewFullPath = useMemo(() => {
    const parts = [rootFolderName || "(기준폴더)", ...resolvedSegments, resolvedFileName];
    const base = parts.filter(Boolean).join("\\");
    return monthSubfolderName ? `${base} + ${monthSubfolderName}\\` : base;
  }, [rootFolderName, resolvedSegments, resolvedFileName, monthSubfolderName]);

  const totals = useMemo(() => {
    const included = items.filter((it) => it.isIncluded !== false);
    const sum = {
      includedCount: included.length,
      baseSalary: 0,
      mealAllowance: 0,
      otPay: 0,
      annualLeaveAllowance: 0,
      bonus: 0,
      personalExpense: 0,
      vehicleAllowance: 0,
      grandTotal: 0,
    };
    for (const it of included) {
      const b = Math.round(Number(it.baseSalary || 0));
      const m = Math.round(Number(it.mealAllowance || 0));
      const ot = Math.round(Number(it.otPay || 0));
      const lv = Math.round(Number(it.annualLeaveAllowance || 0));
      const bn = Math.round(Number(it.bonus || 0));
      const ex = Math.round(Number(it.personalExpense || 0));
      const vh = Math.round(Number(it.vehicleAllowance || 0));
      sum.baseSalary += b;
      sum.mealAllowance += m;
      sum.otPay += ot;
      sum.annualLeaveAllowance += lv;
      sum.bonus += bn;
      sum.personalExpense += ex;
      sum.vehicleAllowance += vh;
      sum.grandTotal += b + m + ot + lv + bn + ex + vh;
    }
    return sum;
  }, [items]);

  const updateItem = (id: string, patch: Partial<PayrollSettlementItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const handleNumInput = (
    id: string,
    field: keyof PayrollSettlementItem,
    rawValue: string
  ) => {
    const cleanNum = cleanErpNumber(formatErpInputNumber(rawValue));
    updateItem(id, { [field]: cleanNum } as Partial<PayrollSettlementItem>);
  };

  const handleAddManualRow = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `manual-${Date.now()}`,
        employeeId: null,
        employeeNo: "",
        name: "",
        department: "",
        position: "",
        employmentType: "MONTHLY",
        contractPayBasis: "CALENDAR_PRORATA",
        isIncluded: true,
        baseSalary: 0,
        masterBaseSalary: 0,
        hourlyWage: 0,
        mealAllowance: 0,
        otHours: 0,
        otPay: 0,
        annualLeaveAllowance: 0,
        bonus: 0,
        personalExpense: 0,
        vehicleAllowance: 0,
        joinDate: "",
        leaveDate: "",
        proRataBadge: "수동추가",
        proRataFormula: "",
        remark: "",
      },
    ]);
  };

  const saveSettlementToDb = async (opts?: {
    nextStatus?: "DRAFT" | "SENT" | "CONFIRMED";
    markGenerated?: boolean;
    generatedPath?: string | null;
    silentToast?: boolean;
  }) => {
    setSaving(true);
    try {
      const targetStatus = opts?.nextStatus || status;
      const res = await fetch("/api/erp/payroll/settlement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          yearMonth: selectedMonth,
          status: targetStatus,
          items,
          extraNotes,
          folderSubpathTemplate,
          fileNameTemplate,
          createMonthSubfolder,
          markGenerated: Boolean(opts?.markGenerated),
          lastGeneratedPath: opts?.generatedPath || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "정산내역 저장 실패");
      }
      setStatus(data.settlement.status);
      if (data.settlement.lastGeneratedPath) {
        setLastGeneratedPath(data.settlement.lastGeneratedPath);
      }
      if (data.settlement.lastGeneratedAt) {
        setLastGeneratedAt(data.settlement.lastGeneratedAt);
      }
      if (!opts?.silentToast) {
        showToast(data.message || "저장되었습니다.");
      }
      await fetchSettlement(selectedMonth, false);
      return true;
    } catch (err: any) {
      showToast(err.message, "error");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handlePickFolder = async () => {
    try {
      const handle = await pickAndSavePayrollDirectoryHandle();
      if (handle) {
        setDirHandle(handle);
        showToast(`기준 폴더가 [${handle.name}]로 지정되었습니다.`);
      }
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  const handleClearFolder = async () => {
    await clearSavedPayrollDirectoryHandle();
    setDirHandle(null);
    showToast("기준 폴더 연결이 해제되었습니다.");
  };

  const handleDownloadExcel = async () => {
    const XLSX = await import("xlsx");
    const wb = buildPayrollSettlementWorkbook(XLSX, {
      yearMonth: selectedMonth,
      items,
      extraNotes,
    });
    XLSX.writeFile(wb, resolvedFileName);
    await saveSettlementToDb({
      markGenerated: true,
      generatedPath: resolvedFileName,
      silentToast: true,
    });
    showToast(`${resolvedFileName} 다운로드 완료`);
  };

  const handleGenerateInFolder = async () => {
    let targetHandle = dirHandle;
    if (!targetHandle) {
      if (!dirSupported) {
        await handleDownloadExcel();
        return;
      }
      try {
        targetHandle = await pickAndSavePayrollDirectoryHandle();
        if (!targetHandle) return;
        setDirHandle(targetHandle);
      } catch (err: any) {
        showToast(err.message, "error");
        return;
      }
    }

    try {
      const XLSX = await import("xlsx");
      const wb = buildPayrollSettlementWorkbook(XLSX, {
        yearMonth: selectedMonth,
        items,
        extraNotes,
      });
      const buffer = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
      const effSegs = dedupeSubpathAgainstRootName(
        String(targetHandle?.name || ""),
        resolvePayrollFolderTokens(folderSubpathTemplate, selectedMonth),
        selectedMonth
      );
      const { writtenDisplayPath, createdMonthFolder } =
        await writeWorkbookToDesignatedFolder({
          rootHandle: targetHandle,
          subpathSegments: effSegs,
          fileName: resolvedFileName,
          monthSubfolderName,
          buffer,
        });

      await saveSettlementToDb({
        markGenerated: true,
        generatedPath: writtenDisplayPath,
        silentToast: true,
      });

      const monthSuffix = createdMonthFolder ? ` (+ ${createdMonthFolder} 폴더)` : "";
      showToast(`생성 완료: ${writtenDisplayPath}${monthSuffix}`);
    } catch (err: any) {
      showToast(err.message || "폴더 엑셀 생성 실패", "error");
    }
  };

  return (
    <div className="flex flex-col min-h-full md:h-full bg-[#ebe5d8] text-[#0f172a] md:overflow-hidden font-sans">
      {toastMessage && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-2 rounded shadow-lg text-xs font-bold border ${
            toastMessage.type === "success"
              ? "bg-emerald-950 border-emerald-500 text-emerald-200"
              : "bg-rose-950 border-rose-500 text-rose-200"
          }`}
        >
          {toastMessage.text}
        </div>
      )}

      {/* 1. Gutenberg Z-Pattern Step 1 (Scope) & Step 2 (Pipeline) */}
      <div className="p-2.5 md:p-3 bg-[#e2dbcd] border-b border-[#b5a894] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <FileSpreadsheet className="w-4 h-4 text-[#1d4ed8]" />
            <span className="text-xs font-bold text-[#0f172a] whitespace-nowrap">
              월별 급여 정산관리 (세무사 전달)
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-1.5 bg-[#f4efe4] hover:bg-[#ebe5d8] text-[#334155] rounded border border-[#b5a894]"
              title="이전 달"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-[#f4efe4] border border-[#b5a894] text-xs text-[#0f172a] px-2 py-1 rounded font-mono"
            />
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-1.5 bg-[#f4efe4] hover:bg-[#ebe5d8] text-[#334155] rounded border border-[#b5a894]"
              title="다음 달"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <span
            className={`px-2 py-0.5 rounded text-[11px] font-bold border whitespace-nowrap ${
              status === "CONFIRMED"
                ? "bg-purple-100 text-purple-900 border-purple-400"
                : status === "SENT"
                ? "bg-emerald-100 text-emerald-900 border-emerald-400"
                : "bg-amber-100 text-amber-900 border-amber-400"
            }`}
          >
            {status === "CONFIRMED"
              ? "마감확정"
              : status === "SENT"
              ? "세무사 전달완료"
              : "작성중"}
          </span>

          {recentMonths.length > 0 && (
            <div className="hidden xl:flex items-center gap-1">
              {recentMonths.slice(0, 4).map((m) => (
                <button
                  key={m.yearMonth}
                  type="button"
                  onClick={() => setSelectedMonth(m.yearMonth)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono border whitespace-nowrap ${
                    m.yearMonth === selectedMonth
                      ? "bg-[#1d4ed8] text-white border-[#1e40af] font-bold"
                      : "bg-[#f4efe4] text-[#475569] border-[#b5a894] hover:bg-[#ebe5d8]"
                  }`}
                >
                  {m.yearMonth}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onNavigateToPayroll && (
            <button
              type="button"
              onClick={onNavigateToPayroll}
              className="px-2.5 py-1.5 bg-[#f4efe4] hover:bg-[#ebe5d8] text-[#334155] text-xs font-bold rounded border border-[#b5a894] whitespace-nowrap"
            >
              급여 정산(OCR) 이동
            </button>
          )}
          <button
            type="button"
            onClick={() => fetchSettlement(selectedMonth, true)}
            disabled={loading}
            className="px-2.5 py-1.5 bg-[#f4efe4] hover:bg-[#ebe5d8] text-[#1d4ed8] text-xs font-bold rounded border border-[#1d4ed8] inline-flex items-center gap-1 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>근태·경비 재집계</span>
          </button>
          <button
            type="button"
            onClick={handleAddManualRow}
            className="px-2.5 py-1.5 bg-[#f4efe4] hover:bg-[#ebe5d8] text-[#0f172a] text-xs font-bold rounded border border-[#b5a894] inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>행 추가</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => saveSettlementToDb()}
              disabled={saving}
              className="px-2.5 py-1.5 bg-[#334155] hover:bg-[#1e293b] text-white text-xs font-bold rounded inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>저장</span>
            </button>
          )}
        </div>
      </div>

      {/* 미결재 또는 변동 알림 배너 */}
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
              onClick={() => fetchSettlement(selectedMonth, true)}
              className="px-2 py-0.5 rounded bg-amber-700 text-white font-bold text-[11px] whitespace-nowrap"
            >
              승인내역 반영
            </button>
          )}
        </div>
      )}

      {/* 폴더 구조 및 파일명 설정 바 */}
      <PayrollSettlementFolderBar
        yearMonth={selectedMonth}
        folderSubpathTemplate={folderSubpathTemplate}
        setFolderSubpathTemplate={setFolderSubpathTemplate}
        fileNameTemplate={fileNameTemplate}
        setFileNameTemplate={setFileNameTemplate}
        createMonthSubfolder={createMonthSubfolder}
        setCreateMonthSubfolder={setCreateMonthSubfolder}
        dirSupported={dirSupported}
        rootFolderName={rootFolderName}
        previewFullPath={previewFullPath}
        lastGeneratedPath={lastGeneratedPath}
        lastGeneratedAt={lastGeneratedAt}
        onPickFolder={handlePickFolder}
        onClearFolder={handleClearFolder}
      />

      {/* 2. Gutenberg Z-Pattern Step 3 (Body / High-Density Grid + Bottom Notes) */}
      <div className="flex-1 overflow-auto p-2.5 md:p-3 flex flex-col gap-3">
        <div className="bg-[#f4efe4] border border-[#b5a894] rounded shadow-sm overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse whitespace-nowrap">
            <thead className="bg-[#e2dbcd] text-[#0f172a] font-bold border-b border-[#b5a894]">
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
                <th className="py-2 px-2 text-right text-[#1d4ed8]">지급합계</th>
                <th className="py-2 px-2 text-center">입사일</th>
                <th className="py-2 px-2 text-center">퇴사일</th>
                <th className="py-2 px-2">비고</th>
                <th className="py-2 px-2 text-center">삭제</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#c4b6a0]">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={15} className="py-12 text-center text-[#475569]">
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
                      className={isExcluded ? "bg-slate-200/60 opacity-60" : "hover:bg-[#ebe5d8]"}
                    >
                      <td className="py-1.5 px-2 text-center">
                        <input
                          type="checkbox"
                          checked={!isExcluded}
                          onChange={(e) =>
                            updateItem(item.id, { isIncluded: e.target.checked })
                          }
                          className="w-3.5 h-3.5 accent-blue-700"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => updateItem(item.id, { name: e.target.value })}
                          className="w-24 h-7 px-1.5 rounded border border-[#b5a894] bg-white font-bold text-xs text-[#0f172a]"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <span
                          title={item.proRataFormula || item.proRataBadge}
                          className="px-1.5 py-0.5 rounded bg-[#ebe5d8] border border-[#b5a894] text-[10.5px] font-semibold text-[#334155]"
                        >
                          {getEmploymentTypeLabel(item.employmentType)} · {item.proRataBadge}
                        </span>
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        <input
                          type="text"
                          value={toErpInputString(item.baseSalary)}
                          onChange={(e) => handleNumInput(item.id, "baseSalary", e.target.value)}
                          className={NUMERIC_INPUT_CLS}
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        <input
                          type="text"
                          value={toErpInputString(item.mealAllowance)}
                          onChange={(e) => handleNumInput(item.id, "mealAllowance", e.target.value)}
                          className={NUMERIC_INPUT_CLS}
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        <input
                          type="text"
                          value={toErpInputString(item.otPay)}
                          onChange={(e) => handleNumInput(item.id, "otPay", e.target.value)}
                          className={`${NUMERIC_INPUT_CLS} text-[#b45309] font-bold`}
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        <input
                          type="text"
                          value={toErpInputString(item.annualLeaveAllowance)}
                          onChange={(e) =>
                            handleNumInput(item.id, "annualLeaveAllowance", e.target.value)
                          }
                          className={NUMERIC_INPUT_CLS}
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        <input
                          type="text"
                          value={toErpInputString(item.bonus)}
                          onChange={(e) => handleNumInput(item.id, "bonus", e.target.value)}
                          className={NUMERIC_INPUT_CLS}
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        <input
                          type="text"
                          value={toErpInputString(item.personalExpense)}
                          onChange={(e) =>
                            handleNumInput(item.id, "personalExpense", e.target.value)
                          }
                          className={NUMERIC_INPUT_CLS}
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        <input
                          type="text"
                          value={toErpInputString(item.vehicleAllowance)}
                          onChange={(e) =>
                            handleNumInput(item.id, "vehicleAllowance", e.target.value)
                          }
                          className={NUMERIC_INPUT_CLS}
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono font-bold text-[#1d4ed8]">
                        {formatErpCurrency(rowTotal)}
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="date"
                          value={item.joinDate || ""}
                          onChange={(e) => updateItem(item.id, { joinDate: e.target.value })}
                          className="h-7 px-1 rounded border border-[#b5a894] bg-white font-mono text-[11px]"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="date"
                          value={item.leaveDate || ""}
                          onChange={(e) => updateItem(item.id, { leaveDate: e.target.value })}
                          className="h-7 px-1 rounded border border-[#b5a894] bg-white font-mono text-[11px]"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="text"
                          value={item.remark || ""}
                          onChange={(e) => updateItem(item.id, { remark: e.target.value })}
                          placeholder="비고"
                          className="w-32 h-7 px-1.5 rounded border border-[#b5a894] bg-white text-[11px]"
                        />
                      </td>
                      <td className="py-1.5 px-2 text-center">
                        {item.employeeId === null && (
                          <button
                            type="button"
                            onClick={() =>
                              setItems((prev) => prev.filter((x) => x.id !== item.id))
                            }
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
              <tfoot className="bg-[#e2dbcd] border-t-2 border-[#b5a894] font-mono font-bold text-[#0f172a]">
                <tr>
                  <td className="py-2 px-2 text-center font-sans">{totals.includedCount}명</td>
                  <td className="py-2 px-2 font-sans">합계</td>
                  <td className="py-2 px-2" />
                  <td className="py-2 px-2 text-right">{formatErpCurrency(totals.baseSalary)}</td>
                  <td className="py-2 px-2 text-right">{formatErpCurrency(totals.mealAllowance)}</td>
                  <td className="py-2 px-2 text-right text-[#b45309]">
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
                  <td className="py-2 px-2 text-right text-[#1d4ed8] font-extrabold">
                    {formatErpCurrency(totals.grandTotal)}
                  </td>
                  <td colSpan={4} className="py-2 px-2" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <PayrollSettlementNotesEditor
          yearMonth={selectedMonth}
          extraNotes={extraNotes}
          onChangeNotes={setExtraNotes}
        />
      </div>

      {/* 3. Gutenberg Z-Pattern Step 4 (Terminal Action Bar) */}
      <div className="p-3 bg-[#e2dbcd] border-t border-[#b5a894] flex flex-wrap items-center justify-between gap-3 shrink-0">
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
          <span className="whitespace-nowrap text-[#1d4ed8] font-extrabold">
            지급합계 {formatErpCurrency(totals.grandTotal)} ({totals.includedCount}명)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadExcel}
            className="h-8 px-3 rounded font-bold text-xs border border-[#b5a894] bg-[#f4efe4] hover:bg-[#ebe5d8] text-[#0f172a] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>엑셀 다운로드 ({resolvedFileName})</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => saveSettlementToDb({ nextStatus: "SENT" })}
              disabled={saving}
              className="h-8 px-3 rounded font-bold text-xs bg-[#047857] hover:bg-[#065f46] text-white inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              <span>세무사 전달완료</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleGenerateInFolder}
            className="h-8 px-4 rounded font-bold text-xs bg-[#1d4ed8] hover:bg-[#1e40af] text-white inline-flex items-center gap-1.5 shadow-sm whitespace-nowrap"
          >
            <FolderUp className="w-3.5 h-3.5" />
            <span>폴더구조 엑셀 생성 ({resolvedFileName})</span>
          </button>
        </div>
      </div>
    </div>
  );
};

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  FileSpreadsheet,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Upload,
} from "lucide-react";
import {
  cleanErpNumber,
  formatErpInputNumber,
  sortErpItems,
  toErpInputString,
} from "@/lib/erpFormat";
import {
  buildPayrollSettlementXlsxBytes,
  dedupeSubpathAgainstRootName,
  resolvePayrollFileName,
  resolvePayrollFolderTokens,
  type PayrollSettlementItem,
  type PayrollSettlementNoteBlock,
} from "@/lib/erpPayrollSettlementExcel";
import {
  clearSavedPayrollDirectoryHandle,
  downloadXlsxBytes,
  ensurePayrollDirectoryWritePermission,
  isDirectoryPickerSupported,
  loadSavedPayrollDirectoryHandle,
  pickAndSavePayrollDirectoryHandle,
  queryPayrollDirectoryPermission,
  writeWorkbookToDesignatedFolder,
  type DirectoryPermissionState,
} from "@/lib/erpFolderAccessClient";
import { useErpTableSort } from "./SortableTh";
import type { OcrPayrollResult, PayrollRecord } from "./payroll/PayrollEditAndOcrModals";
import { PayrollTaxAccountantSubView } from "./payroll/PayrollTaxAccountantSubView";
import { PayrollLedgerSubView } from "./payroll/PayrollLedgerSubView";

export type { PayrollRecord } from "./payroll/PayrollEditAndOcrModals";

const PayrollEditAndOcrModals = dynamic(
  () =>
    import("./payroll/PayrollEditAndOcrModals").then(
      (m) => m.PayrollEditAndOcrModals
    ),
  { ssr: false }
);

type PayrollStage = "SETTLEMENT" | "LEDGER";

export const PayrollTab: React.FC<{ currentUser: any }> = ({ currentUser }) => {
  const isAdmin = currentUser?.role === "ADMIN" || currentUser?.loginId === "admin";
  const currentMonth = new Date().toISOString().substring(0, 7);

  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [activeStage, setActiveStage] = useState<PayrollStage>("SETTLEMENT");
  const hasAutoPickedInitialStageRef = useRef(false);

  const shiftMonth = (delta: number) => {
    const [y, m] = selectedMonth.split("-").map(Number);
    if (!y || !m) return;
    const d = new Date(y, m - 1 + delta, 1);
    setSelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  // Stage 1: 세무사 전달 내역 상태
  const [settlementLoading, setSettlementLoading] = useState(false);
  const [settlementSaving, setSettlementSaving] = useState(false);
  const [settlementStatus, setSettlementStatus] = useState<"DRAFT" | "SENT" | "CONFIRMED">("DRAFT");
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
  const [dirSupported, setDirSupported] = useState(false);
  const [dirHandle, setDirHandle] = useState<any>(null);
  const [dirPermission, setDirPermission] = useState<DirectoryPermissionState>("none");
  const [generatingExcel, setGeneratingExcel] = useState(false);

  // Stage 2: 확정 급여대장 · 이체마감 상태
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [records, setRecords] = useState<PayrollRecord[]>([]);
  const [summary, setSummary] = useState({
    count: 0,
    totalGrossSum: 0,
    totalDeductionSum: 0,
    netSalarySum: 0,
    totalServiceContractSum: 0,
    totalPersonalExpenseSum: 0,
  });
  const [editingServiceAmts, setEditingServiceAmts] = useState<Record<number, string>>({});
  const [savingServiceAmtId, setSavingServiceAmtId] = useState<number | null>(null);

  // Modals (Edit & OCR)
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<PayrollRecord | null>(null);
  const [inputBaseSalary, setInputBaseSalary] = useState("0");
  const [inputMealAllowance, setInputMealAllowance] = useState("0");
  const [inputVehicleAllowance, setInputVehicleAllowance] = useState("0");
  const [inputBonus, setInputBonus] = useState("0");
  const [inputPersonalExpense, setInputPersonalExpense] = useState("0");
  const [inputServiceAmount, setInputServiceAmount] = useState("0");

  const [ocrModalOpen, setOcrModalOpen] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrFile, setOcrFile] = useState<File | null>(null);
  const [ocrResult, setOcrResult] = useState<OcrPayrollResult | null>(null);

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
    loadSavedPayrollDirectoryHandle().then(async (h) => {
      if (h) {
        setDirHandle(h);
        const perm = await queryPayrollDirectoryPermission(h);
        setDirPermission(perm);
      } else {
        setDirPermission("none");
      }
    });
  }, []);

  const { sortKey, sortDir, handleSort } = useErpTableSort("employeeNo", "asc");
  const sortedRecords = useMemo(() => sortErpItems(records, sortKey, sortDir), [records, sortKey, sortDir]);

  const fetchSettlement = async (targetMonth = selectedMonth, recalc = false) => {
    setSettlementLoading(true);
    try {
      const res = await fetch(
        `/api/erp/payroll/settlement?yearMonth=${encodeURIComponent(targetMonth)}${recalc ? "&recalc=1" : ""}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "세무사 전달 내역 조회 실패");
      const st = data.settlement;
      setSettlementStatus(st.status || "DRAFT");
      setItems(Array.isArray(st.items) ? st.items : []);
      setExtraNotes(Array.isArray(st.extraNotes) ? st.extraNotes : []);
      setFolderSubpathTemplate(st.folderSubpathTemplate || "지급내역/{yyyy}");
      setFileNameTemplate(st.fileNameTemplate || "{yymm}.xlsx");
      setCreateMonthSubfolder(st.createMonthSubfolder !== false);
      setLastGeneratedPath(st.lastGeneratedPath || null);
      setLastGeneratedAt(st.lastGeneratedAt || null);
      if (data.alerts) setAlerts(data.alerts);
      if (recalc) showToast(`${targetMonth} 근태·초과근무·경비·입퇴사 내역을 재집계했습니다.`);
    } catch (err: any) {
      showToast(err.message, "error");
    } finally {
      setSettlementLoading(false);
    }
  };

  const fetchLedger = async (targetMonth = selectedMonth) => {
    setLedgerLoading(true);
    try {
      const res = await fetch(`/api/erp/payroll?yearMonth=${targetMonth}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "급여 대장 조회 실패");
      const recs: PayrollRecord[] = data.records || [];
      setRecords(recs);
      const serviceMap: Record<number, string> = {};
      recs.forEach((r) => {
        serviceMap[r.id] = toErpInputString(r.serviceContractAmount);
      });
      setEditingServiceAmts(serviceMap);
      if (data.summary) setSummary(data.summary);
      return recs;
    } catch (err: any) {
      showToast(err.message, "error");
      return [] as PayrollRecord[];
    } finally {
      setLedgerLoading(false);
    }
  };

  const refreshMonthData = async (targetMonth = selectedMonth) => {
    const [, recs] = await Promise.all([
      fetchSettlement(targetMonth, false),
      fetchLedger(targetMonth),
    ]);
    if (!hasAutoPickedInitialStageRef.current) {
      hasAutoPickedInitialStageRef.current = true;
      const hasApprovedOrPaid = recs.some((r) => r.status === "APPROVED" || r.status === "PAID");
      if (hasApprovedOrPaid) setActiveStage("LEDGER");
    }
  };

  useEffect(() => {
    refreshMonthData(selectedMonth);
  }, [selectedMonth]);

  // Stage 1 계산 및 폴더 미리보기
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
    const parts = [rootFolderName || "(기준폴더 미지정)", ...resolvedSegments, resolvedFileName];
    const base = parts.filter(Boolean).join("\\");
    return monthSubfolderName ? `${base} + ${monthSubfolderName}\\` : base;
  }, [rootFolderName, resolvedSegments, resolvedFileName, monthSubfolderName]);

  const settlementTotals = useMemo(() => {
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

  const handleNumInput = (id: string, field: keyof PayrollSettlementItem, rawValue: string) => {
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
    setSettlementSaving(true);
    try {
      const targetStatus = opts?.nextStatus || settlementStatus;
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
      if (!res.ok || !data.success) throw new Error(data.error || "정산내역 저장 실패");
      setSettlementStatus(data.settlement.status);
      if (data.settlement.lastGeneratedPath) setLastGeneratedPath(data.settlement.lastGeneratedPath);
      if (data.settlement.lastGeneratedAt) setLastGeneratedAt(data.settlement.lastGeneratedAt);
      if (!opts?.silentToast) showToast(data.message || "저장되었습니다.");
      await fetchSettlement(selectedMonth, false);
      return true;
    } catch (err: any) {
      showToast(err.message, "error");
      return false;
    } finally {
      setSettlementSaving(false);
    }
  };

  const handlePickFolder = async () => {
    try {
      const handle = await pickAndSavePayrollDirectoryHandle();
      if (handle) {
        setDirHandle(handle);
        const perm = await queryPayrollDirectoryPermission(handle);
        setDirPermission(perm);
        showToast(`기준 폴더 연결 완료: ${handle.name}`);
      }
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      showToast(err.message, "error");
    }
  };

  const handleClearFolder = async () => {
    await clearSavedPayrollDirectoryHandle();
    setDirHandle(null);
    setDirPermission("none");
    showToast("기준 폴더 연결이 해제되었습니다.");
  };

  const handleDownloadExcel = async () => {
    try {
      const bytes = buildPayrollSettlementXlsxBytes({
        yearMonth: selectedMonth,
        items,
        extraNotes,
      });
      downloadXlsxBytes(bytes, resolvedFileName);
      const downloadLabel = `브라우저 다운로드 (${resolvedFileName})`;
      setLastGeneratedPath(downloadLabel);
      setLastGeneratedAt(new Date().toISOString());
      showToast(`${resolvedFileName} 다운로드 완료`);
      void saveSettlementToDb({
        markGenerated: true,
        generatedPath: downloadLabel,
        silentToast: true,
      });
    } catch (err: any) {
      showToast(err.message || "엑셀 다운로드 실패", "error");
    }
  };

  const handleGenerateInFolder = async () => {
    let targetHandle = dirHandle;
    try {
      if (!targetHandle) {
        if (!dirSupported) {
          await handleDownloadExcel();
          return;
        }
        targetHandle = await pickAndSavePayrollDirectoryHandle();
        if (!targetHandle) return;
        setDirHandle(targetHandle);
      } else {
        const granted = await ensurePayrollDirectoryWritePermission(targetHandle);
        if (!granted) {
          setDirPermission("denied");
          showToast("선택한 기준 폴더에 쓰기 권한이 거부되었습니다. 기준폴더 지정으로 다시 선택해 주세요.", "error");
          return;
        }
      }
      setDirPermission("granted");
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      showToast(err.message || "폴더 권한 확인 실패", "error");
      return;
    }

    setGeneratingExcel(true);
    try {
      const bytes = buildPayrollSettlementXlsxBytes({
        yearMonth: selectedMonth,
        items,
        extraNotes,
      });
      const effSegs = dedupeSubpathAgainstRootName(
        String(targetHandle?.name || ""),
        resolvePayrollFolderTokens(folderSubpathTemplate, selectedMonth),
        selectedMonth
      );
      const { writtenDisplayPath, createdMonthFolder, sizeBytes } =
        await writeWorkbookToDesignatedFolder({
          rootHandle: targetHandle,
          subpathSegments: effSegs,
          fileName: resolvedFileName,
          monthSubfolderName,
          bytes,
          skipPermissionCheck: true,
        });

      const kbLabel = `${Math.max(1, Math.round(sizeBytes / 1024))}KB`;
      const monthSuffix = createdMonthFolder ? ` (+ ${createdMonthFolder} 폴더)` : "";
      setLastGeneratedPath(writtenDisplayPath);
      setLastGeneratedAt(new Date().toISOString());
      showToast(`지정 폴더 생성 완료 (${kbLabel}): ${writtenDisplayPath}${monthSuffix}`);

      await saveSettlementToDb({
        markGenerated: true,
        generatedPath: writtenDisplayPath,
        silentToast: true,
      });
    } catch (err: any) {
      showToast(err.message || "지정 폴더 엑셀 생성 실패", "error");
    } finally {
      setGeneratingExcel(false);
    }
  };

  // Stage 2: 확정 급여대장 핸들러
  const openEditModal = (r: PayrollRecord) => {
    setEditingRecord(r);
    setInputBaseSalary(toErpInputString(r.baseSalary));
    setInputMealAllowance(toErpInputString(r.mealAllowance ?? 200000));
    setInputVehicleAllowance(toErpInputString(r.vehicleAllowance ?? 0));
    setInputBonus(toErpInputString(r.bonus));
    setInputPersonalExpense(toErpInputString(r.personalExpenseAmount ?? 0));
    setInputServiceAmount(toErpInputString(r.serviceContractAmount));
    setEditModalOpen(true);
  };

  const handleSaveServiceContractAmount = async (recordId: number) => {
    const amount = cleanErpNumber(editingServiceAmts[recordId]);
    try {
      setSavingServiceAmtId(recordId);
      const res = await fetch("/api/erp/payroll", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: recordId, serviceContractAmount: amount }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "저장 실패");
      showToast("용역 계약금액이 저장되었습니다.");
      await fetchLedger(selectedMonth);
    } catch (err: any) {
      showToast(err.message, "error");
    } finally {
      setSavingServiceAmtId(null);
    }
  };

  const handleAutoCalculate = async () => {
    if (
      !confirm(
        `${selectedMonth} 급여대장을 ① 세무사 전달 내역(저장본 우선 · OT/경비 자동연계) 기준으로 일괄 계산 생성하시겠습니까?`
      )
    ) {
      return;
    }
    try {
      setLedgerLoading(true);
      const res = await fetch("/api/erp/payroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ yearMonth: selectedMonth }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "계산 실패");
      showToast(data.message || "급여 계산 완료");
      await fetchLedger(selectedMonth);
    } catch (err: any) {
      showToast(err.message, "error");
    } finally {
      setLedgerLoading(false);
    }
  };

  const handleSetStatusAll = async (newStatus: "APPROVED" | "PAID") => {
    const actionLabel = newStatus === "APPROVED" ? "전체 승인" : "지급 완료 마감";
    if (!confirm(`${selectedMonth} 급여 대장을 [${actionLabel}] 처리하시겠습니까?`)) return;
    try {
      const res = await fetch("/api/erp/payroll", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ yearMonth: selectedMonth, action: "SET_STATUS_ALL", status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "상태 변경 실패");
      showToast(data.message || "상태가 변경되었습니다.");
      await refreshMonthData(selectedMonth);
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  const handleSaveEdit = async () => {
    if (!editingRecord) return;
    try {
      const res = await fetch("/api/erp/payroll", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingRecord.id,
          baseSalary: cleanErpNumber(inputBaseSalary),
          mealAllowance: cleanErpNumber(inputMealAllowance),
          vehicleAllowance: cleanErpNumber(inputVehicleAllowance),
          bonus: cleanErpNumber(inputBonus),
          personalExpenseAmount: cleanErpNumber(inputPersonalExpense),
          serviceContractAmount: cleanErpNumber(inputServiceAmount),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "수정 실패");
      showToast("급여 정보가 갱신되었습니다.");
      setEditModalOpen(false);
      setEditingRecord(null);
      await fetchLedger(selectedMonth);
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  const processOcrFile = async (file: File) => {
    setOcrFile(file);
    setOcrLoading(true);
    setOcrResult(null);
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await fetch("/api/erp/payroll/ocr", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "OCR 파싱 실패");
      setOcrResult(data);
      showToast(`${file.name} 분석이 완료되었습니다. (${data.employees?.length || 0}명 인식)`);
    } catch (err: any) {
      showToast(err.message, "error");
    } finally {
      setOcrLoading(false);
    }
  };

  const handleOcrServiceAmountChange = (index: number, val: string) => {
    if (!ocrResult) return;
    const formatted = formatErpInputNumber(val);
    const updatedEmployees = [...ocrResult.employees];
    updatedEmployees[index] = {
      ...updatedEmployees[index],
      serviceContractAmount: cleanErpNumber(formatted),
    };
    setOcrResult({ ...ocrResult, employees: updatedEmployees });
  };

  const handleSaveOcrPayroll = async () => {
    if (!ocrResult || !ocrResult.employees || ocrResult.employees.length === 0) return;
    try {
      setOcrLoading(true);
      const res = await fetch("/api/erp/payroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "BATCH_SAVE",
          yearMonth: ocrResult.yearMonth || selectedMonth,
          payDate: ocrResult.payDate,
          pdfFileName: ocrResult.fileName,
          records: ocrResult.employees,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "저장 실패");
      showToast(data.message || "급여 대장이 성공적으로 저장되었습니다.");
      setOcrModalOpen(false);
      setOcrResult(null);
      setOcrFile(null);
      const targetYm = ocrResult.yearMonth || selectedMonth;
      if (targetYm !== selectedMonth) setSelectedMonth(targetYm);
      await refreshMonthData(targetYm);
    } catch (err: any) {
      showToast(err.message, "error");
    } finally {
      setOcrLoading(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "귀속월", "지급일자", "사번", "성명", "부서", "직급", "입사일", "퇴사일", "주휴일할",
      "용역계약금액", "기본급", "식대(비과세)", "차량보조금", "초과근무수당", "연차수당", "퇴직급여", "상여금", "개인경비정산", "총지급액",
      "국민연금", "건강보험", "고용보험", "장기요양보험료", "소득세", "지방소득세",
      "연말정산소득세", "연말정산지방세", "고용보험정산분", "총공제액", "차인지급액", "상태",
    ];
    const rows = records.map((r) => [
      r.yearMonth, r.payDate || "-", r.employeeNo, r.employeeName, r.department, r.position,
      r.joinDate ? String(r.joinDate).slice(0, 10) : "-", r.leaveDate ? String(r.leaveDate).slice(0, 10) : "-",
      r.wageProRataBadge || "만근", r.serviceContractAmount, r.baseSalary, r.mealAllowance, r.vehicleAllowance,
      r.otPay, r.annualLeaveAllowance, r.severancePay || 0, r.bonus, r.personalExpenseAmount || 0,
      r.totalGross, r.nationalPension, r.healthInsurance, r.employmentInsurance, r.longTermCareInsurance,
      r.incomeTax, r.localTax, r.yearEndIncomeTax, r.yearEndLocalTax, r.employmentInsuranceSettlement,
      r.totalDeduction, r.netSalary, r.status,
    ]);
    const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `급여대장_${selectedMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportBankTransferExcel = async () => {
    if (sortedRecords.length === 0) {
      showToast("다운로드할 급여 내역이 없습니다.", "error");
      return;
    }
    const XLSX = await import("xlsx");
    const sheetData: (string | number)[][] = [
      ["입금은행", "입금계좌번호", "이체금액", "받는사람"],
      ...sortedRecords
        .filter((r) => Number(r.netSalary || 0) > 0)
        .map((r) => [
          String(r.salaryBankName || "").trim(),
          String(r.salaryAccountNo || "").trim(),
          Math.round(Number(r.netSalary || 0)),
          String(r.salaryAccountHolder || r.employeeName || "").replace(/\s+대표이사$/, "").trim(),
        ]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    ws["!cols"] = [{ wch: 14 }, { wch: 22 }, { wch: 16 }, { wch: 14 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    XLSX.writeFile(wb, `급여자동이체_${selectedMonth}.xlsx`);
  };

  const ledgerStatusChip = useMemo(() => {
    if (records.length === 0) return { text: "미생성", cls: "bg-slate-200 text-slate-700" };
    const allPaid = records.every((r) => r.status === "PAID");
    const allApproved = records.every((r) => r.status === "APPROVED" || r.status === "PAID");
    if (allPaid) return { text: `${records.length}명·지급완료`, cls: "bg-purple-100 text-purple-900" };
    if (allApproved) return { text: `${records.length}명·승인됨`, cls: "bg-emerald-100 text-emerald-900" };
    return { text: `${records.length}명·작성중`, cls: "bg-amber-100 text-amber-900" };
  }, [records]);

  const settlementStatusChip =
    settlementStatus === "CONFIRMED"
      ? { text: "마감확정", cls: "bg-purple-100 text-purple-900" }
      : settlementStatus === "SENT"
      ? { text: "전달완료", cls: "bg-emerald-100 text-emerald-900" }
      : { text: "작성중", cls: "bg-amber-100 text-amber-900" };

  return (
    <div className="flex flex-col min-h-full md:h-full bg-[#ebe5d8] text-[#0f172a] md:overflow-hidden font-sans dark:bg-slate-950 dark:text-slate-100">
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

      {/* 통합 2단계 헤더 바 (공유 귀속연월 + 2단계 서브탭 + 단계별 액션) */}
      <div className="p-2.5 md:p-3 bg-[#e2dbcd] border-b border-[#b5a894] dark:bg-slate-900 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <img
              src="/ci-dragonrpa.png"
              alt="주식회사 드래곤알피에이 CI"
              className="w-5 h-5 rounded bg-white border border-[#b5a894] p-0.5 object-contain shrink-0"
            />
            <span className="text-xs font-bold text-[#0f172a] dark:text-slate-200 whitespace-nowrap">
              급여 정산관리
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-1.5 bg-[#f4efe4] hover:bg-[#ebe5d8] text-[#334155] rounded border border-[#b5a894] dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 dark:border-slate-700"
              title="이전 달"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-[#f4efe4] border border-[#b5a894] text-xs text-[#0f172a] px-2 py-1 rounded font-mono dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200"
            />
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-1.5 bg-[#f4efe4] hover:bg-[#ebe5d8] text-[#334155] rounded border border-[#b5a894] dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 dark:border-slate-700"
              title="다음 달"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 2단계 통합 전환 스위처 */}
          <div className="inline-flex rounded border border-[#b5a894] bg-[#f4efe4] p-0.5 gap-0.5 dark:bg-slate-800 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setActiveStage("SETTLEMENT")}
              className={`px-2.5 py-1 rounded text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                activeStage === "SETTLEMENT"
                  ? "bg-[#1d4ed8] text-white shadow-sm"
                  : "text-[#334155] hover:bg-[#ebe5d8] dark:text-slate-300"
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>① 세무사 전달 내역 ({resolvedFileName})</span>
              <span className={`px-1.5 py-0 rounded text-[10px] font-bold ${settlementStatusChip.cls}`}>
                {settlementStatusChip.text}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveStage("LEDGER")}
              className={`px-2.5 py-1 rounded text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                activeStage === "LEDGER"
                  ? "bg-[#1d4ed8] text-white shadow-sm"
                  : "text-[#334155] hover:bg-[#ebe5d8] dark:text-slate-300"
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>② 확정 급여대장 · 이체마감</span>
              <span className={`px-1.5 py-0 rounded text-[10px] font-bold ${ledgerStatusChip.cls}`}>
                {ledgerStatusChip.text}
              </span>
            </button>
          </div>
        </div>

        {/* 단계별 우상단 액션 버튼 */}
        {activeStage === "SETTLEMENT" ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => fetchSettlement(selectedMonth, true)}
              disabled={settlementLoading}
              className="px-2.5 py-1.5 bg-[#f4efe4] hover:bg-[#ebe5d8] text-[#1d4ed8] text-xs font-bold rounded border border-[#1d4ed8] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${settlementLoading ? "animate-spin" : ""}`} />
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
                disabled={settlementSaving}
                className="px-2.5 py-1.5 bg-[#334155] hover:bg-[#1e293b] text-white text-xs font-bold rounded inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>저장</span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => fetchLedger(selectedMonth)}
              disabled={ledgerLoading}
              className="p-1.5 bg-[#f4efe4] hover:bg-[#ebe5d8] text-[#334155] rounded border border-[#b5a894] transition dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 dark:border-slate-700"
              title="새로고침"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${ledgerLoading ? "animate-spin" : ""}`} />
            </button>
            <button
              onClick={() => setOcrModalOpen(true)}
              className="px-2.5 py-1.5 bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-bold rounded flex items-center gap-1 shadow transition whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>PDF OCR 등록</span>
            </button>
            <button
              onClick={handleExportCsv}
              className="px-2.5 py-1.5 bg-[#f4efe4] hover:bg-[#ebe5d8] text-[#0f172a] text-xs font-bold rounded flex items-center gap-1 border border-[#b5a894] shadow transition dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>급여대장 CSV</span>
            </button>
            <button
              onClick={handleExportBankTransferExcel}
              className="px-2.5 py-1.5 bg-[#f4efe4] hover:bg-[#ebe5d8] text-[#047857] text-xs font-bold rounded flex items-center gap-1 border border-[#059669] shadow transition dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-emerald-400 dark:border-emerald-600 whitespace-nowrap"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>자동이체 엑셀</span>
            </button>
            {isAdmin && (
              <>
                <button
                  onClick={handleAutoCalculate}
                  className="px-2.5 py-1.5 bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-bold rounded flex items-center gap-1 shadow transition whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>전달내역 기준 자동계산</span>
                </button>
                <button
                  onClick={() => handleSetStatusAll("APPROVED")}
                  className="px-2.5 py-1.5 bg-[#047857] hover:bg-[#065f46] text-white text-xs font-bold rounded flex items-center gap-1 shadow transition whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>전체 승인</span>
                </button>
                <button
                  onClick={() => handleSetStatusAll("PAID")}
                  className="px-2.5 py-1.5 bg-[#6b21a8] hover:bg-[#581c87] text-white text-xs font-bold rounded flex items-center gap-1 shadow transition whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>지급 마감</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* 본문: 선택 단계 뷰 */}
      {activeStage === "SETTLEMENT" ? (
        <PayrollTaxAccountantSubView
          yearMonth={selectedMonth}
          isAdmin={isAdmin}
          saving={settlementSaving}
          items={items}
          extraNotes={extraNotes}
          setExtraNotes={setExtraNotes}
          totals={settlementTotals}
          alerts={alerts}
          folderSubpathTemplate={folderSubpathTemplate}
          setFolderSubpathTemplate={setFolderSubpathTemplate}
          fileNameTemplate={fileNameTemplate}
          setFileNameTemplate={setFileNameTemplate}
          createMonthSubfolder={createMonthSubfolder}
          setCreateMonthSubfolder={setCreateMonthSubfolder}
          dirSupported={dirSupported}
          rootFolderName={rootFolderName}
          dirPermission={dirPermission}
          generatingExcel={generatingExcel}
          previewFullPath={previewFullPath}
          resolvedFileName={resolvedFileName}
          lastGeneratedPath={lastGeneratedPath}
          lastGeneratedAt={lastGeneratedAt}
          onPickFolder={handlePickFolder}
          onClearFolder={handleClearFolder}
          onRecalcLive={() => fetchSettlement(selectedMonth, true)}
          onUpdateItem={updateItem}
          onNumInput={handleNumInput}
          onRemoveManualRow={(id) => setItems((prev) => prev.filter((x) => x.id !== id))}
          onDownloadExcel={handleDownloadExcel}
          onMarkSent={() => saveSettlementToDb({ nextStatus: "SENT" })}
          onGenerateInFolder={handleGenerateInFolder}
          onGoToLedgerStage={() => setActiveStage("LEDGER")}
        />
      ) : (
        <PayrollLedgerSubView
          selectedMonth={selectedMonth}
          isAdmin={isAdmin}
          sortedRecords={sortedRecords}
          summary={summary}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={handleSort}
          editingServiceAmts={editingServiceAmts}
          setEditingServiceAmts={setEditingServiceAmts}
          savingServiceAmtId={savingServiceAmtId}
          onSaveServiceContractAmount={handleSaveServiceContractAmount}
          onOpenEditModal={openEditModal}
          onOpenOcrModal={() => setOcrModalOpen(true)}
          onAutoCalculate={handleAutoCalculate}
        />
      )}

      {(ocrModalOpen || (editModalOpen && !!editingRecord)) && (
        <PayrollEditAndOcrModals
          ocrModalOpen={ocrModalOpen}
          ocrLoading={ocrLoading}
          ocrFile={ocrFile}
          ocrResult={ocrResult}
          onCloseOcrModal={() => {
            setOcrModalOpen(false);
            setOcrResult(null);
            setOcrFile(null);
          }}
          onProcessOcrFile={processOcrFile}
          onOcrServiceAmountChange={handleOcrServiceAmountChange}
          onSaveOcrPayroll={handleSaveOcrPayroll}
          editModalOpen={editModalOpen}
          editingRecord={editingRecord}
          inputServiceAmount={inputServiceAmount}
          setInputServiceAmount={setInputServiceAmount}
          inputBaseSalary={inputBaseSalary}
          setInputBaseSalary={setInputBaseSalary}
          inputMealAllowance={inputMealAllowance}
          setInputMealAllowance={setInputMealAllowance}
          inputVehicleAllowance={inputVehicleAllowance}
          setInputVehicleAllowance={setInputVehicleAllowance}
          inputBonus={inputBonus}
          setInputBonus={setInputBonus}
          inputPersonalExpense={inputPersonalExpense}
          setInputPersonalExpense={setInputPersonalExpense}
          onCloseEditModal={() => setEditModalOpen(false)}
          onSaveEdit={handleSaveEdit}
        />
      )}
    </div>
  );
};

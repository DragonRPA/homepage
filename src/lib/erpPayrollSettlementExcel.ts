import type { ContractPayBasisCode, EmploymentTypeCode } from "./erpHrLaborDomain";

export interface PayrollSettlementItem {
  id: string;
  employeeId: number | null;
  employeeNo: string;
  name: string;
  department: string;
  position: string;
  employmentType: EmploymentTypeCode;
  contractPayBasis: ContractPayBasisCode;
  isIncluded: boolean;
  baseSalary: number;
  masterBaseSalary: number;
  hourlyWage: number;
  mealAllowance: number;
  otHours: number;
  otPay: number;
  annualLeaveAllowance: number;
  bonus: number;
  personalExpense: number;
  vehicleAllowance: number;
  joinDate: string;
  leaveDate: string;
  proRataBadge: string;
  proRataFormula: string;
  remark: string;
}

export interface PayrollSettlementNoteBlock {
  id: string;
  kind: "UNUSED_LEAVE" | "MEMO";
  title: string;
  col1Header?: string;
  col2Header?: string;
  col1Value?: string;
  col2Value?: string;
  freeText?: string;
}

const ACCOUNTING_NUM_FMT = '_-* #,##0_-;\\-* #,##0_-;_-* "-"_-;_-@_-';

function parseYmTokens(yearMonth: string) {
  const clean = String(yearMonth || "").trim().slice(0, 7);
  const parts = clean.split("-");
  const yyyy = /^\d{4}$/.test(parts[0] || "") ? parts[0] : String(new Date().getFullYear());
  const mm = /^\d{2}$/.test(parts[1] || "")
    ? parts[1]
    : String(new Date().getMonth() + 1).padStart(2, "0");
  const yy = yyyy.slice(2, 4);
  const yymm = `${yy}${mm}`;
  return { yyyy, yy, mm, yymm };
}

function replacePathTokens(raw: string, yearMonth: string): string {
  const { yyyy, yy, mm, yymm } = parseYmTokens(yearMonth);
  return String(raw || "")
    .replace(/\{yyyy\}/gi, yyyy)
    .replace(/\{yy\}/gi, yy)
    .replace(/\{mm\}/gi, mm)
    .replace(/\{yymm\}/gi, yymm);
}

/**
 * 하위 폴더 경로 템플릿(예: '지급내역/{yyyy}')을 연월 치환 후 세그먼트 배열로 변환한다.
 */
export function resolvePayrollFolderTokens(
  template: string,
  yearMonth: string
): string[] {
  const resolved = replacePathTokens(template || "지급내역/{yyyy}", yearMonth);
  return resolved
    .split(/[\\/]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== "." && s !== "..");
}

/**
 * 파일명 템플릿(예: '{yymm}.xlsx')을 연월 치환 후 .xlsx 파일명으로 변환한다.
 */
export function resolvePayrollFileName(template: string, yearMonth: string): string {
  const { yymm } = parseYmTokens(yearMonth);
  const replaced = replacePathTokens(template || "{yymm}.xlsx", yearMonth)
    .replace(/[\\/:*?"<>|]/g, "_")
    .trim();
  const base = replaced || `${yymm}.xlsx`;
  return /\.xlsx$/i.test(base) ? base : `${base}.xlsx`;
}

/**
 * 사용자가 선택한 기준폴더 이름과 하위 경로 세그먼트를 비교해 중복 폴더 생성을 방지한다.
 */
export function dedupeSubpathAgainstRootName(
  rootFolderName: string,
  segments: string[],
  yearMonth: string
): string[] {
  const root = String(rootFolderName || "").trim();
  const cleanSegs = [...segments];
  const { yyyy } = parseYmTokens(yearMonth);

  if (!root) return cleanSegs;
  if (root === "(주)드래곤알피에이") {
    if (cleanSegs[0] !== "급여지급") {
      return ["급여지급", ...cleanSegs];
    }
    return cleanSegs;
  }
  if (root === "급여지급") {
    return cleanSegs;
  }
  if (root === "지급내역" && cleanSegs[0] === "지급내역") {
    return cleanSegs.slice(1);
  }
  if (root === yyyy && cleanSegs[cleanSegs.length - 1] === yyyy) {
    return [];
  }
  const idx = cleanSegs.lastIndexOf(root);
  if (idx >= 0) {
    return cleanSegs.slice(idx + 1);
  }
  return cleanSegs;
}

/**
 * YYYY-MM-DD 날짜 문자열을 Excel 일련번호(1900 날짜계)로 변환한다.
 */
export function ymdToExcelSerial(ymd?: string | null): number | null {
  const clean = String(ymd || "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
  const [y, m, d] = clean.split("-").map(Number);
  if (!y || !m || !d) return null;
  const utc = Date.UTC(y, m - 1, d);
  const chk = new Date(utc);
  if (
    chk.getUTCFullYear() !== y ||
    chk.getUTCMonth() !== m - 1 ||
    chk.getUTCDate() !== d
  ) {
    return null;
  }
  return Math.round((utc - Date.UTC(1899, 11, 30)) / 86400000);
}

/**
 * 세무사 전달용 월별 급여 지급내역 엑셀 통합문서({yymm}.xlsx)를 생성한다.
 * - Row 1 공백, Row 2 헤더(A2~), Row 3~ 직원별 금액 및 행 SUM 수식, 합계 행 열 SUM 수식 구성
 */
export function buildPayrollSettlementWorkbook(
  XLSX: typeof import("xlsx"),
  params: {
    yearMonth: string;
    items: PayrollSettlementItem[];
    extraNotes: PayrollSettlementNoteBlock[];
  }
) {
  const included = (params.items || []).filter((it) => it.isIncluded !== false);
  const hasBonus = included.some((it) => Math.round(Number(it.bonus || 0)) > 0);

  const ws: Record<string, any> = {};
  let maxRowIdx = 1; // 0-based (Row 2)
  let maxColIdx = 0;

  const setCell = (r0: number, c0: number, cell: Record<string, any>) => {
    const addr = XLSX.utils.encode_cell({ r: r0, c: c0 });
    ws[addr] = cell;
    if (r0 > maxRowIdx) maxRowIdx = r0;
    if (c0 > maxColIdx) maxColIdx = c0;
  };

  const headers = hasBonus
    ? [
        "이름",
        "기본급",
        "식대",
        "연장근무수당",
        "연차수당",
        "상여금",
        "개인경비",
        "차량유지비",
        "지급합계",
        "입사일",
        "퇴사일",
      ]
    : [
        "이름",
        "기본급",
        "식대",
        "연장근무수당",
        "연차수당",
        "개인경비",
        "차량유지비",
        "지급합계",
        "입사일",
        "퇴사일",
      ];

  headers.forEach((h, c0) => {
    setCell(1, c0, { t: "s", v: h });
  });

  // 0-based column indices
  const colIdxBase = 1;
  const colIdxMeal = 2;
  const colIdxOt = 3;
  const colIdxLeave = 4;
  const colIdxBonus = hasBonus ? 5 : -1;
  const colIdxExpense = hasBonus ? 6 : 5;
  const colIdxVehicle = hasBonus ? 7 : 6;
  const colIdxTotal = hasBonus ? 8 : 7;
  const colIdxJoin = hasBonus ? 9 : 8;
  const colIdxLeaveDate = hasBonus ? 10 : 9;

  const lastAllowanceColLetter = XLSX.utils.encode_col(colIdxVehicle);
  const colSumTotals = {
    baseSalary: 0,
    mealAllowance: 0,
    otPay: 0,
    annualLeaveAllowance: 0,
    bonus: 0,
    personalExpense: 0,
    vehicleAllowance: 0,
    rowTotal: 0,
  };

  included.forEach((item, idx) => {
    const r0 = 2 + idx; // Row 3 = index 2
    const excelRowNum = r0 + 1;

    const baseSal = Math.round(Number(item.baseSalary || 0));
    const meal = Math.round(Number(item.mealAllowance || 0));
    const ot = Math.round(Number(item.otPay || 0));
    const leaveAllow = Math.round(Number(item.annualLeaveAllowance || 0));
    const bonusAmt = hasBonus ? Math.round(Number(item.bonus || 0)) : 0;
    const expense = Math.round(Number(item.personalExpense || 0));
    const vehicle = Math.round(Number(item.vehicleAllowance || 0));
    const rowSum = baseSal + meal + ot + leaveAllow + bonusAmt + expense + vehicle;

    colSumTotals.baseSalary += baseSal;
    colSumTotals.mealAllowance += meal;
    colSumTotals.otPay += ot;
    colSumTotals.annualLeaveAllowance += leaveAllow;
    colSumTotals.bonus += bonusAmt;
    colSumTotals.personalExpense += expense;
    colSumTotals.vehicleAllowance += vehicle;
    colSumTotals.rowTotal += rowSum;

    setCell(r0, 0, { t: "s", v: String(item.name || "").trim() || "-" });

    const hw = Math.round(Number(item.hourlyWage || 0));
    const baseCell: Record<string, any> = { t: "n", v: baseSal, z: ACCOUNTING_NUM_FMT };
    if (hw > 0 && baseSal === hw * 209) {
      baseCell.f = `${hw}*209`;
    }
    setCell(r0, colIdxBase, baseCell);
    setCell(r0, colIdxMeal, { t: "n", v: meal, z: ACCOUNTING_NUM_FMT });
    setCell(r0, colIdxOt, { t: "n", v: ot, z: ACCOUNTING_NUM_FMT });

    if (leaveAllow > 0) {
      setCell(r0, colIdxLeave, { t: "n", v: leaveAllow, z: ACCOUNTING_NUM_FMT });
    }
    if (hasBonus && bonusAmt > 0) {
      setCell(r0, colIdxBonus, { t: "n", v: bonusAmt, z: ACCOUNTING_NUM_FMT });
    }

    setCell(r0, colIdxExpense, { t: "n", v: expense, z: ACCOUNTING_NUM_FMT });
    setCell(r0, colIdxVehicle, { t: "n", v: vehicle, z: ACCOUNTING_NUM_FMT });
    setCell(r0, colIdxTotal, {
      t: "n",
      v: rowSum,
      f: `SUM(B${excelRowNum}:${lastAllowanceColLetter}${excelRowNum})`,
      z: ACCOUNTING_NUM_FMT,
    });

    const joinSerial = ymdToExcelSerial(item.joinDate);
    if (joinSerial !== null) {
      setCell(r0, colIdxJoin, { t: "n", v: joinSerial, z: "yyyy-mm-dd" });
    }
    const leaveSerial = ymdToExcelSerial(item.leaveDate);
    if (leaveSerial !== null) {
      setCell(r0, colIdxLeaveDate, { t: "n", v: leaveSerial, z: "yyyy-mm-dd" });
    }
  });

  const totRow0 = 2 + included.length;
  if (included.length > 0) {
    const firstDataRow = 3;
    const lastDataRow = 2 + included.length;
    setCell(totRow0, 0, { t: "s", v: "합계" });

    const setSumCell = (c0: number, val: number, omitIfZero = false) => {
      if (omitIfZero && val === 0) return;
      const colLet = XLSX.utils.encode_col(c0);
      setCell(totRow0, c0, {
        t: "n",
        v: val,
        f: `SUM(${colLet}${firstDataRow}:${colLet}${lastDataRow})`,
        z: ACCOUNTING_NUM_FMT,
      });
    };

    setSumCell(colIdxBase, colSumTotals.baseSalary);
    setSumCell(colIdxMeal, colSumTotals.mealAllowance);
    setSumCell(colIdxOt, colSumTotals.otPay);
    setSumCell(colIdxLeave, colSumTotals.annualLeaveAllowance, true);
    if (hasBonus) {
      setSumCell(colIdxBonus, colSumTotals.bonus, true);
    }
    setSumCell(colIdxExpense, colSumTotals.personalExpense);
    setSumCell(colIdxVehicle, colSumTotals.vehicleAllowance);
    setSumCell(colIdxTotal, colSumTotals.rowTotal);
  }

  let curNoteRow0 = totRow0 + 4; // 2609.xlsx 참고: 합계행(9) 아래 3행 공백 후 13행부터 시작
  for (const note of params.extraNotes || []) {
    const title = String(note.title || "").trim();
    const hasHeaders =
      Boolean(String(note.col1Header || "").trim()) ||
      Boolean(String(note.col2Header || "").trim());
    const hasValues =
      Boolean(String(note.col1Value || "").trim()) ||
      Boolean(String(note.col2Value || "").trim());
    const freeText = String(note.freeText || "").trim();

    if (!title && !hasHeaders && !hasValues && !freeText) continue;

    if (title) {
      setCell(curNoteRow0, 1, { t: "s", v: title });
    }
    if (note.kind === "UNUSED_LEAVE" || hasHeaders || hasValues) {
      const h1 = String(note.col1Header || "").trim();
      const h2 = String(note.col2Header || "").trim();
      const v1 = String(note.col1Value || "").trim();
      const v2 = String(note.col2Value || "").trim();

      if (h1) {
        setCell(
          curNoteRow0 + 1,
          1,
          /^\d{4}$/.test(h1) ? { t: "n", v: Number(h1) } : { t: "s", v: h1 }
        );
      }
      if (h2) {
        setCell(
          curNoteRow0 + 1,
          2,
          /^\d{4}$/.test(h2) ? { t: "n", v: Number(h2) } : { t: "s", v: h2 }
        );
      }
      if (v1) {
        setCell(curNoteRow0 + 2, 1, { t: "s", v: v1 });
      }
      if (v2) {
        setCell(curNoteRow0 + 2, 2, { t: "s", v: v2 });
      }
      curNoteRow0 += 4;
    } else if (freeText) {
      setCell(curNoteRow0 + 1, 1, { t: "s", v: freeText });
      curNoteRow0 += 3;
    } else {
      curNoteRow0 += 2;
    }
  }

  ws["!ref"] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: maxRowIdx, c: maxColIdx },
  });
  ws["!cols"] = [
    { wch: 11 },
    { wch: 13 },
    { wch: 11 },
    { wch: 14 },
    { wch: 13 },
    ...(hasBonus ? [{ wch: 13 }] : []),
    { wch: 13 },
    { wch: 13 },
    { wch: 15 },
    { wch: 13 },
    { wch: 13 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
  return wb;
}

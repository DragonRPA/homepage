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

// ── OOXML 셀/XML/ZIP 유틸리티 ──

function encodeCol(colIdx0: number): string {
  let n = colIdx0 + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function escapeXml(raw: string): string {
  return String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// 스타일 ID 매핑 (xl/styles.xml cellXfs 인덱스 일치)
const STYLE_DEFAULT = 0; // 테두리 없음, 기본 정렬
const STYLE_TBL_HEADER = 1; // 주 목록 헤더 (가는 실선, 배경 #EFECE6, 굵게, 가운데)
const STYLE_TBL_TEXT = 2; // 주 목록 이름/문자 (가는 실선, 가운데)
const STYLE_TBL_MONEY = 3; // 주 목록 금액 (가는 실선, 회계 서식)
const STYLE_TBL_DATE = 4; // 주 목록 일자 (가는 실선, yyyy-mm-dd, 가운데)
const STYLE_TBL_TOTAL_LABEL = 5; // 주 목록 합계 라벨/빈칸 (가는 실선, 배경 #F7F4EE, 굵게, 가운데)
const STYLE_TBL_TOTAL_MONEY = 6; // 주 목록 합계 금액 (가는 실선, 배경 #F7F4EE, 굵게, 회계 서식)
const STYLE_NOTE_TITLE = 7; // 부기 제목 (테두리 없음, 굵게, 왼쪽 정렬)
const STYLE_NOTE_BODY = 8; // 부기 본문 (테두리 없음, 왼쪽 정렬)

type CellSpec =
  | { kind: "blank"; style: number }
  | { kind: "string"; value: string; style: number }
  | { kind: "number"; value: number; style: number; formula?: string };

const CRC32_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipStore(entries: Array<{ name: string; content: string }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const sum = crc32(dataBytes);

    // Local file header (30 bytes + name)
    const lh = new Uint8Array(30 + nameBytes.length);
    const lhv = new DataView(lh.buffer);
    lhv.setUint32(0, 0x04034b50, true);
    lhv.setUint16(4, 20, true); // version needed
    lhv.setUint16(6, 0x0800, true); // UTF-8 flag
    lhv.setUint16(8, 0, true); // STORE (uncompressed)
    lhv.setUint16(10, 0, true); // mod time
    lhv.setUint16(12, 0x5421, true); // mod date
    lhv.setUint32(14, sum, true);
    lhv.setUint32(18, dataBytes.length, true);
    lhv.setUint32(22, dataBytes.length, true);
    lhv.setUint16(26, nameBytes.length, true);
    lhv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    // Central directory header (46 bytes + name)
    const ch = new Uint8Array(46 + nameBytes.length);
    const chv = new DataView(ch.buffer);
    chv.setUint32(0, 0x02014b50, true);
    chv.setUint16(4, 20, true); // version made by
    chv.setUint16(6, 20, true); // version needed
    chv.setUint16(8, 0x0800, true); // UTF-8 flag
    chv.setUint16(10, 0, true); // STORE
    chv.setUint16(12, 0, true);
    chv.setUint16(14, 0x5421, true);
    chv.setUint32(16, sum, true);
    chv.setUint32(20, dataBytes.length, true);
    chv.setUint32(24, dataBytes.length, true);
    chv.setUint16(28, nameBytes.length, true);
    chv.setUint16(30, 0, true);
    chv.setUint16(32, 0, true);
    chv.setUint16(34, 0, true);
    chv.setUint16(36, 0, true);
    chv.setUint32(38, 0, true);
    chv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);

    localParts.push(lh, dataBytes);
    centralParts.push(ch);
    offset += lh.length + dataBytes.length;
  }

  let cdSize = 0;
  for (const ch of centralParts) cdSize += ch.length;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + cdSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    out.set(p, pos);
    pos += p.length;
  }
  out.set(eocd, pos);
  return out;
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="yyyy-mm-dd"/>
    <numFmt numFmtId="165" formatCode="${escapeXml(ACCOUNTING_NUM_FMT)}"/>
  </numFmts>
  <fonts count="2">
    <font>
      <sz val="11"/>
      <color theme="1"/>
      <name val="맑은 고딕"/>
      <family val="3"/>
      <charset val="129"/>
    </font>
    <font>
      <b/>
      <sz val="11"/>
      <color theme="1"/>
      <name val="맑은 고딕"/>
      <family val="3"/>
      <charset val="129"/>
    </font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEFECE6"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF7F4EE"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color indexed="64"/></left>
      <right style="thin"><color indexed="64"/></right>
      <top style="thin"><color indexed="64"/></top>
      <bottom style="thin"><color indexed="64"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="9">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
    <xf numFmtId="165" fontId="1" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1">
      <alignment horizontal="left" vertical="center"/>
    </xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;
}

/**
 * 세무사 전달용 월별 급여 지급내역 엑셀(.xlsx) OOXML 바이트를 생성한다.
 * - 주된 목록(A2~합계행 전체): 모든 데이터·빈칸 셀에 가는 실선 테두리 적용
 * - 하단 부기 영역(13행 이하): 테두리 제거 + 가로 셀 병합 + 왼쪽 정렬 텍스트 적용
 */
export function buildPayrollSettlementXlsxBytes(params: {
  yearMonth: string;
  items: PayrollSettlementItem[];
  extraNotes: PayrollSettlementNoteBlock[];
}): Uint8Array {
  const included = (params.items || []).filter((it) => it.isIncluded !== false);
  const hasBonus = included.some((it) => Math.round(Number(it.bonus || 0)) > 0);

  const rows = new Map<number, Map<number, CellSpec>>();
  const merges: string[] = [];
  let maxRowIdx = 1; // 0-based (Row 2)
  let maxColIdx = hasBonus ? 10 : 9;

  const setCell = (r0: number, c0: number, cell: CellSpec) => {
    let rowMap = rows.get(r0);
    if (!rowMap) {
      rowMap = new Map<number, CellSpec>();
      rows.set(r0, rowMap);
    }
    rowMap.set(c0, cell);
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
    setCell(1, c0, { kind: "string", value: h, style: STYLE_TBL_HEADER });
  });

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

  const lastAllowanceColLetter = encodeCol(colIdxVehicle);
  const lastTableColLetter = encodeCol(colIdxLeaveDate);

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

    setCell(r0, 0, {
      kind: "string",
      value: String(item.name || "").trim() || "-",
      style: STYLE_TBL_TEXT,
    });

    const hw = Math.round(Number(item.hourlyWage || 0));
    setCell(r0, colIdxBase, {
      kind: "number",
      value: baseSal,
      style: STYLE_TBL_MONEY,
      formula: hw > 0 && baseSal === hw * 209 ? `${hw}*209` : undefined,
    });
    setCell(r0, colIdxMeal, { kind: "number", value: meal, style: STYLE_TBL_MONEY });
    setCell(r0, colIdxOt, { kind: "number", value: ot, style: STYLE_TBL_MONEY });

    if (leaveAllow > 0) {
      setCell(r0, colIdxLeave, { kind: "number", value: leaveAllow, style: STYLE_TBL_MONEY });
    } else {
      setCell(r0, colIdxLeave, { kind: "blank", style: STYLE_TBL_MONEY });
    }

    if (hasBonus) {
      if (bonusAmt > 0) {
        setCell(r0, colIdxBonus, { kind: "number", value: bonusAmt, style: STYLE_TBL_MONEY });
      } else {
        setCell(r0, colIdxBonus, { kind: "blank", style: STYLE_TBL_MONEY });
      }
    }

    setCell(r0, colIdxExpense, { kind: "number", value: expense, style: STYLE_TBL_MONEY });
    setCell(r0, colIdxVehicle, { kind: "number", value: vehicle, style: STYLE_TBL_MONEY });
    setCell(r0, colIdxTotal, {
      kind: "number",
      value: rowSum,
      style: STYLE_TBL_MONEY,
      formula: `SUM(B${excelRowNum}:${lastAllowanceColLetter}${excelRowNum})`,
    });

    const joinSerial = ymdToExcelSerial(item.joinDate);
    if (joinSerial !== null) {
      setCell(r0, colIdxJoin, { kind: "number", value: joinSerial, style: STYLE_TBL_DATE });
    } else {
      setCell(r0, colIdxJoin, { kind: "blank", style: STYLE_TBL_DATE });
    }

    const leaveSerial = ymdToExcelSerial(item.leaveDate);
    if (leaveSerial !== null) {
      setCell(r0, colIdxLeaveDate, { kind: "number", value: leaveSerial, style: STYLE_TBL_DATE });
    } else {
      setCell(r0, colIdxLeaveDate, { kind: "blank", style: STYLE_TBL_DATE });
    }
  });

  const totRow0 = 2 + included.length;
  if (included.length > 0) {
    const firstDataRow = 3;
    const lastDataRow = 2 + included.length;
    setCell(totRow0, 0, { kind: "string", value: "합계", style: STYLE_TBL_TOTAL_LABEL });

    const setSumCell = (c0: number, val: number, omitIfZero = false) => {
      if (omitIfZero && val === 0) {
        setCell(totRow0, c0, { kind: "blank", style: STYLE_TBL_TOTAL_MONEY });
        return;
      }
      const colLet = encodeCol(c0);
      setCell(totRow0, c0, {
        kind: "number",
        value: val,
        style: STYLE_TBL_TOTAL_MONEY,
        formula: `SUM(${colLet}${firstDataRow}:${colLet}${lastDataRow})`,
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
    setCell(totRow0, colIdxJoin, { kind: "blank", style: STYLE_TBL_TOTAL_LABEL });
    setCell(totRow0, colIdxLeaveDate, { kind: "blank", style: STYLE_TBL_TOTAL_LABEL });
  }

  // 하단 부기 영역: 테두리 없음 + 가로 셀 병합 + 왼쪽 정렬
  let curNoteRow0 = totRow0 + 4;
  for (const note of params.extraNotes || []) {
    const title = String(note.title || "").trim();
    const h1 = String(note.col1Header || "").trim();
    const h2 = String(note.col2Header || "").trim();
    const v1 = String(note.col1Value || "").trim();
    const v2 = String(note.col2Value || "").trim();
    const hasHeaders = Boolean(h1 || h2);
    const hasValues = Boolean(v1 || v2);
    const freeText = String(note.freeText || "").trim();

    if (!title && !hasHeaders && !hasValues && !freeText) continue;

    if (title) {
      const rExcel = curNoteRow0 + 1;
      setCell(curNoteRow0, 1, { kind: "string", value: title, style: STYLE_NOTE_TITLE });
      merges.push(`B${rExcel}:${lastTableColLetter}${rExcel}`);
    }

    if (note.kind === "UNUSED_LEAVE" || hasHeaders || hasValues) {
      const rHeader0 = curNoteRow0 + 1;
      const rHeaderExcel = rHeader0 + 1;
      if (h1 && h2) {
        setCell(rHeader0, 1, { kind: "string", value: h1, style: STYLE_NOTE_BODY });
        setCell(rHeader0, 2, { kind: "string", value: h2, style: STYLE_NOTE_BODY });
        merges.push(`C${rHeaderExcel}:${lastTableColLetter}${rHeaderExcel}`);
      } else if (h1) {
        setCell(rHeader0, 1, { kind: "string", value: h1, style: STYLE_NOTE_BODY });
        merges.push(`B${rHeaderExcel}:${lastTableColLetter}${rHeaderExcel}`);
      } else if (h2) {
        setCell(rHeader0, 2, { kind: "string", value: h2, style: STYLE_NOTE_BODY });
        merges.push(`C${rHeaderExcel}:${lastTableColLetter}${rHeaderExcel}`);
      }

      const rVal0 = curNoteRow0 + 2;
      const rValExcel = rVal0 + 1;
      if (v1 && v2) {
        setCell(rVal0, 1, { kind: "string", value: v1, style: STYLE_NOTE_BODY });
        setCell(rVal0, 2, { kind: "string", value: v2, style: STYLE_NOTE_BODY });
        merges.push(`C${rValExcel}:${lastTableColLetter}${rValExcel}`);
      } else if (v1) {
        setCell(rVal0, 1, { kind: "string", value: v1, style: STYLE_NOTE_BODY });
        merges.push(`B${rValExcel}:${lastTableColLetter}${rValExcel}`);
      } else if (v2) {
        setCell(rVal0, 2, { kind: "string", value: v2, style: STYLE_NOTE_BODY });
        merges.push(`C${rValExcel}:${lastTableColLetter}${rValExcel}`);
      }
      curNoteRow0 += 4;
    } else if (freeText) {
      const lines = freeText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);
      lines.forEach((line, i) => {
        const rLine0 = curNoteRow0 + 1 + i;
        const rLineExcel = rLine0 + 1;
        setCell(rLine0, 1, { kind: "string", value: line, style: STYLE_NOTE_BODY });
        merges.push(`B${rLineExcel}:${lastTableColLetter}${rLineExcel}`);
      });
      curNoteRow0 += Math.max(1, lines.length) + 2;
    } else {
      curNoteRow0 += 2;
    }
  }

  // Shared Strings 등록
  const sharedStrings: string[] = [];
  const sharedStringMap = new Map<string, number>();
  const internString = (text: string): number => {
    const existing = sharedStringMap.get(text);
    if (existing !== undefined) return existing;
    const idx = sharedStrings.length;
    sharedStrings.push(text);
    sharedStringMap.set(text, idx);
    return idx;
  };

  // 열 너비
  const colWidths = [
    12, // A: 이름
    14, // B: 기본급
    12, // C: 식대
    15, // D: 연장근무수당
    13, // E: 연차수당
    ...(hasBonus ? [13] : []), // 상여금
    13, // 개인경비
    13, // 차량유지비
    16, // 지급합계
    13, // 입사일
    13, // 퇴사일
  ];
  const colsXml = colWidths
    .map(
      (w, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`
    )
    .join("");

  // 행 XML 직렬화
  const sortedRowIndices = Array.from(rows.keys()).sort((a, b) => a - b);
  const sheetRowsXml: string[] = [];
  for (const r0 of sortedRowIndices) {
    const rExcel = r0 + 1;
    const rowMap = rows.get(r0)!;
    const sortedColIndices = Array.from(rowMap.keys()).sort((a, b) => a - b);
    const cellsXml: string[] = [];
    for (const c0 of sortedColIndices) {
      const ref = `${encodeCol(c0)}${rExcel}`;
      const spec = rowMap.get(c0)!;
      if (spec.kind === "blank") {
        cellsXml.push(`<c r="${ref}" s="${spec.style}"/>`);
      } else if (spec.kind === "string") {
        const sIdx = internString(spec.value);
        cellsXml.push(`<c r="${ref}" s="${spec.style}" t="s"><v>${sIdx}</v></c>`);
      } else {
        const formulaPart = spec.formula ? `<f>${escapeXml(spec.formula)}</f>` : "";
        cellsXml.push(
          `<c r="${ref}" s="${spec.style}">${formulaPart}<v>${spec.value}</v></c>`
        );
      }
    }
    const htAttr = r0 >= 1 && r0 <= totRow0 ? ' ht="20" customHeight="1"' : "";
    sheetRowsXml.push(`<row r="${rExcel}"${htAttr}>${cellsXml.join("")}</row>`);
  }

  const refEnd = `${encodeCol(maxColIdx)}${maxRowIdx + 1}`;
  const mergeXml =
    merges.length > 0
      ? `<mergeCells count="${merges.length}">${merges
          .map((m) => `<mergeCell ref="${m}"/>`)
          .join("")}</mergeCells>`
      : "";

  const sheet1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <dimension ref="A1:${refEnd}"/>
  <sheetViews>
    <sheetView workbookViewId="0"/>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  <cols>${colsXml}</cols>
  <sheetData>${sheetRowsXml.join("")}</sheetData>
  ${mergeXml}
</worksheet>`;

  const sharedStringsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedStrings.length}" uniqueCount="${sharedStrings.length}">
  ${sharedStrings
    .map((s) => {
      const preserve = /^\s|\s$/.test(s) ? ' xml:space="preserve"' : "";
      return `<si><t${preserve}>${escapeXml(s)}</t></si>`;
    })
    .join("")}
</sst>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Sheet1" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>`;

  return buildZipStore([
    { name: "[Content_Types].xml", content: contentTypesXml },
    { name: "_rels/.rels", content: rootRelsXml },
    { name: "xl/workbook.xml", content: workbookXml },
    { name: "xl/_rels/workbook.xml.rels", content: workbookRelsXml },
    { name: "xl/styles.xml", content: buildStylesXml() },
    { name: "xl/sharedStrings.xml", content: sharedStringsXml },
    { name: "xl/worksheets/sheet1.xml", content: sheet1Xml },
  ]);
}

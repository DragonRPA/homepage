/**
 * /hr 회계연도 기준 전 임직원 연차 일괄 업데이트 엑셀 양식 다운로드·업로드 파싱 유틸리티
 * - xlsx 라이브러리는 실행 시점에 동적 로드한다.
 */

import type { HrEmployeeCard } from "./hrStandaloneTypes";

function calcFiscalReferenceLeave(hireDate: string, targetYear: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((hireDate || "").trim());
  if (!m) return "";
  const hy = Number(m[1]);
  const hm = Number(m[2]);
  const hd = Number(m[3]);
  if (!Number.isFinite(hy) || hy >= targetYear) return "신규(월차)";
  const years = targetYear - hy;
  if (years === 1) {
    if (hm === 1 && hd === 1) return "15";
    const startMs = Date.UTC(hy, hm - 1, hd);
    const endMs = Date.UTC(hy, 11, 31);
    const workedDays = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);
    const proRata = Math.round(((workedDays / 365) * 15) * 2) / 2;
    return String(Math.max(0.5, Math.min(15, proRata)));
  }
  const legal = Math.min(25, 15 + Math.floor((years - 1) / 2));
  return String(legal);
}

function calcTenureLabel(hireDate: string, targetYear: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((hireDate || "").trim());
  if (!m) return "-";
  const hy = Number(m[1]);
  const diff = targetYear - hy;
  if (diff <= 0) return "1년미만";
  return `${diff}년차`;
}

export async function downloadAnnualLeaveTemplateXlsx(params: {
  targetYear: number;
  employees: HrEmployeeCard[];
  companyLabel?: string;
}): Promise<number> {
  const XLSX = await import("xlsx");
  const active = params.employees
    .filter((e) => e.employmentStatus !== "RESIGNED")
    .sort((a, b) => {
      const c = (a.companyName || "").localeCompare(b.companyName || "", "ko");
      if (c !== 0) return c;
      const d = (a.departmentName || "").localeCompare(b.departmentName || "", "ko");
      if (d !== 0) return d;
      return (a.employeeNo || "").localeCompare(b.employeeNo || "", "ko");
    });

  const rows = active.map((e) => {
    const hireYear = /^\d{4}/.test(e.hireDate || "") ? e.hireDate.slice(0, 4) : "";
    return {
      사번: e.employeeNo,
      회사: e.companyName || "-",
      부서: e.departmentName || "-",
      성명: e.name,
      직급: e.positionName || "-",
      입사일: e.hireDate || "-",
      입사연도: hireYear,
      [`근속(${params.targetYear}년)`]: calcTenureLabel(e.hireDate, params.targetYear),
      법정참고연차: calcFiscalReferenceLeave(e.hireDate, params.targetYear),
      현재부여연차: e.annualLeaveGranted,
      부여연차: "",
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [
    { wch: 14 },
    { wch: 16 },
    { wch: 18 },
    { wch: 12 },
    { wch: 12 },
    { wch: 13 },
    { wch: 10 },
    { wch: 12 },
    { wch: 13 },
    { wch: 13 },
    { wch: 13 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `${params.targetYear}년_연차업데이트`);
  const suffix = params.companyLabel ? `_${params.companyLabel.replace(/[\\/:*?"<>|]+/g, "_")}` : "";
  XLSX.writeFile(wb, `연차_일괄업데이트_양식_${params.targetYear}${suffix}.xlsx`);
  return rows.length;
}

export interface ParsedAnnualLeaveUpdateRow {
  employeeNo: string;
  companyName: string;
  departmentName: string;
  name: string;
  hireYear: string;
  prevDays: number;
  nextDays: number;
}

export interface ParsedAnnualLeaveUploadResult {
  updates: ParsedAnnualLeaveUpdateRow[];
  skippedBlank: number;
  unmatched: string[];
  invalid: string[];
}

function normalizeHeader(h: string): string {
  return h.replace(/\s+/g, "").toLowerCase();
}

function pickCell(row: Record<string, unknown>, aliases: string[]): unknown {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const norm = normalizeHeader(alias);
    const found = keys.find((k) => normalizeHeader(k) === norm);
    if (found !== undefined) return row[found];
  }
  return undefined;
}

export async function parseAnnualLeaveUploadXlsx(
  file: File,
  employees: HrEmployeeCard[]
): Promise<ParsedAnnualLeaveUploadResult> {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith(".xlsx") && !lower.endsWith(".xls")) {
    throw new Error("엑셀 파일(.xlsx, .xls)만 업로드할 수 있습니다.");
  }

  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: "array" });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error("엑셀 파일에 시트가 없습니다.");
  }
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], {
    defval: "",
  });
  if (rawRows.length === 0) {
    throw new Error("엑셀 시트에 임직원 데이터가 없습니다.");
  }

  const empByNo = new Map<string, HrEmployeeCard>();
  for (const e of employees) {
    empByNo.set(e.employeeNo.trim(), e);
  }

  const updates: ParsedAnnualLeaveUpdateRow[] = [];
  const seenEmpNos = new Set<string>();
  let skippedBlank = 0;
  const unmatched: string[] = [];
  const invalid: string[] = [];

  for (let i = 0; i < rawRows.length; i += 1) {
    const r = rawRows[i];
    const empNo = String(pickCell(r, ["사번", "employeeNo", "employee_no"]) ?? "").trim();
    if (!empNo) continue;

    const rawNext = pickCell(r, [
      "부여연차",
      "변경부여연차",
      "신규부여연차",
      "연차일수",
      "annualLeaveGranted",
    ]);
    const rawStr = String(rawNext ?? "").trim();
    if (!rawStr) {
      skippedBlank += 1;
      continue;
    }

    const emp = empByNo.get(empNo);
    if (!emp) {
      unmatched.push(empNo);
      continue;
    }

    const parsedNum = Number(rawStr.replace(/일$/g, "").trim());
    if (!Number.isFinite(parsedNum) || parsedNum < 0 || parsedNum > 50) {
      invalid.push(`${empNo}(${emp.name}): ${rawStr}`);
      continue;
    }

    if (seenEmpNos.has(empNo)) continue;
    seenEmpNos.add(empNo);

    const nextDays = Math.round(parsedNum * 10) / 10;
    const hireYear = /^\d{4}/.test(emp.hireDate || "") ? emp.hireDate.slice(0, 4) : "-";

    updates.push({
      employeeNo: emp.employeeNo,
      companyName: emp.companyName || "-",
      departmentName: emp.departmentName || "-",
      name: emp.name,
      hireYear,
      prevDays: emp.annualLeaveGranted,
      nextDays,
    });
  }

  return { updates, skippedBlank, unmatched, invalid };
}

/**
 * /hr 규정 엑셀 내보내기·양식 내려받기·업로드 파싱 유틸리티
 * - xlsx 라이브러리는 실행 시점에 동적 로드하여 초기 번들을 유지한다.
 * - 내보내기 시 행키(rowKey)를 포함하여 개정 엑셀 재업로드 시 신구조문 1:1 대조를 보장한다.
 */

import { newClauseRowKey } from "./hrRegulationDomain";
import type { HrRegulationClause } from "./hrRegulationTypes";

const CIRCLED_NUMBERS = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";

function parseArticleCell(
  rawArticle: unknown,
  rawSub: unknown
): { articleNo: number; articleSub: number; hasValue: boolean } {
  const s = String(rawArticle ?? "").trim();
  const subRaw = String(rawSub ?? "").trim();
  const parsedSub = subRaw ? Math.max(0, Math.round(Number(subRaw.replace(/[^\d]/g, "")))) : 0;

  if (!s) {
    return { articleNo: 0, articleSub: Number.isFinite(parsedSub) ? parsedSub : 0, hasValue: false };
  }

  // 예: "제20조의1", "20조의2", "20-1"
  const subMatch = /^제?\s*(\d+)\s*(?:조\s*의\s*|-)\s*(\d+)/.exec(s);
  if (subMatch) {
    return {
      articleNo: Number(subMatch[1]),
      articleSub: subRaw ? parsedSub : Number(subMatch[2]),
      hasValue: true,
    };
  }

  const numMatch = /(\d+)/.exec(s);
  if (numMatch) {
    return {
      articleNo: Number(numMatch[1]),
      articleSub: Number.isFinite(parsedSub) ? parsedSub : 0,
      hasValue: true,
    };
  }

  return { articleNo: 0, articleSub: 0, hasValue: false };
}

function parseParagraphCell(raw: unknown): number {
  const s = String(raw ?? "").trim();
  if (!s || s === "-" || s === "0") return 0;
  const circledIdx = CIRCLED_NUMBERS.indexOf(s[0]);
  if (circledIdx >= 0) return circledIdx + 1;
  const m = /(\d+)/.exec(s);
  if (!m) return 0;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
}

function parseDateCell(raw: unknown): string {
  if (raw === null || raw === undefined || raw === "") return "";
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 20000 && raw < 80000) {
    // Excel serial date (1900 epoch)
    const utcMs = Math.round((raw - 25569) * 86400 * 1000);
    const d = new Date(utcMs);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  const s = String(raw).trim();
  const m = /^(\d{4})[-./년\s]+(\d{1,2})[-./월\s]+(\d{1,2})/.exec(s);
  if (m) {
    return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  }
  return "";
}

function parseDeletedCell(raw: unknown): boolean {
  const s = String(raw ?? "").trim().toUpperCase();
  return s === "Y" || s === "YES" || s === "TRUE" || s === "1" || s === "삭제";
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

export async function exportRegulationClausesToXlsx(params: {
  fileName: string;
  clauses: HrRegulationClause[];
  includeDeleted?: boolean;
}): Promise<void> {
  const XLSX = await import("xlsx");
  const list = params.includeDeleted
    ? params.clauses
    : params.clauses.filter((c) => !c.isDeleted);

  const rows = list.map((c) => ({
    행키: c.rowKey,
    장: c.chapter,
    조: c.articleNo,
    조의: c.articleSub,
    명칭: c.articleTitle,
    항: c.paragraphNo,
    내용: c.content,
    시행일: c.effectiveDate,
    삭제여부: c.isDeleted ? "Y" : "N",
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [
    { wch: 16 },
    { wch: 24 },
    { wch: 8 },
    { wch: 8 },
    { wch: 22 },
    { wch: 8 },
    { wch: 64 },
    { wch: 14 },
    { wch: 10 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "규정조문");
  const safeName = params.fileName.replace(/[\\/:*?"<>|]+/g, "_");
  XLSX.writeFile(wb, safeName.endsWith(".xlsx") ? safeName : `${safeName}.xlsx`);
}

export async function downloadRegulationTemplateXlsx(): Promise<void> {
  const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await exportRegulationClausesToXlsx({
    fileName: "규정_업로드_양식.xlsx",
    includeDeleted: true,
    clauses: [
      {
        rowKey: "",
        sortOrder: 0,
        chapter: "제1장 총칙",
        articleNo: 1,
        articleSub: 0,
        articleTitle: "목적",
        paragraphNo: 0,
        content: "이 규정은 회사의 운영 기준을 정함을 목적으로 한다.",
        effectiveDate: today,
        isDeleted: false,
      },
      {
        rowKey: "",
        sortOrder: 1,
        chapter: "제1장 총칙",
        articleNo: 2,
        articleSub: 0,
        articleTitle: "적용범위",
        paragraphNo: 1,
        content: "이 규정은 전 임직원에게 적용한다.",
        effectiveDate: today,
        isDeleted: false,
      },
      {
        rowKey: "",
        sortOrder: 2,
        chapter: "제1장 총칙",
        articleNo: 2,
        articleSub: 0,
        articleTitle: "적용범위",
        paragraphNo: 2,
        content: "별도 정함이 없는 사항은 관계 법령에 따른다.",
        effectiveDate: today,
        isDeleted: false,
      },
    ],
  });
}

export interface ParsedRegulationExcelResult {
  clauses: HrRegulationClause[];
  summary: {
    total: number;
    matched: number;
    added: number;
    deleted: number;
  };
}

export async function parseRegulationXlsxFile(
  file: File,
  existingClauses: HrRegulationClause[] = []
): Promise<ParsedRegulationExcelResult> {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith(".xlsx") && !lower.endsWith(".xls")) {
    throw new Error("엑셀 파일(.xlsx, .xls)만 업로드할 수 있습니다.");
  }

  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: "array" });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    throw new Error("엑셀 파일에 시트가 없습니다.");
  }
  const sheet = wb.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });
  if (rawRows.length === 0) {
    throw new Error("엑셀 시트에 조문 데이터가 없습니다.");
  }

  const existingByKey = new Map<string, HrRegulationClause>();
  const existingByCoords = new Map<string, HrRegulationClause[]>();
  for (const c of existingClauses) {
    existingByKey.set(c.rowKey, c);
    const coord = `${c.articleNo}:${c.articleSub}:${c.paragraphNo}`;
    const arr = existingByCoords.get(coord) ?? [];
    arr.push(c);
    existingByCoords.set(coord, arr);
  }
  const usedKeys = new Set<string>();

  const clauses: HrRegulationClause[] = [];
  let lastChapter = "";
  let lastArticleNo = 0;
  let lastArticleSub = 0;
  let lastArticleTitle = "";
  let matchedCount = 0;
  let addedCount = 0;
  let deletedCount = 0;

  for (let i = 0; i < rawRows.length; i += 1) {
    const r = rawRows[i];
    const rawChapter = String(pickCell(r, ["장", "chapter", "장절"]) ?? "").trim();
    const rawArticle = pickCell(r, ["조", "조번호", "articleNo", "article_no"]);
    const rawSub = pickCell(r, ["조의", "조가지번호", "articleSub", "article_sub"]);
    const rawTitle = String(
      pickCell(r, ["명칭", "조명칭", "제목", "articleTitle", "article_title"]) ?? ""
    ).trim();
    const rawPara = pickCell(r, ["항", "항번호", "paragraphNo", "paragraph_no"]);
    const content = String(
      pickCell(r, ["내용", "조문내용", "본문", "content"]) ?? ""
    ).trim();
    const rawEff = pickCell(r, ["시행일", "effectiveDate", "effective_date"]);
    const rawDel = pickCell(r, ["삭제여부", "삭제", "isDeleted", "is_deleted"]);
    const rawKey = String(pickCell(r, ["행키", "rowKey", "row_key"]) ?? "").trim();

    const parsedArt = parseArticleCell(rawArticle, rawSub);
    const hasAnyData = Boolean(rawChapter || parsedArt.hasValue || rawTitle || content);
    if (!hasAnyData) continue;

    const chapter = rawChapter || lastChapter;
    const articleNo = parsedArt.hasValue ? parsedArt.articleNo : lastArticleNo;
    const articleSub = parsedArt.hasValue ? parsedArt.articleSub : lastArticleSub;
    const articleTitle =
      rawTitle ||
      (articleNo === lastArticleNo && articleSub === lastArticleSub ? lastArticleTitle : "");
    const paragraphNo = parseParagraphCell(rawPara);
    const effectiveDate = parseDateCell(rawEff);
    const isDeleted = parseDeletedCell(rawDel);

    lastChapter = chapter;
    lastArticleNo = articleNo;
    lastArticleSub = articleSub;
    lastArticleTitle = articleTitle;

    let rowKey = "";
    if (rawKey && existingByKey.has(rawKey) && !usedKeys.has(rawKey)) {
      rowKey = rawKey;
      matchedCount += 1;
    } else if (!rawKey && existingClauses.length > 0) {
      const coord = `${articleNo}:${articleSub}:${paragraphNo}`;
      const candidates = existingByCoords.get(coord) ?? [];
      const unused = candidates.find((c) => !usedKeys.has(c.rowKey));
      if (unused) {
        rowKey = unused.rowKey;
        matchedCount += 1;
      }
    }

    if (!rowKey) {
      rowKey = rawKey && !usedKeys.has(rawKey) ? rawKey : newClauseRowKey();
      addedCount += 1;
    }
    usedKeys.add(rowKey);

    if (isDeleted) deletedCount += 1;

    clauses.push({
      rowKey,
      sortOrder: clauses.length,
      chapter: chapter.slice(0, 200),
      articleNo,
      articleSub,
      articleTitle: articleTitle.slice(0, 200),
      paragraphNo,
      content,
      effectiveDate,
      isDeleted,
    });
  }

  if (clauses.length === 0) {
    throw new Error("유효한 조문 행을 찾을 수 없습니다. 열 제목(장, 조, 조의, 명칭, 항, 내용)을 확인하십시오.");
  }

  return {
    clauses,
    summary: {
      total: clauses.length,
      matched: matchedCount,
      added: addedCount,
      deleted: deletedCount,
    },
  };
}

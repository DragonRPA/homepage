/**
 * /hr 규정 관리 도메인 순수 함수 (클라이언트·서버 공용)
 * - 조문 라벨, 신구 조문 대조(diff), 단어 단위 변경 표시, 개정 편집 번호 조작, HTML 블록 생성
 */
import type {
  HrClauseChangeStatus,
  HrClauseDiffItem,
  HrClauseDiffResult,
  HrRegulationClause,
  HrRegulationDetail,
} from "./hrRegulationTypes";
import { HR_CLAUSE_CHANGE_LABELS } from "./hrRegulationTypes";

const CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";

export function formatParagraphMark(no: number): string {
  if (no <= 0) return "";
  return no <= CIRCLED.length ? CIRCLED[no - 1] : `(${no})`;
}

export function formatArticleLabel(c: {
  articleNo: number;
  articleSub: number;
}): string {
  return `제${c.articleNo}조${c.articleSub > 0 ? `의${c.articleSub}` : ""}`;
}

export function formatArticleHeading(c: {
  articleNo: number;
  articleSub: number;
  articleTitle: string;
}): string {
  return `${formatArticleLabel(c)}${c.articleTitle ? `(${c.articleTitle})` : ""}`;
}

export function regulationPartOf(chapter: string): string {
  return chapter.startsWith("부칙") ? chapter : "본칙";
}

export function newClauseRowKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "").slice(0, 24);
  }
  return `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ───────────── 조 단위 묶음 ───────────── */

export interface HrArticleGroup {
  key: string;
  chapter: string;
  articleNo: number;
  articleSub: number;
  articleTitle: string;
  rows: HrRegulationClause[];
}

export function groupByArticle(clauses: HrRegulationClause[]): HrArticleGroup[] {
  const groups: HrArticleGroup[] = [];
  for (const c of clauses) {
    const last = groups[groups.length - 1];
    if (
      last &&
      last.chapter === c.chapter &&
      last.articleNo === c.articleNo &&
      last.articleSub === c.articleSub
    ) {
      last.rows.push(c);
    } else {
      groups.push({
        key: c.rowKey,
        chapter: c.chapter,
        articleNo: c.articleNo,
        articleSub: c.articleSub,
        articleTitle: c.articleTitle,
        rows: [c],
      });
    }
  }
  return groups;
}

/* ───────────── 신구 조문 대조 ───────────── */

function diffKinds(o: HrRegulationClause, n: HrRegulationClause): string[] {
  const kinds: string[] = [];
  if (
    o.articleNo !== n.articleNo ||
    o.articleSub !== n.articleSub ||
    o.paragraphNo !== n.paragraphNo
  ) {
    kinds.push("번호");
  }
  if (o.articleTitle !== n.articleTitle) kinds.push("명칭");
  if (o.content !== n.content) kinds.push("내용");
  if (o.chapter !== n.chapter) kinds.push("장");
  if (o.isDeleted !== n.isDeleted) kinds.push(n.isDeleted ? "삭제" : "복원");
  return kinds;
}

export function diffClauses(
  oldRows: HrRegulationClause[],
  newRows: HrRegulationClause[]
): HrClauseDiffResult {
  const oldByKey: Record<string, HrRegulationClause> = {};
  for (const o of oldRows) oldByKey[o.rowKey] = o;
  const seen = new Set<string>();
  const items: HrClauseDiffItem[] = [];
  const statusByKey: Record<string, HrClauseChangeStatus> = {};
  const counts = { added: 0, modified: 0, deleted: 0, same: 0 };

  for (const n of newRows) {
    seen.add(n.rowKey);
    const o = oldByKey[n.rowKey];
    if (!o) {
      if (n.isDeleted) continue;
      statusByKey[n.rowKey] = "ADDED";
      counts.added += 1;
      items.push({ rowKey: n.rowKey, status: "ADDED", oldRow: null, newRow: n, kinds: ["신설"] });
      continue;
    }
    const kinds = diffKinds(o, n);
    if (kinds.length === 0) {
      statusByKey[n.rowKey] = "SAME";
      counts.same += 1;
      items.push({ rowKey: n.rowKey, status: "SAME", oldRow: o, newRow: n, kinds });
      continue;
    }
    if (!o.isDeleted && n.isDeleted) {
      statusByKey[n.rowKey] = "DELETED";
      counts.deleted += 1;
      items.push({ rowKey: n.rowKey, status: "DELETED", oldRow: o, newRow: n, kinds });
    } else {
      statusByKey[n.rowKey] = "MODIFIED";
      counts.modified += 1;
      items.push({ rowKey: n.rowKey, status: "MODIFIED", oldRow: o, newRow: n, kinds });
    }
  }
  for (const o of oldRows) {
    if (seen.has(o.rowKey)) continue;
    statusByKey[o.rowKey] = "DELETED";
    counts.deleted += 1;
    items.push({ rowKey: o.rowKey, status: "DELETED", oldRow: o, newRow: null, kinds: ["삭제"] });
  }
  return { items, statusByKey, oldByKey, counts };
}

/* ───────────── 단어 단위 변경 표시 ───────────── */

export interface HrDiffPart {
  text: string;
  changed: boolean;
}

function mergeParts(parts: HrDiffPart[]): HrDiffPart[] {
  const out: HrDiffPart[] = [];
  for (const p of parts) {
    if (!p.text) continue;
    const last = out[out.length - 1];
    if (last && last.changed === p.changed) last.text += p.text;
    else out.push({ ...p });
  }
  return out;
}

export function wordDiff(
  a: string,
  b: string
): { left: HrDiffPart[]; right: HrDiffPart[] } {
  const ta = a.match(/\s+|[^\s]+/g) || [];
  const tb = b.match(/\s+|[^\s]+/g) || [];
  const n = ta.length;
  const m = tb.length;
  if (n * m > 4_000_000) {
    return {
      left: [{ text: a, changed: a !== b }],
      right: [{ text: b, changed: a !== b }],
    };
  }
  const w = m + 1;
  const dp = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * w + j] =
        ta[i] === tb[j]
          ? dp[(i + 1) * w + j + 1] + 1
          : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    }
  }
  const left: HrDiffPart[] = [];
  const right: HrDiffPart[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (ta[i] === tb[j]) {
      left.push({ text: ta[i], changed: false });
      right.push({ text: tb[j], changed: false });
      i++;
      j++;
    } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) {
      left.push({ text: ta[i], changed: true });
      i++;
    } else {
      right.push({ text: tb[j], changed: true });
      j++;
    }
  }
  while (i < n) left.push({ text: ta[i++], changed: true });
  while (j < m) right.push({ text: tb[j++], changed: true });
  return { left: mergeParts(left), right: mergeParts(right) };
}

/* ───────────── 키워드 ───────────── */

export function splitKeywords(q: string): string[] {
  return q
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 5);
}

export function splitByKeywords(
  text: string,
  keywords: string[]
): Array<{ text: string; hit: boolean }> {
  if (keywords.length === 0 || !text) return [{ text, hit: false }];
  const escaped = keywords.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(${escaped.join("|")})`, "gi");
  const out: Array<{ text: string; hit: boolean }> = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), hit: false });
    out.push({ text: m[0], hit: true });
    last = m.index + m[0].length;
    if (m[0].length === 0) re.lastIndex++;
  }
  if (last < text.length) out.push({ text: text.slice(last), hit: false });
  return out;
}

/* ───────────── 개정 편집 조작 ───────────── */

function articleRange(rows: HrRegulationClause[], idx: number): [number, number] {
  const base = rows[idx];
  let s = idx;
  let e = idx;
  while (
    s > 0 &&
    rows[s - 1].chapter === base.chapter &&
    rows[s - 1].articleNo === base.articleNo &&
    rows[s - 1].articleSub === base.articleSub
  ) {
    s--;
  }
  while (
    e < rows.length - 1 &&
    rows[e + 1].chapter === base.chapter &&
    rows[e + 1].articleNo === base.articleNo &&
    rows[e + 1].articleSub === base.articleSub
  ) {
    e++;
  }
  return [s, e];
}

function blankClause(
  base: Pick<HrRegulationClause, "chapter" | "effectiveDate">,
  patch: Partial<HrRegulationClause>
): HrRegulationClause {
  return {
    rowKey: newClauseRowKey(),
    sortOrder: 0,
    chapter: base.chapter,
    articleNo: 1,
    articleSub: 0,
    articleTitle: "",
    paragraphNo: 0,
    content: "",
    effectiveDate: "",
    isDeleted: false,
    ...patch,
  };
}

export function patchClauseRow(
  rows: HrRegulationClause[],
  rowKey: string,
  patch: Partial<HrRegulationClause>
): HrRegulationClause[] {
  return rows.map((r) => (r.rowKey === rowKey ? { ...r, ...patch } : r));
}

/** 조 번호·의·명칭·장 변경은 같은 조의 모든 항에 일괄 적용한다. */
export function patchArticleOfRow(
  rows: HrRegulationClause[],
  rowKey: string,
  patch: Partial<Pick<HrRegulationClause, "articleNo" | "articleSub" | "articleTitle" | "chapter">>
): HrRegulationClause[] {
  const idx = rows.findIndex((r) => r.rowKey === rowKey);
  if (idx < 0) return rows;
  const [s, e] = articleRange(rows, idx);
  return rows.map((r, i) => (i >= s && i <= e ? { ...r, ...patch } : r));
}

export function toggleDeleteArticle(
  rows: HrRegulationClause[],
  rowKey: string,
  oldKeys: Set<string>
): HrRegulationClause[] {
  const idx = rows.findIndex((r) => r.rowKey === rowKey);
  if (idx < 0) return rows;
  const [s, e] = articleRange(rows, idx);
  const slice = rows.slice(s, e + 1);
  const allDeleted = slice.every((r) => r.isDeleted);
  if (!allDeleted) {
    const keep = rows.filter((r, i) => !(i >= s && i <= e && !oldKeys.has(r.rowKey)));
    return keep.map((r) =>
      slice.some((x) => x.rowKey === r.rowKey) ? { ...r, isDeleted: true } : r
    );
  }
  return rows.map((r, i) => (i >= s && i <= e ? { ...r, isDeleted: false } : r));
}

export function toggleDeleteParagraph(
  rows: HrRegulationClause[],
  rowKey: string,
  oldKeys: Set<string>
): HrRegulationClause[] {
  const row = rows.find((r) => r.rowKey === rowKey);
  if (!row) return rows;
  if (!oldKeys.has(rowKey)) return rows.filter((r) => r.rowKey !== rowKey);
  return rows.map((r) => (r.rowKey === rowKey ? { ...r, isDeleted: !r.isDeleted } : r));
}

/** 같은 조 안에서 현재 항 뒤에 새 항을 넣고 뒤쪽 항 번호를 1씩 민다. */
export function addParagraphAfter(
  rows: HrRegulationClause[],
  rowKey: string
): HrRegulationClause[] {
  const idx = rows.findIndex((r) => r.rowKey === rowKey);
  if (idx < 0) return rows;
  const [s, e] = articleRange(rows, idx);
  const base = rows[idx];
  const next = rows.slice();
  let newNo = base.paragraphNo + 1;
  if (base.paragraphNo === 0) {
    next[idx] = { ...base, paragraphNo: 1 };
    newNo = 2;
  }
  for (let i = idx + 1; i <= e; i++) {
    if (next[i].paragraphNo >= newNo) {
      next[i] = { ...next[i], paragraphNo: next[i].paragraphNo + 1 };
    }
  }
  const row = blankClause(base, {
    chapter: base.chapter,
    articleNo: base.articleNo,
    articleSub: base.articleSub,
    articleTitle: base.articleTitle,
    paragraphNo: newNo,
  });
  next.splice(idx + 1, 0, row);
  void s;
  return next;
}

/** 현재 조 뒤에 새 조를 넣고 같은 구분(본칙·부칙)의 뒤쪽 조 번호를 1씩 민다. */
export function addArticleAfter(
  rows: HrRegulationClause[],
  rowKey: string
): HrRegulationClause[] {
  const idx = rows.findIndex((r) => r.rowKey === rowKey);
  if (idx < 0) return rows;
  const [, e] = articleRange(rows, idx);
  const base = rows[idx];
  const part = regulationPartOf(base.chapter);
  const newNo = base.articleNo + 1;
  const next = rows.map((r, i) => {
    if (i > e && regulationPartOf(r.chapter) === part && r.articleNo >= newNo) {
      return { ...r, articleNo: r.articleNo + 1 };
    }
    return r;
  });
  const row = blankClause(base, {
    chapter: base.chapter,
    articleNo: newNo,
    articleSub: 0,
    articleTitle: "",
    paragraphNo: 0,
  });
  next.splice(e + 1, 0, row);
  return next;
}

/** 현재 조 뒤에 `조의N`을 추가한다(번호 이동 없음). */
export function addSubArticleAfter(
  rows: HrRegulationClause[],
  rowKey: string
): HrRegulationClause[] {
  const idx = rows.findIndex((r) => r.rowKey === rowKey);
  if (idx < 0) return rows;
  const [, e] = articleRange(rows, idx);
  const base = rows[idx];
  let maxSub = 0;
  for (const r of rows) {
    if (
      regulationPartOf(r.chapter) === regulationPartOf(base.chapter) &&
      r.articleNo === base.articleNo
    ) {
      maxSub = Math.max(maxSub, r.articleSub);
    }
  }
  const next = rows.slice();
  next.splice(
    e + 1,
    0,
    blankClause(base, {
      chapter: base.chapter,
      articleNo: base.articleNo,
      articleSub: maxSub + 1,
      articleTitle: "",
      paragraphNo: 0,
    })
  );
  return next;
}

/** 현재 조 뒤쪽 모든 조의 번호를 delta 만큼 이동한다(같은 구분 안에서만). */
export function shiftFollowingArticles(
  rows: HrRegulationClause[],
  rowKey: string,
  delta: number
): HrRegulationClause[] {
  const idx = rows.findIndex((r) => r.rowKey === rowKey);
  if (idx < 0) return rows;
  const [, e] = articleRange(rows, idx);
  const part = regulationPartOf(rows[idx].chapter);
  return rows.map((r, i) =>
    i > e && regulationPartOf(r.chapter) === part
      ? { ...r, articleNo: Math.max(1, r.articleNo + delta) }
      : r
  );
}

/** 조 안의 항 번호를 1부터 순서대로 다시 매긴다(항이 1개뿐이면 0). */
export function renumberParagraphsOfArticle(
  rows: HrRegulationClause[],
  rowKey: string
): HrRegulationClause[] {
  const idx = rows.findIndex((r) => r.rowKey === rowKey);
  if (idx < 0) return rows;
  const [s, e] = articleRange(rows, idx);
  const count = e - s + 1;
  return rows.map((r, i) =>
    i >= s && i <= e ? { ...r, paragraphNo: count === 1 ? 0 : i - s + 1 } : r
  );
}

/* ───────────── HTML 블록 (출력·PDF) ───────────── */

export const HR_REGULATION_PRINT_CSS = `
.rg-root{font-family:'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',sans-serif;color:#111;font-size:12px;line-height:1.65;background:#fff}
.rg-root *{box-sizing:border-box}
.rg-title{font-size:20px;font-weight:700;text-align:center;margin:0 0 4px}
.rg-meta{font-size:11px;text-align:center;color:#444;margin:0 0 14px;padding-bottom:8px;border-bottom:2px solid #111}
.rg-chap{font-size:14px;font-weight:700;text-align:center;margin:14px 0 8px}
.rg-art{margin:0 0 9px}
.rg-at{font-weight:700}
.rg-ap{padding-left:14px;text-indent:-14px;white-space:pre-wrap;word-break:keep-all}
.rg-ap.rg-p0{padding-left:0;text-indent:0}
.rg-del{color:#777;text-decoration:line-through}
.rg-tag{font-size:10px;border:1px solid #777;padding:0 3px;margin-left:4px}
.rg-cmp-h{display:grid;grid-template-columns:70px 1fr 1fr;border:1px solid #111;background:#eee;font-weight:700;text-align:center}
.rg-cmp-h div{padding:5px;border-right:1px solid #111}
.rg-cmp-h div:last-child{border-right:0}
.rg-cr{display:grid;grid-template-columns:70px 1fr 1fr;border:1px solid #111;border-top:0;margin:0}
.rg-cr>div{padding:6px;border-right:1px solid #111;white-space:pre-wrap;word-break:keep-all}
.rg-cr>div:last-child{border-right:0}
.rg-cr .rg-k{text-align:center;font-weight:700}
.rg-ins{background:#b7e1c1}
.rg-rem{background:#f5b5bb;text-decoration:line-through}
.rg-s-ADDED>.rg-n{background:#e6f4ea}
.rg-s-MODIFIED>.rg-n,.rg-s-MODIFIED>.rg-o{background:#fff4cc}
.rg-s-DELETED>.rg-o{background:#fde7e9}
.rg-foot{font-size:10px;color:#555;text-align:center}
`;

function paragraphHtml(c: HrRegulationClause): string {
  const mark = formatParagraphMark(c.paragraphNo);
  const text = escapeHtml(c.content);
  const cls = `rg-ap${c.paragraphNo === 0 ? " rg-p0" : ""}${c.isDeleted ? " rg-del" : ""}`;
  const tag = c.isDeleted ? `<span class="rg-tag">삭제</span>` : "";
  return `<div class="${cls}">${mark ? `${mark} ` : ""}${text}${tag}</div>`;
}

export function buildRegulationHeaderHtml(detail: HrRegulationDetail): string {
  const { regulation, version } = detail;
  const company = regulation.companyName ? `${escapeHtml(regulation.companyName)} ` : "";
  return `<div class="rg-title">${company}${escapeHtml(regulation.name)}</div>
<div class="rg-meta">${escapeHtml(regulation.category)} · ${version.versionNo}차 · 시행일 ${escapeHtml(version.effectiveDate || "-")}</div>`;
}

export function buildRegulationBlocks(
  detail: HrRegulationDetail,
  showDeleted: boolean
): string[] {
  const blocks: string[] = [];
  let lastChapter = "";
  for (const g of groupByArticle(detail.clauses)) {
    const rows = showDeleted ? g.rows : g.rows.filter((r) => !r.isDeleted);
    if (rows.length === 0) continue;
    if (g.chapter !== lastChapter) {
      blocks.push(`<div class="rg-chap">${escapeHtml(g.chapter.replace(" / ", "  "))}</div>`);
      lastChapter = g.chapter;
    }
    blocks.push(
      `<div class="rg-art"><div class="rg-at">${escapeHtml(formatArticleHeading(g))}</div>${rows
        .map(paragraphHtml)
        .join("")}</div>`
    );
  }
  return blocks;
}

function partsHtml(parts: HrDiffPart[], cls: string): string {
  return parts
    .map((p) => (p.changed ? `<span class="${cls}">${escapeHtml(p.text)}</span>` : escapeHtml(p.text)))
    .join("");
}

function rowDisplay(c: HrRegulationClause): string {
  const head = `${formatArticleHeading(c)}${c.paragraphNo > 0 ? ` ${formatParagraphMark(c.paragraphNo)}` : ""}`;
  return head;
}

export function buildComparisonHeaderHtml(
  title: string,
  oldLabel: string,
  newLabel: string
): string {
  return `<div class="rg-title">${escapeHtml(title)}</div>
<div class="rg-meta">신·구 조문 대조표</div>
<div class="rg-cmp-h"><div>구분</div><div>${escapeHtml(oldLabel)}</div><div>${escapeHtml(newLabel)}</div></div>`;
}

export function buildComparisonBlocks(items: HrClauseDiffItem[]): string[] {
  const blocks: string[] = [];
  for (const it of items) {
    if (it.status === "SAME") continue;
    const o = it.oldRow;
    const n = it.newRow;
    let oldHtml = "";
    let newHtml = "";
    if (o && n && it.status === "MODIFIED") {
      const wd = wordDiff(o.content, n.content);
      oldHtml = `<b>${escapeHtml(rowDisplay(o))}</b>\n${partsHtml(wd.left, "rg-rem")}`;
      newHtml = `<b>${escapeHtml(rowDisplay(n))}</b>\n${partsHtml(wd.right, "rg-ins")}`;
    } else if (o && it.status === "DELETED") {
      oldHtml = `<b>${escapeHtml(rowDisplay(o))}</b>\n${escapeHtml(o.content)}`;
      newHtml = "삭제";
    } else if (n && it.status === "ADDED") {
      oldHtml = "";
      newHtml = `<b>${escapeHtml(rowDisplay(n))}</b>\n${escapeHtml(n.content)}`;
    }
    blocks.push(
      `<div class="rg-cr rg-s-${it.status}"><div class="rg-k">${HR_CLAUSE_CHANGE_LABELS[it.status]}</div><div class="rg-o">${oldHtml}</div><div class="rg-n">${newHtml}</div></div>`
    );
  }
  return blocks;
}

export function buildPrintDocument(
  title: string,
  headerHtml: string,
  blocks: string[],
  landscape: boolean
): string {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>@page{size:A4 ${landscape ? "landscape" : "portrait"};margin:14mm}body{margin:0}${HR_REGULATION_PRINT_CSS}.rg-cr,.rg-art{break-inside:avoid}</style></head>
<body><div class="rg-root">${headerHtml}${blocks.join("")}</div>
<script>window.onload=function(){setTimeout(function(){window.print()},300)}</script></body></html>`;
}

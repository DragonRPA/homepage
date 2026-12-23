"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FilePlus2, FileSpreadsheet, FileText, Printer, Save, Send, Trash2, Upload } from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import {
  exportRegulationClausesToXlsx,
  parseRegulationXlsxFile,
} from "@/lib/hrRegulationExcel";
import {
  addArticleAfter,
  addParagraphAfter,
  addSubArticleAfter,
  buildComparisonBlocks,
  buildComparisonHeaderHtml,
  diffClauses,
  formatArticleHeading,
  newClauseRowKey,
  patchArticleOfRow,
  patchClauseRow,
  renumberParagraphsOfArticle,
  shiftFollowingArticles,
  toggleDeleteArticle,
  toggleDeleteParagraph,
  wordDiff,
} from "@/lib/hrRegulationDomain";
import { downloadRegulationPdf, printRegulationHtml } from "@/lib/hrRegulationPdf";
import {
  HR_CLAUSE_CHANGE_LABELS,
  type HrClauseChangeStatus,
  type HrRegulationClause,
  type HrRegulationDetail,
  type HrRegulationSummary,
} from "@/lib/hrRegulationTypes";
import { HrField } from "../shared/HrSharedUi";
import {
  HR_DIFF_BADGE_TINT,
  HR_DIFF_ROW_TINT,
  HrDiffParts,
  HrRegulationCompareTable,
  clauseHeadText,
} from "../shared/HrRegulationCompareTable";

type Apply = (fn: (rows: HrRegulationClause[]) => HrRegulationClause[]) => void;

interface RowProps {
  row: HrRegulationClause;
  old: HrRegulationClause | undefined;
  status: HrClauseChangeStatus;
  first: boolean;
  apply: Apply;
  oldKeys: Set<string>;
}

const toInt = (v: string): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

const RevisionRow = React.memo(function RevisionRow({
  row,
  old,
  status,
  first,
  apply,
  oldKeys,
}: RowProps) {
  const patch = (p: Partial<HrRegulationClause>) =>
    apply((rs) => patchClauseRow(rs, row.rowKey, p));
  const patchArt = (
    p: Partial<Pick<HrRegulationClause, "articleNo" | "articleSub" | "articleTitle" | "chapter">>
  ) => apply((rs) => patchArticleOfRow(rs, row.rowKey, p));

  const wd = useMemo(
    () =>
      old && status === "MODIFIED" && !row.isDeleted
        ? wordDiff(old.content, row.content)
        : null,
    [old, status, row.content, row.isDeleted]
  );
  const lines = row.content.split("\n").length - 1;
  const taRows = Math.min(14, Math.max(2, Math.ceil(row.content.length / 48) + lines));

  return (
    <div
      className={`grid grid-cols-2 border-b border-[var(--hr-border)] [content-visibility:auto] [contain-intrinsic-size:0_96px] ${HR_DIFF_ROW_TINT[status]}`}
    >
      <div className="p-2 border-r border-[var(--hr-border)] text-xs leading-relaxed whitespace-pre-wrap">
        {old ? (
          <>
            <div className="font-bold whitespace-nowrap">
              {clauseHeadText(old)}
              {old.isDeleted ? (
                <span className="ml-1.5 text-[10px] border border-[var(--hr-border-strong)] px-1">삭제</span>
              ) : null}
            </div>
            {wd ? <HrDiffParts parts={wd.left} kind="rem" /> : old.content}
          </>
        ) : (
          <span className="text-[var(--hr-ink-muted)] whitespace-nowrap">신설 행</span>
        )}
      </div>

      <div className="p-2 flex flex-col gap-1.5">
        <div className="flex flex-wrap items-end gap-1.5">
          {first ? (
            <>
              <label className="flex flex-col gap-0.5 text-[11px]">
                <span className="whitespace-nowrap">장</span>
                <input
                  type="text"
                  value={row.chapter}
                  onChange={(e) => patchArt({ chapter: e.target.value })}
                  className="hr-input !h-7 w-40"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[11px]">
                <span className="whitespace-nowrap">조</span>
                <input
                  type="number"
                  min={0}
                  value={row.articleNo}
                  onChange={(e) => patchArt({ articleNo: toInt(e.target.value) })}
                  className="hr-input !h-7 w-16"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[11px]">
                <span className="whitespace-nowrap">조의</span>
                <input
                  type="number"
                  min={0}
                  value={row.articleSub}
                  onChange={(e) => patchArt({ articleSub: toInt(e.target.value) })}
                  className="hr-input !h-7 w-14"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[11px] flex-1 min-w-[140px]">
                <span className="whitespace-nowrap">명칭</span>
                <input
                  type="text"
                  value={row.articleTitle}
                  onChange={(e) => patchArt({ articleTitle: e.target.value })}
                  className="hr-input !h-7 w-full"
                />
              </label>
            </>
          ) : null}
          <label className="flex flex-col gap-0.5 text-[11px]">
            <span className="whitespace-nowrap">항</span>
            <input
              type="number"
              min={0}
              value={row.paragraphNo}
              onChange={(e) => patch({ paragraphNo: toInt(e.target.value) })}
              className="hr-input !h-7 w-14"
            />
          </label>
          <span
            className={`inline-flex items-center px-1.5 h-5 rounded border text-[11px] font-semibold whitespace-nowrap mb-0.5 ${HR_DIFF_BADGE_TINT[status]}`}
          >
            {HR_CLAUSE_CHANGE_LABELS[status]}
          </span>
          {row.isDeleted ? (
            <span className="text-[11px] font-bold text-[#c62828] whitespace-nowrap mb-0.5">삭제 표시</span>
          ) : null}
        </div>

        <textarea
          rows={taRows}
          value={row.content}
          disabled={row.isDeleted}
          onChange={(e) => patch({ content: e.target.value })}
          className={`hr-textarea w-full text-xs ${row.isDeleted ? "line-through opacity-60" : ""}`}
        />

        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            className="hr-btn hr-btn-sm whitespace-nowrap"
            onClick={() => apply((rs) => addParagraphAfter(rs, row.rowKey))}
          >
            항 추가
          </button>
          <button
            type="button"
            className="hr-btn hr-btn-sm whitespace-nowrap"
            onClick={() => apply((rs) => toggleDeleteParagraph(rs, row.rowKey, oldKeys))}
          >
            {row.isDeleted ? "항 복원" : "항 삭제"}
          </button>
          {first ? (
            <>
              <button
                type="button"
                className="hr-btn hr-btn-sm whitespace-nowrap"
                onClick={() => apply((rs) => addArticleAfter(rs, row.rowKey))}
              >
                조 추가
              </button>
              <button
                type="button"
                className="hr-btn hr-btn-sm whitespace-nowrap"
                onClick={() => apply((rs) => addSubArticleAfter(rs, row.rowKey))}
              >
                조의 추가
              </button>
              <button
                type="button"
                className="hr-btn hr-btn-sm whitespace-nowrap"
                onClick={() => apply((rs) => shiftFollowingArticles(rs, row.rowKey, 1))}
              >
                이후 조 +1
              </button>
              <button
                type="button"
                className="hr-btn hr-btn-sm whitespace-nowrap"
                onClick={() => apply((rs) => shiftFollowingArticles(rs, row.rowKey, -1))}
              >
                이후 조 −1
              </button>
              <button
                type="button"
                className="hr-btn hr-btn-sm whitespace-nowrap"
                onClick={() => apply((rs) => renumberParagraphsOfArticle(rs, row.rowKey))}
              >
                항 번호 정렬
              </button>
              <button
                type="button"
                className="hr-btn hr-btn-sm whitespace-nowrap"
                onClick={() => apply((rs) => toggleDeleteArticle(rs, row.rowKey, oldKeys))}
              >
                {row.isDeleted ? "조 복원" : "조 삭제"}
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
});

export interface DesktopRegulationRevisionEditorProps {
  regulation: HrRegulationSummary;
  onListChanged: () => Promise<void>;
  onError: (message: string) => void;
  onNotify: (message: string) => void;
}

export function DesktopRegulationRevisionEditor({
  regulation,
  onListChanged,
  onError,
  onNotify,
}: DesktopRegulationRevisionEditorProps) {
  const [currentDetail, setCurrentDetail] = useState<HrRegulationDetail | null>(null);
  const [rows, setRows] = useState<HrRegulationClause[]>([]);
  const [effectiveDate, setEffectiveDate] = useState("");
  const [revisionNote, setRevisionNote] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"EDIT" | "COMPARE">("EDIT");
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [filterText, setFilterText] = useState("");
  const [loadedDraftId, setLoadedDraftId] = useState<number | null>(null);
  const draftExcelInputRef = useRef<HTMLInputElement | null>(null);

  const draftId = regulation.draftVersionId;
  const currentId = regulation.currentVersionId;

  useEffect(() => {
    let alive = true;
    setCurrentDetail(null);
    if (!currentId) return;
    hrApiFetch<{ success: true; detail: HrRegulationDetail }>(
      `/api/hr/regulations?versionId=${currentId}`
    )
      .then((res) => {
        if (alive) setCurrentDetail(res.detail);
      })
      .catch((err) => onError(err instanceof Error ? err.message : "현행 조문 조회 실패"));
    return () => {
      alive = false;
    };
  }, [currentId, onError]);

  useEffect(() => {
    let alive = true;
    setRows([]);
    setDirty(false);
    setLoadedDraftId(null);
    if (!draftId) return;
    hrApiFetch<{ success: true; detail: HrRegulationDetail }>(
      `/api/hr/regulations?versionId=${draftId}`
    )
      .then((res) => {
        if (!alive) return;
        setRows(res.detail.clauses);
        setEffectiveDate(res.detail.version.effectiveDate || "");
        setRevisionNote(res.detail.version.revisionNote || "");
        setLoadedDraftId(draftId);
      })
      .catch((err) => onError(err instanceof Error ? err.message : "개정 초안 조회 실패"));
    return () => {
      alive = false;
    };
  }, [draftId, onError]);

  const oldRows = useMemo(() => currentDetail?.clauses ?? [], [currentDetail]);
  const oldKeys = useMemo(() => new Set(oldRows.map((r) => r.rowKey)), [oldRows]);
  const diff = useMemo(() => diffClauses(oldRows, rows), [oldRows, rows]);

  const apply = useCallback<Apply>((fn) => {
    setRows((prev) => fn(prev));
    setDirty(true);
  }, []);

  const visible = useMemo(() => {
    const kw = filterText.trim().toLowerCase();
    return rows.filter((r) => {
      if (onlyChanged && (diff.statusByKey[r.rowKey] ?? "SAME") === "SAME") return false;
      if (kw) {
        const hay = `${formatArticleHeading(r)} ${r.content} ${r.chapter}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [rows, onlyChanged, filterText, diff.statusByKey]);

  const startDraft = async () => {
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/regulations", {
        method: "POST",
        body: JSON.stringify({ action: "CREATE_DRAFT", regulationId: regulation.id }),
      });
      onNotify("현행 조문을 복사한 개정안을 생성했습니다.");
      await onListChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : "개정안 생성 실패");
    } finally {
      setBusy(false);
    }
  };

  const saveDraft = async (): Promise<boolean> => {
    if (!draftId) return false;
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/regulations", {
        method: "POST",
        body: JSON.stringify({
          action: "SAVE_DRAFT",
          versionId: draftId,
          effectiveDate,
          revisionNote,
          clauses: rows.map((r) => ({
            rowKey: r.rowKey,
            chapter: r.chapter,
            articleNo: r.articleNo,
            articleSub: r.articleSub,
            articleTitle: r.articleTitle,
            paragraphNo: r.paragraphNo,
            content: r.content,
            effectiveDate: r.effectiveDate,
            isDeleted: r.isDeleted,
          })),
        }),
      });
      setDirty(false);
      onNotify("개정 초안이 저장되었습니다.");
      return true;
    } catch (err) {
      onError(err instanceof Error ? err.message : "개정 초안 저장 실패");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    if (!draftId) return;
    if (!effectiveDate) {
      onError("시행일을 입력하십시오.");
      return;
    }
    if (diff.counts.added + diff.counts.modified + diff.counts.deleted === 0 && currentId) {
      onError("변경 사항이 없는 개정안은 시행할 수 없습니다.");
      return;
    }
    if (!window.confirm(`시행일 ${effectiveDate}로 개정안을 시행합니다. 현행 조문은 종료 처리됩니다.`)) return;
    if (dirty && !(await saveDraft())) return;
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/regulations", {
        method: "POST",
        body: JSON.stringify({
          action: "PUBLISH_DRAFT",
          versionId: draftId,
          effectiveDate,
          revisionNote,
        }),
      });
      onNotify("개정안이 시행되었습니다.");
      await onListChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : "개정 시행 실패");
    } finally {
      setBusy(false);
    }
  };

  const discard = async () => {
    if (!draftId) return;
    if (!window.confirm("작성 중인 개정안을 폐기합니다.")) return;
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/regulations", {
        method: "POST",
        body: JSON.stringify({ action: "DISCARD_DRAFT", versionId: draftId }),
      });
      onNotify("개정안이 폐기되었습니다.");
      await onListChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : "개정안 폐기 실패");
    } finally {
      setBusy(false);
    }
  };

  const comparisonParts = () => {
    const title = `${regulation.companyName ? `${regulation.companyName} ` : ""}${regulation.name} 개정(안)`;
    const header = buildComparisonHeaderHtml(
      title,
      `현행 (${regulation.currentVersionNo ?? "-"}차 · 시행 ${regulation.effectiveDate || "-"})`,
      `개정안 (시행 ${effectiveDate || "미정"})`
    );
    return { title, header, blocks: buildComparisonBlocks(diff.items) };
  };

  const printComparison = () => {
    const { title, header, blocks } = comparisonParts();
    if (blocks.length === 0) {
      onError("변경 사항이 없습니다.");
      return;
    }
    if (!printRegulationHtml(title, header, blocks, true)) {
      onError("출력 창을 열 수 없습니다. 팝업 차단을 해제하십시오.");
    }
  };

  const exportDraftExcel = async () => {
    setBusy(true);
    try {
      const title = `${regulation.companyName ? `${regulation.companyName}_` : ""}${regulation.name}_${regulation.draftVersionNo ?? ""}차_개정안`;
      await exportRegulationClausesToXlsx({
        fileName: title,
        clauses: rows,
        includeDeleted: true,
      });
      onNotify("개정안 엑셀 파일이 생성되었습니다.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "엑셀 내보내기 실패");
    } finally {
      setBusy(false);
    }
  };

  const handleDraftExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const parsed = await parseRegulationXlsxFile(file, oldRows);
      setRows(parsed.clauses);
      setDirty(true);
      onNotify(
        `엑셀 ${parsed.summary.total}행을 개정안에 반영했습니다. 확인 후 초안 저장 또는 개정 시행하십시오.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : "엑셀 업로드 실패");
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  const pdfComparison = async () => {
    const { title, header, blocks } = comparisonParts();
    if (blocks.length === 0) {
      onError("변경 사항이 없습니다.");
      return;
    }
    setBusy(true);
    try {
      await downloadRegulationPdf({
        fileName: `${title} 신구조문대조표`,
        headerHtml: header,
        blocks,
        footerText: title,
        landscape: true,
        repeatHeader: true,
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : "PDF 생성 실패");
    } finally {
      setBusy(false);
    }
  };

  if (!draftId) {
    return (
      <div className="hr-panel p-6 flex flex-col items-start gap-3">
        <div className="text-sm font-bold">
          {regulation.companyName ? `${regulation.companyName} ` : ""}
          {regulation.name}
        </div>
        <div className="text-xs text-[var(--hr-ink-muted)]">
          시행 {regulation.currentVersionNo ?? "-"}차 · 시행일 {regulation.effectiveDate || "-"} · 조 {regulation.articleCount}개 · 행{" "}
          {regulation.clauseCount}건
        </div>
        <button
          type="button"
          disabled={busy || !currentId}
          onClick={() => void startDraft()}
          className="hr-btn hr-btn-primary"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
          <span>개정안 작성 시작</span>
        </button>
      </div>
    );
  }

  const counts = diff.counts;
  let lastChapter = "";

  return (
    <div className="flex flex-col gap-3">
      <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <HrField label="시행일" required>
            <input
              type="date"
              value={effectiveDate}
              onChange={(e) => {
                setEffectiveDate(e.target.value);
                setDirty(true);
              }}
              className="hr-input w-40"
            />
          </HrField>
          <HrField label="개정 사유">
            <input
              type="text"
              value={revisionNote}
              onChange={(e) => {
                setRevisionNote(e.target.value);
                setDirty(true);
              }}
              className="hr-input w-72"
            />
          </HrField>
          <HrField label="조문 검색">
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              className="hr-input w-44"
            />
          </HrField>
          <label className="flex items-center gap-1.5 text-xs whitespace-nowrap h-8">
            <input
              type="checkbox"
              checked={onlyChanged}
              onChange={(e) => setOnlyChanged(e.target.checked)}
            />
            <span>변경 행만 표시</span>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={draftExcelInputRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={(e) => void handleDraftExcelImport(e)}
            className="hidden"
          />
          <button type="button" disabled={busy || rows.length === 0} onClick={() => void exportDraftExcel()} className="hr-btn">
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>엑셀 내보내기</span>
          </button>
          <button type="button" disabled={busy} onClick={() => draftExcelInputRef.current?.click()} className="hr-btn">
            <Upload className="w-3.5 h-3.5" />
            <span>엑셀 업로드</span>
          </button>
          <button
            type="button"
            onClick={() => setMode(mode === "EDIT" ? "COMPARE" : "EDIT")}
            className={`hr-btn ${mode === "COMPARE" ? "hr-btn-primary" : ""}`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{mode === "EDIT" ? "신구조문 대조" : "편집으로 돌아가기"}</span>
          </button>
          <button type="button" onClick={printComparison} className="hr-btn">
            <Printer className="w-3.5 h-3.5" />
            <span>대조표 출력</span>
          </button>
          <button type="button" disabled={busy} onClick={() => void pdfComparison()} className="hr-btn">
            <FileText className="w-3.5 h-3.5" />
            <span>대조표 PDF</span>
          </button>
          <button type="button" disabled={busy} onClick={() => void discard()} className="hr-btn">
            <Trash2 className="w-3.5 h-3.5 text-[var(--hr-danger)]" />
            <span>개정안 폐기</span>
          </button>
        </div>
      </div>

      {mode === "COMPARE" ? (
        <HrRegulationCompareTable
          items={diff.items}
          onlyChanged
          oldLabel={`현행 (${regulation.currentVersionNo ?? "-"}차 · 시행 ${regulation.effectiveDate || "-"})`}
          newLabel={`개정안 (시행 ${effectiveDate || "미정"})`}
        />
      ) : (
        <div className="hr-panel overflow-hidden">
          <div className="grid grid-cols-2 border-b border-[var(--hr-border-strong)] bg-[var(--hr-bg-sub)] text-xs font-bold">
            <div className="p-2 border-r border-[var(--hr-border)] whitespace-nowrap">
              현행 조문 ({regulation.currentVersionNo ?? "-"}차 · 시행 {regulation.effectiveDate || "-"})
            </div>
            <div className="p-2 whitespace-nowrap">
              개정안 편집 ({loadedDraftId ? `${regulation.draftVersionNo}차 초안` : "불러오는 중"})
            </div>
          </div>
          <div className="max-h-[calc(100vh-380px)] overflow-auto">
            {visible.length === 0 ? (
              <div className="p-6 flex flex-col items-center gap-2 text-xs text-[var(--hr-ink-muted)]">
                <span>내용 없음</span>
                {rows.length === 0 ? (
                  <button
                    type="button"
                    className="hr-btn hr-btn-primary"
                    onClick={() =>
                      apply(() => [
                        {
                          rowKey: newClauseRowKey(),
                          sortOrder: 0,
                          chapter: "제1장 총칙",
                          articleNo: 1,
                          articleSub: 0,
                          articleTitle: "",
                          paragraphNo: 0,
                          content: "",
                          effectiveDate: "",
                          isDeleted: false,
                        },
                      ])
                    }
                  >
                    첫 조 추가
                  </button>
                ) : null}
              </div>
            ) : (
              visible.map((r, idx) => {
                const prev = idx > 0 ? visible[idx - 1] : null;
                const first =
                  !prev ||
                  prev.chapter !== r.chapter ||
                  prev.articleNo !== r.articleNo ||
                  prev.articleSub !== r.articleSub;
                const showChapter = r.chapter !== lastChapter;
                lastChapter = r.chapter;
                return (
                  <React.Fragment key={r.rowKey}>
                    {showChapter ? (
                      <div className="px-2 py-1 text-xs font-bold bg-[var(--hr-bg-sub)] border-b border-[var(--hr-border)] whitespace-nowrap">
                        {r.chapter.replace(" / ", " · ") || "장 구분 없음"}
                      </div>
                    ) : null}
                    <RevisionRow
                      row={r}
                      old={diff.oldByKey[r.rowKey]}
                      status={diff.statusByKey[r.rowKey] ?? "SAME"}
                      first={first}
                      apply={apply}
                      oldKeys={oldKeys}
                    />
                  </React.Fragment>
                );
              })
            )}
          </div>
        </div>
      )}

      <div className="hr-audit-bar">
        <div className="whitespace-nowrap">
          현행 {oldRows.length}행 = 유지 {counts.same}행 + 개정 {counts.modified}행 + 삭제 {counts.deleted}행 | 신설{" "}
          {counts.added}행 → 개정안 {rows.length}행{dirty ? " | 저장 전 변경 있음" : ""}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" disabled={busy || !dirty} onClick={() => void saveDraft()} className="hr-btn">
            <Save className="w-4 h-4" />
            <span>초안 저장</span>
          </button>
          <button type="button" disabled={busy} onClick={() => void publish()} className="hr-btn hr-btn-success">
            <Send className="w-4 h-4" />
            <span>개정 시행</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default DesktopRegulationRevisionEditor;

"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  FileClock,
  FileSpreadsheet,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import {
  downloadRegulationTemplateXlsx,
  exportRegulationClausesToXlsx,
  parseRegulationXlsxFile,
  type ParsedRegulationExcelResult,
} from "@/lib/hrRegulationExcel";
import {
  buildRegulationBlocks,
  buildRegulationHeaderHtml,
  buildComparisonBlocks,
  buildComparisonHeaderHtml,
  diffClauses,
  formatArticleHeading,
  formatArticleLabel,
  formatParagraphMark,
  groupByArticle,
  splitByKeywords,
  splitKeywords,
} from "@/lib/hrRegulationDomain";
import { downloadRegulationPdf, printRegulationHtml } from "@/lib/hrRegulationPdf";
import {
  HR_REGULATION_VERSION_STATUS_LABELS,
  type HrClauseDiffItem,
  type HrRegulationDetail,
  type HrRegulationSearchHit,
  type HrRegulationSummary,
  type HrRegulationVersion,
} from "@/lib/hrRegulationTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";
import { HrRegulationCompareTable } from "../shared/HrRegulationCompareTable";
import { DesktopRegulationRevisionEditor } from "./DesktopRegulationRevisionEditor";
import type { HrDesktopViewProps } from "./DesktopAttendanceLedgerView";

type SubTab = "VIEW" | "REVISE" | "HISTORY";

interface CompareState {
  title: string;
  oldLabel: string;
  newLabel: string;
  items: HrClauseDiffItem[];
}

function Marked({ text, keywords }: { text: string; keywords: string[] }) {
  const parts = splitByKeywords(text, keywords);
  return (
    <>
      {parts.map((p, i) =>
        p.hit ? (
          <mark key={i} className="bg-[#ffe066] text-[var(--hr-ink)]">
            {p.text}
          </mark>
        ) : (
          <React.Fragment key={i}>{p.text}</React.Fragment>
        )
      )}
    </>
  );
}

export interface DesktopRegulationViewProps extends HrDesktopViewProps {
  mode?: "VIEW_ONLY" | "ADMIN";
}

export function DesktopRegulationView({
  data,
  onError,
  onNotify,
  mode = "ADMIN",
}: DesktopRegulationViewProps) {
  const isViewOnly = mode === "VIEW_ONLY";
  const [subTab, setSubTab] = useState<SubTab>(isViewOnly ? "VIEW" : "REVISE");
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState<HrRegulationSummary[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [seeAll, setSeeAll] = useState(false);
  const [companyFilter, setCompanyFilter] = useState("ALL");
  const [regId, setRegId] = useState<number | null>(null);
  const [viewVersionId, setViewVersionId] = useState<number | null>(null);
  const [detail, setDetail] = useState<HrRegulationDetail | null>(null);
  const [versions, setVersions] = useState<HrRegulationVersion[]>([]);
  const [showDeleted, setShowDeleted] = useState(false);

  const [queryInput, setQueryInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [hits, setHits] = useState<HrRegulationSearchHit[] | null>(null);
  const [highlight, setHighlight] = useState<string[]>([]);
  const [focusRowKey, setFocusRowKey] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("취업규칙");
  const [newCompanyId, setNewCompanyId] = useState("");

  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [excelMode, setExcelMode] = useState<"NEW" | "REVISE">("REVISE");
  const [excelName, setExcelName] = useState("");
  const [excelCategory, setExcelCategory] = useState("취업규칙");
  const [excelCompanyId, setExcelCompanyId] = useState("");
  const [excelEffDate, setExcelEffDate] = useState("");
  const [excelNote, setExcelNote] = useState("");
  const [excelPublishNow, setExcelPublishNow] = useState(false);
  const [excelFileName, setExcelFileName] = useState("");
  const [excelParsed, setExcelParsed] = useState<ParsedRegulationExcelResult | null>(null);
  const [excelParsing, setExcelParsing] = useState(false);
  const excelFileInputRef = useRef<HTMLInputElement | null>(null);

  const [compare, setCompare] = useState<CompareState | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  const loadList = useCallback(
    async (selectId?: number | null) => {
      try {
        const res = await hrApiFetch<{
          success: true;
          regulations: HrRegulationSummary[];
          canManage: boolean;
          seeAll?: boolean;
        }>("/api/hr/regulations");
        setList(res.regulations);
        setCanManage(res.canManage);
        setSeeAll(Boolean(res.seeAll));
        setRegId((prev) => {
          const want = selectId ?? prev;
          if (want && res.regulations.some((r) => r.id === want)) return want;
          return res.regulations[0]?.id ?? null;
        });
      } catch (err) {
        onError(err instanceof Error ? err.message : "규정 목록 조회 실패");
      }
    },
    [onError]
  );

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (!isViewOnly && !canManage && subTab === "REVISE") {
      setSubTab("HISTORY");
    }
  }, [isViewOnly, canManage, subTab]);

  const filteredList = useMemo(() => {
    if (companyFilter === "ALL") return list;
    if (companyFilter === "COMMON") return list.filter((r) => r.companyId === null);
    return list.filter((r) => String(r.companyId) === companyFilter);
  }, [list, companyFilter]);

  const selected = useMemo(
    () => list.find((r) => r.id === regId) ?? null,
    [list, regId]
  );

  useEffect(() => {
    if (filteredList.length > 0 && !filteredList.some((r) => r.id === regId)) {
      setRegId(filteredList[0].id);
    }
  }, [filteredList, regId]);

  // 규정 변경 시 시행본 로드
  useEffect(() => {
    setViewVersionId(null);
    setVersions([]);
  }, [regId]);

  const targetVersionId = viewVersionId ?? selected?.currentVersionId ?? null;

  useEffect(() => {
    let alive = true;
    setDetail(null);
    if (!targetVersionId) return;
    hrApiFetch<{ success: true; detail: HrRegulationDetail }>(
      `/api/hr/regulations?versionId=${targetVersionId}`
    )
      .then((res) => {
        if (alive) setDetail(res.detail);
      })
      .catch((err) => onError(err instanceof Error ? err.message : "규정 조회 실패"));
    return () => {
      alive = false;
    };
  }, [targetVersionId, onError]);

  const loadVersions = useCallback(async () => {
    if (!regId) return;
    try {
      const res = await hrApiFetch<{ success: true; versions: HrRegulationVersion[] }>(
        `/api/hr/regulations?versions=${regId}`
      );
      setVersions(res.versions);
    } catch (err) {
      onError(err instanceof Error ? err.message : "개정 이력 조회 실패");
    }
  }, [regId, onError]);

  useEffect(() => {
    if (subTab === "HISTORY" || subTab === "VIEW") void loadVersions();
  }, [subTab, loadVersions, selected?.currentVersionId, selected?.versionCount]);

  useEffect(() => {
    if (!focusRowKey || !detail) return;
    const el = document.getElementById(`rg-${focusRowKey}`);
    if (el) {
      el.scrollIntoView({ block: "center" });
      setFocusRowKey(null);
    }
  }, [focusRowKey, detail]);

  const runSearch = async () => {
    const q = queryInput.trim();
    setSearchQuery(q);
    if (!q) {
      setHits(null);
      setHighlight([]);
      return;
    }
    setBusy(true);
    try {
      const qs = new URLSearchParams({ q });
      if (showDeleted) qs.set("includeDeleted", "1");
      if (companyFilter !== "ALL") {
        qs.set("companyId", companyFilter);
      } else if (selected) {
        qs.set(
          "companyId",
          selected.companyId !== null ? String(selected.companyId) : "COMMON"
        );
      }
      const res = await hrApiFetch<{ success: true; hits: HrRegulationSearchHit[] }>(
        `/api/hr/regulations?${qs.toString()}`
      );
      setHits(res.hits);
      setHighlight(splitKeywords(q));
    } catch (err) {
      onError(err instanceof Error ? err.message : "규정 검색 실패");
    } finally {
      setBusy(false);
    }
  };

  const openHit = (h: HrRegulationSearchHit) => {
    setHits(null);
    setSubTab("VIEW");
    setCompanyFilter("ALL");
    setViewVersionId(null);
    setRegId(h.regulationId);
    setFocusRowKey(h.rowKey);
  };

  const clearSearch = () => {
    setQueryInput("");
    setSearchQuery("");
    setHits(null);
    setHighlight([]);
  };

  const groups = useMemo(
    () => (detail ? groupByArticle(detail.clauses) : []),
    [detail]
  );

  const stats = useMemo(() => {
    const c = detail?.clauses ?? [];
    return {
      rows: c.length,
      articles: groups.length,
      deleted: c.filter((r) => r.isDeleted).length,
    };
  }, [detail, groups]);

  const exportExcel = async () => {
    if (!detail) return;
    setBusy(true);
    try {
      const title = `${detail.regulation.companyName ? `${detail.regulation.companyName}_` : ""}${detail.regulation.name}_${detail.version.versionNo}차`;
      await exportRegulationClausesToXlsx({
        fileName: title,
        clauses: detail.clauses,
        includeDeleted: true,
      });
      onNotify("규정 엑셀 파일이 생성되었습니다.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "엑셀 내보내기 실패");
    } finally {
      setBusy(false);
    }
  };

  const openExcelUploadModal = () => {
    setExcelMode(selected ? "REVISE" : "NEW");
    setExcelName("");
    setExcelCategory("취업규칙");
    setExcelCompanyId("");
    setExcelEffDate("");
    setExcelNote("");
    setExcelPublishNow(false);
    setExcelFileName("");
    setExcelParsed(null);
    if (excelFileInputRef.current) excelFileInputRef.current.value = "";
    setExcelModalOpen(true);
  };

  const handleExcelFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExcelParsing(true);
    try {
      const existingClauses = excelMode === "REVISE" ? detail?.clauses ?? [] : [];
      const parsed = await parseRegulationXlsxFile(file, existingClauses);
      setExcelFileName(file.name);
      setExcelParsed(parsed);
      if (excelMode === "NEW" && !excelName.trim()) {
        setExcelName(file.name.replace(/\.(xlsx|xls)$/i, ""));
      }
    } catch (err) {
      setExcelFileName("");
      setExcelParsed(null);
      onError(err instanceof Error ? err.message : "엑셀 파일 파싱 실패");
    } finally {
      setExcelParsing(false);
      e.target.value = "";
    }
  };

  const submitExcelUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!excelParsed || excelParsed.clauses.length === 0) {
      onError("업로드할 엑셀 파일을 선택하십시오.");
      return;
    }
    if (excelMode === "NEW" && !excelName.trim()) {
      onError("규정명을 입력하십시오.");
      return;
    }
    if (excelMode === "NEW" && excelPublishNow && !excelEffDate) {
      onError("즉시 시행 시 시행일을 입력하십시오.");
      return;
    }
    if (excelMode === "REVISE" && !selected) {
      onError("개정 대상 규정을 선택하십시오.");
      return;
    }

    setBusy(true);
    try {
      const res = await hrApiFetch<{
        success: true;
        id: number;
        status: string;
        clauseCount: number;
      }>("/api/hr/regulations", {
        method: "POST",
        body: JSON.stringify({
          action: "IMPORT_EXCEL",
          mode: excelMode,
          regulationId: excelMode === "REVISE" ? selected?.id : undefined,
          name: excelMode === "NEW" ? excelName.trim() : undefined,
          category: excelMode === "NEW" ? excelCategory.trim() : undefined,
          companyId:
            excelMode === "NEW" && excelCompanyId ? Number(excelCompanyId) : null,
          effectiveDate: excelEffDate,
          revisionNote: excelNote.trim(),
          publishNow: excelMode === "NEW" ? excelPublishNow : false,
          clauses: excelParsed.clauses.map((c) => ({
            rowKey: c.rowKey,
            chapter: c.chapter,
            articleNo: c.articleNo,
            articleSub: c.articleSub,
            articleTitle: c.articleTitle,
            paragraphNo: c.paragraphNo,
            content: c.content,
            effectiveDate: c.effectiveDate,
            isDeleted: c.isDeleted,
          })),
        }),
      });
      setExcelModalOpen(false);
      setCompanyFilter("ALL");
      await loadList(res.id);
      if (excelMode === "NEW" && res.status === "CURRENT") {
        onNotify(`신규 규정 ${res.clauseCount}행이 등록·시행되었습니다.`);
        setSubTab("HISTORY");
      } else if (excelMode === "NEW") {
        onNotify(`신규 규정 ${res.clauseCount}행이 초안으로 등록되었습니다.`);
        setSubTab("REVISE");
      } else {
        onNotify(`개정안 ${res.clauseCount}행이 반영되었습니다. 신구조문 대조 후 시행하십시오.`);
        setSubTab("REVISE");
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : "규정 엑셀 업로드 실패");
    } finally {
      setBusy(false);
    }
  };

  const exportPdf = async () => {
    if (!detail) return;
    setBusy(true);
    try {
      const title = `${detail.regulation.companyName ? `${detail.regulation.companyName} ` : ""}${detail.regulation.name}`;
      await downloadRegulationPdf({
        fileName: `${title} ${detail.version.versionNo}차`,
        headerHtml: buildRegulationHeaderHtml(detail),
        blocks: buildRegulationBlocks(detail, showDeleted),
        footerText: title,
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : "PDF 생성 실패");
    } finally {
      setBusy(false);
    }
  };

  const printRegulation = () => {
    if (!detail) return;
    const title = `${detail.regulation.companyName} ${detail.regulation.name}`.trim();
    if (
      !printRegulationHtml(
        title,
        buildRegulationHeaderHtml(detail),
        buildRegulationBlocks(detail, showDeleted),
        false
      )
    ) {
      onError("출력 창을 열 수 없습니다. 팝업 차단을 해제하십시오.");
    }
  };

  const createRegulation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      onError("규정명을 입력하십시오.");
      return;
    }
    setBusy(true);
    try {
      const res = await hrApiFetch<{ success: true; id: number }>("/api/hr/regulations", {
        method: "POST",
        body: JSON.stringify({
          action: "CREATE_REGULATION",
          name: newName.trim(),
          category: newCategory.trim(),
          companyId: newCompanyId ? Number(newCompanyId) : null,
        }),
      });
      setCreateOpen(false);
      setNewName("");
      onNotify("규정이 등록되었습니다. 개정 편집에서 조문을 입력하십시오.");
      setCompanyFilter("ALL");
      await loadList(res.id);
      setSubTab("REVISE");
    } catch (err) {
      onError(err instanceof Error ? err.message : "규정 등록 실패");
    } finally {
      setBusy(false);
    }
  };

  const renameRegulation = async () => {
    if (!selected) return;
    const name = window.prompt("규정명", selected.name);
    if (!name || !name.trim()) return;
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/regulations", {
        method: "POST",
        body: JSON.stringify({ action: "RENAME_REGULATION", id: selected.id, name: name.trim() }),
      });
      onNotify("규정명이 수정되었습니다.");
      await loadList(selected.id);
    } catch (err) {
      onError(err instanceof Error ? err.message : "규정명 수정 실패");
    } finally {
      setBusy(false);
    }
  };

  const deleteRegulation = async () => {
    if (!selected) return;
    if (!window.confirm(`${selected.name} 규정을 삭제 처리합니다.`)) return;
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/regulations", {
        method: "POST",
        body: JSON.stringify({ action: "DELETE_REGULATION", id: selected.id }),
      });
      onNotify("규정이 삭제 처리되었습니다.");
      setRegId(null);
      await loadList(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : "규정 삭제 실패");
    } finally {
      setBusy(false);
    }
  };

  const openVersionCompare = async (v: HrRegulationVersion) => {
    if (!selected) return;
    const older = versions
      .filter((x) => x.versionNo < v.versionNo && x.status !== "DRAFT")
      .sort((a, b) => b.versionNo - a.versionNo)[0];
    setBusy(true);
    try {
      const [newRes, oldRes] = await Promise.all([
        hrApiFetch<{ success: true; detail: HrRegulationDetail }>(
          `/api/hr/regulations?versionId=${v.id}`
        ),
        older
          ? hrApiFetch<{ success: true; detail: HrRegulationDetail }>(
              `/api/hr/regulations?versionId=${older.id}`
            )
          : Promise.resolve(null),
      ]);
      const d = diffClauses(oldRes?.detail.clauses ?? [], newRes.detail.clauses);
      setCompare({
        title: `${selected.companyName ? `${selected.companyName} ` : ""}${selected.name} ${v.versionNo}차 개정`,
        oldLabel: older
          ? `${older.versionNo}차 (시행 ${older.effectiveDate || "-"})`
          : "이전 차수 없음",
        newLabel: `${v.versionNo}차 (시행 ${v.effectiveDate || "-"})`,
        items: d.items,
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : "대조표 생성 실패");
    } finally {
      setBusy(false);
    }
  };

  const printCompare = () => {
    if (!compare) return;
    const blocks = buildComparisonBlocks(compare.items);
    const header = buildComparisonHeaderHtml(compare.title, compare.oldLabel, compare.newLabel);
    if (blocks.length === 0) {
      onError("변경 사항이 없습니다.");
      return;
    }
    if (!printRegulationHtml(compare.title, header, blocks, true)) {
      onError("출력 창을 열 수 없습니다. 팝업 차단을 해제하십시오.");
    }
  };

  const pdfCompare = async () => {
    if (!compare) return;
    const blocks = buildComparisonBlocks(compare.items);
    if (blocks.length === 0) {
      onError("변경 사항이 없습니다.");
      return;
    }
    setBusy(true);
    try {
      await downloadRegulationPdf({
        fileName: `${compare.title} 신구조문대조표`,
        headerHtml: buildComparisonHeaderHtml(compare.title, compare.oldLabel, compare.newLabel),
        blocks,
        footerText: compare.title,
        landscape: true,
        repeatHeader: true,
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : "PDF 생성 실패");
    } finally {
      setBusy(false);
    }
  };

  const scrollToArticle = (rowKey: string) => {
    const el = document.getElementById(`rg-${rowKey}`);
    if (el) el.scrollIntoView({ block: "start" });
  };

  let lastChapter = "";

  return (
    <div className="flex flex-col gap-3 h-full">
      {!isViewOnly ? (
        <div className="hr-subbar p-1.5 flex items-center gap-1.5">
          {canManage ? (
            <button
              type="button"
              onClick={() => setSubTab("REVISE")}
              className={`hr-btn ${subTab === "REVISE" ? "hr-btn-primary" : ""}`}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>개정 편집</span>
              {selected?.draftVersionId ? <HrBadge label="초안" tone="alert" /> : null}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setSubTab("HISTORY")}
            className={`hr-btn ${subTab === "HISTORY" ? "hr-btn-primary" : ""}`}
          >
            <FileClock className="w-3.5 h-3.5" />
            <span>개정 이력·대조표</span>
          </button>
        </div>
      ) : null}

      <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          {seeAll ? (
            <HrField label="소속 회사">
              <select
                value={companyFilter}
                onChange={(e) => {
                  setCompanyFilter(e.target.value);
                  setHits(null);
                }}
                className="hr-select w-44"
              >
                <option value="ALL">전체</option>
                <option value="COMMON">공통</option>
                {data.companies.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </HrField>
          ) : null}
          <HrField label="규정">
            <select
              value={regId ?? ""}
              onChange={(e) => {
                setRegId(Number(e.target.value) || null);
                setHits(null);
              }}
              className="hr-select w-64"
            >
              {filteredList.length === 0 ? <option value="">규정 없음</option> : null}
              {filteredList.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.companyName ? `${r.companyName} ` : "공통 "}
                  {r.name}
                </option>
              ))}
            </select>
          </HrField>
          {subTab === "VIEW" ? (
            <HrField label="차수">
              <select
                value={targetVersionId ?? ""}
                onChange={(e) => setViewVersionId(Number(e.target.value) || null)}
                className="hr-select w-52"
              >
                {versions.length === 0 && selected?.currentVersionId ? (
                  <option value={selected.currentVersionId}>
                    {selected.currentVersionNo}차 시행
                  </option>
                ) : null}
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.versionNo}차 {HR_REGULATION_VERSION_STATUS_LABELS[v.status]} · {v.effectiveDate || "시행일 미정"}
                  </option>
                ))}
              </select>
            </HrField>
          ) : null}
          {isViewOnly ? (
            <HrField label="키워드 검색">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void runSearch();
                  }}
                  className="hr-input w-56"
                />
                <button type="button" disabled={busy} onClick={() => void runSearch()} className="hr-btn hr-btn-primary">
                  <Search className="w-3.5 h-3.5" />
                  <span>검색</span>
                </button>
                {searchQuery ? (
                  <button type="button" onClick={clearSearch} className="hr-btn">
                    <X className="w-3.5 h-3.5" />
                    <span>검색 해제</span>
                  </button>
                ) : null}
              </div>
            </HrField>
          ) : null}
        </div>

        {!isViewOnly && canManage ? (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={!detail || busy} onClick={() => void exportExcel()} className="hr-btn">
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>엑셀 내보내기</span>
            </button>
            <button type="button" disabled={busy} onClick={openExcelUploadModal} className="hr-btn">
              <Upload className="w-3.5 h-3.5" />
              <span>엑셀 업로드</span>
            </button>
            <button type="button" onClick={() => setCreateOpen(true)} className="hr-btn">
              <Plus className="w-3.5 h-3.5" />
              <span>신규 규정 등록</span>
            </button>
            <button type="button" disabled={!selected || busy} onClick={() => void renameRegulation()} className="hr-btn">
              <Pencil className="w-3.5 h-3.5" />
              <span>규정명 수정</span>
            </button>
            <button type="button" disabled={!selected || busy} onClick={() => void deleteRegulation()} className="hr-btn">
              <Trash2 className="w-3.5 h-3.5 text-[var(--hr-danger)]" />
              <span>규정 삭제</span>
            </button>
          </div>
        ) : null}
      </div>

      {hits !== null ? (
        <div className="hr-grid-wrap max-h-[calc(100vh-300px)] overflow-auto">
          <table className="hr-grid">
            <thead>
              <tr>
                <th className="whitespace-nowrap">조치</th>
                <th className="whitespace-nowrap">규정명</th>
                <th className="whitespace-nowrap">조</th>
                <th className="whitespace-nowrap">항</th>
                <th className="whitespace-nowrap">명칭</th>
                <th className="whitespace-nowrap">내용</th>
                <th className="whitespace-nowrap">시행일</th>
              </tr>
            </thead>
            <tbody>
              {hits.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center text-[var(--hr-ink-muted)]">
                    검색 결과 없음
                  </td>
                </tr>
              ) : (
                hits.map((h) => (
                  <tr key={`${h.versionId}-${h.rowKey}`}>
                    <td>
                      <button type="button" className="hr-btn hr-btn-sm" onClick={() => openHit(h)}>
                        열기
                      </button>
                    </td>
                    <td className="whitespace-nowrap">
                      {h.companyName ? `${h.companyName} ` : "공통 "}
                      {h.regulationName}
                    </td>
                    <td className="whitespace-nowrap font-bold">{formatArticleLabel(h)}</td>
                    <td className="whitespace-nowrap text-center">{formatParagraphMark(h.paragraphNo)}</td>
                    <td className="whitespace-nowrap">
                      <Marked text={h.articleTitle} keywords={highlight} />
                    </td>
                    <td className="!whitespace-pre-wrap leading-relaxed">
                      <Marked text={h.content} keywords={highlight} />
                    </td>
                    <td className="whitespace-nowrap font-mono">{h.effectiveDate}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : !selected ? (
        <div className="hr-panel p-6 text-xs text-[var(--hr-ink-muted)]">등록된 규정이 없습니다.</div>
      ) : subTab === "REVISE" && canManage ? (
        <DesktopRegulationRevisionEditor
          key={`${selected.id}-${selected.updatedAt}`}
          regulation={selected}
          onListChanged={() => loadList(selected.id)}
          onError={onError}
          onNotify={onNotify}
        />
      ) : subTab === "HISTORY" ? (
        <div className="hr-grid-wrap">
          <table className="hr-grid">
            <thead>
              <tr>
                <th className="whitespace-nowrap">조치</th>
                <th className="whitespace-nowrap">차수</th>
                <th className="whitespace-nowrap">상태</th>
                <th className="whitespace-nowrap">시행일</th>
                <th className="whitespace-nowrap">조문 행</th>
                <th className="whitespace-nowrap">개정 사유</th>
                <th className="whitespace-nowrap">작성자</th>
                <th className="whitespace-nowrap">시행 처리</th>
              </tr>
            </thead>
            <tbody>
              {versions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center text-[var(--hr-ink-muted)]">
                    내용 없음
                  </td>
                </tr>
              ) : (
                versions.map((v) => (
                  <tr key={v.id}>
                    <td className="whitespace-nowrap">
                      <button
                        type="button"
                        className="hr-btn hr-btn-sm"
                        disabled={busy}
                        onClick={() => void openVersionCompare(v)}
                      >
                        대조표
                      </button>
                    </td>
                    <td className="whitespace-nowrap font-bold">{v.versionNo}차</td>
                    <td className="whitespace-nowrap">
                      <HrBadge
                        label={HR_REGULATION_VERSION_STATUS_LABELS[v.status]}
                        tone={v.status === "CURRENT" ? "accent" : v.status === "DRAFT" ? "alert" : "neutral"}
                      />
                    </td>
                    <td className="whitespace-nowrap font-mono">{v.effectiveDate || "-"}</td>
                    <td className="whitespace-nowrap font-mono">{v.clauseCount}</td>
                    <td className="!whitespace-pre-wrap">{v.revisionNote || "-"}</td>
                    <td className="whitespace-nowrap">{v.createdBy || "-"}</td>
                    <td className="whitespace-nowrap font-mono">
                      {v.publishedAt ? v.publishedAt.slice(0, 16).replace("T", " ") : "-"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
          <div className="xl:col-span-3 hr-panel p-2 max-h-[calc(100vh-300px)] overflow-auto">
            <div className="text-xs font-bold px-1 pb-1.5 border-b border-[var(--hr-border)] whitespace-nowrap">
              목차 · 조 {stats.articles}개
            </div>
            <div className="flex flex-col mt-1">
              {(() => {
                let ch = "";
                return groups.map((g) => {
                  const head = g.chapter !== ch;
                  ch = g.chapter;
                  return (
                    <React.Fragment key={g.key}>
                      {head ? (
                        <div className="text-[11px] font-bold text-[var(--hr-ink-sub)] px-1 pt-2 whitespace-nowrap truncate">
                          {g.chapter.replace(" / ", " · ")}
                        </div>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => scrollToArticle(g.rows[0].rowKey)}
                        className="text-left text-xs px-2 py-0.5 rounded hover:bg-[var(--hr-bg-sub)] whitespace-nowrap truncate"
                      >
                        {formatArticleHeading(g)}
                      </button>
                    </React.Fragment>
                  );
                });
              })()}
            </div>
          </div>

          <div ref={gridRef} className="xl:col-span-9 hr-grid-wrap max-h-[calc(100vh-300px)] overflow-auto">
            <table className="hr-grid">
              <thead>
                <tr>
                  <th className="whitespace-nowrap">조</th>
                  <th className="whitespace-nowrap">항</th>
                  <th className="whitespace-nowrap">명칭</th>
                  <th className="whitespace-nowrap">내용</th>
                  <th className="whitespace-nowrap">시행일</th>
                  <th className="whitespace-nowrap">삭제여부</th>
                </tr>
              </thead>
              <tbody>
                {!detail ? (
                  <tr>
                    <td colSpan={6} className="text-center text-[var(--hr-ink-muted)]">
                      불러오는 중
                    </td>
                  </tr>
                ) : (
                  groups.flatMap((g) => {
                    const rows = showDeleted ? g.rows : g.rows.filter((r) => !r.isDeleted);
                    if (rows.length === 0) return [];
                    const out: React.ReactNode[] = [];
                    if (g.chapter !== lastChapter) {
                      lastChapter = g.chapter;
                      out.push(
                        <tr key={`ch-${g.key}`}>
                          <td
                            colSpan={6}
                            className="font-bold bg-[var(--hr-bg-sub)] whitespace-nowrap"
                          >
                            {g.chapter.replace(" / ", " · ") || "-"}
                          </td>
                        </tr>
                      );
                    }
                    rows.forEach((c, i) => {
                      out.push(
                        <tr
                          key={c.rowKey}
                          id={`rg-${c.rowKey}`}
                          className={c.isDeleted ? "opacity-60" : ""}
                        >
                          <td className="whitespace-nowrap font-bold align-top">
                            {i === 0 ? formatArticleLabel(c) : ""}
                          </td>
                          <td className="whitespace-nowrap text-center align-top">
                            {formatParagraphMark(c.paragraphNo)}
                          </td>
                          <td className="whitespace-nowrap align-top">
                            {i === 0 ? (
                              <Marked text={c.articleTitle} keywords={highlight} />
                            ) : (
                              ""
                            )}
                          </td>
                          <td
                            className={`!whitespace-pre-wrap leading-relaxed align-top ${c.isDeleted ? "line-through" : ""}`}
                          >
                            <Marked text={c.content} keywords={highlight} />
                          </td>
                          <td className="whitespace-nowrap font-mono align-top">{c.effectiveDate}</td>
                          <td className="whitespace-nowrap align-top">
                            {c.isDeleted ? <HrBadge label="삭제" tone="alert" /> : "-"}
                          </td>
                        </tr>
                      );
                    });
                    return out;
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === "VIEW" && hits === null && selected ? (
        <div className="hr-audit-bar">
          <div className="flex flex-wrap items-center gap-4">
            <span className="whitespace-nowrap">
              {detail
                ? `${detail.version.versionNo}차 · 시행일 ${detail.version.effectiveDate || "-"} | 조 ${stats.articles}개 · 항 행 ${stats.rows}건 · 삭제 ${stats.deleted}건`
                : "불러오는 중"}
            </span>
            <label className="flex items-center gap-1.5 text-xs whitespace-nowrap">
              <input
                type="checkbox"
                checked={showDeleted}
                onChange={(e) => setShowDeleted(e.target.checked)}
              />
              <span>삭제 조문 표시</span>
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" disabled={!detail || busy} onClick={() => void exportExcel()} className="hr-btn">
              <FileSpreadsheet className="w-4 h-4" />
              <span>엑셀 내보내기</span>
            </button>
            <button type="button" disabled={!detail} onClick={printRegulation} className="hr-btn">
              <Printer className="w-4 h-4" />
              <span>출력</span>
            </button>
            <button
              type="button"
              disabled={!detail || busy}
              onClick={() => void exportPdf()}
              className="hr-btn hr-btn-primary"
            >
              <Download className="w-4 h-4" />
              <span>규정 PDF 내려받기</span>
            </button>
          </div>
        </div>
      ) : null}

      {excelModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <form
            onSubmit={submitExcelUpload}
            className="hr-panel w-full max-w-lg p-4 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">규정 엑셀 업로드</span>
              <button
                type="button"
                onClick={() => setExcelModalOpen(false)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!selected}
                onClick={() => {
                  setExcelMode("REVISE");
                  setExcelParsed(null);
                  setExcelFileName("");
                }}
                className={`hr-btn ${excelMode === "REVISE" ? "hr-btn-primary" : ""}`}
              >
                현재 규정 개정안 업로드
              </button>
              <button
                type="button"
                onClick={() => {
                  setExcelMode("NEW");
                  setExcelParsed(null);
                  setExcelFileName("");
                }}
                className={`hr-btn ${excelMode === "NEW" ? "hr-btn-primary" : ""}`}
              >
                신규 규정 엑셀 등록
              </button>
            </div>

            {excelMode === "REVISE" && selected ? (
              <div className="text-xs px-2.5 py-2 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-sub)]">
                대상 규정: <span className="font-bold">{selected.companyName ? `${selected.companyName} ` : "공통 "}{selected.name}</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <HrField label="규정명" required>
                  <input
                    type="text"
                    value={excelName}
                    onChange={(e) => setExcelName(e.target.value)}
                    className="hr-input w-full"
                  />
                </HrField>
                <HrField label="구분">
                  <input
                    type="text"
                    value={excelCategory}
                    onChange={(e) => setExcelCategory(e.target.value)}
                    className="hr-input w-full"
                  />
                </HrField>
                <HrField label="소속 회사">
                  <select
                    value={excelCompanyId}
                    onChange={(e) => setExcelCompanyId(e.target.value)}
                    className="hr-select w-full"
                  >
                    <option value="">공통</option>
                    {data.companies.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </HrField>
                <HrField label="시행일">
                  <input
                    type="date"
                    value={excelEffDate}
                    onChange={(e) => setExcelEffDate(e.target.value)}
                    className="hr-input w-full"
                  />
                </HrField>
              </div>
            )}

            {excelMode === "REVISE" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <HrField label="시행일">
                  <input
                    type="date"
                    value={excelEffDate}
                    onChange={(e) => setExcelEffDate(e.target.value)}
                    className="hr-input w-full"
                  />
                </HrField>
                <HrField label="개정 사유">
                  <input
                    type="text"
                    value={excelNote}
                    onChange={(e) => setExcelNote(e.target.value)}
                    className="hr-input w-full"
                  />
                </HrField>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <HrField label="제정 사유">
                  <input
                    type="text"
                    value={excelNote}
                    onChange={(e) => setExcelNote(e.target.value)}
                    className="hr-input w-full"
                  />
                </HrField>
                <label className="flex items-center gap-1.5 text-xs whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={excelPublishNow}
                    onChange={(e) => setExcelPublishNow(e.target.checked)}
                  />
                  <span>업로드 후 즉시 시행</span>
                </label>
              </div>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold whitespace-nowrap">엑셀 파일 (.xlsx)</span>
                <button
                  type="button"
                  onClick={() => void downloadRegulationTemplateXlsx()}
                  className="hr-btn hr-btn-sm"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>양식 내려받기</span>
                </button>
              </div>
              <input
                ref={excelFileInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={(e) => void handleExcelFileSelect(e)}
                className="hidden"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={excelParsing}
                  onClick={() => excelFileInputRef.current?.click()}
                  className="hr-btn whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{excelParsing ? "읽는 중" : "파일 선택"}</span>
                </button>
                <span className="text-xs text-[var(--hr-ink-muted)] truncate">
                  {excelFileName || "선택된 파일 없음"}
                </span>
              </div>
              {excelParsed ? (
                <div className="text-xs px-2.5 py-2 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-sub)]">
                  인식 조문 {excelParsed.summary.total}행
                  {excelMode === "REVISE"
                    ? ` · 현행 매칭 ${excelParsed.summary.matched}행 · 신규 행 ${excelParsed.summary.added}행`
                    : ""}
                  {excelParsed.summary.deleted > 0
                    ? ` · 삭제 표시 ${excelParsed.summary.deleted}행`
                    : ""}
                </div>
              ) : null}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hr-border)]">
              <button
                type="button"
                onClick={() => setExcelModalOpen(false)}
                className="hr-btn"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={busy || !excelParsed}
                className="hr-btn hr-btn-primary"
              >
                업로드 반영
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {createOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <form
            onSubmit={createRegulation}
            className="hr-panel w-full max-w-md p-4 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">신규 규정 등록</span>
              <button type="button" onClick={() => setCreateOpen(false)} className="hr-btn hr-btn-sm">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <HrField label="규정명" required>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>
            <HrField label="구분">
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>
            <HrField label="소속 회사">
              <select
                value={newCompanyId}
                onChange={(e) => setNewCompanyId(e.target.value)}
                className="hr-select w-full"
              >
                <option value="">공통</option>
                {data.companies.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </HrField>
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hr-border)]">
              <button type="button" onClick={() => setCreateOpen(false)} className="hr-btn">
                취소
              </button>
              <button type="submit" disabled={busy} className="hr-btn hr-btn-primary">
                규정 등록
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {compare ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <div className="hr-panel w-full max-w-6xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">{compare.title} 신구조문 대조표</span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={printCompare} className="hr-btn">
                  <Printer className="w-3.5 h-3.5" />
                  <span>출력</span>
                </button>
                <button type="button" disabled={busy} onClick={() => void pdfCompare()} className="hr-btn">
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF 내려받기</span>
                </button>
                <button type="button" onClick={() => setCompare(null)} className="hr-btn hr-btn-sm">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <HrRegulationCompareTable
              items={compare.items}
              onlyChanged
              oldLabel={compare.oldLabel}
              newLabel={compare.newLabel}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default DesktopRegulationView;

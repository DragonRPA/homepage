"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import {
  formatArticleHeading,
  formatArticleLabel,
  formatParagraphMark,
  groupByArticle,
  splitByKeywords,
  splitKeywords,
} from "@/lib/hrRegulationDomain";
import type {
  HrRegulationDetail,
  HrRegulationSearchHit,
  HrRegulationSummary,
} from "@/lib/hrRegulationTypes";
import { HrField } from "../shared/HrSharedUi";

function Marked({ text, keywords }: { text: string; keywords: string[] }) {
  return (
    <>
      {splitByKeywords(text, keywords).map((p, i) =>
        p.hit ? (
          <mark
            key={i}
            style={{ background: "var(--hr-accent)", color: "var(--hr-on-accent)" }}
          >
            {p.text}
          </mark>
        ) : (
          <React.Fragment key={i}>{p.text}</React.Fragment>
        )
      )}
    </>
  );
}

export function MobileRegulationSection({
  onError,
}: {
  onError: (message: string) => void;
}) {
  const [list, setList] = useState<HrRegulationSummary[]>([]);
  const [regId, setRegId] = useState<number | null>(null);
  const [detail, setDetail] = useState<HrRegulationDetail | null>(null);
  const [queryInput, setQueryInput] = useState("");
  const [hits, setHits] = useState<HrRegulationSearchHit[] | null>(null);
  const [keywords, setKeywords] = useState<string[]>([]);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    hrApiFetch<{ success: true; regulations: HrRegulationSummary[] }>("/api/hr/regulations")
      .then((res) => {
        setList(res.regulations);
        setRegId((prev) => prev ?? res.regulations[0]?.id ?? null);
      })
      .catch((err) => onError(err instanceof Error ? err.message : "규정 목록 조회 실패"));
  }, [onError]);

  const selected = useMemo(() => list.find((r) => r.id === regId) ?? null, [list, regId]);

  useEffect(() => {
    let alive = true;
    setDetail(null);
    if (!selected?.currentVersionId) return;
    hrApiFetch<{ success: true; detail: HrRegulationDetail }>(
      `/api/hr/regulations?versionId=${selected.currentVersionId}`
    )
      .then((res) => {
        if (alive) setDetail(res.detail);
      })
      .catch((err) => onError(err instanceof Error ? err.message : "규정 조회 실패"));
    return () => {
      alive = false;
    };
  }, [selected?.currentVersionId, onError]);

  useEffect(() => {
    if (!focusKey || !detail) return;
    const t = window.setTimeout(() => {
      document.getElementById(`mrg-${focusKey}`)?.scrollIntoView({ block: "start" });
      setFocusKey(null);
    }, 60);
    return () => window.clearTimeout(t);
  }, [focusKey, detail]);

  const groups = useMemo(() => (detail ? groupByArticle(detail.clauses) : []), [detail]);

  const chapters = useMemo(() => {
    const out: Array<{ name: string; items: typeof groups }> = [];
    for (const g of groups) {
      const rows = g.rows.filter((r) => !r.isDeleted);
      if (rows.length === 0) continue;
      const last = out[out.length - 1];
      const item = { ...g, rows };
      if (last && last.name === g.chapter) last.items.push(item);
      else out.push({ name: g.chapter, items: [item] });
    }
    return out;
  }, [groups]);

  const runSearch = useCallback(async () => {
    const q = queryInput.trim();
    if (!q) {
      setHits(null);
      setKeywords([]);
      return;
    }
    setBusy(true);
    try {
      const qs = new URLSearchParams({ q });
      if (selected) {
        qs.set(
          "companyId",
          selected.companyId !== null ? String(selected.companyId) : "COMMON"
        );
      }
      const res = await hrApiFetch<{ success: true; hits: HrRegulationSearchHit[] }>(
        `/api/hr/regulations?${qs.toString()}`
      );
      setHits(res.hits);
      setKeywords(splitKeywords(q));
    } catch (err) {
      onError(err instanceof Error ? err.message : "규정 검색 실패");
    } finally {
      setBusy(false);
    }
  }, [queryInput, selected, onError]);

  const openHit = (h: HrRegulationSearchHit) => {
    setHits(null);
    setRegId(h.regulationId);
    setFocusKey(h.rowKey);
  };

  return (
    <section className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-3">
      <HrField label="규정">
        <select
          value={regId ?? ""}
          onChange={(e) => {
            setRegId(Number(e.target.value) || null);
            setHits(null);
          }}
          className="hr-select w-full"
        >
          {list.length === 0 ? <option value="">규정 없음</option> : null}
          {list.map((r) => (
            <option key={r.id} value={r.id}>
              {r.companyName ? `${r.companyName} ` : "공통 "}
              {r.name}
            </option>
          ))}
        </select>
      </HrField>

      <HrField label="키워드 검색">
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void runSearch();
            }}
            className="hr-input w-full"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void runSearch()}
            className="hr-btn hr-btn-primary shrink-0"
          >
            <Search className="w-3.5 h-3.5" />
            <span>검색</span>
          </button>
          {hits !== null ? (
            <button
              type="button"
              onClick={() => {
                setHits(null);
                setQueryInput("");
                setKeywords([]);
              }}
              className="hr-btn shrink-0"
              aria-label="검색 해제"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : null}
        </div>
      </HrField>

      {hits !== null ? (
        <div className="flex flex-col gap-2">
          <div className="text-[11px] text-[var(--hr-muted)] whitespace-nowrap">
            검색 결과 {hits.length}건
          </div>
          {hits.map((h) => (
            <button
              key={`${h.versionId}-${h.rowKey}`}
              type="button"
              onClick={() => openHit(h)}
              className="text-left p-2.5 border border-[var(--hr-line)] rounded flex flex-col gap-1"
            >
              <span className="text-[11px] text-[var(--hr-muted)] truncate">
                {h.companyName ? `${h.companyName} ` : "공통 "}
                {h.regulationName}
              </span>
              <span className="text-xs font-bold text-[var(--hr-ink)]">
                {formatArticleLabel(h)}
                {h.articleTitle ? `(${h.articleTitle})` : ""} {formatParagraphMark(h.paragraphNo)}
              </span>
              <span className="text-xs leading-relaxed text-[var(--hr-ink)] whitespace-pre-wrap">
                <Marked text={h.content} keywords={keywords} />
              </span>
            </button>
          ))}
        </div>
      ) : !selected ? (
        <div className="py-6 text-center text-xs text-[var(--hr-muted)]">등록된 규정이 없습니다.</div>
      ) : !detail ? (
        <div className="py-6 text-center text-xs text-[var(--hr-muted)]">불러오는 중</div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <div className="text-[11px] text-[var(--hr-muted)] whitespace-nowrap">
            {detail.version.versionNo}차 · 시행일 {detail.version.effectiveDate || "-"} · 조{" "}
            {groups.length}개
          </div>
          {chapters.map((ch) => (
            <details
              key={`${ch.name}-${focusKey ?? ""}`}
              open={ch.items.some((g) => g.rows.some((r) => r.rowKey === focusKey)) || undefined}
              className="border border-[var(--hr-line)] rounded"
            >
              <summary className="px-2.5 py-2 text-xs font-bold text-[var(--hr-ink)] cursor-pointer">
                {ch.name.replace(" / ", " · ") || "-"}
              </summary>
              <div className="flex flex-col divide-y divide-[var(--hr-line)] border-t border-[var(--hr-line)]">
                {ch.items.map((g) => (
                  <details
                    key={`${g.key}-${focusKey ?? ""}`}
                    open={g.rows.some((r) => r.rowKey === focusKey) || undefined}
                  >
                    <summary className="px-3 py-2 text-xs text-[var(--hr-ink)] cursor-pointer">
                      {formatArticleHeading(g)}
                    </summary>
                    <div className="px-3 pb-2.5 flex flex-col gap-1.5">
                      {g.rows.map((r) => (
                        <div
                          key={r.rowKey}
                          id={`mrg-${r.rowKey}`}
                          className="text-xs leading-relaxed whitespace-pre-wrap text-[var(--hr-ink)]"
                        >
                          {r.paragraphNo > 0 ? `${formatParagraphMark(r.paragraphNo)} ` : ""}
                          <Marked text={r.content} keywords={keywords} />
                        </div>
                      ))}
                    </div>
                  </details>
                ))}
              </div>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}

export default MobileRegulationSection;

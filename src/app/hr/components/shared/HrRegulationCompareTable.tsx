"use client";

import React, { useMemo } from "react";
import {
  formatArticleHeading,
  formatParagraphMark,
  wordDiff,
  type HrDiffPart,
} from "@/lib/hrRegulationDomain";
import {
  HR_CLAUSE_CHANGE_LABELS,
  type HrClauseChangeStatus,
  type HrClauseDiffItem,
  type HrRegulationClause,
} from "@/lib/hrRegulationTypes";

export const HR_DIFF_ROW_TINT: Record<HrClauseChangeStatus, string> = {
  SAME: "",
  ADDED: "bg-[#e6f4ea]",
  MODIFIED: "bg-[#fff4cc]",
  DELETED: "bg-[#fde7e9]",
};

export const HR_DIFF_BADGE_TINT: Record<HrClauseChangeStatus, string> = {
  SAME: "border-[var(--hr-border)] text-[var(--hr-ink-muted)]",
  ADDED: "border-[#2e7d32] text-[#2e7d32] bg-[#e6f4ea]",
  MODIFIED: "border-[#a37800] text-[#7a5a00] bg-[#fff4cc]",
  DELETED: "border-[#c62828] text-[#c62828] bg-[#fde7e9]",
};

export function HrDiffParts({
  parts,
  kind,
}: {
  parts: HrDiffPart[];
  kind: "ins" | "rem";
}) {
  return (
    <>
      {parts.map((p, i) =>
        p.changed ? (
          <span
            key={i}
            className={
              kind === "ins"
                ? "bg-[#b7e1c1]"
                : "bg-[#f5b5bb] line-through"
            }
          >
            {p.text}
          </span>
        ) : (
          <React.Fragment key={i}>{p.text}</React.Fragment>
        )
      )}
    </>
  );
}

export function clauseHeadText(c: HrRegulationClause): string {
  return `${formatArticleHeading(c)}${
    c.paragraphNo > 0 ? ` ${formatParagraphMark(c.paragraphNo)}` : ""
  }`;
}

export function HrRegulationCompareTable({
  items,
  onlyChanged = true,
  oldLabel = "현행",
  newLabel = "개정안",
}: {
  items: HrClauseDiffItem[];
  onlyChanged?: boolean;
  oldLabel?: string;
  newLabel?: string;
}) {
  const rows = useMemo(
    () => (onlyChanged ? items.filter((i) => i.status !== "SAME") : items),
    [items, onlyChanged]
  );

  return (
    <div className="hr-grid-wrap max-h-[calc(100vh-330px)] overflow-auto">
      <table className="hr-grid">
        <thead>
          <tr>
            <th className="whitespace-nowrap w-20">구분</th>
            <th className="whitespace-nowrap">{oldLabel}</th>
            <th className="whitespace-nowrap">{newLabel}</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={3} className="text-center text-[var(--hr-ink-muted)]">
                변경 사항 없음
              </td>
            </tr>
          ) : (
            rows.map((it) => {
              const o = it.oldRow;
              const n = it.newRow;
              const wd =
                it.status === "MODIFIED" && o && n
                  ? wordDiff(o.content, n.content)
                  : null;
              return (
                <tr key={it.rowKey} className={HR_DIFF_ROW_TINT[it.status]}>
                  <td className="align-top whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-1.5 h-5 rounded border text-[11px] font-semibold ${HR_DIFF_BADGE_TINT[it.status]}`}
                    >
                      {HR_CLAUSE_CHANGE_LABELS[it.status]}
                    </span>
                    {it.kinds.length > 0 && it.status === "MODIFIED" ? (
                      <div className="text-[10px] text-[var(--hr-ink-muted)] whitespace-nowrap mt-0.5">
                        {it.kinds.join("·")}
                      </div>
                    ) : null}
                  </td>
                  <td className="align-top !whitespace-pre-wrap leading-relaxed">
                    {o ? (
                      <>
                        <div className="font-bold whitespace-nowrap">{clauseHeadText(o)}</div>
                        {wd ? <HrDiffParts parts={wd.left} kind="rem" /> : o.content}
                      </>
                    ) : null}
                  </td>
                  <td className="align-top !whitespace-pre-wrap leading-relaxed">
                    {it.status === "DELETED" ? (
                      <span className="font-bold">삭제</span>
                    ) : n ? (
                      <>
                        <div className="font-bold whitespace-nowrap">{clauseHeadText(n)}</div>
                        {wd ? <HrDiffParts parts={wd.right} kind="ins" /> : n.content}
                      </>
                    ) : null}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

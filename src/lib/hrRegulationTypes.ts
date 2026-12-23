/**
 * /hr 규정 관리 타입 정의
 * - 규정(hr_sa_regulations) > 차수(hr_sa_regulation_versions) > 조문 행(hr_sa_regulation_clauses)
 * - 조문 행 1건 = 조 1개의 항 1개 (항이 없는 조는 paragraphNo 0)
 */

export type HrRegulationVersionStatus = "CURRENT" | "DRAFT" | "SUPERSEDED";

export const HR_REGULATION_VERSION_STATUS_LABELS: Record<
  HrRegulationVersionStatus,
  string
> = {
  CURRENT: "시행",
  DRAFT: "개정 초안",
  SUPERSEDED: "종료",
};

export interface HrRegulationSummary {
  id: number;
  companyId: number | null;
  companyName: string;
  regCode: string;
  name: string;
  category: string;
  currentVersionId: number | null;
  currentVersionNo: number | null;
  effectiveDate: string;
  draftVersionId: number | null;
  draftVersionNo: number | null;
  clauseCount: number;
  articleCount: number;
  versionCount: number;
  updatedAt: string;
}

export interface HrRegulationClause {
  rowKey: string;
  sortOrder: number;
  chapter: string;
  articleNo: number;
  articleSub: number;
  articleTitle: string;
  paragraphNo: number;
  content: string;
  effectiveDate: string;
  isDeleted: boolean;
}

export interface HrRegulationVersion {
  id: number;
  regulationId: number;
  versionNo: number;
  status: HrRegulationVersionStatus;
  effectiveDate: string;
  revisionNote: string;
  createdBy: string;
  createdAt: string;
  publishedAt: string | null;
  clauseCount: number;
}

export interface HrRegulationHead {
  id: number;
  name: string;
  companyId: number | null;
  companyName: string;
  regCode: string;
  category: string;
}

export interface HrRegulationDetail {
  regulation: HrRegulationHead;
  version: HrRegulationVersion;
  clauses: HrRegulationClause[];
}

export interface HrRegulationSearchHit {
  regulationId: number;
  regulationName: string;
  companyName: string;
  versionId: number;
  versionNo: number;
  rowKey: string;
  chapter: string;
  articleNo: number;
  articleSub: number;
  articleTitle: string;
  paragraphNo: number;
  content: string;
  effectiveDate: string;
}

export type HrClauseChangeStatus = "SAME" | "ADDED" | "MODIFIED" | "DELETED";

export const HR_CLAUSE_CHANGE_LABELS: Record<HrClauseChangeStatus, string> = {
  SAME: "유지",
  ADDED: "신설",
  MODIFIED: "개정",
  DELETED: "삭제",
};

export interface HrClauseDiffItem {
  rowKey: string;
  status: HrClauseChangeStatus;
  oldRow: HrRegulationClause | null;
  newRow: HrRegulationClause | null;
  kinds: string[];
}

export interface HrClauseDiffResult {
  items: HrClauseDiffItem[];
  statusByKey: Record<string, HrClauseChangeStatus>;
  oldByKey: Record<string, HrRegulationClause>;
  counts: { added: number; modified: number; deleted: number; same: number };
}

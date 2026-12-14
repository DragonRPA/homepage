"use client";

import React, { useMemo, useState } from "react";
import {
  SCM_STATUS_LABELS,
  type ScmPoHeader,
  type ScmPoStatus,
  type ScmTaxInvoice,
} from "@/lib/scmDemoTypes";
import { ScmField } from "@/app/scm/components/shared/ScmSharedUi";
import { exportScmExcelSheets, fmtKrw, fmtNum } from "@/lib/scmClientApi";
import type { ScmHqViewProps } from "./HqDashboardAndApproval";
import {
  HqTaxDiffApproveModal,
  HqTaxInvoiceUpsertModal,
} from "./HqTaxReconcileModals";

type SettlementSubTab = "AGGREGATE" | "TAX_RECONCILE";
type PeriodUnit = "DAILY" | "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";
type AmountBasis = "CONFIRMED" | "ORDERED";
type DimensionType = "VENDOR" | "ITEM" | "ORG";

function computeDefaultFromDt(pos: ScmPoHeader[], currentDateKst: string): string {
  const dates = pos
    .filter((p) => p.status !== "DRAFT" && (p.lastGrDt || p.poDt))
    .map((p) => p.lastGrDt || p.poDt)
    .sort();
  const fallback = `${currentDateKst.slice(0, 4)}-01-01`;
  if (dates.length === 0) return fallback;
  return dates[0] < fallback ? dates[0] : fallback;
}

function computeDefaultToDt(pos: ScmPoHeader[], currentDateKst: string): string {
  const dates = pos
    .filter((p) => p.status !== "DRAFT" && (p.lastGrDt || p.poDt))
    .map((p) => p.lastGrDt || p.poDt)
    .sort();
  if (dates.length === 0) return currentDateKst;
  const maxDt = dates[dates.length - 1];
  return maxDt > currentDateKst ? maxDt : currentDateKst;
}

function formatPeriodBucket(dateStr: string, unit: PeriodUnit): string {
  if (!dateStr || dateStr.length < 10) return "-";
  const [yStr, mStr, dStr] = dateStr.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  switch (unit) {
    case "DAILY":
      return dateStr;
    case "WEEKLY":
      return `${yStr}-${mStr} ${Math.ceil(d / 7)}주차`;
    case "MONTHLY":
      return `${yStr}-${mStr}`;
    case "QUARTERLY":
      return `${y}년 ${Math.ceil(m / 3)}분기`;
    case "YEARLY":
      return `${y}년`;
  }
}

function prevYearMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, "0")}`;
}

export default function HqSettlementPanel({
  data,
  onNavigate,
  busy,
  onAction,
  onShowError,
}: ScmHqViewProps) {
  const [fromDt, setFromDt] = useState<string>(() =>
    computeDefaultFromDt(data.pos, data.currentDateKst)
  );
  const [toDt, setToDt] = useState<string>(() =>
    computeDefaultToDt(data.pos, data.currentDateKst)
  );
  const [orgFilter, setOrgFilter] = useState<string>("ALL");
  const [vendorFilter, setVendorFilter] = useState<string>("ALL");
  const [keyword, setKeyword] = useState<string>("");
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const [settlementSubTab, setSettlementSubTab] =
    useState<SettlementSubTab>("AGGREGATE");
  const [periodUnit, setPeriodUnit] = useState<PeriodUnit>("MONTHLY");
  const [amountBasis, setAmountBasis] = useState<AmountBasis>("CONFIRMED");
  const [dimension, setDimension] = useState<DimensionType>("VENDOR");
  const [expandedAggKey, setExpandedAggKey] = useState<string | null>(null);

  const availableYearMonths = useMemo(() => {
    const curYm = data.currentDateKst.slice(0, 7);
    const ymSet = new Set<string>([curYm, prevYearMonth(curYm)]);
    for (const p of data.pos) {
      if (p.poDt) ymSet.add(p.poDt.slice(0, 7));
      if (p.lastGrDt) ymSet.add(p.lastGrDt.slice(0, 7));
    }
    for (const t of data.taxInvoices) {
      if (t.yearMonth) ymSet.add(t.yearMonth);
    }
    for (const l of data.periodLocks) {
      if (l.yearMonth) ymSet.add(l.yearMonth);
    }
    return Array.from(ymSet).sort((a, b) => b.localeCompare(a));
  }, [data.currentDateKst, data.pos, data.taxInvoices, data.periodLocks]);

  const [reconcileYm, setReconcileYm] = useState<string>(() => {
    const curYm = data.currentDateKst.slice(0, 7);
    if (data.taxInvoices.some((t) => t.yearMonth === curYm)) return curYm;
    if (data.taxInvoices.length > 0) return data.taxInvoices[0].yearMonth;
    return curYm;
  });

  const [taxModalOpen, setTaxModalOpen] = useState<boolean>(false);
  const [taxEditId, setTaxEditId] = useState<number | undefined>(undefined);
  const [taxVendorCd, setTaxVendorCd] = useState<string>("");
  const [taxIssueDt, setTaxIssueDt] = useState<string>(data.currentDateKst);
  const [taxDocKind, setTaxDocKind] = useState<
    "전자세금계산서(과세)" | "전자계산서(면세)"
  >("전자세금계산서(과세)");
  const [taxApprovalNo, setTaxApprovalNo] = useState<string>("");
  const [taxSupplyAmt, setTaxSupplyAmt] = useState<string>("0");
  const [taxVatAmt, setTaxVatAmt] = useState<string>("0");
  const [taxDiffApprovedYn, setTaxDiffApprovedYn] = useState<"Y" | "N">("N");
  const [taxDiffMemo, setTaxDiffMemo] = useState<string>("");

  const [diffApproveTarget, setDiffApproveTarget] = useState<{
    taxInv: ScmTaxInvoice;
    confTotal: number;
    diffAmt: number;
  } | null>(null);
  const [diffApproveMemo, setDiffApproveMemo] = useState<string>("");

  const resetFilters = () => {
    setFromDt(computeDefaultFromDt(data.pos, data.currentDateKst));
    setToDt(computeDefaultToDt(data.pos, data.currentDateKst));
    setOrgFilter("ALL");
    setVendorFilter("ALL");
    setKeyword("");
  };

  // 서브탭 1: 기간·차원별 매입 집계
  const settlementAgg = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    const eligiblePos = data.pos.filter((p) => {
      if (p.status === "DRAFT" || p.status === "REJ" || p.status === "CANCEL") {
        return false;
      }
      if (
        amountBasis === "CONFIRMED" &&
        p.status !== "PART" &&
        p.status !== "RCV" &&
        p.status !== "DONE"
      ) {
        return false;
      }
      const baseDt = amountBasis === "CONFIRMED" ? p.lastGrDt || p.poDt : p.poDt;
      if (fromDt && baseDt < fromDt) return false;
      if (toDt && baseDt > toDt) return false;
      if (orgFilter !== "ALL" && p.orgCd !== orgFilter) return false;
      if (vendorFilter !== "ALL" && p.vendorCd !== vendorFilter) return false;
      return true;
    });

    const vendorBizMap = new Map(
      data.vendors.map((v) => [v.vendorCd, v.bizNo] as const)
    );

    const flatRecords: Array<{
      poNo: string;
      baseDt: string;
      bucket: string;
      orgCd: string;
      orgNm: string;
      brand: string;
      vendorCd: string;
      vendorNm: string;
      bizNo: string;
      itemCd: string;
      itemNm: string;
      spec: string;
      unit: string;
      taxType: "TAX" | "FREE";
      qty: number;
      unitPrice: number;
      supplyAmt: number;
      vatAmt: number;
      totalAmt: number;
      status: ScmPoStatus;
    }> = [];

    for (const po of eligiblePos) {
      const baseDt = amountBasis === "CONFIRMED" ? po.lastGrDt || po.poDt : po.poDt;
      const bucket = formatPeriodBucket(baseDt, periodUnit);
      for (const line of po.lines) {
        if (kw) {
          const hit =
            line.itemNm.toLowerCase().includes(kw) ||
            line.itemCd.toLowerCase().includes(kw) ||
            line.matNm.toLowerCase().includes(kw) ||
            po.vendorNm.toLowerCase().includes(kw) ||
            po.orgNm.toLowerCase().includes(kw) ||
            po.poNo.toLowerCase().includes(kw);
          if (!hit) continue;
        }
        const qty = amountBasis === "CONFIRMED" ? line.netRcvQty : line.qty;
        const supplyAmt =
          amountBasis === "CONFIRMED" ? line.confSupplyAmt : line.supplyAmt;
        const vatAmt = amountBasis === "CONFIRMED" ? line.confVatAmt : line.vatAmt;
        const totalAmt = amountBasis === "CONFIRMED" ? line.confAmt : line.amt;
        if (amountBasis === "CONFIRMED" && qty <= 0 && totalAmt <= 0) continue;

        flatRecords.push({
          poNo: po.poNo,
          baseDt,
          bucket,
          orgCd: po.orgCd,
          orgNm: po.orgNm,
          brand: po.brand,
          vendorCd: po.vendorCd,
          vendorNm: po.vendorNm,
          bizNo: vendorBizMap.get(po.vendorCd) || "",
          itemCd: line.itemCd,
          itemNm: line.itemNm,
          spec: line.spec,
          unit: line.unit,
          taxType: line.taxType,
          qty,
          unitPrice: line.unitPrice,
          supplyAmt,
          vatAmt,
          totalAmt,
          status: po.status,
        });
      }
    }

    const groupMap = new Map<
      string,
      {
        key: string;
        bucket: string;
        dimCode: string;
        dimName: string;
        subMeta: string;
        poNos: Set<string>;
        qty: number;
        supplyAmt: number;
        vatAmt: number;
        totalAmt: number;
        childrenMap: Map<
          string,
          {
            code: string;
            name: string;
            subInfo: string;
            poNos: Set<string>;
            qty: number;
            supplyAmt: number;
            vatAmt: number;
            totalAmt: number;
          }
        >;
      }
    >();

    for (const r of flatRecords) {
      const dimCode =
        dimension === "VENDOR"
          ? r.vendorCd
          : dimension === "ITEM"
          ? r.itemCd
          : r.orgCd;
      const dimName =
        dimension === "VENDOR"
          ? r.vendorNm
          : dimension === "ITEM"
          ? r.itemNm
          : r.orgNm;
      const subMeta =
        dimension === "VENDOR"
          ? r.bizNo || "-"
          : dimension === "ITEM"
          ? `${r.spec} (${r.unit} · ${r.taxType === "TAX" ? "과세" : "면세"})`
          : r.brand;
      const key = `${r.bucket}__${dimCode}`;

      let agg = groupMap.get(key);
      if (!agg) {
        agg = {
          key,
          bucket: r.bucket,
          dimCode,
          dimName,
          subMeta,
          poNos: new Set<string>(),
          qty: 0,
          supplyAmt: 0,
          vatAmt: 0,
          totalAmt: 0,
          childrenMap: new Map(),
        };
        groupMap.set(key, agg);
      }
      agg.poNos.add(r.poNo);
      agg.qty += r.qty;
      agg.supplyAmt += r.supplyAmt;
      agg.vatAmt += r.vatAmt;
      agg.totalAmt += r.totalAmt;

      const childCode = dimension === "VENDOR" ? r.itemCd : r.vendorCd;
      const childName = dimension === "VENDOR" ? r.itemNm : r.vendorNm;
      const childSub =
        dimension === "VENDOR" ? `${r.spec} (${r.unit})` : r.bizNo || r.orgNm;
      let ch = agg.childrenMap.get(childCode);
      if (!ch) {
        ch = {
          code: childCode,
          name: childName,
          subInfo: childSub,
          poNos: new Set<string>(),
          qty: 0,
          supplyAmt: 0,
          vatAmt: 0,
          totalAmt: 0,
        };
        agg.childrenMap.set(childCode, ch);
      }
      ch.poNos.add(r.poNo);
      ch.qty += r.qty;
      ch.supplyAmt += r.supplyAmt;
      ch.vatAmt += r.vatAmt;
      ch.totalAmt += r.totalAmt;
    }

    const totalPoNos = new Set(flatRecords.map((r) => r.poNo));
    const grandSupply = flatRecords.reduce((s, r) => s + r.supplyAmt, 0);
    const grandVat = flatRecords.reduce((s, r) => s + r.vatAmt, 0);
    const grandTotal = flatRecords.reduce((s, r) => s + r.totalAmt, 0);

    const rows = Array.from(groupMap.values())
      .map((g) => ({
        key: g.key,
        bucket: g.bucket,
        dimCode: g.dimCode,
        dimName: g.dimName,
        subMeta: g.subMeta,
        poCount: g.poNos.size,
        qty: g.qty,
        supplyAmt: g.supplyAmt,
        vatAmt: g.vatAmt,
        totalAmt: g.totalAmt,
        sharePct:
          grandTotal > 0 ? Math.round((g.totalAmt / grandTotal) * 1000) / 10 : 0,
        children: Array.from(g.childrenMap.values())
          .map((c) => ({
            childKey: c.code,
            code: c.code,
            name: c.name,
            subInfo: c.subInfo,
            poCount: c.poNos.size,
            qty: c.qty,
            supplyAmt: c.supplyAmt,
            vatAmt: c.vatAmt,
            totalAmt: c.totalAmt,
          }))
          .sort((a, b) => b.totalAmt - a.totalAmt),
      }))
      .sort((a, b) =>
        a.bucket !== b.bucket
          ? b.bucket.localeCompare(a.bucket)
          : b.totalAmt - a.totalAmt
      );

    return {
      rows,
      flatRecords,
      poCount: totalPoNos.size,
      lineCount: flatRecords.length,
      grandSupply,
      grandVat,
      grandTotal,
    };
  }, [
    data.pos,
    data.vendors,
    amountBasis,
    periodUnit,
    dimension,
    fromDt,
    toDt,
    orgFilter,
    vendorFilter,
    keyword,
  ]);

  const handleExport2SheetSettlement = async () => {
    try {
      const dimTitle =
        dimension === "VENDOR" ? "공급업체" : dimension === "ITEM" ? "품목" : "발주처";
      const sheet1 = settlementAgg.rows.map((r) => ({
        집계기간: r.bucket,
        집계기준: amountBasis === "CONFIRMED" ? "확정(입고)" : "발주",
        차원구분: dimTitle,
        코드: r.dimCode,
        명칭: r.dimName,
        보조정보: r.subMeta,
        발주건수: r.poCount,
        수량합계: r.qty,
        공급가액: r.supplyAmt,
        부가세: r.vatAmt,
        합계금액: r.totalAmt,
        비중퍼센트: r.sharePct,
      }));
      const sheet2 = settlementAgg.flatRecords.map((f) => ({
        기준일자: f.baseDt,
        집계기간: f.bucket,
        발주번호: f.poNo,
        진행상태: SCM_STATUS_LABELS[f.status],
        발주처코드: f.orgCd,
        발주처명: f.orgNm,
        브랜드: f.brand,
        공급업체코드: f.vendorCd,
        공급업체명: f.vendorNm,
        사업자번호: f.bizNo,
        품목코드: f.itemCd,
        품목명: f.itemNm,
        규격: f.spec,
        단위: f.unit,
        과세구분: f.taxType === "TAX" ? "과세" : "면세",
        수량: f.qty,
        단가: f.unitPrice,
        공급가액: f.supplyAmt,
        부가세: f.vatAmt,
        합계금액: f.totalAmt,
      }));
      await exportScmExcelSheets(
        `매입정산집계_${periodUnit}_${data.currentDateKst}.xlsx`,
        [
          { sheetName: "정산집계", rows: sheet1 },
          { sheetName: "발주입고상세", rows: sheet2 },
        ]
      );
    } catch (err: unknown) {
      onShowError(
        err instanceof Error ? err.message : "엑셀 파일 생성에 실패했습니다."
      );
    }
  };

  // 서브탭 2: 매입 세금계산서 1:1 대사 (백엔드 syncPeriodLockSummary의 status='DONE' 기준 100% 일치)
  const reconcileSummary = useMemo(() => {
    const lockRecord =
      data.periodLocks.find((l) => l.yearMonth === reconcileYm) || null;
    const isLocked = lockRecord?.lockedYn === "Y";
    const paymentStatus = lockRecord?.paymentStatus || "미요청";

    const ymDonePos = data.pos.filter(
      (p) =>
        p.status === "DONE" && (p.lastGrDt || p.poDt).slice(0, 7) === reconcileYm
    );
    const ymPendingRcvPos = data.pos.filter(
      (p) =>
        p.status === "RCV" && (p.lastGrDt || p.poDt).slice(0, 7) === reconcileYm
    );
    const ymTaxInvs = data.taxInvoices.filter((t) => t.yearMonth === reconcileYm);

    const vendorCdSet = new Set<string>();
    ymDonePos.forEach((p) => vendorCdSet.add(p.vendorCd));
    ymTaxInvs.forEach((t) => vendorCdSet.add(t.vendorCd));

    const vendorRows = Array.from(vendorCdSet)
      .map((vCd) => {
        const vendor = data.vendors.find((v) => v.vendorCd === vCd);
        const vPos = ymDonePos.filter((p) => p.vendorCd === vCd);
        const vTaxList = ymTaxInvs.filter((t) => t.vendorCd === vCd);

        const confSupply = vPos.reduce(
          (s, p) => s + (p.confSupplyAmt ?? p.poSupplyAmt),
          0
        );
        const confVat = vPos.reduce((s, p) => s + (p.confVatAmt ?? p.poVatAmt), 0);
        const confTotal = vPos.reduce((s, p) => s + (p.confAmt ?? p.poAmt), 0);

        const taxSupply = vTaxList.reduce((s, t) => s + t.supplyAmt, 0);
        const taxVat = vTaxList.reduce((s, t) => s + t.vatAmt, 0);
        const taxTotal = vTaxList.reduce((s, t) => s + t.totalAmt, 0);
        const diffAmt = taxTotal - confTotal;

        const hasTax = vTaxList.length > 0;
        const primaryTaxInv = vTaxList[0] || null;
        const anyApproved =
          hasTax && vTaxList.some((t) => t.diffApprovedYn === "Y");

        let diffState: "MATCHED" | "APPROVED" | "UNMATCHED" = "UNMATCHED";
        if ((hasTax && diffAmt === 0) || (confTotal === 0 && taxTotal === 0)) {
          diffState = "MATCHED";
        } else if (hasTax && diffAmt !== 0 && anyApproved) {
          diffState = "APPROVED";
        } else {
          diffState = "UNMATCHED";
        }

        return {
          vendorCd: vCd,
          vendorNm:
            vendor?.vendorNm || vTaxList[0]?.vendorNm || vPos[0]?.vendorNm || vCd,
          bizNo: vendor?.bizNo || vTaxList[0]?.bizNo || "-",
          poCnt: vPos.length,
          confSupply,
          confVat,
          confTotal,
          hasTax,
          primaryTaxInv,
          taxTotal,
          diffAmt,
          diffState,
          diffMemo: vTaxList.map((t) => t.diffMemo).filter(Boolean).join("; "),
        };
      })
      .sort((a, b) => {
        const ord = (s: "MATCHED" | "APPROVED" | "UNMATCHED") =>
          s === "UNMATCHED" ? 0 : s === "APPROVED" ? 1 : 2;
        if (ord(a.diffState) !== ord(b.diffState)) {
          return ord(a.diffState) - ord(b.diffState);
        }
        return b.confTotal - a.confTotal;
      });

    const totalConfAmt = vendorRows.reduce((s, r) => s + r.confTotal, 0);
    const totalTaxAmt = vendorRows.reduce((s, r) => s + r.taxTotal, 0);
    const approvedDiffSigned = vendorRows
      .filter((r) => r.diffState === "APPROVED")
      .reduce((s, r) => s + r.diffAmt, 0);
    const unmatchedDiffSigned = vendorRows
      .filter((r) => r.diffState === "UNMATCHED")
      .reduce((s, r) => s + r.diffAmt, 0);
    const unmatchedAbsSum = vendorRows
      .filter((r) => r.diffState === "UNMATCHED")
      .reduce((s, r) => s + Math.abs(r.diffAmt), 0);
    const unmatchedVendorCnt = vendorRows.filter(
      (r) => r.diffState === "UNMATCHED"
    ).length;

    return {
      lockRecord,
      isLocked,
      paymentStatus,
      ymPendingRcvCnt: ymPendingRcvPos.length,
      vendorRows,
      totalConfAmt,
      totalTaxAmt,
      approvedDiffSigned,
      unmatchedDiffSigned,
      unmatchedAbsSum,
      unmatchedVendorCnt,
    };
  }, [data.periodLocks, data.pos, data.taxInvoices, data.vendors, reconcileYm]);

  const openTaxInvoiceModal = (opts?: {
    vendorCd?: string;
    existing?: ScmTaxInvoice | null;
    defaultSupply?: number;
    defaultVat?: number;
  }) => {
    const ex = opts?.existing || null;
    if (ex) {
      setTaxEditId(ex.taxInvId);
      setTaxVendorCd(ex.vendorCd);
      setTaxIssueDt(ex.issueDt);
      setTaxDocKind(ex.docKind);
      setTaxApprovalNo(ex.approvalNo);
      setTaxSupplyAmt(String(ex.supplyAmt));
      setTaxVatAmt(String(ex.vatAmt));
      setTaxDiffApprovedYn(ex.diffApprovedYn);
      setTaxDiffMemo(ex.diffMemo || "");
    } else {
      const vCd = opts?.vendorCd || data.vendors[0]?.vendorCd || "";
      const sup = opts?.defaultSupply ?? 0;
      const vat = opts?.defaultVat ?? Math.trunc(sup * 0.1);
      setTaxEditId(undefined);
      setTaxVendorCd(vCd);
      setTaxIssueDt(`${reconcileYm}-28`);
      setTaxDocKind(vat > 0 ? "전자세금계산서(과세)" : "전자계산서(면세)");
      setTaxApprovalNo(
        `${reconcileYm.replace("-", "")}-${vCd}-${String(
          Math.floor(1000 + Math.random() * 9000)
        )}`
      );
      setTaxSupplyAmt(String(sup));
      setTaxVatAmt(String(vat));
      setTaxDiffApprovedYn("N");
      setTaxDiffMemo("");
    }
    setTaxModalOpen(true);
  };

  const submitTaxInvoice = async () => {
    const supply = Math.max(0, Math.trunc(Number(taxSupplyAmt) || 0));
    const vat =
      taxDocKind === "전자계산서(면세)"
        ? 0
        : Math.max(0, Math.trunc(Number(taxVatAmt) || 0));
    if (!taxVendorCd || supply <= 0) {
      onShowError("공급업체와 0원 초과 공급가액을 입력해 주십시오.");
      return;
    }
    const res = await onAction("UPSERT_TAX_INVOICE", {
      taxInvId: taxEditId,
      yearMonth: reconcileYm,
      issueDt: taxIssueDt || `${reconcileYm}-28`,
      vendorCd: taxVendorCd,
      docKind: taxDocKind,
      approvalNo: taxApprovalNo.trim(),
      supplyAmt: supply,
      vatAmt: vat,
      totalAmt: supply + vat,
      diffApprovedYn: taxDiffApprovedYn,
      diffMemo: taxDiffMemo.trim(),
    });
    if (!res.ok) return;
    setActionBanner(res.message || "세금계산서 수취 내역 저장 완료");
    setTaxModalOpen(false);
  };

  const submitInlineDiffApprove = async () => {
    if (!diffApproveTarget) return;
    const memo = diffApproveMemo.trim();
    if (!memo) {
      onShowError("차액 소명 승인 사유를 입력해 주십시오.");
      return;
    }
    const t = diffApproveTarget.taxInv;
    const res = await onAction("UPSERT_TAX_INVOICE", {
      taxInvId: t.taxInvId,
      yearMonth: t.yearMonth,
      issueDt: t.issueDt,
      vendorCd: t.vendorCd,
      docKind: t.docKind,
      approvalNo: t.approvalNo,
      supplyAmt: t.supplyAmt,
      vatAmt: t.vatAmt,
      totalAmt: t.totalAmt,
      diffApprovedYn: "Y",
      diffMemo: memo,
    });
    if (!res.ok) return;
    setActionBanner(res.message || `${t.vendorNm} 차액 소명 승인 완료`);
    setDiffApproveTarget(null);
  };

  const handleTogglePeriodLock = async (nextLockedYn: "Y" | "N") => {
    const res = await onAction("TOGGLE_PERIOD_LOCK", {
      yearMonth: reconcileYm,
      lockedYn: nextLockedYn,
    });
    if (!res.ok) return;
    setActionBanner(res.message || `${reconcileYm} 마감 잠금 상태 변경 완료`);
  };

  const handleRequestPayment = async () => {
    const res = await onAction("REQUEST_SETTLEMENT_PAYMENT", {
      yearMonth: reconcileYm,
    });
    if (!res.ok) return;
    setActionBanner(res.message || `${reconcileYm} 통합 지급요청 확정 완료`);
  };

  return (
    <div className="space-y-3">
      {actionBanner ? (
        <div className="scm-subbar px-3 py-2 border-emerald-600 bg-emerald-50 flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-emerald-900">{actionBanner}</span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="scm-btn scm-btn-sm"
          >
            닫기
          </button>
        </div>
      ) : null}

      <div className="scm-panel p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSettlementSubTab("AGGREGATE")}
            className={`scm-btn ${
              settlementSubTab === "AGGREGATE" ? "scm-btn-primary" : ""
            }`}
          >
            기간·차원별 매입 집계 (WF-B)
          </button>
          <button
            type="button"
            onClick={() => setSettlementSubTab("TAX_RECONCILE")}
            className={`scm-btn ${
              settlementSubTab === "TAX_RECONCILE" ? "scm-btn-primary" : ""
            }`}
          >
            매입 세금계산서 대사 · 월 마감 확정 (DragonRPA 확장)
          </button>
        </div>
        <span className="text-xs font-bold text-slate-600 whitespace-nowrap px-2">
          기준일: {data.currentDateKst}
        </span>
      </div>

      {settlementSubTab === "AGGREGATE" ? (
        <>
          <div className="scm-panel p-3 space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <ScmField label="기간 단위">
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { key: "DAILY", label: "일별" },
                        { key: "WEEKLY", label: "주별" },
                        { key: "MONTHLY", label: "월별" },
                        { key: "QUARTERLY", label: "분기별" },
                        { key: "YEARLY", label: "연간" },
                      ] as Array<{ key: PeriodUnit; label: string }>
                    ).map((u) => (
                      <button
                        key={u.key}
                        type="button"
                        onClick={() => setPeriodUnit(u.key)}
                        className={`scm-btn scm-btn-sm ${
                          periodUnit === u.key ? "scm-btn-primary" : ""
                        }`}
                      >
                        {u.label}
                      </button>
                    ))}
                  </div>
                </ScmField>

                <ScmField label="금액 기준">
                  <select
                    value={amountBasis}
                    onChange={(e) => setAmountBasis(e.target.value as AmountBasis)}
                    className="scm-select w-[140px]"
                  >
                    <option value="CONFIRMED">확정(입고)</option>
                    <option value="ORDERED">발주</option>
                  </select>
                </ScmField>

                <ScmField label="집계 차원">
                  <div className="flex items-center gap-3 h-[33px] px-2.5 border border-slate-300 rounded bg-white text-xs font-bold">
                    {(
                      [
                        { key: "VENDOR", label: "업체별" },
                        { key: "ITEM", label: "품목별" },
                        { key: "ORG", label: "발주처(브랜드)별" },
                      ] as Array<{ key: DimensionType; label: string }>
                    ).map((d) => (
                      <label
                        key={d.key}
                        className="inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <input
                          type="radio"
                          name="aggDimension"
                          checked={dimension === d.key}
                          onChange={() => {
                            setDimension(d.key);
                            setExpandedAggKey(null);
                          }}
                        />
                        <span>{d.label}</span>
                      </label>
                    ))}
                  </div>
                </ScmField>
              </div>

              <div className="flex items-center gap-2">
                <button type="button" onClick={resetFilters} className="scm-btn">
                  초기화
                </button>
                <button
                  type="button"
                  onClick={handleExport2SheetSettlement}
                  className="scm-btn scm-btn-success"
                >
                  2시트 엑셀 다운로드
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-2.5 pt-2 border-t border-slate-200">
              <ScmField label="조회 시작일">
                <input
                  type="date"
                  value={fromDt}
                  onChange={(e) => setFromDt(e.target.value)}
                  className="scm-input w-[136px]"
                />
              </ScmField>
              <ScmField label="조회 종료일">
                <input
                  type="date"
                  value={toDt}
                  onChange={(e) => setToDt(e.target.value)}
                  className="scm-input w-[136px]"
                />
              </ScmField>
              <ScmField label="발주처">
                <select
                  value={orgFilter}
                  onChange={(e) => setOrgFilter(e.target.value)}
                  className="scm-select w-[170px]"
                >
                  <option value="ALL">전체 발주처</option>
                  {data.orgs.map((o) => (
                    <option key={o.orgCd} value={o.orgCd}>
                      [{o.orgType}] {o.orgNm}
                    </option>
                  ))}
                </select>
              </ScmField>
              <ScmField label="공급업체">
                <select
                  value={vendorFilter}
                  onChange={(e) => setVendorFilter(e.target.value)}
                  className="scm-select w-[176px]"
                >
                  <option value="ALL">전체 공급업체</option>
                  {data.vendors.map((v) => (
                    <option key={v.vendorCd} value={v.vendorCd}>
                      {v.vendorNm}
                    </option>
                  ))}
                </select>
              </ScmField>
              <ScmField label="품목 · 발주번호 검색">
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="품목명, 품목코드, 발주번호"
                  className="scm-input w-[190px]"
                />
              </ScmField>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="scm-panel p-3 border-l-4 border-l-slate-700">
              <div className="text-xs font-bold text-slate-600">정산 건수</div>
              <div className="text-xl font-extrabold text-slate-900 mt-1">
                {fmtNum(settlementAgg.poCount)}건{" "}
                <span className="text-xs font-bold text-slate-500">
                  (라인 {fmtNum(settlementAgg.lineCount)}건)
                </span>
              </div>
            </div>
            <div className="scm-panel p-3 border-l-4 border-l-blue-600">
              <div className="text-xs font-bold text-slate-600">공급가</div>
              <div className="text-xl font-extrabold text-slate-900 mt-1">
                {fmtKrw(settlementAgg.grandSupply)}
              </div>
            </div>
            <div className="scm-panel p-3 border-l-4 border-l-sky-600">
              <div className="text-xs font-bold text-slate-600">부가세</div>
              <div className="text-xl font-extrabold text-slate-900 mt-1">
                {fmtKrw(settlementAgg.grandVat)}
              </div>
            </div>
            <div className="scm-panel p-3 border-l-4 border-l-emerald-600">
              <div className="text-xs font-bold text-emerald-800">총액(VAT포함)</div>
              <div className="text-xl font-extrabold text-emerald-900 mt-1">
                {fmtKrw(settlementAgg.grandTotal)}
              </div>
            </div>
          </div>

          <div className="scm-grid-wrap">
            <table className="scm-grid">
              <thead>
                <tr>
                  <th className="w-[74px]">하위내역</th>
                  <th>집계기간</th>
                  <th>코드</th>
                  <th>
                    {dimension === "VENDOR"
                      ? "공급업체명"
                      : dimension === "ITEM"
                      ? "품목명"
                      : "발주처명"}
                  </th>
                  <th>
                    {dimension === "VENDOR"
                      ? "사업자번호"
                      : dimension === "ITEM"
                      ? "규격 · 단위 · 과세"
                      : "브랜드"}
                  </th>
                  <th className="text-right">발주건수</th>
                  <th className="text-right">수량합계</th>
                  <th className="text-right">공급가액</th>
                  <th className="text-right">부가세</th>
                  <th className="text-right">총액(VAT포함)</th>
                  <th className="text-right">비중</th>
                </tr>
              </thead>
              <tbody>
                {settlementAgg.rows.length === 0 ? (
                  <tr className="scm-row">
                    <td colSpan={11} className="text-center text-slate-500 py-8">
                      조회 조건에 해당하는 매입 정산 데이터가 없습니다.
                    </td>
                  </tr>
                ) : (
                  settlementAgg.rows.map((row) => {
                    const isOpen = expandedAggKey === row.key;
                    return (
                      <React.Fragment key={row.key}>
                        <tr
                          onClick={() => setExpandedAggKey(isOpen ? null : row.key)}
                          className={`scm-row cursor-pointer ${
                            isOpen ? "scm-row-active" : ""
                          }`}
                        >
                          <td>
                            <button
                              type="button"
                              className={`scm-btn scm-btn-sm ${
                                isOpen ? "scm-btn-primary" : ""
                              }`}
                            >
                              {isOpen ? "접기 ▲" : "내역 ▼"}
                            </button>
                          </td>
                          <td className="font-bold">{row.bucket}</td>
                          <td className="font-mono">{row.dimCode}</td>
                          <td className="font-extrabold text-blue-900">
                            {row.dimName}
                          </td>
                          <td>{row.subMeta}</td>
                          <td className="text-right">{fmtNum(row.poCount)}건</td>
                          <td className="text-right font-bold">{fmtNum(row.qty)}</td>
                          <td className="text-right">{fmtKrw(row.supplyAmt)}</td>
                          <td className="text-right">{fmtKrw(row.vatAmt)}</td>
                          <td className="text-right font-extrabold text-emerald-900">
                            {fmtKrw(row.totalAmt)}
                          </td>
                          <td className="text-right font-bold">
                            {row.sharePct.toFixed(1)}%
                          </td>
                        </tr>

                        {isOpen ? (
                          <tr className="scm-expand-row">
                            <td colSpan={11}>
                              <div className="space-y-2">
                                <div className="text-xs font-extrabold">
                                  [{row.bucket}] {row.dimName} —{" "}
                                  {dimension === "VENDOR"
                                    ? "품목별 내역"
                                    : "공급업체별 내역"}{" "}
                                  ({row.children.length}건)
                                </div>
                                <div className="scm-grid-wrap">
                                  <table className="scm-grid">
                                    <thead>
                                      <tr>
                                        <th>코드</th>
                                        <th>
                                          {dimension === "VENDOR"
                                            ? "품목명"
                                            : "공급업체명"}
                                        </th>
                                        <th>상세정보</th>
                                        <th className="text-right">발주건수</th>
                                        <th className="text-right">수량</th>
                                        <th className="text-right">공급가액</th>
                                        <th className="text-right">부가세</th>
                                        <th className="text-right">합계금액</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {row.children.map((ch) => (
                                        <tr key={ch.childKey} className="scm-row">
                                          <td className="font-mono">{ch.code}</td>
                                          <td className="font-bold">{ch.name}</td>
                                          <td>{ch.subInfo}</td>
                                          <td className="text-right">
                                            {fmtNum(ch.poCount)}건
                                          </td>
                                          <td className="text-right font-bold">
                                            {fmtNum(ch.qty)}
                                          </td>
                                          <td className="text-right">
                                            {fmtKrw(ch.supplyAmt)}
                                          </td>
                                          <td className="text-right">
                                            {fmtKrw(ch.vatAmt)}
                                          </td>
                                          <td className="text-right font-extrabold">
                                            {fmtKrw(ch.totalAmt)}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="scm-audit-bar">
            <span>
              공급가 {fmtKrw(settlementAgg.grandSupply)} + 부가세{" "}
              {fmtKrw(settlementAgg.grandVat)} = 총액(VAT포함){" "}
              <strong className="text-emerald-900">
                {fmtKrw(settlementAgg.grandTotal)}
              </strong>
            </span>
            <button
              type="button"
              onClick={handleExport2SheetSettlement}
              className="scm-btn scm-btn-success"
            >
              2시트 엑셀 다운로드
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="scm-panel p-3 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <ScmField label="정산 연월">
                <select
                  value={reconcileYm}
                  onChange={(e) => setReconcileYm(e.target.value)}
                  className="scm-select w-[140px] font-bold"
                >
                  {availableYearMonths.map((ym) => (
                    <option key={ym} value={ym}>
                      {ym}
                    </option>
                  ))}
                </select>
              </ScmField>

              <div className="flex flex-wrap items-center gap-2 pb-1">
                {reconcileSummary.isLocked ? (
                  <span className="px-2.5 py-1 text-xs font-extrabold rounded border bg-slate-900 text-white border-slate-900 whitespace-nowrap">
                    🔒 마감잠금 완료 ({reconcileSummary.lockRecord?.lockedNm || "본사"} ·{" "}
                    {reconcileSummary.lockRecord?.lockedAt || "-"})
                  </span>
                ) : (
                  <span className="px-2.5 py-1 text-xs font-extrabold rounded border bg-amber-100 text-amber-950 border-amber-500 whitespace-nowrap">
                    미마감
                  </span>
                )}
                <span
                  className={`px-2.5 py-1 text-xs font-extrabold rounded border whitespace-nowrap ${
                    reconcileSummary.paymentStatus === "지급요청완료"
                      ? "bg-emerald-100 text-emerald-900 border-emerald-600"
                      : "bg-slate-100 text-slate-700 border-slate-400"
                  }`}
                >
                  지급상태: {reconcileSummary.paymentStatus}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={busy || reconcileSummary.isLocked}
              onClick={() => openTaxInvoiceModal()}
              className="scm-btn scm-btn-primary"
            >
              세금계산서 수취 등록
            </button>
          </div>

          {reconcileSummary.ymPendingRcvCnt > 0 ? (
            <div className="scm-subbar px-3 py-2 border-amber-500 bg-amber-50 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-amber-950">
                {reconcileYm} 입고완료(RCV) 중 본사 미확인 건이{" "}
                {reconcileSummary.ymPendingRcvCnt}건 있습니다. 본사 확인(DONE) 완료 후 확정 매입 총액(A)에 합산됩니다.
              </span>
              <button
                type="button"
                onClick={() =>
                  onNavigate("B03_INBOUND_CHECK", {
                    statusFilter: "RCV",
                    focusPoNo: null,
                  })
                }
                className="scm-btn scm-btn-sm scm-btn-warning"
              >
                입고 현황 확인 이동 →
              </button>
            </div>
          ) : null}

          <div className="scm-grid-wrap">
            <table className="scm-grid">
              <thead>
                <tr>
                  <th>인라인 조치</th>
                  <th>업체명</th>
                  <th>사업자번호</th>
                  <th className="text-right">확정 매입 공급가</th>
                  <th className="text-right">확정 매입 부가세</th>
                  <th className="text-right">확정 매입 총액(A)</th>
                  <th className="text-right">세금계산서 수취 총액(B)</th>
                  <th className="text-right">대사 차액(B-A)</th>
                  <th>차액 상태</th>
                </tr>
              </thead>
              <tbody>
                {reconcileSummary.vendorRows.length === 0 ? (
                  <tr className="scm-row">
                    <td colSpan={9} className="text-center text-slate-500 py-8">
                      선택한 정산 연월({reconcileYm})에 구매완료(DONE) 매입 또는 수취된 세금계산서가 없습니다.
                    </td>
                  </tr>
                ) : (
                  reconcileSummary.vendorRows.map((row) => (
                    <tr
                      key={row.vendorCd}
                      className={`scm-row ${
                        row.diffState === "UNMATCHED" ? "scm-row-alert" : ""
                      }`}
                    >
                      <td>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy || reconcileSummary.isLocked}
                            onClick={() =>
                              openTaxInvoiceModal({
                                vendorCd: row.vendorCd,
                                existing: row.primaryTaxInv,
                                defaultSupply: row.confSupply,
                                defaultVat: row.confVat,
                              })
                            }
                            className="scm-btn scm-btn-sm"
                          >
                            {row.hasTax ? "세금계산서 수정" : "세금계산서 입력"}
                          </button>
                          {row.hasTax &&
                          row.diffAmt !== 0 &&
                          row.diffState !== "APPROVED" &&
                          row.primaryTaxInv ? (
                            <button
                              type="button"
                              disabled={busy || reconcileSummary.isLocked}
                              onClick={() => {
                                setDiffApproveTarget({
                                  taxInv: row.primaryTaxInv!,
                                  confTotal: row.confTotal,
                                  diffAmt: row.diffAmt,
                                });
                                setDiffApproveMemo(
                                  row.primaryTaxInv?.diffMemo ||
                                    "단수 조정 차액 소명 승인"
                                );
                              }}
                              className="scm-btn scm-btn-sm scm-btn-warning"
                            >
                              차액 소명 승인
                            </button>
                          ) : null}
                        </div>
                      </td>
                      <td className="font-extrabold">
                        {row.vendorNm}{" "}
                        <span className="text-[11px] text-slate-500 font-normal">
                          ({row.poCnt}건)
                        </span>
                      </td>
                      <td className="font-mono">{row.bizNo}</td>
                      <td className="text-right">{fmtKrw(row.confSupply)}</td>
                      <td className="text-right">{fmtKrw(row.confVat)}</td>
                      <td className="text-right font-extrabold">
                        {fmtKrw(row.confTotal)}
                      </td>
                      <td className="text-right font-extrabold text-blue-900">
                        {row.hasTax ? (
                          fmtKrw(row.taxTotal)
                        ) : (
                          <span className="text-red-700">미수취 (₩0)</span>
                        )}
                      </td>
                      <td
                        className={`text-right font-extrabold ${
                          row.diffAmt === 0 ? "text-emerald-800" : "text-red-700"
                        }`}
                      >
                        {row.diffAmt > 0
                          ? `+${fmtKrw(row.diffAmt)}`
                          : row.diffAmt < 0
                          ? `-${fmtKrw(Math.abs(row.diffAmt))}`
                          : "₩0"}
                      </td>
                      <td>
                        {row.diffState === "MATCHED" ? (
                          <span className="px-2 py-0.5 text-[11px] font-bold rounded border bg-emerald-100 text-emerald-900 border-emerald-600">
                            일치
                          </span>
                        ) : row.diffState === "APPROVED" ? (
                          <span
                            title={row.diffMemo}
                            className="px-2 py-0.5 text-[11px] font-bold rounded border bg-blue-100 text-blue-900 border-blue-600"
                          >
                            차액승인됨{row.diffMemo ? ` (${row.diffMemo})` : ""}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 text-[11px] font-bold rounded border bg-red-100 text-red-900 border-red-600">
                            미소명차액
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="scm-audit-bar">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="whitespace-nowrap">
                확정매입 총액(A){" "}
                <strong>{fmtKrw(reconcileSummary.totalConfAmt)}</strong>
              </span>
              <span>+</span>
              <span className="whitespace-nowrap">
                승인차액{" "}
                <strong className="text-blue-800">
                  {reconcileSummary.approvedDiffSigned >= 0
                    ? fmtKrw(reconcileSummary.approvedDiffSigned)
                    : `-${fmtKrw(Math.abs(reconcileSummary.approvedDiffSigned))}`}
                </strong>
              </span>
              <span>+</span>
              <span className="whitespace-nowrap">
                미소명차액{" "}
                <strong
                  className={
                    reconcileSummary.unmatchedAbsSum === 0
                      ? "text-emerald-800"
                      : "text-red-700"
                  }
                >
                  {reconcileSummary.unmatchedDiffSigned >= 0
                    ? fmtKrw(reconcileSummary.unmatchedDiffSigned)
                    : `-${fmtKrw(Math.abs(reconcileSummary.unmatchedDiffSigned))}`}
                </strong>
              </span>
              <span>=</span>
              <span className="whitespace-nowrap">
                세금계산서 총액(B){" "}
                <strong className="text-blue-900">
                  {fmtKrw(reconcileSummary.totalTaxAmt)}
                </strong>
              </span>
              <span className="text-slate-400">|</span>
              <span
                className={`px-2 py-0.5 rounded font-extrabold whitespace-nowrap ${
                  reconcileSummary.unmatchedAbsSum === 0 &&
                  reconcileSummary.unmatchedVendorCnt === 0
                    ? "bg-emerald-100 text-emerald-900 border border-emerald-600"
                    : "bg-red-100 text-red-900 border border-red-600"
                }`}
              >
                미소명 대사차액{" "}
                {reconcileSummary.unmatchedDiffSigned >= 0
                  ? fmtKrw(reconcileSummary.unmatchedDiffSigned)
                  : `-${fmtKrw(Math.abs(reconcileSummary.unmatchedDiffSigned))}`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!reconcileSummary.isLocked ? (
                <button
                  type="button"
                  disabled={
                    busy ||
                    reconcileSummary.unmatchedAbsSum !== 0 ||
                    reconcileSummary.unmatchedVendorCnt > 0 ||
                    reconcileSummary.vendorRows.length === 0
                  }
                  onClick={() => handleTogglePeriodLock("Y")}
                  className="scm-btn scm-btn-warning"
                >
                  월 마감 잠금
                </button>
              ) : data.activeUser.roleCd === "R01" ||
                reconcileSummary.paymentStatus !== "지급요청완료" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleTogglePeriodLock("N")}
                  className="scm-btn scm-btn-danger"
                >
                  마감 잠금 해제
                </button>
              ) : (
                <button type="button" disabled className="scm-btn">
                  마감 잠금됨 (R01 해제 전용)
                </button>
              )}

              <button
                type="button"
                disabled={
                  busy ||
                  !reconcileSummary.isLocked ||
                  reconcileSummary.unmatchedAbsSum !== 0 ||
                  reconcileSummary.unmatchedVendorCnt > 0 ||
                  reconcileSummary.paymentStatus === "지급요청완료"
                }
                onClick={handleRequestPayment}
                className="scm-btn scm-btn-primary"
              >
                {reconcileSummary.paymentStatus === "지급요청완료"
                  ? "통합 지급요청 완료됨"
                  : "통합 지급요청 확정"}
              </button>
            </div>
          </div>
        </>
      )}

      <HqTaxInvoiceUpsertModal
        open={taxModalOpen}
        editId={taxEditId}
        reconcileYm={reconcileYm}
        vendors={data.vendors}
        vendorCd={taxVendorCd}
        issueDt={taxIssueDt}
        docKind={taxDocKind}
        approvalNo={taxApprovalNo}
        supplyAmt={taxSupplyAmt}
        vatAmt={taxVatAmt}
        diffApprovedYn={taxDiffApprovedYn}
        diffMemo={taxDiffMemo}
        busy={busy}
        onChangeVendorCd={setTaxVendorCd}
        onChangeIssueDt={setTaxIssueDt}
        onChangeDocKind={setTaxDocKind}
        onChangeApprovalNo={setTaxApprovalNo}
        onChangeSupplyAmt={setTaxSupplyAmt}
        onChangeVatAmt={setTaxVatAmt}
        onChangeDiffApprovedYn={setTaxDiffApprovedYn}
        onChangeDiffMemo={setTaxDiffMemo}
        onClose={() => setTaxModalOpen(false)}
        onSubmit={submitTaxInvoice}
      />
      <HqTaxDiffApproveModal
        target={diffApproveTarget}
        memo={diffApproveMemo}
        busy={busy}
        onChangeMemo={setDiffApproveMemo}
        onClose={() => setDiffApproveTarget(null)}
        onSubmit={submitInlineDiffApprove}
      />
    </div>
  );
}

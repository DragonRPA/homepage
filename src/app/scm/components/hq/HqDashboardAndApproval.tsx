"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  SCM_STATUS_LABELS,
  type ScmBootstrapPayload,
  type ScmHqMenuKey,
  type ScmPoHeader,
  type ScmPoStatus,
} from "@/lib/scmDemoTypes";
import {
  calcLineAmounts,
  exportScmExcelSheets,
  fmtKrw,
  fmtNum,
  type ScmActionResult,
} from "@/lib/scmClientApi";
import { ScmField, ScmStatusBadge } from "@/app/scm/components/shared/ScmSharedUi";
import {
  HqBatchRejectModal,
  HqCancelPoModal,
  hqPortalBadgeInfo,
  HqPoPrintPreviewModal,
  HqProxyAckModal,
  HqReorderAltVendorModal,
  type AltVendorCandidate,
} from "./HqApprovalModals";
import HqDashboardPanel from "./HqDashboardPanel";

export interface ScmHqViewProps {
  data: ScmBootstrapPayload;
  activeMenu: ScmHqMenuKey;
  onNavigate: (
    menu: ScmHqMenuKey,
    opts?: { statusFilter?: string; focusPoNo?: string | null }
  ) => void;
  navFilter: { statusFilter?: string; focusPoNo?: string | null } | null;
  busy: boolean;
  onAction: (action: string, body?: Record<string, unknown>) => Promise<ScmActionResult>;
  onShowError: (msg: string) => void;
}

type ApprovalTabKey = "REQ" | "SENT_NODLV" | "ACK_PART" | "RCV_DONE" | "REJ_CANCEL" | "ALL";

function mapStatusFilterToTab(raw?: string): ApprovalTabKey {
  if (!raw || raw === "REQ") return "REQ";
  if (raw === "SENT" || raw === "NODLV" || raw === "SENT_NODLV") return "SENT_NODLV";
  if (raw === "ACK" || raw === "PART" || raw === "ACK_PART") return "ACK_PART";
  if (raw === "RCV" || raw === "DONE" || raw === "RCV_DONE") return "RCV_DONE";
  if (raw === "REJ" || raw === "CANCEL" || raw === "REJ_CANCEL") return "REJ_CANCEL";
  return raw === "ALL" ? "ALL" : "REQ";
}

function matchApprovalTab(status: ScmPoStatus, tab: ApprovalTabKey): boolean {
  if (status === "DRAFT") return false;
  if (tab === "REQ") return status === "REQ";
  if (tab === "SENT_NODLV") return status === "SENT" || status === "NODLV";
  if (tab === "ACK_PART") return status === "ACK" || status === "PART";
  if (tab === "RCV_DONE") return status === "RCV" || status === "DONE";
  if (tab === "REJ_CANCEL") return status === "REJ" || status === "CANCEL";
  return true;
}

function ackTypeLabel(ackType: ScmPoHeader["ackType"]): string {
  if (ackType === "VENDOR") return "업체 직접확인";
  if (ackType === "HQ_PROXY") return "본사 대리접수";
  if (ackType === "RPA_AUTO") return "외부몰 RPA 접수";
  return "-";
}

function computeDefaultFromDt(pos: ScmPoHeader[], currentDateKst: string): string {
  const dates = pos.filter((p) => p.status !== "DRAFT" && p.poDt).map((p) => p.poDt).sort();
  const fallback = `${currentDateKst.slice(0, 4)}-01-01`;
  return dates.length > 0 && dates[0] < fallback ? dates[0] : fallback;
}

function computeDefaultToDt(pos: ScmPoHeader[], currentDateKst: string): string {
  const dates = pos.filter((p) => p.status !== "DRAFT" && p.poDt).map((p) => p.poDt).sort();
  return dates.length > 0 && dates[dates.length - 1] > currentDateKst ? dates[dates.length - 1] : currentDateKst;
}

function addDaysKst(dateStr: string, days: number): string {
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3) return dateStr;
  const dt = new Date(parts[0], parts[1] - 1, parts[2] + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

export default function HqDashboardAndApproval({
  data,
  activeMenu,
  onNavigate,
  navFilter,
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
  const [portalFilter, setPortalFilter] = useState<string>("ALL");
  const [keyword, setKeyword] = useState<string>("");

  const [approvalTab, setApprovalTab] = useState<ApprovalTabKey>(() =>
    mapStatusFilterToTab(navFilter?.statusFilter)
  );
  const [expandedPoNo, setExpandedPoNo] = useState<string | null>(
    navFilter?.focusPoNo ?? null
  );
  const [selectedPoNos, setSelectedPoNos] = useState<string[]>([]);
  const [openLogPoNos, setOpenLogPoNos] = useState<Record<string, boolean>>({});
  const [inlineRejectReason, setInlineRejectReason] = useState<Record<string, string>>({});
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const [batchRejectOpen, setBatchRejectOpen] = useState<boolean>(false);
  const [batchRejectTargets, setBatchRejectTargets] = useState<string[]>([]);
  const [batchRejectReason, setBatchRejectReason] = useState<string>("");
  const [previewPo, setPreviewPo] = useState<ScmPoHeader | null>(null);
  const [cancelTargetPo, setCancelTargetPo] = useState<ScmPoHeader | null>(null);
  const [cancelReason, setCancelReason] = useState<string>("");
  const [proxyAckPo, setProxyAckPo] = useState<ScmPoHeader | null>(null);
  const [proxyPromisedDt, setProxyPromisedDt] = useState<string>("");
  const [proxyNote, setProxyNote] = useState<string>("");
  const [reorderPo, setReorderPo] = useState<ScmPoHeader | null>(null);
  const [reorderAltVendorCd, setReorderAltVendorCd] = useState<string>("");
  const [reorderDueDt, setReorderDueDt] = useState<string>("");
  const [reorderReason, setReorderReason] = useState<string>("");

  useEffect(() => {
    if (!navFilter) return;
    if (navFilter.statusFilter) {
      setApprovalTab(mapStatusFilterToTab(navFilter.statusFilter));
    }
    if (navFilter.focusPoNo) {
      const target = data.pos.find((p) => p.poNo === navFilter.focusPoNo);
      if (target) {
        if (fromDt && target.poDt < fromDt) setFromDt(target.poDt);
        if (toDt && target.poDt > toDt) setToDt(target.poDt);
        if (!navFilter.statusFilter) {
          setApprovalTab(mapStatusFilterToTab(target.status));
        }
      }
      setExpandedPoNo(navFilter.focusPoNo);
    }
  }, [navFilter, data.pos, fromDt, toDt]);

  const hqVisiblePos = useMemo(
    () => data.pos.filter((p) => p.status !== "DRAFT"),
    [data.pos]
  );

  const scopedPos = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return hqVisiblePos.filter((p) => {
      if (fromDt && p.poDt < fromDt) return false;
      if (toDt && p.poDt > toDt) return false;
      if (orgFilter !== "ALL" && p.orgCd !== orgFilter) return false;
      if (vendorFilter !== "ALL" && p.vendorCd !== vendorFilter) return false;
      if (portalFilter !== "ALL" && p.vendorPortalType !== portalFilter) return false;
      if (kw) {
        const hit =
          p.poNo.toLowerCase().includes(kw) ||
          p.orgNm.toLowerCase().includes(kw) ||
          p.vendorNm.toLowerCase().includes(kw) ||
          p.repItemNm.toLowerCase().includes(kw) ||
          p.lines.some(
            (l) =>
              l.itemNm.toLowerCase().includes(kw) ||
              l.itemCd.toLowerCase().includes(kw) ||
              l.matNm.toLowerCase().includes(kw)
          );
        if (!hit) return false;
      }
      return true;
    });
  }, [hqVisiblePos, fromDt, toDt, orgFilter, vendorFilter, portalFilter, keyword]);

  const dashboardStats = useMemo(() => {
    const reqList = scopedPos.filter((p) => p.status === "REQ");
    const sentNodlvList = scopedPos.filter(
      (p) => p.status === "SENT" || p.status === "NODLV"
    );
    const nodlvList = scopedPos.filter((p) => p.status === "NODLV");
    const ackPartList = scopedPos.filter(
      (p) => p.status === "ACK" || p.status === "PART"
    );
    const rcvList = scopedPos.filter((p) => p.status === "RCV");
    const rejCancelList = scopedPos.filter(
      (p) => p.status === "REJ" || p.status === "CANCEL"
    );

    const curYm = data.currentDateKst.slice(0, 7);
    const curMonthPos = hqVisiblePos.filter(
      (p) =>
        p.poDt.startsWith(curYm) &&
        p.status !== "REJ" &&
        p.status !== "CANCEL" &&
        (orgFilter === "ALL" || p.orgCd === orgFilter) &&
        (vendorFilter === "ALL" || p.vendorCd === vendorFilter)
    );
    const monthPoAmt = curMonthPos.reduce((acc, p) => acc + p.poAmt, 0);
    const monthConfAmt = curMonthPos.reduce(
      (acc, p) => acc + (p.confAmt !== null ? p.confAmt : 0),
      0
    );
    const monthClaimAmt = curMonthPos.reduce((acc, p) => acc + p.claimDeductAmt, 0);

    const actionTargets = scopedPos
      .filter(
        (p) =>
          p.status === "NODLV" ||
          p.status === "REQ" ||
          p.status === "RCV" ||
          p.status === "SENT" ||
          ((p.status === "ACK" || p.status === "PART") && p.delayDays > 0)
      )
      .sort((a, b) => {
        const aNodlv = a.status === "NODLV" ? 1 : 0;
        const bNodlv = b.status === "NODLV" ? 1 : 0;
        if (aNodlv !== bNodlv) return bNodlv - aNodlv;
        if (b.delayDays !== a.delayDays) return b.delayDays - a.delayDays;
        const rank = (s: ScmPoStatus) =>
          s === "REQ" ? 1 : s === "RCV" ? 2 : s === "SENT" ? 3 : 4;
        if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status);
        if (a.poDt !== b.poDt) return a.poDt.localeCompare(b.poDt);
        return a.regAt.localeCompare(b.regAt);
      });

    return {
      curYm,
      reqCnt: reqList.length,
      reqDelayCnt: reqList.filter((p) => p.delayDays > 0 || Boolean(p.delayLabel)).length,
      sentNodlvCnt: sentNodlvList.length,
      sentDelayCnt: sentNodlvList.filter((p) => p.delayDays > 0 || Boolean(p.delayLabel)).length,
      nodlvCnt: nodlvList.length,
      ackPartCnt: ackPartList.length,
      ackDelayCnt: ackPartList.filter((p) => p.delayDays > 0 || Boolean(p.delayLabel)).length,
      partCnt: ackPartList.filter((p) => p.status === "PART").length,
      rcvCnt: rcvList.length,
      rcvCloseCnt: rcvList.filter((p) => p.closeYn === "Y").length,
      rejCancelCnt: rejCancelList.length,
      rejCnt: rejCancelList.filter((p) => p.status === "REJ").length,
      cancelCnt: rejCancelList.filter((p) => p.status === "CANCEL").length,
      monthPoCnt: curMonthPos.length,
      monthPoAmt,
      monthConfAmt,
      monthClaimAmt,
      actionTargets,
    };
  }, [scopedPos, hqVisiblePos, data.currentDateKst, orgFilter, vendorFilter]);

  const tabCounts = useMemo(
    () => ({
      REQ: scopedPos.filter((p) => matchApprovalTab(p.status, "REQ")).length,
      SENT_NODLV: scopedPos.filter((p) => matchApprovalTab(p.status, "SENT_NODLV")).length,
      ACK_PART: scopedPos.filter((p) => matchApprovalTab(p.status, "ACK_PART")).length,
      RCV_DONE: scopedPos.filter((p) => matchApprovalTab(p.status, "RCV_DONE")).length,
      REJ_CANCEL: scopedPos.filter((p) => matchApprovalTab(p.status, "REJ_CANCEL")).length,
      ALL: scopedPos.length,
    }),
    [scopedPos]
  );

  const approvalRows = useMemo(() => {
    return scopedPos
      .filter((p) => matchApprovalTab(p.status, approvalTab))
      .sort((a, b) => {
        const aNodlv = a.status === "NODLV" ? 1 : 0;
        const bNodlv = b.status === "NODLV" ? 1 : 0;
        if (aNodlv !== bNodlv) return bNodlv - aNodlv;
        if (b.delayDays !== a.delayDays) return b.delayDays - a.delayDays;
        if (a.poDt !== b.poDt) return b.poDt.localeCompare(a.poDt);
        return b.poNo.localeCompare(a.poNo);
      });
  }, [scopedPos, approvalTab]);

  const selectableReqPoNos = useMemo(
    () => approvalRows.filter((p) => p.status === "REQ").map((p) => p.poNo),
    [approvalRows]
  );

  const validSelectedPoNos = useMemo(() => {
    const reqSet = new Set(hqVisiblePos.filter((p) => p.status === "REQ").map((p) => p.poNo));
    return selectedPoNos.filter((poNo) => reqSet.has(poNo));
  }, [selectedPoNos, hqVisiblePos]);

  const selectedTotalAmt = useMemo(() => {
    const selSet = new Set(validSelectedPoNos);
    return hqVisiblePos
      .filter((p) => selSet.has(p.poNo))
      .reduce((acc, p) => acc + p.poAmt, 0);
  }, [validSelectedPoNos, hqVisiblePos]);

  const altVendorCandidates = useMemo<AltVendorCandidate[]>(() => {
    if (!reorderPo) return [];
    const poLines = reorderPo.lines;
    return data.vendors
      .filter((v) => v.useYn === "Y" && v.vendorCd !== reorderPo.vendorCd)
      .map((vendor) => {
        let matchedLineCnt = 0;
        let estSupplyAmt = 0;
        let estVatAmt = 0;
        let estTotalAmt = 0;
        let bestRank = 99;
        for (const line of poLines) {
          const iv = data.itemVendors.find(
            (m) => m.itemCd === line.itemCd && m.vendorCd === vendor.vendorCd && m.useYn === "Y"
          );
          if (iv) {
            matchedLineCnt += 1;
            if (iv.rankNo < bestRank) bestRank = iv.rankNo;
          }
          const unitPrice = iv ? iv.unitPrice : line.unitPrice;
          const amounts = calcLineAmounts(line.qty, unitPrice, line.taxType);
          estSupplyAmt += amounts.supplyAmt;
          estVatAmt += amounts.vatAmt;
          estTotalAmt += amounts.totalAmt;
        }
        return {
          vendor,
          matchedLineCnt,
          totalLineCnt: poLines.length,
          bestRank: bestRank === 99 ? null : bestRank,
          estSupplyAmt,
          estVatAmt,
          estTotalAmt,
          diffAmt: estTotalAmt - reorderPo.poAmt,
          minMet: estTotalAmt >= vendor.minAmt,
        };
      })
      .filter((c) => c.matchedLineCnt > 0)
      .sort((a, b) => {
        if (b.matchedLineCnt !== a.matchedLineCnt) return b.matchedLineCnt - a.matchedLineCnt;
        const rA = a.bestRank ?? 9;
        const rB = b.bestRank ?? 9;
        if (rA !== rB) return rA - rB;
        return a.estTotalAmt - b.estTotalAmt;
      });
  }, [reorderPo, data.vendors, data.itemVendors]);

  const resetFilters = () => {
    setFromDt(computeDefaultFromDt(data.pos, data.currentDateKst));
    setToDt(computeDefaultToDt(data.pos, data.currentDateKst));
    setOrgFilter("ALL");
    setVendorFilter("ALL");
    setPortalFilter("ALL");
    setKeyword("");
  };

  const toggleSelectAllReq = () => {
    if (selectableReqPoNos.length === 0) return;
    const allSelected = selectableReqPoNos.every((no) => validSelectedPoNos.includes(no));
    if (allSelected) {
      const set = new Set(selectableReqPoNos);
      setSelectedPoNos((prev) => prev.filter((no) => !set.has(no)));
    } else {
      setSelectedPoNos((prev) => Array.from(new Set([...prev, ...selectableReqPoNos])));
    }
  };

  const handleApprovePos = async (poNos: string[]) => {
    if (poNos.length === 0) return;
    const res = await onAction("APPROVE_AND_SEND_POS", { poNos });
    if (!res.ok) return;
    setActionBanner(res.message || `발주 승인·전송 완료 (${poNos.length}건)`);
    setSelectedPoNos((prev) => prev.filter((no) => !poNos.includes(no)));
  };

  const handleSingleReject = async (po: ScmPoHeader) => {
    const reason = (inlineRejectReason[po.poNo] || "").trim();
    if (!reason) {
      onShowError("반려 사유를 입력해 주십시오.");
      return;
    }
    const res = await onAction("REJECT_POS", { poNos: [po.poNo], reason });
    if (!res.ok) return;
    setActionBanner(res.message || `${po.poNo} 반려 완료`);
    setInlineRejectReason((prev) => ({ ...prev, [po.poNo]: "" }));
    setSelectedPoNos((prev) => prev.filter((no) => no !== po.poNo));
  };

  const submitBatchReject = async () => {
    const reason = batchRejectReason.trim();
    if (batchRejectTargets.length === 0 || !reason) {
      onShowError("반려 대상과 일괄 반려 사유를 확인해 주십시오.");
      return;
    }
    const res = await onAction("REJECT_POS", {
      poNos: batchRejectTargets,
      reason,
    });
    if (!res.ok) return;
    setActionBanner(res.message || `선택 반려 완료 (${batchRejectTargets.length}건)`);
    setSelectedPoNos((prev) => prev.filter((no) => !batchRejectTargets.includes(no)));
    setBatchRejectOpen(false);
  };

  const handleRunRpaOrder = async (po: ScmPoHeader) => {
    const res = await onAction("RUN_VENDOR_RPA_ORDER", { poNo: po.poNo });
    if (!res.ok) return;
    setActionBanner(res.message || `${po.vendorNm} 외부몰 RPA 발주 완료`);
    setOpenLogPoNos((prev) => ({ ...prev, [po.poNo]: true }));
  };

  const handleResendNoti = async (po: ScmPoHeader) => {
    const res = await onAction("RESEND_PO_NOTI", { poNo: po.poNo });
    if (!res.ok) return;
    setActionBanner(res.message || `${po.poNo} 알림 재전송 완료`);
  };

  const submitProxyAck = async () => {
    if (!proxyAckPo) return;
    const note = proxyNote.trim();
    if (!note) {
      onShowError("대리접수 확인 메모를 입력해 주십시오.");
      return;
    }
    const res = await onAction("HQ_PROXY_ACK", {
      poNo: proxyAckPo.poNo,
      promisedDt: proxyPromisedDt || proxyAckPo.dueDt,
      note,
    });
    if (!res.ok) return;
    setActionBanner(res.message || `${proxyAckPo.poNo} 본사 대리접수 완료`);
    setProxyAckPo(null);
  };

  const submitCancelPo = async () => {
    if (!cancelTargetPo) return;
    const reason = cancelReason.trim();
    if (!reason) {
      onShowError("발주 취소 사유를 입력해 주십시오.");
      return;
    }
    const res = await onAction("CANCEL_PO", { poNo: cancelTargetPo.poNo, reason });
    if (!res.ok) return;
    setActionBanner(res.message || `${cancelTargetPo.poNo} 발주 취소 완료`);
    setCancelTargetPo(null);
  };

  const openReorderModal = (po: ScmPoHeader) => {
    setReorderPo(po);
    setReorderDueDt(
      po.dueDt >= data.currentDateKst ? po.dueDt : addDaysKst(data.currentDateKst, 1)
    );
    setReorderReason(
      `원 발주(${po.poNo}) ${po.vendorNm} 납품 불가 회신에 따른 후순위 공급업체 재발주`
    );
    const firstAlt = data.vendors.find(
      (v) =>
        v.useYn === "Y" &&
        v.vendorCd !== po.vendorCd &&
        po.lines.some((l) =>
          data.itemVendors.some(
            (iv) => iv.itemCd === l.itemCd && iv.vendorCd === v.vendorCd && iv.useYn === "Y"
          )
        )
    );
    setReorderAltVendorCd(firstAlt?.vendorCd || "");
  };

  const submitReorderAltVendor = async () => {
    if (!reorderPo) return;
    if (!reorderAltVendorCd || !reorderDueDt || !reorderReason.trim()) {
      onShowError("대체 공급업체, 입고희망일, 재발주 사유를 모두 입력해 주십시오.");
      return;
    }
    const res = await onAction("REORDER_TO_ALT_VENDOR", {
      originPoNo: reorderPo.poNo,
      newVendorCd: reorderAltVendorCd,
      dueDt: reorderDueDt,
      reason: reorderReason.trim(),
    });
    if (!res.ok) return;
    const newPoNo = res.createdPoNos?.[0] || null;
    setActionBanner(
      res.message || `대체 발주서${newPoNo ? `(${newPoNo})` : ""} 발행 완료`
    );
    setReorderPo(null);
    if (newPoNo) {
      setApprovalTab("SENT_NODLV");
      setExpandedPoNo(newPoNo);
    }
  };

  const handleExportApprovalExcel = async () => {
    try {
      const headerSheet = approvalRows.map((p) => ({
        발주번호: p.poNo,
        발주일: p.poDt,
        입고희망일: p.dueDt,
        발주처: p.orgNm,
        브랜드: p.brand,
        발주자: p.reqUserNm,
        공급업체: p.vendorNm,
        전송방식: hqPortalBadgeInfo(p.vendorPortalType).label,
        품목요약: p.repItemNm,
        최소발주충족: p.minOk,
        공급가액: p.poSupplyAmt,
        부가세: p.poVatAmt,
        발주합계: p.poAmt,
        진행상태: SCM_STATUS_LABELS[p.status],
        RPA접수번호: p.rpaRefNo ?? "",
      }));
      const lineSheet = approvalRows.flatMap((p) =>
        p.lines.map((l) => ({
          발주번호: p.poNo,
          발주일: p.poDt,
          발주처: p.orgNm,
          공급업체: p.vendorNm,
          행번: l.lineNo,
          원료명: l.matNm,
          품목코드: l.itemCd,
          품목명: l.itemNm,
          규격: l.spec,
          단위: l.unit,
          과세구분: l.taxType === "TAX" ? "과세" : "면세",
          발주수량: l.qty,
          단가: l.unitPrice,
          공급가액: l.supplyAmt,
          부가세: l.vatAmt,
          합계금액: l.amt,
        }))
      );
      await exportScmExcelSheets(`발주승인목록_${data.currentDateKst}.xlsx`, [
        { sheetName: "발주목록", rows: headerSheet },
        { sheetName: "발주품목상세", rows: lineSheet },
      ]);
    } catch (err: unknown) {
      onShowError(
        err instanceof Error ? err.message : "엑셀 파일 생성에 실패했습니다."
      );
    }
  };

  // =========================================================================
  // B-01 대시보드
  // =========================================================================
  if (activeMenu === "B01_DASHBOARD") {
    return (
      <HqDashboardPanel
        data={data}
        stats={dashboardStats}
        fromDt={fromDt}
        toDt={toDt}
        orgFilter={orgFilter}
        vendorFilter={vendorFilter}
        keyword={keyword}
        onChangeFromDt={setFromDt}
        onChangeToDt={setToDt}
        onChangeOrgFilter={setOrgFilter}
        onChangeVendorFilter={setVendorFilter}
        onChangeKeyword={setKeyword}
        onResetFilters={resetFilters}
        onNavigate={onNavigate}
        mapStatusToTab={(s) => mapStatusFilterToTab(s)}
      />
    );
  }

  // =========================================================================
  // B-02 발주 승인 관리
  // =========================================================================
  const allReqChecked =
    selectableReqPoNos.length > 0 &&
    selectableReqPoNos.every((no) => validSelectedPoNos.includes(no));
  const approvalGridSumAmt = approvalRows.reduce((acc, p) => acc + p.poAmt, 0);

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

      <div className="scm-panel p-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <ScmField label="조회 시작일">
            <input type="date" value={fromDt} onChange={(e) => setFromDt(e.target.value)} className="scm-input w-[134px]" />
          </ScmField>
          <ScmField label="조회 종료일">
            <input type="date" value={toDt} onChange={(e) => setToDt(e.target.value)} className="scm-input w-[134px]" />
          </ScmField>
          <ScmField label="발주처">
            <select value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="scm-select w-[164px]">
              <option value="ALL">전체 발주처</option>
              {data.orgs.map((o) => <option key={o.orgCd} value={o.orgCd}>[{o.orgType}] {o.orgNm}</option>)}
            </select>
          </ScmField>
          <ScmField label="공급업체">
            <select value={vendorFilter} onChange={(e) => setVendorFilter(e.target.value)} className="scm-select w-[170px]">
              <option value="ALL">전체 공급업체</option>
              {data.vendors.map((v) => <option key={v.vendorCd} value={v.vendorCd}>{v.vendorNm}</option>)}
            </select>
          </ScmField>
          <ScmField label="전송방식">
            <select value={portalFilter} onChange={(e) => setPortalFilter(e.target.value)} className="scm-select w-[132px]">
              <option value="ALL">전체 방식</option>
              <option value="ALIMTALK">알림톡</option>
              <option value="RPA_PORTAL">외부몰 RPA</option>
              <option value="PHONE_MANUAL">유선·대리접수</option>
            </select>
          </ScmField>
          <ScmField label="발주번호·품목 검색">
            <input type="text" value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="발주번호, 품목명" className="scm-input w-[160px]" />
          </ScmField>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={resetFilters} className="scm-btn">초기화</button>
          <button type="button" onClick={handleExportApprovalExcel} className="scm-btn">엑셀 다운로드</button>
        </div>
      </div>

      {/* 상태 탭 6개 + 일괄 액션 바 */}
      <div className="scm-panel p-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "REQ", label: "승인대기", cnt: tabCounts.REQ },
              {
                key: "SENT_NODLV",
                label: "업체 확인대기 · 납품불가",
                cnt: tabCounts.SENT_NODLV,
              },
              { key: "ACK_PART", label: "입고대기", cnt: tabCounts.ACK_PART },
              { key: "RCV_DONE", label: "입고·구매완료", cnt: tabCounts.RCV_DONE },
              { key: "REJ_CANCEL", label: "반려·취소", cnt: tabCounts.REJ_CANCEL },
              { key: "ALL", label: "전체", cnt: tabCounts.ALL },
            ] as Array<{ key: ApprovalTabKey; label: string; cnt: number }>
          ).map((t) => {
            const active = approvalTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setApprovalTab(t.key)}
                className={`scm-btn scm-btn-sm ${active ? "scm-btn-primary" : ""}`}
              >
                <span>{t.label}</span>
                <span
                  className={`px-1.5 rounded text-[10px] font-extrabold ${
                    active ? "bg-white/25 text-white" : "bg-slate-200 text-slate-800"
                  }`}
                >
                  {t.cnt}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-700 whitespace-nowrap">
            선택 {fmtNum(validSelectedPoNos.length)}건 | 합계{" "}
            <strong className="text-blue-800">{fmtKrw(selectedTotalAmt)}</strong>
          </span>
          <button
            type="button"
            disabled={busy || validSelectedPoNos.length === 0}
            onClick={() => handleApprovePos(validSelectedPoNos)}
            className="scm-btn scm-btn-sm scm-btn-primary"
          >
            선택 승인·전송
          </button>
          <button
            type="button"
            disabled={busy || validSelectedPoNos.length === 0}
            onClick={() => {
              setBatchRejectTargets(validSelectedPoNos);
              setBatchRejectReason("");
              setBatchRejectOpen(true);
            }}
            className="scm-btn scm-btn-sm scm-btn-danger"
          >
            선택 반려
          </button>
        </div>
      </div>

      {/* 발주 목록 그리드 + 단일 행 아코디언 */}
      <div className="scm-grid-wrap">
        <table className="scm-grid">
          <thead>
            <tr>
              <th className="w-[36px] text-center">
                <input
                  type="checkbox"
                  checked={allReqChecked}
                  disabled={selectableReqPoNos.length === 0}
                  onChange={toggleSelectAllReq}
                />
              </th>
              <th className="w-[70px]">상세</th>
              <th>발주번호</th>
              <th>진행상태</th>
              <th>발주일</th>
              <th>입고희망일</th>
              <th>발주처</th>
              <th>공급업체</th>
              <th>전송방식</th>
              <th>대표품목</th>
              <th>최소발주</th>
              <th className="text-right">발주금액(VAT포함)</th>
              <th>RPA · 접수정보</th>
            </tr>
          </thead>
          <tbody>
            {approvalRows.length === 0 ? (
              <tr className="scm-row">
                <td colSpan={13} className="text-center text-slate-500 py-8">
                  해당 탭 조건에 일치하는 발주 내역이 없습니다.
                </td>
              </tr>
            ) : (
              approvalRows.map((po) => {
                const isExpanded = expandedPoNo === po.poNo;
                const isReq = po.status === "REQ";
                const isNodlv = po.status === "NODLV";
                const isChecked = validSelectedPoNos.includes(po.poNo);
                const portal = hqPortalBadgeInfo(po.vendorPortalType);
                const poLogs = data.poLogs
                  .filter((l) => l.poNo === po.poNo)
                  .sort((a, b) => b.logId - a.logId);
                const hasInbound =
                  data.grs.some((g) => g.poNo === po.poNo && g.grQty > 0) ||
                  po.lines.some((l) => l.rcvQty > 0);
                const logOpen = Boolean(openLogPoNos[po.poNo]);

                const step2Done =
                  Boolean(po.apprAt || po.sendAt) ||
                  ["SENT", "NODLV", "ACK", "PART", "RCV", "DONE"].includes(po.status);
                const step3Done = ["ACK", "PART", "RCV", "DONE"].includes(po.status);
                const step4Done = ["PART", "RCV", "DONE"].includes(po.status);
                const step5Done = po.status === "DONE";

                return (
                  <React.Fragment key={po.poNo}>
                    <tr
                      className={`scm-row ${
                        isExpanded
                          ? "scm-row-active"
                          : isNodlv
                          ? "scm-row-alert font-bold"
                          : ""
                      }`}
                    >
                      <td className="text-center">
                        <input
                          type="checkbox"
                          disabled={!isReq}
                          checked={isChecked}
                          onChange={() =>
                            setSelectedPoNos((prev) =>
                              prev.includes(po.poNo)
                                ? prev.filter((x) => x !== po.poNo)
                                : [...prev, po.poNo]
                            )
                          }
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => setExpandedPoNo(isExpanded ? null : po.poNo)}
                          className={`scm-btn scm-btn-sm ${
                            isExpanded ? "scm-btn-primary" : ""
                          }`}
                        >
                          {isExpanded ? "접기 ▲" : "상세 ▼"}
                        </button>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => setExpandedPoNo(isExpanded ? null : po.poNo)}
                          className="font-bold text-blue-800 hover:underline whitespace-nowrap"
                        >
                          {po.poNo}
                        </button>
                      </td>
                      <td>
                        <ScmStatusBadge
                          status={po.status}
                          closeYn={po.closeYn}
                          delayLabel={po.delayLabel}
                        />
                      </td>
                      <td>{po.poDt}</td>
                      <td>{po.dueDt}</td>
                      <td>
                        {po.orgNm}{" "}
                        <span className="text-[11px] text-slate-500">({po.brand})</span>
                      </td>
                      <td className="font-bold">{po.vendorNm}</td>
                      <td>
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 text-[11px] font-bold border rounded whitespace-nowrap ${portal.cls}`}
                        >
                          {portal.label}
                        </span>
                      </td>
                      <td>{po.repItemNm}</td>
                      <td>
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 text-[11px] font-bold border rounded whitespace-nowrap ${
                            po.minOk === "충족"
                              ? "bg-emerald-100 text-emerald-900 border-emerald-500"
                              : "bg-red-100 text-red-900 border-red-500"
                          }`}
                        >
                          {po.minOk}
                        </span>
                      </td>
                      <td className="text-right font-bold">{fmtKrw(po.poAmt)}</td>
                      <td>
                        {po.rpaRefNo ? (
                          <span className="px-1.5 py-0.5 text-[11px] font-bold rounded bg-indigo-100 text-indigo-900 border border-indigo-400">
                            RPA: {po.rpaRefNo}
                          </span>
                        ) : po.ackType !== "NONE" ? (
                          <span className="text-[11px] text-slate-700 font-bold">
                            {ackTypeLabel(po.ackType)}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">-</span>
                        )}
                      </td>
                    </tr>

                    {isExpanded ? (
                      <tr className="scm-expand-row">
                        <td colSpan={13}>
                          <div className="space-y-3">
                            {po.status === "NODLV" ? (
                              <div className="p-3 rounded border-2 border-red-600 bg-red-50 flex flex-wrap items-center justify-between gap-3">
                                <div className="space-y-0.5 text-xs">
                                  <div className="font-extrabold text-red-800">
                                    ⚠ 공급업체 납품 불가 회신
                                  </div>
                                  <div className="text-red-950 font-bold">
                                    사유: {po.nodlvReason || "-"}
                                  </div>
                                  <div className="text-red-900">
                                    회신자: {po.nodlvNm || po.vendorContactNm || "-"} | 일시:{" "}
                                    {po.nodlvAt || "-"}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      setCancelTargetPo(po);
                                      setCancelReason("");
                                    }}
                                    className="scm-btn scm-btn-danger"
                                  >
                                    발주 취소
                                  </button>
                                  {po.replacementPoNo ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setApprovalTab("ALL");
                                        setExpandedPoNo(po.replacementPoNo);
                                      }}
                                      className="scm-btn scm-btn-success"
                                    >
                                      대체발주 조회 ({po.replacementPoNo}) →
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => openReorderModal(po)}
                                      className="scm-btn scm-btn-primary"
                                    >
                                      다른 업체로 재발주
                                    </button>
                                  )}
                                </div>
                              </div>
                            ) : null}

                            {/* 5단계 진행 스텝 */}
                            <div className="scm-subbar p-2.5 grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                              {[
                                {
                                  step: "1. 발주요청",
                                  done: true,
                                  alert: false,
                                  sub: `${po.reqUserNm} (${po.regAt})`,
                                },
                                {
                                  step: "2. 본사 승인·전송",
                                  done: step2Done,
                                  alert: po.status === "REJ",
                                  sub:
                                    po.status === "REJ"
                                      ? `반려 (${po.apprNm || "-"})`
                                      : po.apprAt
                                      ? `${po.apprNm || "본사"} (${po.apprAt})`
                                      : "대기",
                                },
                                {
                                  step: "3. 업체 확인",
                                  done: step3Done,
                                  alert: po.status === "NODLV",
                                  sub:
                                    po.status === "NODLV"
                                      ? `납품 불가 (${po.nodlvAt || "-"})`
                                      : po.ackAt
                                      ? `${ackTypeLabel(po.ackType)} (${po.ackAt})`
                                      : "미확인",
                                },
                                {
                                  step: "4. 입고",
                                  done: step4Done,
                                  alert: false,
                                  sub: po.lastGrDt ? `입고 ${po.lastGrDt}` : "입고전",
                                },
                                {
                                  step: "5. 본사 확인",
                                  done: step5Done,
                                  alert: false,
                                  sub: po.hqConfAt
                                    ? `${po.hqConfNm || "본사"} (${po.hqConfAt})`
                                    : po.status === "RCV"
                                    ? "본사 확인대기"
                                    : "대기",
                                },
                              ].map((s) => (
                                <div
                                  key={s.step}
                                  className={`px-2.5 py-1.5 rounded border ${
                                    s.alert
                                      ? "bg-red-100 border-red-600 text-red-900"
                                      : s.done
                                      ? "bg-emerald-50 border-emerald-600 text-emerald-950"
                                      : "bg-white border-slate-300 text-slate-600"
                                  }`}
                                >
                                  <div className="font-extrabold whitespace-nowrap">
                                    {s.alert ? "✕ " : s.done ? "✓ " : "○ "}
                                    {s.step}
                                  </div>
                                  <div className="text-[11px] truncate">{s.sub}</div>
                                </div>
                              ))}
                            </div>

                            {/* 기본 정보 3단 */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                              <div className="scm-panel p-2.5 space-y-1">
                                <div className="font-extrabold border-b border-slate-300 pb-1">
                                  발주처 · 발주자
                                </div>
                                <div>
                                  발주처: <strong>{po.orgNm}</strong> ({po.brand})
                                </div>
                                <div>
                                  발주자: {po.reqUserNm} ({po.reqUserMobileMasked})
                                </div>
                                <div>배송지: {po.shipAddr}</div>
                              </div>

                              <div className="scm-panel p-2.5 space-y-1">
                                <div className="font-extrabold border-b border-slate-300 pb-1 flex items-center justify-between">
                                  <span>공급업체 · 전송방식</span>
                                  <span
                                    className={`px-1.5 py-0.5 text-[10px] font-bold border rounded ${portal.cls}`}
                                  >
                                    {portal.label}
                                  </span>
                                </div>
                                <div>
                                  업체: <strong>{po.vendorNm}</strong> ({po.vendorContactNm} ·{" "}
                                  {po.vendorMobileMasked})
                                </div>
                                <div>
                                  배송요일:{" "}
                                  <strong className="text-blue-900">
                                    {po.vendorShipDays}
                                  </strong>
                                </div>
                                {po.vendorPortalType === "RPA_PORTAL" ? (
                                  <div>
                                    포털:{" "}
                                    <strong className="text-indigo-900">
                                      {po.vendorPortalUrl || "등록된 RPA 포털"}
                                    </strong>
                                    {po.rpaRefNo ? ` [${po.rpaRefNo}]` : ""}
                                  </div>
                                ) : null}
                              </div>

                              <div className="scm-panel p-2.5 space-y-1">
                                <div className="font-extrabold border-b border-slate-300 pb-1 flex items-center justify-between">
                                  <span>금액 · 최소발주</span>
                                  <span
                                    className={`px-1.5 py-0.5 text-[10px] font-bold border rounded ${
                                      po.minOk === "충족"
                                        ? "bg-emerald-100 text-emerald-900 border-emerald-500"
                                        : "bg-red-100 text-red-900 border-red-500"
                                    }`}
                                  >
                                    {po.minOk} (기준 {fmtKrw(po.vendorMinAmt)})
                                  </span>
                                </div>
                                <div>
                                  공급가 {fmtKrw(po.poSupplyAmt)} / 부가세{" "}
                                  {fmtKrw(po.poVatAmt)}
                                </div>
                                <div>
                                  합계(VAT포함):{" "}
                                  <strong className="text-blue-900">
                                    {fmtKrw(po.poAmt)}
                                  </strong>
                                </div>
                                <div>요청사항: {po.memo || "-"}</div>
                                {po.originPoNo || po.replacementPoNo ? (
                                  <div className="flex flex-wrap gap-2 pt-0.5">
                                    {po.originPoNo ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setApprovalTab("ALL");
                                          setExpandedPoNo(po.originPoNo);
                                        }}
                                        className="text-blue-800 font-bold underline"
                                      >
                                        원 발주: {po.originPoNo}
                                      </button>
                                    ) : null}
                                    {po.replacementPoNo ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setApprovalTab("ALL");
                                          setExpandedPoNo(po.replacementPoNo);
                                        }}
                                        className="text-indigo-800 font-bold underline"
                                      >
                                        대체발주: {po.replacementPoNo}
                                      </button>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            </div>

                            {po.rejectReason || po.cancelReason || po.vendorReplyNote ? (
                              <div className="scm-subbar px-3 py-2 text-xs flex flex-wrap items-center gap-4">
                                {po.rejectReason ? (
                                  <span className="text-red-800 font-bold">
                                    반려 사유: {po.rejectReason}
                                  </span>
                                ) : null}
                                {po.cancelReason ? (
                                  <span className="text-slate-800 font-bold">
                                    취소 사유: {po.cancelReason} ({po.cancelNm || "-"})
                                  </span>
                                ) : null}
                                {po.vendorReplyNote ? (
                                  <span className="text-blue-900 font-bold">
                                    접수 메모: {po.vendorReplyNote}
                                  </span>
                                ) : null}
                              </div>
                            ) : null}

                            {/* 품목 그리드 */}
                            <div className="scm-grid-wrap">
                              <table className="scm-grid">
                                <thead>
                                  <tr>
                                    <th>행번</th>
                                    <th>원료명</th>
                                    <th>품목코드</th>
                                    <th>품목명</th>
                                    <th>규격</th>
                                    <th>단위</th>
                                    <th>과세</th>
                                    <th className="text-right">발주수량</th>
                                    <th className="text-right">적용단가</th>
                                    <th className="text-right">공급가액</th>
                                    <th className="text-right">부가세</th>
                                    <th className="text-right">합계금액</th>
                                    <th className="text-right">순입고량</th>
                                    <th className="text-right">잔량</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {po.lines.map((line) => (
                                    <tr key={line.lineNo} className="scm-row">
                                      <td>{line.lineNo}</td>
                                      <td>{line.matNm}</td>
                                      <td className="font-mono">{line.itemCd}</td>
                                      <td className="font-bold">{line.itemNm}</td>
                                      <td>{line.spec}</td>
                                      <td>{line.unit}</td>
                                      <td>{line.taxType === "TAX" ? "과세" : "면세"}</td>
                                      <td className="text-right font-bold">
                                        {fmtNum(line.qty)}
                                      </td>
                                      <td className="text-right">{fmtKrw(line.unitPrice)}</td>
                                      <td className="text-right">{fmtKrw(line.supplyAmt)}</td>
                                      <td className="text-right">{fmtKrw(line.vatAmt)}</td>
                                      <td className="text-right font-bold">
                                        {fmtKrw(line.amt)}
                                      </td>
                                      <td className="text-right">{fmtNum(line.netRcvQty)}</td>
                                      <td className="text-right">{fmtNum(line.remainQty)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>

                            {/* 상태별 액션 버튼 바 */}
                            <div className="scm-subbar p-2.5 flex flex-wrap items-end justify-between gap-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setPreviewPo(po)}
                                  className="scm-btn"
                                >
                                  발주서 미리보기
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenLogPoNos((prev) => ({
                                      ...prev,
                                      [po.poNo]: !prev[po.poNo],
                                    }))
                                  }
                                  className="scm-btn"
                                >
                                  처리 이력 ({poLogs.length}){logOpen ? " ▲" : " ▼"}
                                </button>
                                {po.status === "RCV" ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onNavigate("B03_INBOUND_CHECK", {
                                        statusFilter: "RCV",
                                        focusPoNo: po.poNo,
                                      })
                                    }
                                    className="scm-btn scm-btn-success"
                                  >
                                    입고 현황 확인 이동 →
                                  </button>
                                ) : null}
                              </div>

                              {po.status === "REQ" ? (
                                <div className="flex flex-wrap items-end gap-2">
                                  <ScmField label="반려 사유">
                                    <input
                                      type="text"
                                      value={inlineRejectReason[po.poNo] || ""}
                                      onChange={(e) =>
                                        setInlineRejectReason((prev) => ({
                                          ...prev,
                                          [po.poNo]: e.target.value,
                                        }))
                                      }
                                      placeholder="반려 시 사유 입력"
                                      className="scm-input w-[210px]"
                                    />
                                  </ScmField>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleSingleReject(po)}
                                    className="scm-btn scm-btn-danger"
                                  >
                                    반려
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleApprovePos([po.poNo])}
                                    className="scm-btn scm-btn-primary"
                                  >
                                    승인·전송
                                  </button>
                                  {po.vendorPortalType === "RPA_PORTAL" ? (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleRunRpaOrder(po)}
                                      className="scm-btn scm-btn-success"
                                    >
                                      외부몰 RPA 발주 실행
                                    </button>
                                  ) : null}
                                </div>
                              ) : null}

                              {po.status === "SENT" ? (
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleResendNoti(po)}
                                    className="scm-btn"
                                  >
                                    재전송
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      setProxyAckPo(po);
                                      setProxyPromisedDt(po.dueDt);
                                      setProxyNote("유선 납품확약 확인 및 본사 대리접수");
                                    }}
                                    className="scm-btn scm-btn-warning"
                                  >
                                    본사 대리접수
                                  </button>
                                  {po.vendorPortalType === "RPA_PORTAL" ? (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleRunRpaOrder(po)}
                                      className="scm-btn scm-btn-primary"
                                    >
                                      외부몰 RPA 발주 실행
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      setCancelTargetPo(po);
                                      setCancelReason("");
                                    }}
                                    className="scm-btn scm-btn-danger"
                                  >
                                    발주 취소
                                  </button>
                                </div>
                              ) : null}

                              {po.status === "NODLV" ? (
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      setCancelTargetPo(po);
                                      setCancelReason("");
                                    }}
                                    className="scm-btn scm-btn-danger"
                                  >
                                    발주 취소
                                  </button>
                                  {!po.replacementPoNo ? (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => openReorderModal(po)}
                                      className="scm-btn scm-btn-primary"
                                    >
                                      다른 업체로 재발주
                                    </button>
                                  ) : null}
                                </div>
                              ) : null}

                              {po.status === "ACK" && !hasInbound ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    setCancelTargetPo(po);
                                    setCancelReason("");
                                  }}
                                  className="scm-btn scm-btn-danger"
                                >
                                  발주 취소
                                </button>
                              ) : null}
                            </div>

                            {logOpen ? (
                              <div className="scm-panel p-2.5 space-y-1.5">
                                <div className="text-xs font-extrabold">
                                  처리 이력 (PO_LOG)
                                </div>
                                <div className="scm-grid-wrap">
                                  <table className="scm-grid">
                                    <thead>
                                      <tr>
                                        <th>일시</th>
                                        <th>액션구분</th>
                                        <th>상태전이</th>
                                        <th>처리자</th>
                                        <th>상세 기록</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {poLogs.map((log) => (
                                        <tr key={log.logId} className="scm-row">
                                          <td>{log.createdAt}</td>
                                          <td className="font-bold">{log.actionType}</td>
                                          <td>
                                            {log.prevStatus || "-"} →{" "}
                                            <strong>{log.nextStatus || "-"}</strong>
                                          </td>
                                          <td>{log.actorNm}</td>
                                          <td>{log.detail}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            ) : null}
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
        <div className="flex flex-wrap items-center gap-3">
          <span>조회 {fmtNum(approvalRows.length)}건</span>
          <span className="text-slate-400">|</span>
          <span>조회 합계(VAT포함) {fmtKrw(approvalGridSumAmt)}</span>
          <span className="text-slate-400">|</span>
          <span className="text-blue-800">
            선택 승인대상 {fmtNum(validSelectedPoNos.length)}건 ({fmtKrw(selectedTotalAmt)})
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy || validSelectedPoNos.length === 0}
            onClick={() => {
              setBatchRejectTargets(validSelectedPoNos);
              setBatchRejectReason("");
              setBatchRejectOpen(true);
            }}
            className="scm-btn scm-btn-danger"
          >
            선택 반려 ({validSelectedPoNos.length})
          </button>
          <button
            type="button"
            disabled={busy || validSelectedPoNos.length === 0}
            onClick={() => handleApprovePos(validSelectedPoNos)}
            className="scm-btn scm-btn-primary"
          >
            선택 승인·전송 ({validSelectedPoNos.length})
          </button>
        </div>
      </div>

      <HqBatchRejectModal open={batchRejectOpen} targets={batchRejectTargets} pos={data.pos} reason={batchRejectReason} busy={busy} onChangeReason={setBatchRejectReason} onExcludeTarget={(no) => setBatchRejectTargets((prev) => prev.filter((x) => x !== no))} onClose={() => setBatchRejectOpen(false)} onSubmit={submitBatchReject} />
      <HqPoPrintPreviewModal po={previewPo} onClose={() => setPreviewPo(null)} />
      <HqProxyAckModal po={proxyAckPo} promisedDt={proxyPromisedDt} note={proxyNote} busy={busy} onChangePromisedDt={setProxyPromisedDt} onChangeNote={setProxyNote} onClose={() => setProxyAckPo(null)} onSubmit={submitProxyAck} />
      <HqCancelPoModal po={cancelTargetPo} reason={cancelReason} busy={busy} onChangeReason={setCancelReason} onClose={() => setCancelTargetPo(null)} onSubmit={submitCancelPo} />
      <HqReorderAltVendorModal po={reorderPo} candidates={altVendorCandidates} selectedVendorCd={reorderAltVendorCd} dueDt={reorderDueDt} reason={reorderReason} busy={busy} data={data} onSelectVendor={setReorderAltVendorCd} onChangeDueDt={setReorderDueDt} onChangeReason={setReorderReason} onClose={() => setReorderPo(null)} onSubmit={submitReorderAltVendor} />
    </div>
  );
}

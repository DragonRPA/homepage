"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  SCM_ROLE_LABELS,
  type ScmItemVendor,
  type ScmRetroPreviewRow,
} from "@/lib/scmDemoTypes";
import { ScmField, ScmStatusBadge } from "@/app/scm/components/shared/ScmSharedUi";
import { exportScmExcelSheets, fmtKrw, fmtNum } from "@/lib/scmClientApi";
import type { ScmHqViewProps } from "./HqDashboardAndApproval";
import HqRankAndMasterPanels from "./HqRankAndMasterPanels";

export default function HqPriceRankMaster(props: ScmHqViewProps) {
  const { data, activeMenu, busy, onAction, onShowError } = props;
  const isSysAdmin = data.activeUser.roleCd === "R01";
  const canEditPrice =
    data.activeUser.priceAuthYn === "Y" || data.activeUser.roleCd === "R01";

  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [priceVendorFilter, setPriceVendorFilter] = useState<string>("ALL");
  const [priceTaxFilter, setPriceTaxFilter] = useState<string>("ALL");
  const [priceRankFilter, setPriceRankFilter] = useState<string>("ALL");
  const [priceKeyword, setPriceKeyword] = useState<string>("");
  const [expandedPriceKey, setExpandedPriceKey] = useState<string | null>(null);

  const [editNewPrice, setEditNewPrice] = useState<string>("");
  const [editPriceFrom, setEditPriceFrom] = useState<string>(data.currentDateKst);
  const [editPriceReason, setEditPriceReason] = useState<string>("");
  const [editIncludeDone, setEditIncludeDone] = useState<boolean>(false);
  const [retroRows, setRetroRows] = useState<ScmRetroPreviewRow[]>([]);
  const [retroLoading, setRetroLoading] = useState<boolean>(false);

  const [newPriceModalOpen, setNewPriceModalOpen] = useState<boolean>(false);
  const [npItemCd, setNpItemCd] = useState<string>("");
  const [npVendorCd, setNpVendorCd] = useState<string>("");
  const [npUnitPrice, setNpUnitPrice] = useState<string>("10000");
  const [npPriceFrom, setNpPriceFrom] = useState<string>(data.currentDateKst);
  const [npRankNo, setNpRankNo] = useState<1 | 2 | 3>(1);
  const [npReason, setNpReason] = useState<string>("");

  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authReason, setAuthReason] = useState<string>(
    "본사 구매담당 단가조정 권한 변경"
  );

  const filteredItemVendors = useMemo(() => {
    const kw = priceKeyword.trim().toLowerCase();
    return data.itemVendors
      .filter((iv) => {
        if (priceVendorFilter !== "ALL" && iv.vendorCd !== priceVendorFilter) {
          return false;
        }
        if (priceTaxFilter !== "ALL" && iv.taxType !== priceTaxFilter) {
          return false;
        }
        if (priceRankFilter !== "ALL" && String(iv.rankNo) !== priceRankFilter) {
          return false;
        }
        if (kw) {
          const hit =
            iv.itemCd.toLowerCase().includes(kw) ||
            iv.itemNm.toLowerCase().includes(kw) ||
            iv.matNm.toLowerCase().includes(kw) ||
            iv.vendorNm.toLowerCase().includes(kw);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) =>
        a.itemCd !== b.itemCd
          ? a.itemCd.localeCompare(b.itemCd)
          : a.rankNo - b.rankNo
      );
  }, [
    data.itemVendors,
    priceVendorFilter,
    priceTaxFilter,
    priceRankFilter,
    priceKeyword,
  ]);

  const activeExpandedIv = useMemo(() => {
    if (!expandedPriceKey) return null;
    return (
      data.itemVendors.find(
        (iv) => `${iv.itemCd}__${iv.vendorCd}` === expandedPriceKey
      ) || null
    );
  }, [expandedPriceKey, data.itemVendors]);

  const fetchRetroPreview = async (opts: {
    itemCd: string;
    vendorCd: string;
    newPrice: number;
    priceFrom: string;
    includeDone: boolean;
  }) => {
    if (opts.priceFrom >= data.currentDateKst || opts.newPrice <= 0) {
      setRetroRows([]);
      return;
    }
    setRetroLoading(true);
    try {
      const res = await onAction("PREVIEW_RETRO_PRICE", {
        itemCd: opts.itemCd,
        vendorCd: opts.vendorCd,
        newPrice: opts.newPrice,
        priceFrom: opts.priceFrom,
        includeDoneYn: opts.includeDone ? "Y" : "N",
      });
      if (res.ok && res.previewRows) {
        setRetroRows(res.previewRows);
      }
    } finally {
      setRetroLoading(false);
    }
  };

  useEffect(() => {
    if (activeMenu !== "B04_PRICE_CHANGE" || !activeExpandedIv) return;
    if (editPriceFrom >= data.currentDateKst) {
      setRetroRows([]);
      return;
    }
    const priceNum = Math.trunc(Number(editNewPrice) || 0);
    if (priceNum <= 0) return;

    const timer = window.setTimeout(() => {
      void fetchRetroPreview({
        itemCd: activeExpandedIv.itemCd,
        vendorCd: activeExpandedIv.vendorCd,
        newPrice: priceNum,
        priceFrom: editPriceFrom,
        includeDone: editIncludeDone,
      });
    }, 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeMenu,
    activeExpandedIv?.itemCd,
    activeExpandedIv?.vendorCd,
    editNewPrice,
    editPriceFrom,
    editIncludeDone,
    data.currentDateKst,
  ]);

  const openNewPriceModal = (preset?: { itemCd?: string; rankNo?: 1 | 2 | 3 }) => {
    if (!canEditPrice) {
      onShowError("단가조정 권한(priceAuthYn=Y)이 있는 계정만 단가를 등록할 수 있습니다.");
      return;
    }
    const defaultItem = preset?.itemCd || data.items[0]?.itemCd || "";
    const mapped = new Set(
      data.itemVendors
        .filter((iv) => iv.itemCd === defaultItem)
        .map((iv) => iv.vendorCd)
    );
    const unmapped =
      data.vendors.find((v) => !mapped.has(v.vendorCd)) || data.vendors[0];
    setNpItemCd(defaultItem);
    setNpVendorCd(unmapped?.vendorCd || "");
    setNpUnitPrice("10000");
    setNpPriceFrom(data.currentDateKst);
    setNpRankNo(preset?.rankNo || 1);
    setNpReason("신규 공급업체 단가 등록");
    setNewPriceModalOpen(true);
  };

  const submitNewPriceModal = async () => {
    const priceNum = Math.trunc(Number(npUnitPrice) || 0);
    if (!npItemCd || !npVendorCd || priceNum <= 0) {
      onShowError("품목, 공급업체, 0원 초과 단가를 입력해 주십시오.");
      return;
    }
    const res = await onAction("REGISTER_NEW_ITEM_VENDOR_PRICE", {
      itemCd: npItemCd,
      vendorCd: npVendorCd,
      unitPrice: priceNum,
      priceFrom: npPriceFrom || data.currentDateKst,
      rankNo: npRankNo,
      reason: npReason.trim() || "신규 단가 등록",
    });
    if (!res.ok) return;
    setActionBanner(res.message || "신규 단가 등록 완료");
    setNewPriceModalOpen(false);
  };

  const renderNewPriceModal = () => {
    if (!newPriceModalOpen) return null;
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 scm-no-print">
        <div className="scm-panel w-full max-w-lg p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-300 pb-2">
            <h3 className="text-sm font-extrabold">품목 × 공급업체 단가 등록</h3>
            <button
              type="button"
              onClick={() => setNewPriceModalOpen(false)}
              className="scm-btn scm-btn-sm"
            >
              닫기
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <ScmField label="품목" required className="sm:col-span-2">
              <select
                value={npItemCd}
                onChange={(e) => setNpItemCd(e.target.value)}
                className="scm-select w-full"
              >
                {data.items.map((it) => (
                  <option key={it.itemCd} value={it.itemCd}>
                    [{it.itemCd}] {it.itemNm} ({it.spec} · {it.unit})
                  </option>
                ))}
              </select>
            </ScmField>
            <ScmField label="공급업체" required>
              <select
                value={npVendorCd}
                onChange={(e) => setNpVendorCd(e.target.value)}
                className="scm-select w-full"
              >
                {data.vendors.map((v) => (
                  <option key={v.vendorCd} value={v.vendorCd}>
                    {v.vendorNm} ({v.shipDays})
                  </option>
                ))}
              </select>
            </ScmField>
            <ScmField label="공급 순위" required>
              <select
                value={npRankNo}
                onChange={(e) => setNpRankNo(Number(e.target.value) as 1 | 2 | 3)}
                className="scm-select w-full"
              >
                <option value={1}>1순위</option>
                <option value={2}>2순위</option>
                <option value={3}>3순위</option>
              </select>
            </ScmField>
            <ScmField label="단가 (원)" required>
              <input
                type="number"
                min={1}
                value={npUnitPrice}
                onChange={(e) => setNpUnitPrice(e.target.value)}
                className="scm-input w-full"
              />
            </ScmField>
            <ScmField label="적용일" required>
              <input
                type="date"
                value={npPriceFrom}
                onChange={(e) => setNpPriceFrom(e.target.value)}
                className="scm-input w-full"
              />
            </ScmField>
          </div>
          <ScmField label="등록 사유" required>
            <input
              type="text"
              value={npReason}
              onChange={(e) => setNpReason(e.target.value)}
              className="scm-input w-full"
            />
          </ScmField>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setNewPriceModalOpen(false)}
              className="scm-btn"
            >
              취소
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={submitNewPriceModal}
              className="scm-btn scm-btn-primary"
            >
              등록 확정
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (activeMenu === "B05_VENDOR_RANK" || activeMenu === "B07_MASTER") {
    return (
      <>
        <HqRankAndMasterPanels
          {...props}
          onOpenNewPriceModal={(preset) => openNewPriceModal(preset)}
        />
        {renderNewPriceModal()}
      </>
    );
  }

  // B-04 단가 변동 관리
  const openPriceAccordion = (iv: ScmItemVendor) => {
    const key = `${iv.itemCd}__${iv.vendorCd}`;
    if (expandedPriceKey === key) {
      setExpandedPriceKey(null);
      setRetroRows([]);
      return;
    }
    setExpandedPriceKey(key);
    setEditNewPrice(String(iv.unitPrice));
    setEditPriceFrom(data.currentDateKst);
    setEditPriceReason("");
    setEditIncludeDone(false);
    setRetroRows([]);
  };

  const submitSinglePriceChange = async (iv: ScmItemVendor) => {
    if (!canEditPrice) {
      onShowError("단가조정 권한이 없습니다.");
      return;
    }
    const priceNum = Math.trunc(Number(editNewPrice) || 0);
    const reason = editPriceReason.trim();
    if (priceNum <= 0 || !editPriceFrom || !reason) {
      onShowError("새 단가, 적용일자, 변경 사유를 모두 입력해 주십시오.");
      return;
    }
    if (retroRows.some((r) => r.lockedMonthYn === "Y")) {
      onShowError("월 마감 잠금 기간 포함 — 소급 단가 변동이 차단되었습니다.");
      return;
    }
    const res = await onAction("CHANGE_ITEM_PRICE", {
      itemCd: iv.itemCd,
      vendorCd: iv.vendorCd,
      newPrice: priceNum,
      priceFrom: editPriceFrom,
      includeDoneYn: editIncludeDone ? "Y" : "N",
      reason,
    });
    if (!res.ok) return;
    setActionBanner(res.message || "단가 변동 완료");
    setEditPriceReason("");
  };

  const handleDownloadPriceTemplate = async () => {
    try {
      const rows = filteredItemVendors.map((iv) => ({
        품목코드: iv.itemCd,
        품목명: iv.itemNm,
        업체코드: iv.vendorCd,
        업체명: iv.vendorNm,
        현재단가: iv.unitPrice,
        변경단가: iv.unitPrice,
        적용일: data.currentDateKst,
        변경사유: "정기 단가 조정",
      }));
      await exportScmExcelSheets(
        `단가일괄변경_양식_${data.currentDateKst}.xlsx`,
        [{ sheetName: "단가일괄변경", rows }]
      );
    } catch (err: unknown) {
      onShowError(
        err instanceof Error ? err.message : "엑셀 양식 생성에 실패했습니다."
      );
    }
  };

  const handleUploadPriceExcel = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !canEditPrice) return;
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheetName = wb.SheetNames[0];
      if (!sheetName) {
        onShowError("엑셀 시트를 찾을 수 없습니다.");
        return;
      }
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        wb.Sheets[sheetName],
        { defval: "" }
      );
      const parsedRows: Array<{
        itemCd: string;
        vendorCd: string;
        newPrice: number;
        priceFrom: string;
        reason: string;
      }> = [];

      for (const r of rawRows) {
        const itemCd = String(r["품목코드"] ?? r["itemCd"] ?? "").trim();
        const vendorCd = String(r["업체코드"] ?? r["vendorCd"] ?? "").trim();
        const rawPrice =
          r["변경단가"] ?? r["newPrice"] ?? r["단가"] ?? r["unitPrice"] ?? 0;
        const newPrice = Math.trunc(
          Number(String(rawPrice).replace(/[,₩\s]/g, "")) || 0
        );
        const priceFrom =
          String(r["적용일"] ?? r["priceFrom"] ?? "").trim() ||
          data.currentDateKst;
        const reason =
          String(r["변경사유"] ?? r["reason"] ?? "").trim() ||
          "엑셀 일괄 단가 업로드";
        if (!itemCd || !vendorCd || newPrice <= 0) continue;
        const ex = data.itemVendors.find(
          (iv) => iv.itemCd === itemCd && iv.vendorCd === vendorCd
        );
        if (ex && ex.unitPrice === newPrice && priceFrom === ex.priceFrom) {
          continue;
        }
        parsedRows.push({ itemCd, vendorCd, newPrice, priceFrom, reason });
      }

      if (parsedRows.length === 0) {
        onShowError("변경된 단가 행이 없습니다. 양식의 변경단가를 수정한 뒤 업로드해 주십시오.");
        return;
      }
      const res = await onAction("BULK_CHANGE_PRICES", { rows: parsedRows });
      if (!res.ok) return;
      setActionBanner(res.message || `단가 ${parsedRows.length}건 일괄 반영 완료`);
    } catch (err: unknown) {
      onShowError(
        err instanceof Error ? err.message : "엑셀 업로드 파싱 오류가 발생했습니다."
      );
    }
  };

  const handleToggleUserPriceAuth = async (
    targetUserId: string,
    currentVal: "Y" | "N"
  ) => {
    if (!authReason.trim()) {
      onShowError("권한 변경 사유를 입력해 주십시오.");
      return;
    }
    const nextVal: "Y" | "N" = currentVal === "Y" ? "N" : "Y";
    const res = await onAction("TOGGLE_PRICE_AUTH", {
      targetUserId,
      priceAuthYn: nextVal,
      reason: authReason.trim(),
    });
    if (!res.ok) return;
    setActionBanner(res.message || "단가조정 권한 변경 완료");
  };

  const hqUsers = data.personas.filter(
    (u) => u.roleCd === "R01" || u.roleCd === "R02" || u.roleCd === "R03"
  );

  return (
    <div className="space-y-3">
      {!canEditPrice ? (
        <div className="scm-panel p-3 border-2 border-red-600 bg-red-50 text-xs font-extrabold text-red-900">
          🔒 단가조정 권한 미보유 계정 ({data.activeUser.userNm}) — 읽기 전용 잠금 상태입니다.
        </div>
      ) : null}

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
          <ScmField label="공급업체">
            <select
              value={priceVendorFilter}
              onChange={(e) => setPriceVendorFilter(e.target.value)}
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
          <ScmField label="과세구분">
            <select
              value={priceTaxFilter}
              onChange={(e) => setPriceTaxFilter(e.target.value)}
              className="scm-select w-[116px]"
            >
              <option value="ALL">전체</option>
              <option value="TAX">과세(TAX)</option>
              <option value="FREE">면세(FREE)</option>
            </select>
          </ScmField>
          <ScmField label="순위">
            <select
              value={priceRankFilter}
              onChange={(e) => setPriceRankFilter(e.target.value)}
              className="scm-select w-[110px]"
            >
              <option value="ALL">전체 순위</option>
              <option value="1">1순위</option>
              <option value="2">2순위</option>
              <option value="3">3순위</option>
            </select>
          </ScmField>
          <ScmField label="품목 · 업체 검색">
            <input
              type="text"
              value={priceKeyword}
              onChange={(e) => setPriceKeyword(e.target.value)}
              placeholder="품목명, 품목코드, 원료명"
              className="scm-input w-[190px]"
            />
          </ScmField>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleUploadPriceExcel}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy || !canEditPrice}
            onClick={() => openNewPriceModal()}
            className="scm-btn scm-btn-primary"
          >
            + 단가 등록
          </button>
          <button
            type="button"
            onClick={handleDownloadPriceTemplate}
            className="scm-btn"
          >
            엑셀 양식 다운로드
          </button>
          <button
            type="button"
            disabled={busy || !canEditPrice}
            onClick={() => fileInputRef.current?.click()}
            className="scm-btn scm-btn-success"
          >
            단가 엑셀 업로드
          </button>
          {isSysAdmin ? (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="scm-btn scm-btn-warning"
            >
              권한 관리
            </button>
          ) : null}
        </div>
      </div>

      <div className="scm-grid-wrap">
        <table className="scm-grid">
          <thead>
            <tr>
              <th className="w-[82px]">변경</th>
              <th>품목코드</th>
              <th>품목명</th>
              <th>과세구분</th>
              <th>업체</th>
              <th>순위</th>
              <th>단위</th>
              <th className="text-right">현재 단가</th>
              <th>적용일</th>
              <th>예정 단가</th>
            </tr>
          </thead>
          <tbody>
            {filteredItemVendors.length === 0 ? (
              <tr className="scm-row">
                <td colSpan={10} className="text-center text-slate-500 py-8">
                  조건에 일치하는 단가 내역이 없습니다.
                </td>
              </tr>
            ) : (
              filteredItemVendors.map((iv) => {
                const rowKey = `${iv.itemCd}__${iv.vendorCd}`;
                const isOpen = expandedPriceKey === rowKey;
                const newPriceNum = Math.trunc(Number(editNewPrice) || 0);
                const diffPrice = newPriceNum - iv.unitPrice;
                const diffRate =
                  iv.unitPrice > 0
                    ? Math.round((diffPrice / iv.unitPrice) * 10000) / 100
                    : 0;
                const isRetro = editPriceFrom < data.currentDateKst;
                const isFuture = editPriceFrom > data.currentDateKst;
                const hasLockedRetro = retroRows.some(
                  (r) => r.lockedMonthYn === "Y"
                );
                const itemHists = data.priceHists
                  .filter(
                    (h) => h.itemCd === iv.itemCd && h.vendorCd === iv.vendorCd
                  )
                  .sort((a, b) => b.histId - a.histId);

                return (
                  <React.Fragment key={rowKey}>
                    <tr
                      onClick={() => openPriceAccordion(iv)}
                      className={`scm-row cursor-pointer ${
                        isOpen ? "scm-row-active" : ""
                      }`}
                    >
                      <td
                        onClick={(e) => {
                          e.stopPropagation();
                          openPriceAccordion(iv);
                        }}
                      >
                        <button
                          type="button"
                          className={`scm-btn scm-btn-sm ${
                            isOpen ? "scm-btn-primary" : ""
                          }`}
                        >
                          {isOpen ? "접기 ▲" : "변경 ▼"}
                        </button>
                      </td>
                      <td className="font-mono">{iv.itemCd}</td>
                      <td className="font-bold">
                        {iv.itemNm}{" "}
                        <span className="text-[11px] text-slate-500 font-normal">
                          ({iv.spec})
                        </span>
                      </td>
                      <td>{iv.taxType === "TAX" ? "과세" : "면세"}</td>
                      <td className="font-bold">{iv.vendorNm}</td>
                      <td>
                        {iv.rankNo}순위{iv.useYn === "N" ? "(OFF)" : ""}
                      </td>
                      <td>{iv.unit}</td>
                      <td className="text-right font-extrabold">
                        {fmtKrw(iv.unitPrice)}
                      </td>
                      <td>{iv.priceFrom}</td>
                      <td>
                        {iv.scheduledPrice !== null ? (
                          <span className="px-1.5 py-0.5 text-[11px] font-bold rounded bg-indigo-100 text-indigo-900 border border-indigo-400">
                            {fmtKrw(iv.scheduledPrice)} ({iv.scheduledFrom})
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                    </tr>

                    {isOpen ? (
                      <tr className="scm-expand-row">
                        <td colSpan={10}>
                          <div className="space-y-3">
                            <div className="scm-panel p-3 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-2">
                                <div className="text-xs font-extrabold">
                                  [{iv.itemCd}] {iv.itemNm} × {iv.vendorNm} — 현재 단가{" "}
                                  {fmtKrw(iv.unitPrice)}
                                </div>
                                <span
                                  className={`px-2 py-0.5 text-[11px] font-extrabold rounded border ${
                                    isFuture
                                      ? "bg-indigo-100 text-indigo-900 border-indigo-500"
                                      : isRetro
                                      ? "bg-amber-100 text-amber-950 border-amber-600"
                                      : "bg-emerald-100 text-emerald-900 border-emerald-600"
                                  }`}
                                >
                                  {isFuture ? "예약" : isRetro ? "소급" : "적용"}
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                                <ScmField label="새 단가 (원)" required>
                                  <input
                                    type="number"
                                    min={1}
                                    disabled={!canEditPrice}
                                    value={editNewPrice}
                                    onChange={(e) => setEditNewPrice(e.target.value)}
                                    className="scm-input w-full font-bold"
                                  />
                                </ScmField>
                                <ScmField label="증감액 · 증감률">
                                  <div
                                    className={`h-[33px] px-2.5 flex items-center rounded border border-slate-300 bg-slate-50 text-xs font-extrabold whitespace-nowrap ${
                                      diffPrice > 0
                                        ? "text-red-700"
                                        : diffPrice < 0
                                        ? "text-emerald-800"
                                        : ""
                                    }`}
                                  >
                                    {diffPrice > 0
                                      ? `+${fmtKrw(diffPrice)} (+${diffRate}%)`
                                      : diffPrice < 0
                                      ? `-${fmtKrw(Math.abs(diffPrice))} (${diffRate}%)`
                                      : "₩0 (0%)"}
                                  </div>
                                </ScmField>
                                <ScmField label="적용일자" required>
                                  <input
                                    type="date"
                                    disabled={!canEditPrice}
                                    value={editPriceFrom}
                                    onChange={(e) => setEditPriceFrom(e.target.value)}
                                    className="scm-input w-full"
                                  />
                                </ScmField>
                                <ScmField
                                  label="변경 사유"
                                  required
                                  className="sm:col-span-2"
                                >
                                  <input
                                    type="text"
                                    disabled={!canEditPrice}
                                    value={editPriceReason}
                                    onChange={(e) =>
                                      setEditPriceReason(e.target.value)
                                    }
                                    placeholder="시세 변동 또는 계약 단가 조정 사유 입력"
                                    className="scm-input w-full"
                                  />
                                </ScmField>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-3">
                                  <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer whitespace-nowrap">
                                    <input
                                      type="checkbox"
                                      disabled={!canEditPrice || isFuture}
                                      checked={editIncludeDone}
                                      onChange={(e) =>
                                        setEditIncludeDone(e.target.checked)
                                      }
                                    />
                                    <span>구매완료(DONE) 건 소급 포함</span>
                                  </label>
                                  {isRetro ? (
                                    <button
                                      type="button"
                                      disabled={busy || retroLoading}
                                      onClick={() =>
                                        void fetchRetroPreview({
                                          itemCd: iv.itemCd,
                                          vendorCd: iv.vendorCd,
                                          newPrice: newPriceNum,
                                          priceFrom: editPriceFrom,
                                          includeDone: editIncludeDone,
                                        })
                                      }
                                      className="scm-btn scm-btn-sm"
                                    >
                                      소급 영향 미리보기
                                    </button>
                                  ) : null}
                                </div>

                                <button
                                  type="button"
                                  disabled={busy || !canEditPrice || hasLockedRetro}
                                  onClick={() => submitSinglePriceChange(iv)}
                                  className="scm-btn scm-btn-primary"
                                >
                                  변동 완료
                                </button>
                              </div>
                            </div>

                            {isRetro ? (
                              <div className="scm-panel p-2.5 space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="text-xs font-extrabold">
                                    소급 영향 발주 ({retroRows.length}건)
                                  </div>
                                  {hasLockedRetro ? (
                                    <span className="px-2.5 py-1 text-xs font-extrabold rounded border-2 border-red-600 bg-red-100 text-red-900">
                                      ⚠ 월 마감 잠금 기간 포함 — 소급 차단
                                    </span>
                                  ) : null}
                                </div>
                                <div className="scm-grid-wrap">
                                  <table className="scm-grid">
                                    <thead>
                                      <tr>
                                        <th>발주번호</th>
                                        <th>발주일</th>
                                        <th>발주처</th>
                                        <th>상태</th>
                                        <th className="text-right">수량</th>
                                        <th className="text-right">기존금액</th>
                                        <th className="text-right">변경금액</th>
                                        <th className="text-right">차액</th>
                                        <th>마감잠금여부</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {retroRows.length === 0 ? (
                                        <tr className="scm-row">
                                          <td
                                            colSpan={9}
                                            className="text-center text-slate-500"
                                          >
                                            {retroLoading
                                              ? "조회 중..."
                                              : "영향 발주 내역이 없습니다."}
                                          </td>
                                        </tr>
                                      ) : (
                                        retroRows.map((rr) => {
                                          const oldAmt =
                                            rr.oldConfLineAmt ?? rr.oldPoLineAmt;
                                          const newAmt =
                                            rr.newConfLineAmt ?? rr.newPoLineAmt;
                                          const diff =
                                            rr.oldConfLineAmt !== null
                                              ? rr.confDiffAmt
                                              : rr.poDiffAmt;
                                          return (
                                            <tr
                                              key={rr.poNo}
                                              className={`scm-row ${
                                                rr.lockedMonthYn === "Y"
                                                  ? "scm-row-alert font-bold"
                                                  : ""
                                              }`}
                                            >
                                              <td className="font-bold">{rr.poNo}</td>
                                              <td>{rr.poDt}</td>
                                              <td>{rr.orgNm}</td>
                                              <td>
                                                <ScmStatusBadge status={rr.status} />
                                              </td>
                                              <td className="text-right">
                                                {fmtNum(rr.qty)}
                                              </td>
                                              <td className="text-right">
                                                {fmtKrw(oldAmt)}
                                              </td>
                                              <td className="text-right font-bold">
                                                {fmtKrw(newAmt)}
                                              </td>
                                              <td className="text-right font-extrabold">
                                                {diff > 0
                                                  ? `+${fmtKrw(diff)}`
                                                  : diff < 0
                                                  ? `-${fmtKrw(Math.abs(diff))}`
                                                  : "₩0"}
                                              </td>
                                              <td>
                                                {rr.lockedMonthYn === "Y" ? (
                                                  <span className="px-2 py-0.5 text-[11px] font-extrabold rounded bg-red-600 text-white">
                                                    월 마감 잠금
                                                  </span>
                                                ) : (
                                                  <span className="px-2 py-0.5 text-[11px] font-bold rounded bg-emerald-100 text-emerald-900 border border-emerald-500">
                                                    소급 가능
                                                  </span>
                                                )}
                                              </td>
                                            </tr>
                                          );
                                        })
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            ) : null}

                            <div className="scm-panel p-2.5 space-y-1.5">
                              <div className="text-xs font-extrabold">
                                단가 변동 이력 ({itemHists.length}건)
                              </div>
                              <div className="scm-grid-wrap">
                                <table className="scm-grid">
                                  <thead>
                                    <tr>
                                      <th>변동일시</th>
                                      <th className="text-right">기존단가</th>
                                      <th className="text-right">변경단가</th>
                                      <th className="text-right">증감률</th>
                                      <th>적용일</th>
                                      <th>상태</th>
                                      <th>소급</th>
                                      <th>변경사유</th>
                                      <th>처리자</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {itemHists.length === 0 ? (
                                      <tr className="scm-row">
                                        <td
                                          colSpan={9}
                                          className="text-center text-slate-500"
                                        >
                                          변동 이력이 없습니다.
                                        </td>
                                      </tr>
                                    ) : (
                                      itemHists.map((h) => (
                                        <tr key={h.histId} className="scm-row">
                                          <td>{h.createdAt}</td>
                                          <td className="text-right">
                                            {fmtKrw(h.oldPrice)}
                                          </td>
                                          <td className="text-right font-bold">
                                            {fmtKrw(h.newPrice)}
                                          </td>
                                          <td className="text-right font-bold">
                                            {h.changeRate > 0 ? "+" : ""}
                                            {h.changeRate}%
                                          </td>
                                          <td>{h.priceFrom}</td>
                                          <td>
                                            {h.status === "SCHEDULED"
                                              ? "예약"
                                              : h.status === "CANCELLED"
                                              ? "취소"
                                              : "적용"}
                                          </td>
                                          <td>
                                            {h.retroYn === "Y"
                                              ? `소급 ${h.retroCnt}건`
                                              : "-"}
                                          </td>
                                          <td>{h.reason}</td>
                                          <td>{h.actorNm}</td>
                                        </tr>
                                      ))
                                    )}
                                  </tbody>
                                </table>
                              </div>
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
          조회 단가 항목 {fmtNum(filteredItemVendors.length)}건 | 변동 이력{" "}
          {fmtNum(data.priceHists.length)}건
        </span>
        <button
          type="button"
          disabled={busy || !canEditPrice}
          onClick={() => openNewPriceModal()}
          className="scm-btn scm-btn-primary"
        >
          + 단가 등록
        </button>
      </div>

      {renderNewPriceModal()}

      {authModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 scm-no-print">
          <div className="scm-panel w-full max-w-3xl max-h-[90vh] overflow-y-auto p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-300 pb-2">
              <h3 className="text-sm font-extrabold">
                단가조정 권한 관리 (시스템관리자 R01 전용)
              </h3>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="scm-btn scm-btn-sm"
              >
                닫기
              </button>
            </div>

            <ScmField label="권한 변경 사유" required>
              <input
                type="text"
                value={authReason}
                onChange={(e) => setAuthReason(e.target.value)}
                className="scm-input w-full"
              />
            </ScmField>

            <div className="scm-grid-wrap">
              <table className="scm-grid">
                <thead>
                  <tr>
                    <th className="w-[100px]">권한 토글</th>
                    <th>사용자ID</th>
                    <th>성명</th>
                    <th>소속 · 직책</th>
                    <th>역할</th>
                    <th>권한상태</th>
                  </tr>
                </thead>
                <tbody>
                  {hqUsers.map((u) => (
                    <tr key={u.userId} className="scm-row">
                      <td>
                        {u.roleCd === "R01" ? (
                          <span className="text-[11px] text-slate-500 font-bold">
                            상시 보유
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleToggleUserPriceAuth(u.userId, u.priceAuthYn)
                            }
                            className={`scm-btn scm-btn-sm ${
                              u.priceAuthYn === "Y"
                                ? "scm-btn-danger"
                                : "scm-btn-success"
                            }`}
                          >
                            {u.priceAuthYn === "Y" ? "OFF 전환" : "ON 부여"}
                          </button>
                        )}
                      </td>
                      <td className="font-mono">{u.userId}</td>
                      <td className="font-bold">{u.userNm}</td>
                      <td>
                        {u.orgNm} · {u.deptTitle}
                      </td>
                      <td>{SCM_ROLE_LABELS[u.roleCd]}</td>
                      <td>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-bold rounded border ${
                            u.priceAuthYn === "Y"
                              ? "bg-emerald-100 text-emerald-900 border-emerald-600"
                              : "bg-slate-200 text-slate-700 border-slate-400"
                          }`}
                        >
                          {u.priceAuthYn === "Y" ? "ON" : "OFF"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-extrabold">
                권한 변경 로그 ({data.authLogs.length}건)
              </div>
              <div className="scm-grid-wrap max-h-[220px] overflow-y-auto">
                <table className="scm-grid">
                  <thead>
                    <tr>
                      <th>일시</th>
                      <th>대상자</th>
                      <th>권한항목</th>
                      <th>변경</th>
                      <th>처리자</th>
                      <th>사유</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.authLogs.map((log) => (
                      <tr key={log.logId} className="scm-row">
                        <td>{log.createdAt}</td>
                        <td className="font-bold">{log.targetUserNm}</td>
                        <td>{log.permName}</td>
                        <td className="font-bold">
                          {log.prevVal} → {log.nextVal}
                        </td>
                        <td>{log.actorNm}</td>
                        <td>{log.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

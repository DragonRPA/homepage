"use client";

import React, { useMemo, useState } from "react";
import type {
  ScmItem,
  ScmItemVendor,
  ScmMaterial,
  ScmTaxType,
  ScmVendor,
  ScmVendorPortalType,
} from "@/lib/scmDemoTypes";
import { ScmField } from "@/app/scm/components/shared/ScmSharedUi";
import { fmtKrw, fmtNum } from "@/lib/scmClientApi";
import type { ScmHqViewProps } from "./HqDashboardAndApproval";

type MasterTabKey = "MATERIAL" | "ITEM" | "VENDOR";

interface RankDraftEntry {
  vendorCd: string;
  vendorNm: string;
  unitPrice: number;
  shipDays: string;
  useYn: "Y" | "N";
}

function portalLabel(portalType: ScmVendorPortalType): string {
  switch (portalType) {
    case "RPA_PORTAL":
      return "외부몰 RPA";
    case "PHONE_MANUAL":
      return "유선·대리접수";
    case "ALIMTALK":
    default:
      return "알림톡";
  }
}

export default function HqRankAndMasterPanels({
  data,
  activeMenu,
  busy,
  onAction,
  onShowError,
  onOpenNewPriceModal,
}: ScmHqViewProps & {
  onOpenNewPriceModal: (preset: { itemCd: string; rankNo: 1 | 2 | 3 }) => void;
}) {
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  // B-05 공급업체 순위 상태
  const [rankKeyword, setRankKeyword] = useState<string>("");
  const [onlyMultiVendor, setOnlyMultiVendor] = useState<boolean>(true);
  const [expandedRankItemCd, setExpandedRankItemCd] = useState<string | null>(
    null
  );
  const [rankDrafts, setRankDrafts] = useState<RankDraftEntry[]>([]);
  const [rankReason, setRankReason] = useState<string>("");
  const [rankLogModalItemCd, setRankLogModalItemCd] = useState<string | null>(
    null
  );

  // B-07 기준정보 관리 상태
  const [masterTab, setMasterTab] = useState<MasterTabKey>("MATERIAL");
  const [masterKeyword, setMasterKeyword] = useState<string>("");

  const [matModalOpen, setMatModalOpen] = useState<boolean>(false);
  const [matIsNew, setMatIsNew] = useState<boolean>(true);
  const [matForm, setMatForm] = useState<ScmMaterial>({
    matCd: "",
    matNm: "",
    alias: "",
    useYn: "Y",
  });

  const [itemModalOpen, setItemModalOpen] = useState<boolean>(false);
  const [itemIsNew, setItemIsNew] = useState<boolean>(true);
  const [itemForm, setItemForm] = useState<{
    itemCd: string;
    itemNm: string;
    matCd: string;
    category: string;
    spec: string;
    unit: string;
    packQty: string;
    taxType: ScmTaxType;
    avgOrderQty: string;
    useYn: "Y" | "N";
  }>({
    itemCd: "",
    itemNm: "",
    matCd: data.materials[0]?.matCd || "",
    category: "",
    spec: "",
    unit: "BOX",
    packQty: "1",
    taxType: "TAX",
    avgOrderQty: "10",
    useYn: "Y",
  });

  const [vendorModalOpen, setVendorModalOpen] = useState<boolean>(false);
  const [vendorIsNew, setVendorIsNew] = useState<boolean>(true);
  const [vendorForm, setVendorForm] = useState<{
    vendorCd: string;
    vendorNm: string;
    bizNo: string;
    category: string;
    contactNm: string;
    tel1: string;
    tel2: string;
    email: string;
    payTerm: string;
    shipDays: string;
    minAmt: string;
    portalType: ScmVendorPortalType;
    portalUrl: string;
    useYn: "Y" | "N";
  }>({
    vendorCd: "",
    vendorNm: "",
    bizNo: "",
    category: "",
    contactNm: "",
    tel1: "",
    tel2: "",
    email: "",
    payTerm: "익월 말 현금",
    shipDays: "월,화,수,목,금,토",
    minAmt: "100000",
    portalType: "ALIMTALK",
    portalUrl: "",
    useYn: "Y",
  });

  const rankItemRows = useMemo(() => {
    const kw = rankKeyword.trim().toLowerCase();
    return data.items
      .map((item) => ({
        item,
        mappings: data.itemVendors
          .filter((iv) => iv.itemCd === item.itemCd)
          .sort((a, b) => a.rankNo - b.rankNo),
      }))
      .filter(({ item, mappings }) => {
        if (onlyMultiVendor && mappings.length < 2) return false;
        if (kw) {
          const hit =
            item.itemCd.toLowerCase().includes(kw) ||
            item.itemNm.toLowerCase().includes(kw) ||
            item.matNm.toLowerCase().includes(kw) ||
            mappings.some((m) => m.vendorNm.toLowerCase().includes(kw));
          if (!hit) return false;
        }
        return true;
      });
  }, [data.items, data.itemVendors, rankKeyword, onlyMultiVendor]);

  const filteredMaterials = useMemo(() => {
    const kw = masterKeyword.trim().toLowerCase();
    if (!kw) return data.materials;
    return data.materials.filter(
      (m) =>
        m.matCd.toLowerCase().includes(kw) ||
        m.matNm.toLowerCase().includes(kw) ||
        m.alias.toLowerCase().includes(kw)
    );
  }, [data.materials, masterKeyword]);

  const filteredMasterItems = useMemo(() => {
    const kw = masterKeyword.trim().toLowerCase();
    if (!kw) return data.items;
    return data.items.filter(
      (it) =>
        it.itemCd.toLowerCase().includes(kw) ||
        it.itemNm.toLowerCase().includes(kw) ||
        it.matNm.toLowerCase().includes(kw) ||
        it.category.toLowerCase().includes(kw)
    );
  }, [data.items, masterKeyword]);

  const filteredMasterVendors = useMemo(() => {
    const kw = masterKeyword.trim().toLowerCase();
    if (!kw) return data.vendors;
    return data.vendors.filter(
      (v) =>
        v.vendorCd.toLowerCase().includes(kw) ||
        v.vendorNm.toLowerCase().includes(kw) ||
        v.bizNo.toLowerCase().includes(kw) ||
        v.category.toLowerCase().includes(kw)
    );
  }, [data.vendors, masterKeyword]);

  const toggleExpandRankRow = (item: ScmItem, mappings: ScmItemVendor[]) => {
    if (expandedRankItemCd === item.itemCd) {
      setExpandedRankItemCd(null);
      return;
    }
    setExpandedRankItemCd(item.itemCd);
    setRankDrafts(
      mappings.slice(0, 3).map((m, idx) => ({
        vendorCd: m.vendorCd,
        vendorNm: m.vendorNm,
        unitPrice: m.unitPrice,
        shipDays: m.shipDays,
        useYn: idx === 0 ? "Y" : m.useYn,
      }))
    );
    setRankReason("");
  };

  const moveRankDraft = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= rankDrafts.length) return;
    const next = [...rankDrafts];
    const tmp = next[idx];
    next[idx] = next[targetIdx];
    next[targetIdx] = tmp;
    next[0] = { ...next[0], useYn: "Y" };
    setRankDrafts(next);
  };

  const submitSaveVendorRanks = async (itemCd: string) => {
    const reason = rankReason.trim();
    if (!reason) {
      onShowError("공급업체 순위 변경 사유를 입력해 주십시오.");
      return;
    }
    const ranks = rankDrafts.map((r, i) => ({
      vendorCd: r.vendorCd,
      rankNo: (i + 1) as 1 | 2 | 3,
      useYn: i === 0 ? ("Y" as const) : r.useYn,
    }));
    const res = await onAction("SAVE_VENDOR_RANKS", {
      itemCd,
      ranks,
      reason,
    });
    if (!res.ok) return;
    setActionBanner(res.message || "공급업체 순위 저장 완료");
    setRankReason("");
  };

  const openMaterialModal = (existing?: ScmMaterial) => {
    if (existing) {
      setMatIsNew(false);
      setMatForm({ ...existing });
    } else {
      setMatIsNew(true);
      setMatForm({ matCd: "", matNm: "", alias: "", useYn: "Y" });
    }
    setMatModalOpen(true);
  };

  const submitSaveMaterial = async () => {
    if (!matForm.matNm.trim()) {
      onShowError("원료명을 입력해 주십시오.");
      return;
    }
    const res = await onAction("SAVE_MASTER_MATERIAL", {
      matCd: matForm.matCd.trim(),
      matNm: matForm.matNm.trim(),
      alias: matForm.alias.trim(),
      useYn: matForm.useYn,
    });
    if (!res.ok) return;
    setActionBanner(res.message || "원료 기준정보 저장 완료");
    setMatModalOpen(false);
  };

  const openItemModal = (existing?: ScmItem) => {
    if (existing) {
      setItemIsNew(false);
      setItemForm({
        itemCd: existing.itemCd,
        itemNm: existing.itemNm,
        matCd: existing.matCd,
        category: existing.category,
        spec: existing.spec,
        unit: existing.unit,
        packQty: String(existing.packQty),
        taxType: existing.taxType,
        avgOrderQty: String(existing.avgOrderQty),
        useYn: existing.useYn,
      });
    } else {
      setItemIsNew(true);
      setItemForm({
        itemCd: "",
        itemNm: "",
        matCd: data.materials[0]?.matCd || "",
        category: "신선식자재",
        spec: "1kg/팩",
        unit: "BOX",
        packQty: "1",
        taxType: "TAX",
        avgOrderQty: "10",
        useYn: "Y",
      });
    }
    setItemModalOpen(true);
  };

  const submitSaveItem = async () => {
    if (!itemForm.itemNm.trim() || !itemForm.matCd || !itemForm.unit.trim()) {
      onShowError("품목명, 연결 원료, 발주단위를 입력해 주십시오.");
      return;
    }
    const res = await onAction("SAVE_MASTER_ITEM", {
      itemCd: itemForm.itemCd.trim(),
      itemNm: itemForm.itemNm.trim(),
      matCd: itemForm.matCd,
      category: itemForm.category.trim(),
      spec: itemForm.spec.trim(),
      unit: itemForm.unit.trim(),
      packQty: Math.max(1, Math.trunc(Number(itemForm.packQty) || 1)),
      taxType: itemForm.taxType,
      avgOrderQty: Math.max(1, Math.trunc(Number(itemForm.avgOrderQty) || 1)),
      useYn: itemForm.useYn,
    });
    if (!res.ok) return;
    setActionBanner(res.message || "품목 기준정보 저장 완료");
    setItemModalOpen(false);
  };

  const openVendorModal = (existing?: ScmVendor) => {
    if (existing) {
      setVendorIsNew(false);
      setVendorForm({
        vendorCd: existing.vendorCd,
        vendorNm: existing.vendorNm,
        bizNo: existing.bizNo,
        category: existing.category,
        contactNm: existing.contactNm,
        tel1: existing.tel1,
        tel2: existing.tel2,
        email: existing.email,
        payTerm: existing.payTerm,
        shipDays: existing.shipDays,
        minAmt: String(existing.minAmt),
        portalType: existing.portalType,
        portalUrl: existing.portalUrl,
        useYn: existing.useYn,
      });
    } else {
      setVendorIsNew(true);
      setVendorForm({
        vendorCd: "",
        vendorNm: "",
        bizNo: "123-81-00000",
        category: "종합식자재",
        contactNm: "",
        tel1: "010-0000-0000",
        tel2: "",
        email: "",
        payTerm: "익월 말 현금",
        shipDays: "월,화,수,목,금,토",
        minAmt: "100000",
        portalType: "ALIMTALK",
        portalUrl: "",
        useYn: "Y",
      });
    }
    setVendorModalOpen(true);
  };

  const submitSaveVendor = async () => {
    if (!vendorForm.vendorNm.trim()) {
      onShowError("공급업체명을 입력해 주십시오.");
      return;
    }
    const res = await onAction("SAVE_MASTER_VENDOR", {
      vendorCd: vendorForm.vendorCd.trim(),
      vendorNm: vendorForm.vendorNm.trim(),
      bizNo: vendorForm.bizNo.trim(),
      category: vendorForm.category.trim(),
      contactNm: vendorForm.contactNm.trim(),
      tel1: vendorForm.tel1.trim(),
      tel2: vendorForm.tel2.trim(),
      email: vendorForm.email.trim(),
      payTerm: vendorForm.payTerm.trim(),
      shipDays: vendorForm.shipDays.trim() || "매일",
      minAmt: Math.max(0, Math.trunc(Number(vendorForm.minAmt) || 0)),
      portalType: vendorForm.portalType,
      portalUrl: vendorForm.portalUrl.trim(),
      useYn: vendorForm.useYn,
    });
    if (!res.ok) return;
    setActionBanner(res.message || "공급업체 기준정보 저장 완료");
    setVendorModalOpen(false);
  };

  // B-05 공급업체 순위
  if (activeMenu === "B05_VENDOR_RANK") {
    const modalRankLogs =
      rankLogModalItemCd === "ALL"
        ? data.rankLogs
        : rankLogModalItemCd
        ? data.rankLogs.filter((l) => l.itemCd === rankLogModalItemCd)
        : [];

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
          <div className="flex flex-wrap items-end gap-3">
            <ScmField label="원료 · 품목 검색">
              <input
                type="text"
                value={rankKeyword}
                onChange={(e) => setRankKeyword(e.target.value)}
                placeholder="원료명, 품목명, 품목코드, 공급업체"
                className="scm-input w-[240px]"
              />
            </ScmField>

            <label className="inline-flex items-center gap-1.5 h-[33px] px-3 border border-slate-300 rounded bg-white text-xs font-bold cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={onlyMultiVendor}
                onChange={(e) => setOnlyMultiVendor(e.target.checked)}
              />
              <span>복수업체 품목만</span>
            </label>
          </div>

          <button
            type="button"
            onClick={() => setRankLogModalItemCd("ALL")}
            className="scm-btn"
          >
            변경 이력 ({data.rankLogs.length})
          </button>
        </div>

        <div className="scm-grid-wrap">
          <table className="scm-grid">
            <thead>
              <tr>
                <th className="w-[82px]">순위편집</th>
                <th>원료명</th>
                <th>품목코드</th>
                <th>품목명</th>
                <th>규격 · 단위</th>
                <th className="text-right">업체수</th>
                <th>1순위 주거래업체</th>
                <th>2순위 후보업체</th>
                <th>3순위 예비업체</th>
              </tr>
            </thead>
            <tbody>
              {rankItemRows.length === 0 ? (
                <tr className="scm-row">
                  <td colSpan={9} className="text-center text-slate-500 py-8">
                    조건에 해당하는 품목이 없습니다.
                  </td>
                </tr>
              ) : (
                rankItemRows.map(({ item, mappings }) => {
                  const isOpen = expandedRankItemCd === item.itemCd;
                  const r1 = mappings.find((m) => m.rankNo === 1);
                  const r2 = mappings.find((m) => m.rankNo === 2);
                  const r3 = mappings.find((m) => m.rankNo === 3);

                  return (
                    <React.Fragment key={item.itemCd}>
                      <tr
                        onClick={() => toggleExpandRankRow(item, mappings)}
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
                            {isOpen ? "접기 ▲" : "편집 ▼"}
                          </button>
                        </td>
                        <td>{item.matNm}</td>
                        <td className="font-mono">{item.itemCd}</td>
                        <td className="font-extrabold">{item.itemNm}</td>
                        <td>
                          {item.spec} ({item.unit})
                        </td>
                        <td className="text-right font-bold">
                          {mappings.length}곳
                        </td>
                        <td className="font-bold text-emerald-900">
                          {r1 ? `${r1.vendorNm} (${fmtKrw(r1.unitPrice)})` : "-"}
                        </td>
                        <td>
                          {r2
                            ? `${r2.vendorNm} (${fmtKrw(r2.unitPrice)})${
                                r2.useYn === "N" ? " [OFF]" : ""
                              }`
                            : "-"}
                        </td>
                        <td>
                          {r3
                            ? `${r3.vendorNm} (${fmtKrw(r3.unitPrice)})${
                                r3.useYn === "N" ? " [OFF]" : ""
                              }`
                            : "-"}
                        </td>
                      </tr>

                      {isOpen ? (
                        <tr className="scm-expand-row">
                          <td colSpan={9}>
                            <div className="space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="text-xs font-extrabold">
                                  [{item.itemCd}] {item.itemNm} — 1~3순위 공급업체
                                </div>
                                <div className="flex items-center gap-2">
                                  {rankDrafts.length < 3 ? (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => {
                                        setExpandedRankItemCd(null);
                                        onOpenNewPriceModal({
                                          itemCd: item.itemCd,
                                          rankNo: (rankDrafts.length + 1) as
                                            | 1
                                            | 2
                                            | 3,
                                        });
                                      }}
                                      className="scm-btn scm-btn-sm scm-btn-primary"
                                    >
                                      + 공급업체 추가
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRankLogModalItemCd(item.itemCd)
                                    }
                                    className="scm-btn scm-btn-sm"
                                  >
                                    변경 이력
                                  </button>
                                </div>
                              </div>

                              <div className="scm-grid-wrap">
                                <table className="scm-grid">
                                  <thead>
                                    <tr>
                                      <th className="w-[80px]">순위</th>
                                      <th>업체명</th>
                                      <th className="text-right">현재 단가</th>
                                      <th>배송요일</th>
                                      <th>사용</th>
                                      <th className="w-[120px]">순서 변경</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {rankDrafts.map((entry, idx) => (
                                      <tr
                                        key={entry.vendorCd}
                                        className="scm-row"
                                      >
                                        <td className="font-extrabold">
                                          {idx + 1}순위
                                        </td>
                                        <td className="font-bold">
                                          {entry.vendorNm}
                                        </td>
                                        <td className="text-right font-bold">
                                          {fmtKrw(entry.unitPrice)}
                                        </td>
                                        <td>{entry.shipDays}</td>
                                        <td>
                                          {idx === 0 ? (
                                            <span className="px-2 py-0.5 text-[11px] font-extrabold rounded bg-emerald-800 text-white">
                                              1순위 활성 고정
                                            </span>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setRankDrafts((prev) =>
                                                  prev.map((e, i) =>
                                                    i === idx
                                                      ? {
                                                          ...e,
                                                          useYn:
                                                            e.useYn === "Y"
                                                              ? "N"
                                                              : "Y",
                                                        }
                                                      : e
                                                  )
                                                )
                                              }
                                              className={`scm-btn scm-btn-sm ${
                                                entry.useYn === "Y"
                                                  ? "scm-btn-success"
                                                  : ""
                                              }`}
                                            >
                                              {entry.useYn === "Y" ? "ON" : "OFF"}
                                            </button>
                                          )}
                                        </td>
                                        <td>
                                          <div className="flex items-center gap-1">
                                            <button
                                              type="button"
                                              disabled={idx === 0}
                                              onClick={() =>
                                                moveRankDraft(idx, -1)
                                              }
                                              className="scm-btn scm-btn-sm"
                                            >
                                              ▲
                                            </button>
                                            <button
                                              type="button"
                                              disabled={
                                                idx === rankDrafts.length - 1
                                              }
                                              onClick={() =>
                                                moveRankDraft(idx, 1)
                                              }
                                              className="scm-btn scm-btn-sm"
                                            >
                                              ▼
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>

                              <div className="scm-subbar p-2.5 flex flex-wrap items-end justify-between gap-3">
                                <ScmField
                                  label="순위 변경 사유"
                                  required
                                  className="flex-1 min-w-[240px]"
                                >
                                  <input
                                    type="text"
                                    value={rankReason}
                                    onChange={(e) =>
                                      setRankReason(e.target.value)
                                    }
                                    placeholder="품질, 단가, 납기 기준 순위 조정 사유 입력"
                                    className="scm-input w-full"
                                  />
                                </ScmField>
                                <button
                                  type="button"
                                  disabled={busy || rankDrafts.length === 0}
                                  onClick={() =>
                                    submitSaveVendorRanks(item.itemCd)
                                  }
                                  className="scm-btn scm-btn-primary"
                                >
                                  저장
                                </button>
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
            조회 품목 {fmtNum(rankItemRows.length)}건 | 순위 변경 이력{" "}
            {fmtNum(data.rankLogs.length)}건
          </span>
          <button
            type="button"
            onClick={() => setRankLogModalItemCd("ALL")}
            className="scm-btn"
          >
            변경 이력
          </button>
        </div>

        {rankLogModalItemCd ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 scm-no-print">
            <div className="scm-panel w-full max-w-3xl max-h-[88vh] overflow-y-auto p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-300 pb-2">
                <h3 className="text-sm font-extrabold">
                  공급업체 순위 변경 이력 (
                  {rankLogModalItemCd === "ALL" ? "전체" : rankLogModalItemCd})
                </h3>
                <button
                  type="button"
                  onClick={() => setRankLogModalItemCd(null)}
                  className="scm-btn scm-btn-sm"
                >
                  닫기
                </button>
              </div>
              <div className="scm-grid-wrap">
                <table className="scm-grid">
                  <thead>
                    <tr>
                      <th>변경일시</th>
                      <th>품목코드</th>
                      <th>품목명</th>
                      <th>순위 변경 요약</th>
                      <th>사유</th>
                      <th>처리자</th>
                    </tr>
                  </thead>
                  <tbody>
                    {modalRankLogs.length === 0 ? (
                      <tr className="scm-row">
                        <td colSpan={6} className="text-center text-slate-500">
                          순위 변경 이력이 없습니다.
                        </td>
                      </tr>
                    ) : (
                      modalRankLogs.map((l) => (
                        <tr key={l.logId} className="scm-row">
                          <td>{l.createdAt}</td>
                          <td className="font-mono">{l.itemCd}</td>
                          <td className="font-bold">{l.itemNm}</td>
                          <td>{l.summary}</td>
                          <td>{l.reason}</td>
                          <td>{l.actorNm}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  // B-07 기준정보 관리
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
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMasterTab("MATERIAL");
                setMasterKeyword("");
              }}
              className={`scm-btn ${
                masterTab === "MATERIAL" ? "scm-btn-primary" : ""
              }`}
            >
              원료 마스터(T06) ({data.materials.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setMasterTab("ITEM");
                setMasterKeyword("");
              }}
              className={`scm-btn ${
                masterTab === "ITEM" ? "scm-btn-primary" : ""
              }`}
            >
              품목 마스터(T07 — 과세·단위 정규화) ({data.items.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setMasterTab("VENDOR");
                setMasterKeyword("");
              }}
              className={`scm-btn ${
                masterTab === "VENDOR" ? "scm-btn-primary" : ""
              }`}
            >
              공급업체 마스터(T05 — 전송방식·RPA URL) ({data.vendors.length})
            </button>
          </div>

          <ScmField label="기준정보 검색">
            <input
              type="text"
              value={masterKeyword}
              onChange={(e) => setMasterKeyword(e.target.value)}
              placeholder="코드, 명칭, 동의어, 사업자번호"
              className="scm-input w-[210px]"
            />
          </ScmField>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() =>
            masterTab === "MATERIAL"
              ? openMaterialModal()
              : masterTab === "ITEM"
              ? openItemModal()
              : openVendorModal()
          }
          className="scm-btn scm-btn-primary"
        >
          + 신규 등록
        </button>
      </div>

      {masterTab === "MATERIAL" ? (
        <div className="scm-grid-wrap">
          <table className="scm-grid">
            <thead>
              <tr>
                <th className="w-[70px]">편집</th>
                <th>원료코드</th>
                <th>표준 원료명</th>
                <th>검색 동의어 · 별칭</th>
                <th className="text-right">연결 품목수</th>
                <th>사용여부</th>
              </tr>
            </thead>
            <tbody>
              {filteredMaterials.map((m) => (
                <tr key={m.matCd} className="scm-row">
                  <td>
                    <button
                      type="button"
                      onClick={() => openMaterialModal(m)}
                      className="scm-btn scm-btn-sm"
                    >
                      편집
                    </button>
                  </td>
                  <td className="font-mono font-bold">{m.matCd}</td>
                  <td className="font-extrabold">{m.matNm}</td>
                  <td>{m.alias || "-"}</td>
                  <td className="text-right font-bold">
                    {data.items.filter((it) => it.matCd === m.matCd).length}개
                  </td>
                  <td>{m.useYn === "Y" ? "사용(Y)" : "중지(N)"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : masterTab === "ITEM" ? (
        <div className="scm-grid-wrap">
          <table className="scm-grid">
            <thead>
              <tr>
                <th className="w-[70px]">편집</th>
                <th>품목코드</th>
                <th>품목명</th>
                <th>원료</th>
                <th>분류</th>
                <th>규격</th>
                <th>발주단위</th>
                <th className="text-right">입수량</th>
                <th>과세구분</th>
                <th className="text-right">평균발주량</th>
                <th>사용여부</th>
              </tr>
            </thead>
            <tbody>
              {filteredMasterItems.map((it) => (
                <tr key={it.itemCd} className="scm-row">
                  <td>
                    <button
                      type="button"
                      onClick={() => openItemModal(it)}
                      className="scm-btn scm-btn-sm"
                    >
                      편집
                    </button>
                  </td>
                  <td className="font-mono font-bold">{it.itemCd}</td>
                  <td className="font-extrabold">{it.itemNm}</td>
                  <td>{it.matNm}</td>
                  <td>{it.category}</td>
                  <td>{it.spec}</td>
                  <td className="font-bold">{it.unit}</td>
                  <td className="text-right">{fmtNum(it.packQty)}</td>
                  <td>{it.taxType === "TAX" ? "과세(TAX)" : "면세(FREE)"}</td>
                  <td className="text-right">{fmtNum(it.avgOrderQty)}</td>
                  <td>{it.useYn === "Y" ? "사용(Y)" : "중지(N)"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="scm-grid-wrap">
          <table className="scm-grid">
            <thead>
              <tr>
                <th className="w-[70px]">편집</th>
                <th>업체코드</th>
                <th>공급업체명</th>
                <th>사업자번호</th>
                <th>분류</th>
                <th>담당자 · 연락처</th>
                <th>배송요일</th>
                <th className="text-right">최소발주금액</th>
                <th>전송방식</th>
                <th>외부몰 RPA URL</th>
                <th>사용여부</th>
              </tr>
            </thead>
            <tbody>
              {filteredMasterVendors.map((v) => (
                <tr key={v.vendorCd} className="scm-row">
                  <td>
                    <button
                      type="button"
                      onClick={() => openVendorModal(v)}
                      className="scm-btn scm-btn-sm"
                    >
                      편집
                    </button>
                  </td>
                  <td className="font-mono font-bold">{v.vendorCd}</td>
                  <td className="font-extrabold">{v.vendorNm}</td>
                  <td className="font-mono">{v.bizNo}</td>
                  <td>{v.category}</td>
                  <td>
                    {v.contactNm} ({v.tel1})
                  </td>
                  <td>{v.shipDays}</td>
                  <td className="text-right font-bold">{fmtKrw(v.minAmt)}</td>
                  <td className="font-bold">{portalLabel(v.portalType)}</td>
                  <td className="font-mono text-indigo-900">
                    {v.portalUrl || "-"}
                  </td>
                  <td>{v.useYn === "Y" ? "사용(Y)" : "중지(N)"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="scm-audit-bar">
        <span>
          원료 {fmtNum(data.materials.length)}건 | 품목{" "}
          {fmtNum(data.items.length)}건 | 공급업체 {fmtNum(data.vendors.length)}곳
        </span>
      </div>

      {matModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 scm-no-print">
          <div className="scm-panel w-full max-w-md p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-300 pb-2">
              <h3 className="text-sm font-extrabold">
                {matIsNew ? "신규 원료 등록" : "원료 마스터 편집"}
              </h3>
              <button
                type="button"
                onClick={() => setMatModalOpen(false)}
                className="scm-btn scm-btn-sm"
              >
                닫기
              </button>
            </div>
            <ScmField label="원료코드 (미입력 시 자동 채번)">
              <input
                type="text"
                disabled={!matIsNew}
                value={matForm.matCd}
                onChange={(e) =>
                  setMatForm((p) => ({ ...p, matCd: e.target.value }))
                }
                className="scm-input w-full font-mono"
              />
            </ScmField>
            <ScmField label="표준 원료명" required>
              <input
                type="text"
                value={matForm.matNm}
                onChange={(e) =>
                  setMatForm((p) => ({ ...p, matNm: e.target.value }))
                }
                className="scm-input w-full"
              />
            </ScmField>
            <ScmField label="검색 동의어 · 별칭">
              <input
                type="text"
                value={matForm.alias}
                onChange={(e) =>
                  setMatForm((p) => ({ ...p, alias: e.target.value }))
                }
                className="scm-input w-full"
              />
            </ScmField>
            <ScmField label="사용여부">
              <select
                value={matForm.useYn}
                onChange={(e) =>
                  setMatForm((p) => ({
                    ...p,
                    useYn: e.target.value as "Y" | "N",
                  }))
                }
                className="scm-select w-full"
              >
                <option value="Y">사용(Y)</option>
                <option value="N">중지(N)</option>
              </select>
            </ScmField>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMatModalOpen(false)}
                className="scm-btn"
              >
                취소
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={submitSaveMaterial}
                className="scm-btn scm-btn-primary"
              >
                저장
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {itemModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 scm-no-print">
          <div className="scm-panel w-full max-w-xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-300 pb-2">
              <h3 className="text-sm font-extrabold">
                {itemIsNew ? "신규 품목 등록" : "품목 마스터 편집"}
              </h3>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="scm-btn scm-btn-sm"
              >
                닫기
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ScmField label="품목코드 (미입력 시 자동 채번)">
                <input
                  type="text"
                  disabled={!itemIsNew}
                  value={itemForm.itemCd}
                  onChange={(e) =>
                    setItemForm((p) => ({ ...p, itemCd: e.target.value }))
                  }
                  className="scm-input w-full font-mono"
                />
              </ScmField>
              <ScmField label="연결 원료" required>
                <select
                  value={itemForm.matCd}
                  onChange={(e) =>
                    setItemForm((p) => ({ ...p, matCd: e.target.value }))
                  }
                  className="scm-select w-full"
                >
                  {data.materials.map((m) => (
                    <option key={m.matCd} value={m.matCd}>
                      [{m.matCd}] {m.matNm}
                    </option>
                  ))}
                </select>
              </ScmField>
              <ScmField label="품목명" required className="sm:col-span-2">
                <input
                  type="text"
                  value={itemForm.itemNm}
                  onChange={(e) =>
                    setItemForm((p) => ({ ...p, itemNm: e.target.value }))
                  }
                  className="scm-input w-full"
                />
              </ScmField>
              <ScmField label="분류">
                <input
                  type="text"
                  value={itemForm.category}
                  onChange={(e) =>
                    setItemForm((p) => ({ ...p, category: e.target.value }))
                  }
                  className="scm-input w-full"
                />
              </ScmField>
              <ScmField label="규격" required>
                <input
                  type="text"
                  value={itemForm.spec}
                  onChange={(e) =>
                    setItemForm((p) => ({ ...p, spec: e.target.value }))
                  }
                  className="scm-input w-full"
                />
              </ScmField>
              <ScmField label="발주단위" required>
                <input
                  type="text"
                  value={itemForm.unit}
                  onChange={(e) =>
                    setItemForm((p) => ({ ...p, unit: e.target.value }))
                  }
                  className="scm-input w-full"
                />
              </ScmField>
              <ScmField label="입수량">
                <input
                  type="number"
                  min={1}
                  value={itemForm.packQty}
                  onChange={(e) =>
                    setItemForm((p) => ({ ...p, packQty: e.target.value }))
                  }
                  className="scm-input w-full"
                />
              </ScmField>
              <ScmField label="과세 구분" required>
                <select
                  value={itemForm.taxType}
                  onChange={(e) =>
                    setItemForm((p) => ({
                      ...p,
                      taxType: e.target.value as ScmTaxType,
                    }))
                  }
                  className="scm-select w-full"
                >
                  <option value="TAX">과세(TAX)</option>
                  <option value="FREE">면세(FREE)</option>
                </select>
              </ScmField>
              <ScmField label="평균 발주량">
                <input
                  type="number"
                  min={1}
                  value={itemForm.avgOrderQty}
                  onChange={(e) =>
                    setItemForm((p) => ({ ...p, avgOrderQty: e.target.value }))
                  }
                  className="scm-input w-full"
                />
              </ScmField>
              <ScmField label="사용여부">
                <select
                  value={itemForm.useYn}
                  onChange={(e) =>
                    setItemForm((p) => ({
                      ...p,
                      useYn: e.target.value as "Y" | "N",
                    }))
                  }
                  className="scm-select w-full"
                >
                  <option value="Y">사용(Y)</option>
                  <option value="N">중지(N)</option>
                </select>
              </ScmField>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="scm-btn"
              >
                취소
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={submitSaveItem}
                className="scm-btn scm-btn-primary"
              >
                저장
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {vendorModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 scm-no-print">
          <div className="scm-panel w-full max-w-2xl max-h-[90vh] overflow-y-auto p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-300 pb-2">
              <h3 className="text-sm font-extrabold">
                {vendorIsNew ? "신규 공급업체 등록" : "공급업체 마스터 편집"}
              </h3>
              <button
                type="button"
                onClick={() => setVendorModalOpen(false)}
                className="scm-btn scm-btn-sm"
              >
                닫기
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ScmField label="업체코드 (미입력 시 자동 채번)">
                <input
                  type="text"
                  disabled={!vendorIsNew}
                  value={vendorForm.vendorCd}
                  onChange={(e) =>
                    setVendorForm((p) => ({ ...p, vendorCd: e.target.value }))
                  }
                  className="scm-input w-full font-mono"
                />
              </ScmField>
              <ScmField label="공급업체명" required>
                <input
                  type="text"
                  value={vendorForm.vendorNm}
                  onChange={(e) =>
                    setVendorForm((p) => ({ ...p, vendorNm: e.target.value }))
                  }
                  className="scm-input w-full"
                />
              </ScmField>
              <ScmField label="사업자번호" required>
                <input
                  type="text"
                  value={vendorForm.bizNo}
                  onChange={(e) =>
                    setVendorForm((p) => ({ ...p, bizNo: e.target.value }))
                  }
                  className="scm-input w-full font-mono"
                />
              </ScmField>
              <ScmField label="분류">
                <input
                  type="text"
                  value={vendorForm.category}
                  onChange={(e) =>
                    setVendorForm((p) => ({ ...p, category: e.target.value }))
                  }
                  className="scm-input w-full"
                />
              </ScmField>
              <ScmField label="담당자명" required>
                <input
                  type="text"
                  value={vendorForm.contactNm}
                  onChange={(e) =>
                    setVendorForm((p) => ({ ...p, contactNm: e.target.value }))
                  }
                  className="scm-input w-full"
                />
              </ScmField>
              <ScmField label="휴대전화" required>
                <input
                  type="text"
                  value={vendorForm.tel1}
                  onChange={(e) =>
                    setVendorForm((p) => ({ ...p, tel1: e.target.value }))
                  }
                  className="scm-input w-full"
                />
              </ScmField>
              <ScmField label="유선전화">
                <input
                  type="text"
                  value={vendorForm.tel2}
                  onChange={(e) =>
                    setVendorForm((p) => ({ ...p, tel2: e.target.value }))
                  }
                  className="scm-input w-full"
                />
              </ScmField>
              <ScmField label="이메일">
                <input
                  type="email"
                  value={vendorForm.email}
                  onChange={(e) =>
                    setVendorForm((p) => ({ ...p, email: e.target.value }))
                  }
                  className="scm-input w-full"
                />
              </ScmField>
              <ScmField label="배송요일" required>
                <input
                  type="text"
                  value={vendorForm.shipDays}
                  onChange={(e) =>
                    setVendorForm((p) => ({ ...p, shipDays: e.target.value }))
                  }
                  className="scm-input w-full"
                />
              </ScmField>
              <ScmField label="최소 발주금액 (원)" required>
                <input type="number" min={0} value={vendorForm.minAmt} onChange={(e) => setVendorForm((p) => ({ ...p, minAmt: e.target.value }))} className="scm-input w-full" />
              </ScmField>
              <ScmField label="결제 조건">
                <input type="text" value={vendorForm.payTerm} onChange={(e) => setVendorForm((p) => ({ ...p, payTerm: e.target.value }))} className="scm-input w-full" />
              </ScmField>
              <ScmField label="전송방식" required>
                <select value={vendorForm.portalType} onChange={(e) => setVendorForm((p) => ({ ...p, portalType: e.target.value as ScmVendorPortalType }))} className="scm-select w-full">
                  <option value="ALIMTALK">알림톡</option>
                  <option value="RPA_PORTAL">외부몰 RPA</option>
                  <option value="PHONE_MANUAL">유선·대리접수</option>
                </select>
              </ScmField>
              <ScmField label="외부몰 RPA URL" className="sm:col-span-2">
                <input type="text" value={vendorForm.portalUrl} onChange={(e) => setVendorForm((p) => ({ ...p, portalUrl: e.target.value }))} className="scm-input w-full font-mono" />
              </ScmField>
              <ScmField label="사용여부">
                <select value={vendorForm.useYn} onChange={(e) => setVendorForm((p) => ({ ...p, useYn: e.target.value as "Y" | "N" }))} className="scm-select w-full">
                  <option value="Y">사용(Y)</option>
                  <option value="N">중지(N)</option>
                </select>
              </ScmField>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setVendorModalOpen(false)} className="scm-btn">취소</button>
              <button type="button" disabled={busy} onClick={submitSaveVendor} className="scm-btn scm-btn-primary">저장</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import type {
  ScmBootstrapPayload,
  ScmItem,
  ScmItemVendor,
  ScmOrdererMenuKey,
  ScmPoHeader,
} from "@/lib/scmDemoTypes";
import {
  calcLineAmounts,
  checkShipDayMatch,
  fmtKrw,
  fmtNum,
  type ScmActionResult,
} from "@/lib/scmClientApi";
import { createHangulMatcher } from "@/lib/hangulSearch";
import { ScmField } from "../shared/ScmSharedUi";

export interface CartEntry {
  itemCd: string;
  vendorCd: string;
  qty: number;
}

export interface OrdererNewOrderViewProps {
  data: ScmBootstrapPayload;
  orgPos: ScmPoHeader[];
  resumeDraftPoNo: string | null;
  onClearResumeDraft: () => void;
  busy: boolean;
  onAction: (
    action: string,
    body?: Record<string, unknown>
  ) => Promise<ScmActionResult>;
  onNavigate: (menu: ScmOrdererMenuKey, focusPoNo?: string | null) => void;
  onShowError: (msg: string) => void;
}

function addDaysIso(isoDate: string, diffDays: number): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2] + diffDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function OrdererNewOrderView({
  data,
  orgPos,
  resumeDraftPoNo,
  onClearResumeDraft,
  busy,
  onAction,
  onNavigate,
  onShowError,
}: OrdererNewOrderViewProps) {
  const [dueDt, setDueDt] = useState(() =>
    addDaysIso(data.currentDateKst, 1)
  );
  const [keyword, setKeyword] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [memo, setMemo] = useState("");
  const [loadedDraftPoNo, setLoadedDraftPoNo] = useState<string | null>(null);

  // 검색 결과 행별 선택 공급업체 및 입력 수량
  const [rowVendorMap, setRowVendorMap] = useState<Record<string, string>>({});
  const [rowQtyMap, setRowQtyMap] = useState<Record<string, number>>({});

  // 장바구니
  const [cart, setCart] = useState<CartEntry[]>([]);

  // 보조 모달/패널 토글
  const [recentModalOpen, setRecentModalOpen] = useState(false);
  const [pastPoModalOpen, setPastPoModalOpen] = useState(false);

  // 원료 별칭 맵
  const materialAliasMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of data.materials) {
      if (m.useYn === "Y") {
        map.set(m.matCd, m.alias || "");
      }
    }
    return map;
  }, [data.materials]);

  // 품목별 활성 공급업체(useYn === 'Y') 순위 오름차순 맵
  const activeVendorsByItem = useMemo(() => {
    const map = new Map<string, ScmItemVendor[]>();
    const activeVendorSet = new Set(
      data.vendors.filter((v) => v.useYn === "Y").map((v) => v.vendorCd)
    );
    for (const iv of data.itemVendors) {
      if (iv.useYn !== "Y" || !activeVendorSet.has(iv.vendorCd)) continue;
      const arr = map.get(iv.itemCd) || [];
      arr.push(iv);
      map.set(iv.itemCd, arr);
    }
    for (const [k, arr] of map.entries()) {
      arr.sort((a, b) => a.rankNo - b.rankNo);
      map.set(k, arr);
    }
    return map;
  }, [data.itemVendors, data.vendors]);

  const itemMap = useMemo(() => {
    const map = new Map<string, ScmItem>();
    for (const it of data.items) {
      if (it.useYn === "Y") map.set(it.itemCd, it);
    }
    return map;
  }, [data.items]);

  const vendorMap = useMemo(() => {
    const map = new Map(data.vendors.map((v) => [v.vendorCd, v]));
    return map;
  }, [data.vendors]);

  // 본인 작성 DRAFT 발주 목록
  const myDraftPos = useMemo(
    () =>
      data.pos.filter(
        (p) =>
          p.status === "DRAFT" && p.reqUserId === data.activeUser.userId
      ),
    [data.pos, data.activeUser.userId]
  );

  // 초안 PO 불러오기 함수
  const loadDraftIntoForm = (draftPo: ScmPoHeader) => {
    const restored: CartEntry[] = [];
    for (const ln of draftPo.lines) {
      if (!itemMap.has(ln.itemCd)) continue;
      const ivList = activeVendorsByItem.get(ln.itemCd) || [];
      const matchedVendor =
        ivList.find((iv) => iv.vendorCd === draftPo.vendorCd)?.vendorCd ||
        ivList[0]?.vendorCd;
      if (!matchedVendor) continue;
      restored.push({
        itemCd: ln.itemCd,
        vendorCd: matchedVendor,
        qty: Math.max(1, ln.qty),
      });
    }
    setCart(restored);
    if (draftPo.dueDt) setDueDt(draftPo.dueDt);
    setMemo(draftPo.memo || "");
    setLoadedDraftPoNo(draftPo.poNo);
  };

  useEffect(() => {
    if (!resumeDraftPoNo) return;
    const found = data.pos.find(
      (p) => p.poNo === resumeDraftPoNo && p.status === "DRAFT"
    );
    if (found) {
      loadDraftIntoForm(found);
    }
    onClearResumeDraft();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeDraftPoNo]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const it of data.items) {
      if (it.useYn === "Y" && it.category) set.add(it.category);
    }
    return Array.from(set);
  }, [data.items]);

  // 초성·원료명·별칭 통합 검색 결과
  const filteredItems = useMemo(() => {
    const matcher = createHangulMatcher(keyword);
    return data.items.filter((it) => {
      if (it.useYn !== "Y") return false;
      const ivs = activeVendorsByItem.get(it.itemCd);
      if (!ivs || ivs.length === 0) return false;
      if (categoryFilter !== "ALL" && it.category !== categoryFilter) {
        return false;
      }
      const alias = materialAliasMap.get(it.matCd) || "";
      return matcher.testAny([
        it.itemNm,
        it.matNm,
        alias,
        it.itemCd,
        it.spec,
        it.category,
      ]);
    });
  }, [
    data.items,
    keyword,
    categoryFilter,
    activeVendorsByItem,
    materialAliasMap,
  ]);

  const getSelectedIvForItem = (itemCd: string): ScmItemVendor | null => {
    const ivs = activeVendorsByItem.get(itemCd) || [];
    if (ivs.length === 0) return null;
    const chosenVendorCd = rowVendorMap[itemCd];
    if (chosenVendorCd) {
      const found = ivs.find((iv) => iv.vendorCd === chosenVendorCd);
      if (found) return found;
    }
    return ivs[0];
  };

  const getRowQty = (itemCd: string): number => {
    const v = rowQtyMap[itemCd];
    return v !== undefined ? v : 1;
  };

  const setRowQty = (itemCd: string, nextQty: number) => {
    setRowQtyMap((prev) => ({
      ...prev,
      [itemCd]: Math.max(1, Math.trunc(nextQty || 1)),
    }));
  };

  const addToCart = (itemCd: string, vendorCd: string, addQty: number) => {
    const safeQty = Math.max(1, Math.trunc(addQty || 1));
    setCart((prev) => {
      const idx = prev.findIndex(
        (c) => c.itemCd === itemCd && c.vendorCd === vendorCd
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], qty: copy[idx].qty + safeQty };
        return copy;
      }
      return [...prev, { itemCd, vendorCd, qty: safeQty }];
    });
  };

  const updateCartQty = (itemCd: string, vendorCd: string, nextQty: number) => {
    if (nextQty <= 0) {
      removeCartEntry(itemCd, vendorCd);
      return;
    }
    setCart((prev) =>
      prev.map((c) =>
        c.itemCd === itemCd && c.vendorCd === vendorCd
          ? { ...c, qty: Math.max(1, Math.trunc(nextQty)) }
          : c
      )
    );
  };

  const removeCartEntry = (itemCd: string, vendorCd: string) => {
    setCart((prev) =>
      prev.filter((c) => !(c.itemCd === itemCd && c.vendorCd === vendorCd))
    );
  };

  // 최근 주문 품목 목록 집계
  const recentOrderedItems = useMemo(() => {
    const seen = new Map<
      string,
      { item: ScmItem; lastPoDt: string; lastQty: number; lastVendorCd: string }
    >();
    const sorted = [...orgPos]
      .filter((p) => p.status !== "DRAFT" && p.status !== "CANCEL")
      .sort((a, b) => b.poDt.localeCompare(a.poDt));

    for (const po of sorted) {
      for (const ln of po.lines) {
        if (seen.has(ln.itemCd)) continue;
        const it = itemMap.get(ln.itemCd);
        const ivs = activeVendorsByItem.get(ln.itemCd) || [];
        if (!it || ivs.length === 0) continue;
        const matchedVendor =
          ivs.find((iv) => iv.vendorCd === po.vendorCd)?.vendorCd ||
          ivs[0].vendorCd;
        seen.set(ln.itemCd, {
          item: it,
          lastPoDt: po.poDt,
          lastQty: ln.qty,
          lastVendorCd: matchedVendor,
        });
      }
    }
    return Array.from(seen.values()).slice(0, 20);
  }, [orgPos, itemMap, activeVendorsByItem]);

  // 지난 발주 목록 (불러오기 대상)
  const pastOrders = useMemo(
    () =>
      [...orgPos]
        .filter((p) => p.status !== "DRAFT" && p.status !== "CANCEL")
        .sort((a, b) => b.poDt.localeCompare(a.poDt))
        .slice(0, 20),
    [orgPos]
  );

  const importPastOrder = (po: ScmPoHeader) => {
    let addedCount = 0;
    for (const ln of po.lines) {
      const ivs = activeVendorsByItem.get(ln.itemCd) || [];
      if (ivs.length === 0) continue;
      const chosenVendor =
        ivs.find((iv) => iv.vendorCd === po.vendorCd)?.vendorCd ||
        ivs[0].vendorCd;
      addToCart(ln.itemCd, chosenVendor, ln.qty);
      addedCount += 1;
    }
    setPastPoModalOpen(false);
    if (addedCount === 0) {
      onShowError("현재 발주 가능한 활성 품목이 없습니다.");
    }
  };

  // 장바구니 업체별 그룹화 계산
  const vendorGroups = useMemo(() => {
    const groupMap = new Map<
      string,
      {
        vendorCd: string;
        vendorNm: string;
        shipDays: string;
        minAmt: number;
        supplyAmt: number;
        vatAmt: number;
        totalAmt: number;
        rows: Array<{
          entry: CartEntry;
          item: ScmItem;
          iv: ScmItemVendor;
          supplyAmt: number;
          vatAmt: number;
          totalAmt: number;
          overAvg: boolean;
        }>;
      }
    >();

    for (const entry of cart) {
      const item = itemMap.get(entry.itemCd);
      const ivs = activeVendorsByItem.get(entry.itemCd) || [];
      const iv =
        ivs.find((x) => x.vendorCd === entry.vendorCd) || ivs[0] || null;
      if (!item || !iv) continue;

      const vMeta = vendorMap.get(iv.vendorCd);
      const amounts = calcLineAmounts(entry.qty, iv.unitPrice, item.taxType);
      const overAvg =
        item.avgOrderQty > 0 && entry.qty >= item.avgOrderQty * 3;

      const existing = groupMap.get(iv.vendorCd) || {
        vendorCd: iv.vendorCd,
        vendorNm: iv.vendorNm,
        shipDays: vMeta?.shipDays || iv.shipDays,
        minAmt: vMeta?.minAmt ?? iv.minAmt,
        supplyAmt: 0,
        vatAmt: 0,
        totalAmt: 0,
        rows: [],
      };

      existing.supplyAmt += amounts.supplyAmt;
      existing.vatAmt += amounts.vatAmt;
      existing.totalAmt += amounts.totalAmt;
      existing.rows.push({
        entry: { ...entry, vendorCd: iv.vendorCd },
        item,
        iv,
        supplyAmt: amounts.supplyAmt,
        vatAmt: amounts.vatAmt,
        totalAmt: amounts.totalAmt,
        overAvg,
      });
      groupMap.set(iv.vendorCd, existing);
    }

    return Array.from(groupMap.values());
  }, [cart, itemMap, activeVendorsByItem, vendorMap]);

  const grandTotals = useMemo(() => {
    let supply = 0;
    let vat = 0;
    let total = 0;
    for (const g of vendorGroups) {
      supply += g.supplyAmt;
      vat += g.vatAmt;
      total += g.totalAmt;
    }
    return { supply, vat, total };
  }, [vendorGroups]);

  const handleDeleteDraft = async (poNo: string) => {
    const res = await onAction("DELETE_DRAFT_PO", { poNo });
    if (!res.ok) {
      onShowError(res.error || "임시저장 발주 삭제에 실패했습니다.");
      return;
    }
    if (loadedDraftPoNo === poNo) {
      setLoadedDraftPoNo(null);
    }
  };

  const handleSaveOrSubmit = async (mode: "DRAFT" | "REQ") => {
    if (!dueDt) {
      onShowError("입고희망일을 선택해주세요.");
      return;
    }
    if (mode === "REQ" && dueDt < data.currentDateKst) {
      onShowError("입고희망일은 오늘 이후 날짜로 선택해주세요.");
      return;
    }
    if (vendorGroups.length === 0) {
      onShowError("장바구니에 발주할 품목을 1개 이상 담아주세요.");
      return;
    }

    const payloadLines = vendorGroups.flatMap((g) =>
      g.rows.map((r) => ({
        itemCd: r.item.itemCd,
        vendorCd: g.vendorCd,
        qty: r.entry.qty,
        unitPrice: r.iv.unitPrice,
      }))
    );

    const res = await onAction("CREATE_OR_SAVE_PO", {
      mode,
      orgCd: data.activeUser.orgCd,
      dueDt,
      memo: memo.trim(),
      draftPoNo: loadedDraftPoNo,
      resumeDraftPoNos: loadedDraftPoNo ? [loadedDraftPoNo] : [],
      lines: payloadLines,
      items: payloadLines,
    });

    if (!res.ok) {
      onShowError(
        res.error ||
          (mode === "DRAFT"
            ? "임시저장에 실패했습니다."
            : "발주 요청 저장에 실패했습니다.")
      );
      return;
    }

    if (mode === "DRAFT") {
      if (res.createdPoNos && res.createdPoNos[0]) {
        setLoadedDraftPoNo(res.createdPoNos[0]);
      }
      return;
    }

    setCart([]);
    setMemo("");
    setLoadedDraftPoNo(null);
    onNavigate("A03_ORDER_LIST", res.createdPoNos?.[0] || null);
  };

  return (
    <div className="space-y-3">
      {/* 본인 DRAFT 임시저장 안내 배너 */}
      {myDraftPos.length > 0 ? (
        <section className="scm-panel p-2.5 border-2 border-amber-500 bg-amber-50 space-y-1.5">
          {myDraftPos.map((draft) => (
            <div
              key={draft.poNo}
              className="flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-bold border rounded bg-amber-200 text-amber-950 border-amber-600 whitespace-nowrap">
                  임시저장 발주
                </span>
                <span className="font-bold text-slate-900 whitespace-nowrap">
                  {draft.poNo}
                </span>
                <span className="text-slate-700 whitespace-nowrap">
                  {draft.vendorNm} · {draft.repItemNm} · {fmtKrw(draft.poAmt)}
                </span>
                <span className="text-slate-500 whitespace-nowrap">
                  저장 {draft.regAt}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => loadDraftIntoForm(draft)}
                  className="scm-btn scm-btn-sm scm-btn-primary"
                >
                  불러오기
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDeleteDraft(draft.poNo)}
                  className="scm-btn scm-btn-sm scm-btn-danger"
                >
                  삭제
                </button>
              </div>
            </div>
          ))}
        </section>
      ) : null}

      {/* 상단 Z-패턴 스코프(좌상단) + 보조 파이프라인 버튼(우상단) */}
      <section className="scm-panel p-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1 min-w-[280px]">
            <ScmField label="입고희망일" required>
              <input
                type="date"
                min={data.currentDateKst}
                value={dueDt}
                onChange={(e) => setDueDt(e.target.value)}
                className="scm-input w-full"
              />
            </ScmField>
            <ScmField label="원료명·별칭·초성 검색">
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="품목명, 원료 별칭, 초성 입력"
                className="scm-input w-full"
              />
            </ScmField>
            <ScmField label="품목 분류">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="scm-select w-full"
              >
                <option value="ALL">전체 분류</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </ScmField>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => setRecentModalOpen(true)}
              className="scm-btn"
            >
              최근 주문 품목 ({recentOrderedItems.length})
            </button>
            <button
              type="button"
              onClick={() => setPastPoModalOpen(true)}
              className="scm-btn"
            >
              지난 발주 불러오기
            </button>
          </div>
        </div>
      </section>

      {/* 검색 결과 품목 그리드 */}
      <section className="scm-panel p-3 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-slate-900 whitespace-nowrap">
            발주 가능 품목 목록 ({filteredItems.length}종)
          </h2>
          <span className="text-[11px] text-slate-600 whitespace-nowrap">
            배송지: {data.activeUser.orgNm}
          </span>
        </div>

        <div className="scm-grid-wrap max-h-[340px] overflow-y-auto">
          <table className="scm-grid">
            <thead>
              <tr>
                <th className="w-20 text-center">담기</th>
                <th>품목명 · 원료</th>
                <th>규격</th>
                <th className="text-center">단위</th>
                <th className="text-center">과세구분</th>
                <th>공급업체</th>
                <th className="text-right">단가</th>
                <th className="text-center">수량</th>
                <th className="text-right">금액(VAT포함)</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr className="scm-row">
                  <td colSpan={9} className="text-center text-slate-500">
                    검색 조건에 해당하는 품목이 없습니다.
                  </td>
                </tr>
              ) : (
                filteredItems.map((it) => {
                  const ivs = activeVendorsByItem.get(it.itemCd) || [];
                  const selectedIv = getSelectedIvForItem(it.itemCd);
                  if (!selectedIv) return null;
                  const qty = getRowQty(it.itemCd);
                  const amounts = calcLineAmounts(
                    qty,
                    selectedIv.unitPrice,
                    it.taxType
                  );
                  const overAvg =
                    it.avgOrderQty > 0 && qty >= it.avgOrderQty * 3;
                  const alias = materialAliasMap.get(it.matCd);

                  return (
                    <tr key={it.itemCd} className="scm-row">
                      <td className="text-center">
                        <button
                          type="button"
                          onClick={() =>
                            addToCart(it.itemCd, selectedIv.vendorCd, qty)
                          }
                          className="scm-btn scm-btn-sm scm-btn-primary"
                        >
                          담기
                        </button>
                      </td>
                      <td>
                        <span className="font-bold text-slate-900">
                          {it.itemNm}
                        </span>
                        <span className="ml-1.5 text-[11px] text-slate-500">
                          [{it.matNm}
                          {alias ? ` · ${alias}` : ""}]
                        </span>
                      </td>
                      <td>{it.spec}</td>
                      <td className="text-center">{it.unit}</td>
                      <td className="text-center">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded ${
                            it.taxType === "TAX"
                              ? "bg-slate-100 text-slate-800 border-slate-400"
                              : "bg-emerald-50 text-emerald-800 border-emerald-400"
                          }`}
                        >
                          {it.taxType === "TAX" ? "과세" : "면세"}
                        </span>
                      </td>
                      <td>
                        {ivs.length > 1 ? (
                          <select
                            value={selectedIv.vendorCd}
                            onChange={(e) =>
                              setRowVendorMap((prev) => ({
                                ...prev,
                                [it.itemCd]: e.target.value,
                              }))
                            }
                            className="scm-select h-7 py-0 text-xs"
                          >
                            {ivs.map((opt) => (
                              <option key={opt.vendorCd} value={opt.vendorCd}>
                                {opt.rankNo}순위 · {opt.vendorNm} (
                                {fmtKrw(opt.unitPrice)})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-bold text-slate-800">
                            {selectedIv.vendorNm}
                          </span>
                        )}
                      </td>
                      <td className="text-right font-bold">
                        {fmtKrw(selectedIv.unitPrice)}
                      </td>
                      <td>
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => setRowQty(it.itemCd, qty - 1)}
                            className="scm-btn scm-btn-sm px-2"
                          >
                            −
                          </button>
                          <input
                            type="number"
                            min={1}
                            value={qty}
                            onChange={(e) =>
                              setRowQty(it.itemCd, Number(e.target.value))
                            }
                            className="scm-input h-7 w-16 text-center font-bold"
                          />
                          <button
                            type="button"
                            onClick={() => setRowQty(it.itemCd, qty + 1)}
                            className="scm-btn scm-btn-sm px-2"
                          >
                            +
                          </button>
                          {overAvg ? (
                            <span
                              title={`평균발주량 ${it.avgOrderQty}${it.unit}`}
                              className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded bg-red-100 text-red-900 border-red-600 whitespace-nowrap flex-shrink-0"
                            >
                              평균발주량 초과
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="text-right font-bold text-blue-950">
                        {fmtKrw(amounts.totalAmt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 장바구니 (업체별 그룹 묶음 + 배송요일/최소발주금액 검증) */}
      <section className="scm-panel p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-slate-900 whitespace-nowrap">
            장바구니 · 공급업체별 자동 분리 ({vendorGroups.length}개 업체 /{" "}
            {cart.length}개 품목)
          </h2>
          {cart.length > 0 ? (
            <button
              type="button"
              onClick={() => setCart([])}
              className="scm-btn scm-btn-sm"
            >
              장바구니 비우기
            </button>
          ) : null}
        </div>

        {vendorGroups.length === 0 ? (
          <div className="scm-subbar p-5 text-center text-xs text-slate-600">
            담긴 품목이 없습니다. 상단 목록에서 수량을 선택한 뒤 [담기]를
            눌러주세요.
          </div>
        ) : (
          <div className="space-y-3">
            {vendorGroups.map((group) => {
              const shipCheck = checkShipDayMatch(dueDt, group.shipDays);
              const isMinShort = group.totalAmt < group.minAmt;

              return (
                <div
                  key={group.vendorCd}
                  className="border border-slate-400 rounded overflow-hidden bg-white"
                >
                  {/* 업체 그룹 헤더 */}
                  <div className="px-3 py-2 bg-slate-100 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-950 whitespace-nowrap">
                        {group.vendorNm}
                      </span>
                      <span className="text-[11px] text-slate-600 whitespace-nowrap">
                        배송요일: {group.shipDays}
                      </span>
                      <span className="text-[11px] text-slate-600 whitespace-nowrap">
                        최소발주: {fmtKrw(group.minAmt)}
                      </span>

                      {!shipCheck.matched ? (
                        <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-bold border rounded bg-red-100 text-red-900 border-red-600 whitespace-nowrap flex-shrink-0">
                          ⚠ 배송요일 불일치 ({shipCheck.dayName}요일 입고불가)
                        </span>
                      ) : null}

                      {isMinShort ? (
                        <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-bold border rounded bg-amber-100 text-amber-900 border-amber-600 whitespace-nowrap flex-shrink-0">
                          ⚠ 최소발주금액 미달 (부족{" "}
                          {fmtKrw(group.minAmt - group.totalAmt)})
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded bg-emerald-100 text-emerald-900 border-emerald-600 whitespace-nowrap flex-shrink-0">
                          최소발주 충족
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 font-bold text-slate-900 whitespace-nowrap">
                      <span>공급가 {fmtKrw(group.supplyAmt)}</span>
                      <span>+ 부가세 {fmtKrw(group.vatAmt)}</span>
                      <span className="text-blue-900">
                        = 소계 {fmtKrw(group.totalAmt)}
                      </span>
                    </div>
                  </div>

                  {/* 업체별 장바구니 품목 그리드 */}
                  <div className="scm-grid-wrap border-0 rounded-none">
                    <table className="scm-grid">
                      <thead>
                        <tr>
                          <th className="w-20 text-center">삭제</th>
                          <th>품목명</th>
                          <th>규격 · 단위</th>
                          <th className="text-center">과세</th>
                          <th className="text-right">단가</th>
                          <th className="text-center">발주수량</th>
                          <th className="text-right">공급가</th>
                          <th className="text-right">부가세</th>
                          <th className="text-right">합계(VAT포함)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.rows.map((r) => (
                          <tr
                            key={`${r.entry.itemCd}_${group.vendorCd}`}
                            className="scm-row"
                          >
                            <td className="text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  removeCartEntry(
                                    r.entry.itemCd,
                                    group.vendorCd
                                  )
                                }
                                className="scm-btn scm-btn-sm scm-btn-danger"
                              >
                                품목 삭제
                              </button>
                            </td>
                            <td className="font-bold">{r.item.itemNm}</td>
                            <td>
                              {r.item.spec} ({r.item.unit})
                            </td>
                            <td className="text-center">
                              {r.item.taxType === "TAX" ? "과세" : "면세"}
                            </td>
                            <td className="text-right">
                              {fmtKrw(r.iv.unitPrice)}
                            </td>
                            <td>
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCartQty(
                                      r.entry.itemCd,
                                      group.vendorCd,
                                      r.entry.qty - 1
                                    )
                                  }
                                  className="scm-btn scm-btn-sm px-2"
                                >
                                  −
                                </button>
                                <input
                                  type="number"
                                  min={1}
                                  value={r.entry.qty}
                                  onChange={(e) =>
                                    updateCartQty(
                                      r.entry.itemCd,
                                      group.vendorCd,
                                      Number(e.target.value)
                                    )
                                  }
                                  className="scm-input h-7 w-16 text-center font-bold"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCartQty(
                                      r.entry.itemCd,
                                      group.vendorCd,
                                      r.entry.qty + 1
                                    )
                                  }
                                  className="scm-btn scm-btn-sm px-2"
                                >
                                  +
                                </button>
                                {r.overAvg ? (
                                  <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded bg-red-100 text-red-900 border-red-600 whitespace-nowrap flex-shrink-0">
                                    평균발주량 초과 (평균{" "}
                                    {fmtNum(r.item.avgOrderQty)})
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="text-right">
                              {fmtKrw(r.supplyAmt)}
                            </td>
                            <td className="text-right">{fmtKrw(r.vatAmt)}</td>
                            <td className="text-right font-bold text-blue-950">
                              {fmtKrw(r.totalAmt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 공통 요청사항 */}
        <ScmField label="요청사항">
          <input
            type="text"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="납품 시간대, 검수 위치 등 전달 메모 입력"
            className="scm-input w-full"
          />
        </ScmField>
      </section>

      {/* 최하단 Z-패턴 종결 바 (scm-audit-bar) */}
      <div className="scm-audit-bar">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="whitespace-nowrap">
            분리 생성 예정 <strong>{vendorGroups.length}건</strong>
          </span>
          <span>|</span>
          <span className="whitespace-nowrap">
            공급가 {fmtKrw(grandTotals.supply)} + 부가세{" "}
            {fmtKrw(grandTotals.vat)} ={" "}
            <strong className="text-blue-950">
              합계금액(VAT포함) {fmtKrw(grandTotals.total)}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy || vendorGroups.length === 0}
            onClick={() => handleSaveOrSubmit("DRAFT")}
            className="scm-btn"
          >
            임시저장
          </button>
          <button
            type="button"
            disabled={busy || vendorGroups.length === 0}
            onClick={() => handleSaveOrSubmit("REQ")}
            className="scm-btn scm-btn-primary"
          >
            발주 요청
          </button>
        </div>
      </div>

      {/* 최근 주문 품목 모달 */}
      {recentModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="scm-panel w-full max-w-2xl max-h-[85vh] flex flex-col p-4 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-300">
              <h3 className="text-sm font-bold whitespace-nowrap">
                최근 주문 품목
              </h3>
              <button
                type="button"
                onClick={() => setRecentModalOpen(false)}
                className="scm-btn scm-btn-sm"
              >
                닫기
              </button>
            </div>
            <div className="scm-grid-wrap flex-1 overflow-y-auto">
              <table className="scm-grid">
                <thead>
                  <tr>
                    <th className="w-20 text-center">담기</th>
                    <th>품목명</th>
                    <th>규격 · 단위</th>
                    <th className="text-center">최근 발주일</th>
                    <th className="text-right">최근 수량</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrderedItems.length === 0 ? (
                    <tr className="scm-row">
                      <td colSpan={5} className="text-center text-slate-500">
                        최근 주문 이력이 없습니다.
                      </td>
                    </tr>
                  ) : (
                    recentOrderedItems.map((row) => (
                      <tr key={row.item.itemCd} className="scm-row">
                        <td className="text-center">
                          <button
                            type="button"
                            onClick={() => {
                              addToCart(
                                row.item.itemCd,
                                row.lastVendorCd,
                                row.lastQty
                              );
                            }}
                            className="scm-btn scm-btn-sm scm-btn-primary"
                          >
                            담기
                          </button>
                        </td>
                        <td className="font-bold">{row.item.itemNm}</td>
                        <td>
                          {row.item.spec} ({row.item.unit})
                        </td>
                        <td className="text-center">{row.lastPoDt}</td>
                        <td className="text-right font-bold">
                          {fmtNum(row.lastQty)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* 지난 발주 불러오기 모달 */}
      {pastPoModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="scm-panel w-full max-w-2xl max-h-[85vh] flex flex-col p-4 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-300">
              <h3 className="text-sm font-bold whitespace-nowrap">
                지난 발주 불러오기
              </h3>
              <button
                type="button"
                onClick={() => setPastPoModalOpen(false)}
                className="scm-btn scm-btn-sm"
              >
                닫기
              </button>
            </div>
            <div className="scm-grid-wrap flex-1 overflow-y-auto">
              <table className="scm-grid">
                <thead>
                  <tr>
                    <th className="w-24 text-center">선택</th>
                    <th>발주번호</th>
                    <th className="text-center">발주일</th>
                    <th>공급업체</th>
                    <th>품목 요약</th>
                    <th className="text-right">발주금액</th>
                  </tr>
                </thead>
                <tbody>
                  {pastOrders.length === 0 ? (
                    <tr className="scm-row">
                      <td colSpan={6} className="text-center text-slate-500">
                        불러올 수 있는 지난 발주가 없습니다.
                      </td>
                    </tr>
                  ) : (
                    pastOrders.map((po) => (
                      <tr key={po.poNo} className="scm-row">
                        <td className="text-center">
                          <button
                            type="button"
                            onClick={() => importPastOrder(po)}
                            className="scm-btn scm-btn-sm scm-btn-primary"
                          >
                            불러오기
                          </button>
                        </td>
                        <td className="font-bold text-blue-900">{po.poNo}</td>
                        <td className="text-center">{po.poDt}</td>
                        <td>{po.vendorNm}</td>
                        <td>{po.repItemNm}</td>
                        <td className="text-right font-bold">
                          {fmtKrw(po.poAmt)}
                        </td>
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

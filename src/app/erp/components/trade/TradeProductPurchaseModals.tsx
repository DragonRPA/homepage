"use client";

import React from "react";
import { Package, Plus, ShoppingCart, Trash2, X } from "lucide-react";
import { cleanErpNumber, formatErpCurrency, formatErpInputNumber } from "@/lib/erpFormat";
import { FORKLIFT_ITEM_CLASS_OPTIONS, type ForkliftItemClass, type ForkliftSpecData } from "@/lib/forkliftDomain";
import ForkliftSpecEditor from "../ForkliftSpecEditor";
import { SearchSelectCombobox, type SearchSelectOption } from "../SearchSelectCombobox";
import { splitPurchaseIntoIntegerUnitRows, type TradePurchaseSplitRow } from "./tradeHelpers";

export interface ProductModalProps {
  editProdId: number | null;
  handleAddProduct: (e: React.FormEvent) => Promise<void>;
  prodAddonDaily: string;
  prodAddonMonthly: string;
  prodCategory: string;
  prodInboundDate: string;
  prodInitialStock: string;
  prodInstallFee: string;
  prodItemClass: ForkliftItemClass;
  prodManufacturer: string;
  prodName: string;
  prodPartNo: string;
  prodSafetyStock: string;
  prodSpec: string;
  prodSpecData: ForkliftSpecData;
  prodStandardCost: string;
  prodStandardPrice: string;
  prodUnit: string;
  prodWarrantyHours: string;
  prodWarrantyMonths: string;
  setEditProdId: React.Dispatch<React.SetStateAction<number | null>>;
  setProdAddonDaily: React.Dispatch<React.SetStateAction<string>>;
  setProdAddonMonthly: React.Dispatch<React.SetStateAction<string>>;
  setProdCategory: React.Dispatch<React.SetStateAction<string>>;
  setProdInboundDate: React.Dispatch<React.SetStateAction<string>>;
  setProdInitialStock: React.Dispatch<React.SetStateAction<string>>;
  setProdInstallFee: React.Dispatch<React.SetStateAction<string>>;
  setProdItemClass: React.Dispatch<React.SetStateAction<ForkliftItemClass>>;
  setProdManufacturer: React.Dispatch<React.SetStateAction<string>>;
  setProdName: React.Dispatch<React.SetStateAction<string>>;
  setProdPartNo: React.Dispatch<React.SetStateAction<string>>;
  setProdSafetyStock: React.Dispatch<React.SetStateAction<string>>;
  setProdSpec: React.Dispatch<React.SetStateAction<string>>;
  setProdSpecData: React.Dispatch<React.SetStateAction<ForkliftSpecData>>;
  setProdStandardCost: React.Dispatch<React.SetStateAction<string>>;
  setProdStandardPrice: React.Dispatch<React.SetStateAction<string>>;
  setProdUnit: React.Dispatch<React.SetStateAction<string>>;
  setProdWarrantyHours: React.Dispatch<React.SetStateAction<string>>;
  setProdWarrantyMonths: React.Dispatch<React.SetStateAction<string>>;
  setShowAddProductModal: React.Dispatch<React.SetStateAction<boolean>>;
  setShowEditProductModal: React.Dispatch<React.SetStateAction<boolean>>;
  setSkuCode: React.Dispatch<React.SetStateAction<string>>;
  showAddProductModal: boolean;
  showEditProductModal: boolean;
  skuCode: string;
}

export const ProductModal: React.FC<ProductModalProps> = ({
  editProdId,
  handleAddProduct,
  prodAddonDaily,
  prodAddonMonthly,
  prodCategory,
  prodInboundDate,
  prodInitialStock,
  prodInstallFee,
  prodItemClass,
  prodManufacturer,
  prodName,
  prodPartNo,
  prodSafetyStock,
  prodSpec,
  prodSpecData,
  prodStandardCost,
  prodStandardPrice,
  prodUnit,
  prodWarrantyHours,
  prodWarrantyMonths,
  setEditProdId,
  setProdAddonDaily,
  setProdAddonMonthly,
  setProdCategory,
  setProdInboundDate,
  setProdInitialStock,
  setProdInstallFee,
  setProdItemClass,
  setProdManufacturer,
  setProdName,
  setProdPartNo,
  setProdSafetyStock,
  setProdSpec,
  setProdSpecData,
  setProdStandardCost,
  setProdStandardPrice,
  setProdUnit,
  setProdWarrantyHours,
  setProdWarrantyMonths,
  setShowAddProductModal,
  setShowEditProductModal,
  setSkuCode,
  showAddProductModal,
  showEditProductModal,
  skuCode,
}) => {
  return (
    <>
      {(showAddProductModal || showEditProductModal) && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[#f4efe4] border border-[#b5a894] w-full text-[#0f172a] dark:bg-slate-900 dark:border-slate-700 dark:text-white max-w-2xl max-h-[92vh] overflow-y-auto rounded shadow-2xl p-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#b5a894] dark:border-slate-800">
              <h3 className="font-bold text-sm text-[#0f172a] dark:text-slate-100 flex items-center gap-2">
                <Package className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>{editProdId ? "판매 상품 및 스펙 수정" : "판매용 신규 상품·부품 등록"}</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAddProductModal(false);
                  setShowEditProductModal(false);
                  setEditProdId(null);
                }}
                className="text-[#57534e] hover:text-[#0f172a] dark:text-slate-400 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddProduct} className="mt-4 flex flex-col gap-3 text-xs">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold text-[#334155] dark:text-slate-300">품목구분</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {FORKLIFT_ITEM_CLASS_OPTIONS.map((opt) => {
                    const active = prodItemClass === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setProdItemClass(opt.value);
                          if (
                            !prodCategory ||
                            FORKLIFT_ITEM_CLASS_OPTIONS.some((o) => o.label === prodCategory)
                          ) {
                            setProdCategory(opt.label);
                          }
                        }}
                        className={`h-8 px-2 rounded border font-semibold text-xs transition ${
                          active
                            ? "bg-[#1d4ed8] text-white border-[#1d4ed8] shadow-xs"
                            : "bg-[#ebe5d8] text-[#334155] border-[#b5a894] hover:bg-[#e2dbcd] dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-[#334155] dark:text-slate-300">상품명 (필수)</label>
                  <input
                    type="text"
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="예: 두산 D30S-9 3톤 디젤지게차 / 사이드쉬프트"
                    className="h-8 px-2.5 bg-[#ebe5d8] border border-[#b5a894] rounded text-[#0f172a] dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                    required
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-[#334155] dark:text-slate-300">SKU 코드 (선택)</label>
                  <input
                    type="text"
                    value={skuCode}
                    onChange={(e) => setSkuCode(e.target.value)}
                    placeholder="자동생성 가능"
                    className="h-8 px-2.5 bg-[#ebe5d8] border border-[#b5a894] rounded text-[#0f172a] font-mono dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-[#334155] dark:text-slate-300">제조사</label>
                  <input
                    type="text"
                    value={prodManufacturer}
                    onChange={(e) => setProdManufacturer(e.target.value)}
                    placeholder="두산 / 현대 / 클라크"
                    className="h-8 px-2.5 bg-[#ebe5d8] border border-[#b5a894] rounded text-[#0f172a] dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-[#334155] dark:text-slate-300">세부분류</label>
                  <input
                    type="text"
                    value={prodCategory}
                    onChange={(e) => setProdCategory(e.target.value)}
                    placeholder="예: 3톤급 디젤 / 필터류"
                    className="h-8 px-2.5 bg-[#ebe5d8] border border-[#b5a894] rounded text-[#0f172a] dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-[#334155] dark:text-slate-300">단위</label>
                  <input
                    type="text"
                    value={prodUnit}
                    onChange={(e) => setProdUnit(e.target.value)}
                    placeholder="대 / EA / SET"
                    className="h-8 px-2.5 bg-[#ebe5d8] border border-[#b5a894] rounded text-[#0f172a] dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                  />
                </div>
              </div>

              <ForkliftSpecEditor
                itemClass={prodItemClass}
                specData={prodSpecData}
                onChangeSpecData={setProdSpecData}
                partNo={prodPartNo}
                onChangePartNo={setProdPartNo}
                fallbackSpec={prodSpec}
                onChangeFallbackSpec={setProdSpec}
                compact
              />

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-[#334155] dark:text-slate-300">기준매입단가 (원)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={prodStandardCost}
                    onChange={(e) => setProdStandardCost(formatErpInputNumber(e.target.value))}
                    className="h-8 px-2.5 bg-[#ebe5d8] border border-[#b5a894] rounded text-[#0f172a] font-mono text-right font-bold dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                    placeholder="0"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-[#334155] dark:text-slate-300">기준판매단가 (원)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={prodStandardPrice}
                    onChange={(e) => setProdStandardPrice(formatErpInputNumber(e.target.value))}
                    className="h-8 px-2.5 bg-[#ebe5d8] border border-[#b5a894] rounded text-[#0f172a] font-mono text-right font-bold dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                    placeholder="0"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-[#334155] dark:text-slate-300">안전재고</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={prodSafetyStock}
                    onChange={(e) => setProdSafetyStock(formatErpInputNumber(e.target.value))}
                    className="h-8 px-2.5 bg-[#ebe5d8] border border-[#b5a894] rounded text-[#0f172a] font-mono text-right dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                    placeholder="10"
                  />
                </div>
                {!editProdId && (
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-medium text-[#334155] dark:text-slate-300">기초재고</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={prodInitialStock}
                      onChange={(e) => setProdInitialStock(formatErpInputNumber(e.target.value))}
                      className="h-8 px-2.5 bg-[#ebe5d8] border border-[#b5a894] rounded text-[#0f172a] font-mono text-right dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                      placeholder="0"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-[#334155] dark:text-slate-300">
                    기초재고 입고일
                  </label>
                  <input
                    type="date"
                    value={prodInboundDate}
                    onChange={(e) => setProdInboundDate(e.target.value)}
                    className="h-8 px-2.5 bg-[#ebe5d8] border border-[#b5a894] rounded text-[#0f172a] font-mono dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                  />
                </div>
              </div>

              {prodItemClass === "OPTION" && (
                <div className="grid grid-cols-3 gap-2 p-2.5 rounded border border-[#b5a894] bg-[#ebe5d8]/70 dark:bg-slate-800/50 dark:border-slate-700">
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-medium text-[#334155] dark:text-slate-300">옵션 설치공임 (원)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={prodInstallFee}
                      onChange={(e) => setProdInstallFee(formatErpInputNumber(e.target.value))}
                      className="h-8 px-2 bg-[#f4efe4] border border-[#b5a894] rounded text-[#0f172a] font-mono text-right font-bold dark:bg-slate-900 dark:border-slate-700 dark:text-white"
                      placeholder="0"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-medium text-[#334155] dark:text-slate-300">렌탈 월 추가단가 (원)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={prodAddonMonthly}
                      onChange={(e) => setProdAddonMonthly(formatErpInputNumber(e.target.value))}
                      className="h-8 px-2 bg-[#f4efe4] border border-[#b5a894] rounded text-[#0f172a] font-mono text-right font-bold dark:bg-slate-900 dark:border-slate-700 dark:text-white"
                      placeholder="0"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-medium text-[#334155] dark:text-slate-300">렌탈 일 추가단가 (원)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={prodAddonDaily}
                      onChange={(e) => setProdAddonDaily(formatErpInputNumber(e.target.value))}
                      className="h-8 px-2 bg-[#f4efe4] border border-[#b5a894] rounded text-[#0f172a] font-mono text-right font-bold dark:bg-slate-900 dark:border-slate-700 dark:text-white"
                      placeholder="0"
                    />
                  </div>
                </div>
              )}

              {prodItemClass === "FORKLIFT" && (
                <div className="grid grid-cols-2 gap-2 p-2.5 rounded border border-[#b5a894] bg-[#ebe5d8]/70 dark:bg-slate-800/50 dark:border-slate-700">
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-medium text-[#334155] dark:text-slate-300">기본 보증개월 (개월)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={prodWarrantyMonths}
                      onChange={(e) => setProdWarrantyMonths(formatErpInputNumber(e.target.value))}
                      className="h-8 px-2 bg-[#f4efe4] border border-[#b5a894] rounded text-[#0f172a] font-mono text-right font-bold dark:bg-slate-900 dark:border-slate-700 dark:text-white"
                      placeholder="12"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-medium text-[#334155] dark:text-slate-300">기본 보증가동시간 (hr)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={prodWarrantyHours}
                      onChange={(e) => setProdWarrantyHours(formatErpInputNumber(e.target.value))}
                      className="h-8 px-2 bg-[#f4efe4] border border-[#b5a894] rounded text-[#0f172a] font-mono text-right font-bold dark:bg-slate-900 dark:border-slate-700 dark:text-white"
                      placeholder="2,000"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 mt-2 pt-3 border-t border-[#b5a894] dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddProductModal(false);
                    setShowEditProductModal(false);
                    setEditProdId(null);
                  }}
                  className="px-3 py-1.5 bg-[#ebe5d8] hover:bg-[#d0c6b4] text-[#334155] rounded border border-[#b5a894] dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 font-bold text-white rounded"
                >
                  {editProdId ? "상품 정보 저장" : "상품 등록"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export interface PurchaseDocItemPayload {
  productId: string;
  splitRows: TradePurchaseSplitRow[];
}

export interface PurchaseDocPayload {
  purchaseDate: string;
  vendorName: string;
  items: PurchaseDocItemPayload[];
}

export interface QuickProductDraft {
  name: string;
  unit: string;
  standardCost: number;
}

export interface QuickProductResult {
  id: number | string;
  name: string;
  standard_cost?: number;
}

export interface PurchaseModalProps {
  showAddPurchaseModal: boolean;
  setShowAddPurchaseModal: React.Dispatch<React.SetStateAction<boolean>>;
  initialProductId?: string;
  products: any[];
  tradeProductOptions: SearchSelectOption[];
  vendorPartnerOptions: SearchSelectOption[];
  onSubmitPurchase: (payload: PurchaseDocPayload) => Promise<boolean>;
  onCreateQuickProduct: (draft: QuickProductDraft) => Promise<QuickProductResult | null>;
}

interface PurchaseRowDraft {
  key: number;
  productId: string;
  mode: "UNIT" | "TOTAL";
  qty: string;
  unitCost: string;
  total: string;
}

const PURCHASE_INPUT_CLASS =
  "h-8 w-full px-2 bg-[#ebe5d8] border border-[#b5a894] rounded text-[#0f172a] font-mono text-right dark:bg-slate-800 dark:border-slate-700 dark:text-white";
const PURCHASE_LABEL_CLASS = "text-[11px] font-semibold text-[#334155] dark:text-slate-300 whitespace-nowrap";
const PURCHASE_ROW_GRID =
  "grid grid-cols-[28px_minmax(240px,1fr)_88px_72px_112px_112px_32px] gap-2 items-start";

export const PurchaseModal: React.FC<PurchaseModalProps> = ({
  showAddPurchaseModal,
  setShowAddPurchaseModal,
  initialProductId,
  products,
  tradeProductOptions,
  vendorPartnerOptions,
  onSubmitPurchase,
  onCreateQuickProduct,
}) => {
  const rowKeySeq = React.useRef(1);
  const makeRow = (productId = ""): PurchaseRowDraft => {
    const prod = productId ? products.find((p) => String(p.id) === productId) : null;
    return {
      key: rowKeySeq.current++,
      productId,
      mode: "UNIT",
      qty: "1",
      unitCost: prod ? formatErpInputNumber(String(Number(prod.standard_cost || 0))) : "0",
      total: "0",
    };
  };

  const [vendor, setVendor] = React.useState("");
  const [purchaseDate, setPurchaseDate] = React.useState(new Date().toISOString().split("T")[0]);
  const [vatIncluded, setVatIncluded] = React.useState(true);
  const [rows, setRows] = React.useState<PurchaseRowDraft[]>(() => [makeRow(initialProductId || "")]);
  const [errorText, setErrorText] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const [quickRowKey, setQuickRowKey] = React.useState<number | null>(null);
  const [quickName, setQuickName] = React.useState("");
  const [quickUnit, setQuickUnit] = React.useState("EA");
  const [quickCost, setQuickCost] = React.useState("0");
  const [quickSaving, setQuickSaving] = React.useState(false);

  const previews = React.useMemo(
    () =>
      rows.map((r) =>
        splitPurchaseIntoIntegerUnitRows({
          inputMode: r.mode,
          vatIncluded,
          qtyInput: r.qty,
          unitCostInput: r.unitCost,
          totalInput: r.total,
        })
      ),
    [rows, vatIncluded]
  );

  const docTotals = React.useMemo(
    () =>
      previews.reduce(
        (acc, p) => ({
          qty: acc.qty + p.qty,
          supply: acc.supply + p.supplyTotal,
          vat: acc.vat + p.vatTotal,
          grand: acc.grand + p.grandTotal,
        }),
        { qty: 0, supply: 0, vat: 0, grand: 0 }
      ),
    [previews]
  );

  const updateRow = (key: number, patch: Partial<PurchaseRowDraft>) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const addRow = () => setRows((prev) => [...prev, makeRow()]);

  const removeRow = (key: number) => {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.key !== key)));
    if (quickRowKey === key) setQuickRowKey(null);
  };

  const openQuickProduct = (key: number) => {
    setQuickRowKey(key);
    setQuickName("");
    setQuickUnit("EA");
    setQuickCost("0");
  };

  const handleQuickCreate = async () => {
    if (quickRowKey === null) return;
    if (!quickName.trim()) {
      setErrorText("상품명을 입력해 주십시오.");
      return;
    }
    setQuickSaving(true);
    setErrorText("");
    try {
      const cost = Math.max(0, Math.round(cleanErpNumber(quickCost)));
      const created = await onCreateQuickProduct({
        name: quickName.trim(),
        unit: quickUnit.trim() || "EA",
        standardCost: cost,
      });
      if (!created) {
        setErrorText("상품 등록에 실패했습니다.");
        return;
      }
      updateRow(quickRowKey, {
        productId: String(created.id),
        unitCost: formatErpInputNumber(String(Number(created.standard_cost ?? cost))),
      });
      setQuickRowKey(null);
    } catch (err: any) {
      setErrorText(err?.message || "상품 등록에 실패했습니다.");
    } finally {
      setQuickSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText("");
    if (!vendor.trim()) {
      setErrorText("매입처를 입력해 주십시오.");
      return;
    }
    const filled = rows
      .map((r, idx) => ({ r, preview: previews[idx], idx }))
      .filter(({ r, preview }) => r.productId || preview.qty > 0);
    if (filled.length === 0) {
      setErrorText("입고 상품을 1행 이상 입력해 주십시오.");
      return;
    }
    for (const { r, preview, idx } of filled) {
      if (!r.productId) {
        setErrorText(`${idx + 1}행 상품을 선택해 주십시오.`);
        return;
      }
      if (preview.qty <= 0 || preview.rows.length === 0) {
        setErrorText(`${idx + 1}행 수량과 금액을 확인해 주십시오.`);
        return;
      }
    }
    setSubmitting(true);
    try {
      const ok = await onSubmitPurchase({
        purchaseDate,
        vendorName: vendor.trim(),
        items: filled.map(({ r, preview }) => ({ productId: r.productId, splitRows: preview.rows })),
      });
      if (!ok) {
        setErrorText("입고 등록에 실패했습니다.");
      }
    } catch (err: any) {
      setErrorText(err?.message || "입고 등록에 실패했습니다.");
    } finally {
      setSubmitting(false);
    }
  };

  const productUnit = (productId: string) =>
    products.find((p) => String(p.id) === productId)?.unit || "";

  return (
    <>
      {showAddPurchaseModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[#f4efe4] border border-[#b5a894] w-full text-[#0f172a] dark:bg-slate-900 dark:border-slate-700 dark:text-white max-w-5xl max-h-[92vh] overflow-y-auto rounded shadow-2xl p-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#b5a894] dark:border-slate-800">
              <h3 className="font-bold text-sm flex items-center gap-2 whitespace-nowrap">
                <ShoppingCart className="w-4 h-4 text-blue-600 shrink-0" />
                <span>구매 입고 등록</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddPurchaseModal(false)}
                className="text-[#78716c] hover:text-[#0f172a] dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-[1fr_180px_auto] gap-3 items-end">
                <SearchSelectCombobox
                  label="매입처"
                  required
                  allowFreeText
                  showChosungBar
                  size="sm"
                  value={vendor}
                  freeTextValue={vendor}
                  onFreeTextChange={setVendor}
                  onChange={(val) => setVendor(val)}
                  options={vendorPartnerOptions}
                  placeholder="매입처명, 사업자번호 초성 검색 또는 직접 입력"
                />
                <div className="flex flex-col gap-1">
                  <label className={PURCHASE_LABEL_CLASS}>구매일자</label>
                  <input
                    type="date"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="h-8 px-2 bg-[#ebe5d8] border border-[#b5a894] rounded text-[#0f172a] dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className={PURCHASE_LABEL_CLASS}>총액 입력 시 부가세</label>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => setVatIncluded(true)}
                      className={`h-8 px-2.5 rounded border text-[11px] font-bold whitespace-nowrap ${
                        vatIncluded
                          ? "bg-emerald-600 text-white border-emerald-500"
                          : "bg-[#f4efe4] text-[#334155] border-[#b5a894] dark:bg-slate-900 dark:text-slate-400 dark:border-slate-700"
                      }`}
                    >
                      포함
                    </button>
                    <button
                      type="button"
                      onClick={() => setVatIncluded(false)}
                      className={`h-8 px-2.5 rounded border text-[11px] font-bold whitespace-nowrap ${
                        !vatIncluded
                          ? "bg-amber-600 text-white border-amber-500"
                          : "bg-[#f4efe4] text-[#334155] border-[#b5a894] dark:bg-slate-900 dark:text-slate-400 dark:border-slate-700"
                      }`}
                    >
                      별도
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2 p-3 rounded border border-[#b5a894] bg-[#ebe5d8]/70 dark:bg-slate-950 dark:border-slate-800">
                <div className={`${PURCHASE_ROW_GRID} ${PURCHASE_LABEL_CLASS}`}>
                  <span className="text-center">No</span>
                  <span>입고 상품</span>
                  <span>금액 방식</span>
                  <span className="text-right">수량</span>
                  <span className="text-right">매입단가 / 총액</span>
                  <span className="text-right">공급가액</span>
                  <span />
                </div>

                {rows.map((r, idx) => {
                  const preview = previews[idx];
                  const unit = productUnit(r.productId);
                  return (
                    <div key={r.key} className="flex flex-col gap-1">
                      <div className={PURCHASE_ROW_GRID}>
                        <span className="h-8 flex items-center justify-center font-mono text-[#78716c]">{idx + 1}</span>
                        <div className="flex items-start gap-1.5 min-w-0">
                          <div className="flex-1 min-w-0">
                            <SearchSelectCombobox
                              clearable={false}
                              size="sm"
                              value={r.productId}
                              options={tradeProductOptions}
                              placeholder="상품 초성·명칭 검색"
                              onChange={(id) => {
                                const prod = products.find((p) => String(p.id) === id);
                                updateRow(r.key, {
                                  productId: id,
                                  ...(prod
                                    ? { unitCost: formatErpInputNumber(String(Number(prod.standard_cost || 0))) }
                                    : {}),
                                });
                              }}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => openQuickProduct(r.key)}
                            className="h-8 px-2 rounded border border-blue-400 bg-blue-50 hover:bg-blue-100 text-blue-900 font-bold text-[11px] whitespace-nowrap shrink-0 dark:bg-slate-800 dark:text-blue-300 dark:border-slate-600"
                          >
                            상품 신규 등록
                          </button>
                        </div>
                        <select
                          value={r.mode}
                          onChange={(e) => updateRow(r.key, { mode: e.target.value as "UNIT" | "TOTAL" })}
                          className="h-8 px-1.5 bg-[#ebe5d8] border border-[#b5a894] rounded text-[#0f172a] text-[11px] dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                        >
                          <option value="UNIT">수량 × 단가</option>
                          <option value="TOTAL">수량 + 총액</option>
                        </select>
                        <div className="relative">
                          <input
                            type="text"
                            value={r.qty}
                            onChange={(e) => updateRow(r.key, { qty: formatErpInputNumber(e.target.value) })}
                            className={`${PURCHASE_INPUT_CLASS} font-bold`}
                          />
                          {unit && (
                            <span className="absolute -bottom-3.5 right-1 text-[9px] text-[#78716c] whitespace-nowrap">
                              {unit}
                            </span>
                          )}
                        </div>
                        {r.mode === "UNIT" ? (
                          <input
                            type="text"
                            value={r.unitCost}
                            onChange={(e) => updateRow(r.key, { unitCost: formatErpInputNumber(e.target.value) })}
                            className={`${PURCHASE_INPUT_CLASS} font-bold`}
                          />
                        ) : (
                          <input
                            type="text"
                            value={r.total}
                            onChange={(e) => updateRow(r.key, { total: formatErpInputNumber(e.target.value) })}
                            className={`${PURCHASE_INPUT_CLASS} font-bold`}
                          />
                        )}
                        <span className="h-8 flex items-center justify-end font-mono font-bold whitespace-nowrap text-[#0f172a] dark:text-white">
                          {formatErpCurrency(preview.supplyTotal)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeRow(r.key)}
                          disabled={rows.length <= 1}
                          title="행 삭제"
                          className="h-8 w-8 flex items-center justify-center rounded text-rose-700 hover:bg-rose-100 disabled:opacity-30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {preview.hasRemainder && (
                        <div className="ml-9 text-[10.5px] font-mono text-amber-700 dark:text-amber-400 whitespace-nowrap overflow-hidden text-ellipsis">
                          단가 정수화 수량분할:{" "}
                          {preview.rows
                            .map((pr) => `${pr.qty}개 × ${formatErpCurrency(pr.unitCost)}`)
                            .join(" + ")}
                        </div>
                      )}

                      {quickRowKey === r.key && (
                        <div className="ml-9 mt-1 grid grid-cols-1 md:grid-cols-[1fr_90px_140px_auto] gap-2 items-end p-2.5 rounded border border-blue-300 bg-blue-50/60 dark:bg-slate-900 dark:border-slate-700">
                          <div className="flex flex-col gap-1">
                            <label className={PURCHASE_LABEL_CLASS}>상품명</label>
                            <input
                              type="text"
                              value={quickName}
                              onChange={(e) => setQuickName(e.target.value)}
                              className="h-8 px-2 bg-white border border-[#b5a894] rounded text-[#0f172a] dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className={PURCHASE_LABEL_CLASS}>단위</label>
                            <input
                              type="text"
                              value={quickUnit}
                              onChange={(e) => setQuickUnit(e.target.value)}
                              className="h-8 px-2 bg-white border border-[#b5a894] rounded text-[#0f172a] dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className={PURCHASE_LABEL_CLASS}>기준 매입단가</label>
                            <input
                              type="text"
                              value={quickCost}
                              onChange={(e) => setQuickCost(formatErpInputNumber(e.target.value))}
                              className="h-8 px-2 bg-white border border-[#b5a894] rounded text-[#0f172a] font-mono text-right dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={handleQuickCreate}
                              disabled={quickSaving}
                              className="h-8 px-3 rounded bg-blue-600 hover:bg-blue-500 text-white font-bold whitespace-nowrap disabled:opacity-50"
                            >
                              {quickSaving ? "등록 중" : "등록"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setQuickRowKey(null)}
                              className="h-8 px-3 rounded border border-[#b5a894] bg-[#ebe5d8] text-[#334155] whitespace-nowrap dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                            >
                              취소
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                <div>
                  <button
                    type="button"
                    onClick={addRow}
                    className="h-7 px-2.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-bold text-[11px] inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Plus className="w-3 h-3 shrink-0" />
                    <span>행 추가</span>
                  </button>
                </div>
              </div>

              {errorText && (
                <div className="px-3 py-2 rounded border border-rose-300 bg-rose-50 text-rose-800 font-bold">
                  {errorText}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#b5a894] dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono font-bold whitespace-nowrap">
                  <span>수량 합계 {docTotals.qty.toLocaleString()}</span>
                  <span>공급가액 {formatErpCurrency(docTotals.supply)}</span>
                  <span>부가세 {formatErpCurrency(docTotals.vat)}</span>
                  <span className="text-emerald-800 dark:text-emerald-400">합계 {formatErpCurrency(docTotals.grand)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddPurchaseModal(false)}
                    className="h-8 px-3 bg-[#ebe5d8] hover:bg-[#d0c6b4] text-[#334155] rounded border border-[#b5a894] whitespace-nowrap dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="h-8 px-4 bg-blue-600 hover:bg-blue-500 font-bold text-white rounded whitespace-nowrap disabled:opacity-50"
                  >
                    {submitting ? "입고 처리 중" : "입고 확정"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

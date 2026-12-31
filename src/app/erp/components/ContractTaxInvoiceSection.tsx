"use client";

import React from "react";
import { Plus, Trash2, FileText } from "lucide-react";
import { formatErpInputNumber, toErpInputString, cleanErpNumber, formatErpCurrency } from "@/lib/erpFormat";
import { selectPreferredBizItem } from "@/lib/erpContractTemplate";

export interface TaxInvoiceLineItem {
  month?: string;
  day?: string;
  itemName: string;
  spec?: string;
  qty: number;
  unitCost: number;
  supplyAmount: number;
  vatAmount: number;
  note?: string;
}

export interface BuyerTaxSpec {
  customerBizNo: string;
  customerCeoName: string;
  customerAddress: string;
  customerBizType: string;
  customerBizClass: string;
  customerEmail: string;
  customerEmail2: string;
  taxPurpose: "청구" | "영수";
  taxMemo: string;
  taxItems: TaxInvoiceLineItem[];
}

export function createDefaultTaxSpec(defaultItemName = "", defaultSupply = 0): BuyerTaxSpec {
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const vat = Math.round(defaultSupply * 0.1);
  return {
    customerBizNo: "",
    customerCeoName: "",
    customerAddress: "",
    customerBizType: "",
    customerBizClass: "",
    customerEmail: "",
    customerEmail2: "",
    taxPurpose: "청구",
    taxMemo: defaultItemName,
    taxItems: [
      {
        month: m,
        day: d,
        itemName: defaultItemName,
        spec: "",
        qty: 1,
        unitCost: defaultSupply,
        supplyAmount: defaultSupply,
        vatAmount: vat,
        note: "",
      },
    ],
  };
}

export function extractPartnerTaxSpec(p: any, prev: BuyerTaxSpec): BuyerTaxSpec {
  const addr = [p?.address, p?.addressDetail].filter(Boolean).join(" ");
  const email1 = p?.mainEmail || p?.primaryContact?.email || prev.customerEmail || "";
  const email2 =
    p?.subEmail ||
    (p?.primaryContact?.email && p?.mainEmail && p.primaryContact.email !== p.mainEmail
      ? p.primaryContact.email
      : prev.customerEmail2 || "");

  return {
    ...prev,
    customerBizNo: p?.businessNo || prev.customerBizNo || "",
    customerCeoName: p?.ceoName || prev.customerCeoName || "",
    customerAddress: addr || prev.customerAddress || "",
    customerBizType: p?.bizType || prev.customerBizType || "",
    customerBizClass: selectPreferredBizItem(p?.bizItem || p?.bizClass || prev.customerBizClass || ""),
    customerEmail: email1,
    customerEmail2: email2,
  };
}

interface ContractTaxInvoiceSectionProps {
  spec: BuyerTaxSpec;
  onChange: (next: BuyerTaxSpec) => void;
  onTotalChange?: (totalSupply: number, totalVat: number) => void;
  hideBuyerFields?: boolean;
  domainLabel?: string;
}

export const ContractTaxInvoiceSection: React.FC<ContractTaxInvoiceSectionProps> = ({
  spec,
  onChange,
  onTotalChange,
  hideBuyerFields = false,
  domainLabel = "계약",
}) => {
  const updateField = <K extends keyof BuyerTaxSpec>(key: K, val: BuyerTaxSpec[K]) => {
    onChange({ ...spec, [key]: val });
  };

  const recalcTotals = (items: TaxInvoiceLineItem[]) => {
    const totalSupply = items.reduce((acc, it) => acc + (Number(it.supplyAmount) || 0), 0);
    const totalVat = items.reduce((acc, it) => acc + (Number(it.vatAmount) || 0), 0);
    if (onTotalChange) {
      onTotalChange(totalSupply, totalVat);
    }
  };

  const handleItemChange = (idx: number, field: keyof TaxInvoiceLineItem, rawVal: string) => {
    const nextItems = spec.taxItems.map((item, i) => {
      if (i !== idx) return item;
      const updated = { ...item };

      if (field === "qty") {
        const q = cleanErpNumber(rawVal) || 0;
        updated.qty = q;
        updated.supplyAmount = Math.round(q * (Number(updated.unitCost) || 0));
        updated.vatAmount = Math.round(updated.supplyAmount * 0.1);
      } else if (field === "unitCost") {
        const u = cleanErpNumber(rawVal) || 0;
        updated.unitCost = u;
        updated.supplyAmount = Math.round((Number(updated.qty) || 1) * u);
        updated.vatAmount = Math.round(updated.supplyAmount * 0.1);
      } else if (field === "supplyAmount") {
        const s = cleanErpNumber(rawVal) || 0;
        updated.supplyAmount = s;
        if ((Number(updated.qty) || 1) === 1) {
          updated.unitCost = s;
        }
        updated.vatAmount = Math.round(s * 0.1);
      } else if (field === "vatAmount") {
        updated.vatAmount = cleanErpNumber(rawVal) || 0;
      } else {
        (updated as any)[field] = rawVal;
      }
      return updated;
    });

    onChange({ ...spec, taxItems: nextItems });
    if (field === "qty" || field === "unitCost" || field === "supplyAmount" || field === "vatAmount") {
      recalcTotals(nextItems);
    }
  };

  const handleAddRow = () => {
    const now = new Date();
    const m = spec.taxItems[0]?.month || String(now.getMonth() + 1).padStart(2, "0");
    const d = spec.taxItems[0]?.day || String(now.getDate()).padStart(2, "0");
    const nextItems: TaxInvoiceLineItem[] = [
      ...spec.taxItems,
      {
        month: m,
        day: d,
        itemName: "",
        spec: "",
        qty: 1,
        unitCost: 0,
        supplyAmount: 0,
        vatAmount: 0,
        note: "",
      },
    ];
    onChange({ ...spec, taxItems: nextItems });
  };

  const handleRemoveRow = (idx: number) => {
    if (spec.taxItems.length <= 1) return;
    const nextItems = spec.taxItems.filter((_, i) => i !== idx);
    onChange({ ...spec, taxItems: nextItems });
    recalcTotals(nextItems);
  };

  const totalSupply = spec.taxItems.reduce((acc, it) => acc + (Number(it.supplyAmount) || 0), 0);
  const totalVat = spec.taxItems.reduce((acc, it) => acc + (Number(it.vatAmount) || 0), 0);

  return (
    <div className="flex flex-col gap-2.5 p-3 rounded border border-[#b5a894] bg-[#ebe5d8]/80 text-[#1c1917] text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#b5a894] pb-1.5">
        <div className="flex items-center gap-1.5 font-bold text-[#1e3a8a] whitespace-nowrap">
          <FileText className="w-4 h-4 text-blue-700 shrink-0" />
          <span>전자세금계산서 발행 제원 및 품목 명세 ({domainLabel})</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
          <span className="text-[11px] font-bold text-[#57534e]">영수/청구 구분</span>
          <div className="inline-flex rounded border border-[#b5a894] overflow-hidden bg-[#f4efe4]">
            <button
              type="button"
              onClick={() => updateField("taxPurpose", "청구")}
              className={`px-2.5 py-0.5 text-[11px] font-bold transition ${
                spec.taxPurpose === "청구"
                  ? "bg-blue-700 text-white"
                  : "text-[#57534e] hover:bg-[#e2dbcd]"
              }`}
            >
              청구
            </button>
            <button
              type="button"
              onClick={() => updateField("taxPurpose", "영수")}
              className={`px-2.5 py-0.5 text-[11px] font-bold transition ${
                spec.taxPurpose === "영수"
                  ? "bg-blue-700 text-white"
                  : "text-[#57534e] hover:bg-[#e2dbcd]"
              }`}
            >
              영수
            </button>
          </div>
        </div>
      </div>

      {/* 1. 공급받는자 사업자 제원 */}
      {!hideBuyerFields && (
        <div className="flex flex-col gap-2 bg-[#f4efe4] p-2.5 rounded border border-[#c4b6a0]">
          <div className="text-[11px] font-bold text-[#1e3a8a] flex items-center justify-between">
            <span>공급받는자 세금계산서 제원</span>
            <span className="text-[10px] font-normal text-[#78716c]">고객 선택 시 자동 입력 / 직접 수정 가능</span>
          </div>

          <div className="grid grid-cols-4 gap-2">
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-[#57534e] whitespace-nowrap">등록번호 (사업자번호)</label>
              <input
                type="text"
                value={spec.customerBizNo}
                onChange={(e) => updateField("customerBizNo", e.target.value)}
                placeholder="000-00-00000"
                className="h-7 px-2 rounded border border-[#b5a894] bg-[#ebe5d8] text-[#1c1917] font-mono text-xs"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-[#57534e] whitespace-nowrap">성명 (대표자)</label>
              <input
                type="text"
                value={spec.customerCeoName}
                onChange={(e) => updateField("customerCeoName", e.target.value)}
                placeholder="대표자 성명"
                className="h-7 px-2 rounded border border-[#b5a894] bg-[#ebe5d8] text-[#1c1917] text-xs"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-[#57534e] whitespace-nowrap">업태</label>
              <input
                type="text"
                value={spec.customerBizType}
                onChange={(e) => updateField("customerBizType", e.target.value)}
                placeholder="예: 도매업, 서비스"
                className="h-7 px-2 rounded border border-[#b5a894] bg-[#ebe5d8] text-[#1c1917] text-xs"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-[#57534e] whitespace-nowrap">종목</label>
              <input
                type="text"
                value={spec.customerBizClass}
                onChange={(e) => updateField("customerBizClass", e.target.value)}
                placeholder="예: 소프트웨어 개발, 전자제품"
                className="h-7 px-2 rounded border border-[#b5a894] bg-[#ebe5d8] text-[#1c1917] text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-6 flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-[#57534e] whitespace-nowrap">사업장 주소</label>
              <input
                type="text"
                value={spec.customerAddress}
                onChange={(e) => updateField("customerAddress", e.target.value)}
                placeholder="사업장 소재지 주소"
                className="h-7 px-2 rounded border border-[#b5a894] bg-[#ebe5d8] text-[#1c1917] text-xs"
              />
            </div>
            <div className="col-span-3 flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-[#57534e] whitespace-nowrap">이메일 1 (주 수신)</label>
              <input
                type="email"
                value={spec.customerEmail}
                onChange={(e) => updateField("customerEmail", e.target.value)}
                placeholder="account@company.co.kr"
                className="h-7 px-2 rounded border border-[#b5a894] bg-[#ebe5d8] text-[#1c1917] text-xs"
              />
            </div>
            <div className="col-span-3 flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-[#57534e] whitespace-nowrap">이메일 2 (부 수신)</label>
              <input
                type="email"
                value={spec.customerEmail2}
                onChange={(e) => updateField("customerEmail2", e.target.value)}
                placeholder="보조 이메일 (선택)"
                className="h-7 px-2 rounded border border-[#b5a894] bg-[#ebe5d8] text-[#1c1917] text-xs"
              />
            </div>
          </div>
        </div>
      )}

      {/* 2. 세금계산서 상단 비고 / 대표 품목명 치환식 */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label className="text-[11px] font-bold text-[#57534e] whitespace-nowrap">
            세금계산서 상단 비고 / 대표 품목 치환식
          </label>
          <div className="flex items-center gap-1 flex-wrap">
            <span className="text-[10px] font-semibold text-[#78716c]">치환식 삽입:</span>
            <button
              type="button"
              onClick={() => {
                const rawBase = (spec.taxMemo || "용역료")
                  .replace(/\{yyyy\}년\s*\{mm\}월\s*/gi, "")
                  .replace(/\s*\{yymm\}/gi, "")
                  .replace(/\s*\{yyyy-mm\}/gi, "")
                  .trim() || "용역료";
                const nextVal = `{yyyy}년 {mm}월 ${rawBase}`;
                const nextItems = spec.taxItems.map((it, idx) =>
                  idx === 0 ? { ...it, itemName: nextVal } : it
                );
                onChange({ ...spec, taxMemo: nextVal, taxItems: nextItems });
              }}
              className="px-1.5 py-0.5 rounded border border-blue-400 bg-blue-50 hover:bg-blue-100 text-blue-900 font-mono font-bold text-[10px]"
              title="청구 생성 시 '2026년 10월 ...' 형태로 상단 비고 및 1번째 품목명에 동시 적용"
            >
              + &#123;yyyy&#125;년 &#123;mm&#125;월
            </button>
            <button
              type="button"
              onClick={() =>
                updateField(
                  "taxMemo",
                  spec.taxMemo ? `${spec.taxMemo.replace(/\s*\{yymm\}/gi, "")} {yymm}`.trim() : "용역료 {yymm}"
                )
              }
              className="px-1.5 py-0.5 rounded border border-blue-300 bg-blue-50 hover:bg-blue-100 text-blue-800 font-mono font-bold text-[10px]"
              title="청구 생성 시 연월 4자리(예: 2610)로 자동 치환"
            >
              + &#123;yymm&#125;
            </button>
            <button
              type="button"
              onClick={() =>
                updateField(
                  "taxMemo",
                  spec.taxMemo ? `${spec.taxMemo.replace(/\s*\{yyyy-mm\}/gi, "")} {yyyy-mm}`.trim() : "용역료 {yyyy-mm}"
                )
              }
              className="px-1.5 py-0.5 rounded border border-blue-300 bg-blue-50 hover:bg-blue-100 text-blue-800 font-mono font-bold text-[10px]"
              title="청구 생성 시 연-월(예: 2026-10)로 자동 치환"
            >
              + &#123;yyyy-mm&#125;
            </button>
            <button
              type="button"
              onClick={() => updateField("taxMemo", "{1번째 아이템} 외")}
              className="px-1.5 py-0.5 rounded border border-emerald-400 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-mono font-bold text-[10px]"
              title="1번째 품목명으로 치환 (품목이 1개이면 '외' 자동 제거)"
            >
              &#123;1번째 아이템&#125; 외
            </button>
          </div>
        </div>
        <input
          type="text"
          value={spec.taxMemo}
          onChange={(e) => {
            const nextVal = e.target.value;
            const prevMemo = spec.taxMemo;
            // 1번째 품목명이 이전 상단 비고와 동일하거나 비어있으면 함께 동기화
            const nextItems = spec.taxItems.map((it, idx) =>
              idx === 0 && (!it.itemName || it.itemName === prevMemo)
                ? { ...it, itemName: nextVal }
                : it
            );
            onChange({ ...spec, taxMemo: nextVal, taxItems: nextItems });
          }}
          placeholder="예: {yyyy}년 {mm}월 RPA 유지보수료 / {1번째 아이템} 외 ({}가 없으면 원문 그대로 적용)"
          className="h-7 px-2 rounded border border-[#b5a894] bg-[#f4efe4] text-[#1c1917] text-xs font-semibold"
        />
      </div>

      {/* 3. 다중 품목 명세 테이블 (월/일/품목/규격/수량/단가/공급가액/세액/비고) */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-[#57534e]">
              세금계산서 품목 명세 ({spec.taxItems.length}건)
            </span>
            <span className="text-[10px] text-[#78716c]">
              품목명에 <code className="font-mono font-bold text-blue-800">&#123;yyyy&#125;년 &#123;mm&#125;월</code>,{" "}
              <code className="font-mono font-bold text-blue-800">&#123;yymm&#125;</code> 또는{" "}
              <code className="font-mono font-bold text-emerald-800">&#123;1번째 아이템&#125; 외</code> 입력 시 청구 생성 시점에 자동 치환 (&#123;&#125; 없으면 치환 안 함)
            </span>
          </div>
          <button
            type="button"
            onClick={handleAddRow}
            className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-700 hover:bg-blue-800 text-white inline-flex items-center gap-1 shadow-sm whitespace-nowrap shrink-0"
          >
            <Plus className="w-3 h-3 shrink-0" />
            <span>품목 행 추가</span>
          </button>
        </div>

        <div className="overflow-x-auto border border-[#b5a894] rounded bg-[#f4efe4]">
          <table className="w-full text-xs border-collapse whitespace-nowrap">
            <thead className="bg-[#dcebe8] text-[#1e293b] font-bold border-b border-[#b5a894]">
              <tr>
                <th className="py-1.5 px-1 text-center border-r border-[#b5a894] w-11 min-w-[44px]">월</th>
                <th className="py-1.5 px-1 text-center border-r border-[#b5a894] w-11 min-w-[44px]">일</th>
                <th className="py-1.5 px-2 text-left border-r border-[#b5a894] min-w-[220px]">품목</th>
                <th className="py-1.5 px-1.5 text-center border-r border-[#b5a894] w-36 min-w-[136px]">규격</th>
                <th className="py-1.5 px-1.5 text-right border-r border-[#b5a894] w-14 min-w-[52px]">수량</th>
                <th className="py-1.5 px-1.5 text-right border-r border-[#b5a894] w-24 min-w-[96px]">단가</th>
                <th className="py-1.5 px-1.5 text-right border-r border-[#b5a894] w-24 min-w-[96px]">공급가액</th>
                <th className="py-1.5 px-1.5 text-right border-r border-[#b5a894] w-24 min-w-[88px]">세액</th>
                <th className="py-1.5 px-1.5 text-left border-r border-[#b5a894] min-w-[220px]">비고</th>
                <th className="py-1.5 px-1 text-center w-10 min-w-[36px]">삭제</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d0c6b4]">
              {spec.taxItems.map((it, idx) => (
                <tr key={idx} className="hover:bg-[#ebe5d8]/70">
                  <td className="p-1 align-top border-r border-[#d0c6b4]">
                    <input
                      type="text"
                      maxLength={2}
                      value={it.month || ""}
                      onChange={(e) => handleItemChange(idx, "month", e.target.value)}
                      placeholder="MM"
                      className="w-full h-6 px-1 text-center rounded border border-[#c4b6a0] bg-white font-mono text-[11px]"
                    />
                  </td>
                  <td className="p-1 align-top border-r border-[#d0c6b4]">
                    <input
                      type="text"
                      maxLength={2}
                      value={it.day || ""}
                      onChange={(e) => handleItemChange(idx, "day", e.target.value)}
                      placeholder="DD"
                      className="w-full h-6 px-1 text-center rounded border border-[#c4b6a0] bg-white font-mono text-[11px]"
                    />
                  </td>
                  <td className="p-1 align-top border-r border-[#d0c6b4]">
                    <div className="flex flex-col gap-1">
                      <input
                        type="text"
                        value={it.itemName}
                        title={it.itemName || ""}
                        onChange={(e) => handleItemChange(idx, "itemName", e.target.value)}
                        placeholder="품목명 (예: {yyyy}년 {mm}월 RPA 유지보수료)"
                        className="w-full h-6 px-1.5 rounded border border-[#c4b6a0] bg-white font-semibold text-[11px]"
                      />
                      <div className="flex items-center gap-1 flex-wrap">
                        <button
                          type="button"
                          onClick={() => {
                            const rawBase = (it.itemName || "용역료")
                              .replace(/\{yyyy\}년\s*\{mm\}월\s*/gi, "")
                              .replace(/\s*\{yymm\}/gi, "")
                              .replace(/\s*\{yyyy-mm\}/gi, "")
                              .trim() || "용역료";
                            handleItemChange(idx, "itemName", `{yyyy}년 {mm}월 ${rawBase}`);
                          }}
                          className="h-5 px-1.5 rounded border border-blue-300 bg-blue-50 hover:bg-blue-100 text-blue-900 font-mono font-bold text-[10px] leading-none whitespace-nowrap shrink-0"
                          title="품목명 앞에 {yyyy}년 {mm}월 치환식 적용"
                        >
                          &#123;yyyy&#125;년 &#123;mm&#125;월
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleItemChange(
                              idx,
                              "itemName",
                              it.itemName ? `${it.itemName.replace(/\s*\{yymm\}/gi, "")} {yymm}`.trim() : "용역료 {yymm}"
                            )
                          }
                          className="h-5 px-1.5 rounded border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 font-mono font-bold text-[10px] leading-none whitespace-nowrap shrink-0"
                          title="품목명에 {yymm} 연월 치환식 추가"
                        >
                          &#123;yymm&#125;
                        </button>
                      </div>
                    </div>
                  </td>
                  <td className="p-1 align-top border-r border-[#d0c6b4]">
                    <input
                      type="text"
                      value={it.spec || ""}
                      title={it.spec || ""}
                      onChange={(e) => handleItemChange(idx, "spec", e.target.value)}
                      placeholder="규격(4인)"
                      className="w-full h-6 px-1.5 text-center rounded border border-[#c4b6a0] bg-white text-[11px]"
                    />
                  </td>
                  <td className="p-1 align-top border-r border-[#d0c6b4]">
                    <input
                      type="text"
                      value={toErpInputString(it.qty)}
                      onChange={(e) => handleItemChange(idx, "qty", e.target.value)}
                      className="w-full h-6 px-1 text-right rounded border border-[#c4b6a0] bg-white font-mono text-[11px]"
                    />
                  </td>
                  <td className="p-1 align-top border-r border-[#d0c6b4]">
                    <input
                      type="text"
                      value={toErpInputString(it.unitCost)}
                      onChange={(e) => handleItemChange(idx, "unitCost", e.target.value)}
                      className="w-full h-6 px-1.5 text-right rounded border border-[#c4b6a0] bg-white font-mono text-[11px]"
                    />
                  </td>
                  <td className="p-1 align-top border-r border-[#d0c6b4]">
                    <input
                      type="text"
                      value={toErpInputString(it.supplyAmount)}
                      onChange={(e) => handleItemChange(idx, "supplyAmount", e.target.value)}
                      className="w-full h-6 px-1.5 text-right rounded border border-[#c4b6a0] bg-white font-mono font-bold text-[11px]"
                    />
                  </td>
                  <td className="p-1 align-top border-r border-[#d0c6b4]">
                    <input
                      type="text"
                      value={toErpInputString(it.vatAmount)}
                      onChange={(e) => handleItemChange(idx, "vatAmount", e.target.value)}
                      className="w-full h-6 px-1.5 text-right rounded border border-[#c4b6a0] bg-white font-mono text-[#57534e] text-[11px]"
                    />
                  </td>
                  <td className="p-1 align-top border-r border-[#d0c6b4]">
                    <input
                      type="text"
                      value={it.note || ""}
                      title={it.note || ""}
                      onChange={(e) => handleItemChange(idx, "note", e.target.value)}
                      placeholder="비고"
                      className="w-full h-6 px-1.5 rounded border border-[#c4b6a0] bg-white text-[11px]"
                    />
                  </td>
                  <td className="p-1 align-top text-center">
                    <button
                      type="button"
                      onClick={() => handleRemoveRow(idx)}
                      disabled={spec.taxItems.length <= 1}
                      className="p-1 text-rose-700 hover:bg-rose-100 rounded disabled:opacity-30"
                      title="품목 행 삭제"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 합계 요약 바 */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded bg-[#dcebe8] border border-[#9bc2ba] text-[11px] font-bold text-[#0f172a]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="whitespace-nowrap">
              공급가액 합계: <strong className="font-mono text-blue-900">{formatErpCurrency(totalSupply)}</strong>
            </span>
            <span className="whitespace-nowrap">
              세액 합계: <strong className="font-mono text-[#334155]">{formatErpCurrency(totalVat)}</strong>
            </span>
            <span className="whitespace-nowrap">
              총 합계금액: <strong className="font-mono text-emerald-900">{formatErpCurrency(totalSupply + totalVat)}</strong>
            </span>
          </div>
          <span className="font-mono text-[#334155] whitespace-nowrap shrink-0">이 금액을 ( {spec.taxPurpose} ) 함</span>
        </div>
      </div>
    </div>
  );
};

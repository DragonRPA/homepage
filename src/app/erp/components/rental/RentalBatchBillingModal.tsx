"use client";

import React from "react";
import { DollarSign, RefreshCw, X } from "lucide-react";
import { formatErpCurrency } from "@/lib/erpFormat";

interface BatchItem {
  contractId: number;
  contractNo: string;
  customerName: string;
  siteName: string;
  entityType: string;
  rateBasis: string;
  rentedCount: number;
  supplyAmount: number;
  vatAmount: number;
  totalAmount: number;
  status: "READY" | "REVIEW";
  reason: string;
}

interface BatchResult {
  created: Array<{ contractId: number; contractNo: string; customerName: string; billingNo?: string; totalAmount: number }>;
  failed: Array<{ contractId: number; contractNo: string; customerName: string; error: string }>;
  skippedCount: number;
}

export interface RentalBatchBillingModalProps {
  defaultYearMonth: string;
  onClose: () => void;
  onCreated: () => void | Promise<void>;
}

const BASIS_LABEL: Record<string, string> = {
  MONTHLY: "월단가",
  DAILY_MANUAL: "일단가",
  DAILY_AUTO: "일단가 자동",
};

async function postBatch(payload: Record<string, unknown>) {
  const res = await fetch("/api/erp/rental/billings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  return { ok: res.ok, data };
}

export const RentalBatchBillingModal: React.FC<RentalBatchBillingModalProps> = ({
  defaultYearMonth,
  onClose,
  onCreated,
}) => {
  const [yearMonth, setYearMonth] = React.useState(defaultYearMonth);
  const [items, setItems] = React.useState<BatchItem[]>([]);
  const [existingCount, setExistingCount] = React.useState(0);
  const [checked, setChecked] = React.useState<Set<number>>(new Set());
  const [loading, setLoading] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [errorText, setErrorText] = React.useState("");
  const [result, setResult] = React.useState<BatchResult | null>(null);

  const loadPreview = React.useCallback(async (ym: string) => {
    setLoading(true);
    setErrorText("");
    setResult(null);
    try {
      const { ok, data } = await postBatch({ action: "BATCH_PREVIEW", yearMonth: ym });
      if (!ok || !data.success) throw new Error(data.error || "청구 대상 조회 실패");
      const list: BatchItem[] = data.items || [];
      setItems(list);
      setExistingCount(Number(data.existingCount || 0));
      setChecked(new Set(list.filter((i) => i.status === "READY").map((i) => i.contractId)));
    } catch (err: any) {
      setItems([]);
      setExistingCount(0);
      setChecked(new Set());
      setErrorText(err.message || "청구 대상 조회 실패");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (yearMonth) loadPreview(yearMonth);
  }, [yearMonth, loadPreview]);

  const readyItems = items.filter((i) => i.status === "READY");
  const selected = readyItems.filter((i) => checked.has(i.contractId));
  const totals = selected.reduce(
    (acc, i) => ({
      supply: acc.supply + i.supplyAmount,
      vat: acc.vat + i.vatAmount,
      total: acc.total + i.totalAmount,
    }),
    { supply: 0, vat: 0, total: 0 }
  );

  const toggleAll = () => {
    setChecked(
      selected.length === readyItems.length && readyItems.length > 0
        ? new Set()
        : new Set(readyItems.map((i) => i.contractId))
    );
  };

  const toggleOne = (id: number) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCreate = async () => {
    if (selected.length === 0) {
      setErrorText("청구 생성 대상을 선택해 주십시오.");
      return;
    }
    setCreating(true);
    setErrorText("");
    try {
      const { data } = await postBatch({
        action: "BATCH_CREATE",
        yearMonth,
        contractIds: selected.map((i) => i.contractId),
      });
      if (!data.created && !data.failed) {
        throw new Error(data.error || "청구 일괄 생성 실패");
      }
      setResult({
        created: data.created || [],
        failed: data.failed || [],
        skippedCount: Number(data.skippedCount || 0),
      });
      if ((data.created || []).length > 0) {
        await onCreated();
      }
      await loadPreviewKeepResult(yearMonth);
    } catch (err: any) {
      setErrorText(err.message || "청구 일괄 생성 실패");
    } finally {
      setCreating(false);
    }
  };

  // 생성 후 대상 목록만 갱신하고 결과 패널은 유지
  const loadPreviewKeepResult = async (ym: string) => {
    try {
      const { ok, data } = await postBatch({ action: "BATCH_PREVIEW", yearMonth: ym });
      if (ok && data.success) {
        const list: BatchItem[] = data.items || [];
        setItems(list);
        setExistingCount(Number(data.existingCount || 0));
        setChecked(new Set(list.filter((i) => i.status === "READY").map((i) => i.contractId)));
      }
    } catch {
      /* 목록 갱신 실패는 결과 패널 표시에 영향 없음 */
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="bg-[#f4efe4] border border-[#b5a894] w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded shadow-2xl p-5 text-[#0f172a] dark:bg-slate-900 dark:border-slate-700 dark:text-white">
        <div className="flex items-center justify-between pb-3 border-b border-[#b5a894] dark:border-slate-800">
          <h3 className="font-bold text-sm flex items-center gap-2 whitespace-nowrap">
            <DollarSign className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>월 일괄 청구 생성</span>
          </h3>
          <button type="button" onClick={onClose} className="text-[#78716c] hover:text-[#0f172a] dark:hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-3 text-xs">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-[#334155] dark:text-slate-300 whitespace-nowrap">정산월</label>
            <input
              type="month"
              value={yearMonth}
              onChange={(e) => e.target.value && setYearMonth(e.target.value)}
              className="h-8 px-2 bg-[#ebe5d8] border border-[#b5a894] rounded font-mono dark:bg-slate-800 dark:border-slate-700"
            />
          </div>
          <button
            type="button"
            onClick={() => loadPreview(yearMonth)}
            disabled={loading}
            className="h-8 px-3 rounded border border-[#b5a894] bg-[#ebe5d8] hover:bg-[#d0c6b4] font-bold inline-flex items-center gap-1.5 whitespace-nowrap dark:bg-slate-800 dark:border-slate-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? "animate-spin" : ""}`} />
            <span>조회</span>
          </button>
          <span className="h-8 flex items-center font-mono text-[#57534e] whitespace-nowrap dark:text-slate-400">
            생성 가능 {readyItems.length}건 | 확인 필요 {items.length - readyItems.length}건 | 기존 청구 {existingCount}건
          </span>
        </div>

        {errorText && (
          <div className="mt-3 px-3 py-2 rounded border border-rose-300 bg-rose-50 text-rose-800 text-xs font-bold">
            {errorText}
          </div>
        )}

        <div className="mt-3 border border-[#b5a894] rounded bg-[#ebe5d8]/60 overflow-x-auto dark:border-slate-800 dark:bg-slate-950">
          <table className="w-full text-xs border-collapse whitespace-nowrap">
            <thead className="bg-[#dcebe8] text-[#1e293b] font-bold border-b border-[#b5a894]">
              <tr>
                <th className="py-2 px-2 w-9 text-center">
                  <input
                    type="checkbox"
                    checked={readyItems.length > 0 && selected.length === readyItems.length}
                    onChange={toggleAll}
                    disabled={readyItems.length === 0}
                  />
                </th>
                <th className="py-2 px-2 text-left">계약번호</th>
                <th className="py-2 px-2 text-left">고객사</th>
                <th className="py-2 px-2 text-left">현장</th>
                <th className="py-2 px-2 text-center">과금 기준</th>
                <th className="py-2 px-2 text-right">대여 자산</th>
                <th className="py-2 px-2 text-right">공급가액</th>
                <th className="py-2 px-2 text-right">세액</th>
                <th className="py-2 px-2 text-right">합계금액</th>
                <th className="py-2 px-2 text-left">상태</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d0c6b4] dark:divide-slate-800">
              {items.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-[#78716c]">
                    {loading ? "조회 중" : "청구 대상이 없습니다."}
                  </td>
                </tr>
              )}
              {items.map((it) => (
                <tr key={it.contractId} className={it.status === "REVIEW" ? "bg-amber-50/60 dark:bg-slate-900" : ""}>
                  <td className="py-1.5 px-2 text-center">
                    <input
                      type="checkbox"
                      checked={it.status === "READY" && checked.has(it.contractId)}
                      disabled={it.status !== "READY"}
                      onChange={() => toggleOne(it.contractId)}
                    />
                  </td>
                  <td className="py-1.5 px-2 font-mono">{it.contractNo}</td>
                  <td className="py-1.5 px-2 font-bold">{it.customerName}</td>
                  <td className="py-1.5 px-2 max-w-[160px] truncate" title={it.siteName}>{it.siteName || "-"}</td>
                  <td className="py-1.5 px-2 text-center">{BASIS_LABEL[it.rateBasis] || it.rateBasis}</td>
                  <td className="py-1.5 px-2 text-right font-mono">{it.rentedCount}대</td>
                  <td className="py-1.5 px-2 text-right font-mono">{formatErpCurrency(it.supplyAmount)}</td>
                  <td className="py-1.5 px-2 text-right font-mono">{formatErpCurrency(it.vatAmount)}</td>
                  <td className="py-1.5 px-2 text-right font-mono font-bold">{formatErpCurrency(it.totalAmount)}</td>
                  <td className="py-1.5 px-2">
                    {it.status === "READY" ? (
                      <span className="text-emerald-800 font-bold">생성 가능</span>
                    ) : (
                      <span className="text-amber-800 font-bold">{it.reason}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {result && (
          <div className="mt-3 flex flex-col gap-1.5 text-xs">
            <div className="px-3 py-2 rounded border border-emerald-300 bg-emerald-50 text-emerald-900 font-bold">
              생성 완료 {result.created.length}건
              {result.created.length > 0 &&
                ` (${result.created.map((c) => `${c.customerName} ${c.billingNo || ""}`.trim()).join(", ")})`}
            </div>
            {result.failed.length > 0 && (
              <div className="px-3 py-2 rounded border border-rose-300 bg-rose-50 text-rose-800 font-bold">
                생성 실패 {result.failed.length}건
                <ul className="mt-1 font-normal list-disc pl-4">
                  {result.failed.map((f) => (
                    <li key={f.contractId}>
                      {f.customerName} ({f.contractNo}): {f.error}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="mt-4 pt-3 border-t border-[#b5a894] dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono font-bold whitespace-nowrap">
            <span>선택 {selected.length}건</span>
            <span>공급가액 {formatErpCurrency(totals.supply)}</span>
            <span>세액 {formatErpCurrency(totals.vat)}</span>
            <span className="text-emerald-800 dark:text-emerald-400">합계금액 {formatErpCurrency(totals.total)}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded border border-[#b5a894] bg-[#ebe5d8] hover:bg-[#d0c6b4] text-[#334155] whitespace-nowrap dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300"
            >
              닫기
            </button>
            <button
              type="button"
              onClick={handleCreate}
              disabled={creating || selected.length === 0}
              className="h-8 px-4 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-bold whitespace-nowrap disabled:opacity-50"
            >
              {creating ? "청구 생성 중" : `청구 생성 (${selected.length}건)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  PackagePlus,
  Search,
  RefreshCw,
  CheckCircle2,
  Building2,
  AlertCircle,
  Barcode,
  RotateCcw,
  X,
} from "lucide-react";
import { formatErpNumber, formatErpInputNumber, toErpInputString, cleanErpNumber, sortErpItems } from "@/lib/erpFormat";
import { matchHangulAny } from "@/lib/hangulSearch";
import { type AttachedForkliftOption, formatAttachedOptionsSummary, normalizeAttachedOptions } from "@/lib/forkliftDomain";
import { SortableTh, useErpTableSort } from "./SortableTh";
import { SearchSelectCombobox, SearchSelectOption } from "./SearchSelectCombobox";

interface RentalAssetItem {
  id: number;
  assetNo: string;
  serialNo: string;
  rentalProductId: number;
  modelCode: string;
  modelName: string;
  category: string;
  manufacturer: string;
  standardMonthlyRate: number;
  standardDailyRate: number;
  productSpec: string;
  customSpec: string;
  ownerType: string;
  status: string;
  currentCustomer: string | null;
  currentSite: string | null;
  contractNo: string | null;
  activeContractId: number | null;
  activeContractNo: string | null;
  activeCustomerName: string | null;
  activeSiteName: string | null;
  activeEntityType: string | null;
  activeStartDate: string | null;
  activeEndDate: string | null;
  activeMonthlyRate: number;
  operatingHours?: number;
  attachedOptions?: AttachedForkliftOption[];
}

interface InoutLogItem {
  id: number;
  assetId: number;
  assetNo: string;
  serialNo: string;
  modelName: string;
  manufacturer: string;
  eventType: string;
  eventDate: string;
  customerName: string;
  siteName: string | null;
  memo: string | null;
  createdAt: string;
}

export function InboundRegTab({ currentUser }: { currentUser?: any }) {
  const todayStr = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;
  }, []);

  const [assets, setAssets] = useState<RentalAssetItem[]>([]);
  const [inboundLogs, setInboundLogs] = useState<InoutLogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Inbound Auto-Lookup & Multi-Select State
  const [lookupInput, setLookupInput] = useState("");
  const [selectedAssetIds, setSelectedAssetIds] = useState<number[]>([]);
  const [perAssetHours, setPerAssetHours] = useState<Record<number, string>>({});
  const [inboundDate, setInboundDate] = useState<string>(todayStr);
  const [nextStatus, setNextStatus] = useState<"AVAILABLE" | "REPAIRING">("AVAILABLE");
  const [memo, setMemo] = useState("");

  // Grid View State
  const [activeView, setActiveView] = useState<"RENTED_ASSETS" | "INBOUND_LOGS">("RENTED_ASSETS");
  const [searchKeyword, setSearchKeyword] = useState("");
  const { sortKey, sortDir, handleSort } = useErpTableSort("assetNo", "asc");
  const logsSort = useErpTableSort("eventDate", "desc");

  // Feedback Banner
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const showFeedback = (message: string, type: "success" | "error" = "success") => {
    setFeedback({ type, message });
    if (type === "success") {
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/erp/inout?mode=INBOUND", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "입고 데이터 조회 실패");
      }
      setAssets(data.assets || []);
      setInboundLogs(
        (data.logs || []).filter((l: InoutLogItem) => l.eventType === "INBOUND")
      );
    } catch (err: any) {
      showFeedback(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Currently rented assets
  const rentedAssets = useMemo(() => {
    return assets.filter((a) => a.status === "RENTED");
  }, [assets]);

  // Automatic single lookup match when user types query without explicit checkbox selection
  const matchedByQueryAsset = useMemo(() => {
    const q = lookupInput.trim().toUpperCase();
    if (!q) return null;

    const exactRented = assets.find(
      (a) =>
        a.status === "RENTED" &&
        ((a.assetNo && a.assetNo.toUpperCase() === q) ||
          (a.serialNo && a.serialNo.toUpperCase() === q))
    );
    if (exactRented) return exactRented;

    const exactAny = assets.find(
      (a) =>
        (a.assetNo && a.assetNo.toUpperCase() === q) ||
        (a.serialNo && a.serialNo.toUpperCase() === q)
    );
    if (exactAny) return exactAny;

    if (q.length >= 2) {
      const partialRented = assets.find(
        (a) =>
          a.status === "RENTED" &&
          ((a.assetNo && a.assetNo.toUpperCase().includes(q)) ||
            (a.serialNo && a.serialNo.toUpperCase().includes(q)))
      );
      if (partialRented) return partialRented;

      const partialAny = assets.find(
        (a) =>
          (a.assetNo && a.assetNo.toUpperCase().includes(q)) ||
          (a.serialNo && a.serialNo.toUpperCase().includes(q))
      );
      if (partialAny) return partialAny;
    }

    return null;
  }, [assets, lookupInput]);

  const assetByIdMap = useMemo(() => {
    return new Map<number, RentalAssetItem>(assets.map((a) => [a.id, a]));
  }, [assets]);

  const selectedAssets = useMemo(() => {
    return selectedAssetIds
      .map((id) => assetByIdMap.get(id))
      .filter((a): a is RentalAssetItem => Boolean(a));
  }, [selectedAssetIds, assetByIdMap]);

  const selectedAssetIdSet = useMemo(() => {
    return new Set<number>(selectedAssetIds);
  }, [selectedAssetIds]);

  const effectiveTargetAssets = useMemo(() => {
    if (selectedAssets.length > 0) return selectedAssets;
    if (matchedByQueryAsset) return [matchedByQueryAsset];
    return [] as RentalAssetItem[];
  }, [selectedAssets, matchedByQueryAsset]);

  const singleTargetAsset =
    effectiveTargetAssets.length === 1 ? effectiveTargetAssets[0] : null;

  // Candidate list when typing partial query
  const candidateMatches = useMemo(() => {
    const q = lookupInput.trim();
    if (!q) return [];
    return assets
      .filter((a) =>
        matchHangulAny(
          [
            a.assetNo,
            a.serialNo,
            a.modelName,
            a.activeCustomerName,
            a.currentCustomer,
            a.activeSiteName,
            a.currentSite,
          ],
          q
        )
      )
      .slice(0, 6);
  }, [assets, lookupInput]);

  const rentedAssetComboboxOptions = useMemo<SearchSelectOption[]>(() => {
    const sorted = [...assets].sort((a, b) => {
      if (a.status === "RENTED" && b.status !== "RENTED") return -1;
      if (a.status !== "RENTED" && b.status === "RENTED") return 1;
      return String(a.assetNo || "").localeCompare(String(b.assetNo || ""));
    });
    return sorted.map((a) => {
      const cust = a.activeCustomerName || a.currentCustomer || "";
      const site = a.activeSiteName || a.currentSite || "";
      return {
        value: String(a.id),
        label: `${a.assetNo}${a.modelName ? ` · ${a.modelName}` : ""}`,
        subLabel: [
          cust ? `고객: ${cust}` : null,
          site ? `현장: ${site}` : null,
          `S/N: ${a.serialNo || "-"}`,
        ]
          .filter(Boolean)
          .join(" · "),
        badgeText: a.status === "RENTED" ? "대여중" : a.status,
        badgeColor: a.status === "RENTED" ? "amber" : "slate",
        searchKeywords: [a.assetNo, a.serialNo, a.modelName, a.modelCode, cust, site],
      };
    });
  }, [assets]);

  // Derived auto-filled customer & contract info (single target)
  const autoCustomerName = useMemo(() => {
    if (!singleTargetAsset) return "";
    return (
      singleTargetAsset.activeCustomerName ||
      singleTargetAsset.currentCustomer ||
      "미지정 고객사"
    );
  }, [singleTargetAsset]);

  const autoSiteName = useMemo(() => {
    if (!singleTargetAsset) return "";
    return singleTargetAsset.activeSiteName || singleTargetAsset.currentSite || "-";
  }, [singleTargetAsset]);

  const autoContractNo = useMemo(() => {
    if (!singleTargetAsset) return "";
    return singleTargetAsset.activeContractNo || singleTargetAsset.contractNo || "-";
  }, [singleTargetAsset]);

  const multiTargetSummary = useMemo(() => {
    const customers = Array.from(
      new Set(
        effectiveTargetAssets.map(
          (a) => a.activeCustomerName || a.currentCustomer || "미지정 고객사"
        )
      )
    );
    const totalMonthlyRate = effectiveTargetAssets.reduce(
      (sum, a) => sum + Number(a.activeMonthlyRate || 0),
      0
    );
    const customerLabel =
      customers.length === 0
        ? ""
        : customers.length === 1
        ? customers[0]
        : `${customers[0]} 외 ${customers.length - 1}개사`;
    return {
      count: effectiveTargetAssets.length,
      customers,
      customerLabel,
      totalMonthlyRate,
    };
  }, [effectiveTargetAssets]);

  const addSelectedAsset = (asset: RentalAssetItem, clearSearch = false) => {
    setSelectedAssetIds((prev) => (prev.includes(asset.id) ? prev : [...prev, asset.id]));
    setPerAssetHours((prev) =>
      prev[asset.id] !== undefined
        ? prev
        : {
            ...prev,
            [asset.id]: asset.operatingHours ? toErpInputString(asset.operatingHours) : "",
          }
    );
    if (clearSearch) setLookupInput("");
  };

  const toggleSelectRentedAsset = (asset: RentalAssetItem) => {
    if (selectedAssetIdSet.has(asset.id)) {
      setSelectedAssetIds((prev) => prev.filter((id) => id !== asset.id));
    } else {
      addSelectedAsset(asset, false);
    }
  };

  const clearAllSelections = () => {
    setSelectedAssetIds([]);
    setPerAssetHours({});
    setLookupInput("");
  };

  const updateAssetOperatingHours = (assetId: number, raw: string) => {
    const formatted = formatErpInputNumber(raw);
    setPerAssetHours((prev) => ({ ...prev, [assetId]: formatted }));
  };

  const handleInboundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (effectiveTargetAssets.length === 0 && !lookupInput.trim()) {
      showFeedback("입고할 자산을 1대 이상 선택하거나 자산번호를 입력해 주십시오.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const targetList = effectiveTargetAssets;
      const isDirectQueryFallback = targetList.length === 0 && Boolean(lookupInput.trim());

      const payload = isDirectQueryFallback
        ? {
            action: "INBOUND",
            assetId: null,
            queryKey: lookupInput.trim(),
            inboundDate,
            nextStatus,
            memo: memo.trim(),
            actorName: currentUser?.name || "입고담당자",
          }
        : {
            action: "INBOUND_BATCH",
            items: targetList.map((a) => {
              const rawHr = perAssetHours[a.id];
              return {
                assetId: a.id,
                operatingHours: rawHr && rawHr.trim() ? cleanErpNumber(rawHr) : undefined,
              };
            }),
            inboundDate,
            nextStatus,
            memo: memo.trim(),
            actorName: currentUser?.name || "입고담당자",
          };

      const res = await fetch("/api/erp/inout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "입고 등록 처리 실패");
      }

      if (isDirectQueryFallback) {
        setAssets((prev) =>
          prev.map((a) =>
            a.id === data.assetId || a.assetNo === data.assetNo
              ? {
                  ...a,
                  status: data.nextStatus,
                  currentCustomer: null,
                  currentSite: null,
                  contractNo: null,
                  activeContractId: null,
                  activeContractNo: null,
                  activeCustomerName: null,
                  activeSiteName: null,
                }
              : a
          )
        );
        if (data.createdLog) {
          setInboundLogs((prev) => [data.createdLog, ...prev]);
        }
        showFeedback(
          `[${data.fromCustomer}] 출고 자산(${data.assetNo}) 반납 입고 및 고객 임대계약 차감(-₩${formatErpNumber(
            data.deductedRate || 0
          )}) 완료 (잔여 대여: ${formatErpNumber(data.remainingAssetCount || 0)}대 / 월 ₩${formatErpNumber(
            data.remainingMonthlyRate || 0
          )})`
        );
      } else {
        const processedSet = new Set<number>(data.processedAssetIds || []);
        setAssets((prev) =>
          prev.map((a) =>
            processedSet.has(a.id)
              ? {
                  ...a,
                  status: data.nextStatus,
                  currentCustomer: null,
                  currentSite: null,
                  contractNo: null,
                  activeContractId: null,
                  activeContractNo: null,
                  activeCustomerName: null,
                  activeSiteName: null,
                }
              : a
          )
        );
        if (Array.isArray(data.createdLogs) && data.createdLogs.length > 0) {
          setInboundLogs((prev) => [...data.createdLogs, ...prev]);
        }
        const firstResult = Array.isArray(data.results) ? data.results[0] : null;
        if (data.processedCount === 1 && firstResult) {
          showFeedback(
            `[${firstResult.fromCustomer}] 출고 자산(${firstResult.assetNo}) 반납 입고 및 고객 임대계약 차감(-₩${formatErpNumber(
              firstResult.deductedRate || 0
            )}) 완료 (잔여 대여: ${formatErpNumber(
              firstResult.remainingAssetCount || 0
            )}대 / 월 ₩${formatErpNumber(firstResult.remainingMonthlyRate || 0)})`
          );
        } else {
          const customerNames = Array.from(
            new Set<string>(
              (data.results || []).map((r: any) => String(r.fromCustomer || "미지정 고객사"))
            )
          );
          const customerDesc =
            customerNames.length === 1
              ? customerNames[0]
              : `${customerNames[0] || "고객사"} 외 ${customerNames.length - 1}개사`;
          showFeedback(
            `[${customerDesc}] 총 ${formatErpNumber(
              data.processedCount || 0
            )}대 일괄 입고 등록 및 계약 차감(-₩${formatErpNumber(
              data.totalDeductedRate || 0
            )}) 완료`
          );
        }
      }

      clearAllSelections();
      setMemo("");
      setActiveView("INBOUND_LOGS");
      await fetchData();
    } catch (err: any) {
      showFeedback(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const renderSortHeader = (
    label: string,
    colKey: string,
    align: "left" | "right" | "center" = "left"
  ) => (
    <SortableTh
      label={label}
      colKey={colKey}
      sortKey={sortKey}
      sortDir={sortDir}
      onSort={handleSort}
      align={align}
      className="py-2.5 px-3 hover:bg-[#d0c6b4] dark:hover:bg-slate-800/60"
      iconClassName="w-3.5 h-3.5 text-[#1d4ed8] dark:text-blue-400"
    />
  );

  const renderLogSortHeader = (
    label: string,
    colKey: string,
    align: "left" | "right" | "center" = "left"
  ) => (
    <SortableTh
      label={label}
      colKey={colKey}
      sortKey={logsSort.sortKey}
      sortDir={logsSort.sortDir}
      onSort={logsSort.handleSort}
      align={align}
      className="py-2.5 px-3 hover:bg-[#d0c6b4] dark:hover:bg-slate-800/60"
      iconClassName="w-3.5 h-3.5 text-[#1d4ed8] dark:text-blue-400"
    />
  );

  const sortedRentedAssets = useMemo(() => {
    const list = rentedAssets.filter((a) => {
      if (!searchKeyword.trim()) return true;
      return matchHangulAny(
        [
          a.assetNo,
          a.serialNo,
          a.modelName,
          a.activeCustomerName,
          a.currentCustomer,
          a.activeSiteName,
          a.currentSite,
        ],
        searchKeyword
      );
    });
    return sortErpItems(list, sortKey, sortDir);
  }, [rentedAssets, searchKeyword, sortKey, sortDir]);

  const sortedInboundLogs = useMemo(() => {
    const list = inboundLogs.filter((l) => {
      if (!searchKeyword.trim()) return true;
      return matchHangulAny(
        [l.assetNo, l.serialNo, l.customerName, l.modelName, l.siteName],
        searchKeyword
      );
    });
    return sortErpItems(list, logsSort.sortKey, logsSort.sortDir);
  }, [inboundLogs, searchKeyword, logsSort.sortKey, logsSort.sortDir]);

  const allFilteredSelected =
    sortedRentedAssets.length > 0 &&
    sortedRentedAssets.every((a) => selectedAssetIdSet.has(a.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const removeSet = new Set(sortedRentedAssets.map((a) => a.id));
      setSelectedAssetIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      const addIds: number[] = [];
      const hoursPatch: Record<number, string> = {};
      for (const a of sortedRentedAssets) {
        if (!selectedAssetIdSet.has(a.id)) {
          addIds.push(a.id);
          if (perAssetHours[a.id] === undefined) {
            hoursPatch[a.id] = a.operatingHours ? toErpInputString(a.operatingHours) : "";
          }
        }
      }
      setSelectedAssetIds((prev) => [...prev, ...addIds]);
      if (Object.keys(hoursPatch).length > 0) {
        setPerAssetHours((prev) => ({ ...prev, ...hoursPatch }));
      }
    }
  };

  return (
    <div className="space-y-4 font-sans text-[#0f172a] dark:text-slate-100">
      {/* Feedback Alert */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-lg border flex items-center justify-between text-xs font-bold ${
            feedback.type === "success"
              ? "bg-[#ecfdf5] border-[#047857] text-[#065f46]"
              : "bg-[#fef2f2] border-[#dc2626] text-[#b91c1c]"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-[#dc2626] shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="text-[11px] underline ml-4 whitespace-nowrap"
          >
            닫기
          </button>
        </div>
      )}

      {/* Top Z-Pattern Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#e2dbcd] border border-[#b5a894] rounded-xl p-3.5 dark:bg-slate-900/60 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <PackagePlus className="w-5 h-5 text-[#047857] dark:text-emerald-400 shrink-0" />
            <span className="text-sm font-bold text-[#0f172a] dark:text-white whitespace-nowrap">렌탈자산 입고등록</span>
          </div>
          <div className="h-4 w-px bg-[#b5a894] dark:bg-slate-800" />
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#475569] dark:text-slate-400 whitespace-nowrap">현재 대여중(입고대상)</span>
            <span className="px-2 py-0.5 rounded bg-[#dbeafe] text-[#1e40af] border border-[#bfdbfe] font-mono font-bold dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30">
              {formatErpNumber(rentedAssets.length)}대
            </span>
            <span className="text-[#475569] dark:text-slate-400 whitespace-nowrap ml-2">누적 입고이력</span>
            <span className="px-2 py-0.5 rounded bg-[#ecfdf5] text-[#065f46] border border-[#a7f3d0] font-mono font-bold dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30">
              {formatErpNumber(inboundLogs.length)}건
            </span>
          </div>
        </div>

        <button
          onClick={fetchData}
          disabled={loading}
          className="px-3 py-1.5 bg-[#dcd4c4] hover:bg-[#d0c6b4] text-[#0f172a] rounded border border-[#b5a894] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>새로고침</span>
        </button>
      </div>

      {/* Main Content: Left Inbound Auto-Lookup & Form (5 cols) + Right Rented Assets / Inbound Logs (7 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Inbound Auto-Lookup & Registration Form */}
        <form
          onSubmit={handleInboundSubmit}
          className="lg:col-span-5 bg-[#f4efe4] border border-[#b5a894] rounded-xl p-4 space-y-4 shadow-xs dark:bg-slate-900/70 dark:border-slate-800"
        >
          <div className="flex items-center justify-between pb-2.5 border-b border-[#b5a894] dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Barcode className="w-4 h-4 text-[#047857] dark:text-emerald-400" />
              <h3 className="text-xs font-bold text-[#0f172a] dark:text-white whitespace-nowrap">
                자산번호 / 제조번호 기반 입고 조회
              </h3>
            </div>
            <span className="text-[11px] px-2 py-0.5 rounded bg-[#ecfdf5] text-[#065f46] border border-[#a7f3d0] font-semibold whitespace-nowrap dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20">
              {effectiveTargetAssets.length > 0
                ? `선택 ${effectiveTargetAssets.length}대`
                : "출고처 자동 매칭"}
            </span>
          </div>

          {/* 1. 자산번호·제조번호·고객사 검색 및 선택 추가 */}
          <div className="flex flex-col gap-1.5">
            <SearchSelectCombobox
              label="자산번호 또는 제조번호(S/N)"
              required={effectiveTargetAssets.length === 0}
              size="md"
              allowFreeText
              clearable
              showChosungBar
              options={rentedAssetComboboxOptions}
              value=""
              freeTextValue={lookupInput}
              onFreeTextChange={(val) => {
                setLookupInput(val);
              }}
              onChange={(idVal) => {
                if (!idVal) {
                  setLookupInput("");
                  return;
                }
                const found = assets.find((a) => String(a.id) === idVal);
                if (found) addSelectedAsset(found, true);
              }}
              placeholder="자산번호·제조번호·고객사명 검색 후 선택 추가"
            />

            {/* Quick Candidate Chips if matches */}
            {candidateMatches.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {candidateMatches.map((cand) => {
                  const isAdded = selectedAssetIdSet.has(cand.id);
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => addSelectedAsset(cand, true)}
                      className={`px-2 py-1 rounded text-[11px] font-mono border transition whitespace-nowrap ${
                        isAdded
                          ? "bg-[#1d4ed8] text-white border-[#1d4ed8]"
                          : "bg-[#ebe5d8] text-[#0f172a] border-[#b5a894] hover:bg-[#ede6d6] dark:bg-slate-950 dark:text-slate-300 dark:border-slate-800 dark:hover:border-slate-600"
                      }`}
                    >
                      {isAdded ? "✓ " : "+ "}
                      {cand.assetNo} ({cand.serialNo || "S/N없음"}) -{" "}
                      {cand.activeCustomerName || cand.currentCustomer || "보관중"}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. 선택 자산 정보 (단건 상세 / 다중 목록) */}
          {effectiveTargetAssets.length <= 1 ? (
            <div
              className={`p-3.5 rounded-xl border transition space-y-3 ${
                singleTargetAsset
                  ? "bg-[#ebe5d8] border-[#047857] dark:bg-slate-950/90 dark:border-emerald-500/50"
                  : "bg-[#ebe5d8] border-[#b5a894] dark:bg-slate-950/40 dark:border-slate-800"
              }`}
            >
              <div className="flex items-center justify-between border-b border-[#b5a894] dark:border-slate-800 pb-2">
                <div className="flex items-center gap-1.5">
                  <Building2
                    className={`w-4 h-4 ${
                      singleTargetAsset
                        ? "text-[#047857] dark:text-emerald-400"
                        : "text-[#475569] dark:text-slate-500"
                    }`}
                  />
                  <span className="text-xs font-bold text-[#0f172a] dark:text-slate-200 whitespace-nowrap">
                    출고 고객사 및 계약 정보
                  </span>
                </div>
                {singleTargetAsset && (
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap ${
                        singleTargetAsset.status === "RENTED"
                          ? "bg-[#dbeafe] text-[#1e40af] border border-[#bfdbfe] dark:bg-blue-500/20 dark:text-blue-400 dark:border-blue-500/30"
                          : "bg-[#fef3c7] text-[#92400e] border border-[#fde68a] dark:bg-amber-500/20 dark:text-amber-400 dark:border-amber-500/30"
                      }`}
                    >
                      현재상태:{" "}
                      {singleTargetAsset.status === "RENTED"
                        ? "대여중(출고상태)"
                        : singleTargetAsset.status}
                    </span>
                    {selectedAssetIdSet.has(singleTargetAsset.id) && (
                      <button
                        type="button"
                        onClick={clearAllSelections}
                        className="px-1.5 py-0.5 rounded border border-[#b5a894] bg-[#f4efe4] hover:bg-[#e2dbcd] text-[10px] font-semibold text-[#334155] whitespace-nowrap"
                      >
                        해제
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-semibold text-[#475569] dark:text-slate-400 whitespace-nowrap">
                    입고 고객사
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={singleTargetAsset ? autoCustomerName : ""}
                    placeholder="자산 선택 시 자동 채움"
                    className="w-full px-3 py-2 bg-[#f4efe4] border border-[#b5a894] rounded-lg text-xs font-bold text-[#047857] dark:bg-slate-900 dark:border-slate-800 dark:text-emerald-400 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-semibold text-[#475569] dark:text-slate-400 whitespace-nowrap">
                    회수 현장명
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={singleTargetAsset ? autoSiteName : ""}
                    placeholder="-"
                    className="w-full px-3 py-2 bg-[#f4efe4] border border-[#b5a894] rounded-lg text-xs text-[#0f172a] dark:bg-slate-900 dark:border-slate-800 dark:text-slate-200 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-semibold text-[#475569] dark:text-slate-400 whitespace-nowrap">
                    자산번호 / 제조번호(S/N)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={
                      singleTargetAsset
                        ? `${singleTargetAsset.assetNo} / ${singleTargetAsset.serialNo || "-"}`
                        : ""
                    }
                    placeholder="-"
                    className="w-full px-3 py-2 bg-[#f4efe4] border border-[#b5a894] rounded-lg text-xs font-mono text-[#1d4ed8] dark:bg-slate-900 dark:border-slate-800 dark:text-blue-400 font-bold focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-semibold text-[#475569] dark:text-slate-400 whitespace-nowrap">
                    기종 모델명 / 제조사
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={
                      singleTargetAsset
                        ? `${singleTargetAsset.modelName || "-"} (${singleTargetAsset.manufacturer || "-"})`
                        : ""
                    }
                    placeholder="-"
                    className="w-full px-3 py-2 bg-[#f4efe4] border border-[#b5a894] rounded-lg text-xs text-[#0f172a] dark:bg-slate-900 dark:border-slate-800 dark:text-slate-200 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-semibold text-[#475569] dark:text-slate-400 whitespace-nowrap">
                    출고(청구시작)일 / 계약번호
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={
                      singleTargetAsset
                        ? `${singleTargetAsset.activeStartDate || "-"} (${autoContractNo})`
                        : ""
                    }
                    placeholder="-"
                    className="w-full px-3 py-2 bg-[#f4efe4] border border-[#b5a894] rounded-lg text-xs font-mono text-[#334155] dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-semibold text-[#475569] dark:text-slate-400 whitespace-nowrap">
                    적용 월 단가
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={
                      singleTargetAsset
                        ? `₩${formatErpNumber(singleTargetAsset.activeMonthlyRate)}`
                        : ""
                    }
                    placeholder="-"
                    className="w-full px-3 py-2 bg-[#f4efe4] border border-[#b5a894] rounded-lg text-xs font-mono font-bold text-[#0f172a] dark:bg-slate-900 dark:border-slate-800 dark:text-slate-200 text-right focus:outline-none"
                  />
                </div>
              </div>

              {singleTargetAsset && (
                <div className="pt-2 border-t border-[#b5a894]/70 dark:border-slate-800 flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#475569] dark:text-slate-400">
                      부착옵션 회수 확인
                    </span>
                    <span className="font-mono text-[#57534e] dark:text-slate-400">
                      기존 가동시간: {formatErpNumber(singleTargetAsset.operatingHours || 0)} hr
                    </span>
                  </div>
                  {normalizeAttachedOptions(singleTargetAsset.attachedOptions).length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {normalizeAttachedOptions(singleTargetAsset.attachedOptions).map(
                        (opt, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] font-semibold"
                          >
                            {opt.optionName} ×{opt.qty}
                          </span>
                        )
                      )}
                    </div>
                  ) : (
                    <span className="text-[11px] text-[#78716c] dark:text-slate-500">
                      등록된 부착옵션 없음
                    </span>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="p-3.5 rounded-xl border border-[#047857] bg-[#ebe5d8] dark:bg-slate-950/90 dark:border-emerald-500/50 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#b5a894] dark:border-slate-800 pb-2">
                <div className="flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-[#047857] dark:text-emerald-400 shrink-0" />
                  <span className="text-xs font-bold text-[#0f172a] dark:text-slate-200 whitespace-nowrap">
                    다중 입고 대상 ({formatErpNumber(multiTargetSummary.count)}대)
                  </span>
                  <span className="text-[11px] font-semibold text-[#047857] dark:text-emerald-400 whitespace-nowrap">
                    · {multiTargetSummary.customerLabel}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-[#1d4ed8] dark:text-blue-400 whitespace-nowrap">
                    합계 ₩{formatErpNumber(multiTargetSummary.totalMonthlyRate)}
                  </span>
                  <button
                    type="button"
                    onClick={clearAllSelections}
                    className="px-2 py-0.5 rounded border border-[#b5a894] bg-[#f4efe4] hover:bg-[#e2dbcd] text-[11px] font-semibold text-[#334155] whitespace-nowrap"
                  >
                    전체 해제
                  </button>
                </div>
              </div>

              <div className="max-h-[240px] overflow-y-auto border border-[#b5a894] rounded-lg bg-[#f4efe4] divide-y divide-[#c4b6a0] dark:bg-slate-900 dark:border-slate-800 dark:divide-slate-800">
                {effectiveTargetAssets.map((item) => {
                  const cust = item.activeCustomerName || item.currentCustomer || "-";
                  const opts = normalizeAttachedOptions(item.attachedOptions);
                  return (
                    <div
                      key={item.id}
                      className="px-2.5 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          <span className="font-mono font-bold text-[#1d4ed8] dark:text-blue-400">
                            {item.assetNo}
                          </span>
                          <span className="font-bold text-[#047857] dark:text-emerald-400 truncate max-w-[140px]">
                            {cust}
                          </span>
                          {opts.length > 0 && (
                            <span
                              className="px-1 py-0 rounded bg-amber-500/15 border border-amber-500/30 text-amber-800 text-[10px] font-bold"
                              title={formatAttachedOptionsSummary(item.attachedOptions)}
                            >
                              옵션 {opts.length}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#475569] dark:text-slate-400 truncate">
                          {item.modelName || "-"} · ₩{formatErpNumber(item.activeMonthlyRate)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="flex flex-col gap-0.5">
                          <span className="text-[10px] text-[#475569] dark:text-slate-400 whitespace-nowrap">
                            가동시간(hr)
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={perAssetHours[item.id] ?? ""}
                            onChange={(e) =>
                              updateAssetOperatingHours(item.id, e.target.value)
                            }
                            placeholder={
                              item.operatingHours ? formatErpNumber(item.operatingHours) : "0"
                            }
                            className="w-20 px-2 py-1 bg-white border border-[#b5a894] rounded text-[11px] font-mono font-bold text-right text-[#0f172a] focus:outline-none focus:border-[#1d4ed8] dark:bg-slate-950 dark:border-slate-700 dark:text-white"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleSelectRentedAsset(item)}
                          className="p-1 text-[#475569] hover:text-[#dc2626] rounded hover:bg-[#ebe5d8] dark:hover:bg-slate-800"
                          title="선택 제외"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. 입고 일자 & 입고 후 상태 (& 단건 시 반납 가동시간 입력) */}
          <div
            className={`grid grid-cols-1 gap-2.5 ${
              effectiveTargetAssets.length <= 1 ? "sm:grid-cols-3" : "sm:grid-cols-2"
            }`}
          >
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 whitespace-nowrap">
                입고 일자 (청구 마감일) *
              </label>
              <input
                type="date"
                required
                value={inboundDate}
                onChange={(e) => setInboundDate(e.target.value)}
                className="w-full px-3 py-2 bg-[#ebe5d8] border border-[#b5a894] rounded-lg text-xs text-[#0f172a] font-mono focus:outline-none focus:border-[#1d4ed8] dark:bg-slate-950 dark:border-slate-700 dark:text-white"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 whitespace-nowrap">
                입고 후 자산 상태 *
              </label>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as "AVAILABLE" | "REPAIRING")}
                className="w-full px-3 py-2 bg-[#ebe5d8] border border-[#b5a894] rounded-lg text-xs text-[#0f172a] focus:outline-none focus:border-[#1d4ed8] dark:bg-slate-950 dark:border-slate-700 dark:text-white"
              >
                <option value="AVAILABLE">임대가능 (재출고 가능)</option>
                <option value="REPAIRING">정비/수리중 (점검 필요)</option>
              </select>
            </div>

            {effectiveTargetAssets.length <= 1 && (
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 whitespace-nowrap">
                  반납 가동시간 (hr)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={singleTargetAsset ? perAssetHours[singleTargetAsset.id] ?? "" : ""}
                  disabled={!singleTargetAsset}
                  onChange={(e) => {
                    if (!singleTargetAsset) return;
                    updateAssetOperatingHours(singleTargetAsset.id, e.target.value);
                  }}
                  placeholder={
                    singleTargetAsset?.operatingHours
                      ? formatErpNumber(singleTargetAsset.operatingHours)
                      : "예: 1,250"
                  }
                  className="w-full px-3 py-2 bg-[#ebe5d8] border border-[#b5a894] rounded-lg text-xs text-[#0f172a] font-mono font-bold text-right focus:outline-none focus:border-[#1d4ed8] disabled:opacity-60 dark:bg-slate-950 dark:border-slate-700 dark:text-white"
                />
              </div>
            )}
          </div>

          {/* 입고 비고 */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 whitespace-nowrap">
              입고 검수 메모
            </label>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="장비 외관 상태 또는 특이사항 기록"
              className="w-full px-3 py-2 bg-[#ebe5d8] border border-[#b5a894] rounded-lg text-xs text-[#0f172a] focus:outline-none focus:border-[#1d4ed8] dark:bg-slate-950 dark:border-slate-700 dark:text-white"
            />
          </div>

          {/* Terminal Action Button */}
          <div className="pt-1 flex justify-end">
            <button
              type="submit"
              disabled={submitting || (effectiveTargetAssets.length === 0 && !lookupInput.trim())}
              className="w-full py-2.5 px-4 bg-[#047857] hover:bg-[#065f46] disabled:opacity-40 text-white font-bold text-xs rounded-lg shadow-xs flex items-center justify-center gap-2 transition whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>
                {submitting
                  ? "입고 처리중..."
                  : singleTargetAsset
                  ? `[${autoCustomerName}] 자산(${singleTargetAsset.assetNo}) 입고 등록 실행`
                  : effectiveTargetAssets.length > 1
                  ? `선택 자산 ${formatErpNumber(
                      multiTargetSummary.count
                    )}대 일괄 입고 등록 실행 (월 ₩${formatErpNumber(
                      multiTargetSummary.totalMonthlyRate
                    )} 차감)`
                  : lookupInput.trim()
                  ? `[${lookupInput.trim()}] 입고 등록 실행`
                  : "입고할 자산을 선택하십시오"}
              </span>
            </button>
          </div>
        </form>

        {/* Right: Currently Rented Assets Grid & Inbound History Grid */}
        <div className="lg:col-span-7 bg-[#ebe5d8] border border-[#b5a894] rounded-xl overflow-hidden shadow-xs dark:bg-slate-900/70 dark:border-slate-800">
          <div className="p-3 bg-[#e2dbcd] border-b border-[#b5a894] flex flex-wrap items-center justify-between gap-2 dark:bg-slate-900 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveView("RENTED_ASSETS")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                  activeView === "RENTED_ASSETS"
                    ? "bg-[#1d4ed8] text-white shadow-xs"
                    : "bg-[#dcd4c4] text-[#334155] hover:bg-[#d0c6b4] border border-[#b5a894] dark:bg-slate-800 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                현재 대여중 자산 ({formatErpNumber(rentedAssets.length)}대)
              </button>
              <button
                type="button"
                onClick={() => setActiveView("INBOUND_LOGS")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                  activeView === "INBOUND_LOGS"
                    ? "bg-[#1d4ed8] text-white shadow-xs"
                    : "bg-[#dcd4c4] text-[#334155] hover:bg-[#d0c6b4] border border-[#b5a894] dark:bg-slate-800 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                입고 완료 이력 ({formatErpNumber(inboundLogs.length)}건)
              </button>
              {selectedAssetIds.length > 0 && (
                <div className="flex items-center gap-1 ml-1">
                  <span className="px-2 py-1 rounded bg-[#dbeafe] text-[#1e40af] border border-[#bfdbfe] text-[11px] font-bold whitespace-nowrap">
                    선택 {selectedAssetIds.length}대
                  </span>
                  <button
                    type="button"
                    onClick={clearAllSelections}
                    className="px-2 py-1 rounded bg-[#f4efe4] hover:bg-[#e2dbcd] border border-[#b5a894] text-[11px] font-semibold text-[#334155] whitespace-nowrap"
                  >
                    선택 해제
                  </button>
                </div>
              )}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#475569] dark:text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="자산번호 / S/N / 고객사 검색"
                className="pl-8 pr-3 py-1 bg-[#f4efe4] border border-[#b5a894] rounded-lg text-xs text-[#0f172a] focus:outline-none focus:border-[#1d4ed8] w-52 dark:bg-slate-950 dark:border-slate-700 dark:text-white"
              />
            </div>
          </div>

          <div className="overflow-x-auto max-h-[540px]">
            {activeView === "RENTED_ASSETS" ? (
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-[#e2dbcd] text-[#0f172a] border-b border-[#b5a894] sticky top-0 z-10 dark:bg-slate-950 dark:text-slate-400 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3 whitespace-nowrap">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          onChange={toggleSelectAllFiltered}
                          disabled={sortedRentedAssets.length === 0}
                          className="w-3.5 h-3.5 accent-[#047857] rounded cursor-pointer"
                          title="현재 목록 전체 선택/해제"
                        />
                        <span>입고 선택</span>
                      </label>
                    </th>
                    {renderSortHeader("자산번호", "assetNo")}
                    {renderSortHeader("제조번호(S/N)", "serialNo")}
                    {renderSortHeader("현재 출고 고객사", "activeCustomerName")}
                    {renderSortHeader("현장명", "activeSiteName")}
                    {renderSortHeader("기종 모델명", "modelName")}
                    {renderSortHeader("출고(청구시작)일", "activeStartDate", "center")}
                    {renderSortHeader("월 단가", "activeMonthlyRate", "right")}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#c4b6a0] dark:divide-slate-800/70">
                  {sortedRentedAssets.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-[#475569] dark:text-slate-500">
                        현재 대여중(출고 상태)인 자산이 없습니다.
                      </td>
                    </tr>
                  ) : (
                    sortedRentedAssets.map((a) => {
                      const isSelected =
                        selectedAssetIdSet.has(a.id) ||
                        (selectedAssets.length === 0 && matchedByQueryAsset?.id === a.id);
                      const cust = a.activeCustomerName || a.currentCustomer || "-";
                      const site = a.activeSiteName || a.currentSite || "-";
                      return (
                        <tr
                          key={a.id}
                          onClick={() => toggleSelectRentedAsset(a)}
                          className={`cursor-pointer transition ${
                            isSelected ? "bg-[#dbeafe] dark:bg-emerald-950/40" : "hover:bg-[#f4efe4] dark:hover:bg-slate-800/40"
                          }`}
                        >
                          <td className="py-2 px-3 whitespace-nowrap">
                            <label
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1.5 cursor-pointer select-none"
                            >
                              <input
                                type="checkbox"
                                checked={selectedAssetIdSet.has(a.id)}
                                onChange={() => toggleSelectRentedAsset(a)}
                                className="w-3.5 h-3.5 accent-[#047857] rounded cursor-pointer"
                              />
                              <span
                                className={`text-[11px] font-bold ${
                                  selectedAssetIdSet.has(a.id)
                                    ? "text-[#047857] dark:text-emerald-400"
                                    : "text-[#475569] dark:text-slate-400"
                                }`}
                              >
                                {selectedAssetIdSet.has(a.id) ? "선택됨" : "선택"}
                              </span>
                            </label>
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-[#1d4ed8] dark:text-blue-400 whitespace-nowrap">
                            {a.assetNo}
                          </td>
                          <td className="py-2 px-3 font-mono text-[#0f172a] dark:text-slate-200 whitespace-nowrap">
                            {a.serialNo || "-"}
                          </td>
                          <td className="py-2 px-3 font-bold text-[#047857] dark:text-emerald-400 whitespace-nowrap">
                            {cust}
                          </td>
                          <td className="py-2 px-3 text-[#334155] dark:text-slate-300 whitespace-nowrap">{site}</td>
                          <td className="py-2 px-3 text-[#0f172a] dark:text-white whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <span>{a.modelName || "-"}</span>
                              {normalizeAttachedOptions(a.attachedOptions).length > 0 && (
                                <span
                                  className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[10px] font-bold"
                                  title={formatAttachedOptionsSummary(a.attachedOptions)}
                                >
                                  옵션 {normalizeAttachedOptions(a.attachedOptions).length}종
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-3 font-mono text-center text-[#334155] dark:text-slate-300 whitespace-nowrap">
                            {a.activeStartDate || "-"}
                          </td>
                          <td className="py-2 px-3 font-mono text-right text-[#0f172a] dark:text-slate-200 whitespace-nowrap">
                            ₩{formatErpNumber(a.activeMonthlyRate)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-[#e2dbcd] text-[#0f172a] border-b border-[#b5a894] sticky top-0 z-10 dark:bg-slate-950 dark:text-slate-400 dark:border-slate-800">
                  <tr>
                    {renderLogSortHeader("입고일자", "eventDate", "center")}
                    {renderLogSortHeader("자산번호", "assetNo")}
                    {renderLogSortHeader("제조번호(S/N)", "serialNo")}
                    {renderLogSortHeader("기종 모델명", "modelName")}
                    {renderLogSortHeader("입고 고객사(회수처)", "customerName")}
                    {renderLogSortHeader("현장명", "siteName")}
                    {renderLogSortHeader("비고", "memo")}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#c4b6a0] dark:divide-slate-800/70">
                  {sortedInboundLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-[#475569] dark:text-slate-500">
                        입고 등록 이력이 없습니다.
                      </td>
                    </tr>
                  ) : (
                    sortedInboundLogs.map((l) => (
                      <tr key={l.id} className="hover:bg-[#f4efe4] dark:hover:bg-slate-800/40 transition">
                        <td className="py-2.5 px-3 font-mono text-center text-[#475569] dark:text-slate-300 whitespace-nowrap">
                          {l.eventDate}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-[#1d4ed8] dark:text-blue-400 whitespace-nowrap">
                          {l.assetNo}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#475569] dark:text-slate-300 whitespace-nowrap">
                          {l.serialNo || "-"}
                        </td>
                        <td className="py-2.5 px-3 text-[#0f172a] dark:text-white whitespace-nowrap">
                          {l.modelName || "-"}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-[#047857] dark:text-emerald-400 whitespace-nowrap">
                          {l.customerName || "-"}
                        </td>
                        <td className="py-2.5 px-3 text-[#334155] dark:text-slate-300 whitespace-nowrap">
                          {l.siteName || "-"}
                        </td>
                        <td className="py-2.5 px-3 text-[#475569] dark:text-slate-400 whitespace-nowrap">
                          {l.memo || "-"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

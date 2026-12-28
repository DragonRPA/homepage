"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpCircle,
  Building2,
  CheckCircle2,
  Download,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { exportHrRowsToXlsx, hrApiFetch } from "@/lib/hrClientApi";
import { getKstTodayYmd } from "@/lib/hrStandaloneDomain";
import { HR_COMPANY_TYPE_LABELS } from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";
import type { HrDesktopViewProps } from "./DesktopAttendanceLedgerView";

interface PromotionDraftRow {
  key: string;
  employeeId: number;
  newPositionName: string;
  note: string;
}

interface TransferDraftRow {
  key: string;
  employeeId: number;
  newCompanyId: number;
  newDepartmentId: number;
  note: string;
}

interface MovementHistoryRow {
  id: number;
  employeeId: number;
  employeeNo: string;
  employeeName: string;
  movementType: "PROMOTION" | "TRANSFER";
  effectiveDate: string;
  prevCompanyName: string;
  newCompanyName: string;
  prevDepartmentName: string;
  newDepartmentName: string;
  prevPositionName: string;
  newPositionName: string;
  note: string;
  actorName: string;
  createdAt: string;
}

const POSITION_SUGGESTIONS = [
  "사원",
  "주임",
  "대리",
  "과장",
  "차장",
  "부장",
  "이사",
  "상무이사",
  "전무이사",
  "대표이사",
];

function makeRowKey(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function formatKstShort(iso: string): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "-";
  return new Date(d.getTime() + 9 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16)
    .replace("T", " ");
}

export function DesktopPersonnelMovementPanel({
  data,
  onRefresh,
  onError,
  onNotify,
}: HrDesktopViewProps) {
  const isManagerOrAdmin =
    data.user.roleCode === "ADMIN" || data.user.roleCode === "MANAGER";

  const activeEmployees = useMemo(
    () =>
      data.directory
        .filter((e) => e.employmentStatus !== "RESIGNED")
        .sort((a, b) => a.name.localeCompare(b.name, "ko")),
    [data.directory]
  );

  const empById = useMemo(
    () => new Map(activeEmployees.map((e) => [e.id, e])),
    [activeEmployees]
  );

  const deptsByCompanyId = useMemo(() => {
    const map = new Map<number, typeof data.departments>();
    for (const d of data.departments) {
      const cid = d.companyId ?? 0;
      const list = map.get(cid) ?? [];
      list.push(d);
      map.set(cid, list);
    }
    return map;
  }, [data.departments]);

  // 좌측: 승진인사 상태
  const [promoDate, setPromoDate] = useState<string>(() => getKstTodayYmd());
  const [promoRows, setPromoRows] = useState<PromotionDraftRow[]>(() => [
    { key: makeRowKey("promo"), employeeId: 0, newPositionName: "", note: "" },
  ]);
  const [promoBusy, setPromoBusy] = useState(false);

  // 우측: 부서전보 상태
  const [transferDate, setTransferDate] = useState<string>(() => getKstTodayYmd());
  const [transferRows, setTransferRows] = useState<TransferDraftRow[]>(() => [
    {
      key: makeRowKey("tr"),
      employeeId: 0,
      newCompanyId: data.companies[0]?.id ?? 0,
      newDepartmentId: 0,
      note: "",
    },
  ]);
  const [transferBusy, setTransferBusy] = useState(false);

  // 임직원 조회·선택 모달 상태
  const [pickerState, setPickerState] = useState<{
    open: boolean;
    target: "PROMO" | "TRANSFER";
    mode: "SINGLE" | "MULTI";
    rowKey: string | null;
  }>({
    open: false,
    target: "PROMO",
    mode: "MULTI",
    rowKey: null,
  });
  const [pickerCompanyId, setPickerCompanyId] = useState<string>("ALL");
  const [pickerDeptId, setPickerDeptId] = useState<string>("ALL");
  const [pickerKeyword, setPickerKeyword] = useState<string>("");
  const [pickerSelectedIds, setPickerSelectedIds] = useState<number[]>([]);

  const pickerDeptOptions = useMemo(() => {
    if (pickerCompanyId === "ALL") return data.departments;
    return data.departments.filter(
      (d) => String(d.companyId ?? "") === pickerCompanyId
    );
  }, [data.departments, pickerCompanyId]);

  const pickerFilteredEmployees = useMemo(() => {
    const q = pickerKeyword.trim().toLowerCase();
    return activeEmployees.filter((emp) => {
      if (
        pickerCompanyId !== "ALL" &&
        String(emp.companyId ?? "") !== pickerCompanyId
      ) {
        return false;
      }
      if (
        pickerDeptId !== "ALL" &&
        String(emp.departmentId ?? "") !== pickerDeptId
      ) {
        return false;
      }
      if (q) {
        const hay = `${emp.employeeNo} ${emp.name} ${emp.companyName} ${emp.departmentName} ${emp.positionName} ${emp.dutyName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeEmployees, pickerCompanyId, pickerDeptId, pickerKeyword]);

  const existingIdsInPickerTarget = useMemo(() => {
    const ids =
      pickerState.target === "PROMO"
        ? promoRows.map((r) => r.employeeId)
        : transferRows.map((r) => r.employeeId);
    return new Set(ids.filter((id) => id > 0));
  }, [pickerState.target, promoRows, transferRows]);

  const openEmployeePicker = (
    target: "PROMO" | "TRANSFER",
    mode: "SINGLE" | "MULTI",
    rowKey: string | null = null
  ) => {
    setPickerCompanyId("ALL");
    setPickerDeptId("ALL");
    setPickerKeyword("");
    setPickerSelectedIds([]);
    setPickerState({ open: true, target, mode, rowKey });
  };

  const closeEmployeePicker = () => {
    setPickerState((prev) => ({ ...prev, open: false }));
  };

  const handleSelectSingleEmployee = (empId: number) => {
    const emp = empById.get(empId);
    if (!emp) return;
    if (pickerState.target === "PROMO") {
      if (pickerState.rowKey) {
        updatePromoRow(pickerState.rowKey, { employeeId: empId });
      }
    } else if (pickerState.rowKey) {
      const defaultCompId = emp.companyId ?? data.companies[0]?.id ?? 0;
      const nextDepts = deptsByCompanyId.get(defaultCompId) ?? [];
      updateTransferRow(pickerState.rowKey, {
        employeeId: empId,
        newCompanyId: defaultCompId,
        newDepartmentId: nextDepts[0]?.id ?? 0,
      });
    }
    closeEmployeePicker();
  };

  const handleConfirmMultiEmployee = () => {
    const picked = pickerSelectedIds.filter((id) => id > 0);
    if (picked.length === 0) {
      onError("추가할 대상자를 1명 이상 선택하십시오.");
      return;
    }
    if (pickerState.target === "PROMO") {
      setPromoRows((prev) => {
        const existing = new Set(prev.map((r) => r.employeeId).filter((id) => id > 0));
        const kept = prev.filter((r) => r.employeeId > 0);
        const added: PromotionDraftRow[] = picked
          .filter((id) => !existing.has(id))
          .map((empId) => ({
            key: makeRowKey("promo"),
            employeeId: empId,
            newPositionName: "",
            note: "",
          }));
        const merged = [...kept, ...added];
        return merged.length > 0
          ? merged
          : [{ key: makeRowKey("promo"), employeeId: 0, newPositionName: "", note: "" }];
      });
    } else {
      const defaultCompId = data.companies[0]?.id ?? 0;
      setTransferRows((prev) => {
        const existing = new Set(prev.map((r) => r.employeeId).filter((id) => id > 0));
        const kept = prev.filter((r) => r.employeeId > 0);
        const added: TransferDraftRow[] = picked
          .filter((id) => !existing.has(id))
          .map((empId) => {
            const emp = empById.get(empId);
            const compId = emp?.companyId ?? defaultCompId;
            const depts = deptsByCompanyId.get(compId) ?? [];
            return {
              key: makeRowKey("tr"),
              employeeId: empId,
              newCompanyId: compId,
              newDepartmentId: depts[0]?.id ?? 0,
              note: "",
            };
          });
        const merged = [...kept, ...added];
        const fallbackDeptId = deptsByCompanyId.get(defaultCompId)?.[0]?.id ?? 0;
        return merged.length > 0
          ? merged
          : [
              {
                key: makeRowKey("tr"),
                employeeId: 0,
                newCompanyId: defaultCompId,
                newDepartmentId: fallbackDeptId,
                note: "",
              },
            ];
      });
    }
    closeEmployeePicker();
  };

  // 하단: 인사변동 이력
  const [historyLoading, setHistoryLoading] = useState(false);
  const [movements, setMovements] = useState<MovementHistoryRow[]>([]);
  const [historyTypeFilter, setHistoryTypeFilter] = useState<
    "ALL" | "PROMOTION" | "TRANSFER"
  >("ALL");
  const [historyKeyword, setHistoryKeyword] = useState("");

  const loadMovements = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await hrApiFetch<{
        success: true;
        movements: MovementHistoryRow[];
      }>("/api/hr/movements");
      setMovements(res.movements || []);
    } catch (err) {
      onError(err instanceof Error ? err.message : "인사변동 이력 조회에 실패했습니다.");
    } finally {
      setHistoryLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadMovements();
  }, [loadMovements]);

  const filteredMovements = useMemo(() => {
    const q = historyKeyword.trim().toLowerCase();
    return movements.filter((m) => {
      if (historyTypeFilter !== "ALL" && m.movementType !== historyTypeFilter) {
        return false;
      }
      if (q) {
        const hay = `${m.employeeNo} ${m.employeeName} ${m.prevCompanyName} ${m.newCompanyName} ${m.prevDepartmentName} ${m.newDepartmentName} ${m.prevPositionName} ${m.newPositionName} ${m.note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [movements, historyTypeFilter, historyKeyword]);

  const historyAudit = useMemo(() => {
    let promo = 0;
    let transfer = 0;
    for (const m of filteredMovements) {
      if (m.movementType === "PROMOTION") promo += 1;
      else transfer += 1;
    }
    return { total: filteredMovements.length, promo, transfer };
  }, [filteredMovements]);

  // 승진 행 조작
  const removePromoRow = (key: string) => {
    setPromoRows((prev) =>
      prev.length <= 1
        ? [{ key: makeRowKey("promo"), employeeId: 0, newPositionName: "", note: "" }]
        : prev.filter((r) => r.key !== key)
    );
  };

  const updatePromoRow = (
    key: string,
    patch: Partial<Omit<PromotionDraftRow, "key">>
  ) => {
    setPromoRows((prev) =>
      prev.map((r) => (r.key === key ? { ...r, ...patch } : r))
    );
  };

  // 전보 행 조작
  const removeTransferRow = (key: string) => {
    const defaultCompId = data.companies[0]?.id ?? 0;
    const defaultDeptId = deptsByCompanyId.get(defaultCompId)?.[0]?.id ?? 0;
    setTransferRows((prev) =>
      prev.length <= 1
        ? [
            {
              key: makeRowKey("tr"),
              employeeId: 0,
              newCompanyId: defaultCompId,
              newDepartmentId: defaultDeptId,
              note: "",
            },
          ]
        : prev.filter((r) => r.key !== key)
    );
  };

  const updateTransferRow = (
    key: string,
    patch: Partial<Omit<TransferDraftRow, "key">>
  ) => {
    setTransferRows((prev) =>
      prev.map((r) => (r.key === key ? { ...r, ...patch } : r))
    );
  };

  // 승진 대상자를 우측 부서전보로 복사 (승진+전보 동시 발생 시 승진 먼저 -> 전보 연계)
  const copyPromoTargetsToTransfer = (targetEmpIds: number[]) => {
    const validIds = Array.from(new Set(targetEmpIds.filter((id) => id > 0)));
    if (validIds.length === 0) {
      onError("부서전보로 복사할 승진 대상자가 없습니다.");
      return;
    }
    const defaultCompId = data.companies[0]?.id ?? 0;
    const nextRows: TransferDraftRow[] = validIds.map((empId) => {
      const emp = empById.get(empId);
      const compId = emp?.companyId ?? defaultCompId;
      const depts = deptsByCompanyId.get(compId) ?? [];
      return {
        key: makeRowKey("tr"),
        employeeId: empId,
        newCompanyId: compId,
        newDepartmentId: depts[0]?.id ?? 0,
        note: "승진 연계 부서전보",
      };
    });
    setTransferDate(promoDate);
    setTransferRows(nextRows);
    onNotify(`${validIds.length}명을 우측 부서전보 대상자로 복사했습니다.`);
  };

  const handleSubmitPromotion = async () => {
    if (!isManagerOrAdmin) {
      onError("승진 처리는 인사담당자 또는 관리자 권한이 필요합니다.");
      return;
    }
    const validRows = promoRows.filter((r) => r.employeeId > 0);
    if (validRows.length === 0) {
      onError("승진 대상자를 1명 이상 지정하십시오.");
      return;
    }
    for (const r of validRows) {
      if (!r.newPositionName.trim()) {
        const emp = empById.get(r.employeeId);
        onError(`${emp?.name || "대상자"}의 승진 후 직급을 입력하십시오.`);
        return;
      }
    }

    setPromoBusy(true);
    try {
      const res = await hrApiFetch<{ success: true; processedCount: number }>(
        "/api/hr/movements",
        {
          method: "POST",
          body: JSON.stringify({
            action: "PROMOTE_BATCH",
            effectiveDate: promoDate,
            items: validRows.map((r) => ({
              employeeId: r.employeeId,
              newPositionName: r.newPositionName.trim(),
              note: r.note.trim(),
            })),
          }),
        }
      );
      onNotify(`${res.processedCount}명의 승진인사가 확정되었습니다.`);
      setPromoRows([
        { key: makeRowKey("promo"), employeeId: 0, newPositionName: "", note: "" },
      ]);
      await Promise.all([loadMovements(), onRefresh()]);
    } catch (err) {
      onError(err instanceof Error ? err.message : "승진 처리에 실패했습니다.");
    } finally {
      setPromoBusy(false);
    }
  };

  const handleSubmitTransfer = async () => {
    if (!isManagerOrAdmin) {
      onError("부서전보 처리는 인사담당자 또는 관리자 권한이 필요합니다.");
      return;
    }
    const validRows = transferRows.filter((r) => r.employeeId > 0);
    if (validRows.length === 0) {
      onError("전보 대상자를 1명 이상 지정하십시오.");
      return;
    }
    for (const r of validRows) {
      const emp = empById.get(r.employeeId);
      if (!r.newCompanyId) {
        onError(`${emp?.name || "대상자"}의 전보 회사를 선택하십시오.`);
        return;
      }
      if (!r.newDepartmentId) {
        onError(`${emp?.name || "대상자"}의 전보 부서를 선택하십시오.`);
        return;
      }
    }

    setTransferBusy(true);
    try {
      const res = await hrApiFetch<{ success: true; processedCount: number }>(
        "/api/hr/movements",
        {
          method: "POST",
          body: JSON.stringify({
            action: "TRANSFER_BATCH",
            effectiveDate: transferDate,
            items: validRows.map((r) => ({
              employeeId: r.employeeId,
              newCompanyId: r.newCompanyId,
              newDepartmentId: r.newDepartmentId,
              note: r.note.trim(),
            })),
          }),
        }
      );
      onNotify(`${res.processedCount}명의 부서전보가 확정되었습니다.`);
      const defaultCompId = data.companies[0]?.id ?? 0;
      const defaultDeptId = deptsByCompanyId.get(defaultCompId)?.[0]?.id ?? 0;
      setTransferRows([
        {
          key: makeRowKey("tr"),
          employeeId: 0,
          newCompanyId: defaultCompId,
          newDepartmentId: defaultDeptId,
          note: "",
        },
      ]);
      await Promise.all([loadMovements(), onRefresh()]);
    } catch (err) {
      onError(err instanceof Error ? err.message : "부서전보 처리에 실패했습니다.");
    } finally {
      setTransferBusy(false);
    }
  };

  const handleExportHistory = () => {
    const rows = filteredMovements.map((m) => ({
      발령일: m.effectiveDate,
      구분: m.movementType === "PROMOTION" ? "승진인사" : "부서전보",
      사번: m.employeeNo,
      성명: m.employeeName,
      변경전회사: m.prevCompanyName || "-",
      변경전부서: m.prevDepartmentName || "-",
      변경전직급: m.prevPositionName || "-",
      변경후회사: m.newCompanyName || "-",
      변경후부서: m.newDepartmentName || "-",
      변경후직급: m.newPositionName || "-",
      사유: m.note || "-",
      처리자: m.actorName || "-",
      처리시각: formatKstShort(m.createdAt),
    }));
    exportHrRowsToXlsx(`인사변동이력_${getKstTodayYmd()}`, "인사변동이력", rows);
    onNotify("인사변동 이력 엑셀 파일이 생성되었습니다.");
  };

  const validPromoCount = promoRows.filter(
    (r) => r.employeeId > 0 && r.newPositionName.trim().length > 0
  ).length;
  const validTransferCount = transferRows.filter(
    (r) => r.employeeId > 0 && r.newCompanyId > 0 && r.newDepartmentId > 0
  ).length;

  return (
    <div className="flex flex-col gap-3 flex-1 min-h-0">
      <datalist id="hr-position-suggestions">
        {POSITION_SUGGESTIONS.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      {/* 상단 좌·우 2분할: 좌측 승진인사 / 우측 부서전보 */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {/* 좌측: 승진인사 */}
        <section className="hr-panel p-3 flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[var(--hr-border)]">
            <div className="flex items-center gap-2">
              <ArrowUpCircle className="w-4 h-4 text-[var(--hr-accent)] shrink-0" />
              <span className="text-sm font-bold whitespace-nowrap">승진인사</span>
              <HrBadge label="1단계" tone="accent" />
            </div>

            <div className="flex items-end gap-2">
              <HrField label="발령일자">
                <input
                  type="date"
                  value={promoDate}
                  onChange={(e) => setPromoDate(e.target.value)}
                  className="hr-input !h-8 !py-0 w-36"
                />
              </HrField>
              <button
                type="button"
                disabled={!isManagerOrAdmin}
                onClick={() => openEmployeePicker("PROMO", "MULTI")}
                className="hr-btn hr-btn-primary hr-btn-sm whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5" />
                <span>대상자 조회</span>
              </button>
            </div>
          </div>

          <div className="hr-grid-wrap max-h-[300px] overflow-auto">
            <table className="hr-grid">
              <thead>
                <tr>
                  <th className="w-10 text-center">삭제</th>
                  <th>승진 대상자</th>
                  <th>현재직급</th>
                  <th>승진 후 직급</th>
                  <th>비고</th>
                </tr>
              </thead>
              <tbody>
                {promoRows.map((row) => {
                  const selectedEmp = empById.get(row.employeeId);
                  return (
                    <tr key={row.key}>
                      <td className="text-center !px-2">
                        <button
                          type="button"
                          onClick={() => removePromoRow(row.key)}
                          className="hr-btn hr-btn-sm"
                          aria-label="행 삭제"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </td>
                      <td className="!px-2.5 !max-w-none">
                        {selectedEmp ? (
                          <div className="flex items-center justify-between gap-2 min-w-[180px]">
                            <div className="min-w-0 leading-tight">
                              <div className="font-bold text-xs text-[var(--hr-ink)] truncate">
                                {selectedEmp.name}{" "}
                                <span className="font-mono font-normal text-[11px] text-[var(--hr-ink-muted)]">
                                  ({selectedEmp.employeeNo})
                                </span>
                              </div>
                              <div className="text-[11px] text-[var(--hr-ink-muted)] truncate">
                                {selectedEmp.companyName} · {selectedEmp.departmentName}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={!isManagerOrAdmin}
                              onClick={() =>
                                openEmployeePicker("PROMO", "SINGLE", row.key)
                              }
                              className="hr-btn hr-btn-sm whitespace-nowrap shrink-0"
                            >
                              변경
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!isManagerOrAdmin}
                            onClick={() =>
                              openEmployeePicker("PROMO", "SINGLE", row.key)
                            }
                            className="hr-btn hr-btn-sm whitespace-nowrap"
                          >
                            <Search className="w-3 h-3" />
                            <span>대상자 조회</span>
                          </button>
                        )}
                      </td>
                      <td className="font-medium text-[var(--hr-ink-sub)] !px-2.5">
                        {selectedEmp?.positionName || "-"}
                      </td>
                      <td className="!px-2">
                        <input
                          type="text"
                          list="hr-position-suggestions"
                          value={row.newPositionName}
                          onChange={(e) =>
                            updatePromoRow(row.key, {
                              newPositionName: e.target.value,
                            })
                          }
                          placeholder="직급 입력"
                          className="hr-input !h-8 !py-0 px-2 text-xs w-24"
                        />
                      </td>
                      <td className="!px-2">
                        <input
                          type="text"
                          value={row.note}
                          onChange={(e) =>
                            updatePromoRow(row.key, { note: e.target.value })
                          }
                          placeholder="사유"
                          className="hr-input !h-8 !py-0 px-2 text-xs w-28"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--hr-border)]">
            <button
              type="button"
              disabled={
                !isManagerOrAdmin ||
                promoRows.every((r) => r.employeeId === 0)
              }
              onClick={() =>
                copyPromoTargetsToTransfer(promoRows.map((r) => r.employeeId))
              }
              className="hr-btn hr-btn-sm whitespace-nowrap"
            >
              <span>전보 대상자로 복사</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              disabled={promoBusy || !isManagerOrAdmin || validPromoCount === 0}
              onClick={() => void handleSubmitPromotion()}
              className="hr-btn hr-btn-primary whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {promoBusy
                  ? "처리중"
                  : `승진 확정 (${validPromoCount}명)`}
              </span>
            </button>
          </div>
        </section>

        {/* 우측: 부서전보 (본사·자회사 이동 포함) */}
        <section className="hr-panel p-3 flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[var(--hr-border)]">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[var(--hr-accent)] shrink-0" />
              <span className="text-sm font-bold whitespace-nowrap">
                부서전보 (본사·자회사 이동 포함)
              </span>
              <HrBadge label="2단계" tone="neutral" />
            </div>

            <div className="flex items-end gap-2">
              <HrField label="발령일자">
                <input
                  type="date"
                  value={transferDate}
                  onChange={(e) => setTransferDate(e.target.value)}
                  className="hr-input !h-8 !py-0 w-36"
                />
              </HrField>
              <button
                type="button"
                disabled={!isManagerOrAdmin}
                onClick={() => openEmployeePicker("TRANSFER", "MULTI")}
                className="hr-btn hr-btn-primary hr-btn-sm whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5" />
                <span>대상자 조회</span>
              </button>
            </div>
          </div>

          <div className="hr-grid-wrap max-h-[300px] overflow-auto">
            <table className="hr-grid">
              <thead>
                <tr>
                  <th className="w-10 text-center">삭제</th>
                  <th>전보 대상자</th>
                  <th>전보 회사</th>
                  <th>전보 부서</th>
                  <th>비고</th>
                </tr>
              </thead>
              <tbody>
                {transferRows.map((row) => {
                  const selectedEmp = empById.get(row.employeeId);
                  const targetDepts = deptsByCompanyId.get(row.newCompanyId) ?? [];
                  return (
                    <tr key={row.key}>
                      <td className="text-center !px-2">
                        <button
                          type="button"
                          onClick={() => removeTransferRow(row.key)}
                          className="hr-btn hr-btn-sm"
                          aria-label="행 삭제"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </td>
                      <td className="!px-2.5 !max-w-none">
                        {selectedEmp ? (
                          <div className="flex items-center justify-between gap-2 min-w-[170px]">
                            <div className="min-w-0 leading-tight">
                              <div className="font-bold text-xs text-[var(--hr-ink)] truncate">
                                {selectedEmp.name}{" "}
                                <span className="font-mono font-normal text-[11px] text-[var(--hr-ink-muted)]">
                                  ({selectedEmp.positionName || "-"})
                                </span>
                              </div>
                              <div className="text-[11px] text-[var(--hr-ink-muted)] truncate">
                                {selectedEmp.companyName} · {selectedEmp.departmentName}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={!isManagerOrAdmin}
                              onClick={() =>
                                openEmployeePicker("TRANSFER", "SINGLE", row.key)
                              }
                              className="hr-btn hr-btn-sm whitespace-nowrap shrink-0"
                            >
                              변경
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!isManagerOrAdmin}
                            onClick={() =>
                              openEmployeePicker("TRANSFER", "SINGLE", row.key)
                            }
                            className="hr-btn hr-btn-sm whitespace-nowrap"
                          >
                            <Search className="w-3 h-3" />
                            <span>대상자 조회</span>
                          </button>
                        )}
                      </td>
                      <td className="!px-2">
                        <select
                          value={row.newCompanyId}
                          onChange={(e) => {
                            const cid = Number(e.target.value);
                            const nextDepts = deptsByCompanyId.get(cid) ?? [];
                            updateTransferRow(row.key, {
                              newCompanyId: cid,
                              newDepartmentId: nextDepts[0]?.id ?? 0,
                            });
                          }}
                          className="hr-select !h-8 !py-0 px-2 text-xs w-32"
                        >
                          <option value={0}>회사 선택</option>
                          {data.companies.map((c) => (
                            <option key={c.id} value={c.id}>
                              [{HR_COMPANY_TYPE_LABELS[c.companyType]}] {c.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="!px-2">
                        <select
                          value={row.newDepartmentId}
                          onChange={(e) =>
                            updateTransferRow(row.key, {
                              newDepartmentId: Number(e.target.value),
                            })
                          }
                          className="hr-select !h-8 !py-0 px-2 text-xs w-32"
                        >
                          <option value={0}>부서 선택</option>
                          {targetDepts.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="!px-2">
                        <input
                          type="text"
                          value={row.note}
                          onChange={(e) =>
                            updateTransferRow(row.key, { note: e.target.value })
                          }
                          placeholder="사유"
                          className="hr-input !h-8 !py-0 px-2 text-xs w-24"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--hr-border)]">
            <span className="text-[11px] text-[var(--hr-ink-muted)]">
              승진·전보 동시 발생 시 좌측 승진 확정 후 우측 전보 처리
            </span>

            <button
              type="button"
              disabled={
                transferBusy || !isManagerOrAdmin || validTransferCount === 0
              }
              onClick={() => void handleSubmitTransfer()}
              className="hr-btn hr-btn-success whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {transferBusy
                  ? "처리중"
                  : `부서전보 확정 (${validTransferCount}명)`}
              </span>
            </button>
          </div>
        </section>
      </div>

      {/* 하단: 인사변동 발령 이력 */}
      <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-2.5">
        <div className="flex flex-wrap items-end gap-2.5">
          <HrField label="변동구분">
            <select
              value={historyTypeFilter}
              onChange={(e) =>
                setHistoryTypeFilter(
                  e.target.value as "ALL" | "PROMOTION" | "TRANSFER"
                )
              }
              className="hr-select w-32"
            >
              <option value="ALL">전체</option>
              <option value="PROMOTION">승진인사</option>
              <option value="TRANSFER">부서전보</option>
            </select>
          </HrField>

          <HrField label="이력 검색">
            <input
              type="text"
              value={historyKeyword}
              onChange={(e) => setHistoryKeyword(e.target.value)}
              placeholder="사번·성명·회사·부서·직급"
              className="hr-input w-52"
            />
          </HrField>
        </div>

        <button
          type="button"
          onClick={handleExportHistory}
          className="hr-btn whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>엑셀 내보내기</span>
        </button>
      </div>

      <div className="hr-grid-wrap flex-1 min-h-[220px]">
        <table className="hr-grid">
          <thead>
            <tr>
              <th>발령일</th>
              <th>구분</th>
              <th>사번</th>
              <th>성명</th>
              <th>변경 전</th>
              <th>변경 후</th>
              <th>사유</th>
              <th>처리자</th>
              <th>처리시각</th>
            </tr>
          </thead>
          <tbody>
            {historyLoading && filteredMovements.length === 0 ? (
              <tr>
                <td colSpan={9} className="text-center text-[var(--hr-ink-muted)]">
                  불러오는 중
                </td>
              </tr>
            ) : filteredMovements.length === 0 ? (
              <tr>
                <td colSpan={9} className="text-center text-[var(--hr-ink-muted)]">
                  인사변동 이력 없음
                </td>
              </tr>
            ) : (
              filteredMovements.map((m) => (
                <tr key={m.id}>
                  <td className="font-mono">{m.effectiveDate}</td>
                  <td>
                    <HrBadge
                      label={m.movementType === "PROMOTION" ? "승진" : "전보"}
                      tone={m.movementType === "PROMOTION" ? "accent" : "neutral"}
                    />
                  </td>
                  <td className="font-mono text-[var(--hr-ink-sub)]">
                    {m.employeeNo}
                  </td>
                  <td className="font-bold">{m.employeeName}</td>
                  <td className="text-xs text-[var(--hr-ink-sub)]">
                    {m.movementType === "PROMOTION"
                      ? `${m.prevCompanyName} · ${m.prevDepartmentName} · ${m.prevPositionName}`
                      : `${m.prevCompanyName} · ${m.prevDepartmentName}`}
                  </td>
                  <td className="text-xs font-bold text-[var(--hr-accent)]">
                    {m.movementType === "PROMOTION"
                      ? `${m.newCompanyName} · ${m.newDepartmentName} · ${m.newPositionName}`
                      : `${m.newCompanyName} · ${m.newDepartmentName}`}
                  </td>
                  <td className="max-w-[200px] truncate" title={m.note}>
                    {m.note || "-"}
                  </td>
                  <td>{m.actorName || "-"}</td>
                  <td className="font-mono text-[var(--hr-ink-muted)]">
                    {formatKstShort(m.createdAt)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="hr-audit-bar">
        <span>
          발령이력 {historyAudit.total}건 = 승진 {historyAudit.promo}건 + 부서전보{" "}
          {historyAudit.transfer}건
        </span>
      </div>

      {/* 임직원 조회·선택 모달 */}
      {pickerState.open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={closeEmployeePicker}
        >
          <div
            className="hr-panel w-full max-w-3xl max-h-[82vh] flex flex-col overflow-hidden shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[var(--hr-border)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-[var(--hr-accent)]" />
                <span className="text-sm font-bold">
                  {pickerState.target === "PROMO"
                    ? "승진 대상자 조회"
                    : "전보 대상자 조회"}
                </span>
                <HrBadge
                  label={pickerState.mode === "MULTI" ? "복수 선택" : "단건 선택"}
                  tone="accent"
                />
              </div>
              <button
                type="button"
                onClick={closeEmployeePicker}
                className="hr-btn hr-btn-sm"
                aria-label="닫기"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-[var(--hr-border)] flex flex-wrap items-end gap-2.5 bg-[var(--hr-bg-subtle)]">
              <HrField label="회사">
                <select
                  value={pickerCompanyId}
                  onChange={(e) => {
                    setPickerCompanyId(e.target.value);
                    setPickerDeptId("ALL");
                  }}
                  className="hr-select !h-8 w-40 text-xs"
                >
                  <option value="ALL">전체 회사</option>
                  {data.companies.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      [{HR_COMPANY_TYPE_LABELS[c.companyType]}] {c.name}
                    </option>
                  ))}
                </select>
              </HrField>

              <HrField label="부서">
                <select
                  value={pickerDeptId}
                  onChange={(e) => setPickerDeptId(e.target.value)}
                  className="hr-select !h-8 w-40 text-xs"
                >
                  <option value="ALL">전체 부서</option>
                  {pickerDeptOptions.map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </HrField>

              <HrField label="성명·사번·직급 검색">
                <input
                  type="text"
                  autoFocus
                  value={pickerKeyword}
                  onChange={(e) => setPickerKeyword(e.target.value)}
                  placeholder="이름, 사번, 부서, 직급 입력"
                  className="hr-input !h-8 !py-0 px-2.5 w-56 text-xs"
                />
              </HrField>
            </div>

            <div className="hr-grid-wrap flex-1 min-h-[260px] max-h-[420px] rounded-none border-x-0 border-t-0">
              <table className="hr-grid">
                <thead>
                  <tr>
                    <th className="w-16 text-center">
                      {pickerState.mode === "MULTI" ? "선택" : "조치"}
                    </th>
                    <th>사번</th>
                    <th>성명</th>
                    <th>회사</th>
                    <th>부서</th>
                    <th>직급</th>
                    <th>직책</th>
                  </tr>
                </thead>
                <tbody>
                  {pickerFilteredEmployees.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="text-center text-[var(--hr-ink-muted)]"
                      >
                        조회된 임직원 없음
                      </td>
                    </tr>
                  ) : (
                    pickerFilteredEmployees.map((emp) => {
                      const alreadyAdded = existingIdsInPickerTarget.has(emp.id);
                      const checked = pickerSelectedIds.includes(emp.id);
                      return (
                        <tr
                          key={emp.id}
                          onClick={() => {
                            if (pickerState.mode === "SINGLE") {
                              handleSelectSingleEmployee(emp.id);
                            } else if (!alreadyAdded) {
                              setPickerSelectedIds((prev) =>
                                prev.includes(emp.id)
                                  ? prev.filter((id) => id !== emp.id)
                                  : [...prev, emp.id]
                              );
                            }
                          }}
                          className={`cursor-pointer ${
                            checked ? "bg-[var(--hr-accent-soft)]" : ""
                          }`}
                        >
                          <td className="text-center">
                            {pickerState.mode === "SINGLE" ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectSingleEmployee(emp.id);
                                }}
                                className="hr-btn hr-btn-primary hr-btn-sm whitespace-nowrap"
                              >
                                선택
                              </button>
                            ) : alreadyAdded ? (
                              <HrBadge label="추가됨" tone="neutral" />
                            ) : (
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {}}
                              />
                            )}
                          </td>
                          <td className="font-mono text-xs text-[var(--hr-ink-sub)]">
                            {emp.employeeNo}
                          </td>
                          <td className="font-bold">{emp.name}</td>
                          <td>{emp.companyName || "-"}</td>
                          <td>{emp.departmentName || "-"}</td>
                          <td>{emp.positionName || "-"}</td>
                          <td>{emp.dutyName || "-"}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-2.5 border-t border-[var(--hr-border)] flex items-center justify-between gap-2 bg-[var(--hr-surface)]">
              <span className="text-xs text-[var(--hr-ink-muted)]">
                조회 {pickerFilteredEmployees.length}명
                {pickerState.mode === "MULTI"
                  ? ` · 선택 ${pickerSelectedIds.length}명`
                  : ""}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeEmployeePicker}
                  className="hr-btn hr-btn-sm whitespace-nowrap"
                >
                  닫기
                </button>
                {pickerState.mode === "MULTI" ? (
                  <button
                    type="button"
                    disabled={pickerSelectedIds.length === 0}
                    onClick={handleConfirmMultiEmployee}
                    className="hr-btn hr-btn-primary hr-btn-sm whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>선택 추가 ({pickerSelectedIds.length}명)</span>
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

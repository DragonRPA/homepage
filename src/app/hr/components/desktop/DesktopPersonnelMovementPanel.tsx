"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpCircle,
  Building2,
  CheckCircle2,
  Download,
  Plus,
  Trash2,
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
  const addPromoRow = () => {
    setPromoRows((prev) => [
      ...prev,
      { key: makeRowKey("promo"), employeeId: 0, newPositionName: "", note: "" },
    ]);
  };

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
  const addTransferRow = () => {
    const defaultCompId = data.companies[0]?.id ?? 0;
    const defaultDeptId = deptsByCompanyId.get(defaultCompId)?.[0]?.id ?? 0;
    setTransferRows((prev) => [
      ...prev,
      {
        key: makeRowKey("tr"),
        employeeId: 0,
        newCompanyId: defaultCompId,
        newDepartmentId: defaultDeptId,
        note: "",
      },
    ]);
  };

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
                  className="hr-input !h-8 w-36"
                />
              </HrField>
              <button
                type="button"
                disabled={!isManagerOrAdmin}
                onClick={addPromoRow}
                className="hr-btn hr-btn-sm whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>행추가</span>
              </button>
            </div>
          </div>

          <div className="hr-grid-wrap max-h-[280px] overflow-auto">
            <table className="hr-grid">
              <thead>
                <tr>
                  <th className="w-10">삭제</th>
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
                      <td className="text-center">
                        <button
                          type="button"
                          onClick={() => removePromoRow(row.key)}
                          className="hr-btn hr-btn-sm"
                          aria-label="행 삭제"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </td>
                      <td>
                        <select
                          value={row.employeeId}
                          onChange={(e) =>
                            updatePromoRow(row.key, {
                              employeeId: Number(e.target.value),
                            })
                          }
                          className="hr-select !h-7 text-xs w-52"
                        >
                          <option value={0}>대상자 선택</option>
                          {activeEmployees.map((emp) => (
                            <option key={emp.id} value={emp.id}>
                              [{emp.employeeNo}] {emp.name} · {emp.companyName}{" "}
                              {emp.departmentName} ({emp.positionName || "-"})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="font-medium text-[var(--hr-ink-sub)]">
                        {selectedEmp?.positionName || "-"}
                      </td>
                      <td>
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
                          className="hr-input !h-7 text-xs w-28"
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          value={row.note}
                          onChange={(e) =>
                            updatePromoRow(row.key, { note: e.target.value })
                          }
                          placeholder="사유"
                          className="hr-input !h-7 text-xs w-32"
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
                  className="hr-input !h-8 w-36"
                />
              </HrField>
              <button
                type="button"
                disabled={!isManagerOrAdmin}
                onClick={addTransferRow}
                className="hr-btn hr-btn-sm whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>행추가</span>
              </button>
            </div>
          </div>

          <div className="hr-grid-wrap max-h-[280px] overflow-auto">
            <table className="hr-grid">
              <thead>
                <tr>
                  <th className="w-10">삭제</th>
                  <th>전보 대상자</th>
                  <th>현재 소속</th>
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
                      <td className="text-center">
                        <button
                          type="button"
                          onClick={() => removeTransferRow(row.key)}
                          className="hr-btn hr-btn-sm"
                          aria-label="행 삭제"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </td>
                      <td>
                        <select
                          value={row.employeeId}
                          onChange={(e) => {
                            const empId = Number(e.target.value);
                            const emp = empById.get(empId);
                            const nextCompId =
                              emp?.companyId ?? row.newCompanyId ?? data.companies[0]?.id ?? 0;
                            const nextDepts = deptsByCompanyId.get(nextCompId) ?? [];
                            updateTransferRow(row.key, {
                              employeeId: empId,
                              newCompanyId: nextCompId,
                              newDepartmentId: nextDepts[0]?.id ?? 0,
                            });
                          }}
                          className="hr-select !h-7 text-xs w-48"
                        >
                          <option value={0}>대상자 선택</option>
                          {activeEmployees.map((emp) => (
                            <option key={emp.id} value={emp.id}>
                              [{emp.employeeNo}] {emp.name} ({emp.positionName || "-"})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="text-xs text-[var(--hr-ink-sub)]">
                        {selectedEmp
                          ? `${selectedEmp.companyName} · ${selectedEmp.departmentName}`
                          : "-"}
                      </td>
                      <td>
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
                          className="hr-select !h-7 text-xs w-36"
                        >
                          <option value={0}>회사 선택</option>
                          {data.companies.map((c) => (
                            <option key={c.id} value={c.id}>
                              [{HR_COMPANY_TYPE_LABELS[c.companyType]}] {c.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          value={row.newDepartmentId}
                          onChange={(e) =>
                            updateTransferRow(row.key, {
                              newDepartmentId: Number(e.target.value),
                            })
                          }
                          className="hr-select !h-7 text-xs w-36"
                        >
                          <option value={0}>부서 선택</option>
                          {targetDepts.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          type="text"
                          value={row.note}
                          onChange={(e) =>
                            updateTransferRow(row.key, { note: e.target.value })
                          }
                          placeholder="사유"
                          className="hr-input !h-7 text-xs w-28"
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
    </div>
  );
}

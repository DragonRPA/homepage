"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, Edit3, MapPin, Save, X } from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import {
  HR_COMPANY_TYPE_LABELS,
  type HrEmployeePublic,
  type HrWorkLocation,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";
import type { HrDesktopViewProps } from "./DesktopAttendanceLedgerView";

type AssignMode = "FIXED" | "ROTATING" | "NONE";

function getEmployeeLocationIds(emp: HrEmployeePublic): number[] {
  const ids = Array.isArray(emp.workLocationIds)
    ? emp.workLocationIds.filter((n) => Number.isInteger(n) && n > 0)
    : [];
  if (ids.length > 0) return ids;
  if (emp.workLocationId && emp.workLocationId > 0) return [emp.workLocationId];
  return [];
}

function getAssignMode(locIds: number[]): AssignMode {
  if (locIds.length === 0) return "NONE";
  if (locIds.length === 1) return "FIXED";
  return "ROTATING";
}

export function DesktopWorkLocationAssignPanel({
  data,
  onRefresh,
  onError,
  onNotify,
}: HrDesktopViewProps) {
  const isManagerOrAdmin =
    data.user.roleCode === "ADMIN" || data.user.roleCode === "MANAGER";

  const [companyFilter, setCompanyFilter] = useState<string>("ALL");
  const [deptFilter, setDeptFilter] = useState<string>("ALL");
  const [modeFilter, setModeFilter] = useState<"ALL" | AssignMode>("ALL");
  const [locationFilter, setLocationFilter] = useState<string>("ALL");
  const [searchText, setSearchText] = useState<string>("");

  const [selectedEmpIds, setSelectedEmpIds] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  // 개별 / 일괄 배정 모달 상태
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTargetIds, setModalTargetIds] = useState<number[]>([]);
  const [modalTargetLabel, setModalTargetLabel] = useState<string>("");
  const [modalMode, setModalMode] = useState<AssignMode>("FIXED");
  const [modalSelectedLocIds, setModalSelectedLocIds] = useState<number[]>([]);

  const locById = useMemo(
    () => new Map<number, HrWorkLocation>(data.locations.map((l) => [l.id, l])),
    [data.locations]
  );

  const activeEmployees = useMemo(
    () => data.directory.filter((e) => e.employmentStatus !== "RESIGNED"),
    [data.directory]
  );

  const deptOptions = useMemo(() => {
    const set = new Set<string>();
    for (const e of activeEmployees) {
      if (companyFilter !== "ALL" && String(e.companyId || "") !== companyFilter) {
        continue;
      }
      if (e.departmentName) set.add(e.departmentName);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "ko"));
  }, [activeEmployees, companyFilter]);

  const filteredEmployees = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return activeEmployees.filter((emp) => {
      if (companyFilter !== "ALL" && String(emp.companyId || "") !== companyFilter) {
        return false;
      }
      if (deptFilter !== "ALL" && emp.departmentName !== deptFilter) {
        return false;
      }
      const locIds = getEmployeeLocationIds(emp);
      const mode = getAssignMode(locIds);
      if (modeFilter !== "ALL" && mode !== modeFilter) {
        return false;
      }
      if (locationFilter !== "ALL") {
        const lid = Number(locationFilter);
        if (!locIds.includes(lid)) return false;
      }
      if (q) {
        const hay = `${emp.employeeNo} ${emp.name} ${emp.companyName} ${emp.departmentName} ${emp.positionName} ${(emp.workLocationNames || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeEmployees, companyFilter, deptFilter, modeFilter, locationFilter, searchText]);

  const audit = useMemo(() => {
    let fixed = 0;
    let rotating = 0;
    let none = 0;
    for (const emp of activeEmployees) {
      const m = getAssignMode(getEmployeeLocationIds(emp));
      if (m === "FIXED") fixed += 1;
      else if (m === "ROTATING") rotating += 1;
      else none += 1;
    }
    return {
      total: activeEmployees.length,
      fixed,
      rotating,
      none,
    };
  }, [activeEmployees]);

  const locationsGroupedByCompany = useMemo(() => {
    const groups: Array<{
      companyId: number;
      companyName: string;
      items: HrWorkLocation[];
    }> = [];
    const byComp = new Map<number, HrWorkLocation[]>();
    for (const loc of data.locations) {
      const cid = loc.companyId ?? 0;
      const list = byComp.get(cid) ?? [];
      list.push(loc);
      byComp.set(cid, list);
    }
    for (const comp of data.companies) {
      const items = byComp.get(comp.id) ?? [];
      if (items.length > 0) {
        groups.push({
          companyId: comp.id,
          companyName: `[${HR_COMPANY_TYPE_LABELS[comp.companyType]}] ${comp.name}`,
          items,
        });
      }
    }
    const ungrouped = byComp.get(0) ?? [];
    if (ungrouped.length > 0) {
      groups.push({ companyId: 0, companyName: "공통", items: ungrouped });
    }
    return groups;
  }, [data.locations, data.companies]);

  const allFilteredIds = useMemo(
    () => filteredEmployees.map((e) => e.id),
    [filteredEmployees]
  );
  const isAllSelected =
    allFilteredIds.length > 0 &&
    allFilteredIds.every((id) => selectedEmpIds.includes(id));

  const openSingleModal = (emp: HrEmployeePublic) => {
    if (!isManagerOrAdmin) {
      onError("근무지 배정은 관리자 권한이 필요합니다.");
      return;
    }
    const locIds = getEmployeeLocationIds(emp);
    setModalTargetIds([emp.id]);
    setModalTargetLabel(`${emp.name} (${emp.employeeNo}) · ${emp.companyName} ${emp.departmentName}`);
    setModalMode(getAssignMode(locIds));
    setModalSelectedLocIds(locIds);
    setModalOpen(true);
  };

  const openBulkModal = () => {
    if (!isManagerOrAdmin) {
      onError("근무지 배정은 관리자 권한이 필요합니다.");
      return;
    }
    if (selectedEmpIds.length === 0) {
      onError("일괄 배정할 구성원을 먼저 선택하십시오.");
      return;
    }
    setModalTargetIds(selectedEmpIds);
    setModalTargetLabel(`선택 구성원 ${selectedEmpIds.length}명`);
    setModalMode("FIXED");
    setModalSelectedLocIds(data.locations[0] ? [data.locations[0].id] : []);
    setModalOpen(true);
  };

  const handleModeChange = (nextMode: AssignMode) => {
    setModalMode(nextMode);
    if (nextMode === "NONE") {
      setModalSelectedLocIds([]);
    } else if (nextMode === "FIXED") {
      setModalSelectedLocIds((prev) =>
        prev.length > 0 ? [prev[0]] : data.locations[0] ? [data.locations[0].id] : []
      );
    }
  };

  const handleToggleLocation = (locId: number) => {
    if (modalMode === "NONE") return;
    if (modalMode === "FIXED") {
      setModalSelectedLocIds([locId]);
      return;
    }
    setModalSelectedLocIds((prev) =>
      prev.includes(locId) ? prev.filter((id) => id !== locId) : [...prev, locId]
    );
  };

  const handlePromotePrimary = (locId: number) => {
    setModalSelectedLocIds((prev) => {
      if (!prev.includes(locId)) return prev;
      return [locId, ...prev.filter((id) => id !== locId)];
    });
  };

  const handleSaveAssign = async () => {
    if (!isManagerOrAdmin || modalTargetIds.length === 0) return;

    const finalIds = modalMode === "NONE" ? [] : modalSelectedLocIds;
    if (modalMode === "FIXED" && finalIds.length !== 1) {
      onError("고정 출근 근무지 1곳을 선택하십시오.");
      return;
    }
    if (modalMode === "ROTATING" && finalIds.length < 2) {
      onError("순환 출근은 2곳 이상의 근무지를 선택하십시오. 1곳만 지정하려면 고정 출근을 선택하십시오.");
      return;
    }

    setBusy(true);
    try {
      await hrApiFetch("/api/hr/schedules", {
        method: "POST",
        body: JSON.stringify({
          action: "ASSIGN_WORK_LOCATIONS",
          employeeIds: modalTargetIds,
          workLocationIds: finalIds,
        }),
      });
      setModalOpen(false);
      setSelectedEmpIds((prev) =>
        prev.filter((id) => !modalTargetIds.includes(id))
      );
      onNotify(`${modalTargetIds.length}명의 근무지 배정이 저장되었습니다.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "근무지 배정 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {/* 1. 좌상단 Scope 필터 + 2. 우상단 일괄 배정 버튼 */}
      <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <HrField label="회사">
            <select
              value={companyFilter}
              onChange={(e) => {
                setCompanyFilter(e.target.value);
                setDeptFilter("ALL");
              }}
              className="hr-select w-44"
            >
              <option value="ALL">전체 ({data.companies.length}개사)</option>
              {data.companies.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  [{HR_COMPANY_TYPE_LABELS[c.companyType]}] {c.name}
                </option>
              ))}
            </select>
          </HrField>

          <HrField label="부서">
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="hr-select w-40"
            >
              <option value="ALL">전체</option>
              {deptOptions.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </HrField>

          <HrField label="출근유형">
            <select
              value={modeFilter}
              onChange={(e) =>
                setModeFilter(e.target.value as "ALL" | AssignMode)
              }
              className="hr-select w-32"
            >
              <option value="ALL">전체</option>
              <option value="FIXED">고정 (1곳)</option>
              <option value="ROTATING">순환 (2곳 이상)</option>
              <option value="NONE">미지정</option>
            </select>
          </HrField>

          <HrField label="근무지">
            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="hr-select w-52"
            >
              <option value="ALL">전체 ({data.locations.length}개소)</option>
              {data.locations.map((loc) => (
                <option key={loc.id} value={String(loc.id)}>
                  {loc.companyName ? `[${loc.companyName}] ` : ""}
                  {loc.name}
                </option>
              ))}
            </select>
          </HrField>

          <HrField label="구성원 검색">
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="사번·성명·근무지"
              className="hr-input w-44"
            />
          </HrField>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy || !isManagerOrAdmin || selectedEmpIds.length === 0}
            onClick={openBulkModal}
            className="hr-btn hr-btn-primary whitespace-nowrap"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>선택 일괄 배정 ({selectedEmpIds.length}명)</span>
          </button>
        </div>
      </div>

      {/* 3. 중앙 본문: 고밀도 구성원 근무지 배정 그리드 */}
      <div className="hr-grid-wrap flex-1 min-h-[380px]">
        <table className="hr-grid">
          <thead>
            <tr>
              <th>조치</th>
              <th className="w-9 text-center">
                <input
                  type="checkbox"
                  aria-label="전체 구성원 선택"
                  checked={isAllSelected}
                  onChange={() =>
                    setSelectedEmpIds(isAllSelected ? [] : allFilteredIds)
                  }
                />
              </th>
              <th>사번</th>
              <th>성명</th>
              <th>회사</th>
              <th>부서</th>
              <th>직급</th>
              <th>출근유형</th>
              <th>주 근무지</th>
              <th>배정 근무지 목록</th>
            </tr>
          </thead>
          <tbody>
            {filteredEmployees.length === 0 ? (
              <tr>
                <td
                  colSpan={10}
                  className="text-center text-[var(--hr-ink-muted)]"
                >
                  내용 없음
                </td>
              </tr>
            ) : (
              filteredEmployees.map((emp) => {
                const locIds = getEmployeeLocationIds(emp);
                const mode = getAssignMode(locIds);
                const primaryName = locIds[0]
                  ? locById.get(locIds[0])?.name || emp.workLocationName || "-"
                  : "-";
                return (
                  <tr key={emp.id}>
                    <td>
                      <button
                        type="button"
                        disabled={busy || !isManagerOrAdmin}
                        onClick={() => openSingleModal(emp)}
                        className="hr-btn hr-btn-sm hr-btn-primary whitespace-nowrap"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>배정 편집</span>
                      </button>
                    </td>
                    <td className="text-center">
                      <input
                        type="checkbox"
                        aria-label={`${emp.name} 선택`}
                        checked={selectedEmpIds.includes(emp.id)}
                        onChange={() =>
                          setSelectedEmpIds((prev) =>
                            prev.includes(emp.id)
                              ? prev.filter((id) => id !== emp.id)
                              : [...prev, emp.id]
                          )
                        }
                      />
                    </td>
                    <td className="font-mono text-[var(--hr-ink-sub)]">
                      {emp.employeeNo}
                    </td>
                    <td className="font-bold">{emp.name}</td>
                    <td>{emp.companyName || "-"}</td>
                    <td>{emp.departmentName}</td>
                    <td>{emp.positionName || "-"}</td>
                    <td>
                      {mode === "FIXED" ? (
                        <HrBadge label="고정 1곳" tone="accent" />
                      ) : mode === "ROTATING" ? (
                        <HrBadge label={`순환 ${locIds.length}곳`} tone="warning" />
                      ) : (
                        <HrBadge label="미지정" tone="neutral" />
                      )}
                    </td>
                    <td className="font-bold">{primaryName}</td>
                    <td>
                      {locIds.length === 0 ? (
                        <span className="text-[var(--hr-ink-muted)]">근무지 없음</span>
                      ) : (
                        <div className="flex items-center gap-1">
                          {locIds.map((lid, idx) => {
                            const loc = locById.get(lid);
                            return (
                              <span
                                key={lid}
                                className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium whitespace-nowrap border ${
                                  idx === 0
                                    ? "border-[var(--hr-accent)] text-[var(--hr-accent)] bg-[var(--hr-accent-soft)]"
                                    : "border-[var(--hr-border-strong)] text-[var(--hr-ink-sub)] bg-[var(--hr-bg-subtle)]"
                                }`}
                              >
                                {loc?.name || `#${lid}`}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 4. 우하단 대차대조 감사 바 + 일괄 배정 실행 */}
      <div className="hr-audit-bar">
        <div className="flex items-center gap-2 whitespace-nowrap">
          <span>
            전체 재직인원 {audit.total}명 = 고정 {audit.fixed}명 + 순환{" "}
            {audit.rotating}명 + 미지정 {audit.none}명
          </span>
          {filteredEmployees.length !== audit.total ? (
            <HrBadge label={`조회 ${filteredEmployees.length}명`} tone="neutral" />
          ) : null}
          {selectedEmpIds.length > 0 ? (
            <HrBadge label={`선택 ${selectedEmpIds.length}명`} tone="accent" />
          ) : null}
        </div>

        <button
          type="button"
          disabled={busy || !isManagerOrAdmin || selectedEmpIds.length === 0}
          onClick={openBulkModal}
          className="hr-btn hr-btn-success whitespace-nowrap"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>선택 구성원 근무지 일괄 배정</span>
        </button>
      </div>

      {/* 근무지 배정 편집 모달 */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="hr-panel w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--hr-border)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <MapPin className="w-4 h-4 shrink-0 text-[var(--hr-accent)]" />
                <span className="text-sm font-bold whitespace-nowrap">
                  근무지 배정 설정
                </span>
                <span className="text-xs text-[var(--hr-ink-muted)] truncate">
                  {modalTargetLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="hr-btn hr-btn-sm"
                aria-label="닫기"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-4 flex flex-col gap-4 overflow-y-auto flex-1">
              {/* 출근유형 선택 */}
              <HrField label="출근유형">
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleModeChange("FIXED")}
                    className={`hr-btn justify-center whitespace-nowrap ${
                      modalMode === "FIXED" ? "hr-btn-primary" : ""
                    }`}
                  >
                    고정 출근 (1곳)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeChange("ROTATING")}
                    className={`hr-btn justify-center whitespace-nowrap ${
                      modalMode === "ROTATING" ? "hr-btn-primary" : ""
                    }`}
                  >
                    순환 출근 (복수 선택)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeChange("NONE")}
                    className={`hr-btn justify-center whitespace-nowrap ${
                      modalMode === "NONE" ? "hr-btn-primary" : ""
                    }`}
                  >
                    근무지 없음 (미지정)
                  </button>
                </div>
              </HrField>

              {/* 선택된 근무지 순서 / 주 근무지 지정 */}
              {modalMode !== "NONE" ? (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-[var(--hr-ink-sub)]">
                    선택 근무지 ({modalSelectedLocIds.length}곳)
                  </span>
                  {modalSelectedLocIds.length === 0 ? (
                    <div className="px-3 py-2 rounded border border-[var(--hr-border)] text-xs text-[var(--hr-ink-muted)]">
                      선택된 근무지가 없습니다. 아래 목록에서 선택하십시오.
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5 p-2 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-subtle)]">
                      {modalSelectedLocIds.map((lid, idx) => {
                        const loc = locById.get(lid);
                        return (
                          <div
                            key={lid}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--hr-border-strong)] bg-[var(--hr-bg-panel)] text-xs whitespace-nowrap"
                          >
                            {idx === 0 ? (
                              <HrBadge label="주 근무지" tone="accent" />
                            ) : (
                              <button
                                type="button"
                                onClick={() => handlePromotePrimary(lid)}
                                className="text-[10px] underline text-[var(--hr-ink-muted)] hover:text-[var(--hr-ink)]"
                              >
                                주로 지정
                              </button>
                            )}
                            <span className="font-bold">
                              {loc?.name || `#${lid}`}
                            </span>
                            {modalMode === "ROTATING" ? (
                              <button
                                type="button"
                                onClick={() => handleToggleLocation(lid)}
                                className="text-[var(--hr-ink-muted)] hover:text-[var(--hr-danger)]"
                                aria-label="제거"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="px-3 py-3 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-subtle)] text-xs text-[var(--hr-ink-sub)]">
                  근무지 미지정 상태로 저장합니다.
                </div>
              )}

              {/* 회사별 근무지 목록 */}
              {modalMode !== "NONE" ? (
                <div className="flex flex-col gap-3">
                  {locationsGroupedByCompany.map((grp) => (
                    <div
                      key={grp.companyId}
                      className="rounded border border-[var(--hr-border)] overflow-hidden"
                    >
                      <div className="px-3 py-1.5 bg-[var(--hr-bg-subtle)] border-b border-[var(--hr-border)] text-xs font-bold text-[var(--hr-ink-sub)]">
                        {grp.companyName} ({grp.items.length}개소)
                      </div>
                      <div className="p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {grp.items.map((loc) => {
                          const checked = modalSelectedLocIds.includes(loc.id);
                          return (
                            <label
                              key={loc.id}
                              className={`flex items-start gap-2 px-2.5 py-2 rounded border cursor-pointer transition-colors ${
                                checked
                                  ? "border-[var(--hr-accent)] bg-[var(--hr-accent-soft)]"
                                  : "border-[var(--hr-border)] hover:bg-[var(--hr-bg-subtle)]"
                              }`}
                            >
                              <input
                                type={modalMode === "FIXED" ? "radio" : "checkbox"}
                                name="hr-workplace-assign"
                                checked={checked}
                                onChange={() => handleToggleLocation(loc.id)}
                                className="mt-0.5 shrink-0"
                              />
                              <div className="min-w-0 flex flex-col">
                                <span className="text-xs font-bold text-[var(--hr-ink)] truncate">
                                  {loc.name}
                                </span>
                                <span className="text-[11px] text-[var(--hr-ink-muted)] truncate">
                                  {loc.address || "주소 미등록"}
                                </span>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="px-4 py-3 border-t border-[var(--hr-border)] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="hr-btn"
              >
                취소
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveAssign()}
                className="hr-btn hr-btn-primary"
              >
                <Save className="w-3.5 h-3.5" />
                <span>배정 저장</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

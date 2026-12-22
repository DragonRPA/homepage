"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Plus, Save, Shield, Trash2, Users } from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import {
  HR_COMPANY_TYPE_LABELS,
  HR_PERMISSION_MENU_ITEMS,
  type HrMenuPermissionGrant,
  type HrPermissionGroup,
  type HrPermissionMenuKey,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";
import type { HrDesktopViewProps } from "./DesktopAttendanceLedgerView";

function createDefaultMenuMap(): Record<HrPermissionMenuKey, HrMenuPermissionGrant> {
  const obj = {} as Record<HrPermissionMenuKey, HrMenuPermissionGrant>;
  for (const item of HR_PERMISSION_MENU_ITEMS) {
    obj[item.key] = {
      canView: item.surface === "MOBILE" && item.key !== "MOBILE_LOCATION",
      canEdit: item.surface === "MOBILE" && item.key !== "MOBILE_LOCATION",
    };
  }
  return obj;
}

export function DesktopPermissionAdminView({
  data,
  onRefresh,
  onError,
  onNotify,
}: HrDesktopViewProps) {
  const canEditPerm =
    data.user.roleCode === "ADMIN" ||
    Boolean(data.myMenuPermissions?.PERMISSION_ADMIN?.canEdit);

  const [subTab, setSubTab] = useState<"GROUPS" | "ASSIGN">("GROUPS");
  const [busy, setBusy] = useState(false);

  // 탭 1: 권한그룹 + 메뉴권한 매트릭스
  const [selectedGroupId, setSelectedGroupId] = useState<number>(
    data.permissionGroups[0]?.id ?? 0
  );
  const [grpCode, setGrpCode] = useState("");
  const [grpName, setGrpName] = useState("");
  const [grpDesc, setGrpDesc] = useState("");
  const [grpActive, setGrpActive] = useState(true);
  const [grpSortOrder, setGrpSortOrder] = useState<number>(10);
  const [grpIsSystem, setGrpIsSystem] = useState(false);
  const [menuPerms, setMenuPerms] = useState<
    Record<HrPermissionMenuKey, HrMenuPermissionGrant>
  >(() => createDefaultMenuMap());

  // 탭 2: 임직원별 권한그룹 지정
  const [companyFilter, setCompanyFilter] = useState<string>("ALL");
  const [deptFilter, setDeptFilter] = useState<string>("ALL");
  const [groupFilter, setGroupFilter] = useState<string>("ALL");
  const [keyword, setKeyword] = useState("");
  const [selectedEmpIds, setSelectedEmpIds] = useState<number[]>([]);
  const [bulkGroupId, setBulkGroupId] = useState<number>(
    data.permissionGroups[0]?.id ?? 0
  );
  const [rowTargetGroups, setRowTargetGroups] = useState<Record<number, number>>({});

  const loadGroupToForm = (grp: HrPermissionGroup | null) => {
    if (!grp) {
      setSelectedGroupId(0);
      setGrpCode("");
      setGrpName("");
      setGrpDesc("");
      setGrpActive(true);
      setGrpSortOrder((data.permissionGroups.length + 1) * 10);
      setGrpIsSystem(false);
      setMenuPerms(createDefaultMenuMap());
      return;
    }
    setSelectedGroupId(grp.id);
    setGrpCode(grp.code);
    setGrpName(grp.name);
    setGrpDesc(grp.description);
    setGrpActive(grp.isActive);
    setGrpSortOrder(grp.sortOrder);
    setGrpIsSystem(grp.isSystem);
    const cloned = createDefaultMenuMap();
    for (const item of HR_PERMISSION_MENU_ITEMS) {
      const src = grp.menuPermissions?.[item.key];
      cloned[item.key] = {
        canView: Boolean(src?.canView),
        canEdit: Boolean(src?.canView) && Boolean(src?.canEdit),
      };
    }
    setMenuPerms(cloned);
  };

  useEffect(() => {
    if (!bulkGroupId && data.permissionGroups[0]) {
      setBulkGroupId(data.permissionGroups[0].id);
    }
    if (selectedGroupId > 0) {
      const found = data.permissionGroups.find((g) => g.id === selectedGroupId);
      if (found) loadGroupToForm(found);
    } else if (data.permissionGroups[0] && grpName === "") {
      loadGroupToForm(data.permissionGroups[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.permissionGroups]);

  const isSysAdminGroup = grpCode === "SYS_ADMIN";

  const toggleMenuPerm = (
    key: HrPermissionMenuKey,
    field: "canView" | "canEdit",
    nextVal: boolean
  ) => {
    if (isSysAdminGroup && key === "PERMISSION_ADMIN") return;
    setMenuPerms((prev) => {
      const cur = prev[key] || { canView: false, canEdit: false };
      if (field === "canView") {
        return {
          ...prev,
          [key]: {
            canView: nextVal,
            canEdit: nextVal ? cur.canEdit : false,
          },
        };
      }
      return {
        ...prev,
        [key]: {
          canView: nextVal ? true : cur.canView,
          canEdit: nextVal,
        },
      };
    });
  };

  const setSurfaceAll = (surface: "PC" | "MOBILE", canView: boolean) => {
    setMenuPerms((prev) => {
      const next = { ...prev };
      for (const item of HR_PERMISSION_MENU_ITEMS) {
        if (item.surface !== surface) continue;
        if (isSysAdminGroup && item.key === "PERMISSION_ADMIN") continue;
        next[item.key] = {
          canView,
          canEdit: canView ? next[item.key]?.canEdit ?? false : false,
        };
      }
      return next;
    });
  };

  const handleSaveGroup = async () => {
    if (!canEditPerm) {
      onError("권한관리 편집 권한이 필요합니다.");
      return;
    }
    if (!grpCode.trim() || !grpName.trim()) {
      onError("권한그룹 코드와 그룹명을 입력하십시오.");
      return;
    }
    setBusy(true);
    try {
      const res = await hrApiFetch<{ success: true; id: number }>(
        "/api/hr/permissions",
        {
          method: "POST",
          body: JSON.stringify({
            action: "SAVE_GROUP",
            id: selectedGroupId,
            code: grpCode.trim().toUpperCase(),
            name: grpName.trim(),
            description: grpDesc.trim(),
            isActive: grpActive,
            sortOrder: Number(grpSortOrder || 10),
            menuPermissions: menuPerms,
          }),
        }
      );
      setSelectedGroupId(res.id);
      onNotify("권한그룹 및 메뉴권한이 저장되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "권한그룹 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteGroup = async (id: number) => {
    if (!canEditPerm) {
      onError("권한그룹 삭제 권한이 필요합니다.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/permissions", {
        method: "POST",
        body: JSON.stringify({ action: "DELETE_GROUP", id }),
      });
      if (selectedGroupId === id) loadGroupToForm(null);
      onNotify("권한그룹이 삭제되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "권한그룹 삭제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const activeEmployees = useMemo(
    () => data.directory.filter((e) => e.employmentStatus !== "RESIGNED"),
    [data.directory]
  );

  const filteredEmployees = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return activeEmployees.filter((emp) => {
      if (companyFilter !== "ALL" && String(emp.companyId || "") !== companyFilter) {
        return false;
      }
      if (deptFilter !== "ALL" && emp.departmentName !== deptFilter) {
        return false;
      }
      if (groupFilter !== "ALL") {
        if (groupFilter === "UNASSIGNED" && emp.permissionGroupId !== null) {
          return false;
        }
        if (
          groupFilter !== "UNASSIGNED" &&
          String(emp.permissionGroupId || "") !== groupFilter
        ) {
          return false;
        }
      }
      if (kw) {
        const hit =
          emp.name.toLowerCase().includes(kw) ||
          emp.employeeNo.toLowerCase().includes(kw) ||
          emp.departmentName.toLowerCase().includes(kw);
        if (!hit) return false;
      }
      return true;
    });
  }, [activeEmployees, companyFilter, deptFilter, groupFilter, keyword]);

  const assignAudit = useMemo(() => {
    const total = activeEmployees.length;
    const assigned = activeEmployees.filter((e) => e.permissionGroupId !== null).length;
    return { total, assigned, unassigned: total - assigned };
  }, [activeEmployees]);

  const handleAssignEmployees = async (groupId: number, empIds: number[]) => {
    if (!canEditPerm) {
      onError("권한그룹 지정 권한이 필요합니다.");
      return;
    }
    if (!groupId || empIds.length === 0) {
      onError("적용할 권한그룹과 대상 임직원을 선택하십시오.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/permissions", {
        method: "POST",
        body: JSON.stringify({
          action: "ASSIGN_EMPLOYEES",
          groupId,
          employeeIds: empIds,
        }),
      });
      setSelectedEmpIds((prev) => prev.filter((id) => !empIds.includes(id)));
      onNotify(`${empIds.length}명의 권한그룹이 지정되었습니다.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "권한그룹 지정에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const allFilteredIds = useMemo(
    () => filteredEmployees.map((e) => e.id),
    [filteredEmployees]
  );
  const isAllSelected =
    allFilteredIds.length > 0 &&
    allFilteredIds.every((id) => selectedEmpIds.includes(id));

  const pcItems = HR_PERMISSION_MENU_ITEMS.filter((m) => m.surface === "PC");
  const mobileItems = HR_PERMISSION_MENU_ITEMS.filter((m) => m.surface === "MOBILE");

  return (
    <div className="flex flex-col gap-3 h-full">
      <div className="hr-subbar p-1.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSubTab("GROUPS")}
          className={`hr-btn ${subTab === "GROUPS" ? "hr-btn-primary" : ""}`}
        >
          <Shield className="w-3.5 h-3.5" />
          <span>권한그룹·메뉴권한</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("ASSIGN")}
          className={`hr-btn ${subTab === "ASSIGN" ? "hr-btn-primary" : ""}`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>임직원별 권한그룹 지정</span>
        </button>
      </div>

      {subTab === "GROUPS" ? (
        <>
          <div className="hr-panel p-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[var(--hr-ink-sub)] whitespace-nowrap">
              권한그룹별로 PC 8개 메뉴 및 모바일 6개 항목의 표시 여부와 편집 권한을 통제합니다.
            </span>
            <button
              type="button"
              disabled={!canEditPerm}
              onClick={() => loadGroupToForm(null)}
              className="hr-btn hr-btn-primary"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>신규 권한그룹</span>
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 flex-1 min-h-[420px]">
            <div className="xl:col-span-5 hr-grid-wrap">
              <table className="hr-grid">
                <thead>
                  <tr>
                    <th className="whitespace-nowrap">조치</th>
                    <th className="whitespace-nowrap">그룹코드</th>
                    <th className="whitespace-nowrap">그룹명</th>
                    <th className="whitespace-nowrap">인원</th>
                    <th className="whitespace-nowrap">구분</th>
                  </tr>
                </thead>
                <tbody>
                  {data.permissionGroups.map((grp) => {
                    const isSel = selectedGroupId === grp.id;
                    return (
                      <tr
                        key={grp.id}
                        onClick={() => loadGroupToForm(grp)}
                        className={
                          isSel
                            ? "!bg-[var(--hr-primary-tint)] cursor-pointer"
                            : "cursor-pointer"
                        }
                      >
                        <td className="whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                loadGroupToForm(grp);
                              }}
                              className={`hr-btn hr-btn-sm ${
                                isSel ? "hr-btn-primary" : ""
                              }`}
                            >
                              편집
                            </button>
                            {canEditPerm && !grp.isSystem ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleDeleteGroup(grp.id);
                                }}
                                className="hr-btn hr-btn-danger hr-btn-sm"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>삭제</span>
                              </button>
                            ) : null}
                          </div>
                        </td>
                        <td className="font-mono whitespace-nowrap">{grp.code}</td>
                        <td className="font-bold whitespace-nowrap">{grp.name}</td>
                        <td className="font-mono text-right whitespace-nowrap">
                          {grp.memberCount}명
                        </td>
                        <td className="whitespace-nowrap">
                          <HrBadge
                            label={grp.isSystem ? "기본" : "사용자"}
                            tone={grp.isSystem ? "accent" : "neutral"}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="xl:col-span-7 hr-panel p-4 flex flex-col justify-between gap-3">
              <div className="flex flex-col gap-3">
                <div className="pb-2 border-b border-[var(--hr-border)] flex items-center justify-between gap-2">
                  <span className="text-sm font-bold whitespace-nowrap">
                    {selectedGroupId > 0
                      ? `권한그룹 편집 · ${grpName || grpCode}`
                      : "신규 권한그룹 등록"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!canEditPerm}
                      onClick={() => setSurfaceAll("PC", true)}
                      className="hr-btn hr-btn-sm"
                    >
                      PC 전체표시
                    </button>
                    <button
                      type="button"
                      disabled={!canEditPerm}
                      onClick={() => setSurfaceAll("PC", false)}
                      className="hr-btn hr-btn-sm"
                    >
                      PC 전체숨김
                    </button>
                    <button
                      type="button"
                      disabled={!canEditPerm}
                      onClick={() => setSurfaceAll("MOBILE", true)}
                      className="hr-btn hr-btn-sm"
                    >
                      모바일 전체표시
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <HrField label="그룹코드" required>
                    <input
                      type="text"
                      value={grpCode}
                      disabled={grpIsSystem}
                      onChange={(e) => setGrpCode(e.target.value)}
                      className="hr-input w-full font-mono uppercase"
                    />
                  </HrField>

                  <HrField label="그룹명" required>
                    <input
                      type="text"
                      value={grpName}
                      onChange={(e) => setGrpName(e.target.value)}
                      className="hr-input w-full"
                    />
                  </HrField>

                  <HrField label="사용상태" required>
                    <select
                      value={grpActive ? "ACTIVE" : "INACTIVE"}
                      disabled={isSysAdminGroup}
                      onChange={(e) => setGrpActive(e.target.value === "ACTIVE")}
                      className="hr-select w-full"
                    >
                      <option value="ACTIVE">사용중</option>
                      <option value="INACTIVE">미사용</option>
                    </select>
                  </HrField>
                </div>

                <HrField label="설명">
                  <input
                    type="text"
                    value={grpDesc}
                    onChange={(e) => setGrpDesc(e.target.value)}
                    className="hr-input w-full"
                  />
                </HrField>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="hr-grid-wrap">
                    <table className="hr-grid">
                      <thead>
                        <tr>
                          <th className="whitespace-nowrap">PC 메뉴</th>
                          <th className="whitespace-nowrap text-center">메뉴 표시</th>
                          <th className="whitespace-nowrap text-center">편집·승인</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pcItems.map((item) => {
                          const g = menuPerms[item.key] || {
                            canView: false,
                            canEdit: false,
                          };
                          const locked =
                            isSysAdminGroup && item.key === "PERMISSION_ADMIN";
                          return (
                            <tr key={item.key}>
                              <td className="font-bold whitespace-nowrap">
                                {item.label}
                              </td>
                              <td className="text-center whitespace-nowrap">
                                <input
                                  type="checkbox"
                                  checked={g.canView}
                                  disabled={!canEditPerm || locked}
                                  onChange={(e) =>
                                    toggleMenuPerm(item.key, "canView", e.target.checked)
                                  }
                                />
                              </td>
                              <td className="text-center whitespace-nowrap">
                                <input
                                  type="checkbox"
                                  checked={g.canEdit}
                                  disabled={!canEditPerm || locked}
                                  onChange={(e) =>
                                    toggleMenuPerm(item.key, "canEdit", e.target.checked)
                                  }
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="hr-grid-wrap">
                    <table className="hr-grid">
                      <thead>
                        <tr>
                          <th className="whitespace-nowrap">모바일 메뉴</th>
                          <th className="whitespace-nowrap text-center">메뉴 표시</th>
                          <th className="whitespace-nowrap text-center">편집·승인</th>
                        </tr>
                      </thead>
                      <tbody>
                        {mobileItems.map((item) => {
                          const g = menuPerms[item.key] || {
                            canView: false,
                            canEdit: false,
                          };
                          return (
                            <tr key={item.key}>
                              <td className="font-bold whitespace-nowrap">
                                {item.label}
                              </td>
                              <td className="text-center whitespace-nowrap">
                                <input
                                  type="checkbox"
                                  checked={g.canView}
                                  disabled={!canEditPerm}
                                  onChange={(e) =>
                                    toggleMenuPerm(item.key, "canView", e.target.checked)
                                  }
                                />
                              </td>
                              <td className="text-center whitespace-nowrap">
                                <input
                                  type="checkbox"
                                  checked={g.canEdit}
                                  disabled={!canEditPerm}
                                  onChange={(e) =>
                                    toggleMenuPerm(item.key, "canEdit", e.target.checked)
                                  }
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-[var(--hr-border)]">
                <button
                  type="button"
                  disabled={busy || !canEditPerm}
                  onClick={() => void handleSaveGroup()}
                  className="hr-btn hr-btn-primary"
                >
                  <Save className="w-4 h-4" />
                  <span>권한 저장</span>
                </button>
              </div>
            </div>
          </div>

          <div className="hr-audit-bar">
            <div className="whitespace-nowrap">
              등록 권한그룹 {data.permissionGroups.length}개 · 전체 임직원{" "}
              {assignAudit.total}명
            </div>
            <div className="whitespace-nowrap text-[var(--hr-ink-sub)]">
              권한그룹별 메뉴 표시 설정 즉시 반영
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-2.5">
              <HrField label="회사(본사·자회사)">
                <select
                  value={companyFilter}
                  onChange={(e) => setCompanyFilter(e.target.value)}
                  className="hr-select w-44"
                >
                  <option value="ALL">전체</option>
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
                  className="hr-select w-36"
                >
                  <option value="ALL">전체</option>
                  {Array.from(
                    new Set(activeEmployees.map((e) => e.departmentName))
                  ).map((dName) => (
                    <option key={dName} value={dName}>
                      {dName}
                    </option>
                  ))}
                </select>
              </HrField>

              <HrField label="현재 권한그룹">
                <select
                  value={groupFilter}
                  onChange={(e) => setGroupFilter(e.target.value)}
                  className="hr-select w-40"
                >
                  <option value="ALL">전체</option>
                  {data.permissionGroups.map((g) => (
                    <option key={g.id} value={String(g.id)}>
                      {g.name}
                    </option>
                  ))}
                  <option value="UNASSIGNED">미지정</option>
                </select>
              </HrField>

              <HrField label="성명·사번 검색">
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  className="hr-input w-40"
                />
              </HrField>
            </div>

            <HrField label="일괄 지정 권한그룹">
              <select
                value={bulkGroupId}
                onChange={(e) => setBulkGroupId(Number(e.target.value))}
                className="hr-select w-44"
              >
                {data.permissionGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </HrField>
          </div>

          <div className="hr-grid-wrap flex-1 min-h-[380px]">
            <table className="hr-grid">
              <thead>
                <tr>
                  <th className="whitespace-nowrap">조치</th>
                  <th className="whitespace-nowrap text-center">
                    <input
                      type="checkbox"
                      checked={isAllSelected}
                      onChange={(e) =>
                        setSelectedEmpIds(e.target.checked ? allFilteredIds : [])
                      }
                    />
                  </th>
                  <th className="whitespace-nowrap">사번</th>
                  <th className="whitespace-nowrap">성명</th>
                  <th className="whitespace-nowrap">소속 회사</th>
                  <th className="whitespace-nowrap">부서</th>
                  <th className="whitespace-nowrap">직급</th>
                  <th className="whitespace-nowrap">현재 권한그룹</th>
                  <th className="whitespace-nowrap">변경 권한그룹</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="text-center text-[var(--hr-ink-muted)] whitespace-nowrap"
                    >
                      대상 임직원 없음
                    </td>
                  </tr>
                ) : (
                  filteredEmployees.map((emp) => {
                    const checked = selectedEmpIds.includes(emp.id);
                    const targetGrpId =
                      rowTargetGroups[emp.id] ??
                      emp.permissionGroupId ??
                      data.permissionGroups[0]?.id ??
                      0;
                    return (
                      <tr key={emp.id}>
                        <td className="whitespace-nowrap">
                          <button
                            type="button"
                            disabled={busy || !canEditPerm || !targetGrpId}
                            onClick={() =>
                              void handleAssignEmployees(targetGrpId, [emp.id])
                            }
                            className="hr-btn hr-btn-primary hr-btn-sm"
                          >
                            적용
                          </button>
                        </td>
                        <td className="text-center whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedEmpIds((prev) =>
                                e.target.checked
                                  ? [...prev, emp.id]
                                  : prev.filter((id) => id !== emp.id)
                              )
                            }
                          />
                        </td>
                        <td className="font-mono whitespace-nowrap">
                          {emp.employeeNo}
                        </td>
                        <td className="font-bold whitespace-nowrap">{emp.name}</td>
                        <td className="whitespace-nowrap text-[var(--hr-ink-sub)]">
                          {emp.companyName || "-"}
                        </td>
                        <td className="whitespace-nowrap">{emp.departmentName}</td>
                        <td className="whitespace-nowrap">{emp.positionName}</td>
                        <td className="whitespace-nowrap">
                          <HrBadge
                            label={emp.permissionGroupName || "미지정"}
                            tone={emp.permissionGroupId ? "accent" : "neutral"}
                          />
                        </td>
                        <td className="whitespace-nowrap">
                          <select
                            value={targetGrpId}
                            onChange={(e) =>
                              setRowTargetGroups((prev) => ({
                                ...prev,
                                [emp.id]: Number(e.target.value),
                              }))
                            }
                            className="hr-select h-7 text-xs w-40"
                          >
                            {data.permissionGroups.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.name}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="hr-audit-bar">
            <div className="flex items-center gap-2 whitespace-nowrap">
              <span>
                전체 재직인원 {assignAudit.total}명 = 권한지정{" "}
                {assignAudit.assigned}명 + 미지정 {assignAudit.unassigned}명
              </span>
              {selectedEmpIds.length > 0 ? (
                <HrBadge label={`선택 ${selectedEmpIds.length}명`} tone="accent" />
              ) : null}
            </div>

            <button
              type="button"
              disabled={
                busy || !canEditPerm || selectedEmpIds.length === 0 || !bulkGroupId
              }
              onClick={() =>
                void handleAssignEmployees(bulkGroupId, selectedEmpIds)
              }
              className="hr-btn hr-btn-primary"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>선택 임직원 권한그룹 일괄적용</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

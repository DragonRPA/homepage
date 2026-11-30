"use client";

import React, { useState, useEffect, useMemo } from "react";
import { 
  Shield, Check, Lock, Save, Plus, Users, 
  Search, RefreshCw, Key, CheckSquare, Square, Info
} from "lucide-react";
import { sortErpItems, formatErpNumber } from "@/lib/erpFormat";
import { SortableTh, useErpTableSort } from "./SortableTh";

interface CustomRole {
  id: number;
  roleCode: string;
  roleName: string;
  description: string | null;
  assignedCount: number;
}

interface RolePermission {
  id: number;
  roleCode: string;
  menuKey: string;
  canView: boolean;
  canSave: boolean;
  canBill?: boolean;
}

interface Employee {
  id: number;
  employeeNo: string;
  name: string;
  department: string;
  position: string;
  duty?: string;
  roleCode?: string;
}

const MENU_DEFS: Array<{ key: string; name: string; category: string; hasBilling?: boolean }> = [
  { key: "org", name: "조직 인사관리", category: "인사" },
  { key: "users", name: "사용자 및 권한", category: "인사" },
  { key: "leave_apply", name: "연차 신청", category: "근태" },
  { key: "leave_manage", name: "연차 관리", category: "근태" },
  { key: "ot_manage", name: "초과근무 관리", category: "근태" },
  { key: "expense_receipt", name: "개인경비 영수증 등록", category: "근태" },
  { key: "work_rules", name: "취업규칙 (표준안)", category: "인사" },
  { key: "approval_inbox", name: "내 결재함", category: "결재" },
  { key: "work_improvement", name: "업무개선 보고서", category: "결재" },
  { key: "approval_rules", name: "결재선 규칙 설정", category: "결재" },
  { key: "bank_matching", name: "은행 입출금 대장", category: "회계" },
  { key: "payroll", name: "급여 정산관리", category: "회계" },
  { key: "customer", name: "고객 관리 (매출처)", category: "거래처" },
  { key: "vendor", name: "매입거래처 관리", category: "거래처" },
  { key: "product", name: "제품 관리", category: "자산관리" },
  { key: "asset", name: "자산 관리", category: "자산관리" },
  { key: "warranty", name: "차대번호 보증관리", category: "자산관리" },
  { key: "rental_maintenance", name: "렌탈 정비·부품관리", category: "자산관리" },
  { key: "outbound_reg", name: "출고등록", category: "입출고관리" },
  { key: "inbound_reg", name: "입고등록", category: "입출고관리" },
  { key: "trade", name: "판매용 (커머스)", category: "영업", hasBilling: true },
  { key: "rental", name: "임대 계약/청구", category: "영업", hasBilling: true },
  { key: "service", name: "용역 관리 (운영/개발)", category: "영업", hasBilling: true },
  { key: "tax_invoice", name: "매입·매출 세금계산서", category: "영업" },
  { key: "cloud_share", name: "클라우드 자료실", category: "영업" },
  { key: "gov_support", name: "정부지원·뉴스·트렌드", category: "영업" },
  { key: "rental_biz_dir", name: "렌탈 사업자 DB (FL·AWP·OA)", category: "영업" },
  { key: "obsidian_vault", name: "옵시디언 노트 (PC·폰 연동)", category: "영업" },
];

export const PermissionsTab: React.FC<{ currentUser: any; onPermissionsChanged?: () => void }> = ({ currentUser, onPermissionsChanged }) => {
  const userRoleUpper = String(currentUser?.role || "").toUpperCase();
  const userRoleCodeUpper = String(currentUser?.roleCode || "").toUpperCase();
  const isAdmin =
    userRoleUpper === "ADMIN" ||
    userRoleUpper === "SUPER_ADMIN" ||
    userRoleUpper === "MANAGER" ||
    userRoleCodeUpper === "ADMIN" ||
    userRoleCodeUpper === "MANAGER" ||
    userRoleCodeUpper === "HR_STAFF" ||
    currentUser?.loginId === "admin";

  const [activeSubTab, setActiveSubTab] = useState<"ROLES" | "USERS">("ROLES");
  const [roles, setRoles] = useState<CustomRole[]>([]);
  const [permissions, setPermissions] = useState<RolePermission[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedRoleCode, setSelectedRoleCode] = useState<string>("ADMIN");
  const [loading, setLoading] = useState(false);

  // Editable permission matrix for selected role
  const [workingPerms, setWorkingPerms] = useState<
    Record<string, { canView: boolean; canSave: boolean; canBill: boolean }>
  >({});
  const [isDirty, setIsDirty] = useState(false);

  // New Role Modal
  const [newRoleModal, setNewRoleModal] = useState(false);
  const [newRoleCode, setNewRoleCode] = useState("");
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleDesc, setNewRoleDesc] = useState("");

  // Employee search
  const [userSearch, setUserSearch] = useState("");
  const [userDeptFilter, setUserDeptFilter] = useState("ALL");

  const [toastMessage, setToastMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToastMessage({ type, text });
    setTimeout(() => setToastMessage(null), 3000);
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [permRes, empRes] = await Promise.all([
        fetch("/api/erp/permissions", { cache: "no-store" }),
        fetch("/api/erp/employees", { cache: "no-store" }),
      ]);
      const permData = await permRes.json();
      const empData = await empRes.json();

      if (permData.success) {
        setRoles(permData.roles || []);
        setPermissions(permData.permissions || []);
        if (permData.roles?.length > 0 && !selectedRoleCode) {
          setSelectedRoleCode(permData.roles[0].roleCode);
        }
      }
      if (empData.success) {
        setEmployees(empData.employees || []);
      }
    } catch (err: any) {
      showToast("권한 데이터 로드 실패: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Update working permissions when selected role or permissions change
  useEffect(() => {
    if (!selectedRoleCode) return;
    const currentRolePerms = permissions.filter((p) => p.roleCode === selectedRoleCode);
    const map: Record<string, { canView: boolean; canSave: boolean; canBill: boolean }> = {};

    MENU_DEFS.forEach((m) => {
      const found = currentRolePerms.find((p) => p.menuKey === m.key);
      map[m.key] = {
        canView: found ? Boolean(found.canView) : false,
        canSave: found ? Boolean(found.canSave) : false,
        canBill: found ? Boolean(found.canBill) : false,
      };
    });

    setWorkingPerms(map);
    setIsDirty(false);
  }, [selectedRoleCode, permissions]);

  const saveRolePermsToDb = async (
    roleCode: string,
    permMap: Record<string, { canView: boolean; canSave: boolean; canBill: boolean }>,
    silent = false
  ) => {
    try {
      const permArray = Object.entries(permMap).map(([menuKey, val]) => ({
        menuKey,
        canView: val.canView,
        canSave: val.canSave,
        canBill: Boolean(val.canBill),
      }));

      // Optimistically update local permissions array so switching roles never loses state
      setPermissions((prev) => {
        const others = prev.filter((p) => p.roleCode !== roleCode);
        const updatedForRole: RolePermission[] = permArray.map((p, idx) => ({
          id: idx + 1,
          roleCode,
          menuKey: p.menuKey,
          canView: p.canView,
          canSave: p.canSave,
          canBill: p.canBill,
        }));
        return [...others, ...updatedForRole];
      });

      const res = await fetch("/api/erp/permissions", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roleCode,
          permissions: permArray,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "권한 갱신 실패");

      setIsDirty(false);
      if (!silent) {
        showToast(`[${roleCode}] 권한 설정이 저장되었습니다.`);
      }
      if (onPermissionsChanged) onPermissionsChanged();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  const handleToggle = (menuKey: string, field: "canView" | "canSave" | "canBill") => {
    if (!isAdmin) return;
    const curr = workingPerms[menuKey] || { canView: false, canSave: false, canBill: false };
    const nextVal = !curr[field];
    const updatedItem = { ...curr, [field]: nextVal };
    // If saving or billing enabled, view must also be enabled
    if ((field === "canSave" || field === "canBill") && nextVal) {
      updatedItem.canView = true;
    }
    // If view disabled, save and bill must also be disabled
    if (field === "canView" && !nextVal) {
      updatedItem.canSave = false;
      updatedItem.canBill = false;
    }
    const nextMap = { ...workingPerms, [menuKey]: updatedItem };
    setWorkingPerms(nextMap);
    setIsDirty(true);
    saveRolePermsToDb(selectedRoleCode, nextMap, true);
  };

  const handleSelectAll = (field: "canView" | "canSave", val: boolean) => {
    if (!isAdmin) return;
    const updated: Record<string, { canView: boolean; canSave: boolean; canBill: boolean }> = { ...workingPerms };
    MENU_DEFS.forEach((m) => {
      const curr = updated[m.key] || { canView: false, canSave: false, canBill: false };
      if (field === "canSave") {
        updated[m.key] = {
          canView: val ? true : curr.canView,
          canSave: val,
          canBill: m.hasBilling ? val : false,
        };
      } else {
        updated[m.key] = {
          canView: val,
          canSave: val ? curr.canSave : false,
          canBill: val ? curr.canBill : false,
        };
      }
    });
    setWorkingPerms(updated);
    setIsDirty(true);
    saveRolePermsToDb(selectedRoleCode, updated, false);
  };

  const handleSavePerms = async () => {
    await saveRolePermsToDb(selectedRoleCode, workingPerms, false);
  };

  const handleCreateRole = async () => {
    if (!newRoleCode || !newRoleName) {
      showToast("역할 코드와 역할명은 필수입니다.", "error");
      return;
    }
    try {
      const res = await fetch("/api/erp/permissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roleCode: newRoleCode.toUpperCase(),
          roleName: newRoleName,
          description: newRoleDesc,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "역할 생성 실패");

      showToast("신규 역할이 등록되었습니다.");
      setNewRoleModal(false);
      setSelectedRoleCode(newRoleCode.toUpperCase());
      setNewRoleCode("");
      setNewRoleName("");
      setNewRoleDesc("");
      await fetchData();
      if (onPermissionsChanged) onPermissionsChanged();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  const handleAssignRole = async (employeeId: number, roleCode: string) => {
    try {
      const res = await fetch("/api/erp/permissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId, roleCode }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "역할 배정 실패");

      showToast("사원의 권한 역할이 변경되었습니다.");
      await fetchData();
      if (onPermissionsChanged) onPermissionsChanged();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  const { sortKey: userSortKey, sortDir: userSortDir, handleSort: handleUserSort } = useErpTableSort("employeeNo", "asc");
  const menuSort = useErpTableSort("", null);

  const renderSortTh = (label: string, colKey: string, align: "left" | "right" | "center" = "left") => (
    <SortableTh
      label={label}
      colKey={colKey}
      sortKey={userSortKey}
      sortDir={userSortDir}
      onSort={handleUserSort}
      align={align}
      className="py-2.5 px-3 hover:bg-[#d0c6b4] dark:hover:bg-slate-700/60"
      iconClassName="w-3.5 h-3.5 text-[#1d4ed8] dark:text-blue-400"
    />
  );

  const sortedMenuDefs = useMemo(() => {
    return sortErpItems(MENU_DEFS, menuSort.sortKey, menuSort.sortDir, (m, key) => {
      if (key === "canView") return Boolean(workingPerms[m.key]?.canView);
      if (key === "canSave") return Boolean(workingPerms[m.key]?.canSave);
      if (key === "canBill") return m.hasBilling ? Boolean(workingPerms[m.key]?.canBill) : null;
      return (m as Record<string, unknown>)[key];
    });
  }, [menuSort.sortKey, menuSort.sortDir, workingPerms]);

  const filteredEmployees = employees.filter((emp) => {
    if (userDeptFilter !== "ALL" && emp.department !== userDeptFilter) return false;
    if (userSearch.trim()) {
      const q = userSearch.trim().toLowerCase();
      return (
        emp.name.toLowerCase().includes(q) ||
        emp.employeeNo.toLowerCase().includes(q) ||
        (emp.duty || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const sortedFilteredEmployees = useMemo(() => {
    return sortErpItems(filteredEmployees, userSortKey, userSortDir);
  }, [filteredEmployees, userSortKey, userSortDir]);

  return (
    <div className="flex flex-col h-full bg-[#ebe5d8] text-[#0f172a] dark:bg-slate-950 dark:text-slate-100 overflow-hidden font-sans">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-2 rounded shadow-lg text-xs font-bold border ${
            toastMessage.type === "success"
              ? "bg-[#ecfdf5] border-[#047857] text-[#065f46]"
              : "bg-[#fef2f2] border-[#dc2626] text-[#b91c1c]"
          }`}
        >
          {toastMessage.text}
        </div>
      )}

      {/* Top Header & Sub-Navigation */}
      <div className="p-3 bg-[#e2dbcd] border-b border-[#b5a894] dark:bg-slate-900 dark:border-slate-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 bg-[#dcd4c4] p-1 rounded border border-[#b5a894] dark:bg-slate-800 dark:border-slate-700">
            <button
              onClick={() => setActiveSubTab("ROLES")}
              className={`px-3 py-1 text-xs font-bold rounded transition ${
                activeSubTab === "ROLES"
                  ? "bg-[#1d4ed8] text-white shadow-xs"
                  : "text-[#334155] hover:text-[#0f172a] dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              역할 권한 매트릭스 ({formatErpNumber(roles.length)}개 역할)
            </button>
            <button
              onClick={() => setActiveSubTab("USERS")}
              className={`px-3 py-1 text-xs font-bold rounded transition ${
                activeSubTab === "USERS"
                  ? "bg-[#1d4ed8] text-white shadow-xs"
                  : "text-[#334155] hover:text-[#0f172a] dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              사원 권한 배정 ({formatErpNumber(employees.length)}명)
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchData}
            disabled={loading}
            className="p-1.5 bg-[#dcd4c4] hover:bg-[#d0c6b4] text-[#0f172a] rounded border border-[#b5a894] transition dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
            title="새로고침"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>

          {isAdmin && activeSubTab === "ROLES" && (
            <>
              <button
                onClick={() => {
                  setNewRoleCode("");
                  setNewRoleName("");
                  setNewRoleDesc("");
                  setNewRoleModal(true);
                }}
                className="px-3 py-1.5 bg-[#dcd4c4] hover:bg-[#d0c6b4] text-[#0f172a] text-xs font-bold rounded flex items-center gap-1.5 border border-[#b5a894] shadow-xs transition dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>신규 역할 생성</span>
              </button>

              <button
                onClick={handleSavePerms}
                className="px-4 py-1.5 text-xs font-bold rounded flex items-center gap-1.5 shadow-xs transition bg-[#1d4ed8] hover:bg-[#1e40af] text-white"
              >
                <Save className="w-3.5 h-3.5" />
                <span>권한 변경사항 저장</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Body */}
      <div className="flex-1 overflow-hidden p-4">
        {activeSubTab === "ROLES" ? (
          <div className="grid grid-cols-12 gap-4 h-full">
            {/* Left: Role List (3 cols) */}
            <div className="col-span-12 md:col-span-4 lg:col-span-3 bg-[#f4efe4] border border-[#b5a894] rounded p-3 flex flex-col gap-2 overflow-y-auto shadow-xs dark:bg-slate-900 dark:border-slate-800">
              <span className="text-xs font-bold text-[#334155] dark:text-slate-400 uppercase tracking-wider mb-1">
                역할(Role) 마스터
              </span>
              {roles.map((r) => (
                <button
                  key={r.roleCode}
                  onClick={() => setSelectedRoleCode(r.roleCode)}
                  className={`p-3 rounded text-left border transition flex flex-col gap-1 ${
                    selectedRoleCode === r.roleCode
                      ? "bg-[#dbeafe] border-l-4 border-[#1d4ed8] text-[#0f172a] shadow-xs"
                      : "bg-[#ebe5d8] border border-[#b5a894] text-[#0f172a] hover:bg-[#ede6d6] dark:bg-slate-950/60 dark:border-slate-800 dark:text-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs">{r.roleName}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#dcd4c4] text-[#1d4ed8] border border-[#b5a894] dark:bg-slate-800 dark:text-blue-400 dark:border-slate-700 font-bold">
                      {r.roleCode}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#475569] dark:text-slate-400 line-clamp-2">
                    {r.description || "설명 없음"}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-[#475569] dark:text-slate-500">
                    <span>배정 인원</span>
                    <span className="font-bold text-[#0f172a] dark:text-slate-300 font-mono">{formatErpNumber(r.assignedCount || 0)}명</span>
                  </div>
                </button>
              ))}
            </div>

            {/* Right: Menu Permission Matrix (9 cols) */}
            <div className="col-span-12 md:col-span-8 lg:col-span-9 bg-[#ebe5d8] border border-[#b5a894] rounded flex flex-col overflow-hidden shadow-xs dark:bg-slate-900 dark:border-slate-800">
              <div className="p-3 bg-[#e2dbcd] border-b border-[#b5a894] dark:bg-slate-800/80 dark:border-slate-700 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#1d4ed8] dark:text-blue-400" />
                  <span className="text-xs font-bold text-[#0f172a] dark:text-slate-200">
                    [{selectedRoleCode}] 메뉴별 접근 및 조작 권한 설정
                  </span>
                </div>

                {isAdmin && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleSelectAll("canView", true)}
                      className="px-2 py-1 text-[11px] bg-[#dcd4c4] hover:bg-[#d0c6b4] text-[#0f172a] rounded border border-[#b5a894] font-medium transition dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                    >
                      전체 조회 허용
                    </button>
                    <button
                      onClick={() => handleSelectAll("canSave", true)}
                      className="px-2 py-1 text-[11px] bg-[#dcd4c4] hover:bg-[#d0c6b4] text-[#0f172a] rounded border border-[#b5a894] font-medium transition dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                    >
                      전체 저장 허용
                    </button>
                    <button
                      onClick={() => handleSelectAll("canView", false)}
                      className="px-2 py-1 text-[11px] bg-[#dcd4c4] hover:bg-[#d0c6b4] text-[#0f172a] rounded border border-[#b5a894] font-medium transition dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                    >
                      전체 해제
                    </button>
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-[#e2dbcd] text-[#0f172a] uppercase tracking-wider font-semibold border-b border-[#b5a894] sticky top-0 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                    <tr>
                      <SortableTh
                        label="카테고리"
                        colKey="category"
                        sortKey={menuSort.sortKey}
                        sortDir={menuSort.sortDir}
                        onSort={menuSort.handleSort}
                        className="py-2.5 px-3 hover:bg-[#d0c6b4] dark:hover:bg-slate-700/60"
                        iconClassName="w-3.5 h-3.5 text-[#1d4ed8] dark:text-blue-400"
                      />
                      <SortableTh
                        label="메뉴명 (기능 모듈)"
                        colKey="name"
                        sortKey={menuSort.sortKey}
                        sortDir={menuSort.sortDir}
                        onSort={menuSort.handleSort}
                        className="py-2.5 px-3 hover:bg-[#d0c6b4] dark:hover:bg-slate-700/60"
                        iconClassName="w-3.5 h-3.5 text-[#1d4ed8] dark:text-blue-400"
                      />
                      <SortableTh
                        label="청구생성 권한 (Bill)"
                        colKey="canBill"
                        sortKey={menuSort.sortKey}
                        sortDir={menuSort.sortDir}
                        onSort={menuSort.handleSort}
                        align="center"
                        className="py-2.5 px-3 w-36 hover:bg-[#d0c6b4] dark:hover:bg-slate-700/60"
                        iconClassName="w-3.5 h-3.5 text-[#1d4ed8] dark:text-blue-400"
                      />
                      <SortableTh
                        label="조회 권한 (View)"
                        colKey="canView"
                        sortKey={menuSort.sortKey}
                        sortDir={menuSort.sortDir}
                        onSort={menuSort.handleSort}
                        align="center"
                        className="py-2.5 px-3 w-28 hover:bg-[#d0c6b4] dark:hover:bg-slate-700/60"
                        iconClassName="w-3.5 h-3.5 text-[#1d4ed8] dark:text-blue-400"
                      />
                      <SortableTh
                        label="저장/수정 권한 (Save)"
                        colKey="canSave"
                        sortKey={menuSort.sortKey}
                        sortDir={menuSort.sortDir}
                        onSort={menuSort.handleSort}
                        align="center"
                        className="py-2.5 px-3 w-28 hover:bg-[#d0c6b4] dark:hover:bg-slate-700/60"
                        iconClassName="w-3.5 h-3.5 text-[#1d4ed8] dark:text-blue-400"
                      />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#c4b6a0] dark:divide-slate-800">
                    {sortedMenuDefs.map((m) => {
                      const cur = workingPerms[m.key] || { canView: false, canSave: false, canBill: false };
                      return (
                        <tr key={m.key} className="hover:bg-[#f4efe4] dark:hover:bg-slate-800/40 transition">
                          <td className="py-2 px-3 text-[#475569] dark:text-slate-400 font-medium">
                            <span className="px-2 py-0.5 rounded text-[10px] bg-[#dcd4c4] border border-[#b5a894] text-[#0f172a] dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300">
                              {m.category}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-semibold text-[#0f172a] dark:text-slate-200">
                            {m.name}
                          </td>
                          <td className="py-2 px-3 text-center">
                            {m.hasBilling ? (
                              <button
                                onClick={() => handleToggle(m.key, "canBill")}
                                disabled={!isAdmin}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold transition ${
                                  cur.canBill
                                    ? "bg-[#7c3aed] text-white shadow-xs"
                                    : "bg-[#dcd4c4] text-[#475569] hover:bg-[#d0c6b4] border border-[#b5a894] dark:bg-slate-800 dark:text-slate-500 dark:hover:bg-slate-700"
                                }`}
                                title="청구 생성 및 세금계산서 발행 요청 권한"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>청구생성</span>
                              </button>
                            ) : (
                              <span className="text-[11px] text-[#94a3b8]">-</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <button
                              onClick={() => handleToggle(m.key, "canView")}
                              disabled={!isAdmin}
                              className={`p-1.5 rounded transition ${
                                cur.canView
                                  ? "bg-[#1d4ed8] text-white shadow-xs"
                                  : "bg-[#dcd4c4] text-[#475569] hover:bg-[#d0c6b4] border border-[#b5a894] dark:bg-slate-800 dark:text-slate-500 dark:hover:bg-slate-700"
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </td>
                          <td className="py-2 px-3 text-center">
                            <button
                              onClick={() => handleToggle(m.key, "canSave")}
                              disabled={!isAdmin}
                              className={`p-1.5 rounded transition ${
                                cur.canSave
                                  ? "bg-[#047857] text-white shadow-xs"
                                  : "bg-[#dcd4c4] text-[#475569] hover:bg-[#d0c6b4] border border-[#b5a894] dark:bg-slate-800 dark:text-slate-500 dark:hover:bg-slate-700"
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-[#ebe5d8] border border-[#b5a894] rounded flex flex-col h-full overflow-hidden shadow-xs dark:bg-slate-900 dark:border-slate-800">
            {/* Filter */}
            <div className="p-3 bg-[#e2dbcd] border-b border-[#b5a894] dark:bg-slate-800/80 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-[#475569] dark:text-slate-400" />
                  <input
                    type="text"
                    placeholder="사원명 / 사번 검색"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    className="bg-[#f4efe4] border border-[#b5a894] text-xs text-[#0f172a] pl-8 pr-3 py-1.5 rounded w-48 focus:outline-none focus:border-[#1d4ed8] dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200"
                  />
                </div>
              </div>
              <span className="text-xs text-[#334155] dark:text-slate-400 font-bold">
                총 {formatErpNumber(filteredEmployees.length)}명
              </span>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-[#e2dbcd] text-[#0f172a] uppercase tracking-wider font-semibold border-b border-[#b5a894] sticky top-0 z-10 select-none dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                  <tr>
                    {renderSortTh("사번", "employeeNo")}
                    {renderSortTh("성명", "name")}
                    {renderSortTh("소속 부서", "department")}
                    {renderSortTh("직급 / 직책", "position")}
                    {renderSortTh("현재 배정된 권한 역할", "roleCode")}
                    <th className="py-2.5 px-3 text-center whitespace-nowrap">권한 역할 변경</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#c4b6a0] dark:divide-slate-800">
                  {sortedFilteredEmployees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-[#f4efe4] dark:hover:bg-slate-800/40 transition">
                      <td className="py-2 px-3 font-mono text-[#475569] dark:text-slate-400">{emp.employeeNo}</td>
                      <td className="py-2 px-3 font-bold text-[#0f172a] dark:text-slate-100">{emp.name}</td>
                      <td className="py-2 px-3 text-[#334155] dark:text-slate-300">{emp.department}</td>
                      <td className="py-2 px-3 text-[#334155] dark:text-slate-300">
                        {emp.position} {emp.duty ? `(${emp.duty})` : ""}
                      </td>
                      <td className="py-2 px-3">
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#dbeafe] border border-[#bfdbfe] text-[#1e40af] dark:bg-blue-950/60 dark:border-blue-800 dark:text-blue-300">
                          {emp.roleCode || "EMPLOYEE"}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-center">
                        {isAdmin ? (
                          <select
                            value={emp.roleCode || "EMPLOYEE"}
                            onChange={(e) => handleAssignRole(emp.id, e.target.value)}
                            className="bg-[#f4efe4] border border-[#b5a894] text-xs text-[#0f172a] px-2 py-1 rounded focus:outline-none focus:border-[#1d4ed8] dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200"
                          >
                            {roles.map((r) => (
                              <option key={r.roleCode} value={r.roleCode}>
                                {r.roleName} ({r.roleCode})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-[#475569] dark:text-slate-500 text-[11px]">수정 권한 없음</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Create Role Modal */}
      {newRoleModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#ebe5d8] border-2 border-[#b5a894] rounded-lg p-5 w-full max-w-md shadow-2xl text-[#0f172a] dark:bg-slate-900 dark:border-slate-800 dark:text-white">
            <h2 className="text-sm font-bold text-[#0f172a] dark:text-slate-100 mb-4 pb-2 border-b border-[#b5a894] dark:border-slate-800">
              신규 역할(Role) 등록
            </h2>
            <div className="space-y-3">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-[#334155] dark:text-slate-400">역할 코드 (영문 대문자)</label>
                <input
                  type="text"
                  value={newRoleCode}
                  onChange={(e) => setNewRoleCode(e.target.value)}
                  placeholder="예: AUDITOR"
                  className="bg-[#f4efe4] border border-[#b5a894] text-xs text-[#0f172a] px-3 py-2 rounded focus:outline-none focus:border-[#1d4ed8] dark:bg-slate-950 dark:border-slate-800 dark:text-slate-200"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-[#334155] dark:text-slate-400">역할 명칭</label>
                <input
                  type="text"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="예: 내부감사 담당자"
                  className="bg-[#f4efe4] border border-[#b5a894] text-xs text-[#0f172a] px-3 py-2 rounded focus:outline-none focus:border-[#1d4ed8] dark:bg-slate-950 dark:border-slate-800 dark:text-slate-200"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-[#334155] dark:text-slate-400">역할 설명</label>
                <textarea
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  placeholder="역할에 대한 상세 권한 설명"
                  rows={3}
                  className="bg-[#f4efe4] border border-[#b5a894] text-xs text-[#0f172a] px-3 py-2 rounded focus:outline-none focus:border-[#1d4ed8] dark:bg-slate-950 dark:border-slate-800 dark:text-slate-200"
                />
              </div>
            </div>

            <div className="mt-5 pt-3 border-t border-[#b5a894] dark:border-slate-800 flex justify-end gap-2">
              <button
                onClick={() => setNewRoleModal(false)}
                className="px-3 py-1.5 text-xs text-[#0f172a] bg-[#dcd4c4] hover:bg-[#d0c6b4] rounded border border-[#b5a894] font-bold transition dark:bg-slate-800 dark:text-slate-400 dark:hover:text-slate-200 dark:border-slate-700"
              >
                취소
              </button>
              <button
                onClick={handleCreateRole}
                className="px-4 py-1.5 text-xs font-bold text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded shadow-xs transition"
              >
                등록
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

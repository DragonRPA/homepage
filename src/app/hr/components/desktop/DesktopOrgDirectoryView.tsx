"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowLeftRight, Building2, Download, Edit3, FolderTree, MapPin, Plus, Save, Search, Trash2, UserCheck, UserPlus, Users, Wifi, X } from "lucide-react";
import { exportHrRowsToXlsx, hrApiFetch } from "@/lib/hrClientApi";
import { getKstTodayYmd, resolveEffectiveWorkRule, toIpWildcardBand } from "@/lib/hrStandaloneDomain";
import {
  HR_COMPANY_TYPE_LABELS,
  HR_DEPT_ATTENDANCE_MODE_LABELS,
  HR_EMPLOYMENT_STATUS_LABELS,
  HR_EMPLOYMENT_TYPE_LABELS,
  HR_ROLE_LABELS,
  HR_RULE_SOURCE_LABELS,
  HR_WAGE_TYPE_LABELS,
  type HrDepartment,
  type HrDeptAttendanceMode,
  type HrEmployeeCard,
  type HrEmploymentStatus,
  type HrEmploymentType,
  type HrRoleCode,
  type HrWageType,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";
import { DesktopCompanyManagePanel } from "./DesktopCompanyManagePanel";
import { DesktopPersonnelMovementPanel } from "./DesktopPersonnelMovementPanel";
import { DesktopDepartmentApproverPanel } from "./DesktopDepartmentApproverPanel";
import type { HrDesktopViewProps } from "./DesktopAttendanceLedgerView";

const HrLocationMap = dynamic(() => import("../shared/HrLocationMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[200px] rounded border border-[var(--hr-border)] flex items-center justify-center text-xs text-[var(--hr-ink-muted)]">
      지도 불러오는 중
    </div>
  ),
});

interface DeptTreeNode extends HrDepartment {
  children: DeptTreeNode[];
}

function buildDepartmentTree(departments: HrDepartment[]): DeptTreeNode[] {
  const map = new Map<number, DeptTreeNode>();
  for (const d of departments) {
    map.set(d.id, { ...d, children: [] });
  }
  const roots: DeptTreeNode[] = [];
  map.forEach((node) => {
    if (node.parentId && map.has(node.parentId)) {
      map.get(node.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  });
  return roots;
}

export function DesktopOrgDirectoryView({
  data,
  onRefresh,
  onError,
  onNotify,
}: HrDesktopViewProps) {
  const isManagerOrAdmin =
    data.user.roleCode === "ADMIN" || data.user.roleCode === "MANAGER";

  const [subTab, setSubTab] = useState<
    "COMPANIES" | "ORG_CARD" | "MOVEMENTS" | "APPROVERS" | "DIRECTORY"
  >("ORG_CARD");
  const [busy, setBusy] = useState(false);

  // 탭 1: 조직도 + 부서원 + 인사카드 상태
  const [companyFilter, setCompanyFilter] = useState<string>("ALL");
  const [selectedDeptId, setSelectedDeptId] = useState<number | "ALL">("ALL");
  const [empStatusFilter, setEmpStatusFilter] = useState<
    "ALL" | HrEmploymentStatus
  >("ALL");
  const [orgKeyword, setOrgKeyword] = useState("");
  const [editingEmpId, setEditingEmpId] = useState<number>(data.myCard.id);

  // 인사카드 폼 필드
  const [empCompanyId, setEmpCompanyId] = useState<string>("");
  const [empNo, setEmpNo] = useState("");
  const [empLoginId, setEmpLoginId] = useState("");
  const [empPassword, setEmpPassword] = useState("");
  const [empName, setEmpName] = useState("");
  const [empDeptId, setEmpDeptId] = useState<string>("");
  const [empPosition, setEmpPosition] = useState("사원");
  const [empDuty, setEmpDuty] = useState("팀원");
  const [empRole, setEmpRole] = useState<HrRoleCode>("EMPLOYEE");
  const [empStatus, setEmpStatus] = useState<HrEmploymentStatus>("ACTIVE");
  const [empType, setEmpType] = useState<HrEmploymentType>("REGULAR");
  const [empWageType, setEmpWageType] = useState<HrWageType>("MONTHLY");
  const [empWorkLocId, setEmpWorkLocId] = useState<string>("");
  const [empExtraWorkLocIds, setEmpExtraWorkLocIds] = useState<number[]>([]);
  const [extraLocPickerOpen, setExtraLocPickerOpen] = useState(false);
  const [empScheduleId, setEmpScheduleId] = useState<string>("");
  const [empHireDate, setEmpHireDate] = useState(() => getKstTodayYmd());
  const [empResignDate, setEmpResignDate] = useState("");
  const [empEmail, setEmpEmail] = useState("");
  const [empPhone, setEmpPhone] = useState("");
  const [empExt, setEmpExt] = useState("");
  const [empResidentNo, setEmpResidentNo] = useState("900101-1******");
  const [empBaseSalary, setEmpBaseSalary] = useState<number>(3500000);
  const [empHourlyWage, setEmpHourlyWage] = useState<number>(0);
  const [empDailyWage, setEmpDailyWage] = useState<number>(0);
  const [empFixedOtHours, setEmpFixedOtHours] = useState<number>(0);
  const [empContractStart, setEmpContractStart] = useState<string>("");
  const [empContractEnd, setEmpContractEnd] = useState<string>("");
  const [empContractBreak, setEmpContractBreak] = useState<string>("");
  const [empContractDailyMin, setEmpContractDailyMin] = useState<string>("");
  const [empContractWeeklyHrs, setEmpContractWeeklyHrs] = useState<string>("");
  const [empOtApprovalReq, setEmpOtApprovalReq] = useState<boolean>(true);
  const [empMealAllow, setEmpMealAllow] = useState<number>(200000);
  const [empPosAllow, setEmpPosAllow] = useState<number>(0);
  const [empBankName, setEmpBankName] = useState("기업은행");
  const [empBankAccount, setEmpBankAccount] = useState("010-******-01-011");
  const [empLeaveGranted, setEmpLeaveGranted] = useState<number>(15);
  const [empEmergency, setEmpEmergency] = useState("");
  const [empAddress, setEmpAddress] = useState("");

  // 부서 추가·편집 모달 상태
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [deptEditId, setDeptEditId] = useState<number>(0);
  const [deptCompanyId, setDeptCompanyId] = useState<string>("");
  const [deptName, setDeptName] = useState("");
  const [deptCode, setDeptCode] = useState("");
  const [deptParentId, setDeptParentId] = useState<string>("");
  const [deptLeaderId, setDeptLeaderId] = useState<string>("");
  const [deptAttendanceMode, setDeptAttendanceMode] =
    useState<HrDeptAttendanceMode>("STANDARD");
  const [deptSortOrder, setDeptSortOrder] = useState<number>(10);
  const [deptAddress, setDeptAddress] = useState("");
  const [deptLat, setDeptLat] = useState<string>("");
  const [deptLng, setDeptLng] = useState<string>("");
  const [deptRadius, setDeptRadius] = useState<number>(30);
  const [deptIpsText, setDeptIpsText] = useState("");
  const [deptWifiSsidsText, setDeptWifiSsidsText] = useState("");
  const [deptGpsBusy, setDeptGpsBusy] = useState(false);
  const [deptGeoBusy, setDeptGeoBusy] = useState(false);

  // 탭 2: 전사 구성원 디렉토리 필터
  const [dirDeptFilter, setDirDeptFilter] = useState<string>("ALL");
  const [dirTodayFilter, setDirTodayFilter] = useState<string>("ALL");
  const [dirKeyword, setDirKeyword] = useState<string>("");

  const mergedCards: HrEmployeeCard[] = useMemo(() => {
    if (isManagerOrAdmin && data.employeeCards.length > 0) {
      return data.employeeCards;
    }
    return data.directory.map((pub) => {
      if (pub.id === data.myCard.id) return data.myCard;
      return {
        ...pub,
        residentNoMasked: "비공개",
        baseSalary: 0,
        hourlyWage: 0,
        dailyWage: 0,
        mealAllowance: 0,
        positionAllowance: 0,
        contractStartTime: "",
        contractEndTime: "",
        contractBreakMinutes: null,
        contractDailyMinutes: null,
        contractWeeklyHours: null,
        fixedOtHours: 0,
        otApprovalRequired: true,
        bankName: "-",
        bankAccountMasked: "-",
        emergencyContact: "-",
        address: "-",
        annualLeaveGranted: 0,
        annualLeaveUsed: 0,
        annualLeaveRemaining: 0,
        resignDate: "",
      };
    });
  }, [isManagerOrAdmin, data.employeeCards, data.directory, data.myCard]);

  const loadCardToForm = (card: HrEmployeeCard | null) => {
    if (!card) {
      const nextSeq = String(mergedCards.length + 1).padStart(3, "0");
      const year = getKstTodayYmd().slice(0, 4);
      setEditingEmpId(0);
      setEmpCompanyId(
        companyFilter !== "ALL"
          ? companyFilter
          : data.companies[0]
          ? String(data.companies[0].id)
          : ""
      );
      setEmpNo(`HR-${year}-${nextSeq}`);
      setEmpLoginId("");
      setEmpPassword("hr1234!");
      setEmpName("");
      setEmpDeptId(
        typeof selectedDeptId === "number" && selectedDeptId > 0
          ? String(selectedDeptId)
          : filteredDepartments[0]
          ? String(filteredDepartments[0].id)
          : ""
      );
      setEmpPosition("사원");
      setEmpDuty("팀원");
      setEmpRole("EMPLOYEE");
      setEmpStatus("ACTIVE");
      setEmpType("REGULAR");
      setEmpWageType("MONTHLY");
      setEmpWorkLocId("");
      setEmpExtraWorkLocIds([]);
      setExtraLocPickerOpen(false);
      setEmpScheduleId(
        data.schedules[0] ? String(data.schedules[0].id) : ""
      );
      setEmpHireDate(getKstTodayYmd());
      setEmpResignDate("");
      setEmpEmail("");
      setEmpPhone("");
      setEmpExt("");
      setEmpResidentNo("950101-1******");
      setEmpBaseSalary(3500000);
      setEmpHourlyWage(0);
      setEmpDailyWage(0);
      setEmpFixedOtHours(0);
      setEmpContractStart("");
      setEmpContractEnd("");
      setEmpContractBreak("");
      setEmpContractDailyMin("");
      setEmpContractWeeklyHrs("");
      setEmpOtApprovalReq(true);
      setEmpMealAllow(200000);
      setEmpPosAllow(0);
      setEmpBankName("기업은행");
      setEmpBankAccount("010-******-01-011");
      setEmpLeaveGranted(15);
      setEmpEmergency("");
      setEmpAddress("");
      return;
    }

    setEditingEmpId(card.id);
    setEmpCompanyId(card.companyId !== null ? String(card.companyId) : "");
    setEmpNo(card.employeeNo);
    setEmpLoginId(card.loginId);
    setEmpPassword("");
    setEmpName(card.name);
    setEmpDeptId(card.departmentId !== null ? String(card.departmentId) : "");
    setEmpPosition(card.positionName);
    setEmpDuty(card.dutyName);
    setEmpRole(card.roleCode);
    setEmpStatus(card.employmentStatus);
    setEmpType(card.employmentType || "REGULAR");
    setEmpWageType(card.wageType || "MONTHLY");
    setEmpWorkLocId(card.workLocationId !== null ? String(card.workLocationId) : "");
    const primaryId = card.workLocationId;
    const extras = (card.workLocationIds ?? []).filter(
      (lid) => lid !== primaryId
    );
    setEmpExtraWorkLocIds(extras);
    setExtraLocPickerOpen(extras.length > 0);
    setEmpScheduleId(card.scheduleId !== null ? String(card.scheduleId) : "");
    setEmpHireDate(card.hireDate);
    setEmpResignDate(card.resignDate || "");
    setEmpEmail(card.email);
    setEmpPhone(card.phone);
    setEmpExt(card.officeExt);
    setEmpResidentNo(card.residentNoMasked);
    setEmpBaseSalary(card.baseSalary);
    setEmpHourlyWage(card.hourlyWage || 0);
    setEmpDailyWage(card.dailyWage || 0);
    setEmpFixedOtHours(card.fixedOtHours || 0);
    setEmpContractStart(card.contractStartTime || "");
    setEmpContractEnd(card.contractEndTime || "");
    setEmpContractBreak(
      card.contractBreakMinutes !== null && card.contractBreakMinutes !== undefined
        ? String(card.contractBreakMinutes)
        : ""
    );
    setEmpContractDailyMin(
      card.contractDailyMinutes !== null && card.contractDailyMinutes !== undefined
        ? String(card.contractDailyMinutes)
        : ""
    );
    setEmpContractWeeklyHrs(
      card.contractWeeklyHours !== null && card.contractWeeklyHours !== undefined
        ? String(card.contractWeeklyHours)
        : ""
    );
    setEmpOtApprovalReq(Boolean(card.otApprovalRequired ?? true));
    setEmpMealAllow(card.mealAllowance);
    setEmpPosAllow(card.positionAllowance);
    setEmpBankName(card.bankName);
    setEmpBankAccount(card.bankAccountMasked);
    setEmpLeaveGranted(card.annualLeaveGranted);
    setEmpEmergency(card.emergencyContact);
    setEmpAddress(card.address);
  };

  useEffect(() => {
    if (editingEmpId > 0) {
      const target = mergedCards.find((c) => c.id === editingEmpId);
      if (target) {
        loadCardToForm(target);
      }
    }
  }, [mergedCards]);

  const selectedCompany = useMemo(() => {
    if (companyFilter === "ALL") return null;
    const cid = Number(companyFilter);
    return data.companies.find((c) => c.id === cid) ?? null;
  }, [data.companies, companyFilter]);

  const isSubsidiarySelected = selectedCompany?.companyType === "SUBSIDIARY";
  const canViewAllDepts = !isSubsidiarySelected;

  const filteredDepartments = useMemo(() => {
    if (companyFilter === "ALL") return data.departments;
    const cid = Number(companyFilter);
    return data.departments.filter((d) => d.companyId === cid);
  }, [data.departments, companyFilter]);

  const companyScopedCardsCount = useMemo(() => {
    if (companyFilter === "ALL") return mergedCards.length;
    return mergedCards.filter((c) => String(c.companyId || "") === companyFilter).length;
  }, [mergedCards, companyFilter]);

  useEffect(() => {
    if (isSubsidiarySelected) {
      const hasCurrent =
        selectedDeptId !== "ALL" &&
        filteredDepartments.some((d) => d.id === selectedDeptId);
      if (!hasCurrent) {
        setSelectedDeptId(filteredDepartments[0]?.id ?? -1);
      }
    } else if (
      selectedDeptId !== "ALL" &&
      !filteredDepartments.some((d) => d.id === selectedDeptId)
    ) {
      setSelectedDeptId("ALL");
    }
  }, [isSubsidiarySelected, filteredDepartments, selectedDeptId]);

  const deptTree = useMemo(
    () => buildDepartmentTree(filteredDepartments),
    [filteredDepartments]
  );

  const descendantDeptIds = useMemo(() => {
    if (selectedDeptId === "ALL") return null;
    const set = new Set<number>([selectedDeptId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const d of data.departments) {
        if (d.parentId && set.has(d.parentId) && !set.has(d.id)) {
          set.add(d.id);
          changed = true;
        }
      }
    }
    return set;
  }, [selectedDeptId, data.departments]);

  const filteredCards = useMemo(() => {
    if (isSubsidiarySelected && selectedDeptId === "ALL") {
      return [];
    }
    const kw = orgKeyword.trim().toLowerCase();
    return mergedCards.filter((c) => {
      if (companyFilter !== "ALL" && String(c.companyId || "") !== companyFilter) {
        return false;
      }
      if (descendantDeptIds && (c.departmentId === null || !descendantDeptIds.has(c.departmentId))) {
        return false;
      }
      if (empStatusFilter !== "ALL" && c.employmentStatus !== empStatusFilter) {
        return false;
      }
      if (kw) {
        const hay = `${c.name} ${c.employeeNo} ${c.loginId} ${c.departmentName} ${c.positionName}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [mergedCards, companyFilter, isSubsidiarySelected, selectedDeptId, descendantDeptIds, empStatusFilter, orgKeyword]);

  const cardAudit = useMemo(() => {
    const total = mergedCards.length;
    let active = 0;
    let leave = 0;
    let resigned = 0;
    for (const c of mergedCards) {
      if (c.employmentStatus === "ACTIVE") active += 1;
      else if (c.employmentStatus === "LEAVE") leave += 1;
      else resigned += 1;
    }
    return { total, active, leave, resigned };
  }, [mergedCards]);

  const filteredDirectory = useMemo(() => {
    const kw = dirKeyword.trim().toLowerCase();
    return data.directory.filter((emp) => {
      if (dirDeptFilter !== "ALL" && emp.departmentName !== dirDeptFilter) {
        return false;
      }
      if (dirTodayFilter !== "ALL" && emp.todayStatus !== dirTodayFilter) {
        return false;
      }
      if (kw) {
        const hay = `${emp.name} ${emp.employeeNo} ${emp.departmentName} ${emp.phone} ${emp.email} ${emp.officeExt}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [data.directory, dirDeptFilter, dirTodayFilter, dirKeyword]);

  const dirAudit = useMemo(() => {
    const total = filteredDirectory.length;
    let working = 0;
    let away = 0;
    let other = 0;
    for (const e of filteredDirectory) {
      if (e.todayStatus === "출근중") working += 1;
      else if (
        ["연차", "오전반차", "오후반차", "외근", "재택근무"].includes(
          e.todayStatus
        )
      ) {
        away += 1;
      } else {
        other += 1;
      }
    }
    return { total, working, away, other };
  }, [filteredDirectory]);

  const openDeptModal = (dept?: HrDepartment) => {
    if (!isManagerOrAdmin) {
      onError("부서 관리는 관리자 권한이 필요합니다.");
      return;
    }
    if (dept) {
      setDeptEditId(dept.id);
      setDeptCompanyId(dept.companyId ? String(dept.companyId) : "");
      setDeptName(dept.name);
      setDeptCode(dept.code);
      setDeptParentId(dept.parentId !== null ? String(dept.parentId) : "");
      setDeptLeaderId(
        dept.leaderEmployeeId !== null ? String(dept.leaderEmployeeId) : ""
      );
      setDeptAttendanceMode(dept.attendanceMode || "STANDARD");
      setDeptSortOrder(dept.sortOrder);
      setDeptAddress(dept.address || "");
      setDeptLat(
        dept.latitude !== null && dept.latitude !== undefined
          ? String(dept.latitude)
          : ""
      );
      setDeptLng(
        dept.longitude !== null && dept.longitude !== undefined
          ? String(dept.longitude)
          : ""
      );
      setDeptRadius(dept.radiusMeters || 30);
      setDeptIpsText((dept.allowedIps || []).join(", "));
      setDeptWifiSsidsText((dept.wifiSsids || []).join(", "));
    } else {
      setDeptEditId(0);
      setDeptCompanyId(
        companyFilter !== "ALL"
          ? companyFilter
          : data.companies[0]
          ? String(data.companies[0].id)
          : ""
      );
      setDeptName("");
      setDeptCode("");
      setDeptParentId(
        selectedDeptId !== "ALL" ? String(selectedDeptId) : ""
      );
      setDeptLeaderId("");
      setDeptAttendanceMode("STANDARD");
      setDeptSortOrder(20);
      setDeptAddress("");
      setDeptLat("");
      setDeptLng("");
      setDeptRadius(30);
      setDeptIpsText("");
      setDeptWifiSsidsText("");
    }
    setDeptModalOpen(true);
  };

  const deptClientIpBand = toIpWildcardBand(data.clientIp);

  const handleDeptGeocodeAddress = async () => {
    const q = deptAddress.trim();
    if (!q) {
      onError("검색할 부서 주소를 입력하십시오.");
      return;
    }
    setDeptGeoBusy(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
        { headers: { Accept: "application/json" } }
      );
      if (!res.ok) throw new Error("주소 검색 응답 오류");
      const items = (await res.json()) as Array<{ lat?: string; lon?: string }>;
      const hit = items[0];
      if (!hit?.lat || !hit?.lon) {
        onError("해당 주소의 좌표를 찾지 못했습니다. 지도에서 직접 지정하십시오.");
        return;
      }
      setDeptLat(Number(hit.lat).toFixed(6));
      setDeptLng(Number(hit.lon).toFixed(6));
      onNotify("부서 주소 좌표가 반영되었습니다.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "주소 좌표 검색에 실패했습니다.");
    } finally {
      setDeptGeoBusy(false);
    }
  };

  const handleDeptApplyGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      onError("현재 브라우저에서 GPS 위치 조회를 지원하지 않습니다.");
      return;
    }
    setDeptGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDeptGpsBusy(false);
        setDeptLat(pos.coords.latitude.toFixed(6));
        setDeptLng(pos.coords.longitude.toFixed(6));
        onNotify("현재 GPS 좌표가 부서에 반영되었습니다.");
      },
      (err) => {
        setDeptGpsBusy(false);
        onError(`GPS 좌표 조회 실패: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleDeptAppendIpBand = () => {
    const tokens = deptIpsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!tokens.includes(deptClientIpBand)) {
      setDeptIpsText([...tokens, deptClientIpBand].join(", "));
      onNotify(`접속IP 대역 ${deptClientIpBand} 추가 완료`);
    } else {
      onNotify("현재 접속IP 대역이 이미 포함되어 있습니다.");
    }
  };

  const selectedCardForBio = mergedCards.find((c) => c.id === editingEmpId) ?? null;

  const handleResetEmployeeBiometric = async () => {
    if (!isManagerOrAdmin || !editingEmpId) return;
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/webauthn", {
        method: "POST",
        body: JSON.stringify({
          action: "ADMIN_RESET",
          employeeId: editingEmpId,
        }),
      });
      onNotify("생체인증 기기가 초기화되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "생체인증 기기 초기화에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptName.trim() || !deptCode.trim()) {
      onError("부서명과 부서 코드를 입력하십시오.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/organization", {
        method: "POST",
        body: JSON.stringify({
          action: "SAVE_DEPT",
          id: deptEditId,
          companyId: deptCompanyId ? Number(deptCompanyId) : null,
          name: deptName.trim(),
          code: deptCode.trim().toUpperCase(),
          parentId: deptParentId ? Number(deptParentId) : null,
          leaderEmployeeId: deptLeaderId ? Number(deptLeaderId) : null,
          attendanceMode: deptAttendanceMode,
          sortOrder: Number(deptSortOrder || 10),
          address: deptAddress.trim(),
          latitude: deptLat.trim() !== "" ? Number(deptLat) : null,
          longitude: deptLng.trim() !== "" ? Number(deptLng) : null,
          radiusMeters: Number(deptRadius || 30),
          allowedIps: deptIpsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          wifiSsids: deptWifiSsidsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      setDeptModalOpen(false);
      onNotify("부서 정보가 저장되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "부서 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDept = async (deptId: number) => {
    if (!isManagerOrAdmin) {
      onError("부서 삭제는 관리자 권한이 필요합니다.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/organization", {
        method: "POST",
        body: JSON.stringify({
          action: "DELETE_DEPT",
          id: deptId,
        }),
      });
      if (selectedDeptId === deptId) {
        setSelectedDeptId("ALL");
      }
      onNotify("부서가 삭제되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "부서 삭제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEmployee = async () => {
    if (!isManagerOrAdmin) {
      onError("인사카드 저장은 관리자 권한이 필요합니다.");
      return;
    }
    if (!empNo.trim() || !empLoginId.trim() || !empName.trim()) {
      onError("사번, 로그인 아이디, 성명을 모두 입력하십시오.");
      return;
    }
    setBusy(true);
    try {
      const res = await hrApiFetch<{ success: true; id: number }>(
        "/api/hr/organization",
        {
          method: "POST",
          body: JSON.stringify({
            action: "SAVE_EMPLOYEE",
            id: editingEmpId,
            companyId: empCompanyId ? Number(empCompanyId) : null,
            employeeNo: empNo.trim(),
            loginId: empLoginId.trim(),
            password: empPassword.trim(),
            name: empName.trim(),
            departmentId: empDeptId ? Number(empDeptId) : null,
            positionName: empPosition.trim(),
            dutyName: empDuty.trim(),
            roleCode: empRole,
            employmentStatus: empStatus,
            employmentType: empType,
            wageType: empWageType,
            workLocationId: empWorkLocId ? Number(empWorkLocId) : null,
            workLocationIds: Array.from(
              new Set([
                ...(empWorkLocId ? [Number(empWorkLocId)] : []),
                ...empExtraWorkLocIds,
              ])
            ),
            scheduleId: empScheduleId ? Number(empScheduleId) : null,
            hireDate: empHireDate,
            resignDate: empResignDate,
            email: empEmail.trim(),
            phone: empPhone.trim(),
            officeExt: empExt.trim(),
            residentNoMasked: empResidentNo.trim(),
            baseSalary: Number(empBaseSalary || 0),
            hourlyWage: Number(empHourlyWage || 0),
            dailyWage: Number(empDailyWage || 0),
            fixedOtHours: Number(empFixedOtHours || 0),
            contractStartTime: empContractStart.trim(),
            contractEndTime: empContractEnd.trim(),
            contractBreakMinutes:
              empContractBreak.trim() === "" ? null : Number(empContractBreak),
            contractDailyMinutes:
              empContractDailyMin.trim() === "" ? null : Number(empContractDailyMin),
            contractWeeklyHours:
              empContractWeeklyHrs.trim() === "" ? null : Number(empContractWeeklyHrs),
            otApprovalRequired: empOtApprovalReq,
            mealAllowance: Number(empMealAllow || 0),
            positionAllowance: Number(empPosAllow || 0),
            bankName: empBankName.trim(),
            bankAccountMasked: empBankAccount.trim(),
            annualLeaveGranted: Number(empLeaveGranted || 0),
            emergencyContact: empEmergency.trim(),
            address: empAddress.trim(),
          }),
        }
      );
      setEditingEmpId(res.id);
      setEmpPassword("");
      onNotify("구성원 인사카드가 저장되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "인사카드 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const effectivePreviewRule = useMemo(() => {
    const sch = empScheduleId
      ? data.schedules.find((s) => s.id === Number(empScheduleId)) ?? null
      : null;
    const loc = empWorkLocId
      ? data.locations.find((l) => l.id === Number(empWorkLocId)) ?? null
      : null;
    const pol =
      data.employmentPolicies.find((p) => p.employmentType === empType) ?? null;
    return resolveEffectiveWorkRule({
      employmentType: empType,
      contractStartTime: empContractStart.trim() || null,
      contractEndTime: empContractEnd.trim() || null,
      contractBreakMinutes:
        empContractBreak.trim() === "" ? null : Number(empContractBreak),
      contractDailyMinutes:
        empContractDailyMin.trim() === "" ? null : Number(empContractDailyMin),
      contractWeeklyHours:
        empContractWeeklyHrs.trim() === "" ? null : Number(empContractWeeklyHrs),
      otApprovalRequired: empOtApprovalReq,
      schedule: sch,
      location: loc,
      policy: pol,
    });
  }, [
    empType,
    empScheduleId,
    empWorkLocId,
    empContractStart,
    empContractEnd,
    empContractBreak,
    empContractDailyMin,
    empContractWeeklyHrs,
    empOtApprovalReq,
    data.schedules,
    data.locations,
    data.employmentPolicies,
  ]);

  const handleExportDirectoryExcel = () => {
    const rows = filteredDirectory.map((e) => ({
      성명: e.name,
      사번: e.employeeNo,
      부서: e.departmentName,
      직급: e.positionName,
      직책: e.dutyName,
      금일근태: e.todayStatus,
      근무스케줄: e.scheduleName,
      휴대전화: e.phone || "-",
      내선번호: e.officeExt || "-",
      이메일: e.email || "-",
      입사일: e.hireDate,
    }));
    exportHrRowsToXlsx("전사구성원디렉토리", "구성원디렉토리", rows);
    onNotify("디렉토리 엑셀 파일이 생성되었습니다.");
  };

  const renderDeptNode = (node: DeptTreeNode, depth: number = 0) => {
    const isSel = selectedDeptId === node.id;
    return (
      <div key={node.id} className="flex flex-col gap-1">
        <div
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
          className={`flex items-center justify-between gap-1.5 py-1.5 pr-2 rounded border text-xs ${
            isSel
              ? "bg-[var(--hr-primary-tint)] border-[var(--hr-accent)] font-bold"
              : "bg-[var(--hr-bg-input)] border-[var(--hr-border)]"
          }`}
        >
          <button
            type="button"
            onClick={() => setSelectedDeptId(node.id)}
            className="flex items-center gap-1.5 min-w-0 text-left flex-1"
          >
            <span className="truncate">{node.name}</span>
            {node.attendanceMode === "WEEKLY_APPROVAL" ? (
              <HrBadge label="주간승인" tone="accent" />
            ) : null}
            <span className="text-[11px] font-mono text-[var(--hr-ink-muted)] shrink-0">
              {node.memberCount}명
            </span>
          </button>

          {isManagerOrAdmin ? (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => openDeptModal(node)}
                aria-label={`${node.name} 편집`}
                className="hr-btn hr-btn-sm !h-5 !px-1.5"
              >
                <Edit3 className="w-3 h-3" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeleteDept(node.id)}
                aria-label={`${node.name} 삭제`}
                className="hr-btn hr-btn-sm !h-5 !px-1.5"
              >
                <Trash2 className="w-3 h-3 text-[var(--hr-danger)]" />
              </button>
            </div>
          ) : null}
        </div>
        {node.children.map((child) => renderDeptNode(child, depth + 1))}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3 h-full">
      {/* 서브탭 전환 */}
      <div className="hr-subbar p-1.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSubTab("COMPANIES")}
          className={`hr-btn ${
            subTab === "COMPANIES" ? "hr-btn-primary" : ""
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>본사·자회사 관리</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("ORG_CARD")}
          className={`hr-btn whitespace-nowrap ${
            subTab === "ORG_CARD" ? "hr-btn-primary" : ""
          }`}
        >
          <FolderTree className="w-3.5 h-3.5" />
          <span>조직도·인사카드 관리</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("MOVEMENTS")}
          className={`hr-btn whitespace-nowrap ${
            subTab === "MOVEMENTS" ? "hr-btn-primary" : ""
          }`}
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          <span>승진·부서전보</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("APPROVERS")}
          className={`hr-btn whitespace-nowrap ${
            subTab === "APPROVERS" ? "hr-btn-primary" : ""
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>조직별 결재자 지정</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("DIRECTORY")}
          className={`hr-btn whitespace-nowrap ${
            subTab === "DIRECTORY" ? "hr-btn-primary" : ""
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>전사 구성원 디렉토리</span>
        </button>
      </div>

      {subTab === "COMPANIES" ? (
        <DesktopCompanyManagePanel
          data={data}
          onRefresh={onRefresh}
          onError={onError}
          onNotify={onNotify}
        />
      ) : subTab === "MOVEMENTS" ? (
        <DesktopPersonnelMovementPanel
          data={data}
          onRefresh={onRefresh}
          onError={onError}
          onNotify={onNotify}
        />
      ) : subTab === "APPROVERS" ? (
        <DesktopDepartmentApproverPanel
          data={data}
          onRefresh={onRefresh}
          onError={onError}
          onNotify={onNotify}
        />
      ) : subTab === "ORG_CARD" ? (
        <>
          {/* 1. 좌상단 Scope 필터 + 2. 우상단 부서·구성원 등록 버튼 */}
          <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-2.5">
              <HrField label="회사(본사·자회사)">
                <select
                  value={companyFilter}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setCompanyFilter(nextVal);
                    if (nextVal === "ALL") {
                      setSelectedDeptId("ALL");
                    } else {
                      const nextCompany = data.companies.find(
                        (c) => String(c.id) === nextVal
                      );
                      if (nextCompany?.companyType === "SUBSIDIARY") {
                        const firstSubDept = data.departments.find(
                          (d) => d.companyId === nextCompany.id
                        );
                        setSelectedDeptId(firstSubDept?.id ?? -1);
                      } else {
                        setSelectedDeptId("ALL");
                      }
                    }
                  }}
                  className="hr-select w-48"
                >
                  <option value="ALL">전체 ({data.companies.length}개사)</option>
                  {data.companies.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      [{HR_COMPANY_TYPE_LABELS[c.companyType]}] {c.name} ({c.employeeCount}명)
                    </option>
                  ))}
                </select>
              </HrField>

              <HrField label="재직상태">
                <select
                  value={empStatusFilter}
                  onChange={(e) =>
                    setEmpStatusFilter(
                      e.target.value as "ALL" | HrEmploymentStatus
                    )
                  }
                  className="hr-select w-32"
                >
                  <option value="ALL">전체</option>
                  <option value="ACTIVE">재직</option>
                  <option value="LEAVE">휴직</option>
                  <option value="RESIGNED">퇴직</option>
                </select>
              </HrField>

              <HrField label="구성원 검색">
                <input
                  type="text"
                  value={orgKeyword}
                  onChange={(e) => setOrgKeyword(e.target.value)}
                  className="hr-input w-48"
                />
              </HrField>
            </div>

            {isManagerOrAdmin ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openDeptModal()}
                  className="hr-btn"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>신규 부서 추가</span>
                </button>
                <button
                  type="button"
                  onClick={() => loadCardToForm(null)}
                  className="hr-btn hr-btn-primary"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>신규 구성원 등록</span>
                </button>
              </div>
            ) : null}
          </div>

          {/* 3. 중앙 3단 상세: 좌측 재귀 부서트리 | 중앙 부서원 목록 | 우측 인사카드 편집기 */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 flex-1 min-h-[450px]">
            {/* 좌측 부서 트리 */}
            <div className="xl:col-span-3 hr-panel p-3 flex flex-col gap-2 overflow-auto">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--hr-border)]">
                <span className="text-xs font-bold whitespace-nowrap">
                  조직 부서 트리
                </span>
                <span className="text-[11px] font-mono text-[var(--hr-ink-muted)] whitespace-nowrap">
                  {filteredDepartments.length}개 부서
                </span>
              </div>

              {canViewAllDepts ? (
                <button
                  type="button"
                  onClick={() => setSelectedDeptId("ALL")}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded border text-xs font-bold whitespace-nowrap ${
                    selectedDeptId === "ALL"
                      ? "bg-[var(--hr-primary)] text-[var(--hr-on-accent)] border-[var(--hr-primary)]"
                      : "bg-[var(--hr-bg-sub)] border-[var(--hr-border)]"
                  }`}
                >
                  <span>
                    {companyFilter === "ALL" ? "전사 전체 부서" : "본사 전체 부서"}
                  </span>
                  <span>{companyScopedCardsCount}명</span>
                </button>
              ) : null}

              <div className="flex flex-col gap-1">
                {deptTree.map((root) => renderDeptNode(root, 0))}
              </div>
            </div>

            {/* 중앙 소속 구성원 그리드 */}
            <div className="xl:col-span-4 hr-grid-wrap">
              <table className="hr-grid">
                <thead>
                  <tr>
                    <th className="whitespace-nowrap">선택</th>
                    <th className="whitespace-nowrap">성명</th>
                    <th className="whitespace-nowrap">부서</th>
                    <th className="whitespace-nowrap">채용·임금</th>
                    <th className="whitespace-nowrap">적용기준</th>
                    <th className="whitespace-nowrap">상태</th>
                    <th className="whitespace-nowrap">사번</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCards.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="text-center text-[var(--hr-ink-muted)] whitespace-nowrap"
                      >
                        내용 없음
                      </td>
                    </tr>
                  ) : (
                    filteredCards.map((card) => {
                      const isSel = editingEmpId === card.id;
                      const stTone =
                        card.employmentStatus === "ACTIVE"
                          ? "accent"
                          : card.employmentStatus === "LEAVE"
                          ? "alert"
                          : "neutral";
                      return (
                        <tr
                          key={card.id}
                          onClick={() => loadCardToForm(card)}
                          className={
                            isSel
                              ? "!bg-[var(--hr-primary-tint)] cursor-pointer"
                              : "cursor-pointer"
                          }
                        >
                          <td className="whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                loadCardToForm(card);
                              }}
                              className={`hr-btn hr-btn-sm whitespace-nowrap ${
                                isSel ? "hr-btn-primary" : ""
                              }`}
                            >
                              열람
                            </button>
                          </td>
                          <td className="font-bold whitespace-nowrap">{card.name}</td>
                          <td className="whitespace-nowrap">{card.departmentName}</td>
                          <td className="whitespace-nowrap">
                            <HrBadge
                              label={`${HR_EMPLOYMENT_TYPE_LABELS[card.employmentType]}·${HR_WAGE_TYPE_LABELS[card.wageType]}`}
                              tone="neutral"
                            />
                          </td>
                          <td className="text-xs whitespace-nowrap">
                            {HR_RULE_SOURCE_LABELS[card.effectiveRuleSource]} · 일{" "}
                            {Number(((card.effectiveDailyMinutes || 480) / 60).toFixed(1))}h
                          </td>
                          <td className="whitespace-nowrap">
                            <HrBadge
                              label={
                                HR_EMPLOYMENT_STATUS_LABELS[
                                  card.employmentStatus
                                ]
                              }
                              tone={stTone}
                            />
                          </td>
                          <td className="font-mono text-[var(--hr-ink-sub)] whitespace-nowrap">
                            {card.employeeNo}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* 우측 인사카드 상세 편집기 */}
            <div className="xl:col-span-5 hr-panel p-4 flex flex-col gap-3 overflow-auto">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--hr-border)]">
                <span className="text-sm font-bold whitespace-nowrap">
                  {editingEmpId > 0
                    ? `인사카드 편집 · ${empName}`
                    : "신규 구성원 인사카드 등록"}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {isManagerOrAdmin &&
                  editingEmpId > 0 &&
                  selectedCardForBio?.hasBiometricCredential ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleResetEmployeeBiometric()}
                      className="hr-btn hr-btn-sm whitespace-nowrap"
                    >
                      생체기기 초기화
                    </button>
                  ) : null}
                  <HrBadge
                    label={HR_ROLE_LABELS[empRole]}
                    tone={
                      empRole === "ADMIN"
                        ? "alert"
                        : empRole === "MANAGER"
                        ? "accent"
                        : "neutral"
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <HrField label="소속 회사" required>
                  <select
                    value={empCompanyId}
                    onChange={(e) => setEmpCompanyId(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-select w-full"
                  >
                    <option value="">미지정</option>
                    {data.companies.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        [{HR_COMPANY_TYPE_LABELS[c.companyType]}] {c.name}
                      </option>
                    ))}
                  </select>
                </HrField>

                <HrField label="사번" required>
                  <input
                    type="text"
                    value={empNo}
                    onChange={(e) => setEmpNo(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full font-mono"
                  />
                </HrField>

                <HrField label="로그인 아이디" required>
                  <input
                    type="text"
                    value={empLoginId}
                    onChange={(e) => setEmpLoginId(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full font-mono"
                  />
                </HrField>

                <HrField
                  label={editingEmpId > 0 ? "비밀번호 변경" : "초기 비밀번호"}
                  required={editingEmpId === 0}
                >
                  <input
                    type="password"
                    value={empPassword}
                    onChange={(e) => setEmpPassword(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full"
                  />
                </HrField>

                <HrField label="성명" required>
                  <input
                    type="text"
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full"
                  />
                </HrField>

                <HrField label="소속 부서">
                  <select
                    value={empDeptId}
                    onChange={(e) => setEmpDeptId(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-select w-full"
                  >
                    <option value="">미배정</option>
                    {data.departments.map((d) => (
                      <option key={d.id} value={String(d.id)}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </HrField>

                <HrField label="재직상태" required>
                  <select
                    value={empStatus}
                    onChange={(e) =>
                      setEmpStatus(e.target.value as HrEmploymentStatus)
                    }
                    disabled={!isManagerOrAdmin}
                    className="hr-select w-full"
                  >
                    <option value="ACTIVE">재직</option>
                    <option value="LEAVE">휴직</option>
                    <option value="RESIGNED">퇴직</option>
                  </select>
                </HrField>

                <HrField label="직급">
                  <input
                    type="text"
                    value={empPosition}
                    onChange={(e) => setEmpPosition(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full"
                  />
                </HrField>

                <HrField label="직책">
                  <input
                    type="text"
                    value={empDuty}
                    onChange={(e) => setEmpDuty(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full"
                  />
                </HrField>

                <HrField label="시스템 권한">
                  <select
                    value={empRole}
                    onChange={(e) => setEmpRole(e.target.value as HrRoleCode)}
                    disabled={!isManagerOrAdmin}
                    className="hr-select w-full"
                  >
                    <option value="EMPLOYEE">일반구성원</option>
                    <option value="MANAGER">부서관리자</option>
                    <option value="ADMIN">총괄관리자</option>
                  </select>
                </HrField>

                <HrField label="근무스케줄" className="sm:col-span-2">
                  <select
                    value={empScheduleId}
                    onChange={(e) => setEmpScheduleId(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-select w-full"
                  >
                    {data.schedules.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </HrField>

                <HrField label="부여연차 일수">
                  <input
                    type="number"
                    step={0.5}
                    min={0}
                    value={empLeaveGranted}
                    onChange={(e) => setEmpLeaveGranted(Number(e.target.value))}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full font-mono"
                  />
                </HrField>

                <HrField label="입사일">
                  <input
                    type="date"
                    value={empHireDate}
                    onChange={(e) => setEmpHireDate(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full"
                  />
                </HrField>

                <HrField label="퇴사일">
                  <input
                    type="date"
                    value={empResignDate}
                    onChange={(e) => setEmpResignDate(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full"
                  />
                </HrField>

                <HrField label="내선번호">
                  <input
                    type="text"
                    value={empExt}
                    onChange={(e) => setEmpExt(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full font-mono"
                  />
                </HrField>

                <HrField label="휴대전화">
                  <input
                    type="text"
                    value={empPhone}
                    onChange={(e) => setEmpPhone(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full font-mono"
                  />
                </HrField>

                <HrField label="이메일" className="sm:col-span-2">
                  <input
                    type="email"
                    value={empEmail}
                    onChange={(e) => setEmpEmail(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full"
                  />
                </HrField>

                <HrField label="월 기본급 원">
                  <input
                    type="number"
                    step={10000}
                    min={0}
                    value={empBaseSalary}
                    onChange={(e) => setEmpBaseSalary(Number(e.target.value))}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full font-mono"
                  />
                </HrField>

                <HrField label="식대 원">
                  <input
                    type="number"
                    step={10000}
                    min={0}
                    value={empMealAllow}
                    onChange={(e) => setEmpMealAllow(Number(e.target.value))}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full font-mono"
                  />
                </HrField>

                <HrField label="직책수당 원">
                  <input
                    type="number"
                    step={10000}
                    min={0}
                    value={empPosAllow}
                    onChange={(e) => setEmpPosAllow(Number(e.target.value))}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full font-mono"
                  />
                </HrField>

                <HrField label="급여은행">
                  <input
                    type="text"
                    value={empBankName}
                    onChange={(e) => setEmpBankName(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full"
                  />
                </HrField>

                <HrField label="급여계좌 마스킹" className="sm:col-span-2">
                  <input
                    type="text"
                    value={empBankAccount}
                    onChange={(e) => setEmpBankAccount(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full font-mono"
                  />
                </HrField>

                <HrField label="주민번호 마스킹">
                  <input
                    type="text"
                    value={empResidentNo}
                    onChange={(e) => setEmpResidentNo(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full font-mono"
                  />
                </HrField>

                <HrField label="비상연락처" className="sm:col-span-2">
                  <input
                    type="text"
                    value={empEmergency}
                    onChange={(e) => setEmpEmergency(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full font-mono"
                  />
                </HrField>

                <HrField label="거주지 주소" className="sm:col-span-3">
                  <input
                    type="text"
                    value={empAddress}
                    onChange={(e) => setEmpAddress(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="hr-input w-full"
                  />
                </HrField>
              </div>

              {/* 근로계약 조건 섹션 */}
              <div className="pt-2.5 border-t border-[var(--hr-border)] flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold whitespace-nowrap">
                    근로계약 조건
                  </span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-[var(--hr-border-strong)] bg-[var(--hr-bg-sub)] whitespace-nowrap">
                    적용출처: {HR_RULE_SOURCE_LABELS[effectivePreviewRule.ruleSource]} · 일{" "}
                    {Number((effectivePreviewRule.dailyMinutes / 60).toFixed(1))}h · 주{" "}
                    {effectivePreviewRule.weeklyHours}h
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <HrField label="채용유형">
                    <select value={empType} onChange={(e) => setEmpType(e.target.value as HrEmploymentType)} disabled={!isManagerOrAdmin} className="hr-select w-full">
                      {(Object.keys(HR_EMPLOYMENT_TYPE_LABELS) as HrEmploymentType[]).map((k) => (
                        <option key={k} value={k}>{HR_EMPLOYMENT_TYPE_LABELS[k]}</option>
                      ))}
                    </select>
                  </HrField>
                  <HrField label="임금형태">
                    <select value={empWageType} onChange={(e) => setEmpWageType(e.target.value as HrWageType)} disabled={!isManagerOrAdmin} className="hr-select w-full">
                      {(Object.keys(HR_WAGE_TYPE_LABELS) as HrWageType[]).map((k) => (
                        <option key={k} value={k}>{HR_WAGE_TYPE_LABELS[k]}</option>
                      ))}
                    </select>
                  </HrField>
                  <HrField label="주 근무 사업장">
                    <select
                      value={empWorkLocId}
                      onChange={(e) => {
                        const next = e.target.value;
                        setEmpWorkLocId(next);
                        if (next) {
                          setEmpExtraWorkLocIds((prev) =>
                            prev.filter((lid) => lid !== Number(next))
                          );
                        }
                      }}
                      disabled={!isManagerOrAdmin}
                      className="hr-select w-full"
                    >
                      <option value="">부서연동/미지정</option>
                      {data.locations.map((loc) => (
                        <option key={loc.id} value={String(loc.id)}>{loc.name}</option>
                      ))}
                    </select>
                  </HrField>
                  <div className="sm:col-span-2 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="hr-label">
                        순회 추가 근무지 ({empExtraWorkLocIds.length}곳 추가 · 총{" "}
                        {(empWorkLocId ? 1 : 0) + empExtraWorkLocIds.length}곳 지정)
                      </span>
                      {isManagerOrAdmin ? (
                        <button
                          type="button"
                          onClick={() => setExtraLocPickerOpen((prev) => !prev)}
                          className="hr-btn hr-btn-sm whitespace-nowrap"
                        >
                          {extraLocPickerOpen ? "접기" : "근무지 추가 선택"}
                        </button>
                      ) : null}
                    </div>
                    {empExtraWorkLocIds.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {empExtraWorkLocIds.map((lid) => {
                          const locObj = data.locations.find((l) => l.id === lid);
                          return (
                            <span
                              key={lid}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-sub)] text-[11px] whitespace-nowrap"
                            >
                              <span>{locObj?.name || `#${lid}`}</span>
                              {isManagerOrAdmin ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEmpExtraWorkLocIds((prev) =>
                                      prev.filter((v) => v !== lid)
                                    )
                                  }
                                  className="text-[var(--hr-danger)] font-bold"
                                >
                                  ×
                                </button>
                              ) : null}
                            </span>
                          );
                        })}
                      </div>
                    ) : null}
                    {extraLocPickerOpen && isManagerOrAdmin ? (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-2 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-sub)] max-h-36 overflow-auto">
                        {data.locations
                          .filter((l) => String(l.id) !== empWorkLocId)
                          .map((loc) => {
                            const checked = empExtraWorkLocIds.includes(loc.id);
                            return (
                              <label
                                key={loc.id}
                                className="flex items-center gap-1.5 text-[11px] whitespace-nowrap truncate"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setEmpExtraWorkLocIds((prev) =>
                                        prev.includes(loc.id) ? prev : [...prev, loc.id]
                                      );
                                    } else {
                                      setEmpExtraWorkLocIds((prev) =>
                                        prev.filter((v) => v !== loc.id)
                                      );
                                    }
                                  }}
                                />
                                <span className="truncate">{loc.name}</span>
                              </label>
                            );
                          })}
                      </div>
                    ) : null}
                  </div>
                  <HrField label="시급 원">
                    <input type="number" min={0} step={100} value={empHourlyWage} onChange={(e) => setEmpHourlyWage(Number(e.target.value))} disabled={!isManagerOrAdmin} className="hr-input w-full font-mono" />
                  </HrField>
                  <HrField label="일급 원">
                    <input type="number" min={0} step={1000} value={empDailyWage} onChange={(e) => setEmpDailyWage(Number(e.target.value))} disabled={!isManagerOrAdmin} className="hr-input w-full font-mono" />
                  </HrField>
                  <HrField label="포괄 고정연장 시간">
                    <input type="number" min={0} step={0.5} value={empFixedOtHours} onChange={(e) => setEmpFixedOtHours(Number(e.target.value))} disabled={!isManagerOrAdmin} className="hr-input w-full font-mono" />
                  </HrField>
                  <HrField label="개별 시업시각">
                    <input type="time" value={empContractStart} onChange={(e) => setEmpContractStart(e.target.value)} disabled={!isManagerOrAdmin} className="hr-input w-full font-mono" />
                  </HrField>
                  <HrField label="개별 종업시각">
                    <input type="time" value={empContractEnd} onChange={(e) => setEmpContractEnd(e.target.value)} disabled={!isManagerOrAdmin} className="hr-input w-full font-mono" />
                  </HrField>
                  <HrField label="개별 휴게 분">
                    <input type="number" min={0} step={10} value={empContractBreak} onChange={(e) => setEmpContractBreak(e.target.value)} disabled={!isManagerOrAdmin} className="hr-input w-full font-mono" />
                  </HrField>
                  <HrField label="개별 1일 소정분">
                    <input type="number" min={60} step={30} value={empContractDailyMin} onChange={(e) => setEmpContractDailyMin(e.target.value)} disabled={!isManagerOrAdmin} className="hr-input w-full font-mono" />
                  </HrField>
                  <HrField label="개별 주 소정시간">
                    <input type="number" min={1} step={0.5} value={empContractWeeklyHrs} onChange={(e) => setEmpContractWeeklyHrs(e.target.value)} disabled={!isManagerOrAdmin} className="hr-input w-full font-mono" />
                  </HrField>
                  <HrField label="초과근무 건별승인">
                    <label className="h-9 px-2.5 rounded border border-[var(--hr-border)] bg-[var(--hr-bg-input)] flex items-center gap-2 text-xs whitespace-nowrap cursor-pointer">
                      <input type="checkbox" checked={empOtApprovalReq} onChange={(e) => setEmpOtApprovalReq(e.target.checked)} disabled={!isManagerOrAdmin} />
                      <span>건별승인 필수</span>
                    </label>
                  </HrField>
                </div>
              </div>
            </div>
          </div>

          {/* 4. 우하단 대차대조 감사 바 */}
          <div className="hr-audit-bar">
            <div className="whitespace-nowrap">
              등록구성원 {cardAudit.total}명 = 재직 {cardAudit.active}명 + 휴직{" "}
              {cardAudit.leave}명 + 퇴직 {cardAudit.resigned}명
            </div>

            <button
              type="button"
              disabled={busy || !isManagerOrAdmin}
              onClick={() => void handleSaveEmployee()}
              className="hr-btn hr-btn-primary"
            >
              <Save className="w-4 h-4" />
              <span>인사카드 저장</span>
            </button>
          </div>
        </>
      ) : (
        <>
          {/* 탭 2: 전사 구성원 공개 디렉토리 */}
          <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-2.5">
              <HrField label="부서">
                <select
                  value={dirDeptFilter}
                  onChange={(e) => setDirDeptFilter(e.target.value)}
                  className="hr-select w-36"
                >
                  <option value="ALL">전체</option>
                  {data.departments.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </HrField>

              <HrField label="금일근태">
                <select
                  value={dirTodayFilter}
                  onChange={(e) => setDirTodayFilter(e.target.value)}
                  className="hr-select w-32"
                >
                  <option value="ALL">전체</option>
                  <option value="출근중">출근중</option>
                  <option value="퇴근">퇴근</option>
                  <option value="조퇴">조퇴</option>
                  <option value="연차">연차</option>
                  <option value="외근">외근</option>
                  <option value="재택근무">재택근무</option>
                  <option value="미출근">미출근</option>
                </select>
              </HrField>

              <HrField label="검색어">
                <input
                  type="text"
                  value={dirKeyword}
                  onChange={(e) => setDirKeyword(e.target.value)}
                  className="hr-input w-52"
                />
              </HrField>
            </div>

            <button
              type="button"
              onClick={handleExportDirectoryExcel}
              className="hr-btn"
            >
              <Download className="w-3.5 h-3.5" />
              <span>엑셀 내보내기</span>
            </button>
          </div>

          <div className="hr-grid-wrap flex-1 min-h-[420px]">
            <table className="hr-grid">
              <thead>
                <tr>
                  <th>성명</th>
                  <th>사번</th>
                  <th>부서</th>
                  <th>직급</th>
                  <th>직책</th>
                  <th>금일근태</th>
                  <th>근무스케줄</th>
                  <th>휴대전화</th>
                  <th>내선번호</th>
                  <th>이메일</th>
                  <th>입사일</th>
                </tr>
              </thead>
              <tbody>
                {filteredDirectory.length === 0 ? (
                  <tr>
                    <td
                      colSpan={11}
                      className="text-center text-[var(--hr-ink-muted)]"
                    >
                      내용 없음
                    </td>
                  </tr>
                ) : (
                  filteredDirectory.map((emp) => {
                    const tone =
                      emp.todayStatus === "출근중"
                        ? "accent"
                        : ["연차", "오전반차", "오후반차", "외근", "재택근무"].includes(
                            emp.todayStatus
                          )
                        ? "accent"
                        : emp.todayStatus === "조퇴"
                        ? "alert"
                        : "neutral";
                    return (
                      <tr key={emp.id}>
                        <td className="font-bold">{emp.name}</td>
                        <td className="font-mono text-[var(--hr-ink-sub)]">
                          {emp.employeeNo}
                        </td>
                        <td>{emp.departmentName}</td>
                        <td>{emp.positionName}</td>
                        <td>{emp.dutyName}</td>
                        <td>
                          <HrBadge label={emp.todayStatus} tone={tone} />
                        </td>
                        <td>{emp.scheduleName}</td>
                        <td className="font-mono">{emp.phone || "-"}</td>
                        <td className="font-mono">{emp.officeExt || "-"}</td>
                        <td>{emp.email || "-"}</td>
                        <td className="font-mono">{emp.hireDate}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="hr-audit-bar">
            <div className="whitespace-nowrap">
              조회인원 {dirAudit.total}명 = 출근중 {dirAudit.working}명 +
              휴가·외근·재택 {dirAudit.away}명 + 퇴근·미출근 {dirAudit.other}명
            </div>

            <button
              type="button"
              onClick={handleExportDirectoryExcel}
              className="hr-btn hr-btn-primary"
            >
              <Download className="w-4 h-4" />
              <span>디렉토리 엑셀 저장</span>
            </button>
          </div>
        </>
      )}

      {/* 부서 등록·편집 모달 (주소·GPS·지도·IP대역 포함) */}
      {deptModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <form
            onSubmit={handleSaveDept}
            className="hr-panel w-full max-w-2xl max-h-[90vh] overflow-y-auto p-4 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                {deptEditId > 0 ? "부서 정보·주소·GPS·IP 편집" : "신규 부서 등록"}
              </span>
              <button
                type="button"
                onClick={() => setDeptModalOpen(false)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <HrField label="소속 회사" required>
                <select
                  value={deptCompanyId}
                  onChange={(e) => setDeptCompanyId(e.target.value)}
                  className="hr-select w-full"
                >
                  <option value="">미지정</option>
                  {data.companies.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      [{HR_COMPANY_TYPE_LABELS[c.companyType]}] {c.name}
                    </option>
                  ))}
                </select>
              </HrField>

              <HrField label="부서명" required>
                <input
                  type="text"
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="부서 코드" required>
                <input
                  type="text"
                  value={deptCode}
                  onChange={(e) => setDeptCode(e.target.value)}
                  className="hr-input w-full font-mono uppercase"
                />
              </HrField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <HrField label="상위 부서">
                <select
                  value={deptParentId}
                  onChange={(e) => setDeptParentId(e.target.value)}
                  className="hr-select w-full"
                >
                  <option value="">최상위 본부</option>
                  {data.departments
                    .filter((d) => d.id !== deptEditId)
                    .map((d) => (
                      <option key={d.id} value={String(d.id)}>
                        {d.name}
                      </option>
                    ))}
                </select>
              </HrField>

              <HrField label="부서장 지정">
                <select
                  value={deptLeaderId}
                  onChange={(e) => setDeptLeaderId(e.target.value)}
                  className="hr-select w-full"
                >
                  <option value="">미지정</option>
                  {data.directory.map((emp) => (
                    <option key={emp.id} value={String(emp.id)}>
                      {emp.name} · {emp.positionName}
                    </option>
                  ))}
                </select>
              </HrField>

              <HrField label="근태 확정 방식">
                <select
                  value={deptAttendanceMode}
                  onChange={(e) =>
                    setDeptAttendanceMode(e.target.value as HrDeptAttendanceMode)
                  }
                  className="hr-select w-full"
                >
                  <option value="STANDARD">
                    {HR_DEPT_ATTENDANCE_MODE_LABELS.STANDARD}
                  </option>
                  <option value="WEEKLY_APPROVAL">
                    {HR_DEPT_ATTENDANCE_MODE_LABELS.WEEKLY_APPROVAL}
                  </option>
                </select>
              </HrField>

              <HrField label="정렬순서">
                <input
                  type="number"
                  step={5}
                  value={deptSortOrder}
                  onChange={(e) => setDeptSortOrder(Number(e.target.value))}
                  className="hr-input w-full font-mono"
                />
              </HrField>
            </div>

            <div className="pt-2 border-t border-[var(--hr-border)] flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
                  부서 주소지 · GPS · 허용 IP 대역
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={deptGpsBusy}
                    onClick={handleDeptApplyGps}
                    className="hr-btn hr-btn-sm"
                  >
                    <MapPin className="w-3 h-3" />
                    <span>{deptGpsBusy ? "수신중" : "현재 GPS 반영"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDeptAppendIpBand}
                    className="hr-btn hr-btn-sm"
                  >
                    <Wifi className="w-3 h-3" />
                    <span>IP 대역 {deptClientIpBand} 추가</span>
                  </button>
                </div>
              </div>

              <HrField label="부서 주소">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={deptAddress}
                    onChange={(e) => setDeptAddress(e.target.value)}
                    className="hr-input flex-1 min-w-0"
                  />
                  <button
                    type="button"
                    disabled={deptGeoBusy}
                    onClick={() => void handleDeptGeocodeAddress()}
                    className="hr-btn hr-btn-sm shrink-0 whitespace-nowrap"
                  >
                    <Search className="w-3 h-3" />
                    <span>{deptGeoBusy ? "검색중" : "주소 좌표검색"}</span>
                  </button>
                </div>
              </HrField>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <HrField label="위도">
                  <input
                    type="number"
                    step="0.000001"
                    value={deptLat}
                    onChange={(e) => setDeptLat(e.target.value)}
                    className="hr-input w-full font-mono"
                  />
                </HrField>
                <HrField label="경도">
                  <input
                    type="number"
                    step="0.000001"
                    value={deptLng}
                    onChange={(e) => setDeptLng(e.target.value)}
                    className="hr-input w-full font-mono"
                  />
                </HrField>
                <HrField label="허용반경 m">
                  <input
                    type="number"
                    min={30}
                    max={5000}
                    step={10}
                    value={deptRadius}
                    onChange={(e) => setDeptRadius(Number(e.target.value))}
                    className="hr-input w-full font-mono"
                  />
                </HrField>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <HrField label="허용 공인IP 대역">
                  <input
                    type="text"
                    value={deptIpsText}
                    onChange={(e) => setDeptIpsText(e.target.value)}
                    placeholder="예: 39.115.67.*"
                    className="hr-input w-full font-mono"
                  />
                </HrField>
                <HrField label="WiFi SSID 목록">
                  <input
                    type="text"
                    value={deptWifiSsidsText}
                    onChange={(e) => setDeptWifiSsidsText(e.target.value)}
                    className="hr-input w-full"
                  />
                </HrField>
              </div>

              <HrLocationMap
                latitude={deptLat ? Number(deptLat) : 37.559128}
                longitude={deptLng ? Number(deptLng) : 126.834953}
                radiusMeters={Number(deptRadius || 30)}
                interactive={true}
                onSelectCoords={(lat, lng) => {
                  setDeptLat(lat.toFixed(6));
                  setDeptLng(lng.toFixed(6));
                }}
                heightClass="h-[200px]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hr-border)]">
              <button
                type="button"
                onClick={() => setDeptModalOpen(false)}
                className="hr-btn"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={busy}
                className="hr-btn hr-btn-primary"
              >
                부서 저장
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

export default DesktopOrgDirectoryView;

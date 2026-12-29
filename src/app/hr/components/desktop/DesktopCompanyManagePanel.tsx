"use client";

import React, { useEffect, useRef, useState } from "react";
import { Building2, ImageIcon, Plus, Save, Trash2, Upload } from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import {
  HR_COMPANY_TYPE_LABELS,
  type HrBootstrapPayload,
  type HrCompany,
  type HrCompanyType,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";

export interface DesktopCompanyManagePanelProps {
  data: HrBootstrapPayload;
  onRefresh: (opts?: { ym?: string; date?: string }) => Promise<void>;
  onError: (message: string) => void;
  onNotify: (message: string) => void;
}

export function DesktopCompanyManagePanel({
  data,
  onRefresh,
  onError,
  onNotify,
}: DesktopCompanyManagePanelProps) {
  const isManagerOrAdmin =
    data.user.roleCode === "ADMIN" || data.user.roleCode === "MANAGER";

  const [selectedId, setSelectedId] = useState<number>(data.companies[0]?.id ?? 0);
  const [compCode, setCompCode] = useState("");
  const [compName, setCompName] = useState("");
  const [compType, setCompType] = useState<HrCompanyType>("SUBSIDIARY");
  const [parentCompanyId, setParentCompanyId] = useState<string>("");
  const [bizRegNo, setBizRegNo] = useState("");
  const [ceoName, setCeoName] = useState("");
  const [address, setAddress] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [sortOrder, setSortOrder] = useState<number>(10);
  const [ciImageDataUrl, setCiImageDataUrl] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ciInputRef = useRef<HTMLInputElement | null>(null);

  const hqCompanies = data.companies.filter((c) => c.companyType === "HQ");

  const loadCompany = (comp: HrCompany | null) => {
    if (!comp) {
      setSelectedId(0);
      setCompCode("");
      setCompName("");
      setCompType("SUBSIDIARY");
      setParentCompanyId(hqCompanies[0] ? String(hqCompanies[0].id) : "");
      setBizRegNo("");
      setCeoName("");
      setAddress("");
      setIsActive(true);
      setSortOrder((data.companies.length + 1) * 10);
      setCiImageDataUrl("");
      return;
    }
    setSelectedId(comp.id);
    setCompCode(comp.code);
    setCompName(comp.name);
    setCompType(comp.companyType);
    setParentCompanyId(comp.parentCompanyId ? String(comp.parentCompanyId) : "");
    setBizRegNo(comp.bizRegNo);
    setCeoName(comp.ceoName);
    setAddress(comp.address);
    setIsActive(comp.isActive);
    setSortOrder(comp.sortOrder);
    setCiImageDataUrl(comp.ciImageDataUrl || "");
  };

  useEffect(() => {
    if (selectedId > 0) {
      const found = data.companies.find((c) => c.id === selectedId);
      if (found) loadCompany(found);
    } else if (data.companies[0] && compName === "") {
      loadCompany(data.companies[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.companies]);

  const handleSave = async () => {
    if (!isManagerOrAdmin) {
      onError("회사 관리는 관리자 권한이 필요합니다.");
      return;
    }
    if (!compName.trim() || !compCode.trim()) {
      onError("회사명과 회사 코드를 입력하십시오.");
      return;
    }
    setBusy(true);
    try {
      const res = await hrApiFetch<{ success: true; id: number }>(
        "/api/hr/organization",
        {
          method: "POST",
          body: JSON.stringify({
            action: "SAVE_COMPANY",
            id: selectedId,
            code: compCode.trim().toUpperCase(),
            name: compName.trim(),
            companyType: compType,
            parentCompanyId:
              compType === "HQ" ? null : parentCompanyId ? Number(parentCompanyId) : null,
            bizRegNo: bizRegNo.trim(),
            ceoName: ceoName.trim(),
            address: address.trim(),
            isActive,
            sortOrder: Number(sortOrder || 10),
            ciImageDataUrl,
          }),
        }
      );
      setSelectedId(res.id);
      onNotify("회사 정보가 저장되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "회사 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleCiFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      onError("이미지 파일(PNG·JPG·WebP·SVG)만 등록할 수 있습니다.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onError("CI 이미지 용량은 2MB 이하로 등록해 주십시오.");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      setCiImageDataUrl(dataUrl);
      if (selectedId > 0 && isManagerOrAdmin) {
        setBusy(true);
        try {
          await hrApiFetch("/api/hr/organization", {
            method: "POST",
            body: JSON.stringify({
              action: "SAVE_COMPANY_CI",
              id: selectedId,
              ciImageDataUrl: dataUrl,
            }),
          });
          onNotify(`${compName || "회사"} CI 이미지가 등록되었습니다.`);
          await onRefresh();
        } catch (err) {
          onError(err instanceof Error ? err.message : "CI 저장에 실패했습니다.");
        } finally {
          setBusy(false);
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleClearCi = async () => {
    setCiImageDataUrl("");
    if (selectedId > 0 && isManagerOrAdmin) {
      setBusy(true);
      try {
        await hrApiFetch("/api/hr/organization", {
          method: "POST",
          body: JSON.stringify({
            action: "SAVE_COMPANY_CI",
            id: selectedId,
            ciImageDataUrl: "",
          }),
        });
        onNotify(`${compName || "회사"} CI 이미지가 삭제되었습니다.`);
        await onRefresh();
      } catch (err) {
        onError(err instanceof Error ? err.message : "CI 삭제에 실패했습니다.");
      } finally {
        setBusy(false);
      }
    }
  };

  const handleDelete = async (id: number) => {
    if (!isManagerOrAdmin) {
      onError("회사 삭제는 관리자 권한이 필요합니다.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/organization", {
        method: "POST",
        body: JSON.stringify({ action: "DELETE_COMPANY", id }),
      });
      if (selectedId === id) loadCompany(null);
      onNotify("회사가 삭제되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "회사 삭제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleExcelFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!selectedId) {
      onError("업로드 대상 회사(본사 또는 자회사)를 먼저 선택하십시오.");
      return;
    }
    setUploading(true);
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
        defval: "",
      });

      const pick = (row: Record<string, unknown>, keys: string[]) => {
        for (const k of keys) {
          if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== "") {
            return String(row[k]).trim();
          }
        }
        return "";
      };

      const rows = rawRows
        .map((r) => ({
          employeeNo: pick(r, ["사원코드", "사번"]),
          name: pick(r, ["사원명", "성명", "이름"]),
          nationalityType: pick(r, ["내외국인구분"]),
          nationalityCode: pick(r, ["국적코드"]),
          countryName: pick(r, ["국가명"]),
          residentNo: pick(r, ["주민(외국인)등록번호", "주민등록번호", "주민번호"]),
          gender: pick(r, ["성별"]),
          hireDate: pick(r, ["입사일자", "입사일"]),
          resignDate: pick(r, ["퇴사일자", "퇴사일"]),
          zipCode: pick(r, ["우편번호"]),
          address: pick(r, ["주소"]),
          departmentName: pick(r, ["부서", "부서명"]),
          positionName: pick(r, ["직급", "직위"]),
          phone: pick(r, ["휴대폰번호", "연락처", "전화번호"]),
          email: pick(r, ["이메일"]),
          bankName: pick(r, ["급여이체은행", "은행"]),
          bankAccount: pick(r, ["계좌번호"]),
          accountHolder: pick(r, ["예금주"]),
          note: pick(r, ["비고", "메모"]),
        }))
        .filter((r) => r.employeeNo && r.name);

      if (rows.length === 0) {
        onError("유효한 사원코드·사원명 행을 찾지 못했습니다.");
        return;
      }

      const res = await hrApiFetch<{
        success: true;
        insertedCount: number;
        updatedCount: number;
        createdDepartmentsCount: number;
        totalProcessed: number;
      }>("/api/hr/organization", {
        method: "POST",
        body: JSON.stringify({
          action: "IMPORT_EMPLOYEES",
          companyId: selectedId,
          rows,
        }),
      });

      onNotify(
        `엑셀 업로드 완료: 총 ${res.totalProcessed}명 (신규 ${res.insertedCount}명 · 갱신 ${res.updatedCount}명 · 신규부서 ${res.createdDepartmentsCount}개)`
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "엑셀 업로드에 실패했습니다.");
    } finally {
      setUploading(false);
    }
  };

  const totalHq = data.companies.filter((c) => c.companyType === "HQ").length;
  const totalSub = data.companies.length - totalHq;

  return (
    <div className="flex flex-col gap-3 flex-1 min-h-0">
      <div className="hr-panel p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-[var(--hr-ink-sub)] whitespace-nowrap">
          <Building2 className="w-4 h-4 text-[var(--hr-primary)]" />
          <span>본사 및 자회사 법인 목록 관리 · 선택 회사별 임직원 엑셀 일괄 업로드</span>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => void handleExcelFileChange(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={!isManagerOrAdmin || !selectedId || uploading}
            onClick={() => fileInputRef.current?.click()}
            className="hr-btn"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>
              {uploading
                ? "업로드 중"
                : selectedId
                ? `${compName || "선택회사"} 엑셀 업로드`
                : "엑셀 업로드"}
            </span>
          </button>
          <button
            type="button"
            disabled={!isManagerOrAdmin}
            onClick={() => loadCompany(null)}
            className="hr-btn hr-btn-primary"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>신규 회사 등록</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 flex-1 min-h-[380px]">
        <div className="xl:col-span-7 hr-grid-wrap">
          <table className="hr-grid">
            <thead>
              <tr>
                <th>조치</th>
                <th>구분</th>
                <th>회사코드</th>
                <th>회사명</th>
                <th>대표자</th>
                <th>사업장 수</th>
                <th>임직원 수</th>
                <th>상태</th>
              </tr>
            </thead>
            <tbody>
              {data.companies.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center text-[var(--hr-ink-muted)]">
                    등록된 회사 없음
                  </td>
                </tr>
              ) : (
                data.companies.map((comp) => {
                  const isSel = selectedId === comp.id;
                  return (
                    <tr
                      key={comp.id}
                      onClick={() => loadCompany(comp)}
                      className={
                        isSel
                          ? "!bg-[var(--hr-primary-tint)] cursor-pointer"
                          : "cursor-pointer"
                      }
                    >
                      <td>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              loadCompany(comp);
                            }}
                            className={`hr-btn hr-btn-sm ${
                              isSel ? "hr-btn-primary" : ""
                            }`}
                          >
                            편집
                          </button>
                          {isManagerOrAdmin ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDelete(comp.id);
                              }}
                              className="hr-btn hr-btn-danger hr-btn-sm"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>삭제</span>
                            </button>
                          ) : null}
                        </div>
                      </td>
                      <td>
                        <HrBadge
                          label={HR_COMPANY_TYPE_LABELS[comp.companyType]}
                          tone={comp.companyType === "HQ" ? "accent" : "neutral"}
                        />
                      </td>
                      <td className="font-mono">{comp.code}</td>
                      <td className="font-bold">
                        <div className="flex items-center gap-2">
                          {comp.ciImageDataUrl ? (
                            <img
                              src={comp.ciImageDataUrl}
                              alt={comp.name}
                              className="h-5 max-w-[72px] object-contain shrink-0"
                            />
                          ) : null}
                          <span>{comp.name}</span>
                        </div>
                      </td>
                      <td>{comp.ceoName || "-"}</td>
                      <td className="font-mono text-right">{comp.locationCount}개소</td>
                      <td className="font-mono text-right">{comp.employeeCount}명</td>
                      <td>
                        <HrBadge
                          label={comp.isActive ? "사용중" : "미사용"}
                          tone={comp.isActive ? "accent" : "neutral"}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="xl:col-span-5 hr-panel p-4 flex flex-col justify-between gap-3">
          <div className="flex flex-col gap-3">
            <div className="pb-2 border-b border-[var(--hr-border)] text-sm font-bold whitespace-nowrap">
              {selectedId > 0 ? `회사 상세 편집 · ID #${selectedId}` : "신규 본사·자회사 등록"}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <HrField label="회사 구분" required>
                <select
                  value={compType}
                  onChange={(e) => setCompType(e.target.value as HrCompanyType)}
                  className="hr-select w-full"
                >
                  <option value="HQ">본사</option>
                  <option value="SUBSIDIARY">자회사</option>
                </select>
              </HrField>

              <HrField label="회사 코드" required>
                <input
                  type="text"
                  value={compCode}
                  onChange={(e) => setCompCode(e.target.value)}
                  className="hr-input w-full font-mono uppercase"
                />
              </HrField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <HrField label="회사명" required>
                <input
                  type="text"
                  value={compName}
                  onChange={(e) => setCompName(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="대표자명">
                <input
                  type="text"
                  value={ceoName}
                  onChange={(e) => setCeoName(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <HrField label="사업자등록번호">
                <input
                  type="text"
                  value={bizRegNo}
                  onChange={(e) => setBizRegNo(e.target.value)}
                  className="hr-input w-full font-mono"
                />
              </HrField>

              <HrField label="상위 본사">
                <select
                  value={compType === "HQ" ? "" : parentCompanyId}
                  disabled={compType === "HQ"}
                  onChange={(e) => setParentCompanyId(e.target.value)}
                  className="hr-select w-full"
                >
                  <option value="">없음</option>
                  {hqCompanies.map((hq) => (
                    <option key={hq.id} value={String(hq.id)}>
                      {hq.name}
                    </option>
                  ))}
                </select>
              </HrField>
            </div>

            <HrField label="대표 주소">
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <HrField label="사용상태" required>
                <select
                  value={isActive ? "ACTIVE" : "INACTIVE"}
                  onChange={(e) => setIsActive(e.target.value === "ACTIVE")}
                  className="hr-select w-full"
                >
                  <option value="ACTIVE">사용중</option>
                  <option value="INACTIVE">미사용</option>
                </select>
              </HrField>

              <HrField label="정렬 순서">
                <input
                  type="number"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(Number(e.target.value))}
                  className="hr-input w-full font-mono"
                />
              </HrField>
            </div>

            <div className="pt-2 border-t border-[var(--hr-border)] flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="hr-label">회사 CI 이미지</span>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={ciInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={(e) => void handleCiFileChange(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={busy || !isManagerOrAdmin}
                    onClick={() => ciInputRef.current?.click()}
                    className="hr-btn hr-btn-sm"
                  >
                    <Upload className="w-3 h-3" />
                    <span>{ciImageDataUrl ? "CI 변경" : "CI 등록"}</span>
                  </button>
                  {ciImageDataUrl ? (
                    <button
                      type="button"
                      disabled={busy || !isManagerOrAdmin}
                      onClick={() => void handleClearCi()}
                      className="hr-btn hr-btn-danger hr-btn-sm"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>삭제</span>
                    </button>
                  ) : null}
                </div>
              </div>

              {ciImageDataUrl ? (
                <div className="grid grid-cols-2 gap-2">
                  <div className="h-14 rounded border border-[var(--hr-border)] bg-white px-3 flex items-center justify-center overflow-hidden">
                    <img
                      src={ciImageDataUrl}
                      alt={`${compName || "회사"} CI`}
                      className="max-h-10 max-w-full object-contain"
                    />
                  </div>
                  <div className="h-14 rounded border border-[var(--hr-border)] bg-[#141414] px-3 flex items-center justify-center overflow-hidden">
                    <div className="rounded bg-white/95 px-2 py-1 flex items-center justify-center">
                      <img
                        src={ciImageDataUrl}
                        alt={`${compName || "회사"} 모바일 CI`}
                        className="max-h-8 max-w-full object-contain"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="h-14 rounded border border-dashed border-[var(--hr-border-strong)] flex items-center justify-center gap-1.5 text-xs text-[var(--hr-ink-muted)]">
                  <ImageIcon className="w-4 h-4" />
                  <span>등록된 CI 없음 (PNG·JPG·WebP·SVG, 2MB 이하)</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-[var(--hr-border)]">
            <button
              type="button"
              disabled={busy || !isManagerOrAdmin}
              onClick={() => void handleSave()}
              className="hr-btn hr-btn-primary"
            >
              <Save className="w-4 h-4" />
              <span>회사 저장</span>
            </button>
          </div>
        </div>
      </div>

      <div className="hr-audit-bar">
        <div className="whitespace-nowrap">
          전체 회사 {data.companies.length}개사 = 본사 {totalHq}개사 + 자회사 {totalSub}개사
        </div>
        <div className="whitespace-nowrap text-[var(--hr-ink-sub)]">
          소속 사업장 합계 {data.locations.length}개소 · 임직원 합계 {data.directory.length}명
        </div>
      </div>
    </div>
  );
}

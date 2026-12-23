"use client";

import React, { useMemo, useState } from "react";
import { Award, CheckCircle2, Download, Edit3, FileCheck2, FileSignature, Fingerprint, Printer, Send, Trash2, Upload, X } from "lucide-react";
import {
  formatKrCurrency,
  hrApiFetch,
  readHrDocumentFileAsDataUrl,
} from "@/lib/hrClientApi";
import { getKstTodayYmd } from "@/lib/hrStandaloneDomain";
import {
  HR_CERTIFICATE_TYPE_LABELS,
  HR_CONTRACT_STATUS_LABELS,
  HR_EMPLOYEE_DOC_REVIEW_LABELS,
  HR_EMPLOYEE_DOC_TYPE_LABELS,
  type HrCertificateIssue,
  type HrCertificateType,
  type HrContractDoc,
  type HrContractStatus,
  type HrEmployeeDocReviewStatus,
  type HrEmployeeDocType,
  type HrEmployeeDocument,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField, HrSignatureCanvas } from "../shared/HrSharedUi";
import type { HrDesktopViewProps } from "./DesktopAttendanceLedgerView";

export function DesktopContractCertView({
  data,
  onRefresh,
  onError,
  onNotify,
}: HrDesktopViewProps) {
  const isManagerOrAdmin =
    data.user.roleCode === "ADMIN" || data.user.roleCode === "MANAGER";

  const [subTab, setSubTab] = useState<"CONTRACT" | "ONBOARDING_DOCS" | "CERT">("CONTRACT");
  const [busy, setBusy] = useState(false);

  // 서브탭 1: 전자 근로계약서·서약서 상태
  const [contractKindFilter, setContractKindFilter] = useState<string>("ALL");
  const [contractStatusFilter, setContractStatusFilter] = useState<
    "ALL" | HrContractStatus
  >("ALL");
  const [contractKeyword, setContractKeyword] = useState("");
  const [selectedContractId, setSelectedContractId] = useState<number | null>(
    data.contracts[0]?.id ?? null
  );
  const [signatureDataUrl, setSignatureDataUrl] = useState<string>("");

  // 계약서 양식 편집 모달
  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [tplId, setTplId] = useState<number>(0);
  const [tplTitle, setTplTitle] = useState("");
  const [tplKind, setTplKind] = useState("근로계약서");
  const [tplBody, setTplBody] = useState("");

  // 선택 구성원 일괄발송 모달
  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [issueTplId, setIssueTplId] = useState<number>(
    data.contractTemplates[0]?.id ?? 0
  );
  const [issueTitle, setIssueTitle] = useState("");
  const [issueStartDate, setIssueStartDate] = useState(() => getKstTodayYmd());
  const [issueEndDate, setIssueEndDate] = useState("기한의 정함 없음");
  const [issueAlsoNda, setIssueAlsoNda] = useState<boolean>(true);
  const [issueEmpIds, setIssueEmpIds] = useState<number[]>([]);

  // 서브탭 2: 입사서류(통장사본·주민등록등본) 상태
  const [docTypeFilter, setDocTypeFilter] = useState<"ALL" | HrEmployeeDocType>("ALL");
  const [docStatusFilter, setDocStatusFilter] = useState<"ALL" | HrEmployeeDocReviewStatus>("ALL");
  const [docKeyword, setDocKeyword] = useState("");
  const [selectedDocId, setSelectedDocId] = useState<number | null>(
    data.employeeDocuments?.[0]?.id ?? null
  );
  const [docReviewNote, setDocReviewNote] = useState("");
  const [uploadTargetEmpId, setUploadTargetEmpId] = useState<number>(data.user.id);
  const [uploadDocType, setUploadDocType] = useState<HrEmployeeDocType>("BANKBOOK");
  const [uploadBankName, setUploadBankName] = useState("");
  const [uploadBankAccount, setUploadBankAccount] = useState("");

  // 서브탭 2: 재직·경력증명서 발급 상태
  const [certTypeFilter, setCertTypeFilter] = useState<
    "ALL" | HrCertificateType
  >("ALL");
  const [certTargetEmpId, setCertTargetEmpId] = useState<number>(data.user.id);
  const [certType, setCertType] =
    useState<HrCertificateType>("CERT_EMPLOYMENT");
  const [certPurpose, setCertPurpose] = useState("금융기관 제출용");
  const [certSubmitTo, setCertSubmitTo] = useState("제출기관 앞");
  const [selectedCertId, setSelectedCertId] = useState<number | null>(
    data.certificates[0]?.id ?? null
  );

  const contractKinds = useMemo(() => {
    const set = new Set<string>();
    for (const t of data.contractTemplates) {
      if (t.contractKind) set.add(t.contractKind);
    }
    for (const c of data.contracts) {
      if (c.contractKind) set.add(c.contractKind);
    }
    return Array.from(set);
  }, [data.contractTemplates, data.contracts]);

  const filteredContracts = useMemo(() => {
    const kw = contractKeyword.trim().toLowerCase();
    return data.contracts.filter((c) => {
      if (contractKindFilter !== "ALL" && c.contractKind !== contractKindFilter) {
        return false;
      }
      if (
        contractStatusFilter !== "ALL" &&
        c.status !== contractStatusFilter
      ) {
        return false;
      }
      if (kw) {
        const hay = `${c.employeeName} ${c.employeeNo} ${c.departmentName} ${c.title} ${c.contractKind}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [data.contracts, contractKindFilter, contractStatusFilter, contractKeyword]);

  const filteredEmployeeDocs = useMemo(() => {
    const kw = docKeyword.trim().toLowerCase();
    return (data.employeeDocuments || []).filter((doc) => {
      if (docTypeFilter !== "ALL" && doc.docType !== docTypeFilter) {
        return false;
      }
      if (docStatusFilter !== "ALL" && doc.reviewStatus !== docStatusFilter) {
        return false;
      }
      if (kw) {
        const hay = `${doc.employeeName} ${doc.employeeNo} ${doc.departmentName} ${doc.companyName} ${doc.fileName}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [data.employeeDocuments, docTypeFilter, docStatusFilter, docKeyword]);

  const selectedDoc: HrEmployeeDocument | null = useMemo(() => {
    if (filteredEmployeeDocs.length === 0) return null;
    return (
      filteredEmployeeDocs.find((d) => d.id === selectedDocId) ||
      filteredEmployeeDocs[0]
    );
  }, [filteredEmployeeDocs, selectedDocId]);

  const docAudit = useMemo(() => {
    const total = filteredEmployeeDocs.length;
    let approved = 0;
    let submitted = 0;
    let rejected = 0;
    for (const d of filteredEmployeeDocs) {
      if (d.reviewStatus === "APPROVED") approved += 1;
      else if (d.reviewStatus === "REJECTED") rejected += 1;
      else submitted += 1;
    }
    return { total, approved, submitted, rejected };
  }, [filteredEmployeeDocs]);

  const selectedContract: HrContractDoc | null = useMemo(() => {
    if (filteredContracts.length === 0) return null;
    return (
      filteredContracts.find((c) => c.id === selectedContractId) ||
      filteredContracts[0]
    );
  }, [filteredContracts, selectedContractId]);

  const contractAudit = useMemo(() => {
    const total = filteredContracts.length;
    let signed = 0;
    let sent = 0;
    for (const c of filteredContracts) {
      if (c.status === "SIGNED") signed += 1;
      else sent += 1;
    }
    return { total, signed, sent };
  }, [filteredContracts]);

  const filteredCertificates = useMemo(() => {
    return data.certificates.filter((cert) => {
      if (certTypeFilter !== "ALL" && cert.certType !== certTypeFilter) {
        return false;
      }
      return true;
    });
  }, [data.certificates, certTypeFilter]);

  const selectedCertificate: HrCertificateIssue | null = useMemo(() => {
    if (filteredCertificates.length === 0) return null;
    return (
      filteredCertificates.find((c) => c.id === selectedCertId) ||
      filteredCertificates[0]
    );
  }, [filteredCertificates, selectedCertId]);

  const certAudit = useMemo(() => {
    const total = data.certificates.length;
    const empCount = data.certificates.filter(
      (c) => c.certType === "CERT_EMPLOYMENT"
    ).length;
    const careerCount = total - empCount;
    return { total, empCount, careerCount };
  }, [data.certificates]);

  const openTemplateModal = () => {
    if (!isManagerOrAdmin) {
      onError("계약서 양식 편집은 관리자 권한이 필요합니다.");
      return;
    }
    const base = data.contractTemplates[0];
    if (base) {
      setTplId(base.id);
      setTplTitle(base.title);
      setTplKind(base.contractKind);
      setTplBody(base.bodyTemplate);
    } else {
      setTplId(0);
      setTplTitle("표준 근로계약서 양식");
      setTplKind("근로계약서");
      setTplBody("");
    }
    setTplModalOpen(true);
  };

  const handleSelectTemplateInModal = (nextId: number) => {
    setTplId(nextId);
    if (nextId === 0) {
      setTplTitle("");
      setTplKind("근로계약서");
      setTplBody("");
      return;
    }
    const found = data.contractTemplates.find((t) => t.id === nextId);
    if (found) {
      setTplTitle(found.title);
      setTplKind(found.contractKind);
      setTplBody(found.bodyTemplate);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplTitle.trim() || !tplBody.trim()) {
      onError("양식 제목과 계약서 본문을 입력하십시오.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/contracts", {
        method: "POST",
        body: JSON.stringify({
          action: "SAVE_TEMPLATE",
          id: tplId,
          title: tplTitle.trim(),
          contractKind: tplKind.trim(),
          bodyTemplate: tplBody,
        }),
      });
      setTplModalOpen(false);
      onNotify("계약서 양식이 저장되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "양식 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const openIssueModal = () => {
    if (!isManagerOrAdmin) {
      onError("전자계약 일괄발송은 관리자 권한이 필요합니다.");
      return;
    }
    const firstTpl = data.contractTemplates[0];
    setIssueTplId(firstTpl?.id ?? 0);
    setIssueTitle(firstTpl?.title ?? "표준 근로계약서");
    setIssueStartDate(getKstTodayYmd());
    setIssueEndDate("기한의 정함 없음");
    setIssueEmpIds([]);
    setIssueModalOpen(true);
  };

  const handleIssueContracts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueTplId || issueEmpIds.length === 0) {
      onError("계약서 양식과 발송 대상 구성원을 선택하십시오.");
      return;
    }
    setBusy(true);
    try {
      const res = await hrApiFetch<{ success: true; issuedCount: number }>(
        "/api/hr/contracts",
        {
          method: "POST",
          body: JSON.stringify({
            action: "ISSUE_CONTRACTS",
            templateId: issueTplId,
            employeeIds: issueEmpIds,
            title: issueTitle.trim(),
            contractStartDate: issueStartDate,
            contractEndDate: issueEndDate.trim() || "기한의 정함 없음",
            alsoIssueNda: issueAlsoNda,
          }),
        }
      );
      setIssueModalOpen(false);
      onNotify(`${res.issuedCount}건 전자계약서·서약서가 발송되었습니다.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "계약서 발송에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleSignContract = async () => {
    if (!selectedContract) return;
    if (!signatureDataUrl.startsWith("data:image/")) {
      onError("자필 전자서명 영역에 서명을 기입하십시오.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/contracts", {
        method: "POST",
        body: JSON.stringify({
          action: "SIGN_CONTRACT",
          id: selectedContract.id,
          contractId: selectedContract.id,
          signatureDataUrl,
        }),
      });
      setSignatureDataUrl("");
      onNotify("전자 근로계약서 서명 체결이 완료되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "전자서명 체결에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleUploadPcEmployeeDoc = async (file: File | null) => {
    if (!file || busy) return;
    setBusy(true);
    try {
      const parsed = await readHrDocumentFileAsDataUrl(file);
      const res = await hrApiFetch<{ success: true; id: number }>(
        "/api/hr/contracts",
        {
          method: "POST",
          body: JSON.stringify({
            action: "UPLOAD_EMPLOYEE_DOC",
            employeeId: isManagerOrAdmin ? uploadTargetEmpId : data.user.id,
            docType: uploadDocType,
            fileName: parsed.fileName,
            mimeType: parsed.mimeType,
            fileDataUrl: parsed.fileDataUrl,
            bankName: uploadDocType === "BANKBOOK" ? uploadBankName.trim() : "",
            accountNumberMasked:
              uploadDocType === "BANKBOOK" ? uploadBankAccount.trim() : "",
          }),
        }
      );
      setSelectedDocId(res.id);
      onNotify(`${HR_EMPLOYEE_DOC_TYPE_LABELS[uploadDocType]} 업로드 완료`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "입사서류 업로드 실패");
    } finally {
      setBusy(false);
    }
  };

  const handleReviewEmployeeDoc = async (
    docId: number,
    reviewStatus: "APPROVED" | "REJECTED"
  ) => {
    if (!isManagerOrAdmin || busy) return;
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/contracts", {
        method: "POST",
        body: JSON.stringify({
          action: "REVIEW_EMPLOYEE_DOC",
          id: docId,
          reviewStatus,
          reviewNote: docReviewNote.trim(),
        }),
      });
      setDocReviewNote("");
      onNotify(
        reviewStatus === "APPROVED"
          ? "입사서류 확인완료 처리되었습니다."
          : "입사서류 보완요청 처리되었습니다."
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "검수 처리 실패");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteEmployeeDoc = async (docId: number) => {
    if (busy) return;
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/contracts", {
        method: "POST",
        body: JSON.stringify({
          action: "DELETE_EMPLOYEE_DOC",
          id: docId,
        }),
      });
      onNotify("입사서류가 삭제되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "서류 삭제 실패");
    } finally {
      setBusy(false);
    }
  };

  const handleIssueCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!certPurpose.trim() || !certSubmitTo.trim()) {
      onError("발급용도와 제출처를 입력하십시오.");
      return;
    }
    setBusy(true);
    try {
      const res = await hrApiFetch<{
        success: true;
        id: number;
        issueNo: string;
      }>("/api/hr/contracts", {
        method: "POST",
        body: JSON.stringify({
          action: "ISSUE_CERTIFICATE",
          employeeId: isManagerOrAdmin ? certTargetEmpId : data.user.id,
          certType,
          purpose: certPurpose.trim(),
          submitTo: certSubmitTo.trim(),
        }),
      });
      setSelectedCertId(res.id);
      onNotify(`증명서 ${res.issueNo} 발급이 완료되었습니다.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "증명서 발급에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const canSignSelected =
    selectedContract &&
    selectedContract.status !== "SIGNED" &&
    (selectedContract.employeeId === data.user.id ||
      data.user.roleCode === "ADMIN");

  return (
    <div className="flex flex-col gap-3 h-full">
      {/* 서브탭 전환 */}
      <div className="hr-no-print hr-subbar p-1.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSubTab("CONTRACT")}
          className={`hr-btn ${
            subTab === "CONTRACT" ? "hr-btn-primary" : ""
          }`}
        >
          <FileSignature className="w-3.5 h-3.5" />
          <span>전자 근로계약서·서약서</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("ONBOARDING_DOCS")}
          className={`hr-btn ${
            subTab === "ONBOARDING_DOCS" ? "hr-btn-primary" : ""
          }`}
        >
          <FileCheck2 className="w-3.5 h-3.5" />
          <span>입사서류(통장·주민등록등본)</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("CERT")}
          className={`hr-btn ${subTab === "CERT" ? "hr-btn-primary" : ""}`}
        >
          <Award className="w-3.5 h-3.5" />
          <span>재직·경력증명서 발급</span>
        </button>
      </div>

      {subTab === "CONTRACT" ? (
        <>
          {/* 1. 좌상단 필터 + 2. 우상단 양식편집·일괄발송 */}
          <div className="hr-no-print hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-2.5">
              <HrField label="계약 유형">
                <select
                  value={contractKindFilter}
                  onChange={(e) => setContractKindFilter(e.target.value)}
                  className="hr-select w-40"
                >
                  <option value="ALL">전체 유형</option>
                  {contractKinds.map((kind) => (
                    <option key={kind} value={kind}>
                      {kind}
                    </option>
                  ))}
                </select>
              </HrField>

              <HrField label="체결상태">
                <select
                  value={contractStatusFilter}
                  onChange={(e) =>
                    setContractStatusFilter(
                      e.target.value as "ALL" | HrContractStatus
                    )
                  }
                  className="hr-select w-36"
                >
                  <option value="ALL">전체</option>
                  <option value="SENT">서명대기</option>
                  <option value="SIGNED">체결완료</option>
                </select>
              </HrField>

              <HrField label="검색어">
                <input
                  type="text"
                  value={contractKeyword}
                  onChange={(e) => setContractKeyword(e.target.value)}
                  className="hr-input w-48"
                />
              </HrField>
            </div>

            {isManagerOrAdmin ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={openTemplateModal}
                  className="hr-btn"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>계약서양식 편집</span>
                </button>
                <button
                  type="button"
                  onClick={openIssueModal}
                  className="hr-btn hr-btn-primary"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>선택 구성원 일괄발송</span>
                </button>
              </div>
            ) : null}
          </div>

          {/* 3. 중앙 본문 마스터-디테일: 좌측 계약목록 | 우측 계약문서·전자서명 뷰어 */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 flex-1 min-h-[430px]">
            <div className="hr-no-print xl:col-span-6 hr-grid-wrap">
              <table className="hr-grid">
                <thead>
                  <tr>
                    <th>조치</th>
                    <th>체결상태</th>
                    <th>성명</th>
                    <th>부서</th>
                    <th>계약서 제목</th>
                    <th>월 기본급</th>
                    <th>계약기간</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredContracts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="text-center text-[var(--hr-ink-muted)]"
                      >
                        내용 없음
                      </td>
                    </tr>
                  ) : (
                    filteredContracts.map((doc) => {
                      const isSel = selectedContract?.id === doc.id;
                      return (
                        <tr
                          key={doc.id}
                          onClick={() => {
                            setSelectedContractId(doc.id);
                            setSignatureDataUrl("");
                          }}
                          className={
                            isSel
                              ? "!bg-[var(--hr-primary-tint)] cursor-pointer"
                              : "cursor-pointer"
                          }
                        >
                          <td>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedContractId(doc.id);
                                setSignatureDataUrl("");
                              }}
                              className={`hr-btn hr-btn-sm ${
                                isSel ? "hr-btn-primary" : ""
                              }`}
                            >
                              열람·서명
                            </button>
                          </td>
                          <td>
                            <HrBadge
                              label={HR_CONTRACT_STATUS_LABELS[doc.status]}
                              tone={
                                doc.status === "SIGNED" ? "accent" : "alert"
                              }
                            />
                          </td>
                          <td className="font-bold">{doc.employeeName}</td>
                          <td>{doc.departmentName}</td>
                          <td title={doc.title}>{doc.title}</td>
                          <td className="font-mono">
                            {formatKrCurrency(doc.salaryAmount)}
                          </td>
                          <td className="font-mono">
                            {doc.contractStartDate} ~ {doc.contractEndDate}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* 우측 계약서 원문 및 전자서명 패드 */}
            <div className="xl:col-span-6 hr-panel hr-print-sheet p-4 flex flex-col justify-between gap-3">
              {!selectedContract ? (
                <div className="flex-1 flex items-center justify-center text-xs text-[var(--hr-ink-muted)]">
                  내용 없음
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--hr-border)]">
                      <span className="text-sm font-bold truncate">
                        {selectedContract.title}
                      </span>
                      <HrBadge
                        label={
                          HR_CONTRACT_STATUS_LABELS[selectedContract.status]
                        }
                        tone={
                          selectedContract.status === "SIGNED"
                            ? "accent"
                            : "alert"
                        }
                      />
                    </div>

                    <div className="hr-subbar p-3.5 text-xs leading-relaxed whitespace-pre-wrap max-h-[260px] overflow-auto font-sans">
                      {selectedContract.renderedBody}
                    </div>

                    {selectedContract.status === "SIGNED" ? (
                      <div className="hr-subbar p-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-col gap-1 text-xs min-w-0">
                          <span className="font-bold text-[var(--hr-success)] whitespace-nowrap">
                            전자서명 체결 완료 (부인방지 증적 저장됨)
                          </span>
                          {selectedContract.biometricVerified ? (
                            <span className="inline-flex items-center gap-1 font-bold text-[var(--hr-accent)] whitespace-nowrap">
                              <Fingerprint className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                생체 본인확인: 지문·Face ID (
                                {selectedContract.biometricDeviceLabel || "등록 단말"})
                              </span>
                            </span>
                          ) : null}
                          <span className="font-mono text-[var(--hr-ink-sub)] whitespace-nowrap">
                            서명 타임스탬프:{" "}
                            {selectedContract.signedAt
                              ? selectedContract.signedAt
                                  .slice(0, 19)
                                  .replace("T", " ")
                              : "-"}
                          </span>
                          <span className="font-mono text-[var(--hr-ink-sub)] whitespace-nowrap">
                            서명자 접속IP: {selectedContract.signerIp || "-"}
                          </span>
                          {selectedContract.documentHash ? (
                            <span className="font-mono text-[11px] text-[var(--hr-ink-muted)] truncate">
                              무결성 해시(SHA-256): {selectedContract.documentHash}
                            </span>
                          ) : null}
                        </div>
                        {selectedContract.signatureDataUrl ? (
                          <img
                            src={selectedContract.signatureDataUrl}
                            alt="체결된 전자서명"
                            className="h-16 w-44 object-contain border border-[var(--hr-border-strong)] rounded bg-[var(--hr-paper)] p-1 shrink-0"
                          />
                        ) : null}
                      </div>
                    ) : canSignSelected ? (
                      <div className="hr-no-print pt-1">
                        <HrSignatureCanvas onChange={setSignatureDataUrl} />
                      </div>
                    ) : (
                      <div className="hr-subbar p-3 text-xs text-[var(--hr-ink-sub)]">
                        계약 당사자 {selectedContract.employeeName} 구성원의
                        서명 대기 상태입니다.
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 4. 우하단 대차대조 감사 바 */}
          <div className="hr-no-print hr-audit-bar">
            <div className="whitespace-nowrap">
              발송총계 {contractAudit.total}건 = 체결완료{" "}
              {contractAudit.signed}건 + 서명대기 {contractAudit.sent}건
            </div>

            <div className="flex items-center gap-2">
              {selectedContract ? (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="hr-btn"
                >
                  <Printer className="w-4 h-4" />
                  <span>계약서 인쇄</span>
                </button>
              ) : null}

              {canSignSelected ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSignContract()}
                  className="hr-btn hr-btn-success"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>전자서명 체결 확정</span>
                </button>
              ) : null}
            </div>
          </div>
        </>
      ) : subTab === "ONBOARDING_DOCS" ? (
        <>
          {/* 서브탭 2: 입사서류(통장사본·주민등록등본) 관리 */}
          <div className="hr-no-print hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-2.5">
              <HrField label="서류 구분">
                <select
                  value={docTypeFilter}
                  onChange={(e) =>
                    setDocTypeFilter(e.target.value as "ALL" | HrEmployeeDocType)
                  }
                  className="hr-select w-36"
                >
                  <option value="ALL">전체</option>
                  <option value="BANKBOOK">통장사본</option>
                  <option value="ID_CARD">주민등록등본</option>
                </select>
              </HrField>

              <HrField label="검수 상태">
                <select
                  value={docStatusFilter}
                  onChange={(e) =>
                    setDocStatusFilter(
                      e.target.value as "ALL" | HrEmployeeDocReviewStatus
                    )
                  }
                  className="hr-select w-36"
                >
                  <option value="ALL">전체</option>
                  <option value="SUBMITTED">제출완료</option>
                  <option value="APPROVED">확인완료</option>
                  <option value="REJECTED">보완요청</option>
                </select>
              </HrField>

              <HrField label="검색어">
                <input
                  type="text"
                  value={docKeyword}
                  onChange={(e) => setDocKeyword(e.target.value)}
                  className="hr-input w-48"
                />
              </HrField>
            </div>

            <div className="flex flex-wrap items-end gap-2">
              {isManagerOrAdmin ? (
                <HrField label="대상 구성원">
                  <select
                    value={uploadTargetEmpId}
                    onChange={(e) => setUploadTargetEmpId(Number(e.target.value))}
                    className="hr-select w-40"
                  >
                    {data.directory.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.departmentName})
                      </option>
                    ))}
                  </select>
                </HrField>
              ) : null}

              <HrField label="업로드 서류">
                <select
                  value={uploadDocType}
                  onChange={(e) =>
                    setUploadDocType(e.target.value as HrEmployeeDocType)
                  }
                  className="hr-select w-32"
                >
                  <option value="BANKBOOK">통장사본</option>
                  <option value="ID_CARD">주민등록등본</option>
                </select>
              </HrField>

              {uploadDocType === "BANKBOOK" ? (
                <>
                  <HrField label="은행명">
                    <input
                      type="text"
                      value={uploadBankName}
                      onChange={(e) => setUploadBankName(e.target.value)}
                      className="hr-input w-28"
                    />
                  </HrField>
                  <HrField label="계좌번호">
                    <input
                      type="text"
                      value={uploadBankAccount}
                      onChange={(e) => setUploadBankAccount(e.target.value)}
                      className="hr-input w-40"
                    />
                  </HrField>
                </>
              ) : null}

              <label className="hr-btn hr-btn-primary cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>서류 업로드</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  disabled={busy}
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    e.target.value = "";
                    void handleUploadPcEmployeeDoc(f);
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 flex-1 min-h-[430px]">
            <div className="xl:col-span-6 hr-grid-wrap">
              <table className="hr-grid">
                <thead>
                  <tr>
                    <th>조치</th>
                    <th>서류구분</th>
                    <th>검수상태</th>
                    <th>성명</th>
                    <th>소속</th>
                    <th>파일명</th>
                    <th>제출일시</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEmployeeDocs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="text-center text-[var(--hr-ink-muted)]"
                      >
                        제출된 입사서류가 없습니다.
                      </td>
                    </tr>
                  ) : (
                    filteredEmployeeDocs.map((doc) => {
                      const isSel = selectedDoc?.id === doc.id;
                      const stTone =
                        doc.reviewStatus === "APPROVED"
                          ? "success"
                          : doc.reviewStatus === "REJECTED"
                          ? "alert"
                          : "accent";
                      return (
                        <tr
                          key={doc.id}
                          onClick={() => {
                            setSelectedDocId(doc.id);
                            setDocReviewNote(doc.reviewNote || "");
                          }}
                          className={
                            isSel
                              ? "!bg-[var(--hr-primary-tint)] cursor-pointer"
                              : "cursor-pointer"
                          }
                        >
                          <td>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedDocId(doc.id);
                                setDocReviewNote(doc.reviewNote || "");
                              }}
                              className={`hr-btn hr-btn-sm ${
                                isSel ? "hr-btn-primary" : ""
                              }`}
                            >
                              열람
                            </button>
                          </td>
                          <td>
                            <HrBadge
                              label={HR_EMPLOYEE_DOC_TYPE_LABELS[doc.docType]}
                              tone="neutral"
                            />
                          </td>
                          <td>
                            <HrBadge
                              label={HR_EMPLOYEE_DOC_REVIEW_LABELS[doc.reviewStatus]}
                              tone={stTone}
                            />
                          </td>
                          <td className="font-bold">{doc.employeeName}</td>
                          <td>{doc.departmentName}</td>
                          <td className="truncate max-w-[160px]" title={doc.fileName}>
                            {doc.fileName}
                          </td>
                          <td className="font-mono">
                            {doc.uploadedAt.slice(0, 16).replace("T", " ")}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* 우측 입사서류 미리보기 및 검수 */}
            <div className="xl:col-span-6 hr-panel p-4 flex flex-col justify-between gap-3">
              {!selectedDoc ? (
                <div className="flex-1 flex items-center justify-center text-xs text-[var(--hr-ink-muted)]">
                  좌측 목록에서 서류를 선택하십시오.
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--hr-border)]">
                      <span className="text-sm font-bold truncate">
                        [{HR_EMPLOYEE_DOC_TYPE_LABELS[selectedDoc.docType]}]{" "}
                        {selectedDoc.employeeName} ({selectedDoc.employeeNo})
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={selectedDoc.fileDataUrl}
                          download={selectedDoc.fileName}
                          className="hr-btn hr-btn-sm"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>다운로드</span>
                        </a>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteEmployeeDoc(selectedDoc.id)}
                          className="hr-btn hr-btn-sm"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-[var(--hr-danger)]" />
                          <span>삭제</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs hr-subbar p-2.5">
                      <span>소속: {selectedDoc.companyName} {selectedDoc.departmentName}</span>
                      <span>파일: {selectedDoc.fileName}</span>
                      {selectedDoc.docType === "BANKBOOK" ? (
                        <>
                          <span>급여은행: {selectedDoc.bankName || "-"}</span>
                          <span>계좌번호: {selectedDoc.accountNumberMasked || "-"}</span>
                        </>
                      ) : null}
                      <span>
                        검수상태: {HR_EMPLOYEE_DOC_REVIEW_LABELS[selectedDoc.reviewStatus]}
                        {selectedDoc.reviewedByName ? ` (${selectedDoc.reviewedByName})` : ""}
                      </span>
                      <span>
                        제출일시: {selectedDoc.uploadedAt.slice(0, 16).replace("T", " ")}
                      </span>
                    </div>

                    <div className="border border-[var(--hr-border)] rounded bg-[var(--hr-bg-sub)] p-2 flex items-center justify-center min-h-[240px] max-h-[360px] overflow-auto">
                      {selectedDoc.mimeType.startsWith("image/") ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={selectedDoc.fileDataUrl}
                          alt={selectedDoc.fileName}
                          className="max-h-[340px] object-contain"
                        />
                      ) : (
                        <iframe
                          src={selectedDoc.fileDataUrl}
                          title={selectedDoc.fileName}
                          className="w-full h-[340px] border-0"
                        />
                      )}
                    </div>
                  </div>

                  {isManagerOrAdmin ? (
                    <div className="pt-2.5 border-t border-[var(--hr-border)] flex flex-wrap items-end justify-between gap-2">
                      <HrField label="검수 메모" className="flex-1 min-w-[200px]">
                        <input
                          type="text"
                          value={docReviewNote}
                          onChange={(e) => setDocReviewNote(e.target.value)}
                          placeholder="보완요청 사유 등"
                          className="hr-input w-full"
                        />
                      </HrField>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleReviewEmployeeDoc(selectedDoc.id, "REJECTED")
                          }
                          className="hr-btn"
                        >
                          <span>보완요청</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleReviewEmployeeDoc(selectedDoc.id, "APPROVED")
                          }
                          className="hr-btn hr-btn-success"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>확인완료</span>
                        </button>
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </div>

          <div className="hr-no-print hr-audit-bar">
            <div className="whitespace-nowrap">
              입사서류 {docAudit.total}건 = 확인완료 {docAudit.approved}건 + 제출완료{" "}
              {docAudit.submitted}건 + 보완요청 {docAudit.rejected}건
            </div>
          </div>
        </>
      ) : (
        <>
          {/* 서브탭 2: 재직·경력증명서 발급 */}
          <div className="hr-no-print hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-2.5">
              <HrField label="증명서 구분 필터">
                <select
                  value={certTypeFilter}
                  onChange={(e) =>
                    setCertTypeFilter(
                      e.target.value as "ALL" | HrCertificateType
                    )
                  }
                  className="hr-select w-36"
                >
                  <option value="ALL">전체</option>
                  <option value="CERT_EMPLOYMENT">재직증명서</option>
                  <option value="CERT_CAREER">경력증명서</option>
                </select>
              </HrField>
            </div>

            <button
              type="button"
              disabled={!selectedCertificate}
              onClick={() => window.print()}
              className="hr-btn hr-btn-primary"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>A4 인쇄</span>
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 flex-1 min-h-[450px]">
            {/* 좌측: 즉시 발급 폼 + 발급 이력 그리드 */}
            <div className="hr-no-print xl:col-span-6 flex flex-col gap-3">
              <form
                onSubmit={handleIssueCertificate}
                className="hr-panel p-4 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between pb-2 border-b border-[var(--hr-border)]">
                  <span className="text-xs font-bold whitespace-nowrap">
                    신규 증명서 즉시 발급
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <HrField label="대상 구성원" required>
                    <select
                      value={isManagerOrAdmin ? certTargetEmpId : data.user.id}
                      onChange={(e) =>
                        setCertTargetEmpId(Number(e.target.value))
                      }
                      disabled={!isManagerOrAdmin}
                      className="hr-select w-full"
                    >
                      {isManagerOrAdmin ? (
                        data.directory.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name} · {emp.departmentName}
                          </option>
                        ))
                      ) : (
                        <option value={data.user.id}>
                          {data.user.name} · {data.user.departmentName}
                        </option>
                      )}
                    </select>
                  </HrField>

                  <HrField label="증명서 종류" required>
                    <select
                      value={certType}
                      onChange={(e) =>
                        setCertType(e.target.value as HrCertificateType)
                      }
                      className="hr-select w-full"
                    >
                      <option value="CERT_EMPLOYMENT">재직증명서</option>
                      <option value="CERT_CAREER">경력증명서</option>
                    </select>
                  </HrField>

                  <HrField label="발급용도" required>
                    <input
                      type="text"
                      value={certPurpose}
                      onChange={(e) => setCertPurpose(e.target.value)}
                      className="hr-input w-full"
                    />
                  </HrField>

                  <HrField label="제출처" required>
                    <input
                      type="text"
                      value={certSubmitTo}
                      onChange={(e) => setCertSubmitTo(e.target.value)}
                      className="hr-input w-full"
                    />
                  </HrField>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="hr-btn hr-btn-primary"
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>증명서 발급</span>
                  </button>
                </div>
              </form>

              <div className="hr-grid-wrap flex-1 min-h-[220px]">
                <table className="hr-grid">
                  <thead>
                    <tr>
                      <th>조치</th>
                      <th>발급번호</th>
                      <th>증명서 종류</th>
                      <th>성명</th>
                      <th>발급용도</th>
                      <th>제출처</th>
                      <th>발급일</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCertificates.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="text-center text-[var(--hr-ink-muted)]"
                        >
                          내용 없음
                        </td>
                      </tr>
                    ) : (
                      filteredCertificates.map((cert) => {
                        const isSel = selectedCertificate?.id === cert.id;
                        return (
                          <tr
                            key={cert.id}
                            onClick={() => setSelectedCertId(cert.id)}
                            className={
                              isSel
                                ? "!bg-[var(--hr-primary-tint)] cursor-pointer"
                                : "cursor-pointer"
                            }
                          >
                            <td>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedCertId(cert.id);
                                }}
                                className={`hr-btn hr-btn-sm ${
                                  isSel ? "hr-btn-primary" : ""
                                }`}
                              >
                                열람
                              </button>
                            </td>
                            <td className="font-mono font-bold">
                              {cert.issueNo}
                            </td>
                            <td>
                              <HrBadge
                                label={
                                  HR_CERTIFICATE_TYPE_LABELS[cert.certType]
                                }
                                tone="accent"
                              />
                            </td>
                            <td className="font-bold">{cert.employeeName}</td>
                            <td>{cert.purpose}</td>
                            <td>{cert.submitTo}</td>
                            <td className="font-mono">
                              {cert.issuedAt.slice(0, 10)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 우측: A4 공식 증명서 출력 시트 */}
            <div className="xl:col-span-6 hr-panel hr-print-sheet p-6 bg-[var(--hr-paper)] text-[var(--hr-ink)] flex flex-col justify-between">
              {!selectedCertificate ? (
                <div className="flex-1 flex items-center justify-center text-xs text-[var(--hr-ink-muted)]">
                  내용 없음
                </div>
              ) : (
                <div className="flex flex-col gap-6">
                  <div className="flex items-center justify-between text-xs font-mono text-[var(--hr-muted)]">
                    <span>발급번호: {selectedCertificate.issueNo}</span>
                    <span>발급담당: {selectedCertificate.issuerName}</span>
                  </div>

                  <h2 className="text-2xl font-extrabold text-center tracking-[0.35em] py-3 border-y-2 border-[var(--hr-ink)]">
                    {selectedCertificate.certType === "CERT_CAREER"
                      ? "경력증명서"
                      : "재직증명서"}
                  </h2>

                  <table className="w-full border-collapse border border-[var(--hr-ink)] text-xs">
                    <tbody>
                      <tr>
                        <th className="w-28 bg-[var(--hr-tint)] border border-[var(--hr-ink)] p-2.5 text-left font-bold whitespace-nowrap">
                          성명
                        </th>
                        <td className="border border-[var(--hr-ink)] p-2.5 font-bold whitespace-nowrap">
                          {selectedCertificate.employeeName}
                        </td>
                        <th className="w-28 bg-[var(--hr-tint)] border border-[var(--hr-ink)] p-2.5 text-left font-bold whitespace-nowrap">
                          사번
                        </th>
                        <td className="border border-[var(--hr-ink)] p-2.5 font-mono whitespace-nowrap">
                          {selectedCertificate.employeeNo}
                        </td>
                      </tr>
                      <tr>
                        <th className="bg-[var(--hr-tint)] border border-[var(--hr-ink)] p-2.5 text-left font-bold whitespace-nowrap">
                          소속 부서
                        </th>
                        <td className="border border-[var(--hr-ink)] p-2.5 whitespace-nowrap">
                          {selectedCertificate.departmentName}
                        </td>
                        <th className="bg-[var(--hr-tint)] border border-[var(--hr-ink)] p-2.5 text-left font-bold whitespace-nowrap">
                          직급
                        </th>
                        <td className="border border-[var(--hr-ink)] p-2.5 whitespace-nowrap">
                          {selectedCertificate.positionName}
                        </td>
                      </tr>
                      <tr>
                        <th className="bg-[var(--hr-tint)] border border-[var(--hr-ink)] p-2.5 text-left font-bold whitespace-nowrap">
                          재직기간
                        </th>
                        <td
                          colSpan={3}
                          className="border border-[var(--hr-ink)] p-2.5 font-mono whitespace-nowrap"
                        >
                          {selectedCertificate.hireDate} ~{" "}
                          {selectedCertificate.resignDate || "현재 재직 중"}
                        </td>
                      </tr>
                      <tr>
                        <th className="bg-[var(--hr-tint)] border border-[var(--hr-ink)] p-2.5 text-left font-bold whitespace-nowrap">
                          발급용도
                        </th>
                        <td className="border border-[var(--hr-ink)] p-2.5 whitespace-nowrap">
                          {selectedCertificate.purpose}
                        </td>
                        <th className="bg-[var(--hr-tint)] border border-[var(--hr-ink)] p-2.5 text-left font-bold whitespace-nowrap">
                          제출처
                        </th>
                        <td className="border border-[var(--hr-ink)] p-2.5 whitespace-nowrap">
                          {selectedCertificate.submitTo}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="py-8 text-center flex flex-col gap-5">
                    <p className="text-sm font-bold text-[var(--hr-ink)]">
                      위와 같이{" "}
                      {selectedCertificate.certType === "CERT_CAREER"
                        ? "경력 사항이"
                        : "당사에 재직하고 있음이"}{" "}
                      사실임을 증명합니다.
                    </p>
                    <p className="text-xs font-mono text-[var(--hr-ink)]">
                      발급일자: {selectedCertificate.issuedAt.slice(0, 10)}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[var(--hr-line)] flex items-center justify-between">
                    <div className="text-xs text-[var(--hr-muted)] flex flex-col gap-0.5">
                      <span>주소: 경기도 안양시 동안구 시민대로 248번길 25</span>
                      <span>발급시스템: www.dragonrpa.co.kr/hr</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-base font-extrabold text-[var(--hr-ink)] whitespace-nowrap">
                        (주)드래곤알피에이 대표이사 이정용
                      </span>
                      <span className="w-12 h-12 border-2 border-[var(--hr-alert)] text-[var(--hr-alert)] text-[10px] font-extrabold flex items-center justify-center text-center leading-tight rounded-sm shrink-0">
                        대표이사
                        <br />
                        직인생략
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="hr-no-print hr-audit-bar">
            <div className="whitespace-nowrap">
              증명서 발급총계 {certAudit.total}건 = 재직증명서{" "}
              {certAudit.empCount}건 + 경력증명서 {certAudit.careerCount}건
            </div>

            <button
              type="button"
              disabled={!selectedCertificate}
              onClick={() => window.print()}
              className="hr-btn hr-btn-primary"
            >
              <Printer className="w-4 h-4" />
              <span>A4 인쇄</span>
            </button>
          </div>
        </>
      )}

      {/* 계약서 양식 편집 모달 */}
      {tplModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <form
            onSubmit={handleSaveTemplate}
            className="hr-panel w-full max-w-2xl p-4 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                근로계약서 양식 편집
              </span>
              <button
                type="button"
                onClick={() => setTplModalOpen(false)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <HrField label="기존 양식 선택">
                <select
                  value={tplId}
                  onChange={(e) =>
                    handleSelectTemplateInModal(Number(e.target.value))
                  }
                  className="hr-select w-full"
                >
                  <option value={0}>신규 양식 작성</option>
                  {data.contractTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </HrField>

              <HrField label="양식 제목" required>
                <input
                  type="text"
                  value={tplTitle}
                  onChange={(e) => setTplTitle(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="계약 구분" required>
                <input
                  type="text"
                  value={tplKind}
                  onChange={(e) => setTplKind(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>
            </div>

            <HrField label="계약서 본문 템플릿" required>
              <textarea
                rows={11}
                value={tplBody}
                onChange={(e) => setTplBody(e.target.value)}
                className="hr-textarea w-full font-mono text-xs"
              />
            </HrField>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hr-border)]">
              <button
                type="button"
                onClick={() => setTplModalOpen(false)}
                className="hr-btn"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={busy}
                className="hr-btn hr-btn-primary"
              >
                양식 저장
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* 선택 구성원 계약서 일괄발송 모달 */}
      {issueModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <form
            onSubmit={handleIssueContracts}
            className="hr-panel w-full max-w-2xl p-4 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                선택 구성원 근로계약서 일괄발송
              </span>
              <button
                type="button"
                onClick={() => setIssueModalOpen(false)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <HrField label="적용 계약서·서약서 유형" required>
                <select
                  value={issueTplId}
                  onChange={(e) => {
                    const nextId = Number(e.target.value);
                    setIssueTplId(nextId);
                    const found = data.contractTemplates.find(
                      (t) => t.id === nextId
                    );
                    if (found) setIssueTitle(found.title);
                  }}
                  className="hr-select w-full"
                >
                  {data.contractTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      [{t.contractKind}] {t.title}
                    </option>
                  ))}
                </select>
              </HrField>

              <HrField label="발송 문서 제목" required>
                <input
                  type="text"
                  value={issueTitle}
                  onChange={(e) => setIssueTitle(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="계약 시작일" required>
                <input
                  type="date"
                  value={issueStartDate}
                  onChange={(e) => setIssueStartDate(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="계약 종료조건" required>
                <input
                  type="text"
                  value={issueEndDate}
                  onChange={(e) => setIssueEndDate(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>
            </div>

            {data.contractTemplates.find((t) => t.id === issueTplId)?.contractKind !==
            "비밀유지서약서" ? (
              <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--hr-ink)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={issueAlsoNda}
                  onChange={(e) => setIssueAlsoNda(e.target.checked)}
                />
                <span>비밀유지서약서(NDA) 함께 동시 발송</span>
              </label>
            ) : null}

            <div className="hr-grid-wrap max-h-56">
              <table className="hr-grid">
                <thead>
                  <tr>
                    <th className="w-10 text-center">
                      <input
                        type="checkbox"
                        aria-label="전체 구성원 선택"
                        checked={
                          data.directory.length > 0 &&
                          issueEmpIds.length === data.directory.length
                        }
                        onChange={() =>
                          setIssueEmpIds(
                            issueEmpIds.length === data.directory.length
                              ? []
                              : data.directory.map((e) => e.id)
                          )
                        }
                      />
                    </th>
                    <th>성명</th>
                    <th>사번</th>
                    <th>부서</th>
                    <th>직급</th>
                    <th>입사일</th>
                  </tr>
                </thead>
                <tbody>
                  {data.directory.map((emp) => (
                    <tr key={emp.id}>
                      <td className="text-center">
                        <input
                          type="checkbox"
                          checked={issueEmpIds.includes(emp.id)}
                          onChange={() =>
                            setIssueEmpIds((prev) =>
                              prev.includes(emp.id)
                                ? prev.filter((id) => id !== emp.id)
                                : [...prev, emp.id]
                            )
                          }
                        />
                      </td>
                      <td className="font-bold">{emp.name}</td>
                      <td className="font-mono">{emp.employeeNo}</td>
                      <td>{emp.departmentName}</td>
                      <td>{emp.positionName}</td>
                      <td className="font-mono">{emp.hireDate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[var(--hr-border)]">
              <span className="text-xs font-bold whitespace-nowrap">
                발송 선택 인원: {issueEmpIds.length}명
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIssueModalOpen(false)}
                  className="hr-btn"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="hr-btn hr-btn-primary"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>전자계약 발송</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

export default DesktopContractCertView;

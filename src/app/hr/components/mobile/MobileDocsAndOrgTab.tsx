"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Phone } from "lucide-react";
import type {
  HrBootstrapPayload,
  HrCertificateType,
} from "@/lib/hrStandaloneTypes";
import {
  HR_CERTIFICATE_TYPE_LABELS,
  HR_CONTRACT_STATUS_LABELS,
  HR_PAYROLL_STATUS_LABELS,
} from "@/lib/hrStandaloneTypes";
import { getKstTodayYmd } from "@/lib/hrStandaloneDomain";
import { formatKrCurrency, hrApiFetch } from "@/lib/hrClientApi";
import { HrBadge, HrField, HrSignatureCanvas } from "../shared/HrSharedUi";
import { MobileLocationManageSection } from "./MobileLocationManageSection";

export interface MobileDocsAndOrgTabProps {
  data: HrBootstrapPayload;
  onRefresh: (opts?: { ym?: string; date?: string }) => Promise<void>;
  onError: (message: string) => void;
  onNotify: (message: string) => void;
  openLocationNonce?: number;
}

type DocsSubSegment =
  | "CONTRACT"
  | "PAYROLL"
  | "CERTIFICATE"
  | "ROOM"
  | "DIRECTORY"
  | "LOCATION";

const SUB_SEGMENTS: Array<{
  key: DocsSubSegment;
  label: string;
  adminOnly?: boolean;
}> = [
  { key: "LOCATION", label: "근무지설정", adminOnly: true },
  { key: "CONTRACT", label: "근로계약서" },
  { key: "PAYROLL", label: "급여명세서" },
  { key: "CERTIFICATE", label: "증명서발급" },
  { key: "ROOM", label: "회의실예약" },
  { key: "DIRECTORY", label: "구성원조회" },
];

export function MobileDocsAndOrgTab({
  data,
  onRefresh,
  onError,
  onNotify,
  openLocationNonce = 0,
}: MobileDocsAndOrgTabProps) {
  const todayYmd = data.selectedDate || getKstTodayYmd();
  const isManagerOrAdmin =
    data.myMenuPermissions?.MOBILE_LOCATION?.canView ??
    (data.user.roleCode === "ADMIN" || data.user.roleCode === "MANAGER");
  const visibleSegments = useMemo(
    () => SUB_SEGMENTS.filter((s) => !s.adminOnly || isManagerOrAdmin),
    [isManagerOrAdmin]
  );
  const [segment, setSegment] = useState<DocsSubSegment>(
    openLocationNonce > 0 && isManagerOrAdmin ? "LOCATION" : "CONTRACT"
  );

  useEffect(() => {
    if (openLocationNonce > 0 && isManagerOrAdmin) {
      setSegment("LOCATION");
    }
  }, [openLocationNonce, isManagerOrAdmin]);

  // 1. 근로계약서 상태
  const myContracts = useMemo(
    () => data.contracts.filter((c) => c.employeeId === data.user.id),
    [data.contracts, data.user.id]
  );
  const pendingContractCount = useMemo(
    () => myContracts.filter((c) => c.status === "SENT").length,
    [myContracts]
  );
  const [selectedContractId, setSelectedContractId] = useState<number | null>(
    null
  );
  const [signatureDataUrl, setSignatureDataUrl] = useState("");
  const [signingContract, setSigningContract] = useState(false);

  const activeContract = useMemo(() => {
    if (selectedContractId !== null) {
      return myContracts.find((c) => c.id === selectedContractId) ?? myContracts[0] ?? null;
    }
    return (
      myContracts.find((c) => c.status === "SENT") ?? myContracts[0] ?? null
    );
  }, [myContracts, selectedContractId]);

  // 2. 급여명세서 상태
  const myPayrolls = useMemo(
    () =>
      [...data.payrolls]
        .filter((p) => p.employeeId === data.user.id)
        .sort((a, b) => b.yearMonth.localeCompare(a.yearMonth)),
    [data.payrolls, data.user.id]
  );
  const [selectedPayrollId, setSelectedPayrollId] = useState<number | null>(null);
  const activePayroll = useMemo(() => {
    if (selectedPayrollId !== null) {
      return myPayrolls.find((p) => p.id === selectedPayrollId) ?? myPayrolls[0] ?? null;
    }
    return myPayrolls[0] ?? null;
  }, [myPayrolls, selectedPayrollId]);

  // 3. 증명서발급 상태
  const myCertificates = useMemo(
    () => data.certificates.filter((c) => c.employeeId === data.user.id),
    [data.certificates, data.user.id]
  );
  const [certType, setCertType] = useState<HrCertificateType>("CERT_EMPLOYMENT");
  const [certPurpose, setCertPurpose] = useState("금융기관 제출용");
  const [certSubmitTo, setCertSubmitTo] = useState("");
  const [issuingCert, setIssuingCert] = useState(false);
  const [previewCertId, setPreviewCertId] = useState<number | null>(null);

  // 4. 회의실예약 상태
  const activeRooms = useMemo(
    () => data.rooms.filter((r) => r.isActive),
    [data.rooms]
  );
  const [roomId, setRoomId] = useState<number>(() => activeRooms[0]?.id ?? 0);
  const [bookingDate, setBookingDate] = useState(todayYmd);
  const [roomStartTime, setRoomStartTime] = useState("10:00");
  const [roomEndTime, setRoomEndTime] = useState("11:00");
  const [meetingTitle, setMeetingTitle] = useState("");
  const [attendeeCount, setAttendeeCount] = useState("4");
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [cancelingBookingId, setCancelingBookingId] = useState<number | null>(
    null
  );

  const visibleBookings = useMemo(() => {
    const filtered = data.roomBookings.filter(
      (b) => b.bookingDate === bookingDate
    );
    return [...filtered].sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [data.roomBookings, bookingDate]);

  // 5. 구성원조회 상태
  const [searchQuery, setSearchQuery] = useState("");
  const filteredDirectory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.directory;
    return data.directory.filter(
      (emp) =>
        emp.name.toLowerCase().includes(q) ||
        emp.departmentName.toLowerCase().includes(q) ||
        emp.positionName.toLowerCase().includes(q) ||
        emp.employeeNo.toLowerCase().includes(q)
    );
  }, [data.directory, searchQuery]);

  const handleSignContract = async (contractId: number) => {
    if (signingContract) return;
    if (!signatureDataUrl) {
      onError("전자서명 영역에 서명을 입력하십시오.");
      return;
    }
    setSigningContract(true);
    try {
      await hrApiFetch("/api/hr/contracts", {
        method: "POST",
        body: JSON.stringify({
          action: "SIGN_CONTRACT",
          contractId,
          id: contractId,
          signatureDataUrl,
        }),
      });
      await onRefresh();
      setSignatureDataUrl("");
      onNotify("근로계약서 전자서명 체결 완료");
    } catch (err) {
      onError(err instanceof Error ? err.message : "요청 처리 실패");
    } finally {
      setSigningContract(false);
    }
  };

  const handleIssueCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (issuingCert) return;
    if (!certPurpose.trim()) {
      onError("발급용도를 입력하십시오.");
      return;
    }
    if (!certSubmitTo.trim()) {
      onError("제출처를 입력하십시오.");
      return;
    }
    setIssuingCert(true);
    try {
      await hrApiFetch("/api/hr/contracts", {
        method: "POST",
        body: JSON.stringify({
          action: "ISSUE_CERTIFICATE",
          certType,
          purpose: certPurpose.trim(),
          submitTo: certSubmitTo.trim(),
        }),
      });
      await onRefresh();
      setCertSubmitTo("");
      onNotify("증명서 발급 완료");
    } catch (err) {
      onError(err instanceof Error ? err.message : "요청 처리 실패");
    } finally {
      setIssuingCert(false);
    }
  };

  const handleBookRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bookingSubmitting) return;
    const targetRoomId = roomId || activeRooms[0]?.id || 0;
    if (!targetRoomId) {
      onError("예약할 회의실을 선택하십시오.");
      return;
    }
    if (!bookingDate || !roomStartTime || !roomEndTime || roomEndTime <= roomStartTime) {
      onError("예약 일자와 시작·종료 시각을 확인하십시오.");
      return;
    }
    if (!meetingTitle.trim()) {
      onError("회의명을 입력하십시오.");
      return;
    }
    const countNum = Math.max(1, Number(attendeeCount) || 1);
    setBookingSubmitting(true);
    try {
      await hrApiFetch("/api/hr/rooms", {
        method: "POST",
        body: JSON.stringify({
          action: "BOOK_ROOM",
          roomId: targetRoomId,
          bookingDate,
          startTime: roomStartTime,
          endTime: roomEndTime,
          title: meetingTitle.trim(),
          attendeeCount: countNum,
        }),
      });
      await onRefresh();
      setMeetingTitle("");
      onNotify("회의실 예약 등록 완료");
    } catch (err) {
      onError(err instanceof Error ? err.message : "요청 처리 실패");
    } finally {
      setBookingSubmitting(false);
    }
  };

  const handleCancelBooking = async (bookingId: number) => {
    if (cancelingBookingId !== null) return;
    setCancelingBookingId(bookingId);
    try {
      await hrApiFetch("/api/hr/rooms", {
        method: "POST",
        body: JSON.stringify({
          action: "CANCEL_BOOKING",
          bookingId,
          id: bookingId,
        }),
      });
      await onRefresh();
      onNotify("회의실 예약 취소 완료");
    } catch (err) {
      onError(err instanceof Error ? err.message : "요청 처리 실패");
    } finally {
      setCancelingBookingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <section className="py-2 border-b border-[var(--hr-line)] hr-no-print">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {visibleSegments.map((seg) => {
            const hasBadge =
              seg.key === "CONTRACT" && pendingContractCount > 0;
            return (
              <button
                key={seg.key}
                type="button"
                onClick={() => setSegment(seg.key)}
                className={`h-11 px-3 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-xs border-b ${ segment === seg.key ? "border-[var(--hr-accent)] text-[var(--hr-accent)] font-bold" : "border-transparent text-[var(--hr-muted)]" }`}
              >
                <span>{seg.label}</span>
                {hasBadge ? (
                  <span className="text-[11px] font-bold text-[var(--hr-alert)] whitespace-nowrap shrink-0">
                    {pendingContractCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      {segment === "CONTRACT" ? (
        <section className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--hr-border)]">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
              <span>내 근로계약서 · {myContracts.length}건</span>
            </span>
          </div>

          {myContracts.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--hr-ink-muted)]">
              발송된 근로계약서가 없습니다.
            </div>
          ) : (
            <>
              <div className="flex flex-col divide-y divide-[var(--hr-border)] border-b border-[var(--hr-border)]">
                {myContracts.map((doc) => {
                  const isSelected = activeContract?.id === doc.id;
                  const tone =
                    doc.status === "SIGNED"
                      ? "success"
                      : doc.status === "SENT"
                      ? "warning"
                      : "neutral";
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => {
                        setSelectedContractId(doc.id);
                        setSignatureDataUrl("");
                      }}
                      className={`py-2 px-2 text-left flex items-center justify-between gap-2 rounded ${
                        isSelected ? "bg-[var(--hr-bg-sub)]" : ""
                      }`}
                    >
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="text-xs font-bold text-[var(--hr-ink)] truncate">
                          {doc.title}
                        </span>
                        <span className="text-[11px] text-[var(--hr-ink-sub)] whitespace-nowrap">
                          계약기간: {doc.contractStartDate} ~ {doc.contractEndDate}
                        </span>
                      </div>
                      <HrBadge
                        label={HR_CONTRACT_STATUS_LABELS[doc.status]}
                        tone={tone}
                      />
                    </button>
                  );
                })}
              </div>

              {activeContract ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[var(--hr-ink)] truncate">
                      {activeContract.title}
                    </span>
                    <span className="font-bold text-[var(--hr-primary)] whitespace-nowrap shrink-0">
                      기본급 {formatKrCurrency(activeContract.salaryAmount)}
                    </span>
                  </div>

                  <div className="hr-subbar p-3 text-xs leading-relaxed whitespace-pre-wrap text-[var(--hr-ink)] max-h-64 overflow-y-auto">
                    {activeContract.renderedBody}
                  </div>

                  {activeContract.status === "SENT" ? (
                    <div className="pt-2 border-t border-[var(--hr-border)] flex flex-col gap-2.5">
                      <HrSignatureCanvas onChange={setSignatureDataUrl} />
                      <button
                        type="button"
                        disabled={signingContract}
                        onClick={() => handleSignContract(activeContract.id)}
                        className="hr-btn hr-btn-primary w-full"
                      >
                        <span>
                          {signingContract ? "서명 제출중" : "전자서명 제출"}
                        </span>
                      </button>
                    </div>
                  ) : null}

                  {activeContract.status === "SIGNED" ? (
                    <div className="pt-2 border-t border-[var(--hr-border)] flex flex-col gap-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[var(--hr-accent)] whitespace-nowrap">
                          전자서명 체결 완료
                        </span>
                        <span className="text-[11px] text-[var(--hr-ink-sub)] whitespace-nowrap">
                          {activeContract.signedAt
                            ? activeContract.signedAt.slice(0, 19).replace("T", " ")
                            : "-"}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-[var(--hr-muted)] flex flex-col gap-0.5">
                        <span>서명자 IP: {activeContract.signerIp || "-"}</span>
                        {activeContract.documentHash ? (
                          <span className="truncate">
                            문서해시(SHA-256): {activeContract.documentHash}
                          </span>
                        ) : null}
                      </div>
                      {activeContract.signatureDataUrl ? (
                        <div className="p-2 border border-[var(--hr-border)] rounded bg-[var(--hr-tint)] flex justify-center">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={activeContract.signatureDataUrl}
                            alt="체결 서명"
                            className="max-h-24 object-contain"
                          />
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
        </section>
      ) : null}

      {segment === "PAYROLL" ? (
        <section className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--hr-border)]">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
              <span>월별 급여명세서</span>
            </span>
            {activePayroll ? (
              <HrBadge
                label={HR_PAYROLL_STATUS_LABELS[activePayroll.status]}
                tone={
                  activePayroll.status === "PUBLISHED" ? "success" : "primary"
                }
              />
            ) : null}
          </div>

          {myPayrolls.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--hr-ink-muted)]">
              배포된 급여명세서가 없습니다.
            </div>
          ) : (
            <>
              <HrField label="귀속연월 선택">
                <select
                  value={activePayroll?.id ?? ""}
                  onChange={(e) => setSelectedPayrollId(Number(e.target.value))}
                  className="hr-select w-full"
                >
                  {myPayrolls.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.yearMonth} 급여명세서 · {HR_PAYROLL_STATUS_LABELS[p.status]}
                    </option>
                  ))}
                </select>
              </HrField>

              {activePayroll ? (
                <div className="flex flex-col gap-3 text-xs">
                  <div className="grid grid-cols-3 border-t border-l border-[var(--hr-border)] text-center">
                    <div className="p-2 border-r border-b border-[var(--hr-border)] flex flex-col gap-0.5">
                      <span className="text-[10px] font-bold text-[var(--hr-ink-muted)] whitespace-nowrap">
                        귀속연월
                      </span>
                      <span className="font-bold text-[var(--hr-ink)] whitespace-nowrap">
                        {activePayroll.yearMonth}
                      </span>
                    </div>
                    <div className="p-2 border-r border-b border-[var(--hr-border)] flex flex-col gap-0.5">
                      <span className="text-[10px] font-bold text-[var(--hr-ink-muted)] whitespace-nowrap">
                        근무일수
                      </span>
                      <span className="font-bold text-[var(--hr-ink)] whitespace-nowrap">
                        {activePayroll.workDays}일
                      </span>
                    </div>
                    <div className="p-2 border-r border-b border-[var(--hr-border)] flex flex-col gap-0.5">
                      <span className="text-[10px] font-bold text-[var(--hr-ink-muted)] whitespace-nowrap">
                        초과근무
                      </span>
                      <span className="font-bold text-[var(--hr-ink)] whitespace-nowrap">
                        {activePayroll.overtimeHours}시간
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col border-t border-[var(--hr-border)]">
                    <div className="py-1.5 font-bold text-[var(--hr-primary)] whitespace-nowrap">
                      지급 항목
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-t border-[var(--hr-border)]">
                      <span className="text-[var(--hr-ink-sub)] whitespace-nowrap">
                        기본급
                      </span>
                      <span className="font-bold whitespace-nowrap">
                        {formatKrCurrency(activePayroll.basePay)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-t border-[var(--hr-border)]">
                      <span className="text-[var(--hr-ink-sub)] whitespace-nowrap">
                        초과근무수당
                      </span>
                      <span className="font-bold whitespace-nowrap">
                        {formatKrCurrency(activePayroll.overtimePay)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-t border-[var(--hr-border)]">
                      <span className="text-[var(--hr-ink-sub)] whitespace-nowrap">
                        식대
                      </span>
                      <span className="font-bold whitespace-nowrap">
                        {formatKrCurrency(activePayroll.mealAllowance)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-t border-[var(--hr-border)]">
                      <span className="text-[var(--hr-ink-sub)] whitespace-nowrap">
                        기타수당
                      </span>
                      <span className="font-bold whitespace-nowrap">
                        {formatKrCurrency(activePayroll.otherAllowance)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-2 px-2 border-t border-[var(--hr-border-strong)] bg-[var(--hr-bg-sub)] font-bold">
                      <span className="whitespace-nowrap">지급총액</span>
                      <span className="text-[var(--hr-primary)] whitespace-nowrap">
                        {formatKrCurrency(activePayroll.grossPay)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col border-t border-[var(--hr-border)]">
                    <div className="py-1.5 font-bold text-[var(--hr-alert)] whitespace-nowrap">
                      공제 항목
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-t border-[var(--hr-border)]">
                      <span className="text-[var(--hr-ink-sub)] whitespace-nowrap">
                        국민연금
                      </span>
                      <span className="font-bold whitespace-nowrap">
                        {formatKrCurrency(activePayroll.nationalPension)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-t border-[var(--hr-border)]">
                      <span className="text-[var(--hr-ink-sub)] whitespace-nowrap">
                        건강보험
                      </span>
                      <span className="font-bold whitespace-nowrap">
                        {formatKrCurrency(activePayroll.healthInsurance)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-t border-[var(--hr-border)]">
                      <span className="text-[var(--hr-ink-sub)] whitespace-nowrap">
                        장기요양
                      </span>
                      <span className="font-bold whitespace-nowrap">
                        {formatKrCurrency(activePayroll.longTermCare)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-t border-[var(--hr-border)]">
                      <span className="text-[var(--hr-ink-sub)] whitespace-nowrap">
                        고용보험
                      </span>
                      <span className="font-bold whitespace-nowrap">
                        {formatKrCurrency(activePayroll.employmentInsurance)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-t border-[var(--hr-border)]">
                      <span className="text-[var(--hr-ink-sub)] whitespace-nowrap">
                        소득세
                      </span>
                      <span className="font-bold whitespace-nowrap">
                        {formatKrCurrency(activePayroll.incomeTax)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-t border-[var(--hr-border)]">
                      <span className="text-[var(--hr-ink-sub)] whitespace-nowrap">
                        지방소득세
                      </span>
                      <span className="font-bold whitespace-nowrap">
                        {formatKrCurrency(activePayroll.localIncomeTax)}
                      </span>
                    </div>
                    {activePayroll.otherDeduction > 0 ? (
                      <div className="flex items-center justify-between py-1.5 border-t border-[var(--hr-border)]">
                        <span className="text-[var(--hr-ink-sub)] whitespace-nowrap">
                          기타공제
                        </span>
                        <span className="font-bold whitespace-nowrap">
                          {formatKrCurrency(activePayroll.otherDeduction)}
                        </span>
                      </div>
                    ) : null}
                    <div className="flex items-center justify-between py-2 px-2 border-t border-[var(--hr-border-strong)] bg-[var(--hr-bg-sub)] font-bold">
                      <span className="whitespace-nowrap">공제총액</span>
                      <span className="text-[var(--hr-alert)] whitespace-nowrap">
                        {formatKrCurrency(activePayroll.deductionTotal)}
                      </span>
                    </div>
                  </div>

                  <div className="hr-audit-bar">
                    <span className="whitespace-nowrap">실지급액</span>
                    <span className="text-sm font-bold text-[var(--hr-accent)] whitespace-nowrap">
                      {formatKrCurrency(activePayroll.netPay)}
                    </span>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </section>
      ) : null}

      {segment === "CERTIFICATE" ? (
        <div className="flex flex-col gap-3">
          <form
            onSubmit={handleIssueCertificate}
            className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-2.5 hr-no-print"
          >
            <div className="flex items-center gap-1.5 pb-2 border-b border-[var(--hr-border)] text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
              <span>증명서 신청·발급</span>
            </div>

            <HrField label="증명서 구분" required>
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
                placeholder="금융기관 제출용, 관공서 제출용 등"
                className="hr-input w-full"
              />
            </HrField>

            <HrField label="제출처" required>
              <input
                type="text"
                value={certSubmitTo}
                onChange={(e) => setCertSubmitTo(e.target.value)}
                placeholder="제출 기관명 입력"
                className="hr-input w-full"
              />
            </HrField>

            <button
              type="submit"
              disabled={issuingCert}
              className="hr-btn hr-btn-primary w-full"
            >
              <span>{issuingCert ? "발급 처리중" : "즉시 발급"}</span>
            </button>
          </form>

          <section className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--hr-border)] hr-no-print">
              <span className="text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
                발급 이력 · {myCertificates.length}건
              </span>
            </div>

            {myCertificates.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--hr-ink-muted)]">
                발급된 증명서가 없습니다.
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-[var(--hr-border)]">
                {myCertificates.map((cert) => {
                  const isPreview = previewCertId === cert.id;
                  return (
                    <div key={cert.id} className="py-2.5 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2 hr-no-print">
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <HrBadge
                              label={HR_CERTIFICATE_TYPE_LABELS[cert.certType]}
                              tone="primary"
                            />
                            <span className="text-xs font-bold text-[var(--hr-ink)] truncate">
                              {cert.issueNo}
                            </span>
                          </div>
                          <span className="text-[11px] text-[var(--hr-ink-sub)] truncate">
                            용도: {cert.purpose} · 제출처: {cert.submitTo}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewCertId((prev) =>
                              prev === cert.id ? null : cert.id
                            )
                          }
                          className="hr-btn hr-btn-sm"
                        >
                          {isPreview ? "닫기" : "열람·인쇄"}
                        </button>
                      </div>

                      {isPreview ? (
                        <div className="hr-print-sheet pt-2 border-t border-[var(--hr-border)] flex flex-col gap-2.5 text-xs">
                          <div className="text-center py-2 border-b border-[var(--hr-border-strong)]">
                            <div className="text-base font-bold tracking-widest text-[var(--hr-ink)]">
                              {HR_CERTIFICATE_TYPE_LABELS[cert.certType]}
                            </div>
                            <div className="text-[11px] text-[var(--hr-ink-sub)] mt-0.5">
                              발급번호: {cert.issueNo}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 border-t border-l border-[var(--hr-border)]">
                            <div className="p-2 border-r border-b border-[var(--hr-border)]">
                              <span className="text-[10px] font-bold text-[var(--hr-ink-muted)] block">
                                성명 / 사번
                              </span>
                              <span className="font-bold">
                                {cert.employeeName} · {cert.employeeNo}
                              </span>
                            </div>
                            <div className="p-2 border-r border-b border-[var(--hr-border)]">
                              <span className="text-[10px] font-bold text-[var(--hr-ink-muted)] block">
                                소속 / 직급
                              </span>
                              <span className="font-bold">
                                {cert.departmentName} · {cert.positionName}
                              </span>
                            </div>
                            <div className="p-2 border-r border-b border-[var(--hr-border)]">
                              <span className="text-[10px] font-bold text-[var(--hr-ink-muted)] block">
                                재직기간
                              </span>
                              <span className="font-bold">
                                {cert.hireDate} ~ {cert.resignDate || "재직중"}
                              </span>
                            </div>
                            <div className="p-2 border-r border-b border-[var(--hr-border)]">
                              <span className="text-[10px] font-bold text-[var(--hr-ink-muted)] block">
                                발급일자
                              </span>
                              <span className="font-bold">
                                {cert.issuedAt.slice(0, 10)}
                              </span>
                            </div>
                            <div className="p-2 border-r border-b border-[var(--hr-border)]">
                              <span className="text-[10px] font-bold text-[var(--hr-ink-muted)] block">
                                발급용도
                              </span>
                              <span className="font-bold">{cert.purpose}</span>
                            </div>
                            <div className="p-2 border-r border-b border-[var(--hr-border)]">
                              <span className="text-[10px] font-bold text-[var(--hr-ink-muted)] block">
                                제출처
                              </span>
                              <span className="font-bold">{cert.submitTo}</span>
                            </div>
                          </div>

                          <div className="py-2 text-center font-bold text-[var(--hr-ink)]">
                            위 사실을 증명합니다. · 주식회사 드래곤알피에이
                          </div>

                          <div className="flex justify-end hr-no-print">
                            <button
                              type="button"
                              onClick={() => window.print()}
                              className="hr-btn hr-btn-primary hr-btn-sm"
                            >
                              <span>증명서 인쇄</span>
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {segment === "ROOM" ? (
        <div className="flex flex-col gap-3">
          <form onSubmit={handleBookRoom} className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-2.5">
            <div className="flex items-center gap-1.5 pb-2 border-b border-[var(--hr-border)] text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
              <span>회의실 예약 신청</span>
            </div>

            <HrField label="회의실 선택" required>
              <select
                value={roomId || activeRooms[0]?.id || ""}
                onChange={(e) => setRoomId(Number(e.target.value))}
                className="hr-select w-full"
              >
                {activeRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} · {r.location} · 정원 {r.capacity}명
                  </option>
                ))}
              </select>
            </HrField>

            <div className="grid grid-cols-2 gap-2">
              <HrField label="예약일자" required>
                <input
                  type="date"
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>
              <HrField label="참석인원" required>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={attendeeCount}
                  onChange={(e) => setAttendeeCount(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <HrField label="시작시각" required>
                <input
                  type="time"
                  value={roomStartTime}
                  onChange={(e) => setRoomStartTime(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>
              <HrField label="종료시각" required>
                <input
                  type="time"
                  value={roomEndTime}
                  onChange={(e) => setRoomEndTime(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>
            </div>

            <HrField label="회의명" required>
              <input
                type="text"
                value={meetingTitle}
                onChange={(e) => setMeetingTitle(e.target.value)}
                placeholder="회의 주제 입력"
                className="hr-input w-full"
              />
            </HrField>

            <button
              type="submit"
              disabled={bookingSubmitting}
              className="hr-btn hr-btn-primary w-full"
            >
              <span>{bookingSubmitting ? "등록 처리중" : "예약 등록"}</span>
            </button>
          </form>

          <section className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--hr-border)]">
              <span className="text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
                {bookingDate} 예약 현황 · {visibleBookings.length}건
              </span>
            </div>

            {visibleBookings.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--hr-ink-muted)]">
                해당 일자에 등록된 회의실 예약이 없습니다.
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-[var(--hr-border)]">
                {visibleBookings.map((bk) => {
                  const canCancel =
                    bk.employeeId === data.user.id ||
                    data.user.roleCode !== "EMPLOYEE";
                  return (
                    <div
                      key={bk.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <HrBadge label={bk.roomName} tone="primary" />
                          <span className="font-bold text-[var(--hr-ink)] whitespace-nowrap">
                            {bk.startTime} ~ {bk.endTime}
                          </span>
                        </div>
                        <span className="font-bold text-[var(--hr-ink)] truncate">
                          {bk.title}
                        </span>
                        <span className="text-[11px] text-[var(--hr-ink-sub)] whitespace-nowrap">
                          예약자: {bk.employeeName} · {bk.departmentName} ·{" "}
                          {bk.attendeeCount}명
                        </span>
                      </div>

                      {canCancel ? (
                        <button
                          type="button"
                          disabled={cancelingBookingId === bk.id}
                          onClick={() => handleCancelBooking(bk.id)}
                          className="hr-btn hr-btn-sm"
                        >
                          <span>예약 취소</span>
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {segment === "DIRECTORY" ? (
        <section className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-2.5">
          <div className="flex items-center justify-between pb-2 border-b border-[var(--hr-border)]">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
              <span>구성원 · {filteredDirectory.length}명</span>
            </span>
          </div>

          <HrField label="구성원 검색">
            <div className="relative flex items-center">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="성명, 부서, 직급, 사번 검색"
                className="hr-input w-full pl-8"
              />
            </div>
          </HrField>

          {filteredDirectory.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--hr-ink-muted)]">
              검색 조건과 일치하는 구성원이 없습니다.
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-[var(--hr-border)] border-t border-[var(--hr-border)]">
              {filteredDirectory.map((emp) => {
                const statusTone =
                  emp.todayStatus.includes("근무") ||
                  emp.todayStatus.includes("출근")
                    ? "success"
                    : emp.todayStatus.includes("휴가") ||
                      emp.todayStatus.includes("조퇴")
                    ? "warning"
                    : "neutral";
                return (
                  <div key={emp.id} className="py-2.5 flex flex-col gap-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-bold text-[var(--hr-ink)] whitespace-nowrap">
                          {emp.name}
                        </span>
                        <span className="text-[var(--hr-ink-sub)] whitespace-nowrap">
                          {emp.positionName}
                        </span>
                        <span className="text-[var(--hr-ink-muted)] truncate">
                          · {emp.departmentName}
                        </span>
                      </div>
                      <HrBadge
                        label={emp.todayStatus || "출근전"}
                        tone={statusTone}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] text-[var(--hr-ink-sub)]">
                      <div className="flex items-center gap-2.5">
                        {emp.phone ? (
                          <a
                            href={`tel:${emp.phone}`}
                            className="inline-flex items-center gap-1 font-bold text-[var(--hr-primary)] whitespace-nowrap"
                          >
                            <span>{emp.phone}</span>
                          </a>
                        ) : null}
                        {emp.officeExt ? (
                          <span className="whitespace-nowrap">
                            내선 {emp.officeExt}
                          </span>
                        ) : null}
                      </div>

                      {emp.email ? (
                        <a
                          href={`mailto:${emp.email}`}
                          className="inline-flex items-center gap-1 text-[var(--hr-ink-sub)] underline truncate"
                        >
                          <span className="truncate">{emp.email}</span>
                        </a>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {segment === "LOCATION" && isManagerOrAdmin ? (
        <MobileLocationManageSection
          data={data}
          onRefresh={onRefresh}
          onError={onError}
          onNotify={onNotify}
        />
      ) : null}
    </div>
  );
}

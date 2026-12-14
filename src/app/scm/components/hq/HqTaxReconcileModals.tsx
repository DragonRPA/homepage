"use client";

import React from "react";
import type { ScmTaxInvoice, ScmVendor } from "@/lib/scmDemoTypes";
import { ScmField } from "@/app/scm/components/shared/ScmSharedUi";
import { fmtKrw } from "@/lib/scmClientApi";

export function HqTaxInvoiceUpsertModal({
  open,
  editId,
  reconcileYm,
  vendors,
  vendorCd,
  issueDt,
  docKind,
  approvalNo,
  supplyAmt,
  vatAmt,
  diffApprovedYn,
  diffMemo,
  busy,
  onChangeVendorCd,
  onChangeIssueDt,
  onChangeDocKind,
  onChangeApprovalNo,
  onChangeSupplyAmt,
  onChangeVatAmt,
  onChangeDiffApprovedYn,
  onChangeDiffMemo,
  onClose,
  onSubmit,
}: {
  open: boolean;
  editId?: number;
  reconcileYm: string;
  vendors: ScmVendor[];
  vendorCd: string;
  issueDt: string;
  docKind: "전자세금계산서(과세)" | "전자계산서(면세)";
  approvalNo: string;
  supplyAmt: string;
  vatAmt: string;
  diffApprovedYn: "Y" | "N";
  diffMemo: string;
  busy: boolean;
  onChangeVendorCd: (v: string) => void;
  onChangeIssueDt: (v: string) => void;
  onChangeDocKind: (v: "전자세금계산서(과세)" | "전자계산서(면세)") => void;
  onChangeApprovalNo: (v: string) => void;
  onChangeSupplyAmt: (v: string) => void;
  onChangeVatAmt: (v: string) => void;
  onChangeDiffApprovedYn: (v: "Y" | "N") => void;
  onChangeDiffMemo: (v: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  if (!open) return null;
  const supNum = Math.max(0, Math.trunc(Number(supplyAmt) || 0));
  const vatNum =
    docKind === "전자계산서(면세)"
      ? 0
      : Math.max(0, Math.trunc(Number(vatAmt) || 0));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 scm-no-print">
      <div className="scm-panel w-full max-w-lg p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-300 pb-2">
          <h3 className="text-sm font-extrabold text-slate-900">
            {editId
              ? `세금계산서 수취 수정 (${reconcileYm})`
              : `세금계산서 수취 등록 (${reconcileYm})`}
          </h3>
          <button type="button" onClick={onClose} className="scm-btn scm-btn-sm">
            닫기
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <ScmField label="공급업체" required>
            <select
              value={vendorCd}
              onChange={(e) => onChangeVendorCd(e.target.value)}
              className="scm-select w-full"
            >
              {vendors.map((v) => (
                <option key={v.vendorCd} value={v.vendorCd}>
                  {v.vendorNm} ({v.bizNo})
                </option>
              ))}
            </select>
          </ScmField>
          <ScmField label="작성일자" required>
            <input
              type="date"
              value={issueDt}
              onChange={(e) => onChangeIssueDt(e.target.value)}
              className="scm-input w-full"
            />
          </ScmField>
          <ScmField label="증빙 종류" required>
            <select
              value={docKind}
              onChange={(e) => {
                const next = e.target.value as
                  | "전자세금계산서(과세)"
                  | "전자계산서(면세)";
                onChangeDocKind(next);
                onChangeVatAmt(
                  next === "전자계산서(면세)"
                    ? "0"
                    : String(Math.trunc((Number(supplyAmt) || 0) * 0.1))
                );
              }}
              className="scm-select w-full"
            >
              <option value="전자세금계산서(과세)">전자세금계산서(과세)</option>
              <option value="전자계산서(면세)">전자계산서(면세)</option>
            </select>
          </ScmField>
          <ScmField label="국세청 승인번호" required>
            <input
              type="text"
              value={approvalNo}
              onChange={(e) => onChangeApprovalNo(e.target.value)}
              className="scm-input w-full"
            />
          </ScmField>
          <ScmField label="공급가액 (원)" required>
            <input
              type="number"
              min={0}
              value={supplyAmt}
              onChange={(e) => {
                const v = e.target.value;
                onChangeSupplyAmt(v);
                if (docKind === "전자세금계산서(과세)") {
                  onChangeVatAmt(String(Math.trunc((Number(v) || 0) * 0.1)));
                }
              }}
              className="scm-input w-full"
            />
          </ScmField>
          <ScmField label="부가세 (원)" required>
            <input
              type="number"
              min={0}
              disabled={docKind === "전자계산서(면세)"}
              value={vatAmt}
              onChange={(e) => onChangeVatAmt(e.target.value)}
              className="scm-input w-full"
            />
          </ScmField>
        </div>

        <div className="scm-subbar px-3 py-2 text-xs flex items-center justify-between">
          <span className="font-bold">합계금액:</span>
          <span className="text-sm font-extrabold text-blue-900">
            {fmtKrw(supNum + vatNum)}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <ScmField label="차액 승인 여부">
            <select
              value={diffApprovedYn}
              onChange={(e) =>
                onChangeDiffApprovedYn(e.target.value as "Y" | "N")
              }
              className="scm-select w-full"
            >
              <option value="N">미승인(N)</option>
              <option value="Y">차액승인(Y)</option>
            </select>
          </ScmField>
          <ScmField label="차액 소명 메모" className="sm:col-span-2">
            <input
              type="text"
              value={diffMemo}
              onChange={(e) => onChangeDiffMemo(e.target.value)}
              className="scm-input w-full"
            />
          </ScmField>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="scm-btn">
            취소
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onSubmit}
            className="scm-btn scm-btn-primary"
          >
            저장
          </button>
        </div>
      </div>
    </div>
  );
}

export function HqTaxDiffApproveModal({
  target,
  memo,
  busy,
  onChangeMemo,
  onClose,
  onSubmit,
}: {
  target: {
    taxInv: ScmTaxInvoice;
    confTotal: number;
    diffAmt: number;
  } | null;
  memo: string;
  busy: boolean;
  onChangeMemo: (v: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  if (!target) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 scm-no-print">
      <div className="scm-panel w-full max-w-md p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-300 pb-2">
          <h3 className="text-sm font-extrabold text-slate-900">
            차액 소명 승인 — {target.taxInv.vendorNm}
          </h3>
          <button type="button" onClick={onClose} className="scm-btn scm-btn-sm">
            닫기
          </button>
        </div>
        <div className="scm-subbar p-2.5 text-xs space-y-1">
          <div>
            확정 매입 총액(A): <strong>{fmtKrw(target.confTotal)}</strong>
          </div>
          <div>
            세금계산서 총액(B): <strong>{fmtKrw(target.taxInv.totalAmt)}</strong>
          </div>
          <div className="text-red-800 font-extrabold">
            대사 차액(B-A):{" "}
            {target.diffAmt > 0
              ? `+${fmtKrw(target.diffAmt)}`
              : `-${fmtKrw(Math.abs(target.diffAmt))}`}
          </div>
        </div>
        <ScmField label="차액 소명 승인 사유" required>
          <input
            type="text"
            value={memo}
            onChange={(e) => onChangeMemo(e.target.value)}
            className="scm-input w-full"
          />
        </ScmField>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="scm-btn">
            취소
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onSubmit}
            className="scm-btn scm-btn-primary"
          >
            차액 승인 확정
          </button>
        </div>
      </div>
    </div>
  );
}

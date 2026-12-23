"use client";

import React, { useState } from "react";
import { KeyRound, X } from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import { HrField } from "./HrSharedUi";

export interface HrChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => Promise<void>;
  onError: (msg: string) => void;
  onNotify: (msg: string) => void;
}

export function HrChangePasswordModal({
  open,
  onClose,
  onSuccess,
  onError,
  onNotify,
}: HrChangePasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword.trim() || !newPassword.trim()) {
      onError("현재 비밀번호와 새 비밀번호를 모두 입력하십시오.");
      return;
    }
    if (newPassword.trim().length < 4) {
      onError("새 비밀번호는 4자 이상 입력하십시오.");
      return;
    }
    if (newPassword.trim() === "1111") {
      onError("초기 비밀번호(1111)가 아닌 다른 비밀번호를 설정하십시오.");
      return;
    }
    if (newPassword.trim() !== confirmPassword.trim()) {
      onError("새 비밀번호 확인이 일치하지 않습니다.");
      return;
    }

    setBusy(true);
    try {
      await hrApiFetch("/api/hr/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          currentPassword: currentPassword.trim(),
          newPassword: newPassword.trim(),
        }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onClose();
      onNotify("비밀번호가 변경되었습니다.");
      await onSuccess();
    } catch (err) {
      onError(err instanceof Error ? err.message : "비밀번호 변경에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 hr-overlay"
    >
      <form
        onSubmit={handleSubmit}
        className="hr-panel w-full max-w-sm p-4 flex flex-col gap-3.5"
      >
        <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
          <div className="flex items-center gap-1.5 text-sm font-bold whitespace-nowrap">
            <KeyRound className="w-4 h-4" />
            <span>비밀번호 변경</span>
          </div>
          <button type="button" onClick={onClose} className="hr-btn hr-btn-sm">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <HrField label="현재 비밀번호" required>
          <input
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="hr-input w-full"
          />
        </HrField>

        <HrField label="새 비밀번호 (4자 이상)" required>
          <input
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="hr-input w-full"
          />
        </HrField>

        <HrField label="새 비밀번호 확인" required>
          <input
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="hr-input w-full"
          />
        </HrField>

        <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hr-border)]">
          <button type="button" onClick={onClose} className="hr-btn">
            취소
          </button>
          <button type="submit" disabled={busy} className="hr-btn hr-btn-primary">
            {busy ? "변경 중" : "변경 저장"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default HrChangePasswordModal;

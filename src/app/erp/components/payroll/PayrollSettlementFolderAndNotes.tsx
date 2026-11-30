"use client";

import React from "react";
import { FolderOpen, FolderX, Plus, Trash2 } from "lucide-react";
import type { DirectoryPermissionState } from "@/lib/erpFolderAccessClient";
import type { PayrollSettlementNoteBlock } from "@/lib/erpPayrollSettlementExcel";

export interface PayrollSettlementFolderBarProps {
  yearMonth: string;
  folderSubpathTemplate: string;
  setFolderSubpathTemplate: (val: string) => void;
  fileNameTemplate: string;
  setFileNameTemplate: (val: string) => void;
  createMonthSubfolder: boolean;
  setCreateMonthSubfolder: (val: boolean) => void;
  dirSupported: boolean;
  rootFolderName: string;
  dirPermission: DirectoryPermissionState;
  previewFullPath: string;
  lastGeneratedPath: string | null;
  lastGeneratedAt: string | null;
  onPickFolder: () => void;
  onClearFolder: () => void;
}

export const PayrollSettlementFolderBar: React.FC<PayrollSettlementFolderBarProps> = ({
  yearMonth,
  folderSubpathTemplate,
  setFolderSubpathTemplate,
  fileNameTemplate,
  setFileNameTemplate,
  createMonthSubfolder,
  setCreateMonthSubfolder,
  dirSupported,
  rootFolderName,
  dirPermission,
  previewFullPath,
  lastGeneratedPath,
  lastGeneratedAt,
  onPickFolder,
  onClearFolder,
}) => {
  const mm = yearMonth.slice(5, 7) || "01";
  const badgeStyle = !rootFolderName
    ? "bg-amber-50 border-amber-400 text-amber-900 font-bold"
    : dirPermission === "granted"
    ? "bg-emerald-50 border-emerald-400 text-emerald-900 font-bold"
    : dirPermission === "denied"
    ? "bg-rose-50 border-rose-400 text-rose-900 font-bold"
    : "bg-blue-50 border-blue-400 text-blue-900 font-bold";
  const badgeLabel = !rootFolderName
    ? "미연결 (급여지급 폴더 선택)"
    : dirPermission === "granted"
    ? `${rootFolderName} · 쓰기허용`
    : dirPermission === "denied"
    ? `${rootFolderName} · 권한거부`
    : `${rootFolderName} · 권한확인 대기`;

  return (
    <div className="px-3 py-2 bg-[#f4efe4] border-b border-[#b5a894] flex flex-wrap items-end justify-between gap-2.5 text-xs shrink-0">
      <div className="flex flex-wrap items-end gap-2.5">
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-bold text-[#475569] whitespace-nowrap">
            기준 폴더
          </label>
          <div className="flex items-center gap-1.5">
            <span
              className={`h-7 px-2.5 rounded border inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-nowrap ${badgeStyle}`}
            >
              <FolderOpen className="w-3.5 h-3.5 shrink-0" />
              <span>{badgeLabel}</span>
            </span>
            <button
              type="button"
              onClick={onPickFolder}
              disabled={!dirSupported}
              className="h-7 px-2.5 rounded bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-50 text-white font-bold text-[11px] whitespace-nowrap transition"
              title="급여지급 또는 (주)드래곤알피에이 폴더 선택"
            >
              기준폴더 지정
            </button>
            {rootFolderName && (
              <button
                type="button"
                onClick={onClearFolder}
                className="h-7 px-2 rounded bg-[#ebe5d8] hover:bg-[#e2dbcd] border border-[#b5a894] text-[#475569] inline-flex items-center gap-1 text-[11px] font-bold whitespace-nowrap"
                title="폴더 연결 해제"
              >
                <FolderX className="w-3 h-3" />
                <span>해제</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-bold text-[#475569] whitespace-nowrap">
            하위 폴더 경로
          </label>
          <input
            type="text"
            value={folderSubpathTemplate}
            onChange={(e) => setFolderSubpathTemplate(e.target.value)}
            placeholder="지급내역/{yyyy}"
            className="h-7 w-40 px-2 rounded border border-[#b5a894] bg-white text-xs font-mono text-[#0f172a]"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-bold text-[#475569] whitespace-nowrap">
            파일명 규칙
          </label>
          <input
            type="text"
            value={fileNameTemplate}
            onChange={(e) => setFileNameTemplate(e.target.value)}
            placeholder="{yymm}.xlsx"
            className="h-7 w-28 px-2 rounded border border-[#b5a894] bg-white text-xs font-mono text-[#0f172a]"
          />
        </div>

        <label className="h-7 inline-flex items-center gap-1.5 px-2 rounded border border-[#b5a894] bg-[#ebe5d8] text-[11px] font-bold text-[#0f172a] cursor-pointer select-none whitespace-nowrap">
          <input
            type="checkbox"
            checked={createMonthSubfolder}
            onChange={(e) => setCreateMonthSubfolder(e.target.checked)}
            className="w-3.5 h-3.5 accent-blue-700"
          />
          <span>당월 명세서 폴더({mm}월) 생성</span>
        </label>
      </div>

      <div className="flex flex-col items-end gap-0.5 text-[11px] font-mono">
        <div className="text-[#0f172a] whitespace-nowrap">
          생성 경로: <strong className="text-[#1d4ed8]">{previewFullPath}</strong>
        </div>
        {lastGeneratedPath && (
          <div className="text-[#047857] whitespace-nowrap">
            최근 생성: {lastGeneratedPath}
            {lastGeneratedAt ? ` (${String(lastGeneratedAt).slice(0, 16).replace("T", " ")})` : ""}
          </div>
        )}
      </div>
    </div>
  );
};

export interface PayrollSettlementNotesEditorProps {
  yearMonth: string;
  extraNotes: PayrollSettlementNoteBlock[];
  onChangeNotes: (next: PayrollSettlementNoteBlock[]) => void;
}

export const PayrollSettlementNotesEditor: React.FC<PayrollSettlementNotesEditorProps> = ({
  yearMonth,
  extraNotes,
  onChangeNotes,
}) => {
  const year = Number(yearMonth.slice(0, 4)) || new Date().getFullYear();

  const addUnusedLeaveBlock = () => {
    onChangeNotes([
      ...extraNotes,
      {
        id: `note-${Date.now()}`,
        kind: "UNUSED_LEAVE",
        title: "퇴사자 미사용 연차",
        col1Header: String(year - 1),
        col2Header: String(year),
        col1Value: "0 개",
        col2Value: "0 개",
      },
    ]);
  };

  const addMemoBlock = () => {
    onChangeNotes([
      ...extraNotes,
      {
        id: `note-${Date.now()}`,
        kind: "MEMO",
        title: "정산 특이사항",
        freeText: "",
      },
    ]);
  };

  const updateNote = (id: string, patch: Partial<PayrollSettlementNoteBlock>) => {
    onChangeNotes(extraNotes.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  };

  const removeNote = (id: string) => {
    onChangeNotes(extraNotes.filter((n) => n.id !== id));
  };

  return (
    <div className="p-2.5 bg-[#f4efe4] border border-[#b5a894] rounded flex flex-col gap-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#b5a894] pb-1.5">
        <span className="font-bold text-[#0f172a] whitespace-nowrap">
          세무사 전달 하단 내역 (퇴사자 미사용 연차 · 중도입퇴사 참고)
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={addUnusedLeaveBlock}
            className="h-6 px-2 rounded bg-[#ebe5d8] hover:bg-[#e2dbcd] border border-[#b5a894] text-[#0f172a] font-bold text-[11px] inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            <span>미사용 연차 블록 추가</span>
          </button>
          <button
            type="button"
            onClick={addMemoBlock}
            className="h-6 px-2 rounded bg-[#ebe5d8] hover:bg-[#e2dbcd] border border-[#b5a894] text-[#0f172a] font-bold text-[11px] inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            <span>정산 메모 추가</span>
          </button>
        </div>
      </div>

      {extraNotes.length === 0 ? (
        <div className="py-1.5 text-[11px] text-[#78716c] font-mono">
          하단 추가 기재 내역 없음 (엑셀 합계 행까지만 생성)
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {extraNotes.map((note) => (
            <div
              key={note.id}
              className="p-2 rounded border border-[#b5a894] bg-[#ebe5d8] flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between gap-1.5">
                <input
                  type="text"
                  value={note.title}
                  onChange={(e) => updateNote(note.id, { title: e.target.value })}
                  placeholder="항목 제목 (예: 조경찬 미사용 연차)"
                  className="h-7 flex-1 px-2 rounded border border-[#b5a894] bg-white text-xs font-bold text-[#0f172a]"
                />
                <button
                  type="button"
                  onClick={() => removeNote(note.id)}
                  className="h-7 px-2 rounded bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-700"
                  title="삭제"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {note.kind === "UNUSED_LEAVE" ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="flex flex-col gap-1">
                    <input
                      type="text"
                      value={note.col1Header || ""}
                      onChange={(e) => updateNote(note.id, { col1Header: e.target.value })}
                      placeholder="전년도"
                      className="h-6 px-1.5 rounded border border-[#b5a894] bg-white text-[11px] font-mono"
                    />
                    <input
                      type="text"
                      value={note.col1Value || ""}
                      onChange={(e) => updateNote(note.id, { col1Value: e.target.value })}
                      placeholder="예: 7.5 개"
                      className="h-6 px-1.5 rounded border border-[#b5a894] bg-white text-[11px] font-mono font-bold"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <input
                      type="text"
                      value={note.col2Header || ""}
                      onChange={(e) => updateNote(note.id, { col2Header: e.target.value })}
                      placeholder="당해연도"
                      className="h-6 px-1.5 rounded border border-[#b5a894] bg-white text-[11px] font-mono"
                    />
                    <input
                      type="text"
                      value={note.col2Value || ""}
                      onChange={(e) => updateNote(note.id, { col2Value: e.target.value })}
                      placeholder="예: 11 개"
                      className="h-6 px-1.5 rounded border border-[#b5a894] bg-white text-[11px] font-mono font-bold"
                    />
                  </div>
                </div>
              ) : (
                <input
                  type="text"
                  value={note.freeText || ""}
                  onChange={(e) => updateNote(note.id, { freeText: e.target.value })}
                  placeholder="전달 내용 입력"
                  className="h-7 px-2 rounded border border-[#b5a894] bg-white text-xs text-[#0f172a]"
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

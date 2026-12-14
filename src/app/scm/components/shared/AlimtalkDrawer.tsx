"use client";

import React, { useMemo, useState } from "react";
import type { ScmNotiLog } from "@/lib/scmDemoTypes";
import { ScmField } from "./ScmSharedUi";

export interface AlimtalkDrawerProps {
  open: boolean;
  notiLogs: ScmNotiLog[];
  onClose: () => void;
  onJumpFromNoti: (noti: ScmNotiLog) => void;
}

type RoleFilter = "ALL" | "VENDOR" | "ORDERER" | "HQ";

const ROLE_BADGE_MAP: Record<ScmNotiLog["targetRole"], { label: string; cls: string }> = {
  VENDOR: {
    label: "협력업체",
    cls: "bg-amber-100 text-amber-900 border-amber-500",
  },
  ORDERER: {
    label: "발주자",
    cls: "bg-blue-100 text-blue-900 border-blue-600",
  },
  HQ: {
    label: "본사",
    cls: "bg-emerald-100 text-emerald-900 border-emerald-600",
  },
};

export default function AlimtalkDrawer({
  open,
  notiLogs,
  onClose,
  onJumpFromNoti,
}: AlimtalkDrawerProps) {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [poKeyword, setPoKeyword] = useState("");

  const counts = useMemo(() => {
    let vendor = 0;
    let orderer = 0;
    let hq = 0;
    for (const n of notiLogs) {
      if (n.targetRole === "VENDOR") vendor += 1;
      else if (n.targetRole === "ORDERER") orderer += 1;
      else if (n.targetRole === "HQ") hq += 1;
    }
    return { all: notiLogs.length, vendor, orderer, hq };
  }, [notiLogs]);

  const filteredLogs = useMemo(() => {
    const kw = poKeyword.trim().toLowerCase();
    return [...notiLogs]
      .sort((a, b) => b.notiId - a.notiId)
      .filter((n) => {
        if (roleFilter !== "ALL" && n.targetRole !== roleFilter) return false;
        if (
          kw &&
          !n.poNo.toLowerCase().includes(kw) &&
          !n.recipientNm.toLowerCase().includes(kw)
        ) {
          return false;
        }
        return true;
      });
  }, [notiLogs, roleFilter, poKeyword]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 scm-no-print">
      <div
        className="flex-1 cursor-pointer"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="w-full max-w-md h-full flex flex-col bg-[#d9e2ec] border-l-2 border-slate-700">
        {/* 상단 헤더 */}
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-slate-900 text-white border-b border-slate-700">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center px-1.5 py-0.5 text-[11px] font-bold rounded bg-[#FEE500] text-slate-950 border border-amber-500 whitespace-nowrap flex-shrink-0">
              C-00
            </span>
            <h2 className="text-sm font-bold whitespace-nowrap truncate">
              발주 알림 수신 시뮬레이터
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="scm-btn scm-btn-sm"
          >
            닫기
          </button>
        </div>

        {/* 필터 바 (헌장 3.4 상하 스택) */}
        <div className="p-2.5 bg-slate-100 border-b border-slate-300 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <ScmField label="수신 대상">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
                className="scm-select w-full"
              >
                <option value="ALL">전체 ({counts.all})</option>
                <option value="VENDOR">협력업체 ({counts.vendor})</option>
                <option value="ORDERER">발주자 ({counts.orderer})</option>
                <option value="HQ">본사 ({counts.hq})</option>
              </select>
            </ScmField>
            <ScmField label="발주번호·수신자 검색">
              <input
                type="text"
                value={poKeyword}
                onChange={(e) => setPoKeyword(e.target.value)}
                placeholder="발주번호 또는 수신자명"
                className="scm-input w-full"
              />
            </ScmField>
          </div>
          <div className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                { key: "ALL", label: `전체 ${counts.all}` },
                { key: "VENDOR", label: `협력업체 ${counts.vendor}` },
                { key: "ORDERER", label: `발주자 ${counts.orderer}` },
                { key: "HQ", label: `본사 ${counts.hq}` },
              ] as Array<{ key: RoleFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setRoleFilter(tab.key)}
                className={`scm-btn scm-btn-sm ${
                  roleFilter === tab.key ? "scm-btn-primary" : ""
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* 알림 말풍선 피드 */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {filteredLogs.length === 0 ? (
            <div className="scm-panel p-6 text-center text-xs text-slate-600">
              조건에 해당하는 발송 내역이 없습니다.
            </div>
          ) : (
            filteredLogs.map((noti) => {
              const isKakao = noti.channel === "카카오 알림톡";
              const isLms = noti.channel === "LMS 대체발송";
              const roleMeta = ROLE_BADGE_MAP[noti.targetRole];
              const actionBtnLabel =
                noti.buttonLabel ||
                (noti.targetRole === "VENDOR"
                  ? "발주서 확인하기"
                  : "발주 내역 확인");

              return (
                <article
                  key={noti.notiId}
                  className="bg-white border border-slate-400 rounded overflow-hidden"
                >
                  {/* 말풍선 상단 채널 헤더 */}
                  <div
                    className={`flex items-center justify-between px-3 py-1.5 border-b ${
                      isKakao
                        ? "bg-[#FEE500] text-slate-950 border-amber-400"
                        : isLms
                        ? "bg-slate-800 text-white border-slate-700"
                        : "bg-blue-800 text-white border-blue-900"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[11px] font-bold whitespace-nowrap flex-shrink-0">
                        {isKakao ? "알림톡 도착" : noti.channel}
                      </span>
                      <span className="text-[10px] opacity-80 whitespace-nowrap flex-shrink-0">
                        [{noti.templateCode}]
                      </span>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded whitespace-nowrap ${roleMeta.cls}`}
                      >
                        {roleMeta.label}
                      </span>
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold border rounded whitespace-nowrap ${
                          noti.result === "대체성공"
                            ? "bg-amber-200 text-amber-950 border-amber-600"
                            : "bg-emerald-100 text-emerald-900 border-emerald-600"
                        }`}
                      >
                        {noti.result}
                      </span>
                    </div>
                  </div>

                  {/* 수신 메타 정보 */}
                  <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-1">
                    <span className="font-bold whitespace-nowrap">
                      수신: {noti.recipientNm} ({noti.recipientMobile})
                    </span>
                    <span className="text-slate-500 whitespace-nowrap">
                      {noti.createdAt}
                    </span>
                  </div>

                  {/* 본문 */}
                  <div className="p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-slate-900">
                        {noti.title}
                      </h3>
                      <span className="text-[11px] font-bold text-blue-800 whitespace-nowrap flex-shrink-0">
                        {noti.poNo}
                      </span>
                    </div>
                    <p className="text-xs text-slate-800 whitespace-pre-line leading-relaxed bg-slate-50 p-2.5 border border-slate-200 rounded">
                      {noti.message}
                    </p>
                    <button
                      type="button"
                      onClick={() => onJumpFromNoti(noti)}
                      className={`w-full scm-btn ${
                        isKakao ? "bg-slate-900 text-white border-slate-900 hover:bg-slate-800" : "scm-btn-primary"
                      }`}
                    >
                      {actionBtnLabel}
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* 하단 요약 바 */}
        <div className="px-3 py-2 bg-slate-200 border-t border-slate-400 flex items-center justify-between text-[11px] font-bold text-slate-800">
          <span className="whitespace-nowrap">
            조회 건수: {filteredLogs.length}건 / 전체 {notiLogs.length}건
          </span>
          <span className="whitespace-nowrap text-slate-600">
            버튼 클릭 시 해당 화면 이동
          </span>
        </div>
      </aside>
    </div>
  );
}

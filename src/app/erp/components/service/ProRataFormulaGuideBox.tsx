"use client";

import React from "react";
import { formatErpCurrency } from "@/lib/erpFormat";
import {
  calculateServiceEmployeeMonthlyProRata,
  type ServiceEmployeeProRataResult,
} from "@/lib/erpHrLaborDomain";
import { type AssignedServiceEmployee } from "./serviceTypes";

export interface ProRataFormulaGuideBoxProps {
  targetMonth: string;
  employeesList: AssignedServiceEmployee[];
  calcs: ServiceEmployeeProRataResult[];
  applyProRata: boolean;
}

export const ProRataFormulaGuideBox: React.FC<ProRataFormulaGuideBoxProps> = ({
  targetMonth,
  employeesList,
  calcs,
  applyProRata,
}) => {
  const targets = employeesList
    .map((emp, idx) => ({ emp, calc: calcs[idx] }))
    .filter(({ calc }) => calc && calc.isProRated && !calc.isAfterLeft && !calc.isNotYetJoined)
    .sort((a, b) => {
      const aLeft = a.emp.leaveDate ? 0 : 1;
      const bLeft = b.emp.leaveDate ? 0 : 1;
      return aLeft - bLeft;
    });

  const activeCalcs = calcs.filter((c) => c && !c.isAfterLeft && !c.isNotYetJoined);
  const allMonthly =
    activeCalcs.length > 0 && activeCalcs.every((c) => c.employmentType === "MONTHLY");

  const headerFormulaSummary = allMonthly
    ? "월급제: round(월기준액 × 재직일수 ÷ 당월 총일수)"
    : "고용형태별 산식 적용";

  return (
    <div className="border border-amber-400/90 bg-[#f4efe4] rounded px-2.5 py-1.5 text-[11px] flex flex-col justify-center gap-1">
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-amber-300/70 pb-1">
        <span className="font-bold text-amber-950 whitespace-nowrap">
          고용형태별 일할 정산 산식 (소수점 반올림)
        </span>
        <span className="font-mono text-[10.5px] font-bold text-[#1c1917] whitespace-nowrap">
          {headerFormulaSummary}
        </span>
      </div>
      <div className="text-[10.5px] text-[#57534e] font-mono">
        기준: 월급제(재직일수÷당월일수) · 일용직(근무일수·주휴제외) · 시급제(근로시간·주휴제외) · 계약직(계약조건)
      </div>
      {!applyProRata ? (
        <div className="text-[10.5px] font-mono text-[#78716c]">
          상태: 일할계산 미적용 (만근 기준 합산)
        </div>
      ) : targets.length === 0 ? (
        <div className="text-[10.5px] font-mono text-[#78716c]">
          당월({targetMonth}) 단기·중도 입퇴사 일할 대상 없음
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          {targets.map(({ emp, calc }) => {
            const joinLabel = emp.joinDate ? emp.joinDate.slice(5).replace("-", "/") : "-";
            const leaveLabel = emp.leaveDate ? emp.leaveDate.slice(5).replace("-", "/") : "재직";
            const baseSalNum = Math.round(Number(emp.baseSalary || 0));
            const baseSalCalc =
              baseSalNum > 0
                ? calculateServiceEmployeeMonthlyProRata(
                    baseSalNum,
                    targetMonth,
                    emp.joinDate,
                    emp.leaveDate,
                    true,
                    true,
                    {
                      employmentType: emp.employmentType,
                      contractPayBasis: emp.contractPayBasis,
                      contractPayNote: emp.contractPayNote,
                    }
                  )
                : null;
            return (
              <div
                key={emp.employeeId}
                className="pt-1 border-t border-amber-300/60 flex flex-col gap-0.5 font-mono text-[10.5px]"
              >
                <div className="flex flex-wrap items-center gap-1 text-[#1c1917]">
                  <strong className="font-sans text-amber-950">{emp.name}</strong>
                  <span className="px-1 py-0 rounded bg-amber-100 border border-amber-300 text-amber-950 font-sans font-bold text-[10px]">
                    {calc.employmentTypeLabel}
                  </span>
                  <span>
                    ({joinLabel}~{leaveLabel} · {calc.detailSummary})
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[#1c1917]">
                  <span>
                    청구 용역료: {calc.formulaExpression} ={" "}
                    <strong className="text-blue-900">{formatErpCurrency(calc.effectiveAmount)}</strong>
                  </span>
                  {baseSalCalc && (
                    <span>
                      {emp.leaveDate ? "퇴사자 기본급" : "기본급"}: {baseSalCalc.formulaExpression} ={" "}
                      <strong className="text-emerald-900">
                        {formatErpCurrency(baseSalCalc.effectiveAmount)}
                      </strong>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

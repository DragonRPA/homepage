import type {
  HrEmploymentPolicy,
  HrEmploymentType,
  HrRequestType,
  HrRuleSource,
  HrVerifyMethod,
  HrVerifyStatus,
  HrWageType,
  HrWorkLocation,
  HrWorkSchedule,
} from "./hrStandaloneTypes";

/**
 * /hr 독립형 인사·근태 도메인 계산 SSOT 모듈 (클라이언트·서버 공용 순수 함수)
 */

const EARTH_RADIUS_METERS = 6371000;

export function calculateHaversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

export function normalizeClientIp(rawIp: string | null | undefined): string {
  if (!rawIp) return "0.0.0.0";
  const first = String(rawIp).split(",")[0].trim();
  if (!first) return "0.0.0.0";
  if (first.startsWith("::ffff:")) {
    return first.slice(7);
  }
  if (first === "::1") {
    return "127.0.0.1";
  }
  return first;
}

export function toIpWildcardBand(rawIp: string | null | undefined): string {
  const ip = normalizeClientIp(rawIp);
  if (ip === "127.0.0.1" || ip === "0.0.0.0") return ip;
  const parts = ip.split(".");
  if (parts.length === 4 && parts.every((p) => /^\d{1,3}$/.test(p))) {
    return `${parts[0]}.${parts[1]}.${parts[2]}.*`;
  }
  return ip;
}

export function matchesAllowedIp(clientIp: string, allowedPattern: string): boolean {
  const ip = normalizeClientIp(clientIp);
  const pat = allowedPattern.trim();
  if (!pat) return false;
  if (pat === "*" || pat === ip) return true;
  if (pat.endsWith(".*")) {
    const prefix = pat.slice(0, -1);
    return ip.startsWith(prefix);
  }
  if (pat.endsWith("*")) {
    const prefix = pat.slice(0, -1);
    return ip.startsWith(prefix);
  }
  return false;
}

export interface AttendanceVerifyEvaluation {
  verifyStatus: HrVerifyStatus;
  verifyMethod: HrVerifyMethod;
  matchedLocationName: string;
  distanceMeters: number | null;
  gpsMatched: boolean;
  ipMatched: boolean;
}

export function evaluateAttendanceVerification(params: {
  lat: number | null | undefined;
  lng: number | null | undefined;
  clientIp: string;
  locations: HrWorkLocation[];
}): AttendanceVerifyEvaluation {
  const activeLocations = params.locations.filter((loc) => loc.isActive);
  const normalizedIp = normalizeClientIp(params.clientIp);
  const hasCoords =
    typeof params.lat === "number" &&
    Number.isFinite(params.lat) &&
    typeof params.lng === "number" &&
    Number.isFinite(params.lng);

  let nearestLocName = "";
  let nearestDistance: number | null = null;
  let gpsMatchedLoc: HrWorkLocation | null = null;
  let ipMatchedLoc: HrWorkLocation | null = null;

  for (const loc of activeLocations) {
    if (!ipMatchedLoc && Array.isArray(loc.allowedIps)) {
      if (loc.allowedIps.some((p) => matchesAllowedIp(normalizedIp, p))) {
        ipMatchedLoc = loc;
      }
    }

    if (hasCoords) {
      const dist = calculateHaversineMeters(
        params.lat as number,
        params.lng as number,
        loc.latitude,
        loc.longitude
      );
      if (nearestDistance === null || dist < nearestDistance) {
        nearestDistance = dist;
        nearestLocName = loc.name;
      }
      if (!gpsMatchedLoc && dist <= loc.radiusMeters) {
        gpsMatchedLoc = loc;
      }
    }
  }

  if (gpsMatchedLoc && ipMatchedLoc) {
    const dist = hasCoords
      ? calculateHaversineMeters(
          params.lat as number,
          params.lng as number,
          gpsMatchedLoc.latitude,
          gpsMatchedLoc.longitude
        )
      : nearestDistance;
    return {
      verifyStatus: "VERIFIED",
      verifyMethod: "GPS_AND_IP",
      matchedLocationName: gpsMatchedLoc.name,
      distanceMeters: dist,
      gpsMatched: true,
      ipMatched: true,
    };
  }

  if (gpsMatchedLoc) {
    const dist = hasCoords
      ? calculateHaversineMeters(
          params.lat as number,
          params.lng as number,
          gpsMatchedLoc.latitude,
          gpsMatchedLoc.longitude
        )
      : nearestDistance;
    return {
      verifyStatus: "VERIFIED",
      verifyMethod: "GPS",
      matchedLocationName: gpsMatchedLoc.name,
      distanceMeters: dist,
      gpsMatched: true,
      ipMatched: false,
    };
  }

  if (ipMatchedLoc) {
    return {
      verifyStatus: "VERIFIED",
      verifyMethod: "WIFI_IP",
      matchedLocationName: ipMatchedLoc.name,
      distanceMeters: nearestDistance,
      gpsMatched: false,
      ipMatched: true,
    };
  }

  return {
    verifyStatus: "VERIFY_REQUIRED",
    verifyMethod: "OUT_OF_RANGE",
    matchedLocationName: nearestLocName || (activeLocations[0]?.name ?? "미등록 근무지"),
    distanceMeters: nearestDistance,
    gpsMatched: false,
    ipMatched: false,
  };
}

export function parseHmToMinutes(hm: string | null | undefined): number | null {
  if (!hm) return null;
  const m = String(hm).trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 29 || min < 0 || min > 59) {
    return null;
  }
  return h * 60 + min;
}

export function computeSpanNetMinutes(
  startHm: string | null | undefined,
  endHm: string | null | undefined,
  breakMinutes: number
): number | null {
  const s = parseHmToMinutes(startHm);
  const e = parseHmToMinutes(endHm);
  if (s === null || e === null) return null;
  const gross = e > s ? e - s : e + 1440 - s;
  if (gross <= 0) return null;
  return Math.max(60, gross - Math.max(0, breakMinutes));
}

export interface EffectiveWorkRuleInput {
  employmentType?: HrEmploymentType | string | null;
  contractStartTime?: string | null;
  contractEndTime?: string | null;
  contractBreakMinutes?: number | null;
  contractDailyMinutes?: number | null;
  contractWeeklyHours?: number | null;
  otApprovalRequired?: boolean | null;
  schedule?: Pick<
    HrWorkSchedule,
    "name" | "startTime" | "endTime" | "breakMinutes" | "workDays" | "weeklyHours"
  > | null;
  location?: Pick<
    HrWorkLocation,
    "name" | "openTime" | "closeTime" | "defaultBreakMinutes" | "workDays"
  > | null;
  policy?: Pick<
    HrEmploymentPolicy,
    | "name"
    | "dailyMinutes"
    | "weeklyHours"
    | "breakMinutes"
    | "overtimeMultiplier"
    | "nightMultiplier"
    | "holidayMultiplier"
    | "weeklyHolidayPayYn"
    | "otApprovalRequired"
  > | null;
}

export interface EffectiveWorkRule {
  ruleSource: HrRuleSource;
  ruleLabel: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  dailyMinutes: number;
  weeklyHours: number;
  workDays: string;
  overtimeMultiplier: number;
  nightMultiplier: number;
  holidayMultiplier: number;
  weeklyHolidayPayYn: boolean;
  otApprovalRequired: boolean;
}

/**
 * 4계층 근로조건 결정 엔진 (우선순위: 1.임직원 개별계약 -> 2.근무스케줄 -> 3.사업장 개점/폐점 -> 4.채용유형 정책 -> 5.기본표준)
 */
export function resolveEffectiveWorkRule(
  input: EffectiveWorkRuleInput
): EffectiveWorkRule {
  const pol = input.policy || null;
  const loc = input.location || null;
  const sch = input.schedule || null;

  const baseOtMult = Number(pol?.overtimeMultiplier ?? 1.5) || 1.5;
  const baseNightMult = Number(pol?.nightMultiplier ?? 0.5) || 0.5;
  const baseHolMult = Number(pol?.holidayMultiplier ?? 1.5) || 1.5;
  const baseWeeklyHolPay = pol ? Boolean(pol.weeklyHolidayPayYn) : true;
  const baseOtReq =
    input.otApprovalRequired !== null && input.otApprovalRequired !== undefined
      ? Boolean(input.otApprovalRequired)
      : pol
      ? Boolean(pol.otApprovalRequired)
      : true;

  const hasIndivTime =
    Boolean(input.contractStartTime && input.contractStartTime.trim()) &&
    Boolean(input.contractEndTime && input.contractEndTime.trim());
  const hasIndivDaily =
    input.contractDailyMinutes !== null &&
    input.contractDailyMinutes !== undefined &&
    Number(input.contractDailyMinutes) > 0;

  if (hasIndivTime || hasIndivDaily) {
    const startTime =
      (hasIndivTime ? String(input.contractStartTime).trim() : "") ||
      sch?.startTime ||
      loc?.openTime ||
      "09:00";
    const endTime =
      (hasIndivTime ? String(input.contractEndTime).trim() : "") ||
      sch?.endTime ||
      loc?.closeTime ||
      "18:00";
    const breakMinutes =
      input.contractBreakMinutes !== null && input.contractBreakMinutes !== undefined
        ? Math.max(0, Math.round(Number(input.contractBreakMinutes)))
        : sch?.breakMinutes ?? loc?.defaultBreakMinutes ?? pol?.breakMinutes ?? 60;
    const spanMin = computeSpanNetMinutes(startTime, endTime, breakMinutes);
    const dailyMinutes = hasIndivDaily
      ? Math.max(60, Math.round(Number(input.contractDailyMinutes)))
      : spanMin ?? pol?.dailyMinutes ?? 480;
    const weeklyHours =
      input.contractWeeklyHours !== null &&
      input.contractWeeklyHours !== undefined &&
      Number(input.contractWeeklyHours) > 0
        ? Number(input.contractWeeklyHours)
        : pol?.weeklyHours ?? Number(((dailyMinutes / 60) * 5).toFixed(1));
    const workDays = sch?.workDays || loc?.workDays || "월,화,수,목,금";
    return {
      ruleSource: "INDIVIDUAL",
      ruleLabel: `개별계약 (${startTime}~${endTime}, 일 ${(dailyMinutes / 60).toFixed(1).replace(/\.0$/, "")}h)`,
      startTime,
      endTime,
      breakMinutes,
      dailyMinutes,
      weeklyHours,
      workDays,
      overtimeMultiplier: baseOtMult,
      nightMultiplier: baseNightMult,
      holidayMultiplier: baseHolMult,
      weeklyHolidayPayYn: baseWeeklyHolPay,
      otApprovalRequired: baseOtReq,
    };
  }

  if (sch) {
    const startTime = sch.startTime || "09:00";
    const endTime = sch.endTime || "18:00";
    const breakMinutes = Math.max(0, Math.round(Number(sch.breakMinutes ?? 60)));
    const spanMin = computeSpanNetMinutes(startTime, endTime, breakMinutes);
    const dailyMinutes = spanMin ?? pol?.dailyMinutes ?? 480;
    return {
      ruleSource: "SCHEDULE",
      ruleLabel: sch.name,
      startTime,
      endTime,
      breakMinutes,
      dailyMinutes,
      weeklyHours: Number(sch.weeklyHours || pol?.weeklyHours || 40),
      workDays: sch.workDays || "월,화,수,목,금",
      overtimeMultiplier: baseOtMult,
      nightMultiplier: baseNightMult,
      holidayMultiplier: baseHolMult,
      weeklyHolidayPayYn: baseWeeklyHolPay,
      otApprovalRequired: baseOtReq,
    };
  }

  if (loc && loc.openTime && loc.closeTime) {
    const startTime = loc.openTime;
    const endTime = loc.closeTime;
    const breakMinutes = Math.max(0, Math.round(Number(loc.defaultBreakMinutes ?? 60)));
    const spanMin = computeSpanNetMinutes(startTime, endTime, breakMinutes);
    const dailyMinutes = Math.min(480, spanMin ?? pol?.dailyMinutes ?? 480);
    return {
      ruleSource: "LOCATION",
      ruleLabel: `${loc.name} (${startTime}~${endTime})`,
      startTime,
      endTime,
      breakMinutes,
      dailyMinutes,
      weeklyHours: Number(pol?.weeklyHours || 40),
      workDays: loc.workDays || "월,화,수,목,금,토,일",
      overtimeMultiplier: baseOtMult,
      nightMultiplier: baseNightMult,
      holidayMultiplier: baseHolMult,
      weeklyHolidayPayYn: baseWeeklyHolPay,
      otApprovalRequired: baseOtReq,
    };
  }

  if (pol) {
    const dailyMinutes = Math.max(60, Math.round(Number(pol.dailyMinutes || 480)));
    const breakMinutes = Math.max(0, Math.round(Number(pol.breakMinutes ?? 60)));
    const endMin = 9 * 60 + dailyMinutes + breakMinutes;
    const endH = String(Math.floor(endMin / 60) % 24).padStart(2, "0");
    const endM = String(endMin % 60).padStart(2, "0");
    return {
      ruleSource: "EMPLOYMENT_TYPE",
      ruleLabel: `${pol.name} 기준 (일 ${(dailyMinutes / 60).toFixed(1).replace(/\.0$/, "")}h)`,
      startTime: "09:00",
      endTime: `${endH}:${endM}`,
      breakMinutes,
      dailyMinutes,
      weeklyHours: Number(pol.weeklyHours || 40),
      workDays: "월,화,수,목,금",
      overtimeMultiplier: baseOtMult,
      nightMultiplier: baseNightMult,
      holidayMultiplier: baseHolMult,
      weeklyHolidayPayYn: baseWeeklyHolPay,
      otApprovalRequired: baseOtReq,
    };
  }

  return {
    ruleSource: "DEFAULT",
    ruleLabel: "표준 고정근무 (09:00~18:00)",
    startTime: "09:00",
    endTime: "18:00",
    breakMinutes: 60,
    dailyMinutes: 480,
    weeklyHours: 40,
    workDays: "월,화,수,목,금",
    overtimeMultiplier: 1.5,
    nightMultiplier: 0.5,
    holidayMultiplier: 1.5,
    weeklyHolidayPayYn: true,
    otApprovalRequired: true,
  };
}

/**
 * KST 야간근로(22:00~06:00) 중첩 분수 정밀 산출
 */
export function calculateNightMinutes(
  clockInIso: string | null | undefined,
  endIso: string | null | undefined
): number {
  if (!clockInIso || !endIso) return 0;
  const startMs = new Date(clockInIso).getTime();
  const endMs = new Date(endIso).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return 0;
  }
  const kstOffset = 9 * 60 * 60 * 1000;
  const startMinAbs = Math.floor((startMs + kstOffset) / 60000);
  const endMinAbs = Math.floor((endMs + kstOffset) / 60000);
  const maxLoop = Math.min(endMinAbs, startMinAbs + 1440);
  let night = 0;
  for (let m = startMinAbs; m < maxLoop; m++) {
    const mod = ((m % 1440) + 1440) % 1440;
    if (mod >= 22 * 60 || mod < 6 * 60) {
      night += 1;
    }
  }
  return night;
}

const KOR_DOW_NAMES = ["일", "월", "화", "수", "목", "금", "토"];

export function isHolidayWorkDate(
  workDateYmd: string,
  workDaysCsv: string = "월,화,수,목,금"
): boolean {
  if (!workDateYmd || !/^\d{4}-\d{2}-\d{2}$/.test(workDateYmd)) return false;
  const mmdd = workDateYmd.slice(5, 10);
  if (FIXED_SOLAR_HOLIDAYS.has(mmdd)) return true;
  const dt = new Date(`${workDateYmd}T00:00:00Z`);
  if (!Number.isFinite(dt.getTime())) return false;
  const dowName = KOR_DOW_NAMES[dt.getUTCDay()];
  const allowed = workDaysCsv
    .split(/[,/\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowed.length === 0) return false;
  return !allowed.includes(dowName);
}

export function calculateWorkMinutes(
  clockInIso: string | null | undefined,
  endIso: string | null | undefined,
  breakMinutes: number = 60,
  scheduledDailyMinutes: number = 480
): { workMinutes: number; overtimeMinutes: number; nightMinutes: number } {
  if (!clockInIso || !endIso) {
    return { workMinutes: 0, overtimeMinutes: 0, nightMinutes: 0 };
  }
  const startMs = new Date(clockInIso).getTime();
  const endMs = new Date(endIso).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return { workMinutes: 0, overtimeMinutes: 0, nightMinutes: 0 };
  }
  const grossMin = Math.floor((endMs - startMs) / 60000);
  const safeBreak = Math.max(0, Math.round(breakMinutes || 0));
  const deductBreak =
    grossMin >= 480
      ? safeBreak
      : grossMin >= 270
      ? Math.min(safeBreak, 30)
      : 0;
  const workMinutes = Math.max(0, grossMin - deductBreak);
  const baseScheduled = Math.max(60, Math.round(scheduledDailyMinutes || 480));
  const overtimeMinutes = Math.max(0, workMinutes - baseScheduled);
  const nightMinutes = calculateNightMinutes(clockInIso, endIso);
  return { workMinutes, overtimeMinutes, nightMinutes };
}

export function formatMinutesAsHoursText(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes || 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (m === 0) return `${h}시간`;
  return `${h}시간 ${m}분`;
}

export function getKstTodayYmd(now: Date = new Date()): string {
  const kstMs = now.getTime() + 9 * 60 * 60 * 1000;
  return new Date(kstMs).toISOString().slice(0, 10);
}

export function getKstCurrentYm(now: Date = new Date()): string {
  return getKstTodayYmd(now).slice(0, 7);
}

export function formatKstTimeHm(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "-";
  const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(11, 16);
}

const FIXED_SOLAR_HOLIDAYS = new Set([
  "01-01",
  "03-01",
  "05-05",
  "06-06",
  "08-15",
  "10-03",
  "10-09",
  "12-25",
]);

export function calculateLeaveDeductDays(
  requestType: HrRequestType,
  startDate: string,
  endDate: string
): number {
  if (requestType === "HALF_AM" || requestType === "HALF_PM") {
    return 0.5;
  }
  if (requestType !== "ANNUAL") {
    return 0;
  }
  if (!startDate || !endDate) return 1;
  const s = new Date(`${startDate}T00:00:00Z`);
  const e = new Date(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(s.getTime()) || !Number.isFinite(e.getTime()) || e < s) {
    return 1;
  }
  let days = 0;
  const cur = new Date(s);
  while (cur <= e) {
    const dow = cur.getUTCDay();
    const mmdd = cur.toISOString().slice(5, 10);
    if (dow !== 0 && dow !== 6 && !FIXED_SOLAR_HOLIDAYS.has(mmdd)) {
      days += 1;
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return Math.max(1, days);
}

export interface StatutoryPayrollCalcInput {
  wageType?: HrWageType;
  baseSalary: number;
  hourlyWage?: number;
  dailyWage?: number;
  workDays?: number;
  regularWorkHours?: number;
  weeklyHours?: number;
  dailyMinutes?: number;
  fixedOtHours?: number;
  mealAllowance: number;
  positionAllowance: number;
  overtimeHours: number;
  nightHours?: number;
  overtimeMultiplier?: number;
  nightMultiplier?: number;
  weeklyHolidayPayYn?: boolean;
  unpaidDeductDays: number;
  otherAllowance?: number;
  otherDeduction?: number;
}

export interface StatutoryPayrollCalcOutput {
  basePay: number;
  overtimePay: number;
  mealAllowance: number;
  otherAllowance: number;
  grossPay: number;
  nationalPension: number;
  healthInsurance: number;
  longTermCare: number;
  employmentInsurance: number;
  incomeTax: number;
  localIncomeTax: number;
  otherDeduction: number;
  deductionTotal: number;
  netPay: number;
}

/**
 * 다계층 임금형태(월급제·시급제·일급제·포괄임금제) 및 승인 초과·야간근로 연동 급여 산출
 * - 대차 보존식: 지급총액(grossPay) === 실지급액(netPay) + 공제총액(deductionTotal) 1원 오차 없음 보장
 */
export function calculateStatutoryPayroll(
  input: StatutoryPayrollCalcInput
): StatutoryPayrollCalcOutput {
  const wageType: HrWageType = input.wageType || "MONTHLY";
  const rawBase = Math.max(0, Math.round(input.baseSalary || 0));
  const hourlyWage = Math.max(0, Math.round(input.hourlyWage || 0));
  const dailyWage = Math.max(0, Math.round(input.dailyWage || 0));
  const workDays = Math.max(0, Number(input.workDays ?? 0));
  const regularWorkHours = Math.max(0, Number(input.regularWorkHours ?? 0));
  const weeklyHours = Math.max(1, Number(input.weeklyHours ?? 40));
  const dailyHours = Math.max(1, Number(input.dailyMinutes ?? 480) / 60);
  const fixedOtHours = Math.max(0, Number(input.fixedOtHours ?? 0));
  const meal = Math.max(0, Math.round(input.mealAllowance || 0));
  const posAllow = Math.max(0, Math.round(input.positionAllowance || 0));
  const extraAllow = Math.max(0, Math.round(input.otherAllowance || 0));
  const unpaidDays = Math.max(0, Number(input.unpaidDeductDays || 0));
  const otHours = Math.max(0, Number(input.overtimeHours || 0));
  const nightHours = Math.max(0, Number(input.nightHours || 0));
  const otMult = Number(input.overtimeMultiplier ?? 1.5) || 1.5;
  const nightMult = Number(input.nightMultiplier ?? 0.5) || 0.5;
  const weeklyHolPayYn =
    input.weeklyHolidayPayYn !== undefined ? Boolean(input.weeklyHolidayPayYn) : true;

  // 주 소정근로시간 비례 월 소정유급시간 (주 40h -> 209h)
  const monthlyOrdinaryHours =
    weeklyHours >= 40
      ? 209
      : Math.max(1, Math.round((weeklyHours + (weeklyHours >= 15 ? weeklyHours / 5 : 0)) * 4.345));

  let basePay = 0;
  let hourlyOrdinary = 0;
  let billableOtHours = otHours;

  if (wageType === "HOURLY") {
    const effRate = hourlyWage > 0 ? hourlyWage : Math.round(rawBase / monthlyOrdinaryHours);
    hourlyOrdinary = effRate;
    const regPay = Math.round(effRate * regularWorkHours);
    // 주 15시간 이상 근로자 주휴수당(소정근로의 20%) 반영
    const weeklyHolPay =
      weeklyHolPayYn && weeklyHours >= 15 ? Math.round(regPay * 0.2) : 0;
    basePay = Math.max(0, regPay + weeklyHolPay);
  } else if (wageType === "DAILY") {
    const effDaily = dailyWage > 0 ? dailyWage : Math.round(rawBase / 21);
    hourlyOrdinary = Math.round(effDaily / dailyHours);
    basePay = Math.max(0, Math.round(effDaily * Math.max(0, workDays - unpaidDays)));
  } else if (wageType === "COMPREHENSIVE") {
    const dailyRate = Math.round(rawBase / 30);
    basePay = Math.max(0, rawBase - Math.round(dailyRate * unpaidDays));
    hourlyOrdinary = Math.round((rawBase + posAllow) / monthlyOrdinaryHours);
    // 포괄임금제: 월 고정연장 포함시간 초과분만 추가 수당 지급
    billableOtHours = Math.max(0, otHours - fixedOtHours);
  } else {
    const dailyRate = Math.round(rawBase / 30);
    basePay = Math.max(0, rawBase - Math.round(dailyRate * unpaidDays));
    hourlyOrdinary = Math.round((rawBase + posAllow) / monthlyOrdinaryHours);
  }

  const overtimePay = Math.max(
    0,
    Math.round(hourlyOrdinary * otMult * billableOtHours) +
      Math.round(hourlyOrdinary * nightMult * nightHours)
  );
  const otherAllowance = posAllow + extraAllow;
  const grossPay = basePay + overtimePay + meal + otherAllowance;

  // 비과세 식대(월 20만원 한도) 차감 과세표준
  const nonTaxMeal = Math.min(200000, meal);
  const taxablePay = Math.max(0, grossPay - nonTaxMeal);

  const floor10 = (v: number) => Math.floor(v / 10) * 10;
  const nationalPension = floor10(Math.min(taxablePay, 6170000) * 0.045);
  const healthInsurance = floor10(taxablePay * 0.03545);
  const longTermCare = floor10(healthInsurance * 0.1295);
  const employmentInsurance = floor10(taxablePay * 0.009);
  const incomeTax =
    taxablePay <= 1500000
      ? 0
      : floor10(Math.max(0, (taxablePay - 1500000) * 0.035));
  const localIncomeTax = floor10(incomeTax * 0.1);
  const otherDeduction = Math.max(0, Math.round(input.otherDeduction || 0));

  const deductionTotal =
    nationalPension +
    healthInsurance +
    longTermCare +
    employmentInsurance +
    incomeTax +
    localIncomeTax +
    otherDeduction;
  const netPay = grossPay - deductionTotal;

  return {
    basePay,
    overtimePay,
    mealAllowance: meal,
    otherAllowance,
    grossPay,
    nationalPension,
    healthInsurance,
    longTermCare,
    employmentInsurance,
    incomeTax,
    localIncomeTax,
    otherDeduction,
    deductionTotal,
    netPay,
  };
}

export function renderContractTemplateBody(
  template: string,
  vars: Record<string, string | number>
): string {
  let rendered = template;
  for (const [k, v] of Object.entries(vars)) {
    rendered = rendered.split(`{{${k}}}`).join(String(v ?? ""));
  }
  return rendered;
}

export type HrProRataRoundingMode = "HALF_STEP_UP" | "CEIL_INT" | "ROUND_1";

export interface HrFiscalAnnualLeaveCalcResult {
  hireDate: string;
  targetYear: number;
  completedYears: number;
  baseDays: number;
  bonusDays: number;
  calculatedDays: number;
  category: "REGULAR" | "PRO_RATA" | "NEW_HIRE" | "NO_HIRE_DATE";
  formulaNote: string;
  needsReview: boolean;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * 근로기준법 제60조 회계연도(매년 1월 1일) 기준 연차 자동 산출 SSOT
 * - 당해연도 입사자: 0일 (1년 미만 매월 개근 시 월차 별도 발생, 최대 11일)
 * - 전년도 중도 입사자 (비례연차): 15 × (전년도 재직일수 / 전년도 총일수)
 *   기본 소수점 처리(HALF_STEP_UP): 소수점 0.5 미만 → 0.5일, 0.5 이상 → 1일
 * - 만 1년 이상 근속자: 15일 + floor((만 근속연수 - 1) / 2), 최대 25일 한도
 */
export function calculateFiscalYearAnnualLeave(
  rawHireDate: string | null | undefined,
  targetYear: number,
  roundingMode: HrProRataRoundingMode = "HALF_STEP_UP"
): HrFiscalAnnualLeaveCalcResult {
  const hireDate = String(rawHireDate || "").trim();
  const m = hireDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) {
    return {
      hireDate,
      targetYear,
      completedYears: 0,
      baseDays: 0,
      bonusDays: 0,
      calculatedDays: 0,
      category: "NO_HIRE_DATE",
      formulaNote: "입사일 미등록 (수동 확인 필요)",
      needsReview: true,
    };
  }

  const hireYear = Number(m[1]);
  const hireMonth = Number(m[2]);
  const hireDay = Number(m[3]);
  const hireUtc = Date.UTC(hireYear, hireMonth - 1, hireDay);
  if (!Number.isFinite(hireUtc)) {
    return {
      hireDate,
      targetYear,
      completedYears: 0,
      baseDays: 0,
      bonusDays: 0,
      calculatedDays: 0,
      category: "NO_HIRE_DATE",
      formulaNote: "입사일 형식 오류 (수동 확인 필요)",
      needsReview: true,
    };
  }

  // 당해연도(targetYear) 또는 이후 입사자
  if (hireYear >= targetYear) {
    return {
      hireDate,
      targetYear,
      completedYears: 0,
      baseDays: 0,
      bonusDays: 0,
      calculatedDays: 0,
      category: "NEW_HIRE",
      formulaNote: `${targetYear}년 입사 (1년 미만 매월 개근 시 1일, 최대 11일)`,
      needsReview: true,
    };
  }

  // 회계연도 기준(targetYear-01-01) 만 근속연수
  const isJan1 = hireMonth === 1 && hireDay === 1;
  const completedYears = isJan1 ? targetYear - hireYear : targetYear - hireYear - 1;

  // 전년도 중도 입사자 (completedYears === 0): 비례연차
  if (completedYears === 0) {
    const prevYear = targetYear - 1;
    const daysInPrevYear = isLeapYear(prevYear) ? 366 : 365;
    const prevYearEndUtc = Date.UTC(prevYear, 11, 31);
    const workedDays = Math.max(
      1,
      Math.floor((prevYearEndUtc - hireUtc) / 86400000) + 1
    );
    const rawProRata = (15 * workedDays) / daysInPrevYear;
    let calculatedDays: number;
    if (roundingMode === "HALF_STEP_UP") {
      const intPart = Math.floor(rawProRata);
      const frac = rawProRata - intPart;
      if (frac < 1e-9) {
        calculatedDays = intPart;
      } else if (frac < 0.5) {
        calculatedDays = intPart + 0.5;
      } else {
        calculatedDays = intPart + 1;
      }
    } else if (roundingMode === "CEIL_INT") {
      calculatedDays = Math.ceil(rawProRata);
    } else {
      calculatedDays = Math.round(rawProRata * 10) / 10;
    }
    calculatedDays = Math.min(15, Math.max(0, calculatedDays));

    return {
      hireDate,
      targetYear,
      completedYears: 0,
      baseDays: calculatedDays,
      bonusDays: 0,
      calculatedDays,
      category: "PRO_RATA",
      formulaNote: `비례연차 15×(${workedDays}/${daysInPrevYear})=${rawProRata.toFixed(2)} → ${calculatedDays}일`,
      needsReview: false,
    };
  }

  // 만 1년 이상 근속자: 기본 15일 + 매 2년마다 1일 가산 (최대 25일)
  const bonusDays = Math.max(0, Math.floor((completedYears - 1) / 2));
  const calculatedDays = Math.min(25, 15 + bonusDays);
  const capped = 15 + bonusDays > 25;

  return {
    hireDate,
    targetYear,
    completedYears,
    baseDays: 15,
    bonusDays: calculatedDays - 15,
    calculatedDays,
    category: "REGULAR",
    formulaNote:
      bonusDays > 0
        ? `만 ${completedYears}년 (기본15 + 가산${calculatedDays - 15}${capped ? ", 25일 상한" : ""})`
        : `만 ${completedYears}년 (기본15일)`,
    needsReview: false,
  };
}

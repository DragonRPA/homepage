import type {
  HrRequestType,
  HrVerifyMethod,
  HrVerifyStatus,
  HrWorkLocation,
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

export function calculateWorkMinutes(
  clockInIso: string | null | undefined,
  endIso: string | null | undefined,
  breakMinutes: number = 60
): { workMinutes: number; overtimeMinutes: number } {
  if (!clockInIso || !endIso) {
    return { workMinutes: 0, overtimeMinutes: 0 };
  }
  const startMs = new Date(clockInIso).getTime();
  const endMs = new Date(endIso).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return { workMinutes: 0, overtimeMinutes: 0 };
  }
  const grossMin = Math.floor((endMs - startMs) / 60000);
  const deductBreak = grossMin >= 270 ? Math.max(0, breakMinutes) : 0;
  const workMinutes = Math.max(0, grossMin - deductBreak);
  const overtimeMinutes = Math.max(0, workMinutes - 480);
  return { workMinutes, overtimeMinutes };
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
  baseSalary: number;
  mealAllowance: number;
  positionAllowance: number;
  overtimeHours: number;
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
 * 근태 연동 급여 산출 및 4대보험·원천세 결정론적 계산
 * - 대차 보존식: 지급총액(grossPay) === 실지급액(netPay) + 공제총액(deductionTotal) 1원 오차 없음 보장
 */
export function calculateStatutoryPayroll(
  input: StatutoryPayrollCalcInput
): StatutoryPayrollCalcOutput {
  const rawBase = Math.max(0, Math.round(input.baseSalary || 0));
  const meal = Math.max(0, Math.round(input.mealAllowance || 0));
  const posAllow = Math.max(0, Math.round(input.positionAllowance || 0));
  const extraAllow = Math.max(0, Math.round(input.otherAllowance || 0));
  const unpaidDays = Math.max(0, Number(input.unpaidDeductDays || 0));

  const dailyRate = Math.round(rawBase / 30);
  const basePay = Math.max(0, rawBase - Math.round(dailyRate * unpaidDays));
  const hourlyOrdinary = Math.round((rawBase + posAllow) / 209);
  const overtimePay = Math.max(
    0,
    Math.round(hourlyOrdinary * 1.5 * Math.max(0, Number(input.overtimeHours || 0)))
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

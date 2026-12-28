import "server-only";
import type { Pool } from "pg";
import { formatKstTimeHm, getKstTodayYmd } from "./hrStandaloneDomain";
import type {
  HrApprovalStatus,
  HrDeptAttendanceMode,
  HrSubstituteLeaveStatus,
  HrWeeklyApprovalDailyItem,
  HrWeeklyApprovalRow,
  HrWeeklyDayOffType,
} from "./hrStandaloneTypes";

const KOR_DOW = ["일", "월", "화", "수", "목", "금", "토"];

/**
 * 기준일자(YYYY-MM-DD)가 속한 주(월~일) 범위 산출
 */
export function getKstWeekRange(anchorYmd: string): {
  weekStart: string;
  weekEnd: string;
  dates: string[];
} {
  const safeYmd = /^\d{4}-\d{2}-\d{2}$/.test(anchorYmd)
    ? anchorYmd
    : getKstTodayYmd();
  const base = new Date(`${safeYmd}T00:00:00Z`);
  const dow = base.getUTCDay();
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  const mon = new Date(base);
  mon.setUTCDate(base.getUTCDate() + diffToMon);

  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(mon);
    d.setUTCDate(mon.getUTCDate() + i);
    dates.push(d.toISOString().slice(0, 10));
  }
  return {
    weekStart: dates[0],
    weekEnd: dates[6],
    dates,
  };
}

/**
 * 기준일자(기본: 오늘 KST) 기준 직전 1주(월~일) 범위 산출
 */
export function getKstPreviousWeekRange(todayYmd?: string): {
  weekStart: string;
  weekEnd: string;
  dates: string[];
} {
  const cur = getKstWeekRange(todayYmd || getKstTodayYmd());
  const prevAnchor = new Date(`${cur.weekStart}T00:00:00Z`);
  prevAnchor.setUTCDate(prevAnchor.getUTCDate() - 7);
  return getKstWeekRange(prevAnchor.toISOString().slice(0, 10));
}

export function shiftWeekStart(weekStart: string, deltaWeeks: number): string {
  const cur = getKstWeekRange(weekStart);
  const dt = new Date(`${cur.weekStart}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaWeeks * 7);
  return dt.toISOString().slice(0, 10);
}

/**
 * 두 날짜(YYYY-MM-DD, 양끝 포함) 사이의 총 일수 산출 (최소 1일)
 */
export function countInclusiveCalendarDays(
  startDate: string,
  endDate: string
): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return 1;
  }
  const s = new Date(`${startDate}T00:00:00Z`).getTime();
  const e = new Date(`${endDate}T00:00:00Z`).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return 1;
  return Math.max(1, Math.floor((e - s) / 86400000) + 1);
}

/**
 * 구성원의 대체휴무 신청 자격 및 가용일수 산출
 * - 조건 1: 소속 부서의 근태 확정 방식이 WEEKLY_APPROVAL(주간 팀장 승인)일 것
 * - 조건 2: 지난 1주(직전 월~일) 근로일이 5일 초과(6일 이상)일 것
 * - 조건 3: 직전 주 팀장 승인이 반려(REJECTED) 상태가 아닐 것
 * - 가용일수 = max(0, (지난 1주 근로일 - 5) - 직전 주 종료일 이후 기신청/승인 대체휴무 일수)
 */
export async function computeSubstituteLeaveStatus(
  pool: Pool,
  employeeId: number,
  todayYmd?: string
): Promise<HrSubstituteLeaveStatus> {
  const prev = getKstPreviousWeekRange(todayYmd);

  const empRes = await pool.query<{
    id: number;
    department_id: number | null;
    dept_name: string;
    attendance_mode: string;
  }>(
    `SELECT e.id,
            e.department_id,
            COALESCE(d.name, '') AS dept_name,
            COALESCE(d.attendance_mode, 'STANDARD') AS attendance_mode
     FROM hr_sa_employees e
     LEFT JOIN hr_sa_departments d ON d.id = e.department_id
     WHERE e.id = $1::int
     LIMIT 1`,
    [employeeId]
  );

  const emp = empRes.rows[0];
  const attendanceMode = String(
    emp?.attendance_mode || "STANDARD"
  ).toUpperCase() as HrDeptAttendanceMode;
  const isWeeklyApprovalDept = attendanceMode === "WEEKLY_APPROVAL";
  const departmentName = String(emp?.dept_name || "");

  if (!isWeeklyApprovalDept) {
    return {
      isWeeklyApprovalDept: false,
      departmentName,
      lastWeekStart: prev.weekStart,
      lastWeekEnd: prev.weekEnd,
      lastWeekWorkDays: 0,
      lastWeekHolidayWorkDays: 0,
      lastWeekApprovalStatus: "NONE",
      earnedDays: 0,
      usedOrPendingDays: 0,
      availableDays: 0,
      eligible: false,
      ineligibleReason: "주간 근태 승인 조직 구성원만 대체휴무를 신청할 수 있습니다.",
    };
  }

  const [approvalRes, logRes, usedRes] = await Promise.all([
    pool.query<{
      work_days: number;
      holiday_work_days: number;
      substitute_earned_days: string;
      status: string;
    }>(
      `SELECT work_days, holiday_work_days, substitute_earned_days::text, status
       FROM hr_sa_weekly_approvals
       WHERE employee_id = $1::int AND week_start = $2::text
       LIMIT 1`,
      [employeeId, prev.weekStart]
    ),
    pool.query<{
      work_date: string;
      clock_in_at: string | null;
      work_minutes: number;
      is_holiday_work: boolean;
    }>(
      `SELECT work_date, clock_in_at, COALESCE(work_minutes, 0) AS work_minutes, COALESCE(is_holiday_work, FALSE) AS is_holiday_work
       FROM hr_sa_attendance_logs
       WHERE employee_id = $1::int
         AND work_date >= $2::text
         AND work_date <= $3::text`,
      [employeeId, prev.weekStart, prev.weekEnd]
    ),
    pool.query<{
      start_date: string;
      end_date: string;
    }>(
      `SELECT start_date, end_date
       FROM hr_sa_requests
       WHERE employee_id = $1::int
         AND request_type = 'SUBSTITUTE_LEAVE'
         AND status IN ('APPROVED', 'PENDING')
         AND start_date > $2::text`,
      [employeeId, prev.weekEnd]
    ),
  ]);

  // 실제 출근 기록 기준 근로일수 집계
  const workedDates = new Set<string>();
  const holidayWorkedDates = new Set<string>();
  for (const log of logRes.rows) {
    const worked = Boolean(log.clock_in_at) || Number(log.work_minutes || 0) > 0;
    if (!worked) continue;
    workedDates.add(log.work_date);
    const dt = new Date(`${log.work_date}T00:00:00Z`);
    const dow = dt.getUTCDay();
    if (dow === 0 || dow === 6 || Boolean(log.is_holiday_work)) {
      holidayWorkedDates.add(log.work_date);
    }
  }

  const approvalRow = approvalRes.rows[0];
  const lastWeekApprovalStatus: "NONE" | HrApprovalStatus = approvalRow
    ? (String(approvalRow.status || "PENDING").toUpperCase() as HrApprovalStatus)
    : "NONE";

  const lastWeekWorkDays =
    approvalRow && lastWeekApprovalStatus === "APPROVED"
      ? Number(approvalRow.work_days || 0)
      : workedDates.size;
  const lastWeekHolidayWorkDays =
    approvalRow && lastWeekApprovalStatus === "APPROVED"
      ? Number(approvalRow.holiday_work_days || 0)
      : holidayWorkedDates.size;

  const earnedDays =
    lastWeekApprovalStatus === "REJECTED"
      ? 0
      : Math.max(0, lastWeekWorkDays - 5);

  let usedOrPendingDays = 0;
  for (const r of usedRes.rows) {
    usedOrPendingDays += countInclusiveCalendarDays(r.start_date, r.end_date);
  }

  const availableDays = Math.max(0, earnedDays - usedOrPendingDays);

  let eligible = false;
  let ineligibleReason = "";
  if (lastWeekApprovalStatus === "REJECTED") {
    ineligibleReason = `지난 1주(${prev.weekStart}~${prev.weekEnd}) 근태가 반려 상태입니다.`;
  } else if (lastWeekWorkDays <= 5) {
    ineligibleReason = `지난 1주(${prev.weekStart}~${prev.weekEnd}) 근로일 ${lastWeekWorkDays}일 (5일 초과 시 대체휴무 선택 가능)`;
  } else if (availableDays < 1) {
    ineligibleReason = `지난 1주 발생 대체휴무(${earnedDays}일)를 모두 사용 또는 신청 중입니다.`;
  } else {
    eligible = true;
  }

  return {
    isWeeklyApprovalDept: true,
    departmentName,
    lastWeekStart: prev.weekStart,
    lastWeekEnd: prev.weekEnd,
    lastWeekWorkDays,
    lastWeekHolidayWorkDays,
    lastWeekApprovalStatus,
    earnedDays,
    usedOrPendingDays,
    availableDays,
    eligible,
    ineligibleReason,
  };
}

/**
 * 주간 근태 승인 화면용 부서·주간별 구성원 집계 목록 생성
 */
export async function buildWeeklyApprovalRows(
  pool: Pool,
  weekStartInput: string,
  departmentIds: number[]
): Promise<{
  weekStart: string;
  weekEnd: string;
  rows: HrWeeklyApprovalRow[];
}> {
  const { weekStart, weekEnd, dates } = getKstWeekRange(weekStartInput);
  if (departmentIds.length === 0) {
    return { weekStart, weekEnd, rows: [] };
  }

  const [empRes, logsRes, approvalsRes, reqsRes] = await Promise.all([
    pool.query<{
      id: number;
      employee_no: string;
      name: string;
      company_id: number | null;
      company_name: string;
      department_id: number | null;
      department_name: string;
      position_name: string;
      duty_name: string;
    }>(
      `SELECT e.id,
              e.employee_no,
              e.name,
              e.company_id,
              COALESCE(c.name, '') AS company_name,
              e.department_id,
              COALESCE(d.name, '') AS department_name,
              COALESCE(e.position_name, '') AS position_name,
              COALESCE(e.duty_name, '') AS duty_name
       FROM hr_sa_employees e
       LEFT JOIN hr_sa_companies c ON c.id = e.company_id
       LEFT JOIN hr_sa_departments d ON d.id = e.department_id
       WHERE e.employment_status <> 'RESIGNED'
         AND e.department_id = ANY($1::int[])
       ORDER BY c.name ASC NULLS LAST, d.name ASC NULLS LAST, e.name ASC`,
      [departmentIds]
    ),
    pool.query<{
      employee_id: number;
      work_date: string;
      clock_in_at: string | null;
      clock_out_at: string | null;
      early_leave_at: string | null;
      work_minutes: number;
      is_holiday_work: boolean;
      verify_status: string;
    }>(
      `SELECT l.employee_id,
              l.work_date,
              l.clock_in_at,
              l.clock_out_at,
              l.early_leave_at,
              COALESCE(l.work_minutes, 0) AS work_minutes,
              COALESCE(l.is_holiday_work, FALSE) AS is_holiday_work,
              COALESCE(l.verify_status, 'VERIFIED') AS verify_status
       FROM hr_sa_attendance_logs l
       INNER JOIN hr_sa_employees e ON e.id = l.employee_id
       WHERE e.employment_status <> 'RESIGNED'
         AND e.department_id = ANY($1::int[])
         AND l.work_date >= $2::text
         AND l.work_date <= $3::text`,
      [departmentIds, weekStart, weekEnd]
    ),
    pool.query<{
      id: number;
      employee_id: number;
      status: string;
      approved_by_name: string;
      approved_at: string | null;
      note: string;
    }>(
      `SELECT a.id, a.employee_id, a.status, a.approved_by_name, a.approved_at, a.note
       FROM hr_sa_weekly_approvals a
       INNER JOIN hr_sa_employees e ON e.id = a.employee_id
       WHERE e.employment_status <> 'RESIGNED'
         AND e.department_id = ANY($1::int[])
         AND a.week_start = $2::text`,
      [departmentIds, weekStart]
    ),
    pool.query<{
      employee_id: number;
      request_type: string;
      start_date: string;
      end_date: string;
      status: string;
    }>(
      `SELECT r.employee_id, r.request_type, r.start_date, r.end_date, r.status
       FROM hr_sa_requests r
       INNER JOIN hr_sa_employees e ON e.id = r.employee_id
       WHERE e.employment_status <> 'RESIGNED'
         AND e.department_id = ANY($1::int[])
         AND r.request_type IN ('ANNUAL', 'HALF_AM', 'HALF_PM', 'SUBSTITUTE_LEAVE')
         AND r.status IN ('APPROVED', 'PENDING')
         AND r.start_date <= $3::text
         AND r.end_date >= $2::text`,
      [departmentIds, weekStart, weekEnd]
    ),
  ]);

  if (empRes.rows.length === 0) {
    return { weekStart, weekEnd, rows: [] };
  }

  const logMap = new Map<string, (typeof logsRes.rows)[number]>();
  for (const log of logsRes.rows) {
    logMap.set(`${log.employee_id}:${log.work_date}`, log);
  }
  const approvalMap = new Map<number, (typeof approvalsRes.rows)[number]>();
  for (const a of approvalsRes.rows) {
    approvalMap.set(Number(a.employee_id), a);
  }
  const reqsByEmp = new Map<number, (typeof reqsRes.rows)>();
  for (const rq of reqsRes.rows) {
    const eid = Number(rq.employee_id);
    const list = reqsByEmp.get(eid) ?? [];
    list.push(rq);
    reqsByEmp.set(eid, list);
  }

  const rows: HrWeeklyApprovalRow[] = empRes.rows.map((emp) => {
    const empId = Number(emp.id);
    let workDays = 0;
    let holidayWorkDays = 0;
    let totalWorkMinutes = 0;

    const empReqs = reqsByEmp.get(empId) ?? [];

    const dailyLogs: HrWeeklyApprovalDailyItem[] = dates.map((ymd) => {
      const dt = new Date(`${ymd}T00:00:00Z`);
      const dow = dt.getUTCDay();
      const isWeekend = dow === 0 || dow === 6;
      const log = logMap.get(`${empId}:${ymd}`);
      const worked = Boolean(log && (log.clock_in_at || Number(log.work_minutes || 0) > 0));
      if (worked) {
        workDays += 1;
        if (isWeekend || Boolean(log?.is_holiday_work)) {
          holidayWorkDays += 1;
        }
        totalWorkMinutes += Number(log?.work_minutes || 0);
      }

      const matchedReqs = empReqs.filter(
        (rq) => rq.start_date <= ymd && ymd <= rq.end_date
      );
      matchedReqs.sort((a, b) => {
        const stA = String(a.status || "").toUpperCase() === "APPROVED" ? 0 : 1;
        const stB = String(b.status || "").toUpperCase() === "APPROVED" ? 0 : 1;
        return stA - stB;
      });
      const topReq = matchedReqs[0];
      const dayOffType: HrWeeklyDayOffType = topReq
        ? (String(topReq.request_type || "NONE").toUpperCase() as HrWeeklyDayOffType)
        : "NONE";
      const dayOffStatus: "" | HrApprovalStatus = topReq
        ? (String(topReq.status || "PENDING").toUpperCase() as HrApprovalStatus)
        : "";

      return {
        workDate: ymd,
        dowLabel: KOR_DOW[dow],
        isWeekend,
        worked,
        clockInHm: log?.clock_in_at ? formatKstTimeHm(log.clock_in_at) : "-",
        clockOutHm: log?.clock_out_at
          ? formatKstTimeHm(log.clock_out_at)
          : log?.early_leave_at
          ? formatKstTimeHm(log.early_leave_at)
          : "-",
        workMinutes: Number(log?.work_minutes || 0),
        verifyStatus: String(log?.verify_status || ""),
        dayOffType,
        dayOffStatus,
      };
    });

    const appr = approvalMap.get(empId);
    const status: HrApprovalStatus = appr
      ? (String(appr.status || "PENDING").toUpperCase() as HrApprovalStatus)
      : "PENDING";

    return {
      employeeId: empId,
      employeeNo: emp.employee_no,
      employeeName: emp.name,
      companyId: emp.company_id !== null ? Number(emp.company_id) : null,
      companyName: emp.company_name,
      departmentId: emp.department_id !== null ? Number(emp.department_id) : null,
      departmentName: emp.department_name,
      positionName: emp.position_name,
      dutyName: emp.duty_name,
      weekStart,
      weekEnd,
      workDays,
      holidayWorkDays,
      totalWorkMinutes,
      substituteEarnedDays: Math.max(0, workDays - 5),
      dailyLogs,
      approvalId: appr ? Number(appr.id) : null,
      status,
      approvedByName: String(appr?.approved_by_name || ""),
      approvedAt: appr?.approved_at ? new Date(appr.approved_at).toISOString() : null,
      note: String(appr?.note || ""),
    };
  });

  return { weekStart, weekEnd, rows };
}

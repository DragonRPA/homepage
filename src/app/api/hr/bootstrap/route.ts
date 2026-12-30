import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import {
  extractHrRequestClientIp,
  getHrSessionFromRequest,
} from "@/lib/hrStandaloneSession";
import {
  calculateWorkMinutes,
  getKstCurrentYm,
  getKstTodayYmd,
  resolveEffectiveWorkRule,
} from "@/lib/hrStandaloneDomain";
import { computeSubstituteLeaveStatus } from "@/lib/hrWeeklyApprovalService";
import {
  HR_PERMISSION_MENU_ITEMS,
  type HrApprovalRequest,
  type HrApprovalStatus,
  type HrAttendanceRecord,
  type HrBoardCategory,
  type HrBoardPost,
  type HrBoardReaderItem,
  type HrBootstrapPayload,
  type HrCertificateIssue,
  type HrCertificateType,
  type HrCompany,
  type HrCompanyType,
  type HrContractDoc,
  type HrContractStatus,
  type HrContractTemplate,
  type HrDepartment,
  type HrDeptAttendanceMode,
  type HrDeviceMatchStatus,
  type HrEmployeeCard,
  type HrEmployeeDocReviewStatus,
  type HrEmployeeDocType,
  type HrEmployeeDocument,
  type HrEmployeePublic,
  type HrEmploymentPolicy,
  type HrEmploymentStatus,
  type HrEmploymentType,
  type HrLeavePlanEntry,
  type HrLeavePlanReviewStatus,
  type HrLeavePromotionRecord,
  type HrLeavePromotionStatus,
  type HrMeetingRoom,
  type HrMenuPermissionGrant,
  type HrOvertimeStatus,
  type HrPayrollItem,
  type HrPayrollStatus,
  type HrPermissionGroup,
  type HrPermissionMenuKey,
  type HrPunchAttemptLog,
  type HrPunchType,
  type HrRequestCategory,
  type HrRequestType,
  type HrRoleCode,
  type HrRoomBooking,
  type HrRuleSource,
  type HrScheduleType,
  type HrSessionUser,
  type HrVerifyMethod,
  type HrVerifyStatus,
  type HrWageType,
  type HrWorkLocation,
  type HrWorkSchedule,
} from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

function computeWeekRangeKst(todayYmd: string): { weekStart: string; weekEnd: string } {
  const base = new Date(`${todayYmd}T00:00:00Z`);
  const dow = base.getUTCDay();
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const mon = new Date(base);
  mon.setUTCDate(base.getUTCDate() + diffToMonday);
  const sun = new Date(mon);
  sun.setUTCDate(mon.getUTCDate() + 6);
  return {
    weekStart: mon.toISOString().slice(0, 10),
    weekEnd: sun.toISOString().slice(0, 10),
  };
}

function toIsoOrNull(val: unknown): string | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(String(val));
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

function toIsoStringRequired(val: unknown): string {
  return toIsoOrNull(val) ?? new Date().toISOString();
}

function mapAttendanceRow(row: Record<string, unknown>): HrAttendanceRecord {
  return {
    id: Number(row.id),
    employeeId: Number(row.employee_id),
    employeeNo: String(row.employee_no || ""),
    employeeName: String(row.employee_name || ""),
    departmentName: String(row.department_name || "미배정"),
    positionName: String(row.position_name || ""),
    employmentType: String(row.employment_type || "REGULAR").toUpperCase() as HrEmploymentType,
    wageType: String(row.wage_type || "MONTHLY").toUpperCase() as HrWageType,
    workDate: String(row.work_date || ""),
    scheduleName: String(row.schedule_name || "기본 고정근무"),
    scheduledStart: String(row.scheduled_start || "09:00"),
    scheduledEnd: String(row.scheduled_end || "18:00"),
    scheduledMinutes: Number(row.scheduled_minutes || 480),
    ruleSource: String(row.rule_source || "SCHEDULE").toUpperCase() as HrRuleSource,
    clockInAt: toIsoOrNull(row.clock_in_at),
    earlyLeaveAt: toIsoOrNull(row.early_leave_at),
    clockOutAt: toIsoOrNull(row.clock_out_at),
    lastPunchType: row.last_punch_type
      ? (String(row.last_punch_type) as HrPunchType)
      : null,
    workMinutes: Number(row.work_minutes || 0),
    overtimeMinutes: Number(row.overtime_minutes || 0),
    nightMinutes: Number(row.night_minutes || 0),
    isHolidayWork: Boolean(row.is_holiday_work),
    overtimeStatus: String(row.overtime_status || "NONE").toUpperCase() as HrOvertimeStatus,
    approvedOvertimeMinutes: Number(row.approved_overtime_minutes || 0),
    approvedNightMinutes: Number(row.approved_night_minutes || 0),
    overtimeDecidedBy: String(row.overtime_decided_by || ""),
    overtimeDecidedAt: toIsoOrNull(row.overtime_decided_at),
    overtimeDecisionNote: String(row.overtime_decision_note || ""),
    clockInLat:
      row.clock_in_lat !== null && row.clock_in_lat !== undefined
        ? Number(row.clock_in_lat)
        : null,
    clockInLng:
      row.clock_in_lng !== null && row.clock_in_lng !== undefined
        ? Number(row.clock_in_lng)
        : null,
    distanceMeters:
      row.distance_meters !== null && row.distance_meters !== undefined
        ? Number(row.distance_meters)
        : null,
    clientIp: String(row.client_ip || ""),
    locationName: String(row.location_name || ""),
    verifyStatus: (String(row.verify_status || "VERIFIED") as HrVerifyStatus),
    verifyMethod: (String(row.verify_method || "WIFI_IP") as HrVerifyMethod),
    outOfRangeReason: String(row.out_of_range_reason || ""),
    earlyLeaveReason: String(row.early_leave_reason || ""),
    verifiedByName: String(row.verified_by_name || ""),
    verifiedAt: toIsoOrNull(row.verified_at),
    note: String(row.note || ""),
    deviceUid: String(row.device_uid || ""),
    deviceLabel: String(row.device_label || ""),
    deviceMatchStatus: String(
      row.device_match_status || "UNREGISTERED"
    ).toUpperCase() as HrDeviceMatchStatus,
  };
}

export async function GET(req: Request) {
  try {
    await ensureHrStandaloneSchema();

    const session = await getHrSessionFromRequest(req);
    if (!session) {
      return NextResponse.json(
        { success: false, error: "로그인이 필요합니다." },
        { status: 401 }
      );
    }

    const url = new URL(req.url);
    const rawYm = url.searchParams.get("ym") || "";
    const rawDate = url.searchParams.get("date") || "";
    const rawStartDate = url.searchParams.get("startDate") || "";
    const rawEndDate = url.searchParams.get("endDate") || "";

    const todayYmd = getKstTodayYmd();
    const yearMonth = /^\d{4}-\d{2}$/.test(rawYm) ? rawYm : getKstCurrentYm();
    const selectedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayYmd;
    const hasExplicitRange =
      /^\d{4}-\d{2}-\d{2}$/.test(rawStartDate) &&
      /^\d{4}-\d{2}-\d{2}$/.test(rawEndDate);
    const rangeStart = hasExplicitRange
      ? rawStartDate <= rawEndDate
        ? rawStartDate
        : rawEndDate
      : "";
    const rangeEnd = hasExplicitRange
      ? rawStartDate <= rawEndDate
        ? rawEndDate
        : rawStartDate
      : "";
    const currentYear = todayYmd.slice(0, 4);
    const { weekStart, weekEnd } = computeWeekRangeKst(todayYmd);
    const clientIp = extractHrRequestClientIp(req);

    const pool = getErpPool();

    const [
      compRes,
      permGroupRes,
      permMenuRes,
      bioCredRes,
      deptRes,
      policyRes,
      schRes,
      locRes,
      empRes,
      leaveUsageRes,
      todayAttRes,
      todayReqRes,
    ] = await Promise.all([
      pool.query(
        `SELECT * FROM hr_sa_companies ORDER BY sort_order ASC, id ASC`
      ),
      pool.query(
        `SELECT * FROM hr_sa_permission_groups ORDER BY sort_order ASC, id ASC`
      ),
      pool.query(
        `SELECT * FROM hr_sa_permission_group_menus ORDER BY group_id ASC, id ASC`
      ),
      pool.query<{ employee_id: number; device_label: string }>(
        `SELECT employee_id, device_label FROM hr_sa_webauthn_credentials`
      ),
      pool.query(
        `SELECT d.*, COALESCE(l.name, '') AS leader_name
         FROM hr_sa_departments d
         LEFT JOIN hr_sa_employees l ON l.id = d.leader_employee_id
         ORDER BY d.sort_order ASC, d.id ASC`
      ),
      pool.query(`SELECT * FROM hr_sa_employment_policies ORDER BY id ASC`),
      pool.query(
        `SELECT * FROM hr_sa_work_schedules ORDER BY is_default DESC, id ASC`
      ),
      pool.query(`SELECT * FROM hr_sa_work_locations ORDER BY id ASC`),
      pool.query(
        `SELECT
           e.*,
           COALESCE(d.name, '미배정') AS department_name,
           d.work_location_id AS dept_work_location_id,
           COALESCE(s.name, '표준 고정근무 (09:00~18:00)') AS schedule_name,
           COALESCE(s.start_time, '09:00') AS scheduled_start,
           COALESCE(s.end_time, '18:00') AS scheduled_end,
           COALESCE(s.break_minutes, 60) AS schedule_break_minutes
         FROM hr_sa_employees e
         LEFT JOIN hr_sa_departments d ON d.id = e.department_id
         LEFT JOIN hr_sa_work_schedules s ON s.id = e.schedule_id
         ORDER BY e.id ASC`
      ),
      pool.query<{ employee_id: number; used_days: string }>(
        `SELECT employee_id, COALESCE(SUM(deduct_days), 0)::text AS used_days
         FROM hr_sa_requests
         WHERE status = 'APPROVED'
           AND deduct_days > 0
           AND start_date >= $1
           AND start_date <= $2
         GROUP BY employee_id`,
        [`${currentYear}-01-01`, `${currentYear}-12-31`]
      ),
      pool.query(
        `SELECT
           a.*,
           e.employee_no,
           e.name AS employee_name,
           e.position_name,
           e.employment_type,
           e.wage_type,
           COALESCE(d.name, '미배정') AS department_name
         FROM hr_sa_attendance_logs a
         JOIN hr_sa_employees e ON e.id = a.employee_id
         LEFT JOIN hr_sa_departments d ON d.id = e.department_id
         WHERE a.work_date = $1`,
        [todayYmd]
      ),
      pool.query<{ employee_id: number; request_type: string }>(
        `SELECT employee_id, request_type
         FROM hr_sa_requests
         WHERE status = 'APPROVED'
           AND start_date <= $1
           AND end_date >= $1
         ORDER BY id DESC`,
        [todayYmd]
      ),
    ]);

    const meRaw = empRes.rows.find(
      (r) => Number(r.id) === Number(session.uid) && r.employment_status !== "RESIGNED"
    );
    if (!meRaw) {
      return NextResponse.json(
        { success: false, error: "유효하지 않은 사용자 세션입니다." },
        { status: 401 }
      );
    }

    const meId = Number(meRaw.id);
    const meRole = String(meRaw.role_code || "EMPLOYEE").toUpperCase() as HrRoleCode;
    const isManagerOrAdmin = meRole === "ADMIN" || meRole === "MANAGER";
    const meBreakMinutes = Number(meRaw.schedule_break_minutes || 60);

    // 전자결재함 권한별 조회 스코프:
    // 1) 총괄관리자(ADMIN/SYS_ADMIN) · 인사관리자(HR_MANAGER/인사 직책): 본사 및 자회사 전체
    // 2) 부서장(조직 결재자 또는 일반 MANAGER): 본인 조직(부서) + 본인 상신 + 본인 결재 지정 건
    // 3) 기안자(일반 임직원): 본인 상신(+ 타부서 특정인 결재 지정 건)
    const myPermGroupRow =
      meRaw.permission_group_id !== null && meRaw.permission_group_id !== undefined
        ? permGroupRes.rows.find(
            (g) => Number(g.id) === Number(meRaw.permission_group_id)
          )
        : null;
    const myPermGroupCode = String(myPermGroupRow?.code || "").toUpperCase();
    const myDutyName = String(meRaw.duty_name || "");
    const isAllCompanyApprovalsReader =
      meRole === "ADMIN" ||
      myPermGroupCode === "SYS_ADMIN" ||
      myPermGroupCode === "HR_MANAGER" ||
      myDutyName.includes("인사");

    const ledDeptIds = deptRes.rows
      .filter(
        (d) =>
          d.leader_employee_id !== null && Number(d.leader_employee_id) === meId
      )
      .map((d) => Number(d.id));
    if (
      meRole === "MANAGER" &&
      meRaw.department_id !== null &&
      meRaw.department_id !== undefined
    ) {
      const myDeptId = Number(meRaw.department_id);
      if (!ledDeptIds.includes(myDeptId)) ledDeptIds.push(myDeptId);
    }
    const isDeptLeaderForApprovals =
      !isAllCompanyApprovalsReader && ledDeptIds.length > 0;

    const [
      myWeekAttRes,
      attLogsRes,
      requestsRes,
      postsRes,
      readsRes,
      templatesRes,
      contractsRes,
      empDocsRes,
      certsRes,
      payrollsRes,
      roomsRes,
      roomBookingsRes,
    ] = await Promise.all([
      pool.query(
        `SELECT work_date, clock_in_at, clock_out_at, work_minutes
         FROM hr_sa_attendance_logs
         WHERE employee_id = $1 AND work_date >= $2 AND work_date <= $3`,
        [meId, weekStart, weekEnd]
      ),
      isManagerOrAdmin
        ? hasExplicitRange
          ? pool.query(
              `SELECT
                 a.*,
                 e.employee_no,
                 e.name AS employee_name,
                 e.position_name,
                 e.employment_type,
                 e.wage_type,
                 COALESCE(d.name, '미배정') AS department_name
               FROM hr_sa_attendance_logs a
               JOIN hr_sa_employees e ON e.id = a.employee_id
               LEFT JOIN hr_sa_departments d ON d.id = e.department_id
               WHERE a.work_date >= $1 AND a.work_date <= $2
               ORDER BY a.work_date DESC, a.clock_in_at DESC NULLS LAST, a.id DESC`,
              [rangeStart, rangeEnd]
            )
          : pool.query(
              `SELECT
                 a.*,
                 e.employee_no,
                 e.name AS employee_name,
                 e.position_name,
                 e.employment_type,
                 e.wage_type,
                 COALESCE(d.name, '미배정') AS department_name
               FROM hr_sa_attendance_logs a
               JOIN hr_sa_employees e ON e.id = a.employee_id
               LEFT JOIN hr_sa_departments d ON d.id = e.department_id
               WHERE (a.work_date LIKE $1 OR a.work_date = $2)
               ORDER BY a.work_date DESC, a.clock_in_at DESC NULLS LAST, a.id DESC`,
              [`${yearMonth}%`, selectedDate]
            )
        : hasExplicitRange
        ? pool.query(
            `SELECT
               a.*,
               e.employee_no,
               e.name AS employee_name,
               e.position_name,
               e.employment_type,
               e.wage_type,
               COALESCE(d.name, '미배정') AS department_name
             FROM hr_sa_attendance_logs a
             JOIN hr_sa_employees e ON e.id = a.employee_id
             LEFT JOIN hr_sa_departments d ON d.id = e.department_id
             WHERE a.employee_id = $3
               AND a.work_date >= $1 AND a.work_date <= $2
             ORDER BY a.work_date DESC, a.clock_in_at DESC NULLS LAST, a.id DESC`,
            [rangeStart, rangeEnd, meId]
          )
        : pool.query(
            `SELECT
               a.*,
               e.employee_no,
               e.name AS employee_name,
               e.position_name,
               e.employment_type,
               e.wage_type,
               COALESCE(d.name, '미배정') AS department_name
             FROM hr_sa_attendance_logs a
             JOIN hr_sa_employees e ON e.id = a.employee_id
             LEFT JOIN hr_sa_departments d ON d.id = e.department_id
             WHERE a.employee_id = $3
               AND (a.work_date LIKE $1 OR a.work_date = $2)
             ORDER BY a.work_date DESC, a.clock_in_at DESC NULLS LAST, a.id DESC`,
            [`${yearMonth}%`, selectedDate, meId]
          ),
      isAllCompanyApprovalsReader
        ? pool.query(
            `SELECT
               r.*,
               e.employee_no,
               e.name AS employee_name,
               e.company_id,
               COALESCE(c.name, '') AS company_name,
               e.position_name,
               COALESCE(d.name, '미배정') AS department_name
             FROM hr_sa_requests r
             JOIN hr_sa_employees e ON e.id = r.employee_id
             LEFT JOIN hr_sa_companies c ON c.id = e.company_id
             LEFT JOIN hr_sa_departments d ON d.id = e.department_id
             ORDER BY CASE WHEN r.status = 'PENDING' THEN 0 ELSE 1 END, r.created_at DESC, r.id DESC`
          )
        : isDeptLeaderForApprovals
        ? pool.query(
            `SELECT
               r.*,
               e.employee_no,
               e.name AS employee_name,
               e.company_id,
               COALESCE(c.name, '') AS company_name,
               e.position_name,
               COALESCE(d.name, '미배정') AS department_name
             FROM hr_sa_requests r
             JOIN hr_sa_employees e ON e.id = r.employee_id
             LEFT JOIN hr_sa_companies c ON c.id = e.company_id
             LEFT JOIN hr_sa_departments d ON d.id = e.department_id
             WHERE e.department_id = ANY($1::int[])
                OR r.employee_id = $2::int
                OR r.approver_id = $2::int
             ORDER BY CASE WHEN r.status = 'PENDING' THEN 0 ELSE 1 END, r.created_at DESC, r.id DESC`,
            [ledDeptIds, meId]
          )
        : pool.query(
            `SELECT
               r.*,
               e.employee_no,
               e.name AS employee_name,
               e.company_id,
               COALESCE(c.name, '') AS company_name,
               e.position_name,
               COALESCE(d.name, '미배정') AS department_name
             FROM hr_sa_requests r
             JOIN hr_sa_employees e ON e.id = r.employee_id
             LEFT JOIN hr_sa_companies c ON c.id = e.company_id
             LEFT JOIN hr_sa_departments d ON d.id = e.department_id
             WHERE r.employee_id = $1::int OR r.approver_id = $1::int
             ORDER BY CASE WHEN r.status = 'PENDING' THEN 0 ELSE 1 END, r.created_at DESC, r.id DESC`,
            [meId]
          ),
      pool.query(
        `SELECT
           p.*,
           e.name AS author_name,
           COALESCE(d.name, '미배정') AS department_name
         FROM hr_sa_board_posts p
         JOIN hr_sa_employees e ON e.id = p.author_id
         LEFT JOIN hr_sa_departments d ON d.id = e.department_id
         ORDER BY p.is_pinned DESC, p.created_at DESC, p.id DESC`
      ),
      pool.query(
        `SELECT
           r.post_id,
           r.employee_id,
           r.read_at,
           e.name AS employee_name,
           COALESCE(d.name, '미배정') AS department_name
         FROM hr_sa_board_reads r
         JOIN hr_sa_employees e ON e.id = r.employee_id
         LEFT JOIN hr_sa_departments d ON d.id = e.department_id
         ORDER BY r.read_at ASC`
      ),
      pool.query(`SELECT * FROM hr_sa_contract_templates ORDER BY id DESC`),
      isManagerOrAdmin
        ? pool.query(
            `SELECT
               c.*,
               e.employee_no,
               e.name AS employee_name,
               COALESCE(d.name, '미배정') AS department_name
             FROM hr_sa_contracts c
             JOIN hr_sa_employees e ON e.id = c.employee_id
             LEFT JOIN hr_sa_departments d ON d.id = e.department_id
             ORDER BY c.id DESC`
          )
        : pool.query(
            `SELECT
               c.*,
               e.employee_no,
               e.name AS employee_name,
               COALESCE(d.name, '미배정') AS department_name
             FROM hr_sa_contracts c
             JOIN hr_sa_employees e ON e.id = c.employee_id
             LEFT JOIN hr_sa_departments d ON d.id = e.department_id
             WHERE c.employee_id = $1
             ORDER BY c.id DESC`,
            [meId]
          ),
      isManagerOrAdmin
        ? pool.query(
            `SELECT
               doc.*,
               e.employee_no,
               e.name AS employee_name,
               COALESCE(d.name, '미배정') AS department_name,
               COALESCE(co.name, '') AS company_name
             FROM hr_sa_employee_documents doc
             JOIN hr_sa_employees e ON e.id = doc.employee_id
             LEFT JOIN hr_sa_departments d ON d.id = e.department_id
             LEFT JOIN hr_sa_companies co ON co.id = e.company_id
             ORDER BY doc.uploaded_at DESC, doc.id DESC`
          )
        : pool.query(
            `SELECT
               doc.*,
               e.employee_no,
               e.name AS employee_name,
               COALESCE(d.name, '미배정') AS department_name,
               COALESCE(co.name, '') AS company_name
             FROM hr_sa_employee_documents doc
             JOIN hr_sa_employees e ON e.id = doc.employee_id
             LEFT JOIN hr_sa_departments d ON d.id = e.department_id
             LEFT JOIN hr_sa_companies co ON co.id = e.company_id
             WHERE doc.employee_id = $1
             ORDER BY doc.uploaded_at DESC, doc.id DESC`,
            [meId]
          ),
      isManagerOrAdmin
        ? pool.query(
            `SELECT
               c.*,
               e.employee_no,
               e.name AS employee_name,
               e.position_name,
               e.hire_date,
               e.resign_date,
               COALESCE(d.name, '미배정') AS department_name
             FROM hr_sa_certificates c
             JOIN hr_sa_employees e ON e.id = c.employee_id
             LEFT JOIN hr_sa_departments d ON d.id = e.department_id
             ORDER BY c.issued_at DESC, c.id DESC`
          )
        : pool.query(
            `SELECT
               c.*,
               e.employee_no,
               e.name AS employee_name,
               e.position_name,
               e.hire_date,
               e.resign_date,
               COALESCE(d.name, '미배정') AS department_name
             FROM hr_sa_certificates c
             JOIN hr_sa_employees e ON e.id = c.employee_id
             LEFT JOIN hr_sa_departments d ON d.id = e.department_id
             WHERE c.employee_id = $1
             ORDER BY c.issued_at DESC, c.id DESC`,
            [meId]
          ),
      isManagerOrAdmin
        ? pool.query(
            `SELECT
               p.*,
               e.employee_no,
               e.name AS employee_name,
               e.position_name,
               e.employment_type,
               e.wage_type,
               COALESCE(d.name, '미배정') AS department_name
             FROM hr_sa_payrolls p
             JOIN hr_sa_employees e ON e.id = p.employee_id
             LEFT JOIN hr_sa_departments d ON d.id = e.department_id
             WHERE p.year_month = $1
             ORDER BY e.id ASC`,
            [yearMonth]
          )
        : pool.query(
            `SELECT
               p.*,
               e.employee_no,
               e.name AS employee_name,
               e.position_name,
               e.employment_type,
               e.wage_type,
               COALESCE(d.name, '미배정') AS department_name
             FROM hr_sa_payrolls p
             JOIN hr_sa_employees e ON e.id = p.employee_id
             LEFT JOIN hr_sa_departments d ON d.id = e.department_id
             WHERE p.employee_id = $1 AND p.year_month = $2
             ORDER BY p.year_month DESC, p.id DESC`,
            [meId, yearMonth]
          ),
      pool.query(`SELECT * FROM hr_sa_meeting_rooms ORDER BY id ASC`),
      pool.query(
        `SELECT
           b.*,
           r.name AS room_name,
           e.name AS employee_name,
           COALESCE(d.name, '미배정') AS department_name
         FROM hr_sa_room_bookings b
         JOIN hr_sa_meeting_rooms r ON r.id = b.room_id
         JOIN hr_sa_employees e ON e.id = b.employee_id
         LEFT JOIN hr_sa_departments d ON d.id = e.department_id
         WHERE b.booking_date LIKE $1
            OR b.booking_date = $2
            OR b.booking_date >= $3
         ORDER BY b.booking_date ASC, b.start_time ASC, b.id ASC`,
        [`${yearMonth}%`, selectedDate, todayYmd]
      ),
    ]);

    const punchAttemptRes = isManagerOrAdmin
      ? await pool.query(
          `SELECT
             l.*,
             e.employee_no,
             e.name AS employee_name,
             COALESCE(d.name, '미배정') AS department_name
           FROM hr_sa_punch_attempt_logs l
           JOIN hr_sa_employees e ON e.id = l.employee_id
           LEFT JOIN hr_sa_departments d ON d.id = e.department_id
           ORDER BY l.created_at DESC, l.id DESC
           LIMIT 200`
        )
      : { rows: [] as Record<string, unknown>[] };

    const leavePromoRes = isManagerOrAdmin
      ? await pool.query(
          `SELECT p.*,
                  e.employee_no,
                  e.name AS employee_name,
                  e.company_id,
                  COALESCE(c.name, '') AS company_name,
                  COALESCE(d.name, '미배정') AS department_name,
                  e.position_name
           FROM hr_sa_leave_promotions p
           JOIN hr_sa_employees e ON e.id = p.employee_id
           LEFT JOIN hr_sa_companies c ON c.id = e.company_id
           LEFT JOIN hr_sa_departments d ON d.id = e.department_id
           ORDER BY p.promo_year DESC, p.quarter DESC, e.id ASC`
        )
      : await pool.query(
          `SELECT p.*,
                  e.employee_no,
                  e.name AS employee_name,
                  e.company_id,
                  COALESCE(c.name, '') AS company_name,
                  COALESCE(d.name, '미배정') AS department_name,
                  e.position_name
           FROM hr_sa_leave_promotions p
           JOIN hr_sa_employees e ON e.id = p.employee_id
           LEFT JOIN hr_sa_companies c ON c.id = e.company_id
           LEFT JOIN hr_sa_departments d ON d.id = e.department_id
           WHERE p.employee_id = $1
           ORDER BY p.promo_year DESC, p.quarter DESC`,
          [meId]
        );

    const usedLeaveMap = new Map<number, number>();
    for (const r of leaveUsageRes.rows) {
      usedLeaveMap.set(Number(r.employee_id), Number(r.used_days || 0));
    }

    const todayAttByEmpId = new Map<number, HrAttendanceRecord>();
    for (const r of todayAttRes.rows) {
      const mapped = mapAttendanceRow(r);
      todayAttByEmpId.set(mapped.employeeId, mapped);
    }

    const todayReqStatusByEmpId = new Map<number, string>();
    const reqStatusLabelMap: Partial<Record<HrRequestType, string>> = {
      ANNUAL: "연차",
      HALF_AM: "오전반차",
      HALF_PM: "오후반차",
      FIELD_WORK: "외근",
      REMOTE_WORK: "재택근무",
    };
    for (const r of todayReqRes.rows) {
      const empId = Number(r.employee_id);
      if (todayReqStatusByEmpId.has(empId)) continue;
      const label = reqStatusLabelMap[r.request_type as HrRequestType];
      if (label) {
        todayReqStatusByEmpId.set(empId, label);
      }
    }

    const resolveTodayStatus = (empId: number): string => {
      const att = todayAttByEmpId.get(empId);
      if (att) {
        if (att.clockOutAt || att.earlyLeaveAt || att.lastPunchType === "CLOCK_OUT") return "퇴근";
        if (att.clockInAt) return "출근중";
      }
      const reqLabel = todayReqStatusByEmpId.get(empId);
      if (reqLabel) return reqLabel;
      return "미출근";
    };

    const bioDeviceByEmpId = new Map<number, string>();
    for (const b of bioCredRes.rows) {
      bioDeviceByEmpId.set(Number(b.employee_id), String(b.device_label || "등록 단말"));
    }

    const compNameById = new Map<number, string>();
    for (const c of compRes.rows) {
      compNameById.set(Number(c.id), String(c.name || ""));
    }
    const compLocCountMap = new Map<number, number>();
    for (const l of locRes.rows) {
      if (l.company_id !== null && l.company_id !== undefined) {
        const cId = Number(l.company_id);
        compLocCountMap.set(cId, (compLocCountMap.get(cId) || 0) + 1);
      }
    }
    const compEmpCountMap = new Map<number, number>();
    const permEmpCountMap = new Map<number, number>();

    const deptMemberCountMap = new Map<number, number>();
    const schAssignedCountMap = new Map<number, number>();
    let activeTargetCount = 0;

    for (const r of empRes.rows) {
      const status = String(r.employment_status || "ACTIVE") as HrEmploymentStatus;
      if (status === "ACTIVE") {
        activeTargetCount += 1;
      }
      if (status !== "RESIGNED") {
        if (r.company_id !== null && r.company_id !== undefined) {
          const cId = Number(r.company_id);
          compEmpCountMap.set(cId, (compEmpCountMap.get(cId) || 0) + 1);
        }
        if (r.permission_group_id !== null && r.permission_group_id !== undefined) {
          const gId = Number(r.permission_group_id);
          permEmpCountMap.set(gId, (permEmpCountMap.get(gId) || 0) + 1);
        }
        if (r.department_id !== null) {
          const dId = Number(r.department_id);
          deptMemberCountMap.set(dId, (deptMemberCountMap.get(dId) || 0) + 1);
        }
        if (r.schedule_id !== null) {
          const sId = Number(r.schedule_id);
          schAssignedCountMap.set(sId, (schAssignedCountMap.get(sId) || 0) + 1);
        }
      }
    }

    const permMenuMapByGroup = new Map<
      number,
      Record<HrPermissionMenuKey, HrMenuPermissionGrant>
    >();
    const makeEmptyPermMap = (): Record<
      HrPermissionMenuKey,
      HrMenuPermissionGrant
    > => {
      const obj = {} as Record<HrPermissionMenuKey, HrMenuPermissionGrant>;
      for (const item of HR_PERMISSION_MENU_ITEMS) {
        obj[item.key] = { canView: false, canEdit: false };
      }
      return obj;
    };
    for (const g of permGroupRes.rows) {
      permMenuMapByGroup.set(Number(g.id), makeEmptyPermMap());
    }
    for (const pm of permMenuRes.rows) {
      const gId = Number(pm.group_id);
      const map = permMenuMapByGroup.get(gId);
      const mk = String(pm.menu_key || "") as HrPermissionMenuKey;
      if (map && mk in map) {
        map[mk] = {
          canView: Boolean(pm.can_view),
          canEdit: Boolean(pm.can_view) && Boolean(pm.can_edit),
        };
      }
    }
    const permGroupNameById = new Map<number, string>();
    const permissionGroups: HrPermissionGroup[] = permGroupRes.rows.map((g) => {
      const id = Number(g.id);
      const name = String(g.name || "");
      permGroupNameById.set(id, name);
      return {
        id,
        code: String(g.code || ""),
        name,
        description: String(g.description || ""),
        isSystem: Boolean(g.is_system),
        isActive: Boolean(g.is_active),
        sortOrder: Number(g.sort_order || 10),
        memberCount: permEmpCountMap.get(id) || 0,
        menuPermissions: permMenuMapByGroup.get(id) || makeEmptyPermMap(),
      };
    });

    const myPermGroupId =
      meRaw.permission_group_id !== null && meRaw.permission_group_id !== undefined
        ? Number(meRaw.permission_group_id)
        : null;
    const myMenuPermissions: Record<HrPermissionMenuKey, HrMenuPermissionGrant> =
      myPermGroupId && permMenuMapByGroup.has(myPermGroupId)
        ? { ...permMenuMapByGroup.get(myPermGroupId)! }
        : makeEmptyPermMap();
    if (meRole === "ADMIN") {
      myMenuPermissions.PERMISSION_ADMIN = { canView: true, canEdit: true };
    }

    const companies: HrCompany[] = compRes.rows.map((r) => {
      const id = Number(r.id);
      return {
        id,
        code: String(r.code || ""),
        name: String(r.name || ""),
        companyType: (String(r.company_type || "SUBSIDIARY").toUpperCase() === "HQ"
          ? "HQ"
          : "SUBSIDIARY") as HrCompanyType,
        parentCompanyId:
          r.parent_company_id !== null && r.parent_company_id !== undefined
            ? Number(r.parent_company_id)
            : null,
        bizRegNo: String(r.biz_reg_no || ""),
        ceoName: String(r.ceo_name || ""),
        address: String(r.address || ""),
        isActive: Boolean(r.is_active),
        sortOrder: Number(r.sort_order || 10),
        ciImageDataUrl: String(r.ci_image_data_url || ""),
        locationCount: compLocCountMap.get(id) || 0,
        employeeCount: compEmpCountMap.get(id) || 0,
      };
    });

    const departments: HrDepartment[] = deptRes.rows.map((r) => {
      const id = Number(r.id);
      const companyId =
        r.company_id !== null && r.company_id !== undefined
          ? Number(r.company_id)
          : null;
      return {
        id,
        companyId,
        companyName: companyId ? compNameById.get(companyId) || "" : "",
        name: String(r.name || ""),
        code: String(r.code || ""),
        parentId: r.parent_id !== null ? Number(r.parent_id) : null,
        leaderEmployeeId:
          r.leader_employee_id !== null ? Number(r.leader_employee_id) : null,
        leaderName: String(r.leader_name || ""),
        attendanceMode: (
          String(r.attendance_mode || "STANDARD").toUpperCase() === "WEEKLY_APPROVAL"
            ? "WEEKLY_APPROVAL"
            : "STANDARD"
        ) as HrDeptAttendanceMode,
        sortOrder: Number(r.sort_order || 10),
        memberCount: deptMemberCountMap.get(id) || 0,
        address: String(r.address || ""),
        latitude:
          r.latitude !== null && r.latitude !== undefined
            ? Number(r.latitude)
            : null,
        longitude:
          r.longitude !== null && r.longitude !== undefined
            ? Number(r.longitude)
            : null,
        radiusMeters: Number(r.radius_meters || 30),
        allowedIps: String(r.allowed_ips || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        wifiSsids: String(r.wifi_ssids || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      };
    });

    const employmentPolicies: HrEmploymentPolicy[] = policyRes.rows.map((r) => ({
      id: Number(r.id),
      employmentType: String(r.employment_type || "REGULAR").toUpperCase() as HrEmploymentType,
      name: String(r.name || ""),
      defaultWageType: String(r.default_wage_type || "MONTHLY").toUpperCase() as HrWageType,
      dailyMinutes: Number(r.daily_minutes || 480),
      weeklyHours: Number(r.weekly_hours || 40),
      breakMinutes: Number(r.break_minutes ?? 60),
      overtimeMultiplier: Number(r.overtime_multiplier || 1.5),
      nightMultiplier: Number(r.night_multiplier || 0.5),
      holidayMultiplier: Number(r.holiday_multiplier || 1.5),
      weeklyHolidayPayYn: Boolean(r.weekly_holiday_pay_yn),
      otApprovalRequired: Boolean(r.ot_approval_required),
      note: String(r.note || ""),
    }));

    const schedules: HrWorkSchedule[] = schRes.rows.map((r) => {
      const id = Number(r.id);
      return {
        id,
        name: String(r.name || ""),
        scheduleType: String(r.schedule_type || "FIXED") as HrScheduleType,
        startTime: String(r.start_time || "09:00"),
        endTime: String(r.end_time || "18:00"),
        breakMinutes: Number(r.break_minutes || 60),
        workDays: String(r.work_days || "월,화,수,목,금"),
        weeklyHours: Number(r.weekly_hours || 40),
        isDefault: Boolean(r.is_default),
        assignedCount: schAssignedCountMap.get(id) || 0,
      };
    });

    const locations: HrWorkLocation[] = locRes.rows.map((r) => {
      const companyId =
        r.company_id !== null && r.company_id !== undefined
          ? Number(r.company_id)
          : null;
      return {
        id: Number(r.id),
        companyId,
        companyName: companyId ? compNameById.get(companyId) || "" : "",
        name: String(r.name || ""),
        address: String(r.address || ""),
        latitude: Number(r.latitude || 0),
        longitude: Number(r.longitude || 0),
        radiusMeters: Number(r.radius_meters || 30),
        allowedIps: String(r.allowed_ips || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        wifiSsids: String(r.wifi_ssids || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        wifiNote: String(r.wifi_note || ""),
        openTime: String(r.open_time || "09:00"),
        closeTime: String(r.close_time || "18:00"),
        defaultBreakMinutes: Number(r.default_break_minutes ?? 60),
        workDays: String(r.work_days || "월,화,수,목,금"),
        isActive: Boolean(r.is_active),
      };
    });

    const schById = new Map<number, HrWorkSchedule>(schedules.map((s) => [s.id, s]));
    const locById = new Map<number, HrWorkLocation>(locations.map((l) => [l.id, l]));
    const policyByType = new Map<HrEmploymentType, HrEmploymentPolicy>(
      employmentPolicies.map((p) => [p.employmentType, p])
    );

    const resolveEmpRule = (r: Record<string, unknown>) => {
      const empType = String(r.employment_type || "REGULAR").toUpperCase() as HrEmploymentType;
      const schId = r.schedule_id !== null && r.schedule_id !== undefined ? Number(r.schedule_id) : null;
      const directLocId =
        r.work_location_id !== null && r.work_location_id !== undefined
          ? Number(r.work_location_id)
          : null;
      const deptLocId =
        r.dept_work_location_id !== null && r.dept_work_location_id !== undefined
          ? Number(r.dept_work_location_id)
          : null;
      const effectiveLocId = directLocId ?? deptLocId;
      const loc = effectiveLocId ? locById.get(effectiveLocId) ?? null : null;
      const sch = schId ? schById.get(schId) ?? null : null;
      const pol = policyByType.get(empType) ?? null;

      const rule = resolveEffectiveWorkRule({
        employmentType: empType,
        contractStartTime: String(r.contract_start_time || ""),
        contractEndTime: String(r.contract_end_time || ""),
        contractBreakMinutes:
          r.contract_break_minutes !== null && r.contract_break_minutes !== undefined
            ? Number(r.contract_break_minutes)
            : null,
        contractDailyMinutes:
          r.contract_daily_minutes !== null && r.contract_daily_minutes !== undefined
            ? Number(r.contract_daily_minutes)
            : null,
        contractWeeklyHours:
          r.contract_weekly_hours !== null && r.contract_weekly_hours !== undefined
            ? Number(r.contract_weekly_hours)
            : null,
        otApprovalRequired:
          r.ot_approval_required !== null && r.ot_approval_required !== undefined
            ? Boolean(r.ot_approval_required)
            : null,
        schedule: sch,
        location: loc,
        policy: pol,
      });

      return { empType, effectiveLocId, loc, rule };
    };

    const buildPublicEmployee = (r: Record<string, unknown>): HrEmployeePublic => {
      const id = Number(r.id);
      const companyId =
        r.company_id !== null && r.company_id !== undefined
          ? Number(r.company_id)
          : null;
      const { empType, effectiveLocId, loc, rule } = resolveEmpRule(r);
      const rawMultiLocIds = String(r.work_location_ids || "")
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0);
      const assignedLocIdSet = new Set<number>();
      if (effectiveLocId) assignedLocIdSet.add(effectiveLocId);
      for (const lid of rawMultiLocIds) assignedLocIdSet.add(lid);
      const workLocationIds = Array.from(assignedLocIdSet).filter((lid) =>
        locById.has(lid)
      );
      const workLocationNames = workLocationIds
        .map((lid) => locById.get(lid)?.name || "")
        .filter(Boolean);
      return {
        id,
        companyId,
        companyName: companyId ? compNameById.get(companyId) || "" : "",
        employeeNo: String(r.employee_no || ""),
        loginId: String(r.login_id || ""),
        name: String(r.name || ""),
        departmentId: r.department_id !== null ? Number(r.department_id) : null,
        departmentName: String(r.department_name || "미배정"),
        positionName: String(r.position_name || ""),
        dutyName: String(r.duty_name || ""),
        roleCode: String(r.role_code || "EMPLOYEE").toUpperCase() as HrRoleCode,
        permissionGroupId:
          r.permission_group_id !== null && r.permission_group_id !== undefined
            ? Number(r.permission_group_id)
            : null,
        permissionGroupName:
          r.permission_group_id !== null && r.permission_group_id !== undefined
            ? permGroupNameById.get(Number(r.permission_group_id)) || ""
            : "",
        hasBiometricCredential: bioDeviceByEmpId.has(id),
        biometricDeviceLabel: bioDeviceByEmpId.get(id) || "",
        registeredDeviceUid: String(r.registered_device_uid || ""),
        registeredDeviceLabel: String(r.registered_device_label || ""),
        deviceRegisteredAt: toIsoOrNull(r.device_registered_at),
        mustChangePassword:
          r.must_change_password !== undefined && r.must_change_password !== null
            ? Boolean(r.must_change_password)
            : true,
        employmentStatus: String(
          r.employment_status || "ACTIVE"
        ) as HrEmploymentStatus,
        employmentType: empType,
        wageType: String(r.wage_type || "MONTHLY").toUpperCase() as HrWageType,
        workLocationId: effectiveLocId,
        workLocationName: loc?.name || "",
        workLocationIds,
        workLocationNames,
        scheduleId: r.schedule_id !== null ? Number(r.schedule_id) : null,
        scheduleName: rule.ruleLabel,
        scheduledStart: rule.startTime,
        scheduledEnd: rule.endTime,
        effectiveDailyMinutes: rule.dailyMinutes,
        effectiveWeeklyHours: rule.weeklyHours,
        effectiveRuleSource: rule.ruleSource,
        email: String(r.email || ""),
        phone: String(r.phone || ""),
        officeExt: String(r.office_ext || ""),
        hireDate: String(r.hire_date || ""),
        todayStatus: resolveTodayStatus(id),
      };
    };

    const buildEmployeeCard = (r: Record<string, unknown>): HrEmployeeCard => {
      const pub = buildPublicEmployee(r);
      const granted = Number(r.annual_leave_granted || 0);
      const used = Number(usedLeaveMap.get(pub.id) || 0);
      const remaining = Math.round((granted - used) * 10) / 10;
      return {
        ...pub,
        residentNoMasked: String(r.resident_no_masked || ""),
        baseSalary: Number(r.base_salary || 0),
        hourlyWage: Number(r.hourly_wage || 0),
        dailyWage: Number(r.daily_wage || 0),
        mealAllowance: Number(r.meal_allowance || 0),
        positionAllowance: Number(r.position_allowance || 0),
        contractStartTime: String(r.contract_start_time || ""),
        contractEndTime: String(r.contract_end_time || ""),
        contractBreakMinutes:
          r.contract_break_minutes !== null && r.contract_break_minutes !== undefined
            ? Number(r.contract_break_minutes)
            : null,
        contractDailyMinutes:
          r.contract_daily_minutes !== null && r.contract_daily_minutes !== undefined
            ? Number(r.contract_daily_minutes)
            : null,
        contractWeeklyHours:
          r.contract_weekly_hours !== null && r.contract_weekly_hours !== undefined
            ? Number(r.contract_weekly_hours)
            : null,
        fixedOtHours: Number(r.fixed_ot_hours || 0),
        otApprovalRequired:
          r.ot_approval_required !== null && r.ot_approval_required !== undefined
            ? Boolean(r.ot_approval_required)
            : true,
        bankName: String(r.bank_name || ""),
        bankAccountMasked: String(r.bank_account_masked || ""),
        emergencyContact: String(r.emergency_contact || ""),
        address: String(r.address || ""),
        annualLeaveGranted: granted,
        annualLeaveUsed: used,
        annualLeaveRemaining: remaining,
        resignDate: String(r.resign_date || ""),
        nationalityType: String(r.nationality_type || "내국인"),
        nationalityCode: String(r.nationality_code || "KR"),
        countryName: String(r.country_name || "대한민국"),
        gender: String(r.gender || ""),
        zipCode: String(r.zip_code || ""),
        accountHolder: String(r.account_holder || ""),
        note: String(r.note || ""),
      };
    };

    const directory: HrEmployeePublic[] = empRes.rows
      .filter((r) => String(r.employment_status) !== "RESIGNED")
      .map((r) => buildPublicEmployee(r));

    const allCards = empRes.rows.map((r) => buildEmployeeCard(r));
    const myCard = allCards.find((c) => c.id === meId) ?? buildEmployeeCard(meRaw);
    const employeeCards: HrEmployeeCard[] = isManagerOrAdmin ? allCards : [myCard];

    const user: HrSessionUser = {
      id: myCard.id,
      employeeNo: myCard.employeeNo,
      loginId: myCard.loginId,
      name: myCard.name,
      departmentId: myCard.departmentId,
      departmentName: myCard.departmentName,
      positionName: myCard.positionName,
      dutyName: myCard.dutyName,
      roleCode: myCard.roleCode,
      email: myCard.email,
      phone: myCard.phone,
    };

    const meResolved = resolveEmpRule(meRaw);
    let myWeeklyMinutes = 0;
    const nowIso = new Date().toISOString();
    for (const r of myWeekAttRes.rows) {
      const cIn = toIsoOrNull(r.clock_in_at);
      const cOut = toIsoOrNull(r.clock_out_at);
      if (String(r.work_date) === todayYmd && cIn && !cOut) {
        const live = calculateWorkMinutes(
          cIn,
          nowIso,
          meResolved.rule.breakMinutes || meBreakMinutes,
          meResolved.rule.dailyMinutes
        );
        myWeeklyMinutes += live.workMinutes;
      } else {
        myWeeklyMinutes += Number(r.work_minutes || 0);
      }
    }

    const todayAttendance = todayAttByEmpId.get(meId) ?? null;
    const attendanceLogs: HrAttendanceRecord[] = attLogsRes.rows.map((r) =>
      mapAttendanceRow(r)
    );

    const requests: HrApprovalRequest[] = requestsRes.rows.map((r) => ({
      id: Number(r.id),
      employeeId: Number(r.employee_id),
      employeeNo: String(r.employee_no || ""),
      employeeName: String(r.employee_name || ""),
      companyId:
        r.company_id !== null && r.company_id !== undefined
          ? Number(r.company_id)
          : null,
      companyName: String(r.company_name || ""),
      departmentName: String(r.department_name || "미배정"),
      positionName: String(r.position_name || ""),
      category: String(r.category || "ATTENDANCE") as HrRequestCategory,
      requestType: String(r.request_type || "ANNUAL") as HrRequestType,
      title: String(r.title || ""),
      startDate: String(r.start_date || ""),
      endDate: String(r.end_date || ""),
      startTime: String(r.start_time || ""),
      endTime: String(r.end_time || ""),
      deductDays: Number(r.deduct_days || 0),
      hours: Number(r.hours || 0),
      reason: String(r.reason || ""),
      attachmentName: String(r.attachment_name || ""),
      status: String(r.status || "PENDING") as HrApprovalStatus,
      approverId: r.approver_id !== null ? Number(r.approver_id) : null,
      approverName: String(r.approver_name || ""),
      approverComment: String(r.approver_comment || ""),
      decidedAt: toIsoOrNull(r.decided_at),
      createdAt: toIsoStringRequired(r.created_at),
      approvalLineId:
        r.approval_line_id !== null && r.approval_line_id !== undefined
          ? Number(r.approval_line_id)
          : null,
      approvalLineName: String(r.approval_line_name || ""),
      currentStep: Number(r.current_step || 1),
      totalSteps: Number(r.total_steps || 1),
      approvalSteps: (() => {
        try {
          const parsed = JSON.parse(String(r.approval_steps_json || "[]"));
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return [];
        }
      })(),
    }));

    const readsByPostId = new Map<number, HrBoardReaderItem[]>();
    for (const r of readsRes.rows) {
      const pId = Number(r.post_id);
      const list = readsByPostId.get(pId) || [];
      list.push({
        employeeId: Number(r.employee_id),
        employeeName: String(r.employee_name || ""),
        departmentName: String(r.department_name || "미배정"),
        readAt: toIsoStringRequired(r.read_at),
      });
      readsByPostId.set(pId, list);
    }

    const totalTargetCount = Math.max(1, activeTargetCount);
    const posts: HrBoardPost[] = postsRes.rows.map((r) => {
      const pId = Number(r.id);
      const readersList = readsByPostId.get(pId) || [];
      const post: HrBoardPost = {
        id: pId,
        boardCategory: String(r.board_category || "NOTICE") as HrBoardCategory,
        boardName: String(r.board_name || "사내공지"),
        title: String(r.title || ""),
        content: String(r.content || ""),
        isPinned: Boolean(r.is_pinned),
        requireReadReceipt: Boolean(r.require_read_receipt),
        attachmentName: String(r.attachment_name || ""),
        authorId: Number(r.author_id),
        authorName: String(r.author_name || ""),
        departmentName: String(r.department_name || "미배정"),
        createdAt: toIsoStringRequired(r.created_at),
        readCount: readersList.length,
        totalTargetCount,
        isReadByMe: readersList.some((rd) => rd.employeeId === meId),
      };
      if (isManagerOrAdmin) {
        post.readers = readersList;
      }
      return post;
    });

    const contractTemplates: HrContractTemplate[] = templatesRes.rows.map((r) => ({
      id: Number(r.id),
      templateCode: String(r.template_code || ""),
      title: String(r.title || ""),
      contractKind: String(r.contract_kind || "근로계약서"),
      bodyTemplate: String(r.body_template || ""),
      createdAt: toIsoStringRequired(r.created_at),
    }));

    const contracts: HrContractDoc[] = contractsRes.rows.map((r) => ({
      id: Number(r.id),
      templateId: r.template_id !== null ? Number(r.template_id) : null,
      contractKind: String(r.contract_kind || "근로계약서"),
      title: String(r.title || ""),
      employeeId: Number(r.employee_id),
      employeeNo: String(r.employee_no || ""),
      employeeName: String(r.employee_name || ""),
      departmentName: String(r.department_name || "미배정"),
      renderedBody: String(r.rendered_body || ""),
      salaryAmount: Number(r.salary_amount || 0),
      contractStartDate: String(r.contract_start_date || ""),
      contractEndDate: String(r.contract_end_date || ""),
      status: String(r.status || "SENT") as HrContractStatus,
      sentAt: toIsoOrNull(r.sent_at),
      signedAt: toIsoOrNull(r.signed_at),
      signatureDataUrl: String(r.signature_data_url || ""),
      signerIp: String(r.signer_ip || ""),
      signerUserAgent: String(r.signer_user_agent || ""),
      documentHash: String(r.document_hash || ""),
      biometricVerified: Boolean(r.biometric_verified),
      biometricMethod: String(r.biometric_method || ""),
      biometricDeviceLabel: String(r.biometric_device_label || ""),
      biometricVerifiedAt: toIsoOrNull(r.biometric_verified_at),
    }));

    const employeeDocuments: HrEmployeeDocument[] = empDocsRes.rows.map((r) => ({
      id: Number(r.id),
      employeeId: Number(r.employee_id),
      employeeNo: String(r.employee_no || ""),
      employeeName: String(r.employee_name || ""),
      departmentName: String(r.department_name || "미배정"),
      companyName: String(r.company_name || ""),
      docType: (String(r.doc_type || "BANKBOOK").toUpperCase() === "ID_CARD"
        ? "ID_CARD"
        : "BANKBOOK") as HrEmployeeDocType,
      fileName: String(r.file_name || ""),
      mimeType: String(r.mime_type || "image/jpeg"),
      fileSize: Number(r.file_size || 0),
      fileDataUrl: String(r.file_data_url || ""),
      bankName: String(r.bank_name || ""),
      accountNumberMasked: String(r.account_number_masked || ""),
      reviewStatus: String(r.review_status || "SUBMITTED").toUpperCase() as HrEmployeeDocReviewStatus,
      reviewNote: String(r.review_note || ""),
      reviewedByName: String(r.reviewed_by_name || ""),
      reviewedAt: toIsoOrNull(r.reviewed_at),
      uploadedAt: toIsoStringRequired(r.uploaded_at),
    }));

    const certificates: HrCertificateIssue[] = certsRes.rows.map((r) => ({
      id: Number(r.id),
      issueNo: String(r.issue_no || ""),
      certType: String(r.cert_type || "CERT_EMPLOYMENT") as HrCertificateType,
      employeeId: Number(r.employee_id),
      employeeNo: String(r.employee_no || ""),
      employeeName: String(r.employee_name || ""),
      departmentName: String(r.department_name || "미배정"),
      positionName: String(r.position_name || ""),
      hireDate: String(r.hire_date || ""),
      resignDate: String(r.resign_date || ""),
      purpose: String(r.purpose || ""),
      submitTo: String(r.submit_to || ""),
      issuedAt: toIsoStringRequired(r.issued_at),
      issuerName: String(r.issuer_name || ""),
    }));

    const payrolls: HrPayrollItem[] = payrollsRes.rows.map((r) => ({
      id: Number(r.id),
      yearMonth: String(r.year_month || yearMonth),
      employeeId: Number(r.employee_id),
      employeeNo: String(r.employee_no || ""),
      employeeName: String(r.employee_name || ""),
      departmentName: String(r.department_name || "미배정"),
      positionName: String(r.position_name || ""),
      employmentType: String(r.employment_type || "REGULAR").toUpperCase() as HrEmploymentType,
      wageType: String(r.wage_type || "MONTHLY").toUpperCase() as HrWageType,
      workDays: Number(r.work_days || 0),
      overtimeHours: Number(r.overtime_hours || 0),
      nightHours: Number(r.night_hours || 0),
      pendingOvertimeHours: Number(r.pending_overtime_hours || 0),
      fixedOtHours: Number(r.fixed_ot_hours || 0),
      unpaidDeductDays: Number(r.unpaid_deduct_days || 0),
      basePay: Number(r.base_pay || 0),
      overtimePay: Number(r.overtime_pay || 0),
      mealAllowance: Number(r.meal_allowance || 0),
      otherAllowance: Number(r.other_allowance || 0),
      grossPay: Number(r.gross_pay || 0),
      nationalPension: Number(r.national_pension || 0),
      healthInsurance: Number(r.health_insurance || 0),
      longTermCare: Number(r.long_term_care || 0),
      employmentInsurance: Number(r.employment_insurance || 0),
      incomeTax: Number(r.income_tax || 0),
      localIncomeTax: Number(r.local_income_tax || 0),
      otherDeduction: Number(r.other_deduction || 0),
      deductionTotal: Number(r.deduction_total || 0),
      netPay: Number(r.net_pay || 0),
      status: String(r.status || "DRAFT") as HrPayrollStatus,
      publishedAt: toIsoOrNull(r.published_at),
      note: String(r.note || ""),
    }));

    const rooms: HrMeetingRoom[] = roomsRes.rows.map((r) => ({
      id: Number(r.id),
      name: String(r.name || ""),
      location: String(r.location || ""),
      capacity: Number(r.capacity || 0),
      equipment: String(r.equipment || ""),
      isActive: Boolean(r.is_active),
    }));

    const roomBookings: HrRoomBooking[] = roomBookingsRes.rows.map((r) => ({
      id: Number(r.id),
      roomId: Number(r.room_id),
      roomName: String(r.room_name || ""),
      employeeId: Number(r.employee_id),
      employeeName: String(r.employee_name || ""),
      departmentName: String(r.department_name || "미배정"),
      bookingDate: String(r.booking_date || ""),
      startTime: String(r.start_time || ""),
      endTime: String(r.end_time || ""),
      title: String(r.title || ""),
      attendeeCount: Number(r.attendee_count || 2),
      createdAt: toIsoStringRequired(r.created_at),
    }));

    const punchAttemptLogs: HrPunchAttemptLog[] = punchAttemptRes.rows.map((r) => ({
      id: Number(r.id),
      employeeId: Number(r.employee_id),
      employeeNo: String(r.employee_no || ""),
      employeeName: String(r.employee_name || ""),
      departmentName: String(r.department_name || "미배정"),
      punchType: String(r.punch_type || "CLOCK_IN").toUpperCase() as HrPunchType,
      blockReason: String(r.block_reason || "DEVICE_MISMATCH"),
      registeredDeviceUid: String(r.registered_device_uid || ""),
      attemptedDeviceUid: String(r.attempted_device_uid || ""),
      attemptedDeviceLabel: String(r.attempted_device_label || ""),
      deviceOwnerEmployeeId:
        r.device_owner_employee_id !== null && r.device_owner_employee_id !== undefined
          ? Number(r.device_owner_employee_id)
          : null,
      deviceOwnerName: String(r.device_owner_name || ""),
      clientIp: String(r.client_ip || ""),
      lat: r.lat !== null && r.lat !== undefined ? Number(r.lat) : null,
      lng: r.lng !== null && r.lng !== undefined ? Number(r.lng) : null,
      detailMessage: String(r.detail_message || ""),
      createdAt: toIsoStringRequired(r.created_at),
    }));

    const leavePromotions: HrLeavePromotionRecord[] = leavePromoRes.rows.map((r) => {
      let planItems: HrLeavePlanEntry[] = [];
      try {
        const parsed = JSON.parse(String(r.plan_items_json || "[]"));
        if (Array.isArray(parsed)) planItems = parsed as HrLeavePlanEntry[];
      } catch {
        planItems = [];
      }
      const q = Number(r.quarter || 1);
      return {
        id: Number(r.id),
        promoYear: Number(r.promo_year),
        quarter: (q === 2 ? 2 : q === 3 ? 3 : 1) as 1 | 2 | 3,
        employeeId: Number(r.employee_id),
        employeeNo: String(r.employee_no || ""),
        employeeName: String(r.employee_name || ""),
        companyId:
          r.company_id !== null && r.company_id !== undefined
            ? Number(r.company_id)
            : null,
        companyName: String(r.company_name || ""),
        departmentName: String(r.department_name || "미배정"),
        positionName: String(r.position_name || ""),
        grantedDays: Number(r.granted_days || 0),
        usedDays: Number(r.used_days || 0),
        remainingDays: Number(r.remaining_days || 0),
        planRequired: Boolean(r.plan_required),
        noticeTitle: String(r.notice_title || ""),
        noticeBody: String(r.notice_body || ""),
        dueDate: String(r.due_date || ""),
        displayStartDate: String(r.display_start_date || ""),
        displayEndDate: String(r.display_end_date || ""),
        status: String(r.status || "SENT").toUpperCase() as HrLeavePromotionStatus,
        acknowledgedAt: toIsoOrNull(r.acknowledged_at),
        planItems,
        plannedDays: Number(r.planned_days || 0),
        planNote: String(r.plan_note || ""),
        planSubmittedAt: toIsoOrNull(r.plan_submitted_at),
        reviewStatus: String(
          r.review_status || "PENDING"
        ).toUpperCase() as HrLeavePlanReviewStatus,
        reviewComment: String(r.review_comment || ""),
        reviewedByName: String(r.reviewed_by_name || ""),
        reviewedAt: toIsoOrNull(r.reviewed_at),
        sentByName: String(r.sent_by_name || ""),
        createdAt: toIsoStringRequired(r.created_at),
      };
    });

    const substituteLeaveStatus = await computeSubstituteLeaveStatus(
      pool,
      user.id,
      todayYmd
    );

    const payload: HrBootstrapPayload = {
      success: true,
      yearMonth,
      selectedDate,
      clientIp,
      user,
      canSwitchAccount:
        isAllCompanyApprovalsReader || Boolean(session.impersonatorUid),
      impersonator:
        session.impersonatorUid && Number(session.impersonatorUid) > 0
          ? {
              id: Number(session.impersonatorUid),
              name: String(session.impersonatorName || "관리자"),
            }
          : null,
      myCard,
      todayAttendance,
      myWeeklyMinutes,
      substituteLeaveStatus,
      companies,
      permissionGroups,
      myMenuPermissions,
      departments,
      employmentPolicies,
      schedules,
      locations,
      directory,
      employeeCards,
      attendanceLogs,
      punchAttemptLogs,
      leavePromotions,
      requests,
      posts,
      contractTemplates,
      contracts,
      employeeDocuments,
      certificates,
      payrolls,
      rooms,
      roomBookings,
    };

    return NextResponse.json(payload);
  } catch (err) {
    console.error("[GET /api/hr/bootstrap]", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "초기 데이터 조회 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

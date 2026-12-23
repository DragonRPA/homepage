import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import {
  extractHrRequestClientIp,
  getHrSessionFromRequest,
} from "@/lib/hrStandaloneSession";
import {
  calculateWorkMinutes,
  evaluateAttendanceVerification,
  getKstTodayYmd,
  isHolidayWorkDate,
  resolveEffectiveWorkRule,
} from "@/lib/hrStandaloneDomain";
import type {
  HrDeviceMatchStatus,
  HrOvertimeStatus,
  HrPunchType,
  HrRoleCode,
  HrVerifyMethod,
  HrVerifyStatus,
  HrWorkLocation,
} from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

const VALID_PUNCH_TYPES = new Set<HrPunchType>([
  "CLOCK_IN",
  "EARLY_LEAVE",
  "CLOCK_OUT",
]);

function parseDeviceLabel(ua: string): string {
  const s = ua || "";
  if (/iPhone/i.test(s)) return "Apple iPhone";
  if (/iPad/i.test(s)) return "Apple iPad";
  if (/SM-|Samsung|Galaxy/i.test(s)) return "Samsung Galaxy";
  if (/Android/i.test(s)) return "Android 단말";
  if (/Windows/i.test(s)) return "Windows PC";
  if (/Macintosh|Mac OS/i.test(s)) return "Mac PC";
  return "미확인 단말";
}

function parseHmToMinutes(hm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(hm.trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
}

function isEarlyLeaveClockOut(
  nowIso: string,
  workDateYmd: string,
  scheduledStart: string,
  scheduledEnd: string
): boolean {
  const startMin = parseHmToMinutes(scheduledStart);
  const endMin = parseHmToMinutes(scheduledEnd);
  if (startMin === null || endMin === null || !/^\d{4}-\d{2}-\d{2}$/.test(workDateYmd)) {
    return false;
  }
  const endHh = String(Math.floor(endMin / 60)).padStart(2, "0");
  const endMm = String(endMin % 60).padStart(2, "0");
  let endMs = new Date(`${workDateYmd}T${endHh}:${endMm}:00+09:00`).getTime();
  if (endMin <= startMin) {
    // 야간 교대 등 익일 종료 스케줄 보정
    endMs += 24 * 60 * 60 * 1000;
  }
  const nowMs = new Date(nowIso).getTime();
  if (!Number.isFinite(nowMs) || !Number.isFinite(endMs)) {
    return false;
  }
  return nowMs < endMs;
}

async function loadEmployeeWorkRule(
  pool: ReturnType<typeof getErpPool>,
  employeeId: number,
  excludeResigned: boolean = false
) {
  const res = await pool.query<Record<string, unknown>>(
    `SELECT
       e.id,
       e.name,
       e.role_code,
       e.employment_status,
       e.employment_type,
       e.contract_start_time,
       e.contract_end_time,
       e.contract_break_minutes,
       e.contract_daily_minutes,
       e.contract_weekly_hours,
       e.ot_approval_required,
       s.name AS sch_name,
       s.start_time AS sch_start_time,
       s.end_time AS sch_end_time,
       s.break_minutes AS sch_break_minutes,
       s.work_days AS sch_work_days,
       s.weekly_hours AS sch_weekly_hours,
       l.name AS loc_name,
       l.open_time AS loc_open_time,
       l.close_time AS loc_close_time,
       l.default_break_minutes AS loc_default_break_minutes,
       l.work_days AS loc_work_days,
       p.name AS pol_name,
       p.daily_minutes AS pol_daily_minutes,
       p.weekly_hours AS pol_weekly_hours,
       p.break_minutes AS pol_break_minutes,
       p.overtime_multiplier AS pol_overtime_multiplier,
       p.night_multiplier AS pol_night_multiplier,
       p.holiday_multiplier AS pol_holiday_multiplier,
       p.weekly_holiday_pay_yn AS pol_weekly_holiday_pay_yn,
       p.ot_approval_required AS pol_ot_approval_required
     FROM hr_sa_employees e
     LEFT JOIN hr_sa_departments d ON d.id = e.department_id
     LEFT JOIN hr_sa_work_schedules s ON s.id = e.schedule_id
     LEFT JOIN hr_sa_work_locations l ON l.id = COALESCE(e.work_location_id, d.work_location_id)
     LEFT JOIN hr_sa_employment_policies p ON p.employment_type = e.employment_type
     WHERE e.id = $1 ${excludeResigned ? "AND e.employment_status <> 'RESIGNED'" : ""}
     LIMIT 1`,
    [employeeId]
  );

  const r = res.rows[0];
  if (!r) return null;

  const rule = resolveEffectiveWorkRule({
    employmentType: String(r.employment_type || "REGULAR"),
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
    schedule: r.sch_name
      ? {
          name: String(r.sch_name),
          startTime: String(r.sch_start_time || "09:00"),
          endTime: String(r.sch_end_time || "18:00"),
          breakMinutes: Number(r.sch_break_minutes ?? 60),
          workDays: String(r.sch_work_days || "월,화,수,목,금"),
          weeklyHours: Number(r.sch_weekly_hours || 40),
        }
      : null,
    location: r.loc_name
      ? {
          name: String(r.loc_name),
          openTime: String(r.loc_open_time || "09:00"),
          closeTime: String(r.loc_close_time || "18:00"),
          defaultBreakMinutes: Number(r.loc_default_break_minutes ?? 60),
          workDays: String(r.loc_work_days || "월,화,수,목,금"),
        }
      : null,
    policy: r.pol_name
      ? {
          name: String(r.pol_name),
          dailyMinutes: Number(r.pol_daily_minutes || 480),
          weeklyHours: Number(r.pol_weekly_hours || 40),
          breakMinutes: Number(r.pol_break_minutes ?? 60),
          overtimeMultiplier: Number(r.pol_overtime_multiplier || 1.5),
          nightMultiplier: Number(r.pol_night_multiplier || 0.5),
          holidayMultiplier: Number(r.pol_holiday_multiplier || 1.5),
          weeklyHolidayPayYn: Boolean(r.pol_weekly_holiday_pay_yn),
          otApprovalRequired: Boolean(r.pol_ot_approval_required),
        }
      : null,
  });

  return {
    id: Number(r.id),
    name: String(r.name || ""),
    roleCode: String(r.role_code || "EMPLOYEE").toUpperCase() as HrRoleCode,
    rule,
  };
}

export async function POST(req: Request) {
  try {
    await ensureHrStandaloneSchema();

    const session = await getHrSessionFromRequest(req);
    if (!session) {
      return NextResponse.json(
        { success: false, error: "로그인이 필요합니다." },
        { status: 401 }
      );
    }

    const pool = getErpPool();
    const me = await loadEmployeeWorkRule(pool, Number(session.uid), true);
    if (!me) {
      return NextResponse.json(
        { success: false, error: "유효하지 않은 사용자 계정입니다." },
        { status: 401 }
      );
    }

    const meId = me.id;
    const meRole = me.roleCode;
    const isManagerOrAdmin = meRole === "ADMIN" || meRole === "MANAGER";
    const clientIp = extractHrRequestClientIp(req);

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "").toUpperCase();

    if (action === "PUNCH") {
      const punchType = String(body.punchType || "").toUpperCase() as HrPunchType;
      if (!VALID_PUNCH_TYPES.has(punchType)) {
        return NextResponse.json(
          { success: false, error: "유효하지 않은 출퇴근 구분입니다." },
          { status: 400 }
        );
      }

      const rawLat =
        typeof body.lat === "number"
          ? body.lat
          : typeof body.latitude === "number"
          ? body.latitude
          : null;
      const rawLng =
        typeof body.lng === "number"
          ? body.lng
          : typeof body.longitude === "number"
          ? body.longitude
          : null;
      const lat = rawLat !== null && Number.isFinite(rawLat) ? rawLat : null;
      const lng = rawLng !== null && Number.isFinite(rawLng) ? rawLng : null;
      const outOfRangeReason = String(body.outOfRangeReason || "").trim();
      const earlyLeaveReason = String(body.earlyLeaveReason || "").trim();
      const punchNote = String(body.note || "").trim();
      const biometricToken = String(body.biometricToken || "").trim();
      const attemptedDeviceUid = String(body.deviceUid || "").trim().slice(0, 80);
      const attemptedDeviceLabel = parseDeviceLabel(req.headers.get("user-agent") || "");

      const logBlockedAttempt = async (params: {
        blockReason: "DEVICE_MISMATCH" | "SHARED_DEVICE" | "BIOMETRIC_FAILED";
        registeredDeviceUid: string;
        ownerId: number | null;
        ownerName: string;
        detailMessage: string;
      }) => {
        await pool.query(
          `INSERT INTO hr_sa_punch_attempt_logs (
             employee_id,
             punch_type,
             block_reason,
             registered_device_uid,
             attempted_device_uid,
             attempted_device_label,
             device_owner_employee_id,
             device_owner_name,
             client_ip,
             lat,
             lng,
             detail_message
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [
            meId,
            punchType,
            params.blockReason,
            params.registeredDeviceUid,
            attemptedDeviceUid,
            attemptedDeviceLabel,
            params.ownerId,
            params.ownerName,
            clientIp,
            lat,
            lng,
            params.detailMessage,
          ]
        );
      };

      const devInfoRes = await pool.query<{
        registered_device_uid: string;
        registered_device_label: string;
        work_location_id: number | null;
        work_location_ids: string;
        dept_work_location_id: number | null;
      }>(
        `SELECT COALESCE(e.registered_device_uid, '') AS registered_device_uid,
                COALESCE(e.registered_device_label, '') AS registered_device_label,
                e.work_location_id,
                COALESCE(e.work_location_ids, '') AS work_location_ids,
                d.work_location_id AS dept_work_location_id
         FROM hr_sa_employees e
         LEFT JOIN hr_sa_departments d ON d.id = e.department_id
         WHERE e.id = $1
         LIMIT 1`,
        [meId]
      );
      const devInfo = devInfoRes.rows[0];
      const registeredDeviceUid = String(devInfo?.registered_device_uid || "");
      const assignedLocIdSet = new Set<number>();
      if (devInfo?.work_location_id) assignedLocIdSet.add(Number(devInfo.work_location_id));
      for (const s of String(devInfo?.work_location_ids || "").split(",")) {
        const n = Number(s.trim());
        if (Number.isInteger(n) && n > 0) assignedLocIdSet.add(n);
      }
      if (assignedLocIdSet.size === 0 && devInfo?.dept_work_location_id) {
        assignedLocIdSet.add(Number(devInfo.dept_work_location_id));
      }
      const assignedLocIds = Array.from(assignedLocIdSet);
      const selectedWorkLocationId = Number(body.workLocationId || 0);

      // 1. 타인 계정에 등록된 단말기에서 대리 출퇴근 시도 적발 및 차단
      if (attemptedDeviceUid) {
        const otherOwnerRes = await pool.query<{ id: number; name: string }>(
          `SELECT id, name
           FROM hr_sa_employees
           WHERE registered_device_uid = $1
             AND id <> $2
             AND employment_status <> 'RESIGNED'
           LIMIT 1`,
          [attemptedDeviceUid, meId]
        );
        if (otherOwnerRes.rows.length > 0) {
          const owner = otherOwnerRes.rows[0];
          const detail = `타인(${owner.name}) 등록 단말기(${attemptedDeviceUid})로 ${me.name} 계정 출퇴근 시도 차단`;
          await logBlockedAttempt({
            blockReason: "SHARED_DEVICE",
            registeredDeviceUid,
            ownerId: Number(owner.id),
            ownerName: owner.name,
            detailMessage: detail,
          });
          return NextResponse.json(
            {
              success: false,
              blocked: true,
              blockReason: "SHARED_DEVICE",
              error: `타인(${owner.name})에게 등록된 단말기에서는 출퇴근 처리할 수 없습니다. 시도 이력이 기록되었습니다.`,
            },
            { status: 403 }
          );
        }
      }

      // 2. 본인 계정에 등록된 단말기와 불일치 시 출퇴근 차단 및 시도 이력 기록
      if (registeredDeviceUid && attemptedDeviceUid !== registeredDeviceUid) {
        const detail = `등록 단말기(${registeredDeviceUid}) 불일치 — 시도 단말기(${attemptedDeviceUid || "미식별"} / ${attemptedDeviceLabel})`;
        await logBlockedAttempt({
          blockReason: "DEVICE_MISMATCH",
          registeredDeviceUid,
          ownerId: null,
          ownerName: "",
          detailMessage: detail,
        });
        return NextResponse.json(
          {
            success: false,
            blocked: true,
            blockReason: "DEVICE_MISMATCH",
            error:
              "등록된 본인 단말기와 일치하지 않아 출퇴근 처리가 차단되었습니다. 본인 기기에서 기기 변경 후 재시도하십시오. (시도 이력 기록됨)",
          },
          { status: 403 }
        );
      }

      // 3. 등록된 생체인증 기기가 있는 임직원은 1회용 생체인증 토큰 검증 필수
      const bioCredRes = await pool.query<{ id: number }>(
        `SELECT id FROM hr_sa_webauthn_credentials WHERE employee_id = $1 LIMIT 1`,
        [meId]
      );
      if (bioCredRes.rows.length > 0) {
        if (!biometricToken) {
          await logBlockedAttempt({
            blockReason: "BIOMETRIC_FAILED",
            registeredDeviceUid,
            ownerId: null,
            ownerName: "",
            detailMessage: "생체인증(지문·Face ID) 미통과 출퇴근 시도 차단",
          });
          return NextResponse.json(
            {
              success: false,
              blocked: true,
              blockReason: "BIOMETRIC_FAILED",
              error: "생체인증(지문·Face ID) 확인 후 출퇴근을 진행하십시오.",
            },
            { status: 403 }
          );
        }
        const bioConsume = await pool.query<{ id: number }>(
          `UPDATE hr_sa_webauthn_challenges
           SET consumed_at = NOW()
           WHERE employee_id = $1
             AND purpose = 'AUTH'
             AND token = $2
             AND verified_at IS NOT NULL
             AND consumed_at IS NULL
             AND expires_at > NOW()
           RETURNING id`,
          [meId, biometricToken]
        );
        if ((bioConsume.rowCount ?? 0) === 0) {
          await logBlockedAttempt({
            blockReason: "BIOMETRIC_FAILED",
            registeredDeviceUid,
            ownerId: null,
            ownerName: "",
            detailMessage: "생체인증 토큰 만료·불일치 출퇴근 시도 차단",
          });
          return NextResponse.json(
            {
              success: false,
              blocked: true,
              blockReason: "BIOMETRIC_FAILED",
              error: "생체인증 확인이 만료되었거나 유효하지 않습니다. 다시 인증해 주세요.",
            },
            { status: 403 }
          );
        }
      }

      const deviceMatchStatus: HrDeviceMatchStatus =
        registeredDeviceUid && attemptedDeviceUid === registeredDeviceUid
          ? "MATCHED"
          : "UNREGISTERED";

      const [locRes, deptLocRes] = await Promise.all([
        pool.query(`SELECT * FROM hr_sa_work_locations ORDER BY id ASC`),
        pool.query(
          `SELECT id, company_id, name, address, latitude, longitude, radius_meters, allowed_ips, wifi_ssids
           FROM hr_sa_departments
           WHERE (latitude IS NOT NULL AND longitude IS NOT NULL) OR COALESCE(allowed_ips, '') <> ''
           ORDER BY id ASC`
        ),
      ]);
      const locations: HrWorkLocation[] = [
        ...locRes.rows.map((r) => ({
          id: Number(r.id),
          companyId:
            r.company_id !== null && r.company_id !== undefined
              ? Number(r.company_id)
              : null,
          companyName: "",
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
        })),
        ...deptLocRes.rows.map((d) => ({
          id: 100000 + Number(d.id),
          companyId:
            d.company_id !== null && d.company_id !== undefined
              ? Number(d.company_id)
              : null,
          companyName: "",
          name: `${String(d.name || "")} (부서)`,
          address: String(d.address || ""),
          latitude: Number(d.latitude || 0),
          longitude: Number(d.longitude || 0),
          radiusMeters: Number(d.radius_meters || 30),
          allowedIps: String(d.allowed_ips || "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          wifiSsids: String(d.wifi_ssids || "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          wifiNote: "",
          openTime: "09:00",
          closeTime: "18:00",
          defaultBreakMinutes: 60,
          workDays: "월,화,수,목,금",
          isActive: true,
        })),
      ];

      const requestedSimIp = String(
        body.clientIpOverride || body.simulatedIp || ""
      ).trim();
      let effectiveClientIp = clientIp;
      if (requestedSimIp) {
        const simIpEval = evaluateAttendanceVerification({
          lat: null,
          lng: null,
          clientIp: requestedSimIp,
          locations,
        });
        if (!simIpEval.ipMatched) {
          effectiveClientIp = requestedSimIp;
        }
      }

      // 지정된 근무지가 있는 임직원은 본인에게 지정된 근무지 중에서만 출퇴근 가능
      let targetLocations = locations;
      if (assignedLocIds.length > 0) {
        const assignedRealLocations = locations.filter((l) =>
          assignedLocIds.includes(l.id)
        );
        if (assignedRealLocations.length > 0) {
          if (selectedWorkLocationId > 0) {
            if (!assignedLocIds.includes(selectedWorkLocationId)) {
              return NextResponse.json(
                {
                  success: false,
                  error:
                    "본인에게 지정된 근무지가 아닙니다. 지정된 근무지 중에서 선택하십시오.",
                },
                { status: 403 }
              );
            }
            targetLocations = assignedRealLocations.filter(
              (l) => l.id === selectedWorkLocationId
            );
          } else if (assignedRealLocations.length === 1) {
            targetLocations = assignedRealLocations;
          } else {
            return NextResponse.json(
              {
                success: false,
                error: "출퇴근할 지정 근무지를 선택하십시오.",
              },
              { status: 400 }
            );
          }
        }
      }

      const evalResult = evaluateAttendanceVerification({
        lat,
        lng,
        clientIp: effectiveClientIp,
        locations: targetLocations,
      });

      const todayYmd = getKstTodayYmd();
      const existingRes = await pool.query(
        `SELECT * FROM hr_sa_attendance_logs
         WHERE employee_id = $1 AND work_date = $2
         LIMIT 1`,
        [meId, todayYmd]
      );
      const existing = existingRes.rows[0];

      if (punchType === "CLOCK_IN") {
        if (existing && existing.clock_in_at) {
          return NextResponse.json(
            { success: false, error: "오늘 출근이 이미 등록되어 있습니다." },
            { status: 400 }
          );
        }

        if (evalResult.verifyStatus === "VERIFY_REQUIRED" && !outOfRangeReason) {
          return NextResponse.json(
            {
              success: false,
              error: "범위 밖에서 기록하려면 사유를 입력하십시오.",
              requireOutOfRangeReason: true,
            },
            { status: 400 }
          );
        }

        const isHolidayWork = isHolidayWorkDate(todayYmd, me.rule.workDays);
        const overtimeStatus: HrOvertimeStatus = isHolidayWork ? "PENDING" : "NONE";

        await pool.query(
          `INSERT INTO hr_sa_attendance_logs (
             employee_id,
             work_date,
             schedule_name,
             scheduled_start,
             scheduled_end,
             scheduled_minutes,
             rule_source,
             clock_in_at,
             last_punch_type,
             work_minutes,
             overtime_minutes,
             night_minutes,
             is_holiday_work,
             overtime_status,
             approved_overtime_minutes,
             approved_night_minutes,
             clock_in_lat,
             clock_in_lng,
             distance_meters,
             client_ip,
             location_name,
             verify_status,
             verify_method,
             out_of_range_reason,
             note,
             device_uid,
             device_label,
             device_match_status
           ) VALUES (
             $1, $2, $3, $4, $5, $6, $7, NOW(), 'CLOCK_IN', 0, 0, 0, $8, $9, 0, 0, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21
           )
           ON CONFLICT (employee_id, work_date) DO UPDATE SET
             schedule_name = EXCLUDED.schedule_name,
             scheduled_start = EXCLUDED.scheduled_start,
             scheduled_end = EXCLUDED.scheduled_end,
             scheduled_minutes = EXCLUDED.scheduled_minutes,
             rule_source = EXCLUDED.rule_source,
             clock_in_at = NOW(),
             last_punch_type = 'CLOCK_IN',
             is_holiday_work = EXCLUDED.is_holiday_work,
             overtime_status = EXCLUDED.overtime_status,
             approved_overtime_minutes = 0,
             approved_night_minutes = 0,
             clock_in_lat = EXCLUDED.clock_in_lat,
             clock_in_lng = EXCLUDED.clock_in_lng,
             distance_meters = EXCLUDED.distance_meters,
             client_ip = EXCLUDED.client_ip,
             location_name = EXCLUDED.location_name,
             verify_status = EXCLUDED.verify_status,
             verify_method = EXCLUDED.verify_method,
             out_of_range_reason = EXCLUDED.out_of_range_reason,
             note = CASE WHEN EXCLUDED.note <> '' THEN EXCLUDED.note ELSE hr_sa_attendance_logs.note END,
             device_uid = EXCLUDED.device_uid,
             device_label = EXCLUDED.device_label,
             device_match_status = EXCLUDED.device_match_status`,
          [
            meId,
            todayYmd,
            me.rule.ruleLabel,
            me.rule.startTime,
            me.rule.endTime,
            me.rule.dailyMinutes,
            me.rule.ruleSource,
            isHolidayWork,
            overtimeStatus,
            lat,
            lng,
            evalResult.distanceMeters,
            effectiveClientIp,
            evalResult.matchedLocationName,
            evalResult.verifyStatus,
            evalResult.verifyMethod,
            outOfRangeReason,
            punchNote,
            attemptedDeviceUid,
            attemptedDeviceLabel,
            deviceMatchStatus,
          ]
        );

        return NextResponse.json({
          success: true,
          punchType,
          verifyStatus: evalResult.verifyStatus,
          verifyMethod: evalResult.verifyMethod,
        });
      }

      if (punchType === "EARLY_LEAVE") {
        if (!existing || !existing.clock_in_at) {
          return NextResponse.json(
            {
              success: false,
              error: "금일 출근 기록이 없습니다. 출근 등록 후 조퇴 처리가 가능합니다.",
            },
            { status: 400 }
          );
        }
        if (existing.clock_out_at) {
          return NextResponse.json(
            { success: false, error: "이미 퇴근 또는 조퇴 처리가 완료되었습니다." },
            { status: 400 }
          );
        }
        if (!earlyLeaveReason) {
          return NextResponse.json(
            { success: false, error: "조퇴 등록 시 조퇴 사유 입력이 필요합니다." },
            { status: 400 }
          );
        }

        const nowIso = new Date().toISOString();
        const clockInIso = new Date(String(existing.clock_in_at)).toISOString();
        const { workMinutes, overtimeMinutes, nightMinutes } = calculateWorkMinutes(
          clockInIso,
          nowIso,
          me.rule.breakMinutes,
          me.rule.dailyMinutes
        );
        const isHolidayWork = isHolidayWorkDate(todayYmd, me.rule.workDays);
        const overtimeStatus: HrOvertimeStatus =
          overtimeMinutes > 0 || nightMinutes > 0 || isHolidayWork ? "PENDING" : "NONE";

        const prevOutReason = String(existing.out_of_range_reason || "").trim();
        let nextOutReason = prevOutReason;
        if (outOfRangeReason) {
          nextOutReason = prevOutReason
            ? `${prevOutReason} / ${outOfRangeReason}`
            : outOfRangeReason;
        }

        let nextVerifyStatus = String(
          existing.verify_status || "VERIFIED"
        ) as HrVerifyStatus;
        let nextVerifyMethod = String(
          existing.verify_method || "WIFI_IP"
        ) as HrVerifyMethod;

        if (evalResult.verifyStatus === "VERIFY_REQUIRED" && outOfRangeReason) {
          nextVerifyStatus = "VERIFY_REQUIRED";
          nextVerifyMethod = "OUT_OF_RANGE";
        }

        await pool.query(
          `UPDATE hr_sa_attendance_logs
           SET early_leave_at = $2::timestamptz,
               clock_out_at = $2::timestamptz,
               last_punch_type = 'EARLY_LEAVE',
               early_leave_reason = $3,
               scheduled_minutes = $4,
               rule_source = $5,
               work_minutes = $6,
               overtime_minutes = $7,
               night_minutes = $8,
               is_holiday_work = $9,
               overtime_status = $10,
               approved_overtime_minutes = 0,
               approved_night_minutes = 0,
               out_of_range_reason = $11,
               verify_status = $12,
               verify_method = $13
           WHERE id = $1`,
          [
            Number(existing.id),
            nowIso,
            earlyLeaveReason,
            me.rule.dailyMinutes,
            me.rule.ruleSource,
            workMinutes,
            overtimeMinutes,
            nightMinutes,
            isHolidayWork,
            overtimeStatus,
            nextOutReason,
            nextVerifyStatus,
            nextVerifyMethod,
          ]
        );

        return NextResponse.json({
          success: true,
          punchType,
          workMinutes,
          overtimeMinutes,
          nightMinutes,
          isHolidayWork,
          overtimeStatus,
        });
      }

      // CLOCK_OUT
      if (!existing || !existing.clock_in_at) {
        return NextResponse.json(
          {
            success: false,
            error: "금일 출근 기록이 없습니다. 출근 등록 후 퇴근 처리가 가능합니다.",
          },
          { status: 400 }
        );
      }

      const nowIso = new Date().toISOString();
      const clockInIso = new Date(String(existing.clock_in_at)).toISOString();
      const { workMinutes, overtimeMinutes, nightMinutes } = calculateWorkMinutes(
        clockInIso,
        nowIso,
        me.rule.breakMinutes,
        me.rule.dailyMinutes
      );
      const isHolidayWork = isHolidayWorkDate(todayYmd, me.rule.workDays);
      const overtimeStatus: HrOvertimeStatus =
        overtimeMinutes > 0 || nightMinutes > 0 || isHolidayWork ? "PENDING" : "NONE";

      const effectiveScheduledStart = String(
        existing.scheduled_start || me.rule.startTime || "09:00"
      );
      const effectiveScheduledEnd = String(
        existing.scheduled_end || me.rule.endTime || "18:00"
      );
      const isEarlyLeave = isEarlyLeaveClockOut(
        nowIso,
        todayYmd,
        effectiveScheduledStart,
        effectiveScheduledEnd
      );
      const finalPunchType: HrPunchType = isEarlyLeave ? "EARLY_LEAVE" : "CLOCK_OUT";

      const prevOutReason = String(existing.out_of_range_reason || "").trim();
      let nextOutReason = prevOutReason;
      if (outOfRangeReason) {
        nextOutReason = prevOutReason
          ? `${prevOutReason} / ${outOfRangeReason}`
          : outOfRangeReason;
      }

      let nextVerifyStatus = String(
        existing.verify_status || "VERIFIED"
      ) as HrVerifyStatus;
      let nextVerifyMethod = String(
        existing.verify_method || "WIFI_IP"
      ) as HrVerifyMethod;

      if (evalResult.verifyStatus === "VERIFY_REQUIRED" && outOfRangeReason) {
        nextVerifyStatus = "VERIFY_REQUIRED";
        nextVerifyMethod = "OUT_OF_RANGE";
      }

      await pool.query(
        `UPDATE hr_sa_attendance_logs
         SET early_leave_at = $2::timestamptz,
             clock_out_at = $3::timestamptz,
             last_punch_type = $4,
             scheduled_minutes = $5,
             rule_source = $6,
             work_minutes = $7,
             overtime_minutes = $8,
             night_minutes = $9,
             is_holiday_work = $10,
             overtime_status = $11,
             approved_overtime_minutes = 0,
             approved_night_minutes = 0,
             out_of_range_reason = $12,
             verify_status = $13,
             verify_method = $14,
             device_uid = COALESCE(NULLIF($15::text, ''), device_uid),
             device_label = COALESCE(NULLIF($16::text, ''), device_label),
             device_match_status = $17
         WHERE id = $1`,
        [
          Number(existing.id),
          isEarlyLeave ? nowIso : null,
          nowIso,
          finalPunchType,
          me.rule.dailyMinutes,
          me.rule.ruleSource,
          workMinutes,
          overtimeMinutes,
          nightMinutes,
          isHolidayWork,
          overtimeStatus,
          nextOutReason,
          nextVerifyStatus,
          nextVerifyMethod,
          attemptedDeviceUid,
          attemptedDeviceLabel,
          deviceMatchStatus,
        ]
      );

      return NextResponse.json({
        success: true,
        punchType: finalPunchType,
        isEarlyLeave,
        earlyLeaveAt: isEarlyLeave ? nowIso : null,
        workMinutes,
        overtimeMinutes,
        nightMinutes,
        isHolidayWork,
        overtimeStatus,
      });
    }

    if (action === "ADMIN_VERIFY") {
      if (!isManagerOrAdmin) {
        return NextResponse.json(
          { success: false, error: "관리자 권한이 필요합니다." },
          { status: 403 }
        );
      }

      const id = Number(body.id ?? body.logId ?? 0);
      const note = String(body.note || "").trim();
      if (!id) {
        return NextResponse.json(
          { success: false, error: "확정 대상 근태 ID가 필요합니다." },
          { status: 400 }
        );
      }

      const res = await pool.query(
        `UPDATE hr_sa_attendance_logs
         SET verify_status = 'VERIFIED',
             verify_method = 'ADMIN_MANUAL',
             verified_by_name = $2,
             verified_at = NOW(),
             note = COALESCE(NULLIF($3::text, ''), note)
         WHERE id = $1`,
        [id, me.name, note]
      );

      if ((res.rowCount ?? 0) === 0) {
        return NextResponse.json(
          { success: false, error: "대상 근태 기록을 찾을 수 없습니다." },
          { status: 404 }
        );
      }

      return NextResponse.json({ success: true });
    }

    if (action === "ADMIN_VERIFY_BATCH") {
      if (!isManagerOrAdmin) {
        return NextResponse.json(
          { success: false, error: "관리자 권한이 필요합니다." },
          { status: 403 }
        );
      }

      const rawIds = Array.isArray(body.ids)
        ? body.ids
        : Array.isArray(body.logIds)
        ? body.logIds
        : [];
      const ids = rawIds
        .map((v) => Number(v))
        .filter((n) => Number.isInteger(n) && n > 0);

      if (ids.length === 0) {
        return NextResponse.json(
          { success: false, error: "일괄 확정할 근태 기록을 선택해 주세요." },
          { status: 400 }
        );
      }

      const res = await pool.query(
        `UPDATE hr_sa_attendance_logs
         SET verify_status = 'VERIFIED',
             verify_method = 'ADMIN_MANUAL',
             verified_by_name = $2,
             verified_at = NOW()
         WHERE id = ANY($1::int[])`,
        [ids, me.name]
      );

      return NextResponse.json({
        success: true,
        updatedCount: res.rowCount ?? 0,
      });
    }

    if (action === "ADMIN_UPSERT") {
      if (!isManagerOrAdmin) {
        return NextResponse.json(
          { success: false, error: "관리자 권한이 필요합니다." },
          { status: 403 }
        );
      }

      const employeeId = Number(body.employeeId || 0);
      const workDate = String(body.workDate || "").trim();
      const clockInTime = String(body.clockInTime || "").trim();
      const earlyLeaveTime = String(body.earlyLeaveTime || "").trim();
      const clockOutTime = String(body.clockOutTime || "").trim();
      const verifyStatus: HrVerifyStatus =
        String(body.verifyStatus || "VERIFIED") === "VERIFY_REQUIRED"
          ? "VERIFY_REQUIRED"
          : "VERIFIED";
      const note = String(body.note || "").trim();

      if (
        !employeeId ||
        !/^\d{4}-\d{2}-\d{2}$/.test(workDate) ||
        !/^\d{2}:\d{2}$/.test(clockInTime)
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "대상 구성원, 근무일자(YYYY-MM-DD), 출근시각(HH:MM)을 정확히 입력해 주세요.",
          },
          { status: 400 }
        );
      }

      const targetEmp = await loadEmployeeWorkRule(pool, employeeId, false);
      if (!targetEmp) {
        return NextResponse.json(
          { success: false, error: "대상 구성원을 찾을 수 없습니다." },
          { status: 404 }
        );
      }

      const clockInIso = `${workDate}T${clockInTime}:00+09:00`;
      const earlyLeaveIso = /^\d{2}:\d{2}$/.test(earlyLeaveTime)
        ? `${workDate}T${earlyLeaveTime}:00+09:00`
        : null;
      const clockOutIso = /^\d{2}:\d{2}$/.test(clockOutTime)
        ? `${workDate}T${clockOutTime}:00+09:00`
        : earlyLeaveIso;

      const lastPunchType: HrPunchType = earlyLeaveIso
        ? "EARLY_LEAVE"
        : clockOutIso
        ? "CLOCK_OUT"
        : "CLOCK_IN";

      const { workMinutes, overtimeMinutes, nightMinutes } = calculateWorkMinutes(
        clockInIso,
        clockOutIso,
        targetEmp.rule.breakMinutes,
        targetEmp.rule.dailyMinutes
      );
      const isHolidayWork = isHolidayWorkDate(workDate, targetEmp.rule.workDays);
      const overtimeStatus: HrOvertimeStatus =
        overtimeMinutes > 0 || nightMinutes > 0 || isHolidayWork ? "PENDING" : "NONE";

      await pool.query(
        `INSERT INTO hr_sa_attendance_logs (
           employee_id,
           work_date,
           schedule_name,
           scheduled_start,
           scheduled_end,
           scheduled_minutes,
           rule_source,
           clock_in_at,
           early_leave_at,
           clock_out_at,
           last_punch_type,
           work_minutes,
           overtime_minutes,
           night_minutes,
           is_holiday_work,
           overtime_status,
           approved_overtime_minutes,
           approved_night_minutes,
           client_ip,
           location_name,
           verify_status,
           verify_method,
           verified_by_name,
           verified_at,
           note
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8::timestamptz, $9::timestamptz, $10::timestamptz,
           $11, $12, $13, $14, $15, $16, 0, 0, $17, '관리자 수기보정', $18, 'ADMIN_MANUAL', $19, NOW(), $20
         )
         ON CONFLICT (employee_id, work_date) DO UPDATE SET
           schedule_name = EXCLUDED.schedule_name,
           scheduled_start = EXCLUDED.scheduled_start,
           scheduled_end = EXCLUDED.scheduled_end,
           scheduled_minutes = EXCLUDED.scheduled_minutes,
           rule_source = EXCLUDED.rule_source,
           clock_in_at = EXCLUDED.clock_in_at,
           early_leave_at = EXCLUDED.early_leave_at,
           clock_out_at = EXCLUDED.clock_out_at,
           last_punch_type = EXCLUDED.last_punch_type,
           work_minutes = EXCLUDED.work_minutes,
           overtime_minutes = EXCLUDED.overtime_minutes,
           night_minutes = EXCLUDED.night_minutes,
           is_holiday_work = EXCLUDED.is_holiday_work,
           overtime_status = EXCLUDED.overtime_status,
           approved_overtime_minutes = 0,
           approved_night_minutes = 0,
           verify_status = EXCLUDED.verify_status,
           verify_method = 'ADMIN_MANUAL',
           verified_by_name = EXCLUDED.verified_by_name,
           verified_at = NOW(),
           note = EXCLUDED.note`,
        [
          employeeId,
          workDate,
          targetEmp.rule.ruleLabel,
          targetEmp.rule.startTime,
          targetEmp.rule.endTime,
          targetEmp.rule.dailyMinutes,
          targetEmp.rule.ruleSource,
          clockInIso,
          earlyLeaveIso,
          clockOutIso,
          lastPunchType,
          workMinutes,
          overtimeMinutes,
          nightMinutes,
          isHolidayWork,
          overtimeStatus,
          clientIp,
          verifyStatus,
          me.name,
          note,
        ]
      );

      return NextResponse.json({ success: true });
    }

    if (action === "ADMIN_OVERTIME_DECIDE") {
      if (!isManagerOrAdmin) {
        return NextResponse.json(
          { success: false, error: "관리자 권한이 필요합니다." },
          { status: 403 }
        );
      }

      const decision = String(body.decision || "").trim().toUpperCase();
      if (decision !== "APPROVED" && decision !== "REJECTED") {
        return NextResponse.json(
          { success: false, error: "결정 구분(APPROVED/REJECTED)을 확인해 주세요." },
          { status: 400 }
        );
      }

      const note = String(body.note || "").trim();
      const rawIds = Array.isArray(body.ids)
        ? body.ids
        : Array.isArray(body.logIds)
        ? body.logIds
        : [];
      const ids = rawIds
        .map((v) => Number(v))
        .filter((n) => Number.isInteger(n) && n > 0);
      const id = Number(body.id ?? body.logId ?? 0);

      if (ids.length > 0) {
        const res =
          decision === "APPROVED"
            ? await pool.query(
                `UPDATE hr_sa_attendance_logs
                 SET overtime_status = 'APPROVED',
                     approved_overtime_minutes = overtime_minutes,
                     approved_night_minutes = night_minutes,
                     overtime_decided_by = $2,
                     overtime_decided_at = NOW(),
                     overtime_decision_note = $3
                 WHERE id = ANY($1::int[])`,
                [ids, me.name, note]
              )
            : await pool.query(
                `UPDATE hr_sa_attendance_logs
                 SET overtime_status = 'REJECTED',
                     approved_overtime_minutes = 0,
                     approved_night_minutes = 0,
                     overtime_decided_by = $2,
                     overtime_decided_at = NOW(),
                     overtime_decision_note = $3
                 WHERE id = ANY($1::int[])`,
                [ids, me.name, note]
              );

        return NextResponse.json({
          success: true,
          decision,
          updatedCount: res.rowCount ?? 0,
        });
      }

      if (id <= 0) {
        return NextResponse.json(
          { success: false, error: "초과근무 결정 대상 근태 ID가 필요합니다." },
          { status: 400 }
        );
      }

      const rowRes = await pool.query<{
        id: number;
        overtime_minutes: number;
        night_minutes: number;
      }>(
        `SELECT id, overtime_minutes, night_minutes
         FROM hr_sa_attendance_logs
         WHERE id = $1
         LIMIT 1`,
        [id]
      );
      const row = rowRes.rows[0];
      if (!row) {
        return NextResponse.json(
          { success: false, error: "대상 근태 기록을 찾을 수 없습니다." },
          { status: 404 }
        );
      }

      const approvedOt =
        decision === "APPROVED"
          ? body.approvedOvertimeMinutes !== undefined &&
            body.approvedOvertimeMinutes !== null &&
            String(body.approvedOvertimeMinutes) !== ""
            ? Math.max(0, Math.round(Number(body.approvedOvertimeMinutes)))
            : Number(row.overtime_minutes || 0)
          : 0;

      const approvedNight =
        decision === "APPROVED"
          ? body.approvedNightMinutes !== undefined &&
            body.approvedNightMinutes !== null &&
            String(body.approvedNightMinutes) !== ""
            ? Math.max(0, Math.round(Number(body.approvedNightMinutes)))
            : Number(row.night_minutes || 0)
          : 0;

      await pool.query(
        `UPDATE hr_sa_attendance_logs
         SET overtime_status = $2,
             approved_overtime_minutes = $3,
             approved_night_minutes = $4,
             overtime_decided_by = $5,
             overtime_decided_at = NOW(),
             overtime_decision_note = $6
         WHERE id = $1`,
        [id, decision, approvedOt, approvedNight, me.name, note]
      );

      return NextResponse.json({
        success: true,
        id,
        decision,
        approvedOvertimeMinutes: approvedOt,
        approvedNightMinutes: approvedNight,
      });
    }

    if (action === "AUDIT_FRAUD") {
      if (!isManagerOrAdmin) {
        return NextResponse.json(
          { success: false, error: "부정근태 자동검사는 인사담당자 또는 관리자 권한이 필요합니다." },
          { status: 403 }
        );
      }

      const rawYm = String(body.yearMonth || "").trim();
      const ym = /^\d{4}-\d{2}$/.test(rawYm)
        ? rawYm
        : getKstTodayYmd().slice(0, 7);
      const companyId =
        body.companyId !== null &&
        body.companyId !== undefined &&
        String(body.companyId) !== "" &&
        String(body.companyId) !== "ALL" &&
        Number(body.companyId) > 0
          ? Number(body.companyId)
          : null;

      const [logsRes, attemptRes, changeRes] = await Promise.all([
        pool.query<{
          id: number;
          employee_id: number;
          employee_no: string;
          employee_name: string;
          department_name: string;
          work_date: string;
          clock_in_at: Date | string | null;
          clock_out_at: Date | string | null;
          work_minutes: number;
          client_ip: string;
          location_name: string;
          distance_meters: number | null;
          verify_status: string;
          verify_method: string;
          device_uid: string;
          device_label: string;
          device_match_status: string;
          registered_device_uid: string;
        }>(
          `SELECT a.id, a.employee_id, e.employee_no, e.name AS employee_name,
                  COALESCE(d.name, '미배정') AS department_name,
                  a.work_date, a.clock_in_at, a.clock_out_at, a.work_minutes,
                  a.client_ip, a.location_name, a.distance_meters,
                  a.verify_status, a.verify_method,
                  COALESCE(a.device_uid, '') AS device_uid,
                  COALESCE(a.device_label, '') AS device_label,
                  COALESCE(a.device_match_status, 'UNREGISTERED') AS device_match_status,
                  COALESCE(e.registered_device_uid, '') AS registered_device_uid
           FROM hr_sa_attendance_logs a
           JOIN hr_sa_employees e ON e.id = a.employee_id
           LEFT JOIN hr_sa_departments d ON d.id = e.department_id
           WHERE a.work_date LIKE $1
             AND ($2::int IS NULL OR e.company_id = $2::int)
           ORDER BY a.work_date DESC, a.id DESC`,
          [`${ym}%`, companyId]
        ),
        pool.query<{
          id: number;
          employee_id: number;
          employee_no: string;
          employee_name: string;
          department_name: string;
          punch_type: string;
          block_reason: string;
          registered_device_uid: string;
          attempted_device_uid: string;
          attempted_device_label: string;
          device_owner_name: string;
          client_ip: string;
          detail_message: string;
          created_at: Date | string;
        }>(
          `SELECT l.id, l.employee_id, e.employee_no, e.name AS employee_name,
                  COALESCE(d.name, '미배정') AS department_name,
                  l.punch_type, l.block_reason, l.registered_device_uid,
                  l.attempted_device_uid, l.attempted_device_label,
                  l.device_owner_name, l.client_ip, l.detail_message, l.created_at
           FROM hr_sa_punch_attempt_logs l
           JOIN hr_sa_employees e ON e.id = l.employee_id
           LEFT JOIN hr_sa_departments d ON d.id = e.department_id
           WHERE to_char(l.created_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM') = $1
             AND ($2::int IS NULL OR e.company_id = $2::int)
           ORDER BY l.created_at DESC`,
          [ym, companyId]
        ),
        pool.query<{
          employee_id: number;
          employee_no: string;
          employee_name: string;
          department_name: string;
          change_count: string;
          latest_at: Date | string;
          devices: string;
        }>(
          `SELECT c.employee_id, e.employee_no, e.name AS employee_name,
                  COALESCE(d.name, '미배정') AS department_name,
                  COUNT(*)::text AS change_count,
                  MAX(c.created_at) AS latest_at,
                  STRING_AGG(DISTINCT c.new_device_uid, ', ') AS devices
           FROM hr_sa_device_change_logs c
           JOIN hr_sa_employees e ON e.id = c.employee_id
           LEFT JOIN hr_sa_departments d ON d.id = e.department_id
           WHERE c.action_type = 'CHANGE'
             AND to_char(c.created_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM') = $1
             AND ($2::int IS NULL OR e.company_id = $2::int)
           GROUP BY c.employee_id, e.employee_no, e.name, d.name
           HAVING COUNT(*) >= 2
           ORDER BY COUNT(*) DESC`,
          [ym, companyId]
        ),
      ]);

      interface FraudFinding {
        id: string;
        severity: "HIGH" | "MEDIUM";
        ruleCode: string;
        ruleLabel: string;
        employeeNo: string;
        employeeName: string;
        departmentName: string;
        occurredAt: string;
        evidence: string;
      }

      const findings: FraudFinding[] = [];

      // 1. 동일 단말기 복수 계정 출퇴근 교차 대조 (대리 출퇴근 핵심)
      const byDevice = new Map<
        string,
        {
          empMap: Map<number, { no: string; name: string; dept: string }>;
          dates: Set<string>;
          label: string;
        }
      >();
      for (const r of logsRes.rows) {
        if (!r.device_uid) continue;
        const entry = byDevice.get(r.device_uid) ?? {
          empMap: new Map(),
          dates: new Set(),
          label: r.device_label || "",
        };
        entry.empMap.set(Number(r.employee_id), {
          no: r.employee_no,
          name: r.employee_name,
          dept: r.department_name,
        });
        entry.dates.add(r.work_date);
        byDevice.set(r.device_uid, entry);
      }
      for (const [devUid, info] of byDevice.entries()) {
        if (info.empMap.size >= 2) {
          const members = Array.from(info.empMap.values());
          const names = members.map((m) => `${m.name}(${m.no})`).join(", ");
          findings.push({
            id: `SHARED_LOG-${devUid}`,
            severity: "HIGH",
            ruleCode: "SHARED_DEVICE_LOG",
            ruleLabel: "동일 단말기 복수 계정 사용",
            employeeNo: members[0].no,
            employeeName: `${members[0].name} 외 ${members.length - 1}명`,
            departmentName: members[0].dept,
            occurredAt: Array.from(info.dates).sort().slice(-1)[0] || ym,
            evidence: `단말ID ${devUid}(${info.label || "단말"})에서 ${members.length}명 출퇴근 기록: ${names}`,
          });
        }
      }

      // 2. 차단된 부정 출퇴근 시도 이력 (타인기기 공유 / 단말불일치 / 생체실패)
      for (const a of attemptRes.rows) {
        const kst = new Date(new Date(a.created_at).getTime() + 9 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 16)
          .replace("T", " ");
        const label =
          a.block_reason === "SHARED_DEVICE"
            ? "타인 단말기 대리시도 차단"
            : a.block_reason === "BIOMETRIC_FAILED"
            ? "생체인증 미통과 차단"
            : "등록 단말기 불일치 차단";
        findings.push({
          id: `BLOCKED-${a.id}`,
          severity: "HIGH",
          ruleCode: "BLOCKED_ATTEMPT",
          ruleLabel: label,
          employeeNo: a.employee_no,
          employeeName: a.employee_name,
          departmentName: a.department_name,
          occurredAt: kst,
          evidence: `${a.detail_message}${a.device_owner_name ? ` [단말소유자: ${a.device_owner_name}]` : ""} · IP ${a.client_ip || "-"}`,
        });
      }

      // 3. 월 2회 이상 빈번한 기기변경 (기기 돌려쓰기 우회 의심)
      for (const c of changeRes.rows) {
        const kst = new Date(new Date(c.latest_at).getTime() + 9 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 16)
          .replace("T", " ");
        findings.push({
          id: `DEV_CHG-${c.employee_id}`,
          severity: "HIGH",
          ruleCode: "FREQUENT_DEVICE_CHANGE",
          ruleLabel: "빈번한 기기변경 의심",
          employeeNo: c.employee_no,
          employeeName: c.employee_name,
          departmentName: c.department_name,
          occurredAt: kst,
          evidence: `${ym} 중 기기변경 ${c.change_count}회 반복 (변경 단말: ${c.devices || "-"})`,
        });
      }

      // 4. 등록 단말기 불일치 또는 미등록 단말 출퇴근
      const unregByEmp = new Map<
        number,
        { no: string; name: string; dept: string; count: number; latestDate: string; mismatch: boolean }
      >();
      for (const r of logsRes.rows) {
        const isMismatch =
          r.device_match_status === "DEVICE_MISMATCH" ||
          r.device_match_status === "SHARED_DEVICE" ||
          Boolean(r.registered_device_uid && r.device_uid && r.registered_device_uid !== r.device_uid);
        const isUnreg = r.device_match_status === "UNREGISTERED" || !r.device_uid;
        if (!isMismatch && !isUnreg) continue;
        const empId = Number(r.employee_id);
        const cur = unregByEmp.get(empId) ?? {
          no: r.employee_no,
          name: r.employee_name,
          dept: r.department_name,
          count: 0,
          latestDate: r.work_date,
          mismatch: false,
        };
        cur.count += 1;
        if (isMismatch) cur.mismatch = true;
        if (r.work_date > cur.latestDate) cur.latestDate = r.work_date;
        unregByEmp.set(empId, cur);
      }
      for (const [empId, info] of unregByEmp.entries()) {
        findings.push({
          id: `DEV_STAT-${empId}`,
          severity: info.mismatch ? "HIGH" : "MEDIUM",
          ruleCode: "UNREGISTERED_OR_MISMATCH",
          ruleLabel: info.mismatch ? "등록 단말기 불일치 기록" : "단말기 미등록 출퇴근",
          employeeNo: info.no,
          employeeName: info.name,
          departmentName: info.dept,
          occurredAt: info.latestDate,
          evidence: `${ym} 중 ${info.mismatch ? "불일치" : "미등록 단말"} 출퇴근 ${info.count}건 (기기등록 필요)`,
        });
      }

      // 5. 허용범위 외(GPS 이탈) 2회 이상 반복
      const outByEmp = new Map<
        number,
        { no: string; name: string; dept: string; count: number; latestDate: string; maxDist: number }
      >();
      for (const r of logsRes.rows) {
        if (r.verify_status !== "VERIFY_REQUIRED" && r.verify_method !== "OUT_OF_RANGE") {
          continue;
        }
        const empId = Number(r.employee_id);
        const cur = outByEmp.get(empId) ?? {
          no: r.employee_no,
          name: r.employee_name,
          dept: r.department_name,
          count: 0,
          latestDate: r.work_date,
          maxDist: 0,
        };
        cur.count += 1;
        if (r.distance_meters !== null && r.distance_meters > cur.maxDist) {
          cur.maxDist = r.distance_meters;
        }
        if (r.work_date > cur.latestDate) cur.latestDate = r.work_date;
        outByEmp.set(empId, cur);
      }
      for (const [empId, info] of outByEmp.entries()) {
        if (info.count >= 2) {
          findings.push({
            id: `OOR-${empId}`,
            severity: "MEDIUM",
            ruleCode: "REPEATED_OUT_OF_RANGE",
            ruleLabel: "허용범위 외 반복 등록",
            employeeNo: info.no,
            employeeName: info.name,
            departmentName: info.dept,
            occurredAt: info.latestDate,
            evidence: `${ym} 중 확인필요(범위 외) ${info.count}건${info.maxDist > 0 ? ` · 최대 이탈거리 ${info.maxDist}m` : ""}`,
          });
        }
      }

      // 6. 초단기 출퇴근 (출근 후 10분 이내 즉시 퇴근)
      for (const r of logsRes.rows) {
        if (!r.clock_in_at || !r.clock_out_at) continue;
        const diffMin = Math.round(
          (new Date(r.clock_out_at).getTime() - new Date(r.clock_in_at).getTime()) / 60000
        );
        if (diffMin >= 0 && diffMin <= 10) {
          findings.push({
            id: `SHORT-${r.id}`,
            severity: "MEDIUM",
            ruleCode: "ABNORMAL_SHORT_SHIFT",
            ruleLabel: "초단기 출퇴근 (10분 이내)",
            employeeNo: r.employee_no,
            employeeName: r.employee_name,
            departmentName: r.department_name,
            occurredAt: r.work_date,
            evidence: `출근 후 ${diffMin}분 만에 퇴근 기록 · IP ${r.client_ip || "-"} · 단말 ${r.device_uid || "미식별"}`,
          });
        }
      }

      findings.sort((a, b) => {
        if (a.severity !== b.severity) return a.severity === "HIGH" ? -1 : 1;
        return b.occurredAt.localeCompare(a.occurredAt);
      });

      const highCount = findings.filter((f) => f.severity === "HIGH").length;
      const mediumCount = findings.filter((f) => f.severity === "MEDIUM").length;

      return NextResponse.json({
        success: true,
        yearMonth: ym,
        scannedLogs: logsRes.rows.length,
        scannedAttempts: attemptRes.rows.length,
        highCount,
        mediumCount,
        findings,
      });
    }

    return NextResponse.json(
      { success: false, error: "지원하지 않는 요청 구분입니다." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/hr/attendance]", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "근태 처리 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

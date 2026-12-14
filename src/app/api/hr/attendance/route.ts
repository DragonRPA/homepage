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
} from "@/lib/hrStandaloneDomain";
import type {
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
    const meRes = await pool.query<{
      id: number;
      name: string;
      role_code: string;
      employment_status: string;
      schedule_name: string;
      scheduled_start: string;
      scheduled_end: string;
      break_minutes: number;
    }>(
      `SELECT
         e.id,
         e.name,
         e.role_code,
         e.employment_status,
         COALESCE(s.name, '표준 고정근무 (09:00~18:00)') AS schedule_name,
         COALESCE(s.start_time, '09:00') AS scheduled_start,
         COALESCE(s.end_time, '18:00') AS scheduled_end,
         COALESCE(s.break_minutes, 60) AS break_minutes
       FROM hr_sa_employees e
       LEFT JOIN hr_sa_work_schedules s ON s.id = e.schedule_id
       WHERE e.id = $1 AND e.employment_status <> 'RESIGNED'
       LIMIT 1`,
      [session.uid]
    );

    const me = meRes.rows[0];
    if (!me) {
      return NextResponse.json(
        { success: false, error: "유효하지 않은 사용자 계정입니다." },
        { status: 401 }
      );
    }

    const meId = Number(me.id);
    const meRole = String(me.role_code || "EMPLOYEE").toUpperCase() as HrRoleCode;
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

      const locRes = await pool.query(
        `SELECT * FROM hr_sa_work_locations ORDER BY id ASC`
      );
      const locations: HrWorkLocation[] = locRes.rows.map((r) => ({
        id: Number(r.id),
        name: String(r.name || ""),
        address: String(r.address || ""),
        latitude: Number(r.latitude || 0),
        longitude: Number(r.longitude || 0),
        radiusMeters: Number(r.radius_meters || 250),
        allowedIps: String(r.allowed_ips || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        wifiSsids: String(r.wifi_ssids || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        wifiNote: String(r.wifi_note || ""),
        isActive: Boolean(r.is_active),
      }));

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

      const evalResult = evaluateAttendanceVerification({
        lat,
        lng,
        clientIp: effectiveClientIp,
        locations,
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

        await pool.query(
          `INSERT INTO hr_sa_attendance_logs (
             employee_id,
             work_date,
             schedule_name,
             scheduled_start,
             scheduled_end,
             clock_in_at,
             last_punch_type,
             work_minutes,
             overtime_minutes,
             clock_in_lat,
             clock_in_lng,
             distance_meters,
             client_ip,
             location_name,
             verify_status,
             verify_method,
             out_of_range_reason,
             note
           ) VALUES (
             $1, $2, $3, $4, $5, NOW(), 'CLOCK_IN', 0, 0, $6, $7, $8, $9, $10, $11, $12, $13, $14
           )
           ON CONFLICT (employee_id, work_date) DO UPDATE SET
             schedule_name = EXCLUDED.schedule_name,
             scheduled_start = EXCLUDED.scheduled_start,
             scheduled_end = EXCLUDED.scheduled_end,
             clock_in_at = NOW(),
             last_punch_type = 'CLOCK_IN',
             clock_in_lat = EXCLUDED.clock_in_lat,
             clock_in_lng = EXCLUDED.clock_in_lng,
             distance_meters = EXCLUDED.distance_meters,
             client_ip = EXCLUDED.client_ip,
             location_name = EXCLUDED.location_name,
             verify_status = EXCLUDED.verify_status,
             verify_method = EXCLUDED.verify_method,
             out_of_range_reason = EXCLUDED.out_of_range_reason,
             note = CASE WHEN EXCLUDED.note <> '' THEN EXCLUDED.note ELSE hr_sa_attendance_logs.note END`,
          [
            meId,
            todayYmd,
            me.schedule_name,
            me.scheduled_start,
            me.scheduled_end,
            lat,
            lng,
            evalResult.distanceMeters,
            effectiveClientIp,
            evalResult.matchedLocationName,
            evalResult.verifyStatus,
            evalResult.verifyMethod,
            outOfRangeReason,
            punchNote,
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
        const { workMinutes, overtimeMinutes } = calculateWorkMinutes(
          clockInIso,
          nowIso,
          Number(me.break_minutes || 60)
        );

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
               work_minutes = $4,
               overtime_minutes = $5,
               out_of_range_reason = $6,
               verify_status = $7,
               verify_method = $8
           WHERE id = $1`,
          [
            Number(existing.id),
            nowIso,
            earlyLeaveReason,
            workMinutes,
            overtimeMinutes,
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
      const { workMinutes, overtimeMinutes } = calculateWorkMinutes(
        clockInIso,
        nowIso,
        Number(me.break_minutes || 60)
      );

      await pool.query(
        `UPDATE hr_sa_attendance_logs
         SET clock_out_at = $2::timestamptz,
             last_punch_type = 'CLOCK_OUT',
             work_minutes = $3,
             overtime_minutes = $4
         WHERE id = $1`,
        [Number(existing.id), nowIso, workMinutes, overtimeMinutes]
      );

      return NextResponse.json({
        success: true,
        punchType,
        workMinutes,
        overtimeMinutes,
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
             note = CASE WHEN $3 <> '' THEN $3 ELSE note END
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

      const empRes = await pool.query<{
        id: number;
        schedule_name: string;
        scheduled_start: string;
        scheduled_end: string;
        break_minutes: number;
      }>(
        `SELECT
           e.id,
           COALESCE(s.name, '표준 고정근무 (09:00~18:00)') AS schedule_name,
           COALESCE(s.start_time, '09:00') AS scheduled_start,
           COALESCE(s.end_time, '18:00') AS scheduled_end,
           COALESCE(s.break_minutes, 60) AS break_minutes
         FROM hr_sa_employees e
         LEFT JOIN hr_sa_work_schedules s ON s.id = e.schedule_id
         WHERE e.id = $1
         LIMIT 1`,
        [employeeId]
      );
      const targetEmp = empRes.rows[0];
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

      const { workMinutes, overtimeMinutes } = calculateWorkMinutes(
        clockInIso,
        clockOutIso,
        Number(targetEmp.break_minutes || 60)
      );

      await pool.query(
        `INSERT INTO hr_sa_attendance_logs (
           employee_id,
           work_date,
           schedule_name,
           scheduled_start,
           scheduled_end,
           clock_in_at,
           early_leave_at,
           clock_out_at,
           last_punch_type,
           work_minutes,
           overtime_minutes,
           client_ip,
           location_name,
           verify_status,
           verify_method,
           verified_by_name,
           verified_at,
           note
         ) VALUES (
           $1, $2, $3, $4, $5, $6::timestamptz, $7::timestamptz, $8::timestamptz,
           $9, $10, $11, $12, '관리자 수기보정', $13, 'ADMIN_MANUAL', $14, NOW(), $15
         )
         ON CONFLICT (employee_id, work_date) DO UPDATE SET
           schedule_name = EXCLUDED.schedule_name,
           scheduled_start = EXCLUDED.scheduled_start,
           scheduled_end = EXCLUDED.scheduled_end,
           clock_in_at = EXCLUDED.clock_in_at,
           early_leave_at = EXCLUDED.early_leave_at,
           clock_out_at = EXCLUDED.clock_out_at,
           last_punch_type = EXCLUDED.last_punch_type,
           work_minutes = EXCLUDED.work_minutes,
           overtime_minutes = EXCLUDED.overtime_minutes,
           verify_status = EXCLUDED.verify_status,
           verify_method = 'ADMIN_MANUAL',
           verified_by_name = EXCLUDED.verified_by_name,
           verified_at = NOW(),
           note = EXCLUDED.note`,
        [
          employeeId,
          workDate,
          targetEmp.schedule_name,
          targetEmp.scheduled_start,
          targetEmp.scheduled_end,
          clockInIso,
          earlyLeaveIso,
          clockOutIso,
          lastPunchType,
          workMinutes,
          overtimeMinutes,
          clientIp,
          verifyStatus,
          me.name,
          note,
        ]
      );

      return NextResponse.json({ success: true });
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

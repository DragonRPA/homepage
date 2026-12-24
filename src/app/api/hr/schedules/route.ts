import { NextResponse } from "next/server";
import {
  ensureHrStandaloneSchema,
  syncWorkLocationDepartments,
} from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import type {
  HrEmploymentType,
  HrRoleCode,
  HrScheduleType,
  HrWageType,
} from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

const VALID_SCHEDULE_TYPES = new Set<HrScheduleType>([
  "FIXED",
  "STAGGERED",
  "FLEXIBLE",
]);

const VALID_EMPLOYMENT_TYPES = new Set<HrEmploymentType>([
  "REGULAR",
  "CONTRACT",
  "PART_TIME",
  "SHORT_TIME",
  "DAILY",
]);

const VALID_WAGE_TYPES = new Set<HrWageType>([
  "MONTHLY",
  "HOURLY",
  "DAILY",
  "COMPREHENSIVE",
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
    const meRes = await pool.query<{ role_code: string }>(
      `SELECT role_code FROM hr_sa_employees WHERE id = $1 AND employment_status <> 'RESIGNED' LIMIT 1`,
      [session.uid]
    );
    const meRole = String(
      meRes.rows[0]?.role_code || ""
    ).toUpperCase() as HrRoleCode;
    if (meRole !== "ADMIN" && meRole !== "MANAGER") {
      return NextResponse.json(
        { success: false, error: "스케줄 및 근무지 관리는 관리자 권한이 필요합니다." },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "").toUpperCase();

    if (action === "SAVE_SCHEDULE") {
      const id = Number(body.id ?? body.scheduleId ?? 0);
      const name = String(body.name || "").trim();
      const rawType = String(
        body.scheduleType || "FIXED"
      ).toUpperCase() as HrScheduleType;
      const scheduleType: HrScheduleType = VALID_SCHEDULE_TYPES.has(rawType)
        ? rawType
        : "FIXED";
      const startTime = String(body.startTime || "09:00").trim();
      const endTime = String(body.endTime || "18:00").trim();
      const breakMinutes = Math.max(0, Math.round(Number(body.breakMinutes ?? 60)));
      const workDays = String(body.workDays || "월,화,수,목,금").trim();
      const weeklyHours = Math.max(1, Number(body.weeklyHours ?? 40));
      const isDefault = Boolean(body.isDefault);

      if (!name || !/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) {
        return NextResponse.json(
          {
            success: false,
            error: "스케줄 명칭과 출퇴근 시간(HH:MM)을 정확히 입력해 주세요.",
          },
          { status: 400 }
        );
      }

      if (isDefault) {
        await pool.query(
          `UPDATE hr_sa_work_schedules SET is_default = FALSE WHERE is_default = TRUE`
        );
      }

      if (id > 0) {
        const upd = await pool.query<{ id: number }>(
          `UPDATE hr_sa_work_schedules
           SET name = $2,
               schedule_type = $3,
               start_time = $4,
               end_time = $5,
               break_minutes = $6,
               work_days = $7,
               weekly_hours = $8,
               is_default = $9
           WHERE id = $1
           RETURNING id`,
          [
            id,
            name,
            scheduleType,
            startTime,
            endTime,
            breakMinutes,
            workDays,
            weeklyHours,
            isDefault,
          ]
        );
        if ((upd.rowCount ?? 0) === 0) {
          return NextResponse.json(
            { success: false, error: "수정할 근무 스케줄을 찾을 수 없습니다." },
            { status: 404 }
          );
        }
        return NextResponse.json({ success: true, id: Number(upd.rows[0].id) });
      }

      const ins = await pool.query<{ id: number }>(
        `INSERT INTO hr_sa_work_schedules (
           name, schedule_type, start_time, end_time, break_minutes, work_days, weekly_hours, is_default
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          name,
          scheduleType,
          startTime,
          endTime,
          breakMinutes,
          workDays,
          weeklyHours,
          isDefault,
        ]
      );
      return NextResponse.json({ success: true, id: Number(ins.rows[0].id) });
    }

    if (action === "ASSIGN_SCHEDULE") {
      const scheduleId = Number(body.scheduleId || 0);
      const rawIds = Array.isArray(body.employeeIds) ? body.employeeIds : [];
      const employeeIds = rawIds
        .map((v) => Number(v))
        .filter((n) => Number.isInteger(n) && n > 0);

      if (!scheduleId || employeeIds.length === 0) {
        return NextResponse.json(
          {
            success: false,
            error: "배정할 스케줄과 대상 구성원을 선택해 주세요.",
          },
          { status: 400 }
        );
      }

      const schCheck = await pool.query(
        `SELECT id FROM hr_sa_work_schedules WHERE id = $1 LIMIT 1`,
        [scheduleId]
      );
      if (schCheck.rows.length === 0) {
        return NextResponse.json(
          { success: false, error: "존재하지 않는 근무 스케줄입니다." },
          { status: 404 }
        );
      }

      const res = await pool.query(
        `UPDATE hr_sa_employees
         SET schedule_id = $1
         WHERE id = ANY($2::int[])`,
        [scheduleId, employeeIds]
      );

      return NextResponse.json({
        success: true,
        updatedCount: res.rowCount ?? 0,
      });
    }

    if (action === "ASSIGN_WORK_LOCATIONS") {
      const rawEmpIds = Array.isArray(body.employeeIds) ? body.employeeIds : [];
      const employeeIds = Array.from(
        new Set(
          rawEmpIds
            .map((v) => Number(v))
            .filter((n) => Number.isInteger(n) && n > 0)
        )
      );
      if (employeeIds.length === 0) {
        return NextResponse.json(
          {
            success: false,
            error: "근무지를 배정할 대상 구성원을 선택해 주세요.",
          },
          { status: 400 }
        );
      }

      const rawLocIds = Array.isArray(body.workLocationIds)
        ? body.workLocationIds
        : [];
      const workLocationIds: number[] = [];
      for (const v of rawLocIds) {
        const n = Number(v);
        if (Number.isInteger(n) && n > 0 && !workLocationIds.includes(n)) {
          workLocationIds.push(n);
        }
      }

      if (workLocationIds.length > 0) {
        const locCheck = await pool.query<{ id: number }>(
          `SELECT id FROM hr_sa_work_locations WHERE id = ANY($1::int[])`,
          [workLocationIds]
        );
        const foundSet = new Set(locCheck.rows.map((r) => Number(r.id)));
        const missing = workLocationIds.filter((id) => !foundSet.has(id));
        if (missing.length > 0) {
          return NextResponse.json(
            {
              success: false,
              error: `존재하지 않는 근무지 ID가 포함되어 있습니다: ${missing.join(", ")}`,
            },
            { status: 404 }
          );
        }
      }

      const primaryLocationId = workLocationIds[0] ?? null;
      const workLocationIdsCsv = workLocationIds.join(",");

      const res = await pool.query(
        `UPDATE hr_sa_employees
         SET work_location_id = $1::int,
             work_location_ids = $2::text
         WHERE id = ANY($3::int[])`,
        [primaryLocationId, workLocationIdsCsv, employeeIds]
      );

      return NextResponse.json({
        success: true,
        updatedCount: res.rowCount ?? 0,
        primaryLocationId,
        workLocationIds,
      });
    }

    if (action === "SAVE_LOCATION") {
      const id = Number(body.id ?? body.locationId ?? 0);
      const companyId =
        body.companyId !== null &&
        body.companyId !== undefined &&
        String(body.companyId) !== "" &&
        Number(body.companyId) > 0
          ? Number(body.companyId)
          : null;
      const name = String(body.name || "").trim();
      const address = String(body.address || "").trim();
      const latitude = Number(body.latitude);
      const longitude = Number(body.longitude);
      const radiusMeters = Math.max(10, Math.round(Number(body.radiusMeters ?? 30)));
      const isActive = body.isActive !== undefined ? Boolean(body.isActive) : true;

      let allowedIpsText = "";
      if (Array.isArray(body.allowedIps)) {
        allowedIpsText = body.allowedIps
          .map((item) => String(item).trim())
          .filter(Boolean)
          .join(",");
      } else if (typeof body.allowedIps === "string") {
        allowedIpsText = body.allowedIps
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
          .join(",");
      }

      let wifiSsidsText = "";
      if (Array.isArray(body.wifiSsids)) {
        wifiSsidsText = body.wifiSsids
          .map((item) => String(item).trim())
          .filter(Boolean)
          .join(",");
      } else if (typeof body.wifiSsids === "string") {
        wifiSsidsText = body.wifiSsids
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
          .join(",");
      }
      const wifiNote = String(body.wifiNote || "").trim();
      const openTime = String(body.openTime || "09:00").trim() || "09:00";
      const closeTime = String(body.closeTime || "18:00").trim() || "18:00";
      const defaultBreakMinutes = Number.isFinite(Number(body.defaultBreakMinutes))
        ? Math.max(0, Math.round(Number(body.defaultBreakMinutes)))
        : 60;
      const workDays = String(body.workDays || "월,화,수,목,금").trim() || "월,화,수,목,금";

      if (!/^\d{2}:\d{2}$/.test(openTime) || !/^\d{2}:\d{2}$/.test(closeTime)) {
        return NextResponse.json(
          {
            success: false,
            error: "사업장 개점·폐점 시각(HH:MM)을 정확히 입력해 주세요.",
          },
          { status: 400 }
        );
      }

      if (!name || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        return NextResponse.json(
          {
            success: false,
            error: "근무지 명칭 및 위도·경도 좌표를 정확히 입력해 주세요.",
          },
          { status: 400 }
        );
      }

      if (id > 0) {
        const upd = await pool.query<{ id: number }>(
          `UPDATE hr_sa_work_locations
           SET name = $2,
               address = $3,
               latitude = $4,
               longitude = $5,
               radius_meters = $6,
               allowed_ips = $7,
               wifi_ssids = $8,
               wifi_note = $9,
               open_time = $10,
               close_time = $11,
               default_break_minutes = $12,
               work_days = $13,
               is_active = $14,
               company_id = COALESCE($15, company_id)
           WHERE id = $1
           RETURNING id`,
          [
            id,
            name,
            address,
            latitude,
            longitude,
            radiusMeters,
            allowedIpsText,
            wifiSsidsText,
            wifiNote,
            openTime,
            closeTime,
            defaultBreakMinutes,
            workDays,
            isActive,
            companyId,
          ]
        );
        if ((upd.rowCount ?? 0) === 0) {
          return NextResponse.json(
            { success: false, error: "수정할 근무지를 찾을 수 없습니다." },
            { status: 404 }
          );
        }
        await syncWorkLocationDepartments(pool, { renameLinked: true });
        return NextResponse.json({ success: true, id: Number(upd.rows[0].id) });
      }

      const ins = await pool.query<{ id: number }>(
        `INSERT INTO hr_sa_work_locations (
           company_id, name, address, latitude, longitude, radius_meters, allowed_ips, wifi_ssids, wifi_note, open_time, close_time, default_break_minutes, work_days, is_active
         ) VALUES (
           COALESCE($1, (SELECT id FROM hr_sa_companies WHERE code = 'ONEDATA' LIMIT 1)),
           $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14
         )
         RETURNING id`,
        [
          companyId,
          name,
          address,
          latitude,
          longitude,
          radiusMeters,
          allowedIpsText,
          wifiSsidsText,
          wifiNote,
          openTime,
          closeTime,
          defaultBreakMinutes,
          workDays,
          isActive,
        ]
      );
      await syncWorkLocationDepartments(pool, { renameLinked: true });
      return NextResponse.json({ success: true, id: Number(ins.rows[0].id) });
    }

    if (action === "SAVE_EMPLOYMENT_POLICY") {
      const rawEmpType = String(body.employmentType || "").trim().toUpperCase() as HrEmploymentType;
      if (!VALID_EMPLOYMENT_TYPES.has(rawEmpType)) {
        return NextResponse.json(
          { success: false, error: "유효한 채용유형 코드를 선택해 주세요." },
          { status: 400 }
        );
      }

      const name = String(body.name || "").trim();
      if (!name) {
        return NextResponse.json(
          { success: false, error: "채용유형 명칭을 입력해 주세요." },
          { status: 400 }
        );
      }

      const rawWageType = String(body.defaultWageType || "MONTHLY").trim().toUpperCase() as HrWageType;
      const defaultWageType: HrWageType = VALID_WAGE_TYPES.has(rawWageType)
        ? rawWageType
        : "MONTHLY";
      const dailyMinutes = Number.isFinite(Number(body.dailyMinutes))
        ? Math.max(60, Math.round(Number(body.dailyMinutes)))
        : 480;
      const weeklyHours = Number.isFinite(Number(body.weeklyHours))
        ? Math.max(1, Number(body.weeklyHours))
        : 40;
      const breakMinutes = Number.isFinite(Number(body.breakMinutes))
        ? Math.max(0, Math.round(Number(body.breakMinutes)))
        : 60;
      const overtimeMultiplier = Number.isFinite(Number(body.overtimeMultiplier))
        ? Math.max(0, Number(body.overtimeMultiplier))
        : 1.5;
      const nightMultiplier = Number.isFinite(Number(body.nightMultiplier))
        ? Math.max(0, Number(body.nightMultiplier))
        : 0.5;
      const holidayMultiplier = Number.isFinite(Number(body.holidayMultiplier))
        ? Math.max(0, Number(body.holidayMultiplier))
        : 1.5;
      const weeklyHolidayPayYn =
        body.weeklyHolidayPayYn !== undefined ? Boolean(body.weeklyHolidayPayYn) : true;
      const otApprovalRequired =
        body.otApprovalRequired !== undefined ? Boolean(body.otApprovalRequired) : true;
      const note = String(body.note || "").trim();

      const res = await pool.query<{ id: number }>(
        `INSERT INTO hr_sa_employment_policies (
           employment_type,
           name,
           default_wage_type,
           daily_minutes,
           weekly_hours,
           break_minutes,
           overtime_multiplier,
           night_multiplier,
           holiday_multiplier,
           weekly_holiday_pay_yn,
           ot_approval_required,
           note
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (employment_type) DO UPDATE SET
           name = EXCLUDED.name,
           default_wage_type = EXCLUDED.default_wage_type,
           daily_minutes = EXCLUDED.daily_minutes,
           weekly_hours = EXCLUDED.weekly_hours,
           break_minutes = EXCLUDED.break_minutes,
           overtime_multiplier = EXCLUDED.overtime_multiplier,
           night_multiplier = EXCLUDED.night_multiplier,
           holiday_multiplier = EXCLUDED.holiday_multiplier,
           weekly_holiday_pay_yn = EXCLUDED.weekly_holiday_pay_yn,
           ot_approval_required = EXCLUDED.ot_approval_required,
           note = EXCLUDED.note
         RETURNING id`,
        [
          rawEmpType,
          name,
          defaultWageType,
          dailyMinutes,
          weeklyHours,
          breakMinutes,
          overtimeMultiplier,
          nightMultiplier,
          holidayMultiplier,
          weeklyHolidayPayYn,
          otApprovalRequired,
          note,
        ]
      );

      return NextResponse.json({ success: true, id: Number(res.rows[0].id) });
    }

    if (action === "DELETE_LOCATION") {
      const id = Number(body.id ?? body.locationId ?? 0);
      if (!id) {
        return NextResponse.json(
          { success: false, error: "삭제할 근무지 ID가 필요합니다." },
          { status: 400 }
        );
      }

      const linkedDept = await pool.query<{ id: number }>(
        `SELECT id FROM hr_sa_departments WHERE work_location_id = $1 LIMIT 1`,
        [id]
      );
      if (linkedDept.rows[0]) {
        const deptId = Number(linkedDept.rows[0].id);
        const memberRes = await pool.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM hr_sa_employees WHERE department_id = $1`,
          [deptId]
        );
        if (Number(memberRes.rows[0]?.cnt || 0) > 0) {
          return NextResponse.json(
            {
              success: false,
              error: "연동된 조직(사업장)에 소속 구성원이 있어 근무지를 삭제할 수 없습니다. 구성원 소속을 먼저 변경해 주세요.",
            },
            { status: 400 }
          );
        }
        await pool.query(`DELETE FROM hr_sa_departments WHERE id = $1`, [deptId]);
      }
      await pool.query(`DELETE FROM hr_sa_work_locations WHERE id = $1`, [id]);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { success: false, error: "지원하지 않는 요청 구분입니다." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/hr/schedules]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "근무 스케줄 및 근무지 저장 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

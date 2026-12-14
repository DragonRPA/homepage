import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import type { HrRoleCode } from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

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
    const meRes = await pool.query<{ id: number; role_code: string }>(
      `SELECT id, role_code
       FROM hr_sa_employees
       WHERE id = $1 AND employment_status <> 'RESIGNED'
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

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "").toUpperCase();

    if (action === "SAVE_ROOM") {
      if (!isManagerOrAdmin) {
        return NextResponse.json(
          { success: false, error: "회의실 관리는 관리자 권한이 필요합니다." },
          { status: 403 }
        );
      }

      const id = Number(body.id ?? body.roomId ?? 0);
      const name = String(body.name || "").trim();
      const location = String(body.location || "본사 4층").trim() || "본사 4층";
      const capacity = Math.max(1, Math.round(Number(body.capacity ?? 6)));
      const equipment = String(body.equipment || "").trim();
      const isActive = body.isActive !== undefined ? Boolean(body.isActive) : true;

      if (!name) {
        return NextResponse.json(
          { success: false, error: "회의실 명칭을 입력해 주세요." },
          { status: 400 }
        );
      }

      if (id > 0) {
        const upd = await pool.query<{ id: number }>(
          `UPDATE hr_sa_meeting_rooms
           SET name = $2,
               location = $3,
               capacity = $4,
               equipment = $5,
               is_active = $6
           WHERE id = $1
           RETURNING id`,
          [id, name, location, capacity, equipment, isActive]
        );
        if ((upd.rowCount ?? 0) === 0) {
          return NextResponse.json(
            { success: false, error: "수정할 회의실을 찾을 수 없습니다." },
            { status: 404 }
          );
        }
        return NextResponse.json({ success: true, id: Number(upd.rows[0].id) });
      }

      const ins = await pool.query<{ id: number }>(
        `INSERT INTO hr_sa_meeting_rooms (name, location, capacity, equipment, is_active)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [name, location, capacity, equipment, isActive]
      );
      return NextResponse.json({ success: true, id: Number(ins.rows[0].id) });
    }

    if (action === "BOOK_ROOM") {
      const roomId = Number(body.roomId || 0);
      const bookingDate = String(body.bookingDate || "").trim();
      const startTime = String(body.startTime || "").trim();
      const endTime = String(body.endTime || "").trim();
      const title = String(body.title || "").trim();
      const attendeeCount = Math.max(1, Math.round(Number(body.attendeeCount ?? 2)));

      if (
        !roomId ||
        !/^\d{4}-\d{2}-\d{2}$/.test(bookingDate) ||
        !/^\d{2}:\d{2}$/.test(startTime) ||
        !/^\d{2}:\d{2}$/.test(endTime) ||
        !title
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "회의실, 예약일자, 시작·종료 시각, 회의 제목을 모두 입력해 주세요.",
          },
          { status: 400 }
        );
      }

      if (startTime >= endTime) {
        return NextResponse.json(
          {
            success: false,
            error: "종료 시각은 시작 시각보다 이후여야 합니다.",
          },
          { status: 400 }
        );
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        const roomRes = await client.query<{ id: number; is_active: boolean }>(
          `SELECT id, is_active
           FROM hr_sa_meeting_rooms
           WHERE id = $1
           FOR UPDATE`,
          [roomId]
        );
        const room = roomRes.rows[0];
        if (!room) {
          await client.query("ROLLBACK");
          return NextResponse.json(
            { success: false, error: "선택한 회의실을 찾을 수 없습니다." },
            { status: 404 }
          );
        }
        if (!room.is_active) {
          await client.query("ROLLBACK");
          return NextResponse.json(
            { success: false, error: "현재 사용 중지된 회의실입니다." },
            { status: 400 }
          );
        }

        const conflictRes = await client.query<{
          id: number;
          start_time: string;
          end_time: string;
          title: string;
        }>(
          `SELECT id, start_time, end_time, title
           FROM hr_sa_room_bookings
           WHERE room_id = $1
             AND booking_date = $2
             AND start_time < $4
             AND end_time > $3
           LIMIT 1`,
          [roomId, bookingDate, startTime, endTime]
        );

        if (conflictRes.rows.length > 0) {
          const conflict = conflictRes.rows[0];
          await client.query("ROLLBACK");
          return NextResponse.json(
            {
              success: false,
              error: `해당 시간대에 이미 예약된 일정(${conflict.start_time}~${conflict.end_time} ${conflict.title})이 존재합니다.`,
            },
            { status: 409 }
          );
        }

        const ins = await client.query<{ id: number }>(
          `INSERT INTO hr_sa_room_bookings (
             room_id,
             employee_id,
             booking_date,
             start_time,
             end_time,
             title,
             attendee_count
           ) VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id`,
          [
            roomId,
            meId,
            bookingDate,
            startTime,
            endTime,
            title,
            attendeeCount,
          ]
        );

        await client.query("COMMIT");
        return NextResponse.json({
          success: true,
          id: Number(ins.rows[0].id),
        });
      } catch (txErr) {
        await client.query("ROLLBACK").catch(() => {});
        throw txErr;
      } finally {
        client.release();
      }
    }

    if (action === "CANCEL_BOOKING") {
      const id = Number(body.id ?? body.bookingId ?? 0);
      if (!id) {
        return NextResponse.json(
          { success: false, error: "취소할 예약 ID가 필요합니다." },
          { status: 400 }
        );
      }

      const checkRes = await pool.query<{ id: number; employee_id: number }>(
        `SELECT id, employee_id FROM hr_sa_room_bookings WHERE id = $1 LIMIT 1`,
        [id]
      );
      const row = checkRes.rows[0];
      if (!row) {
        return NextResponse.json(
          { success: false, error: "대상 회의실 예약을 찾을 수 없습니다." },
          { status: 404 }
        );
      }

      if (Number(row.employee_id) !== meId && !isManagerOrAdmin) {
        return NextResponse.json(
          { success: false, error: "예약자 본인 또는 관리자만 취소할 수 있습니다." },
          { status: 403 }
        );
      }

      await pool.query(`DELETE FROM hr_sa_room_bookings WHERE id = $1`, [id]);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { success: false, error: "지원하지 않는 요청 구분입니다." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/hr/rooms]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "회의실 예약 처리 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import {
  HR_PERMISSION_MENU_ITEMS,
  type HrMenuPermissionGrant,
  type HrPermissionMenuKey,
  type HrRoleCode,
} from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

const VALID_MENU_KEYS = new Set<HrPermissionMenuKey>(
  HR_PERMISSION_MENU_ITEMS.map((m) => m.key)
);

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
      role_code: string;
      permission_group_id: number | null;
      can_perm_edit: boolean | null;
    }>(
      `SELECT
         e.role_code,
         e.permission_group_id,
         pm.can_edit AS can_perm_edit
       FROM hr_sa_employees e
       LEFT JOIN hr_sa_permission_group_menus pm
         ON pm.group_id = e.permission_group_id AND pm.menu_key = 'PERMISSION_ADMIN'
       WHERE e.id = $1 AND e.employment_status <> 'RESIGNED'
       LIMIT 1`,
      [session.uid]
    );

    const me = meRes.rows[0];
    const meRole = String(me?.role_code || "").toUpperCase() as HrRoleCode;
    const hasPermEdit = meRole === "ADMIN" || Boolean(me?.can_perm_edit);
    if (!hasPermEdit) {
      return NextResponse.json(
        { success: false, error: "권한관리는 관리자 권한이 필요합니다." },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "").toUpperCase();

    if (action === "SAVE_GROUP") {
      const id = Number(body.id ?? body.groupId ?? 0);
      const code = String(body.code || "").trim().toUpperCase();
      const name = String(body.name || "").trim();
      const description = String(body.description || "").trim();
      const isActive = body.isActive !== undefined ? Boolean(body.isActive) : true;
      const sortOrder = Number.isFinite(Number(body.sortOrder))
        ? Math.round(Number(body.sortOrder))
        : 10;
      const rawMenus = (body.menuPermissions || {}) as Record<
        string,
        Partial<HrMenuPermissionGrant>
      >;

      if (!name || !code) {
        return NextResponse.json(
          { success: false, error: "권한그룹 코드와 명칭을 입력해 주세요." },
          { status: 400 }
        );
      }

      const dup = await pool.query<{ id: number }>(
        `SELECT id FROM hr_sa_permission_groups WHERE code = $1 AND ($2::int = 0 OR id <> $2) LIMIT 1`,
        [code, id]
      );
      if (dup.rows.length > 0) {
        return NextResponse.json(
          { success: false, error: "이미 등록된 권한그룹 코드입니다." },
          { status: 409 }
        );
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        let targetId = id;
        let isSysAdminGroup = code === "SYS_ADMIN";

        if (id > 0) {
          const ex = await client.query<{ code: string; is_system: boolean }>(
            `SELECT code, is_system FROM hr_sa_permission_groups WHERE id = $1 LIMIT 1`,
            [id]
          );
          if (ex.rows.length === 0) {
            await client.query("ROLLBACK");
            return NextResponse.json(
              { success: false, error: "수정할 권한그룹을 찾을 수 없습니다." },
              { status: 404 }
            );
          }
          isSysAdminGroup = ex.rows[0].code === "SYS_ADMIN";
          await client.query(
            `UPDATE hr_sa_permission_groups
             SET code = CASE WHEN is_system THEN code ELSE $2 END,
                 name = $3,
                 description = $4,
                 is_active = CASE WHEN code = 'SYS_ADMIN' THEN TRUE ELSE $5 END,
                 sort_order = $6
             WHERE id = $1`,
            [id, code, name, description, isActive, sortOrder]
          );
        } else {
          const ins = await client.query<{ id: number }>(
            `INSERT INTO hr_sa_permission_groups (code, name, description, is_system, is_active, sort_order)
             VALUES ($1, $2, $3, FALSE, $4, $5)
             RETURNING id`,
            [code, name, description, isActive, sortOrder]
          );
          targetId = Number(ins.rows[0].id);
        }

        for (const item of HR_PERMISSION_MENU_ITEMS) {
          if (!VALID_MENU_KEYS.has(item.key)) continue;
          const g = rawMenus[item.key];
          let canView = g ? Boolean(g.canView) : false;
          let canEdit = g && canView ? Boolean(g.canEdit) : false;

          // 총괄관리자(SYS_ADMIN)의 권한관리 메뉴는 잠금 보호
          if (isSysAdminGroup && item.key === "PERMISSION_ADMIN") {
            canView = true;
            canEdit = true;
          }

          await client.query(
            `INSERT INTO hr_sa_permission_group_menus (group_id, menu_key, can_view, can_edit)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (group_id, menu_key)
             DO UPDATE SET can_view = EXCLUDED.can_view, can_edit = EXCLUDED.can_edit`,
            [targetId, item.key, canView, canEdit]
          );
        }

        await client.query("COMMIT");
        return NextResponse.json({ success: true, id: targetId });
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }

    if (action === "DELETE_GROUP") {
      const id = Number(body.id ?? body.groupId ?? 0);
      if (!id) {
        return NextResponse.json(
          { success: false, error: "삭제할 권한그룹 ID가 필요합니다." },
          { status: 400 }
        );
      }

      const grp = await pool.query<{ is_system: boolean }>(
        `SELECT is_system FROM hr_sa_permission_groups WHERE id = $1 LIMIT 1`,
        [id]
      );
      if (grp.rows.length === 0) {
        return NextResponse.json(
          { success: false, error: "삭제할 권한그룹을 찾을 수 없습니다." },
          { status: 404 }
        );
      }
      if (grp.rows[0].is_system) {
        return NextResponse.json(
          { success: false, error: "시스템 기본 권한그룹은 삭제할 수 없습니다." },
          { status: 400 }
        );
      }

      const cntRes = await pool.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM hr_sa_employees WHERE permission_group_id = $1`,
        [id]
      );
      if (Number(cntRes.rows[0]?.cnt || 0) > 0) {
        return NextResponse.json(
          { success: false, error: "소속 임직원이 지정된 권한그룹은 삭제할 수 없습니다." },
          { status: 400 }
        );
      }

      await pool.query(`DELETE FROM hr_sa_permission_groups WHERE id = $1`, [id]);
      return NextResponse.json({ success: true });
    }

    if (action === "ASSIGN_EMPLOYEES") {
      const groupId = Number(body.groupId ?? body.permissionGroupId ?? 0);
      const rawIds = Array.isArray(body.employeeIds) ? body.employeeIds : [];
      const employeeIds = rawIds
        .map((v) => Number(v))
        .filter((n) => Number.isInteger(n) && n > 0);

      if (!groupId || employeeIds.length === 0) {
        return NextResponse.json(
          { success: false, error: "지정할 권한그룹과 대상 임직원을 선택해 주세요." },
          { status: 400 }
        );
      }

      const grpCheck = await pool.query<{ id: number }>(
        `SELECT id FROM hr_sa_permission_groups WHERE id = $1 LIMIT 1`,
        [groupId]
      );
      if (grpCheck.rows.length === 0) {
        return NextResponse.json(
          { success: false, error: "존재하지 않는 권한그룹입니다." },
          { status: 404 }
        );
      }

      const upd = await pool.query(
        `UPDATE hr_sa_employees
         SET permission_group_id = $1
         WHERE id = ANY($2::int[])`,
        [groupId, employeeIds]
      );
      return NextResponse.json({
        success: true,
        updatedCount: upd.rowCount ?? 0,
      });
    }

    return NextResponse.json(
      { success: false, error: "지원하지 않는 요청 구분입니다." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/hr/permissions]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "권한관리 처리 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

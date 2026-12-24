import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import { getKstTodayYmd } from "@/lib/hrStandaloneDomain";
import type { HrRoleCode } from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

function toIsoOrNull(val: unknown): string | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(String(val));
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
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

    const pool = getErpPool();
    const meRes = await pool.query<{ id: number; role_code: string }>(
      `SELECT id, role_code
       FROM hr_sa_employees
       WHERE id = $1::int AND employment_status <> 'RESIGNED'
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

    const sql = isManagerOrAdmin
      ? `SELECT m.*,
                e.employee_no,
                e.name AS employee_name
         FROM hr_sa_personnel_movements m
         JOIN hr_sa_employees e ON e.id = m.employee_id
         ORDER BY m.effective_date DESC, m.id DESC
         LIMIT 300`
      : `SELECT m.*,
                e.employee_no,
                e.name AS employee_name
         FROM hr_sa_personnel_movements m
         JOIN hr_sa_employees e ON e.id = m.employee_id
         WHERE m.employee_id = $1::int
         ORDER BY m.effective_date DESC, m.id DESC
         LIMIT 100`;

    const res = isManagerOrAdmin
      ? await pool.query(sql)
      : await pool.query(sql, [meId]);

    const movements = res.rows.map((r) => ({
      id: Number(r.id),
      employeeId: Number(r.employee_id),
      employeeNo: String(r.employee_no || ""),
      employeeName: String(r.employee_name || ""),
      movementType: String(r.movement_type || "PROMOTION").toUpperCase() as
        | "PROMOTION"
        | "TRANSFER",
      effectiveDate: String(r.effective_date || ""),
      prevCompanyId:
        r.prev_company_id !== null && r.prev_company_id !== undefined
          ? Number(r.prev_company_id)
          : null,
      prevCompanyName: String(r.prev_company_name || ""),
      newCompanyId:
        r.new_company_id !== null && r.new_company_id !== undefined
          ? Number(r.new_company_id)
          : null,
      newCompanyName: String(r.new_company_name || ""),
      prevDepartmentId:
        r.prev_department_id !== null && r.prev_department_id !== undefined
          ? Number(r.prev_department_id)
          : null,
      prevDepartmentName: String(r.prev_department_name || ""),
      newDepartmentId:
        r.new_department_id !== null && r.new_department_id !== undefined
          ? Number(r.new_department_id)
          : null,
      newDepartmentName: String(r.new_department_name || ""),
      prevPositionName: String(r.prev_position_name || ""),
      newPositionName: String(r.new_position_name || ""),
      note: String(r.note || ""),
      actorName: String(r.actor_name || ""),
      createdAt: toIsoOrNull(r.created_at) || new Date().toISOString(),
    }));

    return NextResponse.json({
      success: true,
      movements,
    });
  } catch (err) {
    console.error("[GET /api/hr/movements]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "인사변동 이력 조회에 실패했습니다.",
      },
      { status: 500 }
    );
  }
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
    const meRes = await pool.query<{ id: number; name: string; role_code: string }>(
      `SELECT id, name, role_code
       FROM hr_sa_employees
       WHERE id = $1::int AND employment_status <> 'RESIGNED'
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
    if (meRole !== "ADMIN" && meRole !== "MANAGER") {
      return NextResponse.json(
        {
          success: false,
          error: "승진 및 부서전보 처리는 인사담당자 또는 관리자 권한이 필요합니다.",
        },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "").toUpperCase();
    const rawDate = String(body.effectiveDate || "").trim();
    const effectiveDate = YMD_RE.test(rawDate) ? rawDate : getKstTodayYmd();

    // 1. 승진인사 일괄 처리
    if (action === "PROMOTE_BATCH") {
      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (rawItems.length === 0) {
        return NextResponse.json(
          { success: false, error: "승진 대상자를 1명 이상 추가해 주세요." },
          { status: 400 }
        );
      }

      const parsed: Array<{
        employeeId: number;
        newPositionName: string;
        note: string;
      }> = [];
      const seen = new Set<number>();
      for (const raw of rawItems) {
        if (!raw || typeof raw !== "object") continue;
        const rec = raw as Record<string, unknown>;
        const employeeId = Number(rec.employeeId || 0);
        const newPositionName = String(rec.newPositionName || "").trim().slice(0, 60);
        const note = String(rec.note || "").trim().slice(0, 500);
        if (!Number.isInteger(employeeId) || employeeId <= 0) {
          return NextResponse.json(
            { success: false, error: "승진 대상자를 선택해 주세요." },
            { status: 400 }
          );
        }
        if (seen.has(employeeId)) {
          return NextResponse.json(
            { success: false, error: "동일한 승진 대상자가 중복 입력되었습니다." },
            { status: 400 }
          );
        }
        if (!newPositionName) {
          return NextResponse.json(
            { success: false, error: "승진 후 직급을 입력해 주세요." },
            { status: 400 }
          );
        }
        seen.add(employeeId);
        parsed.push({ employeeId, newPositionName, note });
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        const empIds = parsed.map((p) => p.employeeId);
        const empRes = await client.query<{
          id: number;
          name: string;
          company_id: number | null;
          company_name: string;
          department_id: number | null;
          department_name: string;
          position_name: string;
        }>(
          `SELECT e.id,
                  e.name,
                  e.company_id,
                  COALESCE(c.name, '') AS company_name,
                  e.department_id,
                  COALESCE(d.name, '미배정') AS department_name,
                  e.position_name
           FROM hr_sa_employees e
           LEFT JOIN hr_sa_companies c ON c.id = e.company_id
           LEFT JOIN hr_sa_departments d ON d.id = e.department_id
           WHERE e.id = ANY($1::int[]) AND e.employment_status <> 'RESIGNED'`,
          [empIds]
        );
        const empMap = new Map(empRes.rows.map((r) => [Number(r.id), r]));

        let processedCount = 0;
        for (const item of parsed) {
          const emp = empMap.get(item.employeeId);
          if (!emp) {
            await client.query("ROLLBACK");
            return NextResponse.json(
              {
                success: false,
                error: `승진 대상자를 찾을 수 없습니다. (ID #${item.employeeId})`,
              },
              { status: 404 }
            );
          }

          await client.query(
            `UPDATE hr_sa_employees
             SET position_name = $2::text
             WHERE id = $1::int`,
            [item.employeeId, item.newPositionName]
          );

          await client.query(
            `INSERT INTO hr_sa_personnel_movements (
               employee_id,
               movement_type,
               effective_date,
               prev_company_id,
               prev_company_name,
               new_company_id,
               new_company_name,
               prev_department_id,
               prev_department_name,
               new_department_id,
               new_department_name,
               prev_position_name,
               new_position_name,
               note,
               actor_employee_id,
               actor_name
             ) VALUES (
               $1::int, 'PROMOTION', $2::text,
               $3::int, $4::text, $3::int, $4::text,
               $5::int, $6::text, $5::int, $6::text,
               $7::text, $8::text,
               $9::text, $10::int, $11::text
             )`,
            [
              item.employeeId,
              effectiveDate,
              emp.company_id,
              emp.company_name,
              emp.department_id,
              emp.department_name,
              emp.position_name,
              item.newPositionName,
              item.note,
              meId,
              me.name,
            ]
          );

          processedCount += 1;
        }

        await client.query("COMMIT");

        return NextResponse.json({
          success: true,
          movementType: "PROMOTION",
          effectiveDate,
          processedCount,
        });
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }
    }

    // 2. 부서전보(본사↔자회사·자회사간 이동 포함) 일괄 처리
    if (action === "TRANSFER_BATCH") {
      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (rawItems.length === 0) {
        return NextResponse.json(
          { success: false, error: "전보 대상자를 1명 이상 추가해 주세요." },
          { status: 400 }
        );
      }

      const parsed: Array<{
        employeeId: number;
        newCompanyId: number;
        newDepartmentId: number;
        note: string;
      }> = [];
      const seen = new Set<number>();
      for (const raw of rawItems) {
        if (!raw || typeof raw !== "object") continue;
        const rec = raw as Record<string, unknown>;
        const employeeId = Number(rec.employeeId || 0);
        const newCompanyId = Number(rec.newCompanyId || 0);
        const newDepartmentId = Number(rec.newDepartmentId || 0);
        const note = String(rec.note || "").trim().slice(0, 500);
        if (!Number.isInteger(employeeId) || employeeId <= 0) {
          return NextResponse.json(
            { success: false, error: "전보 대상자를 선택해 주세요." },
            { status: 400 }
          );
        }
        if (seen.has(employeeId)) {
          return NextResponse.json(
            { success: false, error: "동일한 전보 대상자가 중복 입력되었습니다." },
            { status: 400 }
          );
        }
        if (!Number.isInteger(newCompanyId) || newCompanyId <= 0) {
          return NextResponse.json(
            { success: false, error: "전보할 회사를 선택해 주세요." },
            { status: 400 }
          );
        }
        if (!Number.isInteger(newDepartmentId) || newDepartmentId <= 0) {
          return NextResponse.json(
            { success: false, error: "전보할 부서를 선택해 주세요." },
            { status: 400 }
          );
        }
        seen.add(employeeId);
        parsed.push({ employeeId, newCompanyId, newDepartmentId, note });
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        const empIds = parsed.map((p) => p.employeeId);
        const [empRes, compRes, deptRes] = await Promise.all([
          client.query<{
            id: number;
            name: string;
            company_id: number | null;
            company_name: string;
            department_id: number | null;
            department_name: string;
            position_name: string;
          }>(
            `SELECT e.id,
                    e.name,
                    e.company_id,
                    COALESCE(c.name, '') AS company_name,
                    e.department_id,
                    COALESCE(d.name, '미배정') AS department_name,
                    e.position_name
             FROM hr_sa_employees e
             LEFT JOIN hr_sa_companies c ON c.id = e.company_id
             LEFT JOIN hr_sa_departments d ON d.id = e.department_id
             WHERE e.id = ANY($1::int[]) AND e.employment_status <> 'RESIGNED'`,
            [empIds]
          ),
          client.query<{ id: number; name: string }>(
            `SELECT id, name FROM hr_sa_companies`
          ),
          client.query<{ id: number; company_id: number | null; name: string }>(
            `SELECT id, company_id, name FROM hr_sa_departments`
          ),
        ]);

        const empMap = new Map(empRes.rows.map((r) => [Number(r.id), r]));
        const compMap = new Map(compRes.rows.map((r) => [Number(r.id), r.name]));
        const deptMap = new Map(
          deptRes.rows.map((r) => [
            Number(r.id),
            { companyId: r.company_id ? Number(r.company_id) : null, name: r.name },
          ])
        );

        let processedCount = 0;
        for (const item of parsed) {
          const emp = empMap.get(item.employeeId);
          if (!emp) {
            await client.query("ROLLBACK");
            return NextResponse.json(
              {
                success: false,
                error: `전보 대상자를 찾을 수 없습니다. (ID #${item.employeeId})`,
              },
              { status: 404 }
            );
          }
          const newCompName = compMap.get(item.newCompanyId);
          if (!newCompName) {
            await client.query("ROLLBACK");
            return NextResponse.json(
              {
                success: false,
                error: `전보 대상 회사를 찾을 수 없습니다. (ID #${item.newCompanyId})`,
              },
              { status: 404 }
            );
          }
          const newDept = deptMap.get(item.newDepartmentId);
          if (!newDept) {
            await client.query("ROLLBACK");
            return NextResponse.json(
              {
                success: false,
                error: `전보 대상 부서를 찾을 수 없습니다. (ID #${item.newDepartmentId})`,
              },
              { status: 404 }
            );
          }
          if (newDept.companyId !== null && newDept.companyId !== item.newCompanyId) {
            await client.query("ROLLBACK");
            return NextResponse.json(
              {
                success: false,
                error: `${emp.name}: 선택한 부서(${newDept.name})가 전보 회사(${newCompName}) 소속이 아닙니다.`,
              },
              { status: 400 }
            );
          }

          await client.query(
            `UPDATE hr_sa_employees
             SET company_id = $2::int,
                 department_id = $3::int
             WHERE id = $1::int`,
            [item.employeeId, item.newCompanyId, item.newDepartmentId]
          );

          await client.query(
            `INSERT INTO hr_sa_personnel_movements (
               employee_id,
               movement_type,
               effective_date,
               prev_company_id,
               prev_company_name,
               new_company_id,
               new_company_name,
               prev_department_id,
               prev_department_name,
               new_department_id,
               new_department_name,
               prev_position_name,
               new_position_name,
               note,
               actor_employee_id,
               actor_name
             ) VALUES (
               $1::int, 'TRANSFER', $2::text,
               $3::int, $4::text, $5::int, $6::text,
               $7::int, $8::text, $9::int, $10::text,
               $11::text, $11::text,
               $12::text, $13::int, $14::text
             )`,
            [
              item.employeeId,
              effectiveDate,
              emp.company_id,
              emp.company_name,
              item.newCompanyId,
              newCompName,
              emp.department_id,
              emp.department_name,
              item.newDepartmentId,
              newDept.name,
              emp.position_name,
              item.note,
              meId,
              me.name,
            ]
          );

          processedCount += 1;
        }

        await client.query("COMMIT");

        return NextResponse.json({
          success: true,
          movementType: "TRANSFER",
          effectiveDate,
          processedCount,
        });
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }
    }

    return NextResponse.json(
      { success: false, error: "지원하지 않는 요청 구분입니다." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/hr/movements]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "인사변동 처리에 실패했습니다.",
      },
      { status: 500 }
    );
  }
}

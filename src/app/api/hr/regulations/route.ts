import { NextResponse } from "next/server";
import type { PoolClient } from "pg";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import type {
  HrRegulationClause,
  HrRegulationDetail,
  HrRegulationSearchHit,
  HrRegulationSummary,
  HrRegulationVersion,
  HrRegulationVersionStatus,
} from "@/lib/hrRegulationTypes";

export const dynamic = "force-dynamic";

interface MeInfo {
  id: number;
  name: string;
  canManage: boolean;
  seeAll: boolean;
  companyId: number | null;
}

function fail(error: string, status = 400) {
  return NextResponse.json({ success: false, error }, { status });
}

function toIso(v: unknown): string | null {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

async function loadMe(uid: number): Promise<MeInfo | null> {
  const pool = getErpPool();
  const res = await pool.query(
    `SELECT e.id, e.name, e.role_code, e.company_id,
            COALESCE(pg.code, '') AS perm_group_code,
            COALESCE(pm.can_edit, FALSE) AS can_edit
     FROM hr_sa_employees e
     LEFT JOIN hr_sa_permission_groups pg ON pg.id = e.permission_group_id
     LEFT JOIN hr_sa_permission_group_menus pm
       ON pm.group_id = e.permission_group_id AND pm.menu_key = 'REGULATION'
     WHERE e.id = $1 AND e.employment_status <> 'RESIGNED'
     LIMIT 1`,
    [uid]
  );
  const r = res.rows[0];
  if (!r) return null;
  const role = String(r.role_code || "EMPLOYEE").toUpperCase();
  const permGroupCode = String(r.perm_group_code || "").toUpperCase();
  const isAllCompanyReader =
    role === "ADMIN" ||
    permGroupCode === "SYS_ADMIN" ||
    permGroupCode === "HR_MANAGER";
  return {
    id: Number(r.id),
    name: String(r.name || ""),
    canManage:
      role === "ADMIN" ||
      permGroupCode === "SYS_ADMIN" ||
      permGroupCode === "HR_MANAGER" ||
      (role === "MANAGER" && Boolean(r.can_edit)),
    seeAll: isAllCompanyReader,
    companyId: r.company_id !== null ? Number(r.company_id) : null,
  };
}

function visibilitySql(me: MeInfo, alias: string, params: unknown[]): string {
  if (me.seeAll) return "TRUE";
  params.push(me.companyId);
  return `(${alias}.company_id IS NULL OR ${alias}.company_id = $${params.length})`;
}

function mapClause(r: Record<string, unknown>): HrRegulationClause {
  return {
    rowKey: String(r.row_key),
    sortOrder: Number(r.sort_order || 0),
    chapter: String(r.chapter || ""),
    articleNo: Number(r.article_no || 0),
    articleSub: Number(r.article_sub || 0),
    articleTitle: String(r.article_title || ""),
    paragraphNo: Number(r.paragraph_no || 0),
    content: String(r.content || ""),
    effectiveDate: String(r.effective_date || ""),
    isDeleted: Boolean(r.is_deleted),
  };
}

function mapVersion(r: Record<string, unknown>): HrRegulationVersion {
  return {
    id: Number(r.id),
    regulationId: Number(r.regulation_id),
    versionNo: Number(r.version_no),
    status: String(r.status || "DRAFT") as HrRegulationVersionStatus,
    effectiveDate: String(r.effective_date || ""),
    revisionNote: String(r.revision_note || ""),
    createdBy: String(r.created_by || ""),
    createdAt: toIso(r.created_at) || "",
    publishedAt: toIso(r.published_at),
    clauseCount: Number(r.clause_count || 0),
  };
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (m) => `\\${m}`);
}

const YMD = /^\d{4}-\d{2}-\d{2}$/;

interface InClause {
  rowKey: string;
  chapter: string;
  articleNo: number;
  articleSub: number;
  articleTitle: string;
  paragraphNo: number;
  content: string;
  effectiveDate: string;
  isDeleted: boolean;
}

async function insertClauses(
  client: PoolClient,
  versionId: number,
  rows: InClause[]
): Promise<void> {
  const CH = 150;
  for (let i = 0; i < rows.length; i += CH) {
    const slice = rows.slice(i, i + CH);
    const params: unknown[] = [];
    const vals: string[] = [];
    slice.forEach((r, j) => {
      const b = params.length;
      params.push(
        versionId,
        r.rowKey,
        i + j,
        r.chapter,
        r.articleNo,
        r.articleSub,
        r.articleTitle,
        r.paragraphNo,
        r.content,
        r.effectiveDate,
        r.isDeleted
      );
      vals.push(
        `($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5},$${b + 6},$${b + 7},$${b + 8},$${b + 9},$${b + 10},$${b + 11})`
      );
    });
    await client.query(
      `INSERT INTO hr_sa_regulation_clauses
         (version_id, row_key, sort_order, chapter, article_no, article_sub, article_title, paragraph_no, content, effective_date, is_deleted)
       VALUES ${vals.join(",")}`,
      params
    );
  }
}

function sanitizeClauses(raw: unknown): InClause[] | string {
  if (!Array.isArray(raw)) return "조문 목록이 필요합니다.";
  if (raw.length > 3000) return "조문 행은 3000건을 넘을 수 없습니다.";
  const seen = new Set<string>();
  const out: InClause[] = [];
  for (const item of raw) {
    const r = (item || {}) as Record<string, unknown>;
    const rowKey = String(r.rowKey || "").trim().slice(0, 40);
    if (!rowKey) return "행 식별키가 없는 조문이 있습니다.";
    if (seen.has(rowKey)) return "행 식별키가 중복되었습니다.";
    seen.add(rowKey);
    const articleNo = Math.round(Number(r.articleNo));
    const articleSub = Math.round(Number(r.articleSub || 0));
    const paragraphNo = Math.round(Number(r.paragraphNo || 0));
    if (!Number.isFinite(articleNo) || articleNo < 0 || articleNo > 9999) {
      return "조 번호가 올바르지 않습니다.";
    }
    if (!Number.isFinite(articleSub) || articleSub < 0 || articleSub > 999) {
      return "조의 번호가 올바르지 않습니다.";
    }
    if (!Number.isFinite(paragraphNo) || paragraphNo < 0 || paragraphNo > 999) {
      return "항 번호가 올바르지 않습니다.";
    }
    out.push({
      rowKey,
      chapter: String(r.chapter || "").slice(0, 160),
      articleNo,
      articleSub,
      articleTitle: String(r.articleTitle || "").slice(0, 200),
      paragraphNo,
      content: String(r.content || "").slice(0, 12000),
      effectiveDate: YMD.test(String(r.effectiveDate || "")) ? String(r.effectiveDate) : "",
      isDeleted: Boolean(r.isDeleted),
    });
  }
  return out;
}

export async function GET(req: Request) {
  try {
    await ensureHrStandaloneSchema();
    const session = await getHrSessionFromRequest(req);
    if (!session) return fail("로그인이 필요합니다.", 401);
    const me = await loadMe(session.uid);
    if (!me) return fail("유효하지 않은 사용자 계정입니다.", 401);

    const pool = getErpPool();
    const url = new URL(req.url);
    const versionId = Number(url.searchParams.get("versionId") || 0);
    const versionsOf = Number(url.searchParams.get("versions") || 0);
    const q = String(url.searchParams.get("q") || "").trim();

    if (versionId > 0) {
      const params: unknown[] = [versionId];
      const vis = visibilitySql(me, "r", params);
      const vRes = await pool.query(
        `SELECT v.*, r.name AS reg_name, r.company_id, COALESCE(c.name,'') AS company_name,
                r.reg_code, r.category,
                (SELECT COUNT(*) FROM hr_sa_regulation_clauses k WHERE k.version_id = v.id) AS clause_count
         FROM hr_sa_regulation_versions v
         JOIN hr_sa_regulations r ON r.id = v.regulation_id
         LEFT JOIN hr_sa_companies c ON c.id = r.company_id
         WHERE v.id = $1 AND r.is_deleted = FALSE AND ${vis}`,
        params
      );
      const vr = vRes.rows[0];
      if (!vr) return fail("규정을 찾을 수 없습니다.", 404);
      if (vr.status === "DRAFT" && !me.canManage) {
        return fail("개정 초안은 관리자만 조회할 수 있습니다.", 403);
      }
      const cRes = await pool.query(
        `SELECT * FROM hr_sa_regulation_clauses WHERE version_id = $1 ORDER BY sort_order ASC, id ASC`,
        [versionId]
      );
      const detail: HrRegulationDetail = {
        regulation: {
          id: Number(vr.regulation_id),
          name: String(vr.reg_name || ""),
          companyId: vr.company_id !== null ? Number(vr.company_id) : null,
          companyName: String(vr.company_name || ""),
          regCode: String(vr.reg_code || ""),
          category: String(vr.category || ""),
        },
        version: mapVersion(vr),
        clauses: cRes.rows.map(mapClause),
      };
      return NextResponse.json({ success: true, detail });
    }

    if (versionsOf > 0) {
      const params: unknown[] = [versionsOf];
      const vis = visibilitySql(me, "r", params);
      const res = await pool.query(
        `SELECT v.*,
                (SELECT COUNT(*) FROM hr_sa_regulation_clauses k WHERE k.version_id = v.id) AS clause_count
         FROM hr_sa_regulation_versions v
         JOIN hr_sa_regulations r ON r.id = v.regulation_id
         WHERE v.regulation_id = $1 AND r.is_deleted = FALSE AND ${vis}
         ORDER BY v.version_no DESC`,
        params
      );
      const versions = res.rows
        .map(mapVersion)
        .filter((v) => me.canManage || v.status !== "DRAFT");
      return NextResponse.json({ success: true, versions });
    }

    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean).slice(0, 5);
      const params: unknown[] = [];
      const vis = visibilitySql(me, "r", params);
      const conds: string[] = [];

      const rawCompanyId = String(url.searchParams.get("companyId") || "").trim();
      const rawRegulationId = Number(url.searchParams.get("regulationId") || 0);
      if (rawRegulationId > 0) {
        params.push(rawRegulationId);
        conds.push(`r.id = $${params.length}`);
      } else if (rawCompanyId === "COMMON") {
        conds.push(`r.company_id IS NULL`);
      } else if (rawCompanyId && Number(rawCompanyId) > 0) {
        params.push(Number(rawCompanyId));
        conds.push(`(r.company_id = $${params.length} OR r.company_id IS NULL)`);
      }

      for (const t of tokens) {
        params.push(`%${escapeLike(t)}%`);
        conds.push(`(k.content ILIKE $${params.length} OR k.article_title ILIKE $${params.length})`);
      }
      const includeDeleted = url.searchParams.get("includeDeleted") === "1" && me.canManage;
      const res = await pool.query(
        `SELECT r.id AS regulation_id, r.name AS reg_name, COALESCE(c.name,'') AS company_name,
                v.id AS version_id, v.version_no, k.*
         FROM hr_sa_regulation_clauses k
         JOIN hr_sa_regulation_versions v ON v.id = k.version_id AND v.status = 'CURRENT'
         JOIN hr_sa_regulations r ON r.id = v.regulation_id AND r.is_deleted = FALSE
         LEFT JOIN hr_sa_companies c ON c.id = r.company_id
         WHERE ${vis} AND ${conds.join(" AND ")} ${includeDeleted ? "" : "AND k.is_deleted = FALSE"}
         ORDER BY r.id ASC, k.sort_order ASC
         LIMIT 300`,
        params
      );
      const hits: HrRegulationSearchHit[] = res.rows.map((r) => ({
        regulationId: Number(r.regulation_id),
        regulationName: String(r.reg_name || ""),
        companyName: String(r.company_name || ""),
        versionId: Number(r.version_id),
        versionNo: Number(r.version_no),
        rowKey: String(r.row_key),
        chapter: String(r.chapter || ""),
        articleNo: Number(r.article_no || 0),
        articleSub: Number(r.article_sub || 0),
        articleTitle: String(r.article_title || ""),
        paragraphNo: Number(r.paragraph_no || 0),
        content: String(r.content || ""),
        effectiveDate: String(r.effective_date || ""),
      }));
      return NextResponse.json({ success: true, hits });
    }

    const params: unknown[] = [];
    const vis = visibilitySql(me, "r", params);
    const res = await pool.query(
      `SELECT r.id, r.company_id, COALESCE(c.name,'') AS company_name, r.reg_code, r.name, r.category, r.updated_at,
              cv.id AS cur_id, cv.version_no AS cur_no, cv.effective_date AS cur_eff,
              dv.id AS draft_id, dv.version_no AS draft_no,
              (SELECT COUNT(*) FROM hr_sa_regulation_clauses k WHERE k.version_id = cv.id) AS clause_count,
              (SELECT COUNT(DISTINCT (k.chapter, k.article_no, k.article_sub)) FROM hr_sa_regulation_clauses k WHERE k.version_id = cv.id) AS article_count,
              (SELECT COUNT(*) FROM hr_sa_regulation_versions v WHERE v.regulation_id = r.id AND v.status <> 'DRAFT') AS version_count
       FROM hr_sa_regulations r
       LEFT JOIN hr_sa_companies c ON c.id = r.company_id
       LEFT JOIN hr_sa_regulation_versions cv ON cv.regulation_id = r.id AND cv.status = 'CURRENT'
       LEFT JOIN hr_sa_regulation_versions dv ON dv.regulation_id = r.id AND dv.status = 'DRAFT'
       WHERE r.is_deleted = FALSE AND ${vis}
       ORDER BY CASE WHEN r.company_id IS NULL THEN 1 ELSE 0 END ASC, r.company_id ASC, r.id ASC`,
      params
    );
    const regulations: HrRegulationSummary[] = res.rows.map((r) => ({
      id: Number(r.id),
      companyId: r.company_id !== null ? Number(r.company_id) : null,
      companyName: String(r.company_name || ""),
      regCode: String(r.reg_code || ""),
      name: String(r.name || ""),
      category: String(r.category || ""),
      currentVersionId: r.cur_id !== null ? Number(r.cur_id) : null,
      currentVersionNo: r.cur_no !== null ? Number(r.cur_no) : null,
      effectiveDate: String(r.cur_eff || ""),
      draftVersionId: me.canManage && r.draft_id !== null ? Number(r.draft_id) : null,
      draftVersionNo: me.canManage && r.draft_no !== null ? Number(r.draft_no) : null,
      clauseCount: Number(r.clause_count || 0),
      articleCount: Number(r.article_count || 0),
      versionCount: Number(r.version_count || 0),
      updatedAt: toIso(r.updated_at) || "",
    }));
    return NextResponse.json({
      success: true,
      regulations,
      canManage: me.canManage,
      seeAll: me.seeAll,
    });
  } catch (err) {
    console.error("[GET /api/hr/regulations]", err);
    return fail(err instanceof Error ? err.message : "규정 조회 중 오류가 발생했습니다.", 500);
  }
}

export async function POST(req: Request) {
  let client: PoolClient | null = null;
  try {
    await ensureHrStandaloneSchema();
    const session = await getHrSessionFromRequest(req);
    if (!session) return fail("로그인이 필요합니다.", 401);
    const me = await loadMe(session.uid);
    if (!me) return fail("유효하지 않은 사용자 계정입니다.", 401);
    if (!me.canManage) return fail("규정 관리 권한이 필요합니다.", 403);

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "").toUpperCase();
    const pool = getErpPool();

    if (action === "CREATE_REGULATION") {
      const name = String(body.name || "").trim().slice(0, 160);
      const category = String(body.category || "취업규칙").trim().slice(0, 40) || "취업규칙";
      const companyId =
        body.companyId !== null && body.companyId !== undefined && Number(body.companyId) > 0
          ? Number(body.companyId)
          : null;
      if (!name) return fail("규정명을 입력하십시오.");
      const regCode = `REG-${Date.now().toString(36).toUpperCase()}`;
      client = await pool.connect();
      await client.query("BEGIN");
      const ins = await client.query(
        `INSERT INTO hr_sa_regulations (company_id, reg_code, name, category)
         VALUES ($1,$2,$3,$4) RETURNING id`,
        [companyId, regCode, name, category]
      );
      const regId = Number(ins.rows[0].id);
      const vIns = await client.query(
        `INSERT INTO hr_sa_regulation_versions (regulation_id, version_no, status, effective_date, revision_note, created_by)
         VALUES ($1, 1, 'DRAFT', '', '제정', $2) RETURNING id`,
        [regId, me.name]
      );
      await client.query("COMMIT");
      return NextResponse.json({
        success: true,
        id: regId,
        draftVersionId: Number(vIns.rows[0].id),
      });
    }

    if (action === "RENAME_REGULATION") {
      const id = Number(body.id || 0);
      const name = String(body.name || "").trim().slice(0, 160);
      const category = String(body.category || "").trim().slice(0, 40);
      if (!id || !name) return fail("규정 ID와 규정명이 필요합니다.");
      const upd = await pool.query(
        `UPDATE hr_sa_regulations
         SET name = $2, category = COALESCE(NULLIF($3::text, ''), category), updated_at = NOW()
         WHERE id = $1 AND is_deleted = FALSE RETURNING id`,
        [id, name, category]
      );
      if ((upd.rowCount ?? 0) === 0) return fail("규정을 찾을 수 없습니다.", 404);
      return NextResponse.json({ success: true, id });
    }

    if (action === "DELETE_REGULATION") {
      const id = Number(body.id || 0);
      if (!id) return fail("규정 ID가 필요합니다.");
      const upd = await pool.query(
        `UPDATE hr_sa_regulations SET is_deleted = TRUE, updated_at = NOW() WHERE id = $1 RETURNING id`,
        [id]
      );
      if ((upd.rowCount ?? 0) === 0) return fail("규정을 찾을 수 없습니다.", 404);
      return NextResponse.json({ success: true, id });
    }

    if (action === "CREATE_DRAFT") {
      const regulationId = Number(body.regulationId || 0);
      if (!regulationId) return fail("규정 ID가 필요합니다.");
      client = await pool.connect();
      await client.query("BEGIN");
      const regChk = await client.query(
        `SELECT id FROM hr_sa_regulations WHERE id = $1 AND is_deleted = FALSE FOR UPDATE`,
        [regulationId]
      );
      if (regChk.rows.length === 0) {
        await client.query("ROLLBACK");
        return fail("규정을 찾을 수 없습니다.", 404);
      }
      const existing = await client.query(
        `SELECT id FROM hr_sa_regulation_versions WHERE regulation_id = $1 AND status = 'DRAFT' LIMIT 1`,
        [regulationId]
      );
      if (existing.rows.length > 0) {
        await client.query("COMMIT");
        return NextResponse.json({
          success: true,
          versionId: Number(existing.rows[0].id),
          existing: true,
        });
      }
      const curRes = await client.query(
        `SELECT id FROM hr_sa_regulation_versions WHERE regulation_id = $1 AND status = 'CURRENT' LIMIT 1`,
        [regulationId]
      );
      if (curRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return fail("시행 중인 차수가 없습니다.");
      }
      const maxRes = await client.query(
        `SELECT COALESCE(MAX(version_no),0) AS mx FROM hr_sa_regulation_versions WHERE regulation_id = $1`,
        [regulationId]
      );
      const nextNo = Number(maxRes.rows[0].mx) + 1;
      const vIns = await client.query(
        `INSERT INTO hr_sa_regulation_versions (regulation_id, version_no, status, effective_date, revision_note, created_by)
         VALUES ($1,$2,'DRAFT','','',$3) RETURNING id`,
        [regulationId, nextNo, me.name]
      );
      const newId = Number(vIns.rows[0].id);
      await client.query(
        `INSERT INTO hr_sa_regulation_clauses
           (version_id, row_key, sort_order, chapter, article_no, article_sub, article_title, paragraph_no, content, effective_date, is_deleted)
         SELECT $1, row_key, sort_order, chapter, article_no, article_sub, article_title, paragraph_no, content, effective_date, is_deleted
         FROM hr_sa_regulation_clauses WHERE version_id = $2`,
        [newId, Number(curRes.rows[0].id)]
      );
      await client.query("COMMIT");
      return NextResponse.json({ success: true, versionId: newId, existing: false });
    }

    if (action === "SAVE_DRAFT") {
      const versionId = Number(body.versionId || 0);
      if (!versionId) return fail("차수 ID가 필요합니다.");
      const clauses = sanitizeClauses(body.clauses);
      if (typeof clauses === "string") return fail(clauses);
      const effectiveDate = String(body.effectiveDate || "").trim();
      if (effectiveDate && !YMD.test(effectiveDate)) return fail("시행일 형식이 올바르지 않습니다.");
      const revisionNote = String(body.revisionNote || "").trim().slice(0, 2000);

      client = await pool.connect();
      await client.query("BEGIN");
      const vChk = await client.query(
        `SELECT v.id, v.status, v.regulation_id FROM hr_sa_regulation_versions v
         JOIN hr_sa_regulations r ON r.id = v.regulation_id AND r.is_deleted = FALSE
         WHERE v.id = $1 FOR UPDATE OF v`,
        [versionId]
      );
      if (vChk.rows.length === 0) {
        await client.query("ROLLBACK");
        return fail("차수를 찾을 수 없습니다.", 404);
      }
      if (vChk.rows[0].status !== "DRAFT") {
        await client.query("ROLLBACK");
        return fail("개정 초안만 저장할 수 있습니다.");
      }
      await client.query(`DELETE FROM hr_sa_regulation_clauses WHERE version_id = $1`, [versionId]);
      await insertClauses(client, versionId, clauses);
      await client.query(
        `UPDATE hr_sa_regulation_versions SET effective_date = $2, revision_note = $3 WHERE id = $1`,
        [versionId, effectiveDate, revisionNote]
      );
      await client.query(`UPDATE hr_sa_regulations SET updated_at = NOW() WHERE id = $1`, [
        Number(vChk.rows[0].regulation_id),
      ]);
      await client.query("COMMIT");
      return NextResponse.json({ success: true, versionId, clauseCount: clauses.length });
    }

    if (action === "PUBLISH_DRAFT") {
      const versionId = Number(body.versionId || 0);
      const effectiveDate = String(body.effectiveDate || "").trim();
      const revisionNote = String(body.revisionNote || "").trim().slice(0, 2000);
      if (!versionId) return fail("차수 ID가 필요합니다.");
      if (!YMD.test(effectiveDate)) return fail("시행일을 입력하십시오.");

      client = await pool.connect();
      await client.query("BEGIN");
      const vChk = await client.query(
        `SELECT v.id, v.status, v.regulation_id FROM hr_sa_regulation_versions v
         JOIN hr_sa_regulations r ON r.id = v.regulation_id AND r.is_deleted = FALSE
         WHERE v.id = $1 FOR UPDATE OF v`,
        [versionId]
      );
      if (vChk.rows.length === 0) {
        await client.query("ROLLBACK");
        return fail("차수를 찾을 수 없습니다.", 404);
      }
      if (vChk.rows[0].status !== "DRAFT") {
        await client.query("ROLLBACK");
        return fail("개정 초안만 시행할 수 있습니다.");
      }
      const regId = Number(vChk.rows[0].regulation_id);
      const cnt = await client.query(
        `SELECT COUNT(*) AS c FROM hr_sa_regulation_clauses WHERE version_id = $1`,
        [versionId]
      );
      if (Number(cnt.rows[0].c) === 0) {
        await client.query("ROLLBACK");
        return fail("조문이 없는 개정안은 시행할 수 없습니다.");
      }
      const curRes = await client.query(
        `SELECT id FROM hr_sa_regulation_versions WHERE regulation_id = $1 AND status = 'CURRENT' LIMIT 1`,
        [regId]
      );
      const curId = curRes.rows[0] ? Number(curRes.rows[0].id) : null;
      if (curId) {
        await client.query(
          `UPDATE hr_sa_regulation_clauses n SET effective_date = $2
           WHERE n.version_id = $1 AND NOT EXISTS (
             SELECT 1 FROM hr_sa_regulation_clauses o
             WHERE o.version_id = $3 AND o.row_key = n.row_key AND o.chapter = n.chapter
               AND o.article_no = n.article_no AND o.article_sub = n.article_sub
               AND o.article_title = n.article_title AND o.paragraph_no = n.paragraph_no
               AND o.content = n.content AND o.is_deleted = n.is_deleted)`,
          [versionId, effectiveDate, curId]
        );
        await client.query(
          `UPDATE hr_sa_regulation_versions SET status = 'SUPERSEDED' WHERE id = $1`,
          [curId]
        );
      } else {
        await client.query(
          `UPDATE hr_sa_regulation_clauses SET effective_date = $2 WHERE version_id = $1`,
          [versionId, effectiveDate]
        );
      }
      await client.query(
        `UPDATE hr_sa_regulation_versions
         SET status = 'CURRENT', effective_date = $2, revision_note = $3, published_at = NOW()
         WHERE id = $1`,
        [versionId, effectiveDate, revisionNote]
      );
      await client.query(`UPDATE hr_sa_regulations SET updated_at = NOW() WHERE id = $1`, [regId]);
      await client.query("COMMIT");
      return NextResponse.json({ success: true, versionId });
    }

    if (action === "IMPORT_EXCEL") {
      const mode = String(body.mode || "NEW").toUpperCase();
      const clauses = sanitizeClauses(body.clauses);
      if (typeof clauses === "string") return fail(clauses);
      if (clauses.length === 0) return fail("업로드할 조문 데이터가 없습니다.");
      const effectiveDate = String(body.effectiveDate || "").trim();
      if (effectiveDate && !YMD.test(effectiveDate)) {
        return fail("시행일 형식이 올바르지 않습니다.");
      }
      const revisionNote = String(body.revisionNote || "").trim().slice(0, 2000);
      const publishNow = Boolean(body.publishNow);

      if (mode === "NEW") {
        const name = String(body.name || "").trim().slice(0, 160);
        const category = String(body.category || "취업규칙").trim().slice(0, 40) || "취업규칙";
        const companyId =
          body.companyId !== null && body.companyId !== undefined && Number(body.companyId) > 0
            ? Number(body.companyId)
            : null;
        if (!name) return fail("규정명을 입력하십시오.");
        if (publishNow && !YMD.test(effectiveDate)) {
          return fail("즉시 시행 시 시행일을 입력하십시오.");
        }
        const regCode = `REG-${Date.now().toString(36).toUpperCase()}`;
        const normalizedClauses = clauses.map((c) => ({
          ...c,
          effectiveDate: c.effectiveDate || effectiveDate,
        }));

        client = await pool.connect();
        await client.query("BEGIN");
        const ins = await client.query(
          `INSERT INTO hr_sa_regulations (company_id, reg_code, name, category)
           VALUES ($1,$2,$3,$4) RETURNING id`,
          [companyId, regCode, name, category]
        );
        const regId = Number(ins.rows[0].id);
        const vStatus = publishNow ? "CURRENT" : "DRAFT";
        const vIns = await client.query(
          `INSERT INTO hr_sa_regulation_versions
             (regulation_id, version_no, status, effective_date, revision_note, created_by, published_at)
           VALUES ($1, 1, $2, $3, $4, $5, $6::timestamptz)
           RETURNING id`,
          [
            regId,
            vStatus,
            effectiveDate,
            revisionNote || "제정 (엑셀 업로드)",
            me.name,
            publishNow ? new Date().toISOString() : null,
          ]
        );
        const versionId = Number(vIns.rows[0].id);
        await insertClauses(client, versionId, normalizedClauses);
        await client.query("COMMIT");
        return NextResponse.json({
          success: true,
          id: regId,
          versionId,
          status: vStatus,
          clauseCount: normalizedClauses.length,
        });
      }

      if (mode === "REVISE") {
        const regulationId = Number(body.regulationId || 0);
        if (!regulationId) return fail("개정 대상 규정 ID가 필요합니다.");

        client = await pool.connect();
        await client.query("BEGIN");
        const regChk = await client.query(
          `SELECT id FROM hr_sa_regulations WHERE id = $1 AND is_deleted = FALSE FOR UPDATE`,
          [regulationId]
        );
        if (regChk.rows.length === 0) {
          await client.query("ROLLBACK");
          return fail("규정을 찾을 수 없습니다.", 404);
        }

        const existingDraft = await client.query(
          `SELECT id FROM hr_sa_regulation_versions WHERE regulation_id = $1 AND status = 'DRAFT' LIMIT 1`,
          [regulationId]
        );
        let versionId = existingDraft.rows[0] ? Number(existingDraft.rows[0].id) : 0;
        if (!versionId) {
          const maxRes = await client.query(
            `SELECT COALESCE(MAX(version_no),0) AS mx FROM hr_sa_regulation_versions WHERE regulation_id = $1`,
            [regulationId]
          );
          const nextNo = Number(maxRes.rows[0].mx) + 1;
          const vIns = await client.query(
            `INSERT INTO hr_sa_regulation_versions
               (regulation_id, version_no, status, effective_date, revision_note, created_by)
             VALUES ($1, $2, 'DRAFT', $3, $4, $5) RETURNING id`,
            [regulationId, nextNo, effectiveDate, revisionNote || "엑셀 업로드 개정안", me.name]
          );
          versionId = Number(vIns.rows[0].id);
        } else {
          await client.query(
            `UPDATE hr_sa_regulation_versions
             SET effective_date = COALESCE(NULLIF($2::text, ''), effective_date),
                 revision_note = COALESCE(NULLIF($3::text, ''), revision_note)
             WHERE id = $1`,
            [versionId, effectiveDate, revisionNote]
          );
        }

        await client.query(`DELETE FROM hr_sa_regulation_clauses WHERE version_id = $1`, [versionId]);
        await insertClauses(client, versionId, clauses);
        await client.query(`UPDATE hr_sa_regulations SET updated_at = NOW() WHERE id = $1`, [
          regulationId,
        ]);
        await client.query("COMMIT");
        return NextResponse.json({
          success: true,
          id: regulationId,
          versionId,
          status: "DRAFT",
          clauseCount: clauses.length,
        });
      }

      return fail("지원하지 않는 업로드 모드입니다.");
    }

    if (action === "DISCARD_DRAFT") {
      const versionId = Number(body.versionId || 0);
      if (!versionId) return fail("차수 ID가 필요합니다.");
      const del = await pool.query(
        `DELETE FROM hr_sa_regulation_versions WHERE id = $1 AND status = 'DRAFT' RETURNING id`,
        [versionId]
      );
      if ((del.rowCount ?? 0) === 0) return fail("폐기할 개정 초안을 찾을 수 없습니다.", 404);
      return NextResponse.json({ success: true, versionId });
    }

    return fail("지원하지 않는 요청 구분입니다.");
  } catch (err) {
    if (client) await client.query("ROLLBACK").catch(() => {});
    console.error("[POST /api/hr/regulations]", err);
    return fail(err instanceof Error ? err.message : "규정 처리 중 오류가 발생했습니다.", 500);
  } finally {
    if (client) client.release();
  }
}

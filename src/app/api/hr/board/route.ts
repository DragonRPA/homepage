import { NextResponse } from "next/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import { getHrSessionFromRequest } from "@/lib/hrStandaloneSession";
import {
  HR_BOARD_CATEGORY_LABELS,
  type HrBoardCategory,
  type HrRoleCode,
} from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

const VALID_BOARD_CATEGORIES = new Set<HrBoardCategory>([
  "NOTICE",
  "FREE",
  "DEPT",
  "CUSTOM",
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

    if (action === "CREATE_POST") {
      const rawCat = String(
        body.boardCategory || "FREE"
      ).toUpperCase() as HrBoardCategory;
      const boardCategory: HrBoardCategory = VALID_BOARD_CATEGORIES.has(rawCat)
        ? rawCat
        : "FREE";

      if (boardCategory === "NOTICE" && !isManagerOrAdmin) {
        return NextResponse.json(
          { success: false, error: "사내공지 등록은 관리자 권한이 필요합니다." },
          { status: 403 }
        );
      }

      const title = String(body.title || "").trim();
      const content = String(body.content || "").trim();
      const boardName =
        String(body.boardName || "").trim() ||
        HR_BOARD_CATEGORY_LABELS[boardCategory];
      const isPinned = isManagerOrAdmin ? Boolean(body.isPinned) : false;
      const requireReadReceipt = Boolean(body.requireReadReceipt);
      const attachmentName = String(body.attachmentName || "").trim();

      if (!title || !content) {
        return NextResponse.json(
          { success: false, error: "게시글 제목과 본문 내용을 입력해 주세요." },
          { status: 400 }
        );
      }

      const insRes = await pool.query<{ id: number }>(
        `INSERT INTO hr_sa_board_posts (
           board_category,
           board_name,
           title,
           content,
           is_pinned,
           require_read_receipt,
           attachment_name,
           author_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          boardCategory,
          boardName,
          title,
          content,
          isPinned,
          requireReadReceipt,
          attachmentName,
          meId,
        ]
      );

      const postId = Number(insRes.rows[0].id);
      await pool.query(
        `INSERT INTO hr_sa_board_reads (post_id, employee_id, read_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (post_id, employee_id) DO NOTHING`,
        [postId, meId]
      );

      return NextResponse.json({ success: true, id: postId });
    }

    if (action === "CONFIRM_READ") {
      const postId = Number(body.postId ?? body.id ?? 0);
      if (!postId) {
        return NextResponse.json(
          { success: false, error: "게시글 ID가 필요합니다." },
          { status: 400 }
        );
      }

      const postCheck = await pool.query(
        `SELECT id FROM hr_sa_board_posts WHERE id = $1 LIMIT 1`,
        [postId]
      );
      if (postCheck.rows.length === 0) {
        return NextResponse.json(
          { success: false, error: "대상 게시글을 찾을 수 없습니다." },
          { status: 404 }
        );
      }

      await pool.query(
        `INSERT INTO hr_sa_board_reads (post_id, employee_id, read_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (post_id, employee_id) DO NOTHING`,
        [postId, meId]
      );

      return NextResponse.json({ success: true });
    }

    if (action === "DELETE_POST") {
      const postId = Number(body.postId ?? body.id ?? 0);
      if (!postId) {
        return NextResponse.json(
          { success: false, error: "삭제할 게시글 ID가 필요합니다." },
          { status: 400 }
        );
      }

      const checkRes = await pool.query<{ author_id: number }>(
        `SELECT author_id FROM hr_sa_board_posts WHERE id = $1 LIMIT 1`,
        [postId]
      );
      const row = checkRes.rows[0];
      if (!row) {
        return NextResponse.json(
          { success: false, error: "삭제할 게시글을 찾을 수 없습니다." },
          { status: 404 }
        );
      }

      if (Number(row.author_id) !== meId && !isManagerOrAdmin) {
        return NextResponse.json(
          { success: false, error: "작성자 본인 또는 관리자만 삭제할 수 있습니다." },
          { status: 403 }
        );
      }

      await pool.query(`DELETE FROM hr_sa_board_posts WHERE id = $1`, [postId]);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { success: false, error: "지원하지 않는 요청 구분입니다." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/hr/board]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "게시판 처리 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

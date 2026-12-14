import "server-only";
import type { PoolClient } from "pg";
import { getErpPool } from "./supabaseErp";
import { seedScmDemoData } from "./scmDemoSeed";

/**
 * 식자재 구매관리(SCM) 신규영업 데모 시스템 전용 PostgreSQL 스키마 초기화 모듈
 * - 기존 erp_* 및 hr_sa_* 테이블에 절대 접근하지 않으며 scm_demo_* 17개 독립 테이블만 관리한다.
 * - 프로세스 내 1회 DDL 캐시(globalThis.__scmDemoSchemaReady) 및 시드 0건 시 자동 초기 적재를 보장한다.
 */

declare global {
  // eslint-disable-next-line no-var
  var __scmDemoSchemaReady: boolean | undefined;
  // eslint-disable-next-line no-var
  var __scmDemoSchemaInitPromise: Promise<void> | undefined;
}

const SCM_DEMO_DDL = `
  CREATE TABLE IF NOT EXISTS scm_demo_orgs (
    org_cd VARCHAR(20) PRIMARY KEY,
    org_nm VARCHAR(120) NOT NULL,
    org_type VARCHAR(20) NOT NULL,
    brand VARCHAR(60) NOT NULL DEFAULT '',
    region VARCHAR(60) NOT NULL DEFAULT '',
    tel VARCHAR(40) NOT NULL DEFAULT '',
    ship_addr VARCHAR(255) NOT NULL DEFAULT '',
    use_yn CHAR(1) NOT NULL DEFAULT 'Y'
  );

  CREATE TABLE IF NOT EXISTS scm_demo_vendors (
    vendor_cd VARCHAR(20) PRIMARY KEY,
    vendor_nm VARCHAR(120) NOT NULL,
    biz_no VARCHAR(20) NOT NULL DEFAULT '',
    category VARCHAR(80) NOT NULL DEFAULT '',
    contact_nm VARCHAR(60) NOT NULL DEFAULT '',
    tel1 VARCHAR(40) NOT NULL DEFAULT '',
    tel2 VARCHAR(40) NOT NULL DEFAULT '',
    email VARCHAR(120) NOT NULL DEFAULT '',
    pay_term VARCHAR(60) NOT NULL DEFAULT '익월 말 현금',
    ship_days VARCHAR(60) NOT NULL DEFAULT '매일',
    min_amt BIGINT NOT NULL DEFAULT 0,
    portal_type VARCHAR(30) NOT NULL DEFAULT 'ALIMTALK',
    portal_url VARCHAR(255) NOT NULL DEFAULT '',
    use_yn CHAR(1) NOT NULL DEFAULT 'Y'
  );

  CREATE TABLE IF NOT EXISTS scm_demo_users (
    user_id VARCHAR(20) PRIMARY KEY,
    login_id VARCHAR(60) NOT NULL UNIQUE,
    user_nm VARCHAR(60) NOT NULL,
    org_cd VARCHAR(20) NOT NULL,
    org_nm VARCHAR(120) NOT NULL,
    org_kind VARCHAR(20) NOT NULL DEFAULT 'INTERNAL',
    brand VARCHAR(60) NOT NULL DEFAULT '',
    dept_title VARCHAR(80) NOT NULL DEFAULT '',
    mobile VARCHAR(40) NOT NULL DEFAULT '',
    email VARCHAR(120) NOT NULL DEFAULT '',
    role_cd VARCHAR(10) NOT NULL,
    price_auth_yn CHAR(1) NOT NULL DEFAULT 'N',
    use_yn CHAR(1) NOT NULL DEFAULT 'Y'
  );

  CREATE TABLE IF NOT EXISTS scm_demo_auth_logs (
    log_id SERIAL PRIMARY KEY,
    target_user_id VARCHAR(20) NOT NULL,
    target_user_nm VARCHAR(60) NOT NULL,
    perm_name VARCHAR(80) NOT NULL,
    prev_val CHAR(1) NOT NULL,
    next_val CHAR(1) NOT NULL,
    actor_id VARCHAR(20) NOT NULL,
    actor_nm VARCHAR(60) NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    created_at VARCHAR(30) NOT NULL
  );

  CREATE TABLE IF NOT EXISTS scm_demo_materials (
    mat_cd VARCHAR(20) PRIMARY KEY,
    mat_nm VARCHAR(120) NOT NULL,
    alias TEXT NOT NULL DEFAULT '',
    use_yn CHAR(1) NOT NULL DEFAULT 'Y'
  );

  CREATE TABLE IF NOT EXISTS scm_demo_items (
    item_cd VARCHAR(20) PRIMARY KEY,
    item_nm VARCHAR(160) NOT NULL,
    mat_cd VARCHAR(20) NOT NULL,
    category VARCHAR(80) NOT NULL DEFAULT '',
    spec VARCHAR(120) NOT NULL DEFAULT '',
    unit VARCHAR(30) NOT NULL,
    pack_qty INTEGER NOT NULL DEFAULT 1,
    tax_type VARCHAR(10) NOT NULL DEFAULT 'TAX',
    avg_order_qty INTEGER NOT NULL DEFAULT 1,
    use_yn CHAR(1) NOT NULL DEFAULT 'Y'
  );

  CREATE TABLE IF NOT EXISTS scm_demo_item_vendors (
    item_cd VARCHAR(20) NOT NULL,
    vendor_cd VARCHAR(20) NOT NULL,
    rank_no INTEGER NOT NULL DEFAULT 1,
    use_yn CHAR(1) NOT NULL DEFAULT 'Y',
    unit_price BIGINT NOT NULL DEFAULT 0,
    price_from VARCHAR(10) NOT NULL,
    scheduled_price BIGINT,
    scheduled_from VARCHAR(10),
    upd_by VARCHAR(60) NOT NULL DEFAULT '',
    upd_at VARCHAR(30) NOT NULL DEFAULT '',
    PRIMARY KEY (item_cd, vendor_cd)
  );

  CREATE TABLE IF NOT EXISTS scm_demo_price_hists (
    hist_id SERIAL PRIMARY KEY,
    item_cd VARCHAR(20) NOT NULL,
    vendor_cd VARCHAR(20) NOT NULL,
    old_price BIGINT NOT NULL DEFAULT 0,
    new_price BIGINT NOT NULL DEFAULT 0,
    change_rate NUMERIC(8,2) NOT NULL DEFAULT 0,
    price_from VARCHAR(10) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'APPLIED',
    retro_yn CHAR(1) NOT NULL DEFAULT 'N',
    retro_cnt INTEGER NOT NULL DEFAULT 0,
    include_done_yn CHAR(1) NOT NULL DEFAULT 'N',
    reason TEXT NOT NULL DEFAULT '',
    actor_id VARCHAR(20) NOT NULL,
    actor_nm VARCHAR(60) NOT NULL,
    created_at VARCHAR(30) NOT NULL
  );

  CREATE TABLE IF NOT EXISTS scm_demo_rank_logs (
    log_id SERIAL PRIMARY KEY,
    item_cd VARCHAR(20) NOT NULL,
    item_nm VARCHAR(160) NOT NULL,
    summary TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    actor_id VARCHAR(20) NOT NULL,
    actor_nm VARCHAR(60) NOT NULL,
    created_at VARCHAR(30) NOT NULL
  );

  CREATE TABLE IF NOT EXISTS scm_demo_pos (
    po_no VARCHAR(30) PRIMARY KEY,
    po_dt VARCHAR(10) NOT NULL,
    reg_at VARCHAR(30) NOT NULL,
    org_cd VARCHAR(20) NOT NULL,
    req_user_id VARCHAR(20) NOT NULL,
    req_user_nm VARCHAR(60) NOT NULL,
    vendor_cd VARCHAR(20) NOT NULL,
    due_dt VARCHAR(10) NOT NULL,
    memo TEXT NOT NULL DEFAULT '',
    orig_po_amt BIGINT NOT NULL DEFAULT 0,
    po_supply_amt BIGINT NOT NULL DEFAULT 0,
    po_vat_amt BIGINT NOT NULL DEFAULT 0,
    po_amt BIGINT NOT NULL DEFAULT 0,
    conf_supply_amt BIGINT,
    conf_vat_amt BIGINT,
    conf_amt BIGINT,
    claim_deduct_amt BIGINT NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL,
    last_gr_dt VARCHAR(10),
    appr_by VARCHAR(20),
    appr_nm VARCHAR(60),
    appr_at VARCHAR(30),
    reject_reason TEXT,
    send_by VARCHAR(20),
    send_nm VARCHAR(60),
    send_at VARCHAR(30),
    ack_by VARCHAR(20),
    ack_nm VARCHAR(60),
    ack_at VARCHAR(30),
    ack_type VARCHAR(20) NOT NULL DEFAULT 'NONE',
    vendor_reply_note TEXT,
    promised_dt VARCHAR(10),
    rpa_status VARCHAR(20) NOT NULL DEFAULT 'NONE',
    rpa_ref_no VARCHAR(60),
    rpa_executed_at VARCHAR(30),
    cancel_by VARCHAR(20),
    cancel_nm VARCHAR(60),
    cancel_at VARCHAR(30),
    cancel_reason TEXT,
    nodlv_reason TEXT,
    nodlv_by VARCHAR(20),
    nodlv_nm VARCHAR(60),
    nodlv_at VARCHAR(30),
    origin_po_no VARCHAR(30),
    replacement_po_no VARCHAR(30),
    close_yn CHAR(1) NOT NULL DEFAULT 'N',
    close_reason TEXT,
    close_by VARCHAR(20),
    close_nm VARCHAR(60),
    close_at VARCHAR(30),
    hq_conf_by VARCHAR(20),
    hq_conf_nm VARCHAR(60),
    hq_conf_at VARCHAR(30),
    hq_memo TEXT,
    vendor_token VARCHAR(80) NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS scm_demo_po_lines (
    po_no VARCHAR(30) NOT NULL,
    line_no INTEGER NOT NULL,
    item_cd VARCHAR(20) NOT NULL,
    qty INTEGER NOT NULL DEFAULT 0,
    orig_unit_price BIGINT NOT NULL DEFAULT 0,
    unit_price BIGINT NOT NULL DEFAULT 0,
    supply_amt BIGINT NOT NULL DEFAULT 0,
    vat_amt BIGINT NOT NULL DEFAULT 0,
    amt BIGINT NOT NULL DEFAULT 0,
    rcv_qty INTEGER NOT NULL DEFAULT 0,
    return_qty INTEGER NOT NULL DEFAULT 0,
    close_qty INTEGER NOT NULL DEFAULT 0,
    vendor_avail_qty INTEGER,
    conf_supply_amt BIGINT NOT NULL DEFAULT 0,
    conf_vat_amt BIGINT NOT NULL DEFAULT 0,
    conf_amt BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (po_no, line_no)
  );

  CREATE TABLE IF NOT EXISTS scm_demo_grs (
    gr_id SERIAL PRIMARY KEY,
    gr_no VARCHAR(30) NOT NULL,
    po_no VARCHAR(30) NOT NULL,
    line_no INTEGER NOT NULL,
    seq INTEGER NOT NULL DEFAULT 1,
    gr_type VARCHAR(20) NOT NULL DEFAULT 'INBOUND',
    org_cd VARCHAR(20) NOT NULL,
    vendor_cd VARCHAR(20) NOT NULL,
    item_cd VARCHAR(20) NOT NULL,
    po_qty INTEGER NOT NULL DEFAULT 0,
    gr_dt VARCHAR(10) NOT NULL,
    gr_qty INTEGER NOT NULL DEFAULT 0,
    diff_qty INTEGER NOT NULL DEFAULT 0,
    diff_reason TEXT NOT NULL DEFAULT '',
    gr_price BIGINT NOT NULL DEFAULT 0,
    gr_supply_amt BIGINT NOT NULL DEFAULT 0,
    gr_vat_amt BIGINT NOT NULL DEFAULT 0,
    gr_amt BIGINT NOT NULL DEFAULT 0,
    insp_by VARCHAR(20) NOT NULL,
    insp_nm VARCHAR(60) NOT NULL,
    reg_at VARCHAR(30) NOT NULL,
    attach_name VARCHAR(200) NOT NULL DEFAULT '',
    attach_mime VARCHAR(80) NOT NULL DEFAULT '',
    attach_data_url TEXT NOT NULL DEFAULT '',
    ocr_verified_yn CHAR(1) NOT NULL DEFAULT 'N',
    ocr_summary TEXT,
    hq_conf_yn CHAR(1) NOT NULL DEFAULT 'N',
    close_yn CHAR(1) NOT NULL DEFAULT 'N'
  );

  CREATE TABLE IF NOT EXISTS scm_demo_gr_drafts (
    po_no VARCHAR(30) PRIMARY KEY,
    org_cd VARCHAR(20) NOT NULL,
    gr_dt VARCHAR(10) NOT NULL,
    quantities_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    saved_by VARCHAR(60) NOT NULL DEFAULT '',
    saved_at VARCHAR(30) NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS scm_demo_po_logs (
    log_id SERIAL PRIMARY KEY,
    po_no VARCHAR(30) NOT NULL,
    org_cd VARCHAR(20) NOT NULL,
    action_type VARCHAR(60) NOT NULL,
    prev_status VARCHAR(20),
    next_status VARCHAR(20),
    actor_id VARCHAR(20) NOT NULL,
    actor_nm VARCHAR(60) NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    created_at VARCHAR(30) NOT NULL
  );

  CREATE TABLE IF NOT EXISTS scm_demo_noti_logs (
    noti_id SERIAL PRIMARY KEY,
    po_no VARCHAR(30) NOT NULL,
    recipient_nm VARCHAR(80) NOT NULL,
    recipient_mobile VARCHAR(40) NOT NULL,
    recipient_org_cd VARCHAR(20) NOT NULL,
    channel VARCHAR(30) NOT NULL,
    template_code VARCHAR(40) NOT NULL,
    title VARCHAR(160) NOT NULL,
    message TEXT NOT NULL,
    button_label VARCHAR(80) NOT NULL DEFAULT '',
    target_role VARCHAR(20) NOT NULL,
    target_vendor_cd VARCHAR(20),
    target_user_id VARCHAR(20),
    result VARCHAR(20) NOT NULL DEFAULT '성공',
    created_at VARCHAR(30) NOT NULL
  );

  CREATE TABLE IF NOT EXISTS scm_demo_tax_invoices (
    tax_inv_id SERIAL PRIMARY KEY,
    year_month VARCHAR(7) NOT NULL,
    issue_dt VARCHAR(10) NOT NULL,
    vendor_cd VARCHAR(20) NOT NULL,
    doc_kind VARCHAR(40) NOT NULL,
    approval_no VARCHAR(60) NOT NULL,
    supply_amt BIGINT NOT NULL DEFAULT 0,
    vat_amt BIGINT NOT NULL DEFAULT 0,
    total_amt BIGINT NOT NULL DEFAULT 0,
    diff_approved_yn CHAR(1) NOT NULL DEFAULT 'N',
    diff_memo TEXT NOT NULL DEFAULT '',
    payment_req_yn CHAR(1) NOT NULL DEFAULT 'N',
    payment_req_at VARCHAR(30)
  );

  CREATE TABLE IF NOT EXISTS scm_demo_period_locks (
    year_month VARCHAR(7) PRIMARY KEY,
    locked_yn CHAR(1) NOT NULL DEFAULT 'N',
    total_conf_amt BIGINT NOT NULL DEFAULT 0,
    total_tax_inv_amt BIGINT NOT NULL DEFAULT 0,
    approved_diff_amt BIGINT NOT NULL DEFAULT 0,
    unmatched_diff_amt BIGINT NOT NULL DEFAULT 0,
    payment_status VARCHAR(30) NOT NULL DEFAULT '미요청',
    locked_by VARCHAR(20),
    locked_nm VARCHAR(60),
    locked_at VARCHAR(30),
    note TEXT NOT NULL DEFAULT ''
  );

  CREATE INDEX IF NOT EXISTS idx_scm_demo_pos_org_status ON scm_demo_pos(org_cd, status);
  CREATE INDEX IF NOT EXISTS idx_scm_demo_pos_vendor_status ON scm_demo_pos(vendor_cd, status);
  CREATE INDEX IF NOT EXISTS idx_scm_demo_pos_token ON scm_demo_pos(vendor_token);
  CREATE INDEX IF NOT EXISTS idx_scm_demo_po_lines_item ON scm_demo_po_lines(item_cd);
  CREATE INDEX IF NOT EXISTS idx_scm_demo_grs_po ON scm_demo_grs(po_no, line_no);
  CREATE INDEX IF NOT EXISTS idx_scm_demo_tax_inv_ym ON scm_demo_tax_invoices(year_month, vendor_cd);
`;

async function ensureDdlOnce(client: PoolClient): Promise<void> {
  if (globalThis.__scmDemoSchemaReady) return;
  if (!globalThis.__scmDemoSchemaInitPromise) {
    globalThis.__scmDemoSchemaInitPromise = (async () => {
      await client.query(SCM_DEMO_DDL);
      globalThis.__scmDemoSchemaReady = true;
    })().catch((err) => {
      globalThis.__scmDemoSchemaInitPromise = undefined;
      throw err;
    });
  }
  await globalThis.__scmDemoSchemaInitPromise;
}

/**
 * 스키마 DDL 1회 보장 및 scm_demo_orgs 시드 0건 시 자동 초기 데이터 적재
 */
export async function ensureScmDemoReady(existingClient?: PoolClient): Promise<void> {
  const pool = getErpPool();
  const client = existingClient ?? (await pool.connect());
  const ownsClient = !existingClient;

  try {
    await ensureDdlOnce(client);

    const cntRes = await client.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM scm_demo_orgs`
    );
    const orgCount = Number(cntRes.rows[0]?.cnt ?? 0);

    if (orgCount === 0) {
      if (ownsClient) await client.query("BEGIN");
      try {
        const recheck = await client.query<{ cnt: number }>(
          `SELECT COUNT(*)::int AS cnt FROM scm_demo_orgs`
        );
        if (Number(recheck.rows[0]?.cnt ?? 0) === 0) {
          await seedScmDemoData(client, false);
        }
        if (ownsClient) await client.query("COMMIT");
      } catch (seedErr) {
        if (ownsClient) await client.query("ROLLBACK");
        throw seedErr;
      }
    }
  } finally {
    if (ownsClient) {
      client.release();
    }
  }
}

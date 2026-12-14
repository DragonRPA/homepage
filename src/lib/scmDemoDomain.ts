import "server-only";
import type { PoolClient } from "pg";
import type {
  ScmAckType,
  ScmAuthLog,
  ScmBootstrapPayload,
  ScmGrDraft,
  ScmGrRecord,
  ScmGrType,
  ScmItem,
  ScmItemVendor,
  ScmMaterial,
  ScmNotiLog,
  ScmOrg,
  ScmOrgType,
  ScmPeriodLock,
  ScmPoHeader,
  ScmPoLine,
  ScmPoLog,
  ScmPoStatus,
  ScmPriceHist,
  ScmRankLog,
  ScmRetroPreviewRow,
  ScmRoleCode,
  ScmTaxInvoice,
  ScmTaxType,
  ScmUser,
  ScmVendor,
  ScmVendorPortalType,
} from "./scmDemoTypes";
import { getKstNowParts } from "./scmDemoSeed";

export class ScmDomainError extends Error {
  public readonly statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "ScmDomainError";
    this.statusCode = statusCode;
  }
}

export interface ExecuteScmActionOutput {
  message: string;
  createdPoNos?: string[];
  previewRows?: ScmRetroPreviewRow[];
}

export function assertHqRole(actor: ScmUser, allowFinance = false): void {
  const allowed: ScmRoleCode[] = allowFinance ? ["R01", "R02", "R03"] : ["R01", "R02"];
  if (!allowed.includes(actor.roleCd)) {
    throw new ScmDomainError("본사 담당자 권한이 필요한 작업입니다.", 403);
  }
}

export function maskMobileNumber(raw: string | null | undefined): string {
  if (!raw) return "";
  const trimmed = String(raw).trim();
  const m = trimmed.match(/^(\d{2,3})-?(\d{3,4})-?(\d{4})$/);
  return m ? `${m[1]}-****-${m[3]}` : trimmed;
}

export function calcScmLineAmounts(
  qty: number,
  unitPrice: number,
  taxType: ScmTaxType
): { supplyAmt: number; vatAmt: number; amt: number } {
  const safeQty = Math.trunc(Number(qty) || 0);
  const safePrice = Math.max(0, Math.trunc(Number(unitPrice) || 0));
  const supplyAmt = safeQty * safePrice;
  const vatAmt = taxType === "TAX" ? Math.trunc(supplyAmt * 0.1) : 0;
  return { supplyAmt, vatAmt, amt: supplyAmt + vatAmt };
}

export function parseKstTimestampMs(ts: string | null | undefined): number | null {
  if (!ts) return null;
  const s = String(ts).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return Date.parse(`${s}T00:00:00+09:00`);
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(:\d{2})?$/.test(s)) {
    const normalized = s.replace(/\s+/, "T");
    const withSec = normalized.length === 16 ? `${normalized}:00` : normalized;
    return Date.parse(`${withSec}+09:00`);
  }
  const parsed = Date.parse(s);
  return Number.isNaN(parsed) ? null : parsed;
}

function diffCalendarDays(laterYmd: string, earlierYmd: string): number {
  const [y1, m1, d1] = laterYmd.split("-").map(Number);
  const [y2, m2, d2] = earlierYmd.split("-").map(Number);
  if (!y1 || !y2) return 0;
  return Math.floor((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y2, m2 - 1, d2)) / 86400000);
}

export function computePoDelayInfo(
  status: ScmPoStatus,
  regAt: string,
  sendAt: string | null,
  dueDt: string,
  todayKst: string,
  nowMs: number
): { delayDays: number; delayLabel: string | null } {
  const DAY_MS = 86400000;
  if (status === "REQ") {
    const regMs = parseKstTimestampMs(regAt);
    if (regMs !== null && nowMs - regMs >= DAY_MS) {
      const days = Math.max(1, Math.floor((nowMs - regMs) / DAY_MS));
      return { delayDays: days, delayLabel: `${days}일째` };
    }
  } else if (status === "SENT") {
    const baseMs = parseKstTimestampMs(sendAt || regAt);
    if (baseMs !== null && nowMs - baseMs >= DAY_MS) {
      const days = Math.max(1, Math.floor((nowMs - baseMs) / DAY_MS));
      return { delayDays: days, delayLabel: `${days}일째` };
    }
  } else if ((status === "ACK" || status === "PART") && dueDt && dueDt < todayKst) {
    const days = Math.max(1, diffCalendarDays(todayKst, dueDt));
    return { delayDays: days, delayLabel: `${days}일 경과` };
  }
  return { delayDays: 0, delayLabel: null };
}

function mapUserRow(r: Record<string, unknown>): ScmUser {
  return {
    userId: String(r.user_id),
    loginId: String(r.login_id),
    userNm: String(r.user_nm),
    orgCd: String(r.org_cd),
    orgNm: String(r.org_nm),
    orgKind: String(r.org_kind) === "VENDOR" ? "VENDOR" : "INTERNAL",
    brand: String(r.brand ?? ""),
    deptTitle: String(r.dept_title ?? ""),
    mobile: String(r.mobile ?? ""),
    email: String(r.email ?? ""),
    roleCd: String(r.role_cd) as ScmRoleCode,
    priceAuthYn: String(r.price_auth_yn) === "Y" ? "Y" : "N",
    useYn: String(r.use_yn) === "N" ? "N" : "Y",
  };
}

export async function resolveScmActiveUser(
  client: PoolClient,
  userId?: string | null,
  vendorToken?: string | null
): Promise<ScmUser> {
  if (vendorToken && String(vendorToken).trim()) {
    const tok = String(vendorToken).trim();
    const poRes = await client.query<{ vendor_cd: string }>(
      `SELECT vendor_cd FROM scm_demo_pos WHERE vendor_token = $1 LIMIT 1`,
      [tok]
    );
    let targetVendorCd = poRes.rows[0]?.vendor_cd;
    if (!targetVendorCd) {
      const m = tok.match(/^VTOK-(V\d{3,4})-/);
      if (m) targetVendorCd = m[1];
    }
    if (targetVendorCd) {
      const vuRes = await client.query(
        `SELECT * FROM scm_demo_users WHERE org_cd = $1 AND role_cd = 'R06' ORDER BY user_id ASC LIMIT 1`,
        [targetVendorCd]
      );
      if (vuRes.rows[0]) return mapUserRow(vuRes.rows[0]);

      const vRes = await client.query(
        `SELECT * FROM scm_demo_vendors WHERE vendor_cd = $1 LIMIT 1`,
        [targetVendorCd]
      );
      if (vRes.rows[0]) {
        const v = vRes.rows[0];
        return {
          userId: `UV_${String(v.vendor_cd)}`,
          loginId: `vendor.${String(v.vendor_cd).toLowerCase()}`,
          userNm: String(v.contact_nm || v.vendor_nm),
          orgCd: String(v.vendor_cd),
          orgNm: String(v.vendor_nm),
          orgKind: "VENDOR",
          brand: "공급사",
          deptTitle: "영업담당",
          mobile: String(v.tel2 || v.tel1 || ""),
          email: String(v.email || ""),
          roleCd: "R06",
          priceAuthYn: "N",
          useYn: "Y",
        };
      }
    }
  }

  if (userId && String(userId).trim()) {
    const uRes = await client.query(
      `SELECT * FROM scm_demo_users WHERE user_id = $1 LIMIT 1`,
      [String(userId).trim()]
    );
    if (uRes.rows[0]) return mapUserRow(uRes.rows[0]);
  }

  const fallbackRes = await client.query(
    `SELECT * FROM scm_demo_users ORDER BY CASE WHEN user_id = 'U0001' THEN 0 ELSE 1 END, user_id ASC LIMIT 1`
  );
  if (!fallbackRes.rows[0]) {
    throw new ScmDomainError("시연 사용자 계정이 존재하지 않습니다.", 500);
  }
  return mapUserRow(fallbackRes.rows[0]);
}

/**
 * 역할(R01~R06) 및 소속 조직(orgCd) 기반 서버 데이터 격리가 적용된 부트스트랩 페이로드 생성
 */
export async function buildScmBootstrapPayload(
  client: PoolClient,
  userId?: string | null,
  vendorToken?: string | null
): Promise<ScmBootstrapPayload> {
  const todayKst = getKstNowParts().ymd;
  const nowMs = Date.now();
  const activeUser = await resolveScmActiveUser(client, userId, vendorToken);

  const bundleRes = await client.query<{ bundle: Record<string, any[]> }>(
    `SELECT json_build_object(
      'users', COALESCE((SELECT json_agg(t) FROM (SELECT * FROM scm_demo_users ORDER BY user_id ASC) t), '[]'::json),
      'orgs', COALESCE((SELECT json_agg(t) FROM (SELECT * FROM scm_demo_orgs ORDER BY org_cd ASC) t), '[]'::json),
      'vendors', COALESCE((SELECT json_agg(t) FROM (SELECT * FROM scm_demo_vendors ORDER BY vendor_cd ASC) t), '[]'::json),
      'mats', COALESCE((SELECT json_agg(t) FROM (SELECT * FROM scm_demo_materials ORDER BY mat_cd ASC) t), '[]'::json),
      'items', COALESCE((SELECT json_agg(t) FROM (
        SELECT i.*, COALESCE(m.mat_nm, '') AS mat_nm
        FROM scm_demo_items i LEFT JOIN scm_demo_materials m ON m.mat_cd = i.mat_cd
        ORDER BY i.item_cd ASC
      ) t), '[]'::json),
      'ivs', COALESCE((SELECT json_agg(t) FROM (
        SELECT iv.*, i.item_nm, i.mat_cd, COALESCE(m.mat_nm, '') AS mat_nm, i.spec, i.unit, i.tax_type,
               v.vendor_nm, v.ship_days, v.min_amt
        FROM scm_demo_item_vendors iv
        JOIN scm_demo_items i ON i.item_cd = iv.item_cd
        LEFT JOIN scm_demo_materials m ON m.mat_cd = i.mat_cd
        JOIN scm_demo_vendors v ON v.vendor_cd = iv.vendor_cd
        ORDER BY iv.item_cd ASC, iv.rank_no ASC, iv.vendor_cd ASC
      ) t), '[]'::json),
      'phs', COALESCE((SELECT json_agg(t) FROM (
        SELECT ph.*, COALESCE(i.item_nm, ph.item_cd) AS item_nm, COALESCE(v.vendor_nm, ph.vendor_cd) AS vendor_nm
        FROM scm_demo_price_hists ph
        LEFT JOIN scm_demo_items i ON i.item_cd = ph.item_cd
        LEFT JOIN scm_demo_vendors v ON v.vendor_cd = ph.vendor_cd
        ORDER BY ph.hist_id DESC
      ) t), '[]'::json),
      'authLogs', COALESCE((SELECT json_agg(t) FROM (SELECT * FROM scm_demo_auth_logs ORDER BY log_id DESC) t), '[]'::json),
      'rankLogs', COALESCE((SELECT json_agg(t) FROM (SELECT * FROM scm_demo_rank_logs ORDER BY log_id DESC) t), '[]'::json),
      'pos', COALESCE((SELECT json_agg(t) FROM (SELECT * FROM scm_demo_pos ORDER BY po_dt DESC, po_no DESC) t), '[]'::json),
      'lines', COALESCE((SELECT json_agg(t) FROM (
        SELECT pl.*, i.mat_cd, COALESCE(m.mat_nm, '') AS mat_nm, i.item_nm, i.spec, i.unit, i.tax_type
        FROM scm_demo_po_lines pl
        JOIN scm_demo_items i ON i.item_cd = pl.item_cd
        LEFT JOIN scm_demo_materials m ON m.mat_cd = i.mat_cd
        ORDER BY pl.po_no ASC, pl.line_no ASC
      ) t), '[]'::json),
      'grs', COALESCE((SELECT json_agg(t) FROM (
        SELECT g.*, COALESCE(o.org_nm, g.org_cd) AS org_nm, COALESCE(v.vendor_nm, g.vendor_cd) AS vendor_nm,
               COALESCE(i.item_nm, g.item_cd) AS item_nm, COALESCE(i.unit, '') AS unit, COALESCE(i.tax_type, 'TAX') AS tax_type
        FROM scm_demo_grs g
        LEFT JOIN scm_demo_orgs o ON o.org_cd = g.org_cd
        LEFT JOIN scm_demo_vendors v ON v.vendor_cd = g.vendor_cd
        LEFT JOIN scm_demo_items i ON i.item_cd = g.item_cd
        ORDER BY g.gr_id DESC
      ) t), '[]'::json),
      'grDrafts', COALESCE((SELECT json_agg(t) FROM (SELECT * FROM scm_demo_gr_drafts ORDER BY saved_at DESC) t), '[]'::json),
      'poLogs', COALESCE((SELECT json_agg(t) FROM (SELECT * FROM scm_demo_po_logs ORDER BY log_id DESC) t), '[]'::json),
      'notiLogs', COALESCE((SELECT json_agg(t) FROM (SELECT * FROM scm_demo_noti_logs ORDER BY noti_id DESC) t), '[]'::json),
      'taxInvs', COALESCE((SELECT json_agg(t) FROM (
        SELECT ti.*, COALESCE(v.vendor_nm, ti.vendor_cd) AS vendor_nm, COALESCE(v.biz_no, '') AS biz_no
        FROM scm_demo_tax_invoices ti LEFT JOIN scm_demo_vendors v ON v.vendor_cd = ti.vendor_cd
        ORDER BY ti.year_month DESC, ti.vendor_cd ASC, ti.tax_inv_id ASC
      ) t), '[]'::json),
      'locks', COALESCE((SELECT json_agg(t) FROM (SELECT * FROM scm_demo_period_locks ORDER BY year_month DESC) t), '[]'::json)
    ) AS bundle`
  );
  const b = bundleRes.rows[0]?.bundle || {};
  const usersRes = { rows: b.users || [] };
  const orgsRes = { rows: b.orgs || [] };
  const vendorsRes = { rows: b.vendors || [] };
  const matsRes = { rows: b.mats || [] };
  const itemsRes = { rows: b.items || [] };
  const ivRes = { rows: b.ivs || [] };
  const phRes = { rows: b.phs || [] };
  const authLogsRes = { rows: b.authLogs || [] };
  const rankLogsRes = { rows: b.rankLogs || [] };
  const posRes = { rows: b.pos || [] };
  const linesRes = { rows: b.lines || [] };
  const grsRes = { rows: b.grs || [] };
  const grDraftsRes = { rows: b.grDrafts || [] };
  const poLogsRes = { rows: b.poLogs || [] };
  const notiLogsRes = { rows: b.notiLogs || [] };
  const taxInvRes = { rows: b.taxInvs || [] };
  const locksRes = { rows: b.locks || [] };

  const personas: ScmUser[] = usersRes.rows.map(mapUserRow);
  const orgs: ScmOrg[] = orgsRes.rows.map((r) => ({
    orgCd: String(r.org_cd),
    orgNm: String(r.org_nm),
    orgType: String(r.org_type) as ScmOrgType,
    brand: String(r.brand ?? ""),
    region: String(r.region ?? ""),
    tel: String(r.tel ?? ""),
    shipAddr: String(r.ship_addr ?? ""),
    useYn: String(r.use_yn) === "N" ? "N" : "Y",
  }));

  const vendors: ScmVendor[] = vendorsRes.rows.map((r) => ({
    vendorCd: String(r.vendor_cd),
    vendorNm: String(r.vendor_nm),
    bizNo: String(r.biz_no ?? ""),
    category: String(r.category ?? ""),
    contactNm: String(r.contact_nm ?? ""),
    tel1: String(r.tel1 ?? ""),
    tel2: String(r.tel2 ?? ""),
    email: String(r.email ?? ""),
    payTerm: String(r.pay_term ?? ""),
    shipDays: String(r.ship_days ?? ""),
    minAmt: Number(r.min_amt ?? 0),
    portalType: String(r.portal_type ?? "ALIMTALK") as ScmVendorPortalType,
    portalUrl: String(r.portal_url ?? ""),
    useYn: String(r.use_yn) === "N" ? "N" : "Y",
  }));

  const materials: ScmMaterial[] = matsRes.rows.map((r) => ({
    matCd: String(r.mat_cd),
    matNm: String(r.mat_nm),
    alias: String(r.alias ?? ""),
    useYn: String(r.use_yn) === "N" ? "N" : "Y",
  }));

  const items: ScmItem[] = itemsRes.rows.map((r) => ({
    itemCd: String(r.item_cd),
    itemNm: String(r.item_nm),
    matCd: String(r.mat_cd),
    matNm: String(r.mat_nm ?? ""),
    category: String(r.category ?? ""),
    spec: String(r.spec ?? ""),
    unit: String(r.unit ?? ""),
    packQty: Number(r.pack_qty ?? 1),
    taxType: String(r.tax_type) === "FREE" ? "FREE" : "TAX",
    avgOrderQty: Number(r.avg_order_qty ?? 1),
    useYn: String(r.use_yn) === "N" ? "N" : "Y",
  }));

  const itemVendors: ScmItemVendor[] = ivRes.rows.map((r) => ({
    itemCd: String(r.item_cd),
    itemNm: String(r.item_nm ?? ""),
    matCd: String(r.mat_cd ?? ""),
    matNm: String(r.mat_nm ?? ""),
    spec: String(r.spec ?? ""),
    unit: String(r.unit ?? ""),
    taxType: String(r.tax_type) === "FREE" ? "FREE" : "TAX",
    vendorCd: String(r.vendor_cd),
    vendorNm: String(r.vendor_nm ?? ""),
    shipDays: String(r.ship_days ?? ""),
    minAmt: Number(r.min_amt ?? 0),
    rankNo: Math.min(3, Math.max(1, Number(r.rank_no ?? 1))) as 1 | 2 | 3,
    useYn: String(r.use_yn) === "N" ? "N" : "Y",
    unitPrice: Number(r.unit_price ?? 0),
    priceFrom: String(r.price_from ?? ""),
    scheduledPrice: r.scheduled_price !== null && r.scheduled_price !== undefined ? Number(r.scheduled_price) : null,
    scheduledFrom: r.scheduled_from ? String(r.scheduled_from) : null,
    updBy: String(r.upd_by ?? ""),
    updAt: String(r.upd_at ?? ""),
  }));

  const priceHists: ScmPriceHist[] = phRes.rows.map((r) => ({
    histId: Number(r.hist_id),
    itemCd: String(r.item_cd),
    itemNm: String(r.item_nm ?? ""),
    vendorCd: String(r.vendor_cd),
    vendorNm: String(r.vendor_nm ?? ""),
    oldPrice: Number(r.old_price ?? 0),
    newPrice: Number(r.new_price ?? 0),
    changeRate: Number(r.change_rate ?? 0),
    priceFrom: String(r.price_from ?? ""),
    status: (String(r.status) as ScmPriceHist["status"]) || "APPLIED",
    retroYn: String(r.retro_yn) === "Y" ? "Y" : "N",
    retroCnt: Number(r.retro_cnt ?? 0),
    includeDoneYn: String(r.include_done_yn) === "Y" ? "Y" : "N",
    reason: String(r.reason ?? ""),
    actorId: String(r.actor_id ?? ""),
    actorNm: String(r.actor_nm ?? ""),
    createdAt: String(r.created_at ?? ""),
  }));

  const authLogs: ScmAuthLog[] = authLogsRes.rows.map((r) => ({
    logId: Number(r.log_id),
    targetUserId: String(r.target_user_id),
    targetUserNm: String(r.target_user_nm),
    permName: String(r.perm_name),
    prevVal: String(r.prev_val) === "Y" ? "Y" : "N",
    nextVal: String(r.next_val) === "Y" ? "Y" : "N",
    actorId: String(r.actor_id),
    actorNm: String(r.actor_nm),
    reason: String(r.reason ?? ""),
    createdAt: String(r.created_at ?? ""),
  }));

  const rankLogs: ScmRankLog[] = rankLogsRes.rows.map((r) => ({
    logId: Number(r.log_id),
    itemCd: String(r.item_cd),
    itemNm: String(r.item_nm),
    summary: String(r.summary),
    reason: String(r.reason ?? ""),
    actorId: String(r.actor_id),
    actorNm: String(r.actor_nm),
    createdAt: String(r.created_at ?? ""),
  }));

  const orgMap = new Map(orgs.map((o) => [o.orgCd, o]));
  const vendorMap = new Map(vendors.map((v) => [v.vendorCd, v]));
  const userMap = new Map(personas.map((u) => [u.userId, u]));

  const linesByPo = new Map<string, ScmPoLine[]>();
  for (const r of linesRes.rows) {
    const poNo = String(r.po_no);
    const qty = Number(r.qty ?? 0);
    const rcvQty = Number(r.rcv_qty ?? 0);
    const returnQty = Number(r.return_qty ?? 0);
    const closeQty = Number(r.close_qty ?? 0);
    const line: ScmPoLine = {
      poNo,
      lineNo: Number(r.line_no),
      matCd: String(r.mat_cd ?? ""),
      matNm: String(r.mat_nm ?? ""),
      itemCd: String(r.item_cd),
      itemNm: String(r.item_nm ?? ""),
      spec: String(r.spec ?? ""),
      unit: String(r.unit ?? ""),
      taxType: String(r.tax_type) === "FREE" ? "FREE" : "TAX",
      qty,
      origUnitPrice: Number(r.orig_unit_price ?? 0),
      unitPrice: Number(r.unit_price ?? 0),
      supplyAmt: Number(r.supply_amt ?? 0),
      vatAmt: Number(r.vat_amt ?? 0),
      amt: Number(r.amt ?? 0),
      rcvQty,
      returnQty,
      netRcvQty: Math.max(0, rcvQty - returnQty),
      remainQty: Math.max(0, qty - rcvQty - closeQty),
      closeQty,
      vendorAvailQty: r.vendor_avail_qty !== null && r.vendor_avail_qty !== undefined ? Number(r.vendor_avail_qty) : null,
      confSupplyAmt: Number(r.conf_supply_amt ?? 0),
      confVatAmt: Number(r.conf_vat_amt ?? 0),
      confAmt: Number(r.conf_amt ?? 0),
    };
    const arr = linesByPo.get(poNo) ?? [];
    arr.push(line);
    linesByPo.set(poNo, arr);
  }

  const VENDOR_VISIBLE = new Set<ScmPoStatus>(["SENT", "NODLV", "ACK", "PART", "RCV", "DONE", "CANCEL"]);

  const filteredPoRows = posRes.rows.filter((r) => {
    const status = String(r.status) as ScmPoStatus;
    if (activeUser.roleCd === "R04") {
      if (String(r.org_cd) !== activeUser.orgCd) return false;
      if (status === "DRAFT" && String(r.req_user_id) !== activeUser.userId) return false;
      return true;
    }
    if (activeUser.roleCd === "R06") {
      if (String(r.vendor_cd) !== activeUser.orgCd) return false;
      if (!VENDOR_VISIBLE.has(status)) return false;
      if (status === "CANCEL" && !r.send_at) return false;
      return true;
    }
    return status !== "DRAFT";
  });

  const visiblePoNoSet = new Set<string>();

  const pos: ScmPoHeader[] = filteredPoRows.map((r) => {
    const poNo = String(r.po_no);
    visiblePoNoSet.add(poNo);
    const orgCd = String(r.org_cd);
    const vendorCd = String(r.vendor_cd);
    const reqUserId = String(r.req_user_id);
    const org = orgMap.get(orgCd);
    const vendor = vendorMap.get(vendorCd);
    const reqUser = userMap.get(reqUserId);
    const poLines = linesByPo.get(poNo) ?? [];
    const status = String(r.status) as ScmPoStatus;
    const regAt = String(r.reg_at ?? "");
    const sendAt = r.send_at ? String(r.send_at) : null;
    const dueDt = String(r.due_dt ?? "");
    const poAmt = Number(r.po_amt ?? 0);
    const minAmt = vendor?.minAmt ?? 0;
    const { delayDays, delayLabel } = computePoDelayInfo(status, regAt, sendAt, dueDt, todayKst, nowMs);
    const repFirst = poLines[0]?.itemNm ?? "-";

    return {
      poNo,
      poDt: String(r.po_dt),
      regAt,
      orgCd,
      orgNm: org?.orgNm ?? orgCd,
      brand: org?.brand ?? "",
      shipAddr: org?.shipAddr ?? "",
      reqUserId,
      reqUserNm: String(r.req_user_nm),
      reqUserMobileMasked: maskMobileNumber(reqUser?.mobile ?? ""),
      vendorCd,
      vendorNm: vendor?.vendorNm ?? vendorCd,
      vendorShipDays: vendor?.shipDays ?? "",
      vendorMinAmt: minAmt,
      vendorPortalType: vendor?.portalType ?? "ALIMTALK",
      vendorPortalUrl: vendor?.portalUrl ?? "",
      vendorContactNm: vendor?.contactNm ?? "",
      vendorMobileMasked: maskMobileNumber(vendor?.tel2 || vendor?.tel1 || ""),
      dueDt,
      memo: String(r.memo ?? ""),
      lineCnt: poLines.length,
      repItemNm: poLines.length > 1 ? `${repFirst} 외 ${poLines.length - 1}건` : repFirst,
      origPoAmt: Number(r.orig_po_amt ?? poAmt),
      poSupplyAmt: Number(r.po_supply_amt ?? 0),
      poVatAmt: Number(r.po_vat_amt ?? 0),
      poAmt,
      confSupplyAmt: r.conf_supply_amt !== null && r.conf_supply_amt !== undefined ? Number(r.conf_supply_amt) : null,
      confVatAmt: r.conf_vat_amt !== null && r.conf_vat_amt !== undefined ? Number(r.conf_vat_amt) : null,
      confAmt: r.conf_amt !== null && r.conf_amt !== undefined ? Number(r.conf_amt) : null,
      claimDeductAmt: Number(r.claim_deduct_amt ?? 0),
      minOk: poAmt >= minAmt ? "충족" : "미달",
      status,
      delayDays,
      delayLabel,
      lastGrDt: r.last_gr_dt ? String(r.last_gr_dt) : null,
      apprBy: r.appr_by ? String(r.appr_by) : null,
      apprNm: r.appr_nm ? String(r.appr_nm) : null,
      apprAt: r.appr_at ? String(r.appr_at) : null,
      rejectReason: r.reject_reason ? String(r.reject_reason) : null,
      sendBy: r.send_by ? String(r.send_by) : null,
      sendNm: r.send_nm ? String(r.send_nm) : null,
      sendAt,
      ackBy: r.ack_by ? String(r.ack_by) : null,
      ackNm: r.ack_nm ? String(r.ack_nm) : null,
      ackAt: r.ack_at ? String(r.ack_at) : null,
      ackType: (r.ack_type ? String(r.ack_type) : "NONE") as ScmAckType,
      vendorReplyNote: r.vendor_reply_note ? String(r.vendor_reply_note) : null,
      promisedDt: r.promised_dt ? String(r.promised_dt) : null,
      rpaStatus: (r.rpa_status ? String(r.rpa_status) : "NONE") as ScmPoHeader["rpaStatus"],
      rpaRefNo: r.rpa_ref_no ? String(r.rpa_ref_no) : null,
      rpaExecutedAt: r.rpa_executed_at ? String(r.rpa_executed_at) : null,
      cancelBy: r.cancel_by ? String(r.cancel_by) : null,
      cancelNm: r.cancel_nm ? String(r.cancel_nm) : null,
      cancelAt: r.cancel_at ? String(r.cancel_at) : null,
      cancelReason: r.cancel_reason ? String(r.cancel_reason) : null,
      nodlvReason: r.nodlv_reason ? String(r.nodlv_reason) : null,
      nodlvBy: r.nodlv_by ? String(r.nodlv_by) : null,
      nodlvNm: r.nodlv_nm ? String(r.nodlv_nm) : null,
      nodlvAt: r.nodlv_at ? String(r.nodlv_at) : null,
      originPoNo: r.origin_po_no ? String(r.origin_po_no) : null,
      replacementPoNo: r.replacement_po_no ? String(r.replacement_po_no) : null,
      closeYn: String(r.close_yn) === "Y" ? "Y" : "N",
      closeReason: r.close_reason ? String(r.close_reason) : null,
      closeBy: r.close_by ? String(r.close_by) : null,
      closeNm: r.close_nm ? String(r.close_nm) : null,
      closeAt: r.close_at ? String(r.close_at) : null,
      hqConfBy: r.hq_conf_by ? String(r.hq_conf_by) : null,
      hqConfNm: r.hq_conf_nm ? String(r.hq_conf_nm) : null,
      hqConfAt: r.hq_conf_at ? String(r.hq_conf_at) : null,
      hqMemo: r.hq_memo ? String(r.hq_memo) : null,
      vendorToken: String(r.vendor_token ?? ""),
      lines: poLines,
    };
  });

  const grs: ScmGrRecord[] = grsRes.rows
    .filter((r) => {
      if (activeUser.roleCd === "R04") return String(r.org_cd) === activeUser.orgCd;
      if (activeUser.roleCd === "R06") return String(r.vendor_cd) === activeUser.orgCd && visiblePoNoSet.has(String(r.po_no));
      return true;
    })
    .map((r) => ({
      grId: Number(r.gr_id),
      grNo: String(r.gr_no),
      poNo: String(r.po_no),
      lineNo: Number(r.line_no),
      seq: Number(r.seq ?? 1),
      grType: (String(r.gr_type) === "RETURN_DEDUCT" ? "RETURN_DEDUCT" : "INBOUND") as ScmGrType,
      orgCd: String(r.org_cd),
      orgNm: String(r.org_nm ?? ""),
      vendorCd: String(r.vendor_cd),
      vendorNm: String(r.vendor_nm ?? ""),
      itemCd: String(r.item_cd),
      itemNm: String(r.item_nm ?? ""),
      unit: String(r.unit ?? ""),
      taxType: String(r.tax_type) === "FREE" ? "FREE" : "TAX",
      poQty: Number(r.po_qty ?? 0),
      grDt: String(r.gr_dt),
      grQty: Number(r.gr_qty ?? 0),
      diffQty: Number(r.diff_qty ?? 0),
      diffReason: String(r.diff_reason ?? ""),
      grPrice: Number(r.gr_price ?? 0),
      grSupplyAmt: Number(r.gr_supply_amt ?? 0),
      grVatAmt: Number(r.gr_vat_amt ?? 0),
      grAmt: Number(r.gr_amt ?? 0),
      inspBy: String(r.insp_by),
      inspNm: String(r.insp_nm),
      regAt: String(r.reg_at),
      attachName: String(r.attach_name ?? ""),
      attachMime: String(r.attach_mime ?? ""),
      attachDataUrl: String(r.attach_data_url ?? ""),
      ocrVerifiedYn: String(r.ocr_verified_yn) === "Y" ? "Y" : "N",
      ocrSummary: r.ocr_summary ? String(r.ocr_summary) : null,
      hqConfYn: String(r.hq_conf_yn) === "Y" ? "Y" : "N",
      closeYn: String(r.close_yn) === "Y" ? "Y" : "N",
    }));

  const grDrafts: ScmGrDraft[] = grDraftsRes.rows
    .filter((r) => {
      if (activeUser.roleCd === "R06") return false;
      if (activeUser.roleCd === "R04") return String(r.org_cd) === activeUser.orgCd;
      return true;
    })
    .map((r) => ({
      poNo: String(r.po_no),
      orgCd: String(r.org_cd),
      grDt: String(r.gr_dt),
      quantitiesJson: typeof r.quantities_json === "object" && r.quantities_json !== null
        ? (r.quantities_json as Record<number, { qty: number; reason: string }>)
        : {},
      savedBy: String(r.saved_by ?? ""),
      savedAt: String(r.saved_at ?? ""),
    }));

  const poLogs: ScmPoLog[] = poLogsRes.rows
    .filter((r) => {
      const poNo = String(r.po_no);
      if (activeUser.roleCd === "R04") return String(r.org_cd) === activeUser.orgCd && visiblePoNoSet.has(poNo);
      if (activeUser.roleCd === "R06") {
        if (!visiblePoNoSet.has(poNo)) return false;
        const nextSt = r.next_status ? String(r.next_status) : "";
        return !["DRAFT", "REQ", "REJ"].includes(nextSt);
      }
      return visiblePoNoSet.has(poNo);
    })
    .map((r) => ({
      logId: Number(r.log_id),
      poNo: String(r.po_no),
      orgCd: String(r.org_cd),
      actionType: String(r.action_type),
      prevStatus: r.prev_status ? String(r.prev_status) : null,
      nextStatus: r.next_status ? String(r.next_status) : null,
      actorId: String(r.actor_id),
      actorNm: String(r.actor_nm),
      detail: String(r.detail ?? ""),
      createdAt: String(r.created_at),
    }));

  const notiLogs: ScmNotiLog[] = notiLogsRes.rows
    .filter((r) => {
      if (activeUser.roleCd === "R04") {
        return (
          String(r.recipient_org_cd) === activeUser.orgCd ||
          String(r.target_user_id ?? "") === activeUser.userId ||
          visiblePoNoSet.has(String(r.po_no))
        );
      }
      if (activeUser.roleCd === "R06") {
        return String(r.target_vendor_cd ?? "") === activeUser.orgCd || String(r.recipient_org_cd) === activeUser.orgCd;
      }
      return true;
    })
    .map((r) => ({
      notiId: Number(r.noti_id),
      poNo: String(r.po_no),
      recipientNm: String(r.recipient_nm),
      recipientMobile: maskMobileNumber(String(r.recipient_mobile)),
      recipientOrgCd: String(r.recipient_org_cd),
      channel: String(r.channel) as ScmNotiLog["channel"],
      templateCode: String(r.template_code),
      title: String(r.title),
      message: String(r.message),
      buttonLabel: String(r.button_label ?? ""),
      targetRole: String(r.target_role) as ScmNotiLog["targetRole"],
      targetVendorCd: r.target_vendor_cd ? String(r.target_vendor_cd) : null,
      targetUserId: r.target_user_id ? String(r.target_user_id) : null,
      result: (String(r.result) === "대체성공" ? "대체성공" : "성공") as ScmNotiLog["result"],
      createdAt: String(r.created_at),
    }));

  const taxInvoices: ScmTaxInvoice[] =
    activeUser.roleCd === "R04" || activeUser.roleCd === "R06"
      ? []
      : taxInvRes.rows.map((r) => ({
          taxInvId: Number(r.tax_inv_id),
          yearMonth: String(r.year_month),
          issueDt: String(r.issue_dt),
          vendorCd: String(r.vendor_cd),
          vendorNm: String(r.vendor_nm ?? ""),
          bizNo: String(r.biz_no ?? ""),
          docKind: String(r.doc_kind) as ScmTaxInvoice["docKind"],
          approvalNo: String(r.approval_no),
          supplyAmt: Number(r.supply_amt ?? 0),
          vatAmt: Number(r.vat_amt ?? 0),
          totalAmt: Number(r.total_amt ?? 0),
          diffApprovedYn: String(r.diff_approved_yn) === "Y" ? "Y" : "N",
          diffMemo: String(r.diff_memo ?? ""),
          paymentReqYn: String(r.payment_req_yn) === "Y" ? "Y" : "N",
          paymentReqAt: r.payment_req_at ? String(r.payment_req_at) : null,
        }));

  const periodLocks: ScmPeriodLock[] = locksRes.rows.map((r) => ({
    yearMonth: String(r.year_month),
    lockedYn: String(r.locked_yn) === "Y" ? "Y" : "N",
    totalConfAmt: Number(r.total_conf_amt ?? 0),
    totalTaxInvAmt: Number(r.total_tax_inv_amt ?? 0),
    approvedDiffAmt: Number(r.approved_diff_amt ?? 0),
    unmatchedDiffAmt: Number(r.unmatched_diff_amt ?? 0),
    paymentStatus: String(r.payment_status) === "지급요청완료" ? "지급요청완료" : "미요청",
    lockedBy: r.locked_by ? String(r.locked_by) : null,
    lockedNm: r.locked_nm ? String(r.locked_nm) : null,
    lockedAt: r.locked_at ? String(r.locked_at) : null,
    note: String(r.note ?? ""),
  }));

  return {
    currentDateKst: todayKst,
    activeUser,
    personas,
    orgs,
    vendors,
    materials,
    items,
    itemVendors,
    priceHists,
    authLogs,
    rankLogs,
    pos,
    grs,
    grDrafts,
    poLogs,
    notiLogs,
    taxInvoices,
    periodLocks,
  };
}

// ============================================================================
// 공용 트랜잭션 도메인 서비스 (채번, 감사로그, 입고재집계, 단가소급, 정산대사)
// ============================================================================

export async function nextPoNo(client: PoolClient, todayYmd: string): Promise<string> {
  const prefix = `PO-${todayYmd.slice(0, 7).replace("-", "")}-`;
  const res = await client.query<{ po_no: string }>(
    `SELECT po_no FROM scm_demo_pos WHERE po_no LIKE $1 ORDER BY po_no DESC LIMIT 1`,
    [`${prefix}%`]
  );
  let seq = 1;
  if (res.rows[0]?.po_no) {
    const tail = Number(res.rows[0].po_no.slice(prefix.length));
    if (!Number.isNaN(tail)) seq = tail + 1;
  }
  return `${prefix}${String(seq).padStart(3, "0")}`;
}

export async function nextGrNo(client: PoolClient, grDt: string): Promise<string> {
  const prefix = `GR-${grDt.replace(/-/g, "")}-`;
  const res = await client.query<{ gr_no: string }>(
    `SELECT gr_no FROM scm_demo_grs WHERE gr_no LIKE $1 ORDER BY gr_no DESC LIMIT 1`,
    [`${prefix}%`]
  );
  let seq = 1;
  if (res.rows[0]?.gr_no) {
    const tail = Number(res.rows[0].gr_no.slice(prefix.length));
    if (!Number.isNaN(tail)) seq = tail + 1;
  }
  return `${prefix}${String(seq).padStart(3, "0")}`;
}

export async function insertPoLog(
  client: PoolClient,
  params: {
    poNo: string;
    orgCd: string;
    actionType: string;
    prevStatus: string | null;
    nextStatus: string | null;
    actor: ScmUser;
    detail: string;
    createdAt: string;
  }
): Promise<void> {
  await client.query(
    `INSERT INTO scm_demo_po_logs (po_no, org_cd, action_type, prev_status, next_status, actor_id, actor_nm, detail, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [params.poNo, params.orgCd, params.actionType, params.prevStatus, params.nextStatus, params.actor.userId, params.actor.userNm, params.detail, params.createdAt]
  );
}

export async function insertNotiLog(
  client: PoolClient,
  params: {
    poNo: string;
    recipientNm: string;
    recipientMobile: string;
    recipientOrgCd: string;
    channel?: "카카오 알림톡" | "LMS 대체발송" | "이메일";
    templateCode: string;
    title: string;
    message: string;
    buttonLabel: string;
    targetRole: "VENDOR" | "ORDERER" | "HQ";
    targetVendorCd?: string | null;
    targetUserId?: string | null;
    result?: "성공" | "대체성공";
    createdAt: string;
  }
): Promise<void> {
  await client.query(
    `INSERT INTO scm_demo_noti_logs (
      po_no, recipient_nm, recipient_mobile, recipient_org_cd,
      channel, template_code, title, message, button_label,
      target_role, target_vendor_cd, target_user_id, result, created_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [
      params.poNo, params.recipientNm, params.recipientMobile || "010-0000-0000", params.recipientOrgCd,
      params.channel ?? "카카오 알림톡", params.templateCode, params.title, params.message, params.buttonLabel,
      params.targetRole, params.targetVendorCd ?? null, params.targetUserId ?? null, params.result ?? "성공", params.createdAt,
    ]
  );
}

export async function assertMonthUnlocked(client: PoolClient, yearMonth: string): Promise<void> {
  const res = await client.query<{ locked_yn: string }>(
    `SELECT locked_yn FROM scm_demo_period_locks WHERE year_month = $1 LIMIT 1`,
    [yearMonth]
  );
  if (res.rows[0]?.locked_yn === "Y") {
    throw new ScmDomainError(`정산 마감 잠금된 월(${yearMonth})의 데이터는 변경할 수 없습니다.`);
  }
}

export async function syncPeriodLockSummary(client: PoolClient, yearMonth: string): Promise<ScmPeriodLock> {
  const confRes = await client.query<{ vendor_cd: string; amt: string }>(
    `SELECT vendor_cd, COALESCE(SUM(COALESCE(conf_amt, po_amt)), 0)::bigint AS amt
     FROM scm_demo_pos
     WHERE status = 'DONE' AND SUBSTRING(COALESCE(last_gr_dt, po_dt), 1, 7) = $1
     GROUP BY vendor_cd`,
    [yearMonth]
  );
  const taxRes = await client.query<{ vendor_cd: string; amt: string; any_approved: boolean }>(
    `SELECT vendor_cd, COALESCE(SUM(total_amt), 0)::bigint AS amt, BOOL_OR(diff_approved_yn = 'Y') AS any_approved
     FROM scm_demo_tax_invoices WHERE year_month = $1 GROUP BY vendor_cd`,
    [yearMonth]
  );

  const confMap = new Map<string, number>();
  let totalConfAmt = 0;
  for (const r of confRes.rows) {
    const v = Number(r.amt ?? 0);
    confMap.set(r.vendor_cd, v);
    totalConfAmt += v;
  }

  const taxMap = new Map<string, { amt: number; approved: boolean }>();
  let totalTaxInvAmt = 0;
  for (const r of taxRes.rows) {
    const v = Number(r.amt ?? 0);
    taxMap.set(r.vendor_cd, { amt: v, approved: Boolean(r.any_approved) });
    totalTaxInvAmt += v;
  }

  const allVendors = new Set<string>([...confMap.keys(), ...taxMap.keys()]);
  let approvedDiffAmt = 0;
  let unmatchedDiffAmt = 0;
  for (const vCd of allVendors) {
    const absDiff = Math.abs((taxMap.get(vCd)?.amt ?? 0) - (confMap.get(vCd) ?? 0));
    if (absDiff === 0) continue;
    if (taxMap.get(vCd)?.approved) approvedDiffAmt += absDiff;
    else unmatchedDiffAmt += absDiff;
  }

  const existing = await client.query(`SELECT 1 FROM scm_demo_period_locks WHERE year_month = $1 LIMIT 1`, [yearMonth]);
  if (existing.rows[0]) {
    await client.query(
      `UPDATE scm_demo_period_locks
       SET total_conf_amt = $2, total_tax_inv_amt = $3, approved_diff_amt = $4, unmatched_diff_amt = $5
       WHERE year_month = $1`,
      [yearMonth, totalConfAmt, totalTaxInvAmt, approvedDiffAmt, unmatchedDiffAmt]
    );
  } else {
    await client.query(
      `INSERT INTO scm_demo_period_locks (year_month, locked_yn, total_conf_amt, total_tax_inv_amt, approved_diff_amt, unmatched_diff_amt, payment_status, note)
       VALUES ($1,'N',$2,$3,$4,$5,'미요청','')`,
      [yearMonth, totalConfAmt, totalTaxInvAmt, approvedDiffAmt, unmatchedDiffAmt]
    );
  }

  const after = await client.query(`SELECT * FROM scm_demo_period_locks WHERE year_month = $1 LIMIT 1`, [yearMonth]);
  const row = after.rows[0];
  return {
    yearMonth: String(row.year_month),
    lockedYn: String(row.locked_yn) === "Y" ? "Y" : "N",
    totalConfAmt: Number(row.total_conf_amt ?? 0),
    totalTaxInvAmt: Number(row.total_tax_inv_amt ?? 0),
    approvedDiffAmt: Number(row.approved_diff_amt ?? 0),
    unmatchedDiffAmt: Number(row.unmatched_diff_amt ?? 0),
    paymentStatus: String(row.payment_status) === "지급요청완료" ? "지급요청완료" : "미요청",
    lockedBy: row.locked_by ? String(row.locked_by) : null,
    lockedNm: row.locked_nm ? String(row.locked_nm) : null,
    lockedAt: row.locked_at ? String(row.locked_at) : null,
    note: String(row.note ?? ""),
  };
}

export async function recalculatePoInboundTotals(client: PoolClient, poNo: string): Promise<void> {
  const poRes = await client.query(`SELECT * FROM scm_demo_pos WHERE po_no = $1 LIMIT 1`, [poNo]);
  const po = poRes.rows[0];
  if (!po) return;

  const linesRes = await client.query(
    `SELECT pl.*, COALESCE(i.tax_type, 'TAX') AS tax_type
     FROM scm_demo_po_lines pl LEFT JOIN scm_demo_items i ON i.item_cd = pl.item_cd
     WHERE pl.po_no = $1 ORDER BY pl.line_no ASC`,
    [poNo]
  );

  const grAggRes = await client.query<{ line_no: number; inbound_qty: string; return_qty: string; max_dt: string | null }>(
    `SELECT line_no,
            COALESCE(SUM(CASE WHEN gr_type = 'INBOUND' THEN gr_qty ELSE 0 END), 0)::int AS inbound_qty,
            COALESCE(SUM(CASE WHEN gr_type = 'RETURN_DEDUCT' THEN ABS(gr_qty) ELSE 0 END), 0)::int AS return_qty,
            MAX(gr_dt) AS max_dt
     FROM scm_demo_grs WHERE po_no = $1 GROUP BY line_no`,
    [poNo]
  );

  const grMap = new Map<number, { inboundQty: number; returnQty: number }>();
  let latestGrDt: string | null = po.last_gr_dt ? String(po.last_gr_dt) : null;
  for (const g of grAggRes.rows) {
    grMap.set(Number(g.line_no), { inboundQty: Number(g.inbound_qty ?? 0), returnQty: Number(g.return_qty ?? 0) });
    if (g.max_dt && (!latestGrDt || g.max_dt > latestGrDt)) latestGrDt = g.max_dt;
  }

  let poSupplyTotal = 0;
  let poVatTotal = 0;
  let confSupplyTotal = 0;
  let confVatTotal = 0;
  let deductAmtTotal = 0;
  let totalRcvAny = 0;
  let allCompleted = true;

  for (const ln of linesRes.rows) {
    const lineNo = Number(ln.line_no);
    const qty = Number(ln.qty ?? 0);
    const unitPrice = Number(ln.unit_price ?? 0);
    const closeQty = Number(ln.close_qty ?? 0);
    const taxType: ScmTaxType = String(ln.tax_type) === "FREE" ? "FREE" : "TAX";

    const poAmounts = calcScmLineAmounts(qty, unitPrice, taxType);
    poSupplyTotal += poAmounts.supplyAmt;
    poVatTotal += poAmounts.vatAmt;

    const agg = grMap.get(lineNo);
    const rcvQty = agg ? agg.inboundQty : Number(ln.rcv_qty ?? 0);
    const returnQty = agg ? agg.returnQty : Number(ln.return_qty ?? 0);
    const netQty = Math.max(0, rcvQty - returnQty);
    const remainQty = Math.max(0, qty - rcvQty - closeQty);

    if (rcvQty > 0 || closeQty > 0) totalRcvAny += rcvQty + closeQty;
    if (remainQty > 0) allCompleted = false;

    const confAmounts = calcScmLineAmounts(netQty, unitPrice, taxType);
    confSupplyTotal += confAmounts.supplyAmt;
    confVatTotal += confAmounts.vatAmt;
    if (returnQty > 0) deductAmtTotal += calcScmLineAmounts(returnQty, unitPrice, taxType).amt;

    await client.query(
      `UPDATE scm_demo_po_lines
       SET supply_amt = $3, vat_amt = $4, amt = $5, rcv_qty = $6, return_qty = $7,
           conf_supply_amt = $8, conf_vat_amt = $9, conf_amt = $10
       WHERE po_no = $1 AND line_no = $2`,
      [poNo, lineNo, poAmounts.supplyAmt, poAmounts.vatAmt, poAmounts.amt, rcvQty, returnQty, confAmounts.supplyAmt, confAmounts.vatAmt, confAmounts.amt]
    );
  }

  const currentStatus = String(po.status) as ScmPoStatus;
  let nextStatus = currentStatus;
  if (["ACK", "PART", "RCV"].includes(currentStatus)) {
    if (po.close_yn === "Y" || allCompleted) nextStatus = "RCV";
    else if (totalRcvAny > 0) nextStatus = "PART";
    else nextStatus = "ACK";
  }

  const hasInboundData = ["PART", "RCV", "DONE"].includes(nextStatus);
  await client.query(
    `UPDATE scm_demo_pos
     SET po_supply_amt = $2, po_vat_amt = $3, po_amt = $4,
         conf_supply_amt = $5, conf_vat_amt = $6, conf_amt = $7,
         claim_deduct_amt = $8, last_gr_dt = $9, status = $10
     WHERE po_no = $1`,
    [
      poNo, poSupplyTotal, poVatTotal, poSupplyTotal + poVatTotal,
      hasInboundData ? confSupplyTotal : null, hasInboundData ? confVatTotal : null,
      hasInboundData ? confSupplyTotal + confVatTotal : null,
      deductAmtTotal, latestGrDt, nextStatus,
    ]
  );
}

export async function computeRetroPreviewRows(
  client: PoolClient,
  params: { itemCd: string; vendorCd: string; newPrice: number; priceFrom: string; includeDoneYn: "Y" | "N" }
): Promise<ScmRetroPreviewRow[]> {
  const todayKst = getKstNowParts().ymd;
  if (!params.priceFrom || params.priceFrom > todayKst) return [];

  const locksRes = await client.query<{ year_month: string }>(
    `SELECT year_month FROM scm_demo_period_locks WHERE locked_yn = 'Y'`
  );
  const lockedMonths = new Set(locksRes.rows.map((r) => String(r.year_month)));
  const allowedStatuses =
    params.includeDoneYn === "Y"
      ? ["REQ", "SENT", "NODLV", "ACK", "PART", "RCV", "DONE"]
      : ["REQ", "SENT", "NODLV", "ACK", "PART", "RCV"];

  const rowsRes = await client.query(
    `SELECT p.po_no, p.po_dt, p.last_gr_dt, p.status, COALESCE(o.org_nm, p.org_cd) AS org_nm,
            pl.qty, pl.rcv_qty, pl.return_qty, pl.amt, pl.conf_amt, COALESCE(i.tax_type, 'TAX') AS tax_type
     FROM scm_demo_pos p
     JOIN scm_demo_po_lines pl ON pl.po_no = p.po_no
     LEFT JOIN scm_demo_orgs o ON o.org_cd = p.org_cd
     LEFT JOIN scm_demo_items i ON i.item_cd = pl.item_cd
     WHERE p.vendor_cd = $1 AND pl.item_cd = $2 AND p.po_dt >= $3 AND p.status = ANY($4::text[])
     ORDER BY p.po_dt DESC, p.po_no DESC`,
    [params.vendorCd, params.itemCd, params.priceFrom, allowedStatuses]
  );

  return rowsRes.rows.map((r) => {
    const status = String(r.status) as ScmPoStatus;
    const taxType: ScmTaxType = String(r.tax_type) === "FREE" ? "FREE" : "TAX";
    const qty = Number(r.qty ?? 0);
    const netRcvQty = Math.max(0, Number(r.rcv_qty ?? 0) - Number(r.return_qty ?? 0));
    const oldPoLineAmt = Number(r.amt ?? 0);
    const newPoLineAmt = calcScmLineAmounts(qty, params.newPrice, taxType).amt;
    const hasConf = ["PART", "RCV", "DONE"].includes(status);
    const oldConfLineAmt = hasConf ? Number(r.conf_amt ?? 0) : null;
    const newConfLineAmt = hasConf ? calcScmLineAmounts(netRcvQty, params.newPrice, taxType).amt : null;
    const poYm = String(r.po_dt).slice(0, 7);
    const grYm = r.last_gr_dt ? String(r.last_gr_dt).slice(0, 7) : poYm;

    return {
      poNo: String(r.po_no),
      poDt: String(r.po_dt),
      orgNm: String(r.org_nm ?? ""),
      status,
      qty,
      netRcvQty,
      taxType,
      oldPoLineAmt,
      newPoLineAmt,
      poDiffAmt: newPoLineAmt - oldPoLineAmt,
      oldConfLineAmt,
      newConfLineAmt,
      confDiffAmt: oldConfLineAmt !== null && newConfLineAmt !== null ? newConfLineAmt - oldConfLineAmt : 0,
      lockedMonthYn: lockedMonths.has(poYm) || lockedMonths.has(grYm) ? "Y" : "N",
    };
  });
}

export async function applySinglePriceChange(
  client: PoolClient,
  actor: ScmUser,
  params: { itemCd: string; vendorCd: string; newPrice: number; priceFrom: string; reason: string; includeDoneYn: "Y" | "N" }
): Promise<{ retroCnt: number; scheduled: boolean }> {
  if (actor.priceAuthYn !== "Y") {
    throw new ScmDomainError("단가 조정 권한(priceAuthYn='Y')이 없는 계정입니다. 시스템관리자에게 권한 부여를 요청하세요.", 403);
  }
  const newPrice = Math.trunc(Number(params.newPrice) || 0);
  if (newPrice <= 0) throw new ScmDomainError("변경 단가는 0원보다 커야 합니다.");
  if (!params.priceFrom) throw new ScmDomainError("단가 적용 시작일을 지정해 주세요.");
  const reason = String(params.reason ?? "").trim() || "단가 변경";

  const ivRes = await client.query(
    `SELECT iv.*, COALESCE(i.tax_type, 'TAX') AS tax_type
     FROM scm_demo_item_vendors iv JOIN scm_demo_items i ON i.item_cd = iv.item_cd
     WHERE iv.item_cd = $1 AND iv.vendor_cd = $2 LIMIT 1`,
    [params.itemCd, params.vendorCd]
  );
  if (!ivRes.rows[0]) {
    throw new ScmDomainError(`품목(${params.itemCd})-공급업체(${params.vendorCd}) 단가 매핑이 존재하지 않습니다.`);
  }
  const iv = ivRes.rows[0];
  const oldPrice = Number(iv.unit_price ?? 0);
  const taxType: ScmTaxType = String(iv.tax_type) === "FREE" ? "FREE" : "TAX";
  const changeRate = oldPrice > 0 ? Number((((newPrice - oldPrice) / oldPrice) * 100).toFixed(2)) : 0;
  const now = getKstNowParts();

  if (params.priceFrom > now.ymd) {
    await client.query(
      `UPDATE scm_demo_item_vendors SET scheduled_price = $3, scheduled_from = $4, upd_by = $5, upd_at = $6
       WHERE item_cd = $1 AND vendor_cd = $2`,
      [params.itemCd, params.vendorCd, newPrice, params.priceFrom, actor.userNm, now.full]
    );
    await client.query(
      `INSERT INTO scm_demo_price_hists (item_cd, vendor_cd, old_price, new_price, change_rate, price_from, status, retro_yn, retro_cnt, include_done_yn, reason, actor_id, actor_nm, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,'SCHEDULED','N',0,$7,$8,$9,$10,$11)`,
      [params.itemCd, params.vendorCd, oldPrice, newPrice, changeRate, params.priceFrom, params.includeDoneYn, reason, actor.userId, actor.userNm, now.full]
    );
    return { retroCnt: 0, scheduled: true };
  }

  const previewRows = await computeRetroPreviewRows(client, {
    itemCd: params.itemCd,
    vendorCd: params.vendorCd,
    newPrice,
    priceFrom: params.priceFrom,
    includeDoneYn: params.includeDoneYn,
  });

  const lockedRows = previewRows.filter((r) => r.lockedMonthYn === "Y");
  if (lockedRows.length > 0) {
    throw new ScmDomainError(
      `마감 잠금된 정산월 전표(${lockedRows.map((r) => r.poNo).join(", ")})가 소급 범위에 포함되어 단가 소급을 실행할 수 없습니다. 적용 시작일을 당월 이후로 지정하거나 구매완료 포함을 해제하세요.`
    );
  }

  const clearScheduled = !iv.scheduled_from || String(iv.scheduled_from) <= params.priceFrom;
  await client.query(
    `UPDATE scm_demo_item_vendors
     SET unit_price = $3, price_from = $4,
         scheduled_price = CASE WHEN $7 THEN NULL ELSE scheduled_price END,
         scheduled_from = CASE WHEN $7 THEN NULL ELSE scheduled_from END,
         upd_by = $5, upd_at = $6
     WHERE item_cd = $1 AND vendor_cd = $2`,
    [params.itemCd, params.vendorCd, newPrice, params.priceFrom, actor.userNm, now.full, clearScheduled]
  );

  const affectedMonths = new Set<string>();
  for (const row of previewRows) {
    await client.query(`UPDATE scm_demo_po_lines SET unit_price = $3 WHERE po_no = $1 AND item_cd = $2`, [row.poNo, params.itemCd, newPrice]);

    const grRows = await client.query<{ gr_id: number; gr_qty: number }>(
      `SELECT gr_id, gr_qty FROM scm_demo_grs WHERE po_no = $1 AND item_cd = $2`,
      [row.poNo, params.itemCd]
    );
    for (const gr of grRows.rows) {
      const sign = Number(gr.gr_qty) < 0 ? -1 : 1;
      const absAmounts = calcScmLineAmounts(Math.abs(Number(gr.gr_qty)), newPrice, taxType);
      await client.query(
        `UPDATE scm_demo_grs SET gr_price = $2, gr_supply_amt = $3, gr_vat_amt = $4, gr_amt = $5 WHERE gr_id = $1`,
        [gr.gr_id, newPrice, absAmounts.supplyAmt * sign, absAmounts.vatAmt * sign, absAmounts.amt * sign]
      );
    }

    await recalculatePoInboundTotals(client, row.poNo);

    const poInfo = await client.query<{ org_cd: string; status: string; last_gr_dt: string | null; po_dt: string }>(
      `SELECT org_cd, status, last_gr_dt, po_dt FROM scm_demo_pos WHERE po_no = $1`,
      [row.poNo]
    );
    if (poInfo.rows[0]) {
      const pRow = poInfo.rows[0];
      await insertPoLog(client, {
        poNo: row.poNo,
        orgCd: String(pRow.org_cd),
        actionType: "단가소급재계산",
        prevStatus: pRow.status,
        nextStatus: pRow.status,
        actor,
        detail: `품목(${params.itemCd}) 단가 ₩${oldPrice.toLocaleString("ko-KR")} ➔ ₩${newPrice.toLocaleString("ko-KR")} 소급 반영 (${reason})`,
        createdAt: now.full,
      });
      if (pRow.status === "DONE") affectedMonths.add(String(pRow.last_gr_dt || pRow.po_dt).slice(0, 7));
    }
  }

  for (const ym of affectedMonths) await syncPeriodLockSummary(client, ym);

  await client.query(
    `INSERT INTO scm_demo_price_hists (item_cd, vendor_cd, old_price, new_price, change_rate, price_from, status, retro_yn, retro_cnt, include_done_yn, reason, actor_id, actor_nm, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,'APPLIED',$7,$8,$9,$10,$11,$12,$13)`,
    [
      params.itemCd, params.vendorCd, oldPrice, newPrice, changeRate, params.priceFrom,
      previewRows.length > 0 && params.priceFrom < now.ymd ? "Y" : "N",
      previewRows.length, params.includeDoneYn, reason, actor.userId, actor.userNm, now.full,
    ]
  );

  return { retroCnt: previewRows.length, scheduled: false };
}

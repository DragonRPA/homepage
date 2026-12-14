import { NextRequest, NextResponse } from "next/server";
import type { PoolClient } from "pg";
import { getErpPool } from "@/lib/supabaseErp";
import { ensureScmDemoReady } from "@/lib/scmDemoSchema";
import { getKstNowParts, seedScmDemoData } from "@/lib/scmDemoSeed";
import type { ScmTaxType, ScmUser, ScmVendorPortalType } from "@/lib/scmDemoTypes";
import {
  applySinglePriceChange,
  assertHqRole,
  assertMonthUnlocked,
  buildScmBootstrapPayload,
  calcScmLineAmounts,
  computeRetroPreviewRows,
  type ExecuteScmActionOutput,
  insertNotiLog,
  insertPoLog,
  nextGrNo,
  nextPoNo,
  recalculatePoInboundTotals,
  resolveScmActiveUser,
  ScmDomainError,
  syncPeriodLockSummary,
} from "@/lib/scmDemoDomain";

export const dynamic = "force-dynamic";

async function dispatchScmAction(
  client: PoolClient,
  action: string,
  actor: ScmUser,
  body: Record<string, unknown>
): Promise<ExecuteScmActionOutput> {
  const now = getKstNowParts();

  switch (action) {
    // 1. 발주 요청 생성 또는 임시저장
    case "CREATE_OR_SAVE_PO": {
      const mode = String(body.mode) === "DRAFT" ? "DRAFT" : "REQ";
      const dueDt = String(body.dueDt ?? "").trim() || now.ymd;
      const memo = String(body.memo ?? "").trim();
      const rawItems = Array.isArray(body.items) ? body.items : [];
      const resumeDraftPoNos = Array.isArray(body.resumeDraftPoNos)
        ? body.resumeDraftPoNos.map(String).filter(Boolean)
        : [];

      const validItems: Array<{ itemCd: string; vendorCd: string; qty: number }> = [];
      for (const raw of rawItems) {
        if (!raw || typeof raw !== "object") continue;
        const rec = raw as Record<string, unknown>;
        const itemCd = String(rec.itemCd ?? "").trim();
        const qty = Math.trunc(Number(rec.qty) || 0);
        let vendorCd = String(rec.vendorCd ?? "").trim();
        if (!itemCd || qty <= 0) continue;
        if (!vendorCd) {
          const defV = await client.query<{ vendor_cd: string }>(
            `SELECT vendor_cd FROM scm_demo_item_vendors WHERE item_cd = $1 AND use_yn = 'Y' ORDER BY rank_no ASC LIMIT 1`,
            [itemCd]
          );
          vendorCd = defV.rows[0]?.vendor_cd ?? "";
        }
        if (!vendorCd) throw new ScmDomainError(`품목(${itemCd})에 배정된 공급업체가 없습니다.`);
        validItems.push({ itemCd, vendorCd, qty });
      }

      if (validItems.length === 0) {
        throw new ScmDomainError("발주 수량이 1개 이상인 품목을 선택해 주세요.");
      }

      const reusableDraftByVendor = new Map<string, string>();
      if (resumeDraftPoNos.length > 0) {
        const draftRes = await client.query<{ po_no: string; vendor_cd: string }>(
          `SELECT po_no, vendor_cd FROM scm_demo_pos WHERE po_no = ANY($1::text[]) AND status = 'DRAFT' AND req_user_id = $2`,
          [resumeDraftPoNos, actor.userId]
        );
        for (const dr of draftRes.rows) {
          if (!reusableDraftByVendor.has(dr.vendor_cd)) reusableDraftByVendor.set(dr.vendor_cd, dr.po_no);
        }
      }

      const byVendor = new Map<string, Array<{ itemCd: string; qty: number }>>();
      for (const it of validItems) {
        const list = byVendor.get(it.vendorCd) ?? [];
        const existingIdx = list.findIndex((x) => x.itemCd === it.itemCd);
        if (existingIdx >= 0) list[existingIdx].qty += it.qty;
        else list.push({ itemCd: it.itemCd, qty: it.qty });
        byVendor.set(it.vendorCd, list);
      }

      if (resumeDraftPoNos.length > 0) {
        const keptPoNos = new Set<string>();
        for (const vCd of byVendor.keys()) {
          const reused = reusableDraftByVendor.get(vCd);
          if (reused) keptPoNos.add(reused);
        }
        for (const oldPoNo of resumeDraftPoNos) {
          if (!keptPoNos.has(oldPoNo)) {
            await client.query(
              `DELETE FROM scm_demo_po_lines WHERE po_no IN (SELECT po_no FROM scm_demo_pos WHERE po_no = $1 AND status = 'DRAFT' AND req_user_id = $2)`,
              [oldPoNo, actor.userId]
            );
            await client.query(
              `DELETE FROM scm_demo_pos WHERE po_no = $1 AND status = 'DRAFT' AND req_user_id = $2`,
              [oldPoNo, actor.userId]
            );
          }
        }
      }

      const createdPoNos: string[] = [];
      for (const [vendorCd, vLines] of byVendor.entries()) {
        const reusedPoNo = reusableDraftByVendor.get(vendorCd);
        const poNo = reusedPoNo ?? (await nextPoNo(client, now.ymd));
        let poSupply = 0;
        let poVat = 0;
        const lineRecords: Array<{ lineNo: number; itemCd: string; qty: number; unitPrice: number; supplyAmt: number; vatAmt: number; amt: number }> = [];

        for (let idx = 0; idx < vLines.length; idx++) {
          const vl = vLines[idx];
          const metaRes = await client.query<{ tax_type: string; unit_price: string | null }>(
            `SELECT i.tax_type, iv.unit_price FROM scm_demo_items i
             LEFT JOIN scm_demo_item_vendors iv ON iv.item_cd = i.item_cd AND iv.vendor_cd = $2
             WHERE i.item_cd = $1 LIMIT 1`,
            [vl.itemCd, vendorCd]
          );
          if (!metaRes.rows[0]) throw new ScmDomainError(`존재하지 않는 품목 코드입니다: ${vl.itemCd}`);
          const taxType: ScmTaxType = String(metaRes.rows[0].tax_type) === "FREE" ? "FREE" : "TAX";
          const unitPrice = Number(metaRes.rows[0].unit_price ?? 0);
          const amounts = calcScmLineAmounts(vl.qty, unitPrice, taxType);
          poSupply += amounts.supplyAmt;
          poVat += amounts.vatAmt;
          lineRecords.push({ lineNo: idx + 1, itemCd: vl.itemCd, qty: vl.qty, unitPrice, ...amounts });
        }

        const poAmt = poSupply + poVat;
        const token = `VTOK-${vendorCd}-${poNo}`;

        if (reusedPoNo) {
          await client.query(
            `UPDATE scm_demo_pos SET po_dt = $2, reg_at = $3, due_dt = $4, memo = $5,
             orig_po_amt = $6, po_supply_amt = $7, po_vat_amt = $8, po_amt = $6, status = $9, vendor_token = $10
             WHERE po_no = $1`,
            [poNo, now.ymd, now.full, dueDt, memo, poAmt, poSupply, poVat, mode, token]
          );
          await client.query(`DELETE FROM scm_demo_po_lines WHERE po_no = $1`, [poNo]);
        } else {
          await client.query(
            `INSERT INTO scm_demo_pos (po_no, po_dt, reg_at, org_cd, req_user_id, req_user_nm, vendor_cd, due_dt, memo, orig_po_amt, po_supply_amt, po_vat_amt, po_amt, status, vendor_token)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$10,$13,$14)`,
            [poNo, now.ymd, now.full, actor.orgCd, actor.userId, actor.userNm, vendorCd, dueDt, memo, poAmt, poSupply, poVat, mode, token]
          );
        }

        for (const lr of lineRecords) {
          await client.query(
            `INSERT INTO scm_demo_po_lines (po_no, line_no, item_cd, qty, orig_unit_price, unit_price, supply_amt, vat_amt, amt)
             VALUES ($1,$2,$3,$4,$5,$5,$6,$7,$8)`,
            [poNo, lr.lineNo, lr.itemCd, lr.qty, lr.unitPrice, lr.supplyAmt, lr.vatAmt, lr.amt]
          );
        }

        await insertPoLog(client, {
          poNo, orgCd: actor.orgCd,
          actionType: mode === "DRAFT" ? "임시저장" : "발주요청",
          prevStatus: reusedPoNo ? "DRAFT" : null, nextStatus: mode, actor,
          detail: mode === "DRAFT" ? `품목 ${lineRecords.length}종 임시저장` : `품목 ${lineRecords.length}종 발주 승인 요청 (₩${poAmt.toLocaleString("ko-KR")})`,
          createdAt: now.full,
        });

        if (mode === "REQ") {
          await insertNotiLog(client, {
            poNo, recipientNm: "본사 구매팀 (최구매 과장)", recipientMobile: "010-9100-3310", recipientOrgCd: "S001",
            templateCode: "TPL_PO_REQ_01", title: "[드래곤푸드] 신규 발주 승인 요청",
            message: `${actor.orgNm} ${actor.userNm}님이 발주서(${poNo}, ₩${poAmt.toLocaleString("ko-KR")}) 승인을 요청했습니다.`,
            buttonLabel: "본사 발주 승인 검토", targetRole: "HQ", targetUserId: "U0010", createdAt: now.full,
          });
        }
        createdPoNos.push(poNo);
      }

      return {
        createdPoNos,
        message: mode === "DRAFT"
          ? `임시저장 완료 (${createdPoNos.join(", ")})`
          : `공급업체별 발주서 ${createdPoNos.length}건 요청 완료 (${createdPoNos.join(", ")})`,
      };
    }

    // 2. 발주서 수정 (작성자 본인만 가능)
    case "UPDATE_PO": {
      const poNo = String(body.poNo ?? "").trim();
      const dueDt = String(body.dueDt ?? "").trim();
      const memo = String(body.memo ?? "").trim();
      const rawItems = Array.isArray(body.items) ? body.items : [];

      const poRes = await client.query(`SELECT * FROM scm_demo_pos WHERE po_no = $1 LIMIT 1`, [poNo]);
      const po = poRes.rows[0];
      if (!po) throw new ScmDomainError("발주서를 찾을 수 없습니다.", 404);
      if (actor.roleCd === "R04" && String(po.req_user_id) !== actor.userId) {
        throw new ScmDomainError("본인이 작성한 발주서만 수정할 수 있습니다.", 403);
      }
      const prevStatus = String(po.status);
      if (!["DRAFT", "REQ", "REJ"].includes(prevStatus)) {
        throw new ScmDomainError("본사 승인·전송이 완료된 발주서는 수정할 수 없습니다.");
      }

      const validLines = rawItems
        .map((x) => {
          const rec = (x || {}) as Record<string, unknown>;
          return { itemCd: String(rec.itemCd ?? "").trim(), qty: Math.trunc(Number(rec.qty) || 0) };
        })
        .filter((x) => x.itemCd && x.qty > 0);
      if (validLines.length === 0) throw new ScmDomainError("발주 수량이 1개 이상인 품목이 필요합니다.");

      let poSupply = 0;
      let poVat = 0;
      const computed: Array<{ lineNo: number; itemCd: string; qty: number; unitPrice: number; supplyAmt: number; vatAmt: number; amt: number }> = [];

      for (let i = 0; i < validLines.length; i++) {
        const vl = validLines[i];
        const metaRes = await client.query<{ tax_type: string; unit_price: string | null }>(
          `SELECT i.tax_type, iv.unit_price FROM scm_demo_items i
           LEFT JOIN scm_demo_item_vendors iv ON iv.item_cd = i.item_cd AND iv.vendor_cd = $2
           WHERE i.item_cd = $1 LIMIT 1`,
          [vl.itemCd, po.vendor_cd]
        );
        if (!metaRes.rows[0]) throw new ScmDomainError(`존재하지 않는 품목입니다: ${vl.itemCd}`);
        const taxType: ScmTaxType = String(metaRes.rows[0].tax_type) === "FREE" ? "FREE" : "TAX";
        const unitPrice = Number(metaRes.rows[0].unit_price ?? 0);
        const amounts = calcScmLineAmounts(vl.qty, unitPrice, taxType);
        poSupply += amounts.supplyAmt;
        poVat += amounts.vatAmt;
        computed.push({ lineNo: i + 1, itemCd: vl.itemCd, qty: vl.qty, unitPrice, ...amounts });
      }

      const nextStatus = prevStatus === "REJ" ? "REQ" : prevStatus;
      const poAmt = poSupply + poVat;

      await client.query(`DELETE FROM scm_demo_po_lines WHERE po_no = $1`, [poNo]);
      for (const cl of computed) {
        await client.query(
          `INSERT INTO scm_demo_po_lines (po_no, line_no, item_cd, qty, orig_unit_price, unit_price, supply_amt, vat_amt, amt)
           VALUES ($1,$2,$3,$4,$5,$5,$6,$7,$8)`,
          [poNo, cl.lineNo, cl.itemCd, cl.qty, cl.unitPrice, cl.supplyAmt, cl.vatAmt, cl.amt]
        );
      }

      await client.query(
        `UPDATE scm_demo_pos
         SET due_dt = $2, memo = $3, orig_po_amt = $4, po_supply_amt = $5, po_vat_amt = $6, po_amt = $4,
             status = $7, reject_reason = CASE WHEN $7 = 'REQ' THEN NULL ELSE reject_reason END,
             reg_at = CASE WHEN $8 = 'REJ' THEN $9 ELSE reg_at END
         WHERE po_no = $1`,
        [poNo, dueDt || po.due_dt, memo, poAmt, poSupply, poVat, nextStatus, prevStatus, now.full]
      );

      await insertPoLog(client, {
        poNo, orgCd: String(po.org_cd),
        actionType: prevStatus === "REJ" ? "반려수정재요청" : "발주서수정",
        prevStatus, nextStatus, actor,
        detail: prevStatus === "REJ"
          ? `반려 사유 보완 후 재승인 요청 (₩${poAmt.toLocaleString("ko-KR")})`
          : `발주 품목·납기 수정 (₩${poAmt.toLocaleString("ko-KR")})`,
        createdAt: now.full,
      });

      return { message: prevStatus === "REJ" ? `발주서(${poNo}) 수정 및 재승인 요청 완료` : `발주서(${poNo}) 수정 완료` };
    }

    // 3. 발주 취소
    case "CANCEL_PO": {
      const poNo = String(body.poNo ?? "").trim();
      const reason = String(body.reason ?? "").trim() || "사용자 발주 취소";
      const poRes = await client.query(`SELECT * FROM scm_demo_pos WHERE po_no = $1 LIMIT 1`, [poNo]);
      const po = poRes.rows[0];
      if (!po) throw new ScmDomainError("발주서를 찾을 수 없습니다.", 404);

      const prevStatus = String(po.status);
      if (["PART", "RCV", "DONE", "CANCEL"].includes(prevStatus)) {
        throw new ScmDomainError("이미 입고가 진행되었거나 취소된 발주서는 취소할 수 없습니다.");
      }
      if (actor.roleCd === "R04") {
        if (String(po.req_user_id) !== actor.userId) {
          throw new ScmDomainError("본인이 작성한 발주서만 취소할 수 있습니다.", 403);
        }
        if (!["DRAFT", "REQ", "REJ"].includes(prevStatus)) {
          throw new ScmDomainError("공급업체 전송 이후 발주 취소는 본사 구매팀을 통해 처리해 주세요.");
        }
      }

      await client.query(
        `UPDATE scm_demo_pos SET status = 'CANCEL', cancel_by = $2, cancel_nm = $3, cancel_at = $4, cancel_reason = $5 WHERE po_no = $1`,
        [poNo, actor.userId, actor.userNm, now.full, reason]
      );
      await insertPoLog(client, {
        poNo, orgCd: String(po.org_cd), actionType: "발주취소", prevStatus, nextStatus: "CANCEL", actor, detail: reason, createdAt: now.full,
      });

      if (po.send_at) {
        const vRes = await client.query(`SELECT * FROM scm_demo_vendors WHERE vendor_cd = $1 LIMIT 1`, [po.vendor_cd]);
        const v = vRes.rows[0];
        if (v) {
          await insertNotiLog(client, {
            poNo, recipientNm: `${v.contact_nm} (${v.vendor_nm})`, recipientMobile: String(v.tel2 || v.tel1 || ""),
            recipientOrgCd: String(v.vendor_cd), templateCode: "TPL_PO_CANCEL_03", title: "[드래곤푸드] 발주 취소 안내",
            message: `전송된 발주서(${poNo})가 취소되었습니다. 사유: ${reason}`, buttonLabel: "취소 내역 확인",
            targetRole: "VENDOR", targetVendorCd: String(v.vendor_cd), createdAt: now.full,
          });
        }
      }
      return { message: `발주서(${poNo})가 취소되었습니다.` };
    }

    // 4. 임시저장 삭제
    case "DELETE_DRAFT_PO": {
      const poNo = String(body.poNo ?? "").trim();
      const poRes = await client.query(`SELECT * FROM scm_demo_pos WHERE po_no = $1 LIMIT 1`, [poNo]);
      const po = poRes.rows[0];
      if (!po) throw new ScmDomainError("임시저장 발주서를 찾을 수 없습니다.", 404);
      if (String(po.status) !== "DRAFT") throw new ScmDomainError("임시저장 상태의 발주서만 삭제할 수 있습니다.");
      if (String(po.req_user_id) !== actor.userId && actor.roleCd !== "R01") {
        throw new ScmDomainError("본인이 작성한 임시저장 발주서만 삭제할 수 있습니다.", 403);
      }
      await client.query(`DELETE FROM scm_demo_po_lines WHERE po_no = $1`, [poNo]);
      await client.query(`DELETE FROM scm_demo_po_logs WHERE po_no = $1`, [poNo]);
      await client.query(`DELETE FROM scm_demo_pos WHERE po_no = $1`, [poNo]);
      return { message: `임시저장 발주서(${poNo}) 삭제 완료` };
    }

    // 5. 본사 승인 및 업체 전송
    case "APPROVE_AND_SEND_POS": {
      assertHqRole(actor);
      const poNos = Array.isArray(body.poNos) ? body.poNos.map(String).filter(Boolean) : [];
      if (poNos.length === 0) throw new ScmDomainError("승인할 발주서를 선택해 주세요.");

      let processed = 0;
      for (const poNo of poNos) {
        const poRes = await client.query(
          `SELECT p.*, v.vendor_nm, v.contact_nm, v.tel1, v.tel2, v.portal_type, o.org_nm
           FROM scm_demo_pos p JOIN scm_demo_vendors v ON v.vendor_cd = p.vendor_cd
           LEFT JOIN scm_demo_orgs o ON o.org_cd = p.org_cd WHERE p.po_no = $1 LIMIT 1`,
          [poNo]
        );
        const po = poRes.rows[0];
        if (!po || String(po.status) !== "REQ") continue;

        const token = String(po.vendor_token || `VTOK-${po.vendor_cd}-${poNo}`);
        await client.query(
          `UPDATE scm_demo_pos SET status = 'SENT', appr_by = $2, appr_nm = $3, appr_at = $4,
           send_by = $2, send_nm = $3, send_at = $4, reject_reason = NULL, vendor_token = $5 WHERE po_no = $1`,
          [poNo, actor.userId, actor.userNm, now.full, token]
        );

        const portalType = String(po.portal_type ?? "ALIMTALK");
        const detail = portalType === "PHONE_MANUAL"
          ? "본사 승인 완료 (유선발주 업체 — 유선 통화 후 대리접수 대상)"
          : portalType === "RPA_PORTAL"
            ? "본사 승인 완료 (외부 자체 발주몰 RPA 전송 대상)"
            : `본사 승인 및 ${po.vendor_nm} 카카오 알림톡 발주서 전송 완료`;

        await insertPoLog(client, {
          poNo, orgCd: String(po.org_cd), actionType: "본사승인·전송", prevStatus: "REQ", nextStatus: "SENT", actor, detail, createdAt: now.full,
        });

        if (portalType === "ALIMTALK") {
          await insertNotiLog(client, {
            poNo, recipientNm: `${po.contact_nm} (${po.vendor_nm})`, recipientMobile: String(po.tel2 || po.tel1 || ""),
            recipientOrgCd: String(po.vendor_cd), templateCode: "TPL_PO_SEND_01", title: "[드래곤푸드] 신규 발주서 도착 안내",
            message: `${po.vendor_nm} 귀중, ${po.org_nm ?? po.org_cd} 발주서(${poNo}, ₩${Number(po.po_amt).toLocaleString("ko-KR")})가 접수되었습니다. 납품 여부를 회신해 주세요.`,
            buttonLabel: "발주서 확인 및 납품회신", targetRole: "VENDOR", targetVendorCd: String(po.vendor_cd), createdAt: now.full,
          });
        }
        processed += 1;
      }
      if (processed === 0) throw new ScmDomainError("승인대기(REQ) 상태의 발주서가 없습니다.");
      return { message: `발주서 ${processed}건 본사 승인 및 공급업체 전송 완료` };
    }

    // 6. 본사 반려
    case "REJECT_POS": {
      assertHqRole(actor);
      const poNos = Array.isArray(body.poNos) ? body.poNos.map(String).filter(Boolean) : [];
      const reason = String(body.reason ?? "").trim();
      if (poNos.length === 0) throw new ScmDomainError("반려할 발주서를 선택해 주세요.");
      if (!reason) throw new ScmDomainError("반려 사유를 입력해 주세요.");

      let count = 0;
      for (const poNo of poNos) {
        const poRes = await client.query(
          `SELECT p.*, u.mobile AS req_mobile FROM scm_demo_pos p
           LEFT JOIN scm_demo_users u ON u.user_id = p.req_user_id WHERE p.po_no = $1 LIMIT 1`,
          [poNo]
        );
        const po = poRes.rows[0];
        if (!po || String(po.status) !== "REQ") continue;

        await client.query(
          `UPDATE scm_demo_pos SET status = 'REJ', appr_by = $2, appr_nm = $3, appr_at = $4, reject_reason = $5 WHERE po_no = $1`,
          [poNo, actor.userId, actor.userNm, now.full, reason]
        );
        await insertPoLog(client, {
          poNo, orgCd: String(po.org_cd), actionType: "본사반려", prevStatus: "REQ", nextStatus: "REJ", actor, detail: reason, createdAt: now.full,
        });
        await insertNotiLog(client, {
          poNo, recipientNm: String(po.req_user_nm), recipientMobile: String(po.req_mobile ?? ""),
          recipientOrgCd: String(po.org_cd), templateCode: "TPL_PO_REJ_02", title: "[드래곤푸드] 발주 요청 반려 안내",
          message: `요청하신 발주서(${poNo})가 반려되었습니다. 사유: ${reason}`, buttonLabel: "반려 발주서 수정하기",
          targetRole: "ORDERER", targetUserId: String(po.req_user_id), createdAt: now.full,
        });
        count += 1;
      }
      if (count === 0) throw new ScmDomainError("반려 가능한 승인대기 발주서가 없습니다.");
      return { message: `발주서 ${count}건 반려 처리 완료` };
    }

    // 7. 알림톡/문자 재발송
    case "RESEND_PO_NOTI": {
      assertHqRole(actor);
      const poNo = String(body.poNo ?? "").trim();
      const poRes = await client.query(
        `SELECT p.*, v.vendor_nm, v.contact_nm, v.tel1, v.tel2, o.org_nm
         FROM scm_demo_pos p JOIN scm_demo_vendors v ON v.vendor_cd = p.vendor_cd
         LEFT JOIN scm_demo_orgs o ON o.org_cd = p.org_cd WHERE p.po_no = $1 LIMIT 1`,
        [poNo]
      );
      const po = poRes.rows[0];
      if (!po) throw new ScmDomainError("발주서를 찾을 수 없습니다.", 404);

      await insertNotiLog(client, {
        poNo, recipientNm: `${po.contact_nm} (${po.vendor_nm})`, recipientMobile: String(po.tel2 || po.tel1 || ""),
        recipientOrgCd: String(po.vendor_cd), channel: "LMS 대체발송", templateCode: "TPL_PO_RESEND_04",
        title: "[드래곤푸드] 미확인 발주서 재안내",
        message: `[재발송] ${po.vendor_nm} 귀중, ${po.org_nm ?? po.org_cd} 발주서(${poNo}) 납품 확인 회신이 지연되고 있습니다. 즉시 확인 부탁드립니다.`,
        buttonLabel: "발주서 확인 및 납품회신", targetRole: "VENDOR", targetVendorCd: String(po.vendor_cd), result: "대체성공", createdAt: now.full,
      });
      await insertPoLog(client, {
        poNo, orgCd: String(po.org_cd), actionType: "알림재발송", prevStatus: String(po.status), nextStatus: String(po.status), actor,
        detail: `${po.vendor_nm} 담당자(${po.contact_nm}) 앞으로 발주 확인 독촉 LMS 대체발송 완료`, createdAt: now.full,
      });
      return { message: `${po.vendor_nm} 앞으로 발주 확인 알림을 재발송했습니다.` };
    }

    // 8. 본사 유선 확인 대리 접수
    case "HQ_PROXY_ACK": {
      assertHqRole(actor);
      const poNo = String(body.poNo ?? "").trim();
      const note = String(body.note ?? "").trim() || "유선 통화로 정상 납품 확정 (본사 구매팀 대리접수)";
      const poRes = await client.query(`SELECT * FROM scm_demo_pos WHERE po_no = $1 LIMIT 1`, [poNo]);
      const po = poRes.rows[0];
      if (!po) throw new ScmDomainError("발주서를 찾을 수 없습니다.", 404);
      if (!["SENT", "REQ"].includes(String(po.status))) {
        throw new ScmDomainError("업체 확인대기(SENT) 또는 승인대기 상태에서만 대리 접수가 가능합니다.");
      }

      await client.query(
        `UPDATE scm_demo_pos
         SET status = 'ACK', appr_by = COALESCE(appr_by, $2), appr_nm = COALESCE(appr_nm, $3), appr_at = COALESCE(appr_at, $4),
             send_by = COALESCE(send_by, $2), send_nm = COALESCE(send_nm, $3), send_at = COALESCE(send_at, $4),
             ack_by = $2, ack_nm = $3, ack_at = $4, ack_type = 'HQ_PROXY', vendor_reply_note = $5, promised_dt = due_dt
         WHERE po_no = $1`,
        [poNo, actor.userId, actor.userNm, now.full, note]
      );
      await client.query(`UPDATE scm_demo_po_lines SET vendor_avail_qty = qty WHERE po_no = $1`, [poNo]);
      await insertPoLog(client, {
        poNo, orgCd: String(po.org_cd), actionType: "본사대리접수", prevStatus: String(po.status), nextStatus: "ACK", actor, detail: note, createdAt: now.full,
      });
      return { message: `발주서(${poNo}) 본사 유선 대리접수 완료 (입고대기 전환)` };
    }

    // 9. 외부 자체 발주몰 RPA 자동발주 실행
    case "RUN_VENDOR_RPA_ORDER": {
      assertHqRole(actor);
      const poNo = String(body.poNo ?? "").trim();
      const poRes = await client.query(
        `SELECT p.*, v.vendor_nm, v.portal_url FROM scm_demo_pos p JOIN scm_demo_vendors v ON v.vendor_cd = p.vendor_cd WHERE p.po_no = $1 LIMIT 1`,
        [poNo]
      );
      const po = poRes.rows[0];
      if (!po) throw new ScmDomainError("발주서를 찾을 수 없습니다.", 404);
      if (!["REQ", "SENT"].includes(String(po.status))) {
        throw new ScmDomainError("승인대기(REQ) 또는 전송대기(SENT) 건만 외부몰 RPA 발주를 실행할 수 있습니다.");
      }

      const rpaRefNo = `WOS-${now.ymd.replace(/-/g, "")}-${poNo.slice(-3)}`;
      const portalUrl = String(po.portal_url || "https://wos.choheung.co.kr/");
      const replyNote = `외부 발주몰(${portalUrl}) RPA 자동 주문 완료 [접수번호: ${rpaRefNo}]`;

      await client.query(
        `UPDATE scm_demo_pos
         SET status = 'ACK', appr_by = COALESCE(appr_by, $2), appr_nm = COALESCE(appr_nm, $3), appr_at = COALESCE(appr_at, $4),
             send_by = COALESCE(send_by, $2), send_nm = COALESCE(send_nm, $3), send_at = COALESCE(send_at, $4),
             ack_by = $2, ack_nm = 'RPA 자동발주봇', ack_at = $4, ack_type = 'RPA_AUTO',
             vendor_reply_note = $5, promised_dt = due_dt, rpa_status = 'DONE', rpa_ref_no = $6, rpa_executed_at = $4
         WHERE po_no = $1`,
        [poNo, actor.userId, actor.userNm, now.full, replyNote, rpaRefNo]
      );
      await client.query(`UPDATE scm_demo_po_lines SET vendor_avail_qty = qty WHERE po_no = $1`, [poNo]);
      await insertPoLog(client, {
        poNo, orgCd: String(po.org_cd), actionType: "외부몰RPA자동발주", prevStatus: String(po.status), nextStatus: "ACK", actor, detail: replyNote, createdAt: now.full,
      });
      return { message: `${po.vendor_nm} 자체 발주몰 RPA 주문 완료 (접수번호: ${rpaRefNo})` };
    }

    // 10. 납품 불가(NODLV) 건 후순위 공급업체 대체 재발주
    case "REORDER_TO_ALT_VENDOR": {
      assertHqRole(actor);
      const originPoNo = String(body.originPoNo ?? "").trim();
      const newVendorCd = String(body.newVendorCd ?? "").trim();
      const dueDt = String(body.dueDt ?? "").trim() || now.ymd;
      const reason = String(body.reason ?? "").trim() || "기존 공급업체 납품 불가에 따른 후순위 업체 대체 재발주";
      if (!originPoNo || !newVendorCd) throw new ScmDomainError("원본 발주번호와 대체 공급업체를 선택해 주세요.");

      const originRes = await client.query(`SELECT * FROM scm_demo_pos WHERE po_no = $1 LIMIT 1`, [originPoNo]);
      const originPo = originRes.rows[0];
      if (!originPo) throw new ScmDomainError("원본 발주서를 찾을 수 없습니다.", 404);
      if (originPo.replacement_po_no) throw new ScmDomainError(`이미 대체 발주서(${originPo.replacement_po_no})가 발행된 건입니다.`);
      if (String(originPo.vendor_cd) === newVendorCd) throw new ScmDomainError("기존 납품 불가 업체와 다른 대체 공급업체를 선택해 주세요.");

      const newVendorRes = await client.query(`SELECT * FROM scm_demo_vendors WHERE vendor_cd = $1 LIMIT 1`, [newVendorCd]);
      const newVendor = newVendorRes.rows[0];
      if (!newVendor) throw new ScmDomainError("대체 공급업체 정보를 찾을 수 없습니다.");

      const originLinesRes = await client.query(
        `SELECT pl.*, i.tax_type FROM scm_demo_po_lines pl JOIN scm_demo_items i ON i.item_cd = pl.item_cd WHERE pl.po_no = $1 ORDER BY pl.line_no ASC`,
        [originPoNo]
      );

      const newPoNo = await nextPoNo(client, now.ymd);
      let poSupply = 0;
      let poVat = 0;
      const newLines: Array<{ lineNo: number; itemCd: string; qty: number; unitPrice: number; supplyAmt: number; vatAmt: number; amt: number }> = [];

      for (const ol of originLinesRes.rows) {
        const ivPriceRes = await client.query<{ unit_price: string }>(
          `SELECT unit_price FROM scm_demo_item_vendors WHERE item_cd = $1 AND vendor_cd = $2 LIMIT 1`,
          [ol.item_cd, newVendorCd]
        );
        const unitPrice = ivPriceRes.rows[0] ? Number(ivPriceRes.rows[0].unit_price) : Number(ol.unit_price);
        const taxType: ScmTaxType = String(ol.tax_type) === "FREE" ? "FREE" : "TAX";
        const qty = Number(ol.qty);
        const amounts = calcScmLineAmounts(qty, unitPrice, taxType);
        poSupply += amounts.supplyAmt;
        poVat += amounts.vatAmt;
        newLines.push({ lineNo: Number(ol.line_no), itemCd: String(ol.item_cd), qty, unitPrice, ...amounts });
      }

      const poAmt = poSupply + poVat;
      const token = `VTOK-${newVendorCd}-${newPoNo}`;

      await client.query(
        `INSERT INTO scm_demo_pos (po_no, po_dt, reg_at, org_cd, req_user_id, req_user_nm, vendor_cd, due_dt, memo, orig_po_amt, po_supply_amt, po_vat_amt, po_amt, status, appr_by, appr_nm, appr_at, send_by, send_nm, send_at, origin_po_no, vendor_token)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$10,'SENT',$13,$14,$3,$13,$14,$3,$15,$16)`,
        [newPoNo, now.ymd, now.full, originPo.org_cd, originPo.req_user_id, originPo.req_user_nm, newVendorCd, dueDt, `[대체재발주:${originPoNo}] ${reason}`, poAmt, poSupply, poVat, actor.userId, actor.userNm, originPoNo, token]
      );

      for (const nl of newLines) {
        await client.query(
          `INSERT INTO scm_demo_po_lines (po_no, line_no, item_cd, qty, orig_unit_price, unit_price, supply_amt, vat_amt, amt)
           VALUES ($1,$2,$3,$4,$5,$5,$6,$7,$8)`,
          [newPoNo, nl.lineNo, nl.itemCd, nl.qty, nl.unitPrice, nl.supplyAmt, nl.vatAmt, nl.amt]
        );
      }

      const cancelReasonText = `후순위 업체(${newVendor.vendor_nm}) 대체 재발주(${newPoNo}) 발행에 따른 원 발주 취소`;
      await client.query(
        `UPDATE scm_demo_pos
         SET status = 'CANCEL',
             replacement_po_no = $2,
             cancel_by = $3,
             cancel_nm = $4,
             cancel_at = $5,
             cancel_reason = $6
         WHERE po_no = $1`,
        [originPoNo, newPoNo, actor.userId, actor.userNm, now.full, cancelReasonText]
      );
      await insertPoLog(client, {
        poNo: originPoNo, orgCd: String(originPo.org_cd), actionType: "대체재발주원발주취소", prevStatus: String(originPo.status), nextStatus: "CANCEL",
        actor, detail: `${newVendor.vendor_nm} 앞으로 대체 발주서(${newPoNo}) 발행 및 원 발주 취소 처리`, createdAt: now.full,
      });
      await insertPoLog(client, {
        poNo: newPoNo, orgCd: String(originPo.org_cd), actionType: "대체재발주전송", prevStatus: null, nextStatus: "SENT",
        actor, detail: `원본(${originPoNo}) 납품 불가 대체 발행 — ${reason}`, createdAt: now.full,
      });
      await insertNotiLog(client, {
        poNo: newPoNo, recipientNm: `${newVendor.contact_nm} (${newVendor.vendor_nm})`, recipientMobile: String(newVendor.tel2 || newVendor.tel1 || ""),
        recipientOrgCd: newVendorCd, templateCode: "TPL_PO_SEND_01", title: "[드래곤푸드] 긴급 대체 발주서 도착 안내",
        message: `${newVendor.vendor_nm} 귀중, 긴급 대체 발주서(${newPoNo}, ₩${poAmt.toLocaleString("ko-KR")})가 전송되었습니다. 납품 확인 부탁드립니다.`,
        buttonLabel: "발주서 확인 및 납품회신", targetRole: "VENDOR", targetVendorCd: newVendorCd, createdAt: now.full,
      });

      return { createdPoNos: [newPoNo], message: `${newVendor.vendor_nm} 앞으로 대체 발주서(${newPoNo}) 승인·전송 완료` };
    }

    // 11. 외부 공급업체 납품 가능 확인
    case "VENDOR_CONFIRM_PO": {
      const poNo = String(body.poNo ?? "").trim();
      const promisedDt = String(body.promisedDt ?? "").trim();
      const replyNote = String(body.replyNote ?? "").trim() || "전량 정상 납품 예정";
      const lineAvailQtys = Array.isArray(body.lineAvailQtys) ? body.lineAvailQtys : [];

      const poRes = await client.query(`SELECT * FROM scm_demo_pos WHERE po_no = $1 LIMIT 1`, [poNo]);
      const po = poRes.rows[0];
      if (!po) throw new ScmDomainError("발주서를 찾을 수 없습니다.", 404);
      if (String(po.status) !== "SENT") throw new ScmDomainError("업체 확인대기(SENT) 상태의 발주서만 납품 확인이 가능합니다.");
      if (actor.roleCd === "R06" && String(po.vendor_cd) !== actor.orgCd) {
        throw new ScmDomainError("타 공급업체의 발주서는 처리할 수 없습니다.", 403);
      }

      await client.query(
        `UPDATE scm_demo_pos SET status = 'ACK', ack_by = $2, ack_nm = $3, ack_at = $4, ack_type = 'VENDOR', promised_dt = $5, vendor_reply_note = $6 WHERE po_no = $1`,
        [poNo, actor.userId, actor.userNm, now.full, promisedDt || po.due_dt, replyNote]
      );
      await client.query(`UPDATE scm_demo_po_lines SET vendor_avail_qty = qty WHERE po_no = $1`, [poNo]);
      for (const item of lineAvailQtys) {
        if (!item || typeof item !== "object") continue;
        const rec = item as Record<string, unknown>;
        const lineNo = Number(rec.lineNo);
        const availQty = Math.max(0, Math.trunc(Number(rec.availQty) || 0));
        if (lineNo > 0) {
          await client.query(`UPDATE scm_demo_po_lines SET vendor_avail_qty = $3 WHERE po_no = $1 AND line_no = $2`, [poNo, lineNo, availQty]);
        }
      }

      await insertPoLog(client, {
        poNo, orgCd: String(po.org_cd), actionType: "업체납품확인", prevStatus: "SENT", nextStatus: "ACK",
        actor, detail: `납품예정일 ${promisedDt || po.due_dt} | ${replyNote}`, createdAt: now.full,
      });

      const uRes = await client.query(`SELECT mobile FROM scm_demo_users WHERE user_id = $1 LIMIT 1`, [po.req_user_id]);
      await insertNotiLog(client, {
        poNo, recipientNm: String(po.req_user_nm), recipientMobile: String(uRes.rows[0]?.mobile ?? ""),
        recipientOrgCd: String(po.org_cd), templateCode: "TPL_PO_ACK_05", title: "[드래곤푸드] 공급업체 납품 확정 안내",
        message: `발주서(${poNo}) 납품이 확정되었습니다 (예정일: ${promisedDt || po.due_dt}).`,
        buttonLabel: "입고 대기 내역 보기", targetRole: "ORDERER", targetUserId: String(po.req_user_id), createdAt: now.full,
      });
      return { message: `발주서(${poNo}) 납품 확인 회신이 완료되었습니다.` };
    }

    // 12. 외부 공급업체 납품 불가 회신
    case "VENDOR_NODLV_PO": {
      const poNo = String(body.poNo ?? "").trim();
      const reasonCategory = String(body.reasonCategory ?? body.reason ?? "납품 불가").trim();
      const reasonMemo = String(body.reasonMemo ?? "").trim();
      const fullReason = [reasonCategory, reasonMemo].filter(Boolean).join(" — ");

      const poRes = await client.query(
        `SELECT p.*, v.vendor_nm FROM scm_demo_pos p LEFT JOIN scm_demo_vendors v ON v.vendor_cd = p.vendor_cd WHERE p.po_no = $1 LIMIT 1`,
        [poNo]
      );
      const po = poRes.rows[0];
      if (!po) throw new ScmDomainError("발주서를 찾을 수 없습니다.", 404);
      if (String(po.status) !== "SENT") throw new ScmDomainError("업체 확인대기(SENT) 상태의 발주서만 납품 불가 회신이 가능합니다.");
      if (actor.roleCd === "R06" && String(po.vendor_cd) !== actor.orgCd) {
        throw new ScmDomainError("타 공급업체의 발주서는 처리할 수 없습니다.", 403);
      }

      await client.query(
        `UPDATE scm_demo_pos SET status = 'NODLV', nodlv_reason = $2, nodlv_by = $3, nodlv_nm = $4, nodlv_at = $5 WHERE po_no = $1`,
        [poNo, fullReason, actor.userId, actor.userNm, now.full]
      );
      await insertPoLog(client, {
        poNo, orgCd: String(po.org_cd), actionType: "납품불가회신", prevStatus: "SENT", nextStatus: "NODLV", actor, detail: fullReason, createdAt: now.full,
      });
      await insertNotiLog(client, {
        poNo, recipientNm: "최구매 과장 (드래곤푸드 본사)", recipientMobile: "010-9100-3310", recipientOrgCd: "S001",
        templateCode: "TPL_PO_NODLV_99", title: "[긴급] 공급업체 납품 불가 회신 경보",
        message: `${po.vendor_nm ?? po.vendor_cd}에서 발주서(${poNo}) 납품 불가를 회신했습니다. 사유: ${fullReason}`,
        buttonLabel: "대체 공급업체 재발주", targetRole: "HQ", targetUserId: "U0010", createdAt: now.full,
      });
      return { message: `발주서(${poNo}) 납품 불가 회신이 등록되었습니다.` };
    }

    // 13. 입고 검수 중 임시저장
    case "SAVE_GR_DRAFT": {
      const poNo = String(body.poNo ?? "").trim();
      const grDt = String(body.grDt ?? "").trim() || now.ymd;
      const poRes = await client.query(`SELECT org_cd FROM scm_demo_pos WHERE po_no = $1 LIMIT 1`, [poNo]);
      const po = poRes.rows[0];
      if (!po) throw new ScmDomainError("발주서를 찾을 수 없습니다.", 404);
      if (actor.roleCd === "R04" && String(po.org_cd) !== actor.orgCd) {
        throw new ScmDomainError("본인 소속 조직의 입고 건만 임시저장할 수 있습니다.", 403);
      }

      const qJson: Record<number, { qty: number; reason: string }> = {};
      if (Array.isArray(body.lines)) {
        for (const l of body.lines) {
          if (!l || typeof l !== "object") continue;
          const rec = l as Record<string, unknown>;
          const ln = Number(rec.lineNo);
          if (ln > 0) qJson[ln] = { qty: Math.max(0, Math.trunc(Number(rec.qty) || 0)), reason: String(rec.reason ?? "") };
        }
      } else if (body.quantitiesJson && typeof body.quantitiesJson === "object") {
        Object.assign(qJson, body.quantitiesJson);
      }

      await client.query(
        `INSERT INTO scm_demo_gr_drafts (po_no, org_cd, gr_dt, quantities_json, saved_by, saved_at)
         VALUES ($1,$2,$3,$4::jsonb,$5,$6)
         ON CONFLICT (po_no) DO UPDATE SET gr_dt = EXCLUDED.gr_dt, quantities_json = EXCLUDED.quantities_json, saved_by = EXCLUDED.saved_by, saved_at = EXCLUDED.saved_at`,
        [poNo, po.org_cd, grDt, JSON.stringify(qJson), actor.userNm, now.full]
      );
      return { message: `발주서(${poNo}) 입고 입력값 임시저장 완료` };
    }

    // 14. 실물 입고 검수 확정 등록
    case "SUBMIT_INBOUND_GR": {
      const poNo = String(body.poNo ?? "").trim();
      const grDt = String(body.grDt ?? "").trim() || now.ymd;
      const attachName = String(body.attachName ?? "").trim();
      const attachMime = String(body.attachMime ?? "image/png").trim();
      const attachDataUrl = String(body.attachDataUrl ?? "").trim();
      const ocrVerifiedYn = String(body.ocrVerifiedYn) === "Y" ? "Y" : "N";
      const ocrSummary = body.ocrSummary ? String(body.ocrSummary) : null;
      const inputLines = Array.isArray(body.lines) ? body.lines : [];

      await assertMonthUnlocked(client, grDt.slice(0, 7));

      const poRes = await client.query(`SELECT * FROM scm_demo_pos WHERE po_no = $1 LIMIT 1`, [poNo]);
      const po = poRes.rows[0];
      if (!po) throw new ScmDomainError("발주서를 찾을 수 없습니다.", 404);
      if (actor.roleCd === "R04" && String(po.org_cd) !== actor.orgCd) {
        throw new ScmDomainError("본인 소속 조직의 발주 건만 입고 처리할 수 있습니다.", 403);
      }
      if (!["ACK", "PART"].includes(String(po.status))) {
        throw new ScmDomainError("입고대기(ACK) 또는 부분입고(PART) 상태에서만 입고 등록이 가능합니다.");
      }
      if (!attachDataUrl && !attachName) {
        throw new ScmDomainError("거래명세서 이미지 또는 PDF 첨부가 필수입니다.");
      }

      const dbLinesRes = await client.query(
        `SELECT pl.*, i.tax_type FROM scm_demo_po_lines pl JOIN scm_demo_items i ON i.item_cd = pl.item_cd WHERE pl.po_no = $1 ORDER BY pl.line_no ASC`,
        [poNo]
      );
      const dbLineMap = new Map(dbLinesRes.rows.map((r) => [Number(r.line_no), r]));

      const activeEntries = inputLines
        .map((x) => {
          const rec = (x || {}) as Record<string, unknown>;
          return { lineNo: Number(rec.lineNo), grQty: Math.max(0, Math.trunc(Number(rec.grQty) || 0)), diffReason: String(rec.diffReason ?? "").trim() };
        })
        .filter((x) => x.lineNo > 0 && x.grQty > 0);
      if (activeEntries.length === 0) throw new ScmDomainError("이번 입고 수량이 1개 이상인 품목을 입력해 주세요.");

      const seqRes = await client.query<{ next_seq: number }>(`SELECT COALESCE(MAX(seq), 0)::int + 1 AS next_seq FROM scm_demo_grs WHERE po_no = $1`, [poNo]);
      const nextSeq = Number(seqRes.rows[0]?.next_seq ?? 1);
      const grNo = await nextGrNo(client, grDt);

      for (const entry of activeEntries) {
        const dl = dbLineMap.get(entry.lineNo);
        if (!dl) continue;
        const poQty = Number(dl.qty ?? 0);
        const expectedRemain = Math.max(0, poQty - Number(dl.rcv_qty ?? 0) - Number(dl.close_qty ?? 0));
        if (entry.grQty > expectedRemain) {
          throw new ScmDomainError(
            `발주수량을 초과하여 입고할 수 없습니다. (라인 ${entry.lineNo} 남은 수량: ${expectedRemain}, 입력: ${entry.grQty})`
          );
        }
        const diffQty = entry.grQty - expectedRemain;
        const unitPrice = Number(dl.unit_price ?? 0);
        const taxType: ScmTaxType = String(dl.tax_type) === "FREE" ? "FREE" : "TAX";
        const amounts = calcScmLineAmounts(entry.grQty, unitPrice, taxType);

        await client.query(
          `INSERT INTO scm_demo_grs (gr_no, po_no, line_no, seq, gr_type, org_cd, vendor_cd, item_cd, po_qty, gr_dt, gr_qty, diff_qty, diff_reason, gr_price, gr_supply_amt, gr_vat_amt, gr_amt, insp_by, insp_nm, reg_at, attach_name, attach_mime, attach_data_url, ocr_verified_yn, ocr_summary, hq_conf_yn, close_yn)
           VALUES ($1,$2,$3,$4,'INBOUND',$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,'N','N')`,
          [grNo, poNo, entry.lineNo, nextSeq, po.org_cd, po.vendor_cd, dl.item_cd, poQty, grDt, entry.grQty, diffQty, entry.diffReason || (diffQty < 0 ? "분할 부분입고" : ""), unitPrice, amounts.supplyAmt, amounts.vatAmt, amounts.amt, actor.userId, actor.userNm, now.full, attachName || `거래명세서_${poNo}.png`, attachMime, attachDataUrl, ocrVerifiedYn, ocrSummary]
        );
      }

      await client.query(`DELETE FROM scm_demo_gr_drafts WHERE po_no = $1`, [poNo]);
      await recalculatePoInboundTotals(client, poNo);

      const afterPo = await client.query<{ status: string }>(`SELECT status FROM scm_demo_pos WHERE po_no = $1`, [poNo]);
      const nextSt = String(afterPo.rows[0]?.status ?? "RCV");

      await insertPoLog(client, {
        poNo, orgCd: String(po.org_cd), actionType: nextSt === "PART" ? "부분입고검수" : "입고검수완료",
        prevStatus: String(po.status), nextStatus: nextSt, actor,
        detail: `입고번호 ${grNo} (${activeEntries.length}개 품목 검수${ocrVerifiedYn === "Y" ? ", AI OCR 대조 완료" : ""})`, createdAt: now.full,
      });

      return {
        message: nextSt === "PART"
          ? `부분입고(${grNo}) 등록 완료 — 미입고 잔량은 추후 추가 입고 또는 잔량 마감할 수 있습니다.`
          : `전량 입고완료(${grNo}) — 본사 입고확인 대상으로 전환되었습니다.`,
      };
    }

    // 15. 부분입고 잔량 마감
    case "SHORT_CLOSE_PO": {
      const poNo = String(body.poNo ?? "").trim();
      const reason = String(body.reason ?? "").trim() || "미입고 잔여수량 합의 잔량마감";
      const poRes = await client.query(`SELECT * FROM scm_demo_pos WHERE po_no = $1 LIMIT 1`, [poNo]);
      const po = poRes.rows[0];
      if (!po) throw new ScmDomainError("발주서를 찾을 수 없습니다.", 404);
      if (actor.roleCd === "R04" && String(po.org_cd) !== actor.orgCd) {
        throw new ScmDomainError("본인 소속 조직의 발주 건만 잔량 마감할 수 있습니다.", 403);
      }
      if (!["PART", "ACK"].includes(String(po.status))) {
        throw new ScmDomainError("부분입고(PART) 상태의 발주서만 잔량 마감이 가능합니다.");
      }

      await client.query(`UPDATE scm_demo_po_lines SET close_qty = GREATEST(0, qty - rcv_qty) WHERE po_no = $1`, [poNo]);
      await client.query(
        `UPDATE scm_demo_pos SET close_yn = 'Y', close_reason = $2, close_by = $3, close_nm = $4, close_at = $5, status = 'RCV' WHERE po_no = $1`,
        [poNo, reason, actor.userId, actor.userNm, now.full]
      );
      await client.query(`UPDATE scm_demo_grs SET close_yn = 'Y' WHERE po_no = $1`, [poNo]);
      await client.query(`DELETE FROM scm_demo_gr_drafts WHERE po_no = $1`, [poNo]);
      await recalculatePoInboundTotals(client, poNo);
      await insertPoLog(client, {
        poNo, orgCd: String(po.org_cd), actionType: "잔량마감", prevStatus: String(po.status), nextStatus: "RCV", actor, detail: reason, createdAt: now.full,
      });
      return { message: `발주서(${poNo}) 미입고 잔량 마감 및 입고완료 전환 완료` };
    }

    // 16. 본사 매입확정 전 입고수량 정정
    case "UPDATE_GR_BEFORE_HQ": {
      const grId = Number(body.grId);
      const newGrQty = Math.max(0, Math.trunc(Number(body.newGrQty) || 0));
      const diffReason = String(body.diffReason ?? "").trim() || "본사 확정 전 검수수량 정정";

      const grRes = await client.query(
        `SELECT g.*, i.tax_type, p.status AS po_status
         FROM scm_demo_grs g JOIN scm_demo_pos p ON p.po_no = g.po_no
         LEFT JOIN scm_demo_items i ON i.item_cd = g.item_cd WHERE g.gr_id = $1 LIMIT 1`,
        [grId]
      );
      const gr = grRes.rows[0];
      if (!gr) throw new ScmDomainError("입고 내역을 찾을 수 없습니다.", 404);
      if (String(gr.hq_conf_yn) === "Y" || String(gr.po_status) === "DONE") {
        throw new ScmDomainError("본사 확인(구매완료) 완료 이후에는 입고 수량을 수정할 수 없습니다.");
      }
      if (String(gr.gr_type) !== "INBOUND") throw new ScmDomainError("일반 입고 건만 수량 정정이 가능합니다.");
      if (actor.roleCd === "R04" && String(gr.org_cd) !== actor.orgCd) {
        throw new ScmDomainError("본인 소속 조직의 입고 건만 수정할 수 있습니다.", 403);
      }

      const lineBoundRes = await client.query<{ qty: number; close_qty: number }>(
        `SELECT qty::int AS qty, COALESCE(close_qty, 0)::int AS close_qty
         FROM scm_demo_po_lines WHERE po_no = $1 AND line_no = $2 LIMIT 1`,
        [gr.po_no, gr.line_no]
      );
      const otherInboundRes = await client.query<{ other_qty: number }>(
        `SELECT COALESCE(SUM(gr_qty), 0)::int AS other_qty
         FROM scm_demo_grs
         WHERE po_no = $1 AND line_no = $2 AND gr_type = 'INBOUND' AND gr_id <> $3`,
        [gr.po_no, gr.line_no, grId]
      );
      const linePoQty = Number(lineBoundRes.rows[0]?.qty ?? gr.po_qty ?? 0);
      const lineCloseQty = Number(lineBoundRes.rows[0]?.close_qty ?? 0);
      const otherInboundQty = Number(otherInboundRes.rows[0]?.other_qty ?? 0);
      const maxAllowedQty = Math.max(0, linePoQty - otherInboundQty - lineCloseQty);
      if (newGrQty <= 0 || newGrQty > maxAllowedQty) {
        throw new ScmDomainError(
          `발주수량을 초과하여 수정할 수 없습니다. (허용 범위: 1 ~ ${maxAllowedQty})`
        );
      }

      const taxType: ScmTaxType = String(gr.tax_type) === "FREE" ? "FREE" : "TAX";
      const amounts = calcScmLineAmounts(newGrQty, Number(gr.gr_price ?? 0), taxType);
      const diffQty = newGrQty - (linePoQty - otherInboundQty);

      await client.query(
        `UPDATE scm_demo_grs SET gr_qty = $2, diff_qty = $3, diff_reason = $4, gr_supply_amt = $5, gr_vat_amt = $6, gr_amt = $7 WHERE gr_id = $1`,
        [grId, newGrQty, diffQty, diffReason, amounts.supplyAmt, amounts.vatAmt, amounts.amt]
      );
      await recalculatePoInboundTotals(client, String(gr.po_no));
      await insertPoLog(client, {
        poNo: String(gr.po_no), orgCd: String(gr.org_cd), actionType: "입고수량정정",
        prevStatus: String(gr.po_status), nextStatus: String(gr.po_status), actor,
        detail: `입고(${gr.gr_no}, 라인 ${gr.line_no}) 수량 ${gr.gr_qty} ➔ ${newGrQty} 정정 (${diffReason})`, createdAt: now.full,
      });
      return { message: `입고 수량이 ${newGrQty}개로 정정되었습니다.` };
    }

    // 17. 반품·차감 등록
    case "REGISTER_RETURN_DEDUCT": {
      const poNo = String(body.poNo ?? "").trim();
      const lineNo = Number(body.lineNo);
      const returnQty = Math.abs(Math.trunc(Number(body.returnQty) || 0));
      const reason = String(body.reason ?? "").trim() || "검수 불량 반품·차감";
      const grDt = String(body.grDt ?? "").trim() || now.ymd;

      if (returnQty <= 0) throw new ScmDomainError("반품·차감 수량은 1개 이상이어야 합니다.");
      await assertMonthUnlocked(client, grDt.slice(0, 7));

      const poRes = await client.query(`SELECT * FROM scm_demo_pos WHERE po_no = $1 LIMIT 1`, [poNo]);
      const po = poRes.rows[0];
      if (!po) throw new ScmDomainError("발주서를 찾을 수 없습니다.", 404);
      if (String(po.status) === "DONE") throw new ScmDomainError("구매완료 확정 전표는 반품·차감을 등록할 수 없습니다.");

      const lineRes = await client.query(
        `SELECT pl.*, i.tax_type, i.item_nm FROM scm_demo_po_lines pl JOIN scm_demo_items i ON i.item_cd = pl.item_cd WHERE pl.po_no = $1 AND pl.line_no = $2 LIMIT 1`,
        [poNo, lineNo]
      );
      const ln = lineRes.rows[0];
      if (!ln) throw new ScmDomainError("발주 품목 라인을 찾을 수 없습니다.", 404);

      const availNet = Number(ln.rcv_qty ?? 0) - Number(ln.return_qty ?? 0);
      if (returnQty > availNet) throw new ScmDomainError(`반품 가능 잔여 입고수량(${availNet})을 초과하여 차감할 수 없습니다.`);

      const taxType: ScmTaxType = String(ln.tax_type) === "FREE" ? "FREE" : "TAX";
      const unitPrice = Number(ln.unit_price ?? 0);
      const amounts = calcScmLineAmounts(returnQty, unitPrice, taxType);
      const grNo = await nextGrNo(client, grDt);
      const seqRes = await client.query<{ next_seq: number }>(`SELECT COALESCE(MAX(seq), 0)::int + 1 AS next_seq FROM scm_demo_grs WHERE po_no = $1`, [poNo]);

      await client.query(
        `INSERT INTO scm_demo_grs (gr_no, po_no, line_no, seq, gr_type, org_cd, vendor_cd, item_cd, po_qty, gr_dt, gr_qty, diff_qty, diff_reason, gr_price, gr_supply_amt, gr_vat_amt, gr_amt, insp_by, insp_nm, reg_at, attach_name, attach_mime, attach_data_url, ocr_verified_yn, ocr_summary, hq_conf_yn, close_yn)
         VALUES ($1,$2,$3,$4,'RETURN_DEDUCT',$5,$6,$7,$8,$9,$10,$10,$11,$12,$13,$14,$15,$16,$17,$18,'','','','N',NULL,'N',$19)`,
        [grNo, poNo, lineNo, Number(seqRes.rows[0]?.next_seq ?? 1), po.org_cd, po.vendor_cd, ln.item_cd, ln.qty, grDt, -returnQty, reason, unitPrice, -amounts.supplyAmt, -amounts.vatAmt, -amounts.amt, actor.userId, actor.userNm, now.full, po.close_yn ?? "N"]
      );

      await recalculatePoInboundTotals(client, poNo);
      await insertPoLog(client, {
        poNo, orgCd: String(po.org_cd), actionType: "반품·차감등록", prevStatus: String(po.status), nextStatus: String(po.status),
        actor, detail: `${ln.item_nm} -${returnQty} 차감 (-₩${amounts.amt.toLocaleString("ko-KR")}) | 사유: ${reason}`, createdAt: now.full,
      });
      return { message: `${ln.item_nm} ${returnQty}개 반품·차감(-₩${amounts.amt.toLocaleString("ko-KR")}) 등록 완료` };
    }

    // 18. 본사 입고 확인 ➔ 구매완료(DONE)
    case "HQ_CONFIRM_INBOUND": {
      assertHqRole(actor, true);
      const poNos = Array.isArray(body.poNos) ? body.poNos.map(String).filter(Boolean) : [];
      const hqMemo = String(body.hqMemo ?? "").trim() || "거래명세서 대조 및 본사 매입확정 완료";
      if (poNos.length === 0) throw new ScmDomainError("본사 확인할 입고완료 건을 선택해 주세요.");

      const touchedMonths = new Set<string>();
      let count = 0;
      for (const poNo of poNos) {
        const poRes = await client.query(`SELECT * FROM scm_demo_pos WHERE po_no = $1 LIMIT 1`, [poNo]);
        const po = poRes.rows[0];
        if (!po || String(po.status) !== "RCV") continue;

        const ym = String(po.last_gr_dt || po.po_dt).slice(0, 7);
        await assertMonthUnlocked(client, ym);
        await recalculatePoInboundTotals(client, poNo);

        await client.query(
          `UPDATE scm_demo_pos SET status = 'DONE', hq_conf_by = $2, hq_conf_nm = $3, hq_conf_at = $4, hq_memo = $5 WHERE po_no = $1`,
          [poNo, actor.userId, actor.userNm, now.full, hqMemo]
        );
        await client.query(`UPDATE scm_demo_grs SET hq_conf_yn = 'Y' WHERE po_no = $1`, [poNo]);
        await insertPoLog(client, {
          poNo, orgCd: String(po.org_cd), actionType: "본사매입확정", prevStatus: "RCV", nextStatus: "DONE", actor, detail: hqMemo, createdAt: now.full,
        });
        touchedMonths.add(ym);
        count += 1;
      }
      if (count === 0) throw new ScmDomainError("본사 확인 가능한 입고완료(RCV) 전표가 없습니다.");
      for (const ym of touchedMonths) await syncPeriodLockSummary(client, ym);
      return { message: `입고완료 전표 ${count}건 본사 매입확정(구매완료) 처리 완료` };
    }

    // 19. 단가 과거 소급 영향 미리보기
    case "PREVIEW_RETRO_PRICE": {
      assertHqRole(actor, true);
      const itemCd = String(body.itemCd ?? "").trim();
      const vendorCd = String(body.vendorCd ?? "").trim();
      const newPrice = Math.trunc(Number(body.newPrice) || 0);
      const priceFrom = String(body.priceFrom ?? "").trim();
      const includeDoneYn = String(body.includeDoneYn) === "Y" ? "Y" : "N";
      if (!itemCd || !vendorCd || newPrice <= 0 || !priceFrom) {
        throw new ScmDomainError("품목, 공급업체, 변경 단가, 적용 시작일을 모두 입력해 주세요.");
      }
      const previewRows = await computeRetroPreviewRows(client, { itemCd, vendorCd, newPrice, priceFrom, includeDoneYn });
      const lockedCnt = previewRows.filter((r) => r.lockedMonthYn === "Y").length;
      return {
        previewRows,
        message: lockedCnt > 0
          ? `소급 대상 ${previewRows.length}건 조회됨 (마감 잠금월 전표 ${lockedCnt}건 포함 — 잠금월 소급 차단 주의)`
          : `소급 대상 ${previewRows.length}건 영향 금액 산출 완료`,
      };
    }

    // 20. 단건 단가 변경
    case "CHANGE_ITEM_PRICE": {
      assertHqRole(actor);
      const res = await applySinglePriceChange(client, actor, {
        itemCd: String(body.itemCd ?? "").trim(),
        vendorCd: String(body.vendorCd ?? "").trim(),
        newPrice: Math.trunc(Number(body.newPrice) || 0),
        priceFrom: String(body.priceFrom ?? "").trim(),
        reason: String(body.reason ?? "").trim(),
        includeDoneYn: String(body.includeDoneYn) === "Y" ? "Y" : "N",
      });
      return {
        message: res.scheduled
          ? "미래 예약 단가가 등록되었습니다."
          : res.retroCnt > 0
            ? `단가 변경 및 기존 전표 ${res.retroCnt}건 소급 재계산 완료`
            : "단가 변경이 즉시 적용되었습니다.",
      };
    }

    // 21. 신규 품목-공급업체 단가 등록
    case "REGISTER_NEW_ITEM_VENDOR_PRICE": {
      assertHqRole(actor);
      if (actor.priceAuthYn !== "Y") throw new ScmDomainError("단가 조정 권한(priceAuthYn='Y')이 없는 계정입니다.", 403);
      const itemCd = String(body.itemCd ?? "").trim();
      const vendorCd = String(body.vendorCd ?? "").trim();
      const unitPrice = Math.trunc(Number(body.unitPrice) || 0);
      const priceFrom = String(body.priceFrom ?? "").trim() || now.ymd;
      const reason = String(body.reason ?? "").trim() || "신규 공급업체 단가 등록";
      if (!itemCd || !vendorCd || unitPrice <= 0) throw new ScmDomainError("품목, 공급업체, 단가(0원 초과)를 정확히 입력해 주세요.");

      const existingIvRes = await client.query<{ vendor_cd: string; rank_no: number }>(
        `SELECT vendor_cd, rank_no::int AS rank_no FROM scm_demo_item_vendors WHERE item_cd = $1 ORDER BY rank_no ASC`,
        [itemCd]
      );
      if (existingIvRes.rows.some((r) => String(r.vendor_cd) === vendorCd)) {
        throw new ScmDomainError("이미 해당 품목에 등록된 공급업체입니다. 기존 단가 수정은 행 [변경] 기능을 이용해 주세요.");
      }
      if (existingIvRes.rows.length >= 3) {
        throw new ScmDomainError("품목당 공급업체는 최대 3곳까지만 등록할 수 있습니다.");
      }
      const usedRanks = new Set(existingIvRes.rows.map((r) => Number(r.rank_no)));
      const nextRank = ([1, 2, 3] as const).find((rk) => !usedRanks.has(rk)) ?? 3;
      const initialUseYn = nextRank === 1 ? "Y" : "N";

      await client.query(
        `INSERT INTO scm_demo_item_vendors (item_cd, vendor_cd, rank_no, use_yn, unit_price, price_from, scheduled_price, scheduled_from, upd_by, upd_at)
         VALUES ($1,$2,$3,$4,$5,$6,NULL,NULL,$7,$8)`,
        [itemCd, vendorCd, nextRank, initialUseYn, unitPrice, priceFrom, actor.userNm, now.full]
      );
      await client.query(
        `INSERT INTO scm_demo_price_hists (item_cd, vendor_cd, old_price, new_price, change_rate, price_from, status, retro_yn, retro_cnt, include_done_yn, reason, actor_id, actor_nm, created_at)
         VALUES ($1,$2,0,$3,0,$4,'APPLIED','N',0,'N',$5,$6,$7,$8)`,
        [itemCd, vendorCd, unitPrice, priceFrom, reason, actor.userId, actor.userNm, now.full]
      );
      return { message: `품목(${itemCd}) 신규 공급업체(${vendorCd}) 단가 매핑 등록 완료` };
    }

    // 22. 엑셀 일괄 단가 변경
    case "BULK_CHANGE_PRICES": {
      assertHqRole(actor);
      if (actor.priceAuthYn !== "Y") throw new ScmDomainError("단가 조정 권한(priceAuthYn='Y')이 없는 계정입니다.", 403);
      const rows = Array.isArray(body.rows) ? body.rows : [];
      const includeDoneYn = String(body.includeDoneYn) === "Y" ? "Y" : "N";
      if (rows.length === 0) throw new ScmDomainError("일괄 변경할 단가 행이 없습니다.");

      let totalRetro = 0;
      for (const r of rows) {
        const rec = (r || {}) as Record<string, unknown>;
        const out = await applySinglePriceChange(client, actor, {
          itemCd: String(rec.itemCd ?? "").trim(),
          vendorCd: String(rec.vendorCd ?? "").trim(),
          newPrice: Math.trunc(Number(rec.newPrice) || 0),
          priceFrom: String(rec.priceFrom ?? "").trim() || now.ymd,
          reason: String(rec.reason ?? "").trim() || "일괄 단가 조정",
          includeDoneYn,
        });
        totalRetro += out.retroCnt;
      }
      return { message: `단가 ${rows.length}건 일괄 반영 완료 (소급 재계산 전표 ${totalRetro}건)` };
    }

    // 23. 단가 조정 권한 부여/회수 (R01 전용)
    case "TOGGLE_PRICE_AUTH": {
      if (actor.roleCd !== "R01") {
        throw new ScmDomainError("시스템관리자(R01)만 구매담당자의 단가 조정 권한을 변경할 수 있습니다.", 403);
      }
      const targetUserId = String(body.targetUserId ?? "").trim();
      const nextVal = String(body.priceAuthYn) === "Y" ? "Y" : "N";
      const reason = String(body.reason ?? "").trim() || "단가 조정 권한 변경";

      const uRes = await client.query(`SELECT user_id, user_nm, price_auth_yn FROM scm_demo_users WHERE user_id = $1 LIMIT 1`, [targetUserId]);
      const target = uRes.rows[0];
      if (!target) throw new ScmDomainError("대상 사용자를 찾을 수 없습니다.", 404);
      const prevVal = String(target.price_auth_yn) === "Y" ? "Y" : "N";

      await client.query(`UPDATE scm_demo_users SET price_auth_yn = $2 WHERE user_id = $1`, [targetUserId, nextVal]);
      await client.query(
        `INSERT INTO scm_demo_auth_logs (target_user_id, target_user_nm, perm_name, prev_val, next_val, actor_id, actor_nm, reason, created_at)
         VALUES ($1,$2,'단가 조정 권한(priceAuthYn)',$3,$4,$5,$6,$7,$8)`,
        [targetUserId, target.user_nm, prevVal, nextVal, actor.userId, actor.userNm, reason, now.full]
      );
      return { message: `${target.user_nm}님의 단가 조정 권한이 '${nextVal === "Y" ? "허용(Y)" : "잠금(N)"}'으로 변경되었습니다.` };
    }

    // 24. 품목별 공급업체 순위 저장
    case "SAVE_VENDOR_RANKS": {
      assertHqRole(actor);
      const itemCd = String(body.itemCd ?? "").trim();
      const ranks = Array.isArray(body.ranks) ? body.ranks : [];
      const reason = String(body.reason ?? "").trim() || "공급업체 우선순위 변경";

      const itemRes = await client.query<{ item_nm: string }>(`SELECT item_nm FROM scm_demo_items WHERE item_cd = $1 LIMIT 1`, [itemCd]);
      if (!itemRes.rows[0]) throw new ScmDomainError("품목을 찾을 수 없습니다.", 404);

      const activeRanksSeen = new Set<number>();
      for (const rk of ranks) {
        const rec = (rk || {}) as Record<string, unknown>;
        const rankNo = Math.min(3, Math.max(1, Math.trunc(Number(rec.rankNo) || 1)));
        const useYn = String(rec.useYn) === "N" ? "N" : "Y";
        if (useYn === "Y") {
          if (activeRanksSeen.has(rankNo)) throw new ScmDomainError(`사용중(Y)인 공급업체 간 중복 순위(${rankNo}순위)는 지정할 수 없습니다.`);
          activeRanksSeen.add(rankNo);
        }
      }

      for (const rk of ranks) {
        const rec = (rk || {}) as Record<string, unknown>;
        const vendorCd = String(rec.vendorCd ?? "").trim();
        const rankNo = Math.min(3, Math.max(1, Math.trunc(Number(rec.rankNo) || 1)));
        const useYn = String(rec.useYn) === "N" ? "N" : "Y";
        if (!vendorCd) continue;
        await client.query(
          `UPDATE scm_demo_item_vendors SET rank_no = $3, use_yn = $4, upd_by = $5, upd_at = $6 WHERE item_cd = $1 AND vendor_cd = $2`,
          [itemCd, vendorCd, rankNo, useYn, actor.userNm, now.full]
        );
      }

      const summaryRes = await client.query<{ rank_no: number; vendor_nm: string; use_yn: string }>(
        `SELECT iv.rank_no, v.vendor_nm, iv.use_yn FROM scm_demo_item_vendors iv
         JOIN scm_demo_vendors v ON v.vendor_cd = iv.vendor_cd WHERE iv.item_cd = $1 ORDER BY iv.use_yn DESC, iv.rank_no ASC`,
        [itemCd]
      );
      const summary = summaryRes.rows.map((r) => (r.use_yn === "Y" ? `${r.rank_no}순위: ${r.vendor_nm}` : `미사용: ${r.vendor_nm}`)).join(", ");

      await client.query(
        `INSERT INTO scm_demo_rank_logs (item_cd, item_nm, summary, reason, actor_id, actor_nm, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [itemCd, itemRes.rows[0].item_nm, summary, reason, actor.userId, actor.userNm, now.full]
      );
      return { message: `${itemRes.rows[0].item_nm} 공급업체 우선순위 저장 완료` };
    }

    // 25. 기준정보 — 원료 저장
    case "SAVE_MASTER_MATERIAL": {
      assertHqRole(actor);
      let matCd = String(body.matCd ?? "").trim();
      const matNm = String(body.matNm ?? "").trim();
      const alias = String(body.alias ?? "").trim();
      const useYn = String(body.useYn) === "N" ? "N" : "Y";
      if (!matNm) throw new ScmDomainError("원료명을 입력해 주세요.");
      if (!matCd) {
        const cntRes = await client.query<{ cnt: number }>(`SELECT COUNT(*)::int + 1 AS cnt FROM scm_demo_materials`);
        matCd = `M${String(cntRes.rows[0]?.cnt ?? 1).padStart(3, "0")}`;
      }
      await client.query(
        `INSERT INTO scm_demo_materials (mat_cd, mat_nm, alias, use_yn) VALUES ($1,$2,$3,$4)
         ON CONFLICT (mat_cd) DO UPDATE SET mat_nm = EXCLUDED.mat_nm, alias = EXCLUDED.alias, use_yn = EXCLUDED.use_yn`,
        [matCd, matNm, alias, useYn]
      );
      return { message: `원료 기준정보(${matCd} ${matNm}) 저장 완료` };
    }

    // 26. 기준정보 — 품목 저장
    case "SAVE_MASTER_ITEM": {
      assertHqRole(actor);
      let itemCd = String(body.itemCd ?? "").trim();
      const itemNm = String(body.itemNm ?? "").trim();
      const matCd = String(body.matCd ?? "").trim();
      const category = String(body.category ?? "").trim();
      const spec = String(body.spec ?? "").trim();
      const unit = String(body.unit ?? "").trim();
      const packQty = Math.max(1, Math.trunc(Number(body.packQty) || 1));
      const taxType: ScmTaxType = String(body.taxType) === "FREE" ? "FREE" : "TAX";
      const avgOrderQty = Math.max(1, Math.trunc(Number(body.avgOrderQty) || 1));
      const useYn = String(body.useYn) === "N" ? "N" : "Y";
      if (!itemNm || !matCd || !unit) throw new ScmDomainError("품목명, 소속 원료, 기본 단위는 필수 항목입니다.");
      if (!itemCd) {
        const cntRes = await client.query<{ cnt: number }>(`SELECT COUNT(*)::int + 1 AS cnt FROM scm_demo_items`);
        itemCd = `I${String(cntRes.rows[0]?.cnt ?? 1).padStart(3, "0")}`;
      }
      await client.query(
        `INSERT INTO scm_demo_items (item_cd, item_nm, mat_cd, category, spec, unit, pack_qty, tax_type, avg_order_qty, use_yn)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (item_cd) DO UPDATE SET item_nm = EXCLUDED.item_nm, mat_cd = EXCLUDED.mat_cd, category = EXCLUDED.category,
         spec = EXCLUDED.spec, unit = EXCLUDED.unit, pack_qty = EXCLUDED.pack_qty, tax_type = EXCLUDED.tax_type, avg_order_qty = EXCLUDED.avg_order_qty, use_yn = EXCLUDED.use_yn`,
        [itemCd, itemNm, matCd, category, spec, unit, packQty, taxType, avgOrderQty, useYn]
      );
      return { message: `품목 기준정보(${itemCd} ${itemNm}) 저장 완료` };
    }

    // 27. 기준정보 — 공급업체 저장
    case "SAVE_MASTER_VENDOR": {
      assertHqRole(actor);
      let vendorCd = String(body.vendorCd ?? "").trim();
      const vendorNm = String(body.vendorNm ?? "").trim();
      const bizNo = String(body.bizNo ?? "").trim();
      const category = String(body.category ?? "").trim();
      const contactNm = String(body.contactNm ?? "").trim();
      const tel1 = String(body.tel1 ?? "").trim();
      const tel2 = String(body.tel2 ?? "").trim();
      const email = String(body.email ?? "").trim();
      const payTerm = String(body.payTerm ?? "익월 말 현금").trim();
      const shipDays = String(body.shipDays ?? "매일").trim();
      const minAmt = Math.max(0, Math.trunc(Number(body.minAmt) || 0));
      const portalType: ScmVendorPortalType = (
        ["ALIMTALK", "RPA_PORTAL", "PHONE_MANUAL"].includes(String(body.portalType)) ? String(body.portalType) : "ALIMTALK"
      ) as ScmVendorPortalType;
      const portalUrl = String(body.portalUrl ?? "").trim();
      const useYn = String(body.useYn) === "N" ? "N" : "Y";
      if (!vendorNm) throw new ScmDomainError("공급업체명을 입력해 주세요.");
      if (!vendorCd) {
        const cntRes = await client.query<{ cnt: number }>(`SELECT COUNT(*)::int + 20 AS cnt FROM scm_demo_vendors`);
        vendorCd = `V${String(cntRes.rows[0]?.cnt ?? 20).padStart(3, "0")}`;
      }
      await client.query(
        `INSERT INTO scm_demo_vendors (vendor_cd, vendor_nm, biz_no, category, contact_nm, tel1, tel2, email, pay_term, ship_days, min_amt, portal_type, portal_url, use_yn)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT (vendor_cd) DO UPDATE SET vendor_nm = EXCLUDED.vendor_nm, biz_no = EXCLUDED.biz_no, category = EXCLUDED.category, contact_nm = EXCLUDED.contact_nm,
         tel1 = EXCLUDED.tel1, tel2 = EXCLUDED.tel2, email = EXCLUDED.email, pay_term = EXCLUDED.pay_term, ship_days = EXCLUDED.ship_days,
         min_amt = EXCLUDED.min_amt, portal_type = EXCLUDED.portal_type, portal_url = EXCLUDED.portal_url, use_yn = EXCLUDED.use_yn`,
        [vendorCd, vendorNm, bizNo, category, contactNm, tel1, tel2, email, payTerm, shipDays, minAmt, portalType, portalUrl, useYn]
      );
      return { message: `공급업체 기준정보(${vendorCd} ${vendorNm}) 저장 완료` };
    }

    // 28. 세금계산서·계산서 등록/수정 및 단수차액 승인
    case "UPSERT_TAX_INVOICE": {
      assertHqRole(actor, true);
      const taxInvId = body.taxInvId ? Number(body.taxInvId) : null;

      if (taxInvId) {
        const exRes = await client.query(`SELECT * FROM scm_demo_tax_invoices WHERE tax_inv_id = $1 LIMIT 1`, [taxInvId]);
        const ex = exRes.rows[0];
        if (!ex) throw new ScmDomainError("세금계산서 내역을 찾을 수 없습니다.", 404);

        const ym = String(body.yearMonth ?? ex.year_month);
        await assertMonthUnlocked(client, ym);

        const issueDt = String(body.issueDt ?? ex.issue_dt);
        const vendorCd = String(body.vendorCd ?? ex.vendor_cd);
        const docKind = String(body.docKind ?? ex.doc_kind);
        const approvalNo = String(body.approvalNo ?? ex.approval_no);
        const supplyAmt = body.supplyAmt !== undefined ? Math.trunc(Number(body.supplyAmt) || 0) : Number(ex.supply_amt);
        const vatAmt = body.vatAmt !== undefined ? Math.trunc(Number(body.vatAmt) || 0) : Number(ex.vat_amt);
        const totalAmt = supplyAmt + vatAmt;
        const diffApprovedYn = body.diffApprovedYn !== undefined ? (String(body.diffApprovedYn) === "Y" ? "Y" : "N") : String(ex.diff_approved_yn);
        const diffMemo = body.diffMemo !== undefined ? String(body.diffMemo) : String(ex.diff_memo ?? "");

        await client.query(
          `UPDATE scm_demo_tax_invoices SET year_month = $2, issue_dt = $3, vendor_cd = $4, doc_kind = $5, approval_no = $6,
           supply_amt = $7, vat_amt = $8, total_amt = $9, diff_approved_yn = $10, diff_memo = $11 WHERE tax_inv_id = $1`,
          [taxInvId, ym, issueDt, vendorCd, docKind, approvalNo, supplyAmt, vatAmt, totalAmt, diffApprovedYn, diffMemo]
        );
        await syncPeriodLockSummary(client, ym);
        return { message: `세금계산서(${approvalNo}) 대사 정보 갱신 완료` };
      }

      const yearMonth = String(body.yearMonth ?? now.ym).trim();
      await assertMonthUnlocked(client, yearMonth);
      const issueDt = String(body.issueDt ?? now.ymd).trim();
      const vendorCd = String(body.vendorCd ?? "").trim();
      const docKind = String(body.docKind) === "전자계산서(면세)" ? "전자계산서(면세)" : "전자세금계산서(과세)";
      const approvalNo = String(body.approvalNo ?? "").trim() || `${issueDt.replace(/-/g, "")}-41000999-${String(Date.now()).slice(-8)}`;
      const supplyAmt = Math.trunc(Number(body.supplyAmt) || 0);
      const vatAmt = docKind === "전자계산서(면세)" ? 0 : Math.trunc(Number(body.vatAmt) || 0);
      const totalAmt = supplyAmt + vatAmt;
      const diffApprovedYn = String(body.diffApprovedYn) === "Y" ? "Y" : "N";
      const diffMemo = String(body.diffMemo ?? "").trim();

      if (!vendorCd || supplyAmt <= 0) throw new ScmDomainError("공급업체와 공급가액을 입력해 주세요.");

      await client.query(
        `INSERT INTO scm_demo_tax_invoices (year_month, issue_dt, vendor_cd, doc_kind, approval_no, supply_amt, vat_amt, total_amt, diff_approved_yn, diff_memo, payment_req_yn)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'N')`,
        [yearMonth, issueDt, vendorCd, docKind, approvalNo, supplyAmt, vatAmt, totalAmt, diffApprovedYn, diffMemo]
      );
      await syncPeriodLockSummary(client, yearMonth);
      return { message: `${yearMonth} 세금계산서(${approvalNo}) 등록 및 1:1 대사 반영 완료` };
    }

    // 29-A. 월 마감 잠금 / 해제
    case "TOGGLE_PERIOD_LOCK": {
      assertHqRole(actor, true);
      const yearMonth = String(body.yearMonth ?? now.ym).trim();
      const summary = await syncPeriodLockSummary(client, yearMonth);
      const targetLock: "Y" | "N" = body.lockedYn !== undefined
        ? (String(body.lockedYn) === "Y" ? "Y" : "N")
        : (summary.lockedYn === "Y" ? "N" : "Y");
      const note = String(body.note ?? "").trim() || (targetLock === "Y" ? `${yearMonth} 매입 대사 완료 및 월 마감 잠금` : `${yearMonth} 월 마감 잠금 해제`);

      if (targetLock === "Y" && summary.unmatchedDiffAmt !== 0) {
        throw new ScmDomainError(
          `미승인 대사 차액(₩${summary.unmatchedDiffAmt.toLocaleString("ko-KR")})이 남아 있어 월 마감을 잠글 수 없습니다. 세금계산서를 등록하거나 단수 차액을 먼저 승인해 주세요.`
        );
      }
      if (targetLock === "N" && summary.paymentStatus === "지급요청완료" && actor.roleCd !== "R01") {
        throw new ScmDomainError("이미 지급요청이 완료된 마감월은 시스템관리자(R01)만 잠금 해제할 수 있습니다.", 403);
      }

      await client.query(
        `UPDATE scm_demo_period_locks SET locked_yn = $2, locked_by = $3, locked_nm = $4, locked_at = $5, note = $6 WHERE year_month = $1`,
        [yearMonth, targetLock, targetLock === "Y" ? actor.userId : null, targetLock === "Y" ? actor.userNm : null, targetLock === "Y" ? now.full : null, note]
      );
      return {
        message: targetLock === "Y"
          ? `${yearMonth} 정산월 마감 잠금 완료 (과거 전표 및 단가 소급 차단 활성화)`
          : `${yearMonth} 정산월 마감 잠금이 해제되었습니다.`,
      };
    }

    // 29-B. 마감월 통합 지급요청
    case "REQUEST_SETTLEMENT_PAYMENT": {
      assertHqRole(actor, true);
      const yearMonth = String(body.yearMonth ?? now.ym).trim();
      const summary = await syncPeriodLockSummary(client, yearMonth);
      if (summary.lockedYn !== "Y") throw new ScmDomainError(`${yearMonth} 월 마감 잠금을 먼저 완료한 후 통합 지급요청을 실행해 주세요.`);
      if (summary.unmatchedDiffAmt !== 0) throw new ScmDomainError("미승인 대사 차액이 존재하여 지급요청을 진행할 수 없습니다.");

      await client.query(`UPDATE scm_demo_period_locks SET payment_status = '지급요청완료', note = $2 WHERE year_month = $1`, [yearMonth, `${now.full} ${actor.userNm} 통합 지급요청 확정`]);
      await client.query(`UPDATE scm_demo_tax_invoices SET payment_req_yn = 'Y', payment_req_at = $2 WHERE year_month = $1`, [yearMonth, now.full]);
      return { message: `${yearMonth} 확정 매입액(₩${summary.totalTaxInvAmt.toLocaleString("ko-KR")}) 재무팀 통합 지급요청 완료` };
    }

    // 29-C. 데모 데이터 리셋
    case "RESET_DEMO_DATA": {
      await seedScmDemoData(client, true);
      return { message: "데모 시연 데이터가 오늘 날짜(KST) 기준 초기 시나리오로 초기화되었습니다." };
    }

    default:
      throw new ScmDomainError(`지원하지 않는 SCM 액션입니다: ${action}`, 400);
  }
}

export async function POST(req: NextRequest) {
  let client;
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, error: "유효하지 않은 JSON 요청 본문입니다." }, { status: 400 });
    }

    const action = String(body.action ?? "").trim();
    const actorUserId = body.actorUserId ? String(body.actorUserId).trim() : null;
    const vendorToken = body.vendorToken ? String(body.vendorToken).trim() : null;
    if (!action) {
      return NextResponse.json({ ok: false, error: "실행할 action 값이 누락되었습니다." }, { status: 400 });
    }

    await ensureScmDemoReady();
    const pool = getErpPool();
    client = await pool.connect();

    await client.query("BEGIN");
    try {
      const actor = await resolveScmActiveUser(client, actorUserId, vendorToken);
      const result = await dispatchScmAction(client, action, actor, body);
      const payload = await buildScmBootstrapPayload(client, actorUserId || actor.userId, vendorToken);
      await client.query("COMMIT");

      return NextResponse.json({
        ok: true,
        message: result.message,
        createdPoNos: result.createdPoNos,
        previewRows: result.previewRows,
        payload,
      });
    } catch (txErr) {
      await client.query("ROLLBACK").catch(() => {});
      throw txErr;
    }
  } catch (err) {
    console.error("[/api/scm/action] error:", err);
    const status = err instanceof ScmDomainError ? err.statusCode : 500;
    const message = err instanceof Error ? err.message : "요청 처리 중 서버 오류가 발생했습니다.";
    return NextResponse.json({ ok: false, error: message }, { status });
  } finally {
    if (client) client.release();
  }
}

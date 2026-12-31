export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getErpPool, supabaseErp } from "@/lib/supabaseErp";
import { assertPartnerTradable, PartnerTradeBlockedError } from "@/lib/partnerStatusService";
import { computeElapsedDays, getTodayKstDateString } from "@/lib/tradeInventoryDomain";

// GET: List all purchases
export async function GET() {
  try {
    const pool = getErpPool();
    const query = `
      SELECT 
        p.id,
        p.purchase_no as "purchaseNo",
        TO_CHAR(p.purchase_date, 'YYYY-MM-DD') as "purchaseDate",
        p.vendor_name as "vendorName",
        p.product_id as "productId",
        tp.sku_code as "skuCode",
        tp.name as "productName",
        COALESCE(tp.item_class, 'GENERAL') as "itemClass",
        COALESCE(tp.category, '') as "category",
        COALESCE(tp.manufacturer, '') as "manufacturer",
        COALESCE(tp.part_no, '') as "partNo",
        COALESCE(tp.spec, '') as "spec",
        COALESCE(tp.spec_data, '{}'::jsonb) as "specData",
        COALESCE(tp.current_stock, 0)::float as "currentStock",
        tp.unit,
        p.qty,
        p.unit_cost as "unitCost",
        p.total_amount as "totalAmount",
        p.status,
        p.memo,
        p.created_at as "createdAt"
      FROM erp_trade_purchases p
      JOIN erp_trade_products tp ON p.product_id = tp.id
      ORDER BY p.purchase_date DESC, p.id DESC
    `;
    const res = await pool.query(query);
    const todayKst = getTodayKstDateString();
    const purchases = (res.rows || []).map((row: any) => ({
      ...row,
      qty: Number(row.qty || 0),
      unitCost: Number(row.unitCost || 0),
      totalAmount: Number(row.totalAmount || 0),
      elapsedDays: computeElapsedDays(row.purchaseDate, todayKst),
    }));
    return NextResponse.json({ success: true, referenceDate: todayKst, purchases });
  } catch (error: any) {
    console.error("GET Purchases Error:", error);
    return NextResponse.json({ error: "구매 목록 조회 실패" }, { status: 500 });
  }
}

type PurchaseRowInput = { qty: number; unitCost: number; memo?: string };
type PurchaseLine = { productId: string; rows: PurchaseRowInput[] };

function normalizePurchaseRows(
  splitRows: any,
  qty: any,
  unitCost: any,
  memo: any
): PurchaseRowInput[] {
  if (Array.isArray(splitRows) && splitRows.length > 0) {
    return splitRows
      .map((r: any) => ({
        qty: Math.max(0, Math.round(Number(r.qty || 0))),
        unitCost: Math.max(0, Math.round(Number(r.unitCost || 0))),
        memo: r.memo || memo || "",
      }))
      .filter((r: PurchaseRowInput) => r.qty > 0);
  }
  return [
    {
      qty: Math.max(0, Math.round(Number(qty || 0))),
      unitCost: Math.max(0, Math.round(Number(unitCost || 0))),
      memo: memo || "",
    },
  ].filter((r) => r.qty > 0);
}

// POST: Register a purchase document (단일 상품 또는 items 다품목) and auto-update stock
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { purchaseDate, vendorName, productId, qty, unitCost, memo, splitRows, items } = body;

    if (!vendorName) {
      return NextResponse.json({ error: "매입처는 필수입니다." }, { status: 400 });
    }

    const lines: PurchaseLine[] = [];
    if (Array.isArray(items) && items.length > 0) {
      for (const it of items) {
        if (!it?.productId) {
          return NextResponse.json({ error: "입고 상품을 모든 행에서 선택해 주세요." }, { status: 400 });
        }
        const rows = normalizePurchaseRows(it.splitRows, it.qty, it.unitCost, it.memo);
        if (rows.length === 0) {
          return NextResponse.json({ error: "수량과 매입단가를 확인해주세요." }, { status: 400 });
        }
        lines.push({ productId: String(it.productId), rows });
      }
    } else {
      if (!productId) {
        return NextResponse.json({ error: "매입처와 상품은 필수입니다." }, { status: 400 });
      }
      const rows = normalizePurchaseRows(splitRows, qty, unitCost, memo);
      if (rows.length === 0) {
        return NextResponse.json({ error: "수량과 매입단가를 확인해주세요." }, { status: 400 });
      }
      lines.push({ productId: String(productId), rows });
    }

    const pool = getErpPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");
      await assertPartnerTradable(client, { customerName: vendorName });

      const resolvedDate = purchaseDate || new Date().toISOString().split("T")[0];
      const datePart = resolvedDate.slice(2, 10).replace(/-/g, "");
      const baseCode = `PO${datePart}-${Math.floor(1000 + Math.random() * 9000)}`;
      const totalRowCount = lines.reduce((s, l) => s + l.rows.length, 0);

      const insertedRows: any[] = [];
      let docQtySum = 0;
      let docAmountSum = 0;
      let seq = 0;

      for (const line of lines) {
        let lineQty = 0;
        let lineAmount = 0;

        for (const row of line.rows) {
          seq += 1;
          const purchaseNo = totalRowCount > 1 ? `${baseCode}-${seq}` : baseCode;
          const rowTotal = row.qty * row.unitCost;
          lineQty += row.qty;
          lineAmount += rowTotal;

          const insRes = await client.query(
            `INSERT INTO erp_trade_purchases 
             (purchase_no, purchase_date, vendor_name, product_id, qty, unit_cost, total_amount, status, memo)
             VALUES ($1, $2, $3, $4, $5, $6, $7, 'CONFIRMED', $8)
             RETURNING *`,
            [
              purchaseNo,
              resolvedDate,
              vendorName,
              line.productId,
              row.qty,
              row.unitCost,
              rowTotal,
              row.memo || "",
            ]
          );
          insertedRows.push(insRes.rows[0]);
        }

        const avgOrLastUnitCost = Math.round(lineAmount / Math.max(1, lineQty));

        // 2. Increase stock in erp_trade_products
        const stockRes = await client.query(
          `UPDATE erp_trade_products
           SET current_stock = current_stock + $1, standard_cost = $2, updated_at = NOW()
           WHERE id = $3`,
          [lineQty, avgOrLastUnitCost, line.productId]
        );
        if (stockRes.rowCount === 0) {
          throw new Error(`상품(ID ${line.productId})을 찾을 수 없습니다.`);
        }

        docQtySum += lineQty;
        docAmountSum += lineAmount;
      }

      // 3. Audit log (입고 문서 1건)
      await client.query(
        `INSERT INTO erp_audit_logs (domain, action_type, record_id, actor_name, details)
         VALUES ('TRADE', 'PURCHASE', $1, 'ADMIN', $2)`,
        [
          baseCode,
          JSON.stringify({
            vendorName,
            lines: lines.map((l) => ({
              productId: l.productId,
              qty: l.rows.reduce((s, r) => s + r.qty, 0),
              totalAmount: l.rows.reduce((s, r) => s + r.qty * r.unitCost, 0),
            })),
            qty: docQtySum,
            totalAmount: docAmountSum,
            splitCount: totalRowCount,
          }),
        ]
      );

      await client.query("COMMIT");
      return NextResponse.json({
        success: true,
        purchase: insertedRows[0],
        purchases: insertedRows,
      });
    } catch (e: any) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (error: any) {
    if (error instanceof PartnerTradeBlockedError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: 400 });
    }
    console.error("POST Purchase Error:", error);
    return NextResponse.json({ error: "구매 등록 실패: " + error.message }, { status: 500 });
  }
}

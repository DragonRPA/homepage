export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getErpPool } from "@/lib/supabaseErp";
import { resolveContractItemTemplate, resolveContractTaxItemsTemplate } from "@/lib/erpContractTemplate";
import { ensureRentalRateSchema } from "@/lib/rentalSchemaInit";
import { computeRentalSupplyByBasis, parseNumericInput } from "@/lib/rentalFeeUtils";

// GET: List rental billings with contract, customer, site, asset details
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const yearMonth = searchParams.get("yearMonth"); // e.g. '2026-10'

    const pool = getErpPool();
    await ensureRentalRateSchema(pool);
    let query = `
      SELECT 
        b.id,
        b.billing_no as "billingNo",
        b.contract_id as "contractId",
        c.contract_no as "contractNo",
        c.entity_type as "entityType",
        c.customer_name as "customerName",
        c.site_name as "siteName",
        c.daily_rate as "dailyRate",
        COALESCE(c.rate_basis, 'MONTHLY') as "rateBasis",
        a.asset_no as "assetNo",
        rp.model_name as "modelName",
        b.year_month as "yearMonth",
        b.start_date as "startDate",
        b.end_date as "endDate",
        b.operating_days as "operatingDays",
        b.pro_rata_revenue as "proRataRevenue",
        COALESCE(NULLIF(b.vat_amount, 0), ROUND(b.pro_rata_revenue * 0.1)) as "vatAmount",
        COALESCE(NULLIF(b.total_amount, 0), ROUND(b.pro_rata_revenue * 1.1)) as "totalAmount",
        COALESCE(NULLIF(b.tax_purpose, ''), c.tax_purpose, '청구') as "taxPurpose",
        COALESCE(NULLIF(b.tax_memo, ''), c.tax_memo, '') as "taxMemo",
        CASE 
          WHEN b.tax_items IS NOT NULL AND jsonb_array_length(b.tax_items) > 0 THEN b.tax_items
          WHEN c.tax_items IS NOT NULL AND jsonb_array_length(c.tax_items) > 0 THEN c.tax_items
          ELSE '[]'::jsonb
        END as "taxItems",
        b.depreciation_cogs as "depreciationCogs",
        b.net_margin as "netMargin",
        b.billing_date as "billingDate",
        b.payment_status as "paymentStatus",
        b.paid_amount as "paidAmount",
        b.tax_invoice_id as "taxInvoiceId",
        ti.invoice_no as "taxInvoiceNo",
        b.created_at as "createdAt"
      FROM erp_rental_billings b
      JOIN erp_rental_contracts c ON b.contract_id = c.id
      LEFT JOIN erp_rental_assets a ON c.asset_id = a.id
      LEFT JOIN erp_rental_products rp ON a.rental_product_id = rp.id
      LEFT JOIN erp_tax_invoices ti ON b.tax_invoice_id = ti.id
    `;
    const params: any[] = [];
    if (yearMonth) {
      query += " WHERE b.year_month = $1";
      params.push(yearMonth);
    }
    query += " ORDER BY b.year_month DESC, b.id DESC";

    const res = await pool.query(query, params);
    return NextResponse.json({ success: true, billings: res.rows });
  } catch (error: any) {
    console.error("GET Rental Billings Error:", error);
    return NextResponse.json({ error: "임대 정산 대장 조회 실패" }, { status: 500 });
  }
}

const BATCH_KST_OFFSET_MS = 9 * 60 * 60 * 1000;

function currentKstYearMonth(): string {
  return new Date(Date.now() + BATCH_KST_OFFSET_MS).toISOString().slice(0, 7);
}

function estimateBatchAmounts(row: any, lastDay: number) {
  const items: any[] = Array.isArray(row.tax_items) ? row.tax_items : [];
  const itemsSupply = items.reduce((acc, r) => acc + Number(r?.supplyAmount || 0), 0);
  const itemsVat = items.reduce((acc, r) => acc + Number(r?.vatAmount || 0), 0);
  const monthlyRate = parseNumericInput(row.monthly_rate);
  const basisCalc = computeRentalSupplyByBasis({
    monthlyRate: monthlyRate > 0 ? monthlyRate : itemsSupply,
    dailyRate: row.daily_rate,
    rateBasis: row.rate_basis,
    operatingDays: lastDay,
    useProRata: false,
  });
  const isDaily = basisCalc.rateBasis !== "MONTHLY";
  const supply = isDaily
    ? basisCalc.supplyAmount
    : itemsSupply > 0
      ? Math.round(itemsSupply)
      : Math.round(monthlyRate);
  const contractVat = parseFloat(row.vat_amount || "0");
  const vat = !isDaily && itemsVat > 0
    ? Math.round(itemsVat)
    : !isDaily && contractVat > 0
      ? Math.round(contractVat)
      : Math.round(supply * 0.1);
  return { supply, vat, total: supply + vat, isDaily, rateBasis: basisCalc.rateBasis };
}

// 월 일괄 청구 대상 조회: 가동 중(ACTIVE) 계약 중 대상 월 청구가 없는 건을 READY(생성 가능) / REVIEW(확인 필요)로 분류
async function collectBatchCandidates(pool: any, ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const monthStart = `${ym}-01`;
  const monthEnd = `${ym}-${String(lastDay).padStart(2, "0")}`;

  const res = await pool.query(
    `SELECT c.id, c.contract_no, c.customer_name, c.site_name, COALESCE(c.entity_type, 'CORP') AS entity_type,
            c.rate_basis, c.monthly_rate, c.daily_rate, c.vat_amount, c.tax_items,
            (SELECT COUNT(*) FROM erp_rental_assets a
              WHERE a.status = 'RENTED' AND (a.current_contract_id = c.id OR a.current_customer = c.customer_name)) AS rented_count,
            (SELECT COUNT(*) FROM erp_rental_assets a
              WHERE a.status = 'RENTED' AND (a.current_contract_id = c.id OR a.current_customer = c.customer_name)
                AND a.outbound_date IS NOT NULL AND a.outbound_date > $2::date) AS late_outbound_count,
            (SELECT COUNT(*) FROM erp_asset_inout_logs l
              WHERE l.event_type = 'INBOUND' AND l.customer_name = c.customer_name
                AND l.event_date BETWEEN $2::date AND $3::date) AS returned_in_month,
            (SELECT b.id FROM erp_rental_billings b WHERE b.contract_id = c.id AND b.year_month = $1 LIMIT 1) AS existing_billing_id
     FROM erp_rental_contracts c
     WHERE c.status = 'ACTIVE'
     ORDER BY c.customer_name ASC, c.id ASC`,
    [ym, monthStart, monthEnd]
  );

  let existingCount = 0;
  const items: any[] = [];
  for (const row of res.rows) {
    if (row.existing_billing_id) {
      existingCount += 1;
      continue;
    }
    const rentedCount = Number(row.rented_count || 0);
    if (rentedCount <= 0) continue;

    const est = estimateBatchAmounts(row, lastDay);
    let status: "READY" | "REVIEW" = "READY";
    let reason = "";
    if (Number(row.late_outbound_count || 0) > 0) {
      status = "REVIEW";
      reason = "월중 출고 자산 포함 (일할 청구서 개별 생성)";
    } else if (Number(row.returned_in_month || 0) > 0) {
      status = "REVIEW";
      reason = "월중 반납 자산 포함 (일할 청구서 개별 생성)";
    } else if (est.supply <= 0) {
      status = "REVIEW";
      reason = "공급가액 0원 (계약 단가 확인)";
    }
    items.push({
      contractId: Number(row.id),
      contractNo: row.contract_no,
      customerName: row.customer_name,
      siteName: row.site_name || "",
      entityType: row.entity_type,
      rateBasis: est.rateBasis,
      rentedCount,
      supplyAmount: est.supply,
      vatAmount: est.vat,
      totalAmount: est.total,
      status,
      reason,
    });
  }

  return { items, existingCount, monthStart, monthEnd, lastDay };
}

async function handleBatchBilling(body: any) {
  const ym = String(body?.yearMonth || "").trim();
  if (!/^\d{4}-\d{2}$/.test(ym)) {
    return NextResponse.json({ error: "정산월(YYYY-MM)이 필요합니다." }, { status: 400 });
  }
  if (ym > currentKstYearMonth()) {
    return NextResponse.json({ error: "미래 월의 청구는 생성할 수 없습니다." }, { status: 400 });
  }

  const pool = getErpPool();
  await ensureRentalRateSchema(pool);
  const { items, existingCount, monthStart, monthEnd, lastDay } = await collectBatchCandidates(pool, ym);

  if (body.action === "BATCH_PREVIEW") {
    return NextResponse.json({ success: true, yearMonth: ym, items, existingCount });
  }

  const idFilter = Array.isArray(body.contractIds)
    ? new Set<number>(body.contractIds.map((v: any) => Number(v)).filter((n: number) => Number.isFinite(n)))
    : null;
  const targets = items.filter((it) => it.status === "READY" && (!idFilter || idFilter.has(it.contractId)));
  if (targets.length === 0) {
    return NextResponse.json({ error: "생성할 청구 대상이 없습니다." }, { status: 400 });
  }

  const created: any[] = [];
  const failed: any[] = [];
  for (const t of targets) {
    // 단건 청구 생성 로직(POST)을 그대로 재사용하여 중복 검사·감가상각·치환식 규칙을 동일하게 적용
    const res = await POST(
      new Request("http://internal/api/erp/rental/billings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contractId: t.contractId,
          yearMonth: ym,
          startDate: monthStart,
          endDate: monthEnd,
          billingDate: monthEnd,
          operatingDays: t.rateBasis === "MONTHLY" ? 30 : lastDay,
          useProRata: false,
        }),
      })
    );
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.success) {
      created.push({
        contractId: t.contractId,
        contractNo: t.contractNo,
        customerName: t.customerName,
        billingNo: data.billing?.billing_no,
        totalAmount: Number(data.billing?.total_amount || t.totalAmount),
      });
    } else {
      failed.push({
        contractId: t.contractId,
        contractNo: t.contractNo,
        customerName: t.customerName,
        error: data?.error || "청구 생성 실패",
      });
    }
  }

  return NextResponse.json({
    success: failed.length === 0,
    created,
    failed,
    skippedCount: items.length - targets.length,
    error: failed.length > 0 ? `${failed.length}건 청구 생성 실패` : undefined,
  });
}

// POST: Generate monthly rental billing with pro-rata calculation (헌장 4.1 일할 계산) & depreciation COGS
export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (body?.action === "BATCH_PREVIEW" || body?.action === "BATCH_CREATE") {
      return await handleBatchBilling(body);
    }
    const {
      contractId,
      yearMonth,
      startDate,
      endDate,
      billingDate,
      operatingDays,
      supplyAmount,
      vatAmount: customVat,
      dailyRate,
      rateBasis,
      taxPurpose,
      taxMemo,
      taxItems,
    } = body;

    if (!contractId || !yearMonth || !startDate || !endDate) {
      return NextResponse.json({ error: "계약, 정산월, 기간은 필수입니다." }, { status: 400 });
    }

    const cleanBillingDate =
      typeof billingDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(billingDate.trim())
        ? billingDate.trim()
        : endDate;

    const pool = getErpPool();
    await ensureRentalRateSchema(pool);
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      // Check duplicate billing for contract & yearMonth
      const dupCheck = await client.query(
        "SELECT id FROM erp_rental_billings WHERE contract_id = $1 AND year_month = $2",
        [contractId, yearMonth]
      );
      if (dupCheck.rows.length > 0) {
        throw new Error(`해당 계약의 [${yearMonth}] 정산 청구는 이미 생성되었습니다.`);
      }

      // 1. Fetch contract and asset (LEFT JOIN since customer master contract may hold multiple assets or asset_id may be null)
      const contractRes = await client.query(
        `SELECT c.id, c.contract_no, c.customer_name, c.monthly_rate, c.daily_rate, c.rate_basis, c.vat_amount, c.asset_id,
                c.tax_purpose, c.tax_memo, c.tax_items,
                a.asset_no, a.acquisition_cost, a.salvage_value, a.useful_life_years,
                rp.model_name
         FROM erp_rental_contracts c
         LEFT JOIN erp_rental_assets a ON c.asset_id = a.id
         LEFT JOIN erp_rental_products rp ON a.rental_product_id = rp.id
         WHERE c.id = $1`,
        [contractId]
      );
      if (contractRes.rows.length === 0) throw new Error("계약을 찾을 수 없습니다.");
      const c = contractRes.rows[0];

      // Fetch all currently rented assets for this customer contract to compute accurate depreciation COGS
      const rentedAssetsRes = await client.query(
        `SELECT a.id, a.asset_no, a.current_monthly_rate, a.acquisition_cost, a.salvage_value, a.useful_life_years,
                rp.model_name, rp.standard_monthly_rate
         FROM erp_rental_assets a
         LEFT JOIN erp_rental_products rp ON a.rental_product_id = rp.id
         WHERE a.status = 'RENTED' AND (a.current_contract_id = $1 OR a.current_customer = $2)
         ORDER BY a.outbound_date ASC NULLS LAST, a.id ASC`,
        [c.id, c.customer_name]
      );
      const rentedAssets = rentedAssetsRes.rows;

      const days = parseInt(operatingDays || "30", 10);
      const monthlyRate = parseNumericInput(c.monthly_rate);
      const useProRata = body.useProRata === true;

      const resolvedItems = Array.isArray(taxItems) && taxItems.length > 0
        ? taxItems
        : Array.isArray(c.tax_items) && c.tax_items.length > 0
          ? c.tax_items
          : rentedAssets.map((ra: any) => {
              const rRate = Math.round(Number(ra.current_monthly_rate || ra.standard_monthly_rate || 0));
              return {
                assetId: ra.id,
                assetNo: ra.asset_no,
                itemName: `${ra.model_name || "임대장비"} (${ra.asset_no})`,
                spec: "",
                qty: 1,
                unitCost: rRate,
                supplyAmount: rRate,
                vatAmount: Math.round(rRate * 0.1),
                note: "",
              };
            });

      const itemsSupplySum = resolvedItems.reduce((acc: number, r: any) => acc + Number(r.supplyAmount || 0), 0);
      const itemsVatSum = resolvedItems.reduce((acc: number, r: any) => acc + Number(r.vatAmount || 0), 0);

      const basisCalc = computeRentalSupplyByBasis({
        monthlyRate: monthlyRate > 0 ? monthlyRate : itemsSupplySum,
        dailyRate: dailyRate !== undefined && dailyRate !== null && dailyRate !== "" ? dailyRate : c.daily_rate,
        rateBasis: rateBasis || c.rate_basis,
        operatingDays: days,
        useProRata,
      });
      const isDailyBilling = basisCalc.rateBasis !== "MONTHLY" || useProRata;

      const proRataRevenue = supplyAmount !== undefined && supplyAmount !== null && supplyAmount !== ""
        ? Math.round(parseNumericInput(supplyAmount))
        : isDailyBilling
          ? basisCalc.supplyAmount
          : itemsSupplySum > 0
            ? Math.round(itemsSupplySum)
            : Math.round(monthlyRate);

      const vatAmount = customVat !== undefined && customVat !== null && customVat !== ""
        ? Math.round(parseNumericInput(customVat))
        : !isDailyBilling && itemsVatSum > 0
          ? Math.round(itemsVatSum)
          : !isDailyBilling && parseFloat(c.vat_amount || "0") > 0
            ? Math.round(parseFloat(c.vat_amount))
            : Math.round(proRataRevenue * 0.1);

      const totalAmount = proRataRevenue + vatAmount;

      // 월 감가상각 매출원가 (고객에게 대여 중인 모든 자산의 월 상각비 합산)
      const deprecCogs = rentedAssets.length > 0
        ? rentedAssets.reduce((sum: number, ra: any) => {
            const totalMonths = Math.max(1, Number(ra.useful_life_years || 5) * 12);
            return sum + Math.round((Number(ra.acquisition_cost || 0) - Number(ra.salvage_value || 0)) / totalMonths);
          }, 0)
        : c.acquisition_cost
          ? Math.round((parseFloat(c.acquisition_cost) - parseFloat(c.salvage_value || "0")) / Math.max(1, (c.useful_life_years || 5) * 12))
          : 0;
      const netMargin = proRataRevenue - deprecCogs;

      const billingNo = `RB${yearMonth.replace("-", "")}-${Math.floor(1000 + Math.random() * 9000)}`;

      const fallbackFirst = c.model_name
        ? `${c.model_name}${c.asset_no ? ` (${c.asset_no})` : ""}`
        : (rentedAssets[0] ? `${rentedAssets[0].model_name || "임대장비"} (${rentedAssets[0].asset_no})` : "임대장비");
      const baseItems = resolvedItems.length > 0
        ? resolvedItems
        : [
            {
              itemName: fallbackFirst,
              spec: `${days}일`,
              qty: 1,
              unitCost: proRataRevenue,
              supplyAmount: proRataRevenue,
              vatAmount,
              note: "",
            },
          ];

      const finalItems = resolveContractTaxItemsTemplate(baseItems, {
        dateStr: yearMonth,
        fallbackFirstItem: fallbackFirst,
      });

      const rawMemoTemplate = taxMemo !== undefined ? taxMemo : (c.tax_memo || "{1번째 아이템} 외");
      const finalMemo = resolveContractItemTemplate(rawMemoTemplate, {
        dateStr: yearMonth,
        items: finalItems,
        fallbackFirstItem: finalItems[0]?.itemName || fallbackFirst,
      });

      const insRes = await client.query(
        `INSERT INTO erp_rental_billings
         (billing_no, contract_id, year_month, start_date, end_date, operating_days, 
          pro_rata_revenue, vat_amount, total_amount, tax_purpose, tax_memo, tax_items,
          depreciation_cogs, net_margin, billing_date, payment_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14, $15::date, 'UNPAID')
         RETURNING *`,
        [
          billingNo,
          contractId,
          yearMonth,
          startDate,
          endDate,
          days,
          proRataRevenue,
          vatAmount,
          totalAmount,
          taxPurpose || c.tax_purpose || "청구",
          finalMemo,
          JSON.stringify(finalItems),
          deprecCogs,
          netMargin,
          cleanBillingDate,
        ]
      );

      await client.query("COMMIT");
      return NextResponse.json({ success: true, billing: insRes.rows[0] });
    } catch (e: any) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error("POST Rental Billing Error:", error);
    return NextResponse.json({ error: "임대 정산 청구 등록 실패: " + error.message }, { status: 500 });
  }
}

// DELETE: Delete rental billing
export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "삭제할 청구 ID가 필요합니다." }, { status: 400 });
    }

    const pool = getErpPool();
    const checkRes = await pool.query(
      "SELECT id, billing_no, tax_invoice_id FROM erp_rental_billings WHERE id = $1",
      [parseInt(id, 10)]
    );

    if (checkRes.rows.length === 0) {
      return NextResponse.json({ error: "해당 청구건을 찾을 수 없습니다." }, { status: 404 });
    }

    const billing = checkRes.rows[0];
    if (billing.tax_invoice_id) {
      return NextResponse.json({
        error: `해당 청구건은 이미 국세청 전자세금계산서가 발행되어 있어 삭제할 수 없습니다. (세금계산서 대장을 확인해 주십시오)`
      }, { status: 400 });
    }

    await pool.query("DELETE FROM erp_rental_billings WHERE id = $1", [parseInt(id, 10)]);

    return NextResponse.json({
      success: true,
      message: `임대 청구 [${billing.billing_no}] 내역이 성공적으로 삭제되었습니다.`
    });
  } catch (error: any) {
    console.error("DELETE Rental Billing Error:", error);
    return NextResponse.json({ error: "임대 청구 삭제 실패: " + error.message }, { status: 500 });
  }
}

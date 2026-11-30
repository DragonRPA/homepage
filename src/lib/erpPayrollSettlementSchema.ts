import "server-only";
import type { Pool, PoolClient } from "pg";
import { runSchemaInitOnce } from "./erpSchemaCache";

/**
 * erp_payroll_settlements 월별 급여 정산관리 및 폴더 경로·파일명 설정 테이블을 멱등 초기화한다.
 */
export async function ensurePayrollSettlementSchema(
  pool: Pool | PoolClient
): Promise<void> {
  return runSchemaInitOnce("erp_payroll_settlement_schema_v1", async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS erp_payroll_settlements (
        id BIGSERIAL PRIMARY KEY,
        year_month VARCHAR(7) NOT NULL UNIQUE,
        status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
        items JSONB NOT NULL DEFAULT '[]'::jsonb,
        extra_notes JSONB NOT NULL DEFAULT '[]'::jsonb,
        folder_subpath_template VARCHAR(200) NOT NULL DEFAULT '지급내역/{yyyy}',
        file_name_template VARCHAR(100) NOT NULL DEFAULT '{yymm}.xlsx',
        create_month_subfolder BOOLEAN NOT NULL DEFAULT true,
        last_generated_path TEXT,
        last_generated_at TIMESTAMPTZ,
        sent_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_erp_payroll_settlements_ym
        ON erp_payroll_settlements (year_month DESC);
    `);
  });
}

import "server-only";
import type { Pool, PoolClient } from "pg";
import { runSchemaInitOnce } from "./erpSchemaCache";

/**
 * erp_employees 테이블에 고용형태(employment_type) 및 계약 지급조건(contract_pay_basis, contract_pay_note)
 * 컬럼이 존재하도록 멱등 보증하고 기존 NULL 값을 월급제(MONTHLY) 기준으로 초기화한다.
 */
export async function ensureEmployeeEmploymentColumns(pool: Pool | PoolClient): Promise<void> {
  return runSchemaInitOnce("erp_employee_employment_type_schema_v1", async () => {
    await pool.query(`
      ALTER TABLE erp_employees
        ADD COLUMN IF NOT EXISTS employment_type VARCHAR(20) NOT NULL DEFAULT 'MONTHLY',
        ADD COLUMN IF NOT EXISTS contract_pay_basis VARCHAR(30) NOT NULL DEFAULT 'CALENDAR_PRORATA',
        ADD COLUMN IF NOT EXISTS contract_pay_note TEXT;
    `);
    await pool.query(`
      UPDATE erp_employees
      SET employment_type = 'MONTHLY'
      WHERE employment_type IS NULL OR employment_type = '';
    `);
    await pool.query(`
      UPDATE erp_employees
      SET contract_pay_basis = 'CALENDAR_PRORATA'
      WHERE contract_pay_basis IS NULL OR contract_pay_basis = '';
    `);
  });
}

import "server-only";
import type { Pool } from "pg";
import { hashPassword } from "@/lib/piiCrypto";
import { getKstTodayYmd } from "@/lib/hrStandaloneDomain";

export interface HrEmployeeImportRow {
  employeeNo: string;
  name: string;
  nationalityType?: string;
  nationalityCode?: string;
  countryName?: string;
  residentNo?: string;
  gender?: string;
  hireDate?: string;
  resignDate?: string;
  zipCode?: string;
  address?: string;
  departmentName?: string;
  positionName?: string;
  phone?: string;
  email?: string;
  bankName?: string;
  bankAccount?: string;
  accountHolder?: string;
  note?: string;
}

export interface HrEmployeeImportResult {
  insertedCount: number;
  updatedCount: number;
  createdDepartmentsCount: number;
  totalProcessed: number;
}

function normalizeYmd(raw: string | undefined, fallback: string): string {
  const s = String(raw || "").trim().replace(/[^0-9]/g, "");
  if (s.length === 8) {
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(raw || "").trim())) {
    return String(raw || "").trim();
  }
  return fallback;
}

function maskResidentNo(raw: string | undefined): string {
  const cleaned = String(raw || "").trim().replace(/\s+/g, "");
  if (!cleaned) return "900101-1******";
  if (cleaned.includes("******")) return cleaned;
  const digits = cleaned.replace(/[^0-9]/g, "");
  if (digits.length >= 7) {
    return `${digits.slice(0, 6)}-${digits.slice(6, 7)}******`;
  }
  return "900101-1******";
}

function maskBankAccount(raw: string | undefined): string {
  const cleaned = String(raw || "").trim().replace(/[\r\n]+/g, "");
  if (!cleaned) return "";
  if (cleaned.includes("****")) return cleaned;
  if (cleaned.length <= 6) return cleaned;
  return `${cleaned.slice(0, 3)}-******-${cleaned.slice(-4)}`;
}

function cleanEmail(raw: string | undefined): string {
  const s = String(raw || "").trim();
  if (!s || s === "@") return "";
  return s;
}

export async function importHrEmployeesForCompany(
  pool: Pool,
  companyId: number,
  rawRows: HrEmployeeImportRow[]
): Promise<HrEmployeeImportResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const compRes = await client.query<{ id: number; code: string; name: string }>(
      `SELECT id, code, name FROM hr_sa_companies WHERE id = $1 LIMIT 1`,
      [companyId]
    );
    if (compRes.rows.length === 0) {
      throw new Error("선택한 회사(본사·자회사)를 찾을 수 없습니다.");
    }
    const company = compRes.rows[0];

    const defSchRes = await client.query<{ id: number }>(
      `SELECT id FROM hr_sa_work_schedules ORDER BY is_default DESC, id ASC LIMIT 1`
    );
    const defaultScheduleId = defSchRes.rows[0] ? Number(defSchRes.rows[0].id) : null;

    const existingDeptsRes = await client.query<{
      id: number;
      name: string;
      code: string;
      company_id: number | null;
    }>(
      `SELECT id, name, code, company_id FROM hr_sa_departments WHERE company_id = $1`,
      [companyId]
    );
    const deptIdByName = new Map<string, number>();
    for (const d of existingDeptsRes.rows) {
      deptIdByName.set(String(d.name).trim(), Number(d.id));
    }

    const existingLocsRes = await client.query<{ id: number; name: string }>(
      `SELECT id, name FROM hr_sa_work_locations WHERE company_id = $1 OR company_id IS NULL`,
      [companyId]
    );
    const matchWorkLocationId = (deptName: string): number | null => {
      const normalized = deptName.replace(/\s+/g, "");
      if (!normalized) return null;
      for (const loc of existingLocsRes.rows) {
        const locNorm = String(loc.name || "").replace(/\s+/g, "");
        if (locNorm.includes(normalized) || normalized.includes(locNorm)) {
          return Number(loc.id);
        }
      }
      return null;
    };

    let createdDepartmentsCount = 0;
    let deptSeq = existingDeptsRes.rows.length + 1;
    const ensureDept = async (deptNameRaw: string): Promise<number | null> => {
      const deptName = deptNameRaw.trim() || "임원실";
      const found = deptIdByName.get(deptName);
      if (found) return found;

      const deptCode = `${company.code}_D${String(deptSeq++).padStart(2, "0")}_${Date.now()
        .toString(36)
        .slice(-3)
        .toUpperCase()}`;
      const ins = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_departments (company_id, name, code, sort_order)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [companyId, deptName, deptCode, 20 + deptSeq]
      );
      const newId = Number(ins.rows[0].id);
      deptIdByName.set(deptName, newId);
      createdDepartmentsCount += 1;
      return newId;
    };

    const defaultPwdHash = hashPassword("hr1234!");
    const todayYmd = getKstTodayYmd();

    let insertedCount = 0;
    let updatedCount = 0;

    for (const row of rawRows) {
      const employeeNo = String(row.employeeNo || "").trim();
      const name = String(row.name || "").trim();
      if (!employeeNo || !name) continue;

      const deptName = String(row.departmentName || "").trim() || "임원실";
      const departmentId = await ensureDept(deptName);
      const workLocationId = matchWorkLocationId(deptName);

      const positionName = String(row.positionName || "사원").trim() || "사원";
      const isPartTime =
        positionName.includes("파트") || positionName.includes("알바");
      const employmentType = isPartTime ? "PART_TIME" : "REGULAR";
      const wageType = isPartTime ? "HOURLY" : "MONTHLY";
      const roleCode =
        positionName.includes("대표") || positionName.includes("상무")
          ? "ADMIN"
          : positionName.includes("부장") ||
            positionName.includes("차장") ||
            positionName.includes("과장")
          ? "MANAGER"
          : "EMPLOYEE";

      const hireDate = normalizeYmd(row.hireDate, todayYmd);
      const resignDate = normalizeYmd(row.resignDate, "");
      const employmentStatus = resignDate ? "RESIGNED" : "ACTIVE";
      const residentNoMasked = maskResidentNo(row.residentNo);
      const bankName = String(row.bankName || "").trim();
      const bankAccountMasked = maskBankAccount(row.bankAccount);
      const phone = String(row.phone || "").trim();
      const email = cleanEmail(row.email);
      const address = String(row.address || "").trim();
      const nationalityType = String(row.nationalityType || "내국인").trim() || "내국인";
      const nationalityCode = String(row.nationalityCode || "KR").trim() || "KR";
      const countryName = String(row.countryName || "대한민국").trim() || "대한민국";
      const gender = String(row.gender || "").trim();
      const zipCode = String(row.zipCode || "").trim();
      const accountHolder = String(row.accountHolder || name).trim();
      const note = String(row.note || "").trim();

      const existing = await client.query<{ id: number }>(
        `SELECT id FROM hr_sa_employees WHERE employee_no = $1 LIMIT 1`,
        [employeeNo]
      );

      if (existing.rows.length > 0) {
        await client.query(
          `UPDATE hr_sa_employees
           SET company_id = $2,
               name = $3,
               department_id = $4,
               position_name = $5,
               role_code = $6,
               employment_status = $7,
               employment_type = $8,
               wage_type = $9,
               work_location_id = COALESCE($10, work_location_id),
               email = $11,
               phone = $12,
               hire_date = $13,
               resign_date = $14,
               resident_no_masked = $15,
               bank_name = $16,
               bank_account_masked = $17,
               address = $18,
               nationality_type = $19,
               nationality_code = $20,
               country_name = $21,
               gender = $22,
               zip_code = $23,
               account_holder = $24,
               note = $25
           WHERE id = $1`,
          [
            existing.rows[0].id,
            companyId,
            name,
            departmentId,
            positionName,
            roleCode,
            employmentStatus,
            employmentType,
            wageType,
            workLocationId,
            email,
            phone,
            hireDate,
            resignDate,
            residentNoMasked,
            bankName,
            bankAccountMasked,
            address,
            nationalityType,
            nationalityCode,
            countryName,
            gender,
            zipCode,
            accountHolder,
            note,
          ]
        );
        updatedCount += 1;
      } else {
        const loginId = `emp_${employeeNo.replace(/[^a-zA-Z0-9_-]/g, "")}`;
        await client.query(
          `INSERT INTO hr_sa_employees (
             company_id, employee_no, login_id, password_hash, name, department_id,
             position_name, duty_name, role_code, employment_status, schedule_id,
             email, phone, hire_date, resign_date, resident_no_masked,
             base_salary, meal_allowance, position_allowance,
             bank_name, bank_account_masked, address, annual_leave_granted,
             employment_type, wage_type, work_location_id,
             nationality_type, nationality_code, country_name, gender, zip_code, account_holder, note
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10, $11,
             $12, $13, $14, $15, $16,
             $17, $18, $19,
             $20, $21, $22, $23,
             $24, $25, $26,
             $27, $28, $29, $30, $31, $32, $33
           )`,
          [
            companyId,
            employeeNo,
            loginId,
            defaultPwdHash,
            name,
            departmentId,
            positionName,
            positionName.includes("팀장") || positionName.includes("차장") ? "팀장" : "팀원",
            roleCode,
            employmentStatus,
            defaultScheduleId,
            email,
            phone,
            hireDate,
            resignDate,
            residentNoMasked,
            isPartTime ? 0 : 3000000,
            isPartTime ? 0 : 200000,
            0,
            bankName,
            bankAccountMasked,
            address,
            15.0,
            employmentType,
            wageType,
            workLocationId,
            nationalityType,
            nationalityCode,
            countryName,
            gender,
            zipCode,
            accountHolder,
            note,
          ]
        );
        insertedCount += 1;
      }
    }

    await client.query("COMMIT");
    return {
      insertedCount,
      updatedCount,
      createdDepartmentsCount,
      totalProcessed: insertedCount + updatedCount,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

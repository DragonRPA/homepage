import "server-only";
import { getErpPool } from "./supabaseErp";
import { hashPassword } from "./piiCrypto";
import {
  calculateStatutoryPayroll,
  getKstCurrentYm,
  getKstTodayYmd,
  renderContractTemplateBody,
} from "./hrStandaloneDomain";
import { OFFICIAL_HR_CONTRACT_TEMPLATES } from "./hrContractTemplates";

/**
 * /hr 독립형 인사·근태 웹앱 전용 PostgreSQL 스키마 및 시드 데이터 초기화 모듈
 * - 기존 erp_* 테이블과 물리적으로 100% 분리된 hr_sa_* 테이블군만 생성·사용한다.
 */

const globalForHrSchema = globalThis as unknown as {
  hrStandaloneSchemaPromise?: Promise<void>;
};

const STANDARD_CONTRACT_TEMPLATE = `표준 근로계약서

사용자 "(주)드래곤알피에이"(이하 "갑"이라 함)와 근로자 "{{성명}}"(사번: {{사번}}, 이하 "을"이라 함)은 다음과 같이 근로계약을 체결한다.

제1조 [소속 및 직급]
- 소속 부서: {{부서}}
- 직급: {{직급}}

제2조 [근로계약기간]
- 입사일: {{입사일}}
- 계약기간: {{계약시작일}} ~ {{계약종료일}}

제3조 [근로시간 및 휴게]
- 소정근로시간: {{소정근로시간}} (휴게시간 12:00 ~ 13:00, 1일 8시간 / 주 40시간 기준)

제4조 [임금]
- 월 기본급(세전): {{기본급}}원
- 임금 지급일: 매월 25일 근로자 명의 지정 계좌로 지급한다.

제5조 [연차유급휴가 및 성실의무]
- 연차유급휴가는 근로기준법에서 정하는 바에 따라 부여하며, 사내 인사·근태 시스템을 통해 신청·승인한다.

체결일자: {{작성일}}
사용자(갑): (주)드래곤알피에이 대표이사 이정용 (인)
근로자(을): {{성명}} (전자서명)`;

async function initSchemaAndSeedInternal(): Promise<void> {
  const pool = getErpPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await client.query(`
      CREATE TABLE IF NOT EXISTS hr_sa_companies (
        id SERIAL PRIMARY KEY,
        code VARCHAR(40) NOT NULL UNIQUE,
        name VARCHAR(120) NOT NULL,
        company_type VARCHAR(20) NOT NULL DEFAULT 'SUBSIDIARY',
        parent_company_id INTEGER REFERENCES hr_sa_companies(id) ON DELETE SET NULL,
        biz_reg_no VARCHAR(40) NOT NULL DEFAULT '',
        ceo_name VARCHAR(80) NOT NULL DEFAULT '',
        address VARCHAR(255) NOT NULL DEFAULT '',
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        sort_order INTEGER NOT NULL DEFAULT 10,
        ci_image_data_url TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE hr_sa_companies ADD COLUMN IF NOT EXISTS ci_image_data_url TEXT NOT NULL DEFAULT '';

      INSERT INTO hr_sa_companies (code, name, company_type, ceo_name, address, is_active, sort_order)
      SELECT v.code, v.name, v.company_type, v.ceo_name, v.address, v.is_active, v.sort_order
      FROM (VALUES
        ('ONEDATA', '(주)원데이타', 'HQ', '양종운', '서울특별시 강서구 공항대로 237, 216호', TRUE, 1),
        ('BAGELIST', '베이글리스트', 'SUBSIDIARY', '양종운', '서울특별시 강서구 마곡동로 55, 102호', TRUE, 2),
        ('LACROUTE', '라크루뜨 서울', 'SUBSIDIARY', '양종운', '서울특별시 강서구 공항대로 237, 111-112호', TRUE, 3)
      ) AS v(code, name, company_type, ceo_name, address, is_active, sort_order)
      WHERE NOT EXISTS (SELECT 1 FROM hr_sa_companies)
      ON CONFLICT (code) DO NOTHING;

      UPDATE hr_sa_companies
      SET parent_company_id = (SELECT id FROM hr_sa_companies WHERE code = 'ONEDATA' LIMIT 1)
      WHERE company_type = 'SUBSIDIARY' AND parent_company_id IS NULL;

      CREATE TABLE IF NOT EXISTS hr_sa_departments (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL UNIQUE,
        parent_id INTEGER REFERENCES hr_sa_departments(id) ON DELETE SET NULL,
        leader_employee_id INTEGER,
        sort_order INTEGER NOT NULL DEFAULT 10,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS hr_sa_work_schedules (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        schedule_type VARCHAR(30) NOT NULL DEFAULT 'FIXED',
        start_time VARCHAR(10) NOT NULL DEFAULT '09:00',
        end_time VARCHAR(10) NOT NULL DEFAULT '18:00',
        break_minutes INTEGER NOT NULL DEFAULT 60,
        work_days VARCHAR(40) NOT NULL DEFAULT '월,화,수,목,금',
        weekly_hours NUMERIC(5,1) NOT NULL DEFAULT 40.0,
        is_default BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS hr_sa_work_locations (
        id SERIAL PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        address VARCHAR(255) NOT NULL DEFAULT '',
        latitude DOUBLE PRECISION NOT NULL,
        longitude DOUBLE PRECISION NOT NULL,
        radius_meters INTEGER NOT NULL DEFAULT 30,
        allowed_ips TEXT NOT NULL DEFAULT '',
        wifi_ssids TEXT NOT NULL DEFAULT '',
        wifi_note VARCHAR(255) NOT NULL DEFAULT '',
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      UPDATE hr_sa_board_posts SET content = REPLACE(content, '허용 범위 외 ' || chr(53440) || chr(44033) || ' 시', '범위 밖에서 기록하면') WHERE content LIKE '%허용 범위 외 ' || chr(53440) || chr(44033) || '%';
      ALTER TABLE hr_sa_work_locations ADD COLUMN IF NOT EXISTS wifi_ssids TEXT NOT NULL DEFAULT '';
      ALTER TABLE hr_sa_work_locations ADD COLUMN IF NOT EXISTS wifi_note VARCHAR(255) NOT NULL DEFAULT '';
      ALTER TABLE hr_sa_work_locations ADD COLUMN IF NOT EXISTS open_time VARCHAR(10) NOT NULL DEFAULT '09:00';
      ALTER TABLE hr_sa_work_locations ADD COLUMN IF NOT EXISTS close_time VARCHAR(10) NOT NULL DEFAULT '18:00';
      ALTER TABLE hr_sa_work_locations ADD COLUMN IF NOT EXISTS default_break_minutes INTEGER NOT NULL DEFAULT 60;
      ALTER TABLE hr_sa_work_locations ADD COLUMN IF NOT EXISTS work_days VARCHAR(40) NOT NULL DEFAULT '월,화,수,목,금';
      UPDATE hr_sa_work_locations SET wifi_ssids = 'DragonRPA_HQ_5G,DragonRPA_HQ_2G', wifi_note = '본사 4층 메인 AP · 고정 공인IP 연동' WHERE name = '본사 사무실' AND wifi_ssids = '';
      UPDATE hr_sa_work_locations SET wifi_ssids = 'DragonRPA_Center_5G', wifi_note = '가산센터 정비동 무선공유기', open_time = '08:00', close_time = '17:00' WHERE name = '수도권 기술지원센터' AND (wifi_ssids = '' OR open_time = '09:00');
      UPDATE hr_sa_work_locations SET open_time = '08:00', close_time = '21:00', work_days = '월,화,수,목,금,토,일' WHERE name LIKE '%마곡본점%' AND open_time = '09:00';
      UPDATE hr_sa_work_locations SET open_time = '10:30', close_time = '20:00', work_days = '월,화,수,목,금,토,일' WHERE (name LIKE '%현대백화점%' OR name LIKE '%롯데백화점%' OR name LIKE '%신세계%') AND open_time = '09:00';
      UPDATE hr_sa_work_locations SET open_time = '10:30', close_time = '21:00', work_days = '월,화,수,목,금,토,일' WHERE name LIKE '%아울렛%' AND open_time = '09:00';

      CREATE TABLE IF NOT EXISTS hr_sa_employment_policies (
        id SERIAL PRIMARY KEY,
        employment_type VARCHAR(30) NOT NULL UNIQUE,
        name VARCHAR(80) NOT NULL,
        default_wage_type VARCHAR(30) NOT NULL DEFAULT 'MONTHLY',
        daily_minutes INTEGER NOT NULL DEFAULT 480,
        weekly_hours NUMERIC(5,1) NOT NULL DEFAULT 40.0,
        break_minutes INTEGER NOT NULL DEFAULT 60,
        overtime_multiplier NUMERIC(4,2) NOT NULL DEFAULT 1.50,
        night_multiplier NUMERIC(4,2) NOT NULL DEFAULT 0.50,
        holiday_multiplier NUMERIC(4,2) NOT NULL DEFAULT 1.50,
        weekly_holiday_pay_yn BOOLEAN NOT NULL DEFAULT TRUE,
        ot_approval_required BOOLEAN NOT NULL DEFAULT TRUE,
        note TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      INSERT INTO hr_sa_employment_policies (
        employment_type, name, default_wage_type, daily_minutes, weekly_hours, break_minutes,
        overtime_multiplier, night_multiplier, holiday_multiplier, weekly_holiday_pay_yn, ot_approval_required, note
      ) VALUES
        ('REGULAR', '정규직', 'MONTHLY', 480, 40.0, 60, 1.50, 0.50, 1.50, TRUE, TRUE, '주 40시간·일 8시간 표준 전일제'),
        ('CONTRACT', '계약직', 'MONTHLY', 480, 40.0, 60, 1.50, 0.50, 1.50, TRUE, TRUE, '기간제 근로계약 기준'),
        ('PART_TIME', '아르바이트', 'HOURLY', 300, 20.0, 30, 1.50, 0.50, 1.50, TRUE, TRUE, '시급제·주 15시간 이상 시 주휴수당 20% 가산'),
        ('SHORT_TIME', '단시간근로', 'MONTHLY', 360, 30.0, 30, 1.50, 0.50, 1.50, TRUE, TRUE, '육아기·단축근무 비례 적용 기준'),
        ('DAILY', '일용직', 'DAILY', 480, 40.0, 60, 1.50, 0.50, 1.50, FALSE, TRUE, '일당제·출근일수 기준 정산')
      ON CONFLICT (employment_type) DO NOTHING;

      ALTER TABLE hr_sa_departments ADD COLUMN IF NOT EXISTS work_location_id INTEGER;
      CREATE UNIQUE INDEX IF NOT EXISTS uq_hr_sa_dept_work_location ON hr_sa_departments(work_location_id) WHERE work_location_id IS NOT NULL;

      CREATE TABLE IF NOT EXISTS hr_sa_employees (
        id SERIAL PRIMARY KEY,
        employee_no VARCHAR(30) NOT NULL UNIQUE,
        login_id VARCHAR(60) NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        name VARCHAR(80) NOT NULL,
        department_id INTEGER REFERENCES hr_sa_departments(id) ON DELETE SET NULL,
        position_name VARCHAR(60) NOT NULL DEFAULT '사원',
        duty_name VARCHAR(60) NOT NULL DEFAULT '팀원',
        role_code VARCHAR(20) NOT NULL DEFAULT 'EMPLOYEE',
        employment_status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
        schedule_id INTEGER REFERENCES hr_sa_work_schedules(id) ON DELETE SET NULL,
        email VARCHAR(120) NOT NULL DEFAULT '',
        phone VARCHAR(40) NOT NULL DEFAULT '',
        office_ext VARCHAR(20) NOT NULL DEFAULT '',
        hire_date VARCHAR(10) NOT NULL DEFAULT '2025-01-02',
        resign_date VARCHAR(10) NOT NULL DEFAULT '',
        resident_no_masked VARCHAR(30) NOT NULL DEFAULT '900101-1******',
        base_salary BIGINT NOT NULL DEFAULT 3500000,
        meal_allowance BIGINT NOT NULL DEFAULT 200000,
        position_allowance BIGINT NOT NULL DEFAULT 0,
        bank_name VARCHAR(40) NOT NULL DEFAULT '기업은행',
        bank_account_masked VARCHAR(60) NOT NULL DEFAULT '010-******-01-011',
        emergency_contact VARCHAR(80) NOT NULL DEFAULT '',
        address VARCHAR(255) NOT NULL DEFAULT '',
        annual_leave_granted NUMERIC(5,1) NOT NULL DEFAULT 15.0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE hr_sa_departments ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES hr_sa_companies(id) ON DELETE SET NULL;
      ALTER TABLE hr_sa_departments ADD COLUMN IF NOT EXISTS attendance_mode VARCHAR(30) NOT NULL DEFAULT 'STANDARD';
      ALTER TABLE hr_sa_departments ADD COLUMN IF NOT EXISTS address VARCHAR(255) NOT NULL DEFAULT '';

      CREATE TABLE IF NOT EXISTS hr_sa_weekly_approvals (
        id SERIAL PRIMARY KEY,
        employee_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
        department_id INTEGER REFERENCES hr_sa_departments(id) ON DELETE SET NULL,
        week_start VARCHAR(10) NOT NULL,
        week_end VARCHAR(10) NOT NULL,
        work_days INTEGER NOT NULL DEFAULT 0,
        holiday_work_days INTEGER NOT NULL DEFAULT 0,
        total_work_minutes INTEGER NOT NULL DEFAULT 0,
        substitute_earned_days NUMERIC(4,1) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
        approved_by INTEGER REFERENCES hr_sa_employees(id) ON DELETE SET NULL,
        approved_by_name VARCHAR(80) NOT NULL DEFAULT '',
        approved_at TIMESTAMPTZ,
        note TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(employee_id, week_start)
      );
      CREATE INDEX IF NOT EXISTS idx_hr_sa_weekly_approvals_week ON hr_sa_weekly_approvals(week_start, department_id);
      ALTER TABLE hr_sa_departments ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
      ALTER TABLE hr_sa_departments ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
      ALTER TABLE hr_sa_departments ADD COLUMN IF NOT EXISTS radius_meters INTEGER NOT NULL DEFAULT 30;
      ALTER TABLE hr_sa_departments ADD COLUMN IF NOT EXISTS allowed_ips TEXT NOT NULL DEFAULT '';
      ALTER TABLE hr_sa_departments ADD COLUMN IF NOT EXISTS wifi_ssids TEXT NOT NULL DEFAULT '';
      ALTER TABLE hr_sa_work_locations ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES hr_sa_companies(id) ON DELETE SET NULL;
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES hr_sa_companies(id) ON DELETE SET NULL;
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS nationality_type VARCHAR(20) NOT NULL DEFAULT '내국인';
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS nationality_code VARCHAR(10) NOT NULL DEFAULT 'KR';
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS country_name VARCHAR(40) NOT NULL DEFAULT '대한민국';
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS gender VARCHAR(10) NOT NULL DEFAULT '';
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS zip_code VARCHAR(20) NOT NULL DEFAULT '';
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS account_holder VARCHAR(80) NOT NULL DEFAULT '';
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS note TEXT NOT NULL DEFAULT '';

      UPDATE hr_sa_work_locations
      SET company_id = (SELECT id FROM hr_sa_companies WHERE code = 'BAGELIST' LIMIT 1)
      WHERE company_id IS NULL AND (name LIKE '%베이글%' OR name LIKE '%판교%' OR name LIKE '%평촌%' OR name LIKE '%구리%' OR name LIKE '%압구정%' OR name LIKE '%무역센터%' OR name LIKE '%목동%' OR name LIKE '%타임스퀘어%' OR name LIKE '%중동%');

      UPDATE hr_sa_work_locations
      SET company_id = (SELECT id FROM hr_sa_companies WHERE code = 'LACROUTE' LIMIT 1)
      WHERE company_id IS NULL AND (name LIKE '%라크루뜨%' OR name LIKE '%김포%');

      UPDATE hr_sa_work_locations
      SET company_id = (SELECT id FROM hr_sa_companies WHERE code = 'ONEDATA' LIMIT 1)
      WHERE company_id IS NULL;

      UPDATE hr_sa_departments
      SET company_id = (SELECT id FROM hr_sa_companies WHERE code = 'ONEDATA' LIMIT 1)
      WHERE company_id IS NULL;

      UPDATE hr_sa_employees
      SET company_id = (SELECT id FROM hr_sa_companies WHERE code = 'ONEDATA' LIMIT 1)
      WHERE company_id IS NULL;

      CREATE TABLE IF NOT EXISTS hr_sa_permission_groups (
        id SERIAL PRIMARY KEY,
        code VARCHAR(40) NOT NULL UNIQUE,
        name VARCHAR(80) NOT NULL,
        description VARCHAR(255) NOT NULL DEFAULT '',
        is_system BOOLEAN NOT NULL DEFAULT FALSE,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        sort_order INTEGER NOT NULL DEFAULT 10,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS hr_sa_permission_group_menus (
        id SERIAL PRIMARY KEY,
        group_id INTEGER NOT NULL REFERENCES hr_sa_permission_groups(id) ON DELETE CASCADE,
        menu_key VARCHAR(40) NOT NULL,
        can_view BOOLEAN NOT NULL DEFAULT TRUE,
        can_edit BOOLEAN NOT NULL DEFAULT FALSE,
        UNIQUE(group_id, menu_key)
      );

      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS permission_group_id INTEGER REFERENCES hr_sa_permission_groups(id) ON DELETE SET NULL;

      INSERT INTO hr_sa_permission_groups (code, name, description, is_system, is_active, sort_order)
      VALUES
        ('SYS_ADMIN', '총괄관리자', 'PC·모바일 전 메뉴 및 권한관리 접근', TRUE, TRUE, 1),
        ('HR_MANAGER', '인사담당자', '근태·조직·계약·급여·근무지 전사 관리', TRUE, TRUE, 2),
        ('STORE_MANAGER', '지점·팀 관리자', '근태·결재·일정·소통 관리 (급여·권한 제외)', TRUE, TRUE, 3),
        ('GENERAL_EMP', '일반임직원', '모바일 출퇴근·신청·기록·소통·문서', TRUE, TRUE, 4)
      ON CONFLICT (code) DO NOTHING;

      INSERT INTO hr_sa_permission_group_menus (group_id, menu_key, can_view, can_edit)
      SELECT g.id, m.menu_key, m.can_view, m.can_edit
      FROM hr_sa_permission_groups g
      JOIN (VALUES
        ('SYS_ADMIN','REGULATION',TRUE,TRUE),('HR_MANAGER','REGULATION',TRUE,TRUE),('STORE_MANAGER','REGULATION',TRUE,FALSE),('GENERAL_EMP','REGULATION',TRUE,FALSE),
        ('SYS_ADMIN','ATTENDANCE_LEDGER',TRUE,TRUE),('SYS_ADMIN','SCHEDULE_LOCATION',TRUE,TRUE),('SYS_ADMIN','APPROVAL_INBOX',TRUE,TRUE),('SYS_ADMIN','ORG_DIRECTORY',TRUE,TRUE),('SYS_ADMIN','CONTRACT_CERT',TRUE,TRUE),('SYS_ADMIN','PAYROLL_SLIP',TRUE,TRUE),('SYS_ADMIN','NOTICE_BOARD_ROOM',TRUE,TRUE),('SYS_ADMIN','PERMISSION_ADMIN',TRUE,TRUE),
        ('SYS_ADMIN','MOBILE_PUNCH',TRUE,TRUE),('SYS_ADMIN','MOBILE_REQUEST',TRUE,TRUE),('SYS_ADMIN','MOBILE_RECORDS',TRUE,TRUE),('SYS_ADMIN','MOBILE_BOARD',TRUE,TRUE),('SYS_ADMIN','MOBILE_DOCS',TRUE,TRUE),('SYS_ADMIN','MOBILE_LOCATION',TRUE,TRUE),
        ('HR_MANAGER','ATTENDANCE_LEDGER',TRUE,TRUE),('HR_MANAGER','SCHEDULE_LOCATION',TRUE,TRUE),('HR_MANAGER','APPROVAL_INBOX',TRUE,TRUE),('HR_MANAGER','ORG_DIRECTORY',TRUE,TRUE),('HR_MANAGER','CONTRACT_CERT',TRUE,TRUE),('HR_MANAGER','PAYROLL_SLIP',TRUE,TRUE),('HR_MANAGER','NOTICE_BOARD_ROOM',TRUE,TRUE),('HR_MANAGER','PERMISSION_ADMIN',FALSE,FALSE),
        ('HR_MANAGER','MOBILE_PUNCH',TRUE,TRUE),('HR_MANAGER','MOBILE_REQUEST',TRUE,TRUE),('HR_MANAGER','MOBILE_RECORDS',TRUE,TRUE),('HR_MANAGER','MOBILE_BOARD',TRUE,TRUE),('HR_MANAGER','MOBILE_DOCS',TRUE,TRUE),('HR_MANAGER','MOBILE_LOCATION',TRUE,TRUE),
        ('STORE_MANAGER','ATTENDANCE_LEDGER',TRUE,TRUE),('STORE_MANAGER','SCHEDULE_LOCATION',TRUE,FALSE),('STORE_MANAGER','APPROVAL_INBOX',TRUE,TRUE),('STORE_MANAGER','ORG_DIRECTORY',TRUE,FALSE),('STORE_MANAGER','CONTRACT_CERT',FALSE,FALSE),('STORE_MANAGER','PAYROLL_SLIP',FALSE,FALSE),('STORE_MANAGER','NOTICE_BOARD_ROOM',TRUE,TRUE),('STORE_MANAGER','PERMISSION_ADMIN',FALSE,FALSE),
        ('STORE_MANAGER','MOBILE_PUNCH',TRUE,TRUE),('STORE_MANAGER','MOBILE_REQUEST',TRUE,TRUE),('STORE_MANAGER','MOBILE_RECORDS',TRUE,TRUE),('STORE_MANAGER','MOBILE_BOARD',TRUE,TRUE),('STORE_MANAGER','MOBILE_DOCS',TRUE,TRUE),('STORE_MANAGER','MOBILE_LOCATION',TRUE,TRUE),
        ('GENERAL_EMP','ATTENDANCE_LEDGER',TRUE,FALSE),('GENERAL_EMP','SCHEDULE_LOCATION',FALSE,FALSE),('GENERAL_EMP','APPROVAL_INBOX',TRUE,FALSE),('GENERAL_EMP','ORG_DIRECTORY',FALSE,FALSE),('GENERAL_EMP','CONTRACT_CERT',TRUE,FALSE),('GENERAL_EMP','PAYROLL_SLIP',FALSE,FALSE),('GENERAL_EMP','NOTICE_BOARD_ROOM',TRUE,FALSE),('GENERAL_EMP','PERMISSION_ADMIN',FALSE,FALSE),
        ('GENERAL_EMP','MOBILE_PUNCH',TRUE,TRUE),('GENERAL_EMP','MOBILE_REQUEST',TRUE,TRUE),('GENERAL_EMP','MOBILE_RECORDS',TRUE,TRUE),('GENERAL_EMP','MOBILE_BOARD',TRUE,TRUE),('GENERAL_EMP','MOBILE_DOCS',TRUE,TRUE),('GENERAL_EMP','MOBILE_LOCATION',FALSE,FALSE)
      ) AS m(g_code, menu_key, can_view, can_edit) ON g.code = m.g_code
      ON CONFLICT (group_id, menu_key) DO NOTHING;

      UPDATE hr_sa_employees
      SET permission_group_id = (SELECT id FROM hr_sa_permission_groups WHERE code = 'SYS_ADMIN' LIMIT 1)
      WHERE permission_group_id IS NULL AND role_code = 'ADMIN';

      UPDATE hr_sa_employees
      SET permission_group_id = (SELECT id FROM hr_sa_permission_groups WHERE code = 'STORE_MANAGER' LIMIT 1)
      WHERE permission_group_id IS NULL AND role_code = 'MANAGER';

      UPDATE hr_sa_employees
      SET permission_group_id = (SELECT id FROM hr_sa_permission_groups WHERE code = 'GENERAL_EMP' LIMIT 1)
      WHERE permission_group_id IS NULL;

      CREATE TABLE IF NOT EXISTS hr_sa_webauthn_credentials (
        id SERIAL PRIMARY KEY,
        employee_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
        credential_id TEXT NOT NULL UNIQUE,
        public_key TEXT NOT NULL,
        counter BIGINT NOT NULL DEFAULT 0,
        transports TEXT NOT NULL DEFAULT 'internal',
        device_label VARCHAR(120) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_used_at TIMESTAMPTZ
      );

      CREATE TABLE IF NOT EXISTS hr_sa_webauthn_challenges (
        id SERIAL PRIMARY KEY,
        employee_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
        challenge TEXT NOT NULL,
        purpose VARCHAR(20) NOT NULL DEFAULT 'AUTH',
        token VARCHAR(80) NOT NULL DEFAULT '',
        verified_at TIMESTAMPTZ,
        consumed_at TIMESTAMPTZ,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE hr_sa_employees
        ADD COLUMN IF NOT EXISTS registered_device_uid VARCHAR(80) NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS registered_device_label VARCHAR(120) NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS device_registered_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS work_location_ids TEXT NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
        ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;

      CREATE TABLE IF NOT EXISTS hr_sa_settings (
        setting_key VARCHAR(80) PRIMARY KEY,
        setting_value TEXT NOT NULL DEFAULT '',
        updated_by VARCHAR(80) NOT NULL DEFAULT '',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS hr_sa_leave_promotions (
        id SERIAL PRIMARY KEY,
        promo_year INTEGER NOT NULL,
        quarter INTEGER NOT NULL,
        employee_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
        granted_days NUMERIC(4,1) NOT NULL DEFAULT 0,
        used_days NUMERIC(4,1) NOT NULL DEFAULT 0,
        remaining_days NUMERIC(4,1) NOT NULL DEFAULT 0,
        plan_required BOOLEAN NOT NULL DEFAULT FALSE,
        notice_title VARCHAR(200) NOT NULL DEFAULT '',
        notice_body TEXT NOT NULL DEFAULT '',
        due_date VARCHAR(10) NOT NULL DEFAULT '',
        status VARCHAR(20) NOT NULL DEFAULT 'SENT',
        acknowledged_at TIMESTAMPTZ,
        plan_items_json TEXT NOT NULL DEFAULT '[]',
        planned_days NUMERIC(4,1) NOT NULL DEFAULT 0,
        plan_note TEXT NOT NULL DEFAULT '',
        plan_submitted_at TIMESTAMPTZ,
        review_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
        review_comment TEXT NOT NULL DEFAULT '',
        reviewed_by_name VARCHAR(80) NOT NULL DEFAULT '',
        reviewed_at TIMESTAMPTZ,
        sent_by_name VARCHAR(80) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(promo_year, quarter, employee_id)
      );

      ALTER TABLE hr_sa_leave_promotions
        ADD COLUMN IF NOT EXISTS review_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
        ADD COLUMN IF NOT EXISTS review_comment TEXT NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS reviewed_by_name VARCHAR(80) NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS display_start_date VARCHAR(10) NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS display_end_date VARCHAR(10) NOT NULL DEFAULT '';

      CREATE TABLE IF NOT EXISTS hr_sa_leave_reset_logs (
        id SERIAL PRIMARY KEY,
        employee_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
        target_year INTEGER NOT NULL,
        action_type VARCHAR(30) NOT NULL DEFAULT 'RESET',
        prev_granted_days NUMERIC(5,1) NOT NULL DEFAULT 0,
        new_granted_days NUMERIC(5,1) NOT NULL DEFAULT 0,
        cleared_used_days NUMERIC(5,1) NOT NULL DEFAULT 0,
        cleared_request_count INTEGER NOT NULL DEFAULT 0,
        reason TEXT NOT NULL DEFAULT '',
        actor_employee_id INTEGER REFERENCES hr_sa_employees(id) ON DELETE SET NULL,
        actor_name VARCHAR(80) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS hr_sa_personnel_movements (
        id SERIAL PRIMARY KEY,
        employee_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
        movement_type VARCHAR(20) NOT NULL,
        effective_date VARCHAR(10) NOT NULL,
        prev_company_id INTEGER REFERENCES hr_sa_companies(id) ON DELETE SET NULL,
        prev_company_name VARCHAR(120) NOT NULL DEFAULT '',
        new_company_id INTEGER REFERENCES hr_sa_companies(id) ON DELETE SET NULL,
        new_company_name VARCHAR(120) NOT NULL DEFAULT '',
        prev_department_id INTEGER REFERENCES hr_sa_departments(id) ON DELETE SET NULL,
        prev_department_name VARCHAR(120) NOT NULL DEFAULT '',
        new_department_id INTEGER REFERENCES hr_sa_departments(id) ON DELETE SET NULL,
        new_department_name VARCHAR(120) NOT NULL DEFAULT '',
        prev_position_name VARCHAR(60) NOT NULL DEFAULT '',
        new_position_name VARCHAR(60) NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '',
        actor_employee_id INTEGER REFERENCES hr_sa_employees(id) ON DELETE SET NULL,
        actor_name VARCHAR(80) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS hr_sa_device_change_logs (
        id SERIAL PRIMARY KEY,
        employee_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
        action_type VARCHAR(20) NOT NULL DEFAULT 'REGISTER',
        prev_device_uid VARCHAR(80) NOT NULL DEFAULT '',
        prev_device_label VARCHAR(120) NOT NULL DEFAULT '',
        new_device_uid VARCHAR(80) NOT NULL DEFAULT '',
        new_device_label VARCHAR(120) NOT NULL DEFAULT '',
        credential_id TEXT NOT NULL DEFAULT '',
        client_ip VARCHAR(80) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS hr_sa_punch_attempt_logs (
        id SERIAL PRIMARY KEY,
        employee_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
        punch_type VARCHAR(20) NOT NULL DEFAULT 'CLOCK_IN',
        block_reason VARCHAR(40) NOT NULL DEFAULT 'DEVICE_MISMATCH',
        registered_device_uid VARCHAR(80) NOT NULL DEFAULT '',
        attempted_device_uid VARCHAR(80) NOT NULL DEFAULT '',
        attempted_device_label VARCHAR(120) NOT NULL DEFAULT '',
        device_owner_employee_id INTEGER,
        device_owner_name VARCHAR(80) NOT NULL DEFAULT '',
        client_ip VARCHAR(80) NOT NULL DEFAULT '',
        lat DOUBLE PRECISION,
        lng DOUBLE PRECISION,
        detail_message TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS hr_sa_attendance_logs (
        id SERIAL PRIMARY KEY,
        employee_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
        work_date VARCHAR(10) NOT NULL,
        schedule_name VARCHAR(100) NOT NULL DEFAULT '기본 고정근무',
        scheduled_start VARCHAR(10) NOT NULL DEFAULT '09:00',
        scheduled_end VARCHAR(10) NOT NULL DEFAULT '18:00',
        clock_in_at TIMESTAMPTZ,
        early_leave_at TIMESTAMPTZ,
        clock_out_at TIMESTAMPTZ,
        last_punch_type VARCHAR(20),
        work_minutes INTEGER NOT NULL DEFAULT 0,
        overtime_minutes INTEGER NOT NULL DEFAULT 0,
        clock_in_lat DOUBLE PRECISION,
        clock_in_lng DOUBLE PRECISION,
        distance_meters INTEGER,
        client_ip VARCHAR(80) NOT NULL DEFAULT '',
        location_name VARCHAR(120) NOT NULL DEFAULT '',
        verify_status VARCHAR(25) NOT NULL DEFAULT 'VERIFIED',
        verify_method VARCHAR(30) NOT NULL DEFAULT 'WIFI_IP',
        out_of_range_reason TEXT NOT NULL DEFAULT '',
        early_leave_reason TEXT NOT NULL DEFAULT '',
        verified_by_name VARCHAR(80) NOT NULL DEFAULT '',
        verified_at TIMESTAMPTZ,
        note TEXT NOT NULL DEFAULT '',
        device_uid VARCHAR(80) NOT NULL DEFAULT '',
        device_label VARCHAR(120) NOT NULL DEFAULT '',
        device_match_status VARCHAR(30) NOT NULL DEFAULT 'UNREGISTERED',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(employee_id, work_date)
      );

      ALTER TABLE hr_sa_attendance_logs
        ADD COLUMN IF NOT EXISTS device_uid VARCHAR(80) NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS device_label VARCHAR(120) NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS device_match_status VARCHAR(30) NOT NULL DEFAULT 'UNREGISTERED';

      CREATE TABLE IF NOT EXISTS hr_sa_requests (
        id SERIAL PRIMARY KEY,
        employee_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
        category VARCHAR(20) NOT NULL DEFAULT 'ATTENDANCE',
        request_type VARCHAR(30) NOT NULL,
        title VARCHAR(200) NOT NULL,
        start_date VARCHAR(10) NOT NULL,
        end_date VARCHAR(10) NOT NULL,
        start_time VARCHAR(10) NOT NULL DEFAULT '',
        end_time VARCHAR(10) NOT NULL DEFAULT '',
        deduct_days NUMERIC(4,1) NOT NULL DEFAULT 0,
        hours NUMERIC(5,1) NOT NULL DEFAULT 0,
        reason TEXT NOT NULL DEFAULT '',
        attachment_name VARCHAR(200) NOT NULL DEFAULT '',
        status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
        approver_id INTEGER REFERENCES hr_sa_employees(id) ON DELETE SET NULL,
        approver_name VARCHAR(80) NOT NULL DEFAULT '',
        approver_comment TEXT NOT NULL DEFAULT '',
        decided_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS hr_sa_approval_line_templates (
        id SERIAL PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        scope_type VARCHAR(20) NOT NULL DEFAULT 'ALL',
        company_id INTEGER REFERENCES hr_sa_companies(id) ON DELETE SET NULL,
        department_id INTEGER REFERENCES hr_sa_departments(id) ON DELETE SET NULL,
        submitter_type VARCHAR(20) NOT NULL DEFAULT 'ANY',
        steps_json TEXT NOT NULL DEFAULT '[]',
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        sort_order INTEGER NOT NULL DEFAULT 10,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE hr_sa_requests
        ADD COLUMN IF NOT EXISTS approval_line_id INTEGER REFERENCES hr_sa_approval_line_templates(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS approval_line_name VARCHAR(120) NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS current_step INTEGER NOT NULL DEFAULT 1,
        ADD COLUMN IF NOT EXISTS total_steps INTEGER NOT NULL DEFAULT 1,
        ADD COLUMN IF NOT EXISTS approval_steps_json TEXT NOT NULL DEFAULT '[]';

      CREATE TABLE IF NOT EXISTS hr_sa_board_posts (
        id SERIAL PRIMARY KEY,
        board_category VARCHAR(20) NOT NULL DEFAULT 'NOTICE',
        board_name VARCHAR(80) NOT NULL DEFAULT '사내공지',
        title VARCHAR(200) NOT NULL,
        content TEXT NOT NULL,
        is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
        require_read_receipt BOOLEAN NOT NULL DEFAULT FALSE,
        attachment_name VARCHAR(200) NOT NULL DEFAULT '',
        author_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS hr_sa_board_reads (
        post_id INTEGER NOT NULL REFERENCES hr_sa_board_posts(id) ON DELETE CASCADE,
        employee_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
        read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (post_id, employee_id)
      );

      CREATE TABLE IF NOT EXISTS hr_sa_contract_templates (
        id SERIAL PRIMARY KEY,
        title VARCHAR(160) NOT NULL,
        contract_kind VARCHAR(60) NOT NULL DEFAULT '근로계약서',
        body_template TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS hr_sa_contracts (
        id SERIAL PRIMARY KEY,
        template_id INTEGER REFERENCES hr_sa_contract_templates(id) ON DELETE SET NULL,
        contract_kind VARCHAR(60) NOT NULL DEFAULT '근로계약서',
        title VARCHAR(200) NOT NULL,
        employee_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
        rendered_body TEXT NOT NULL,
        salary_amount BIGINT NOT NULL DEFAULT 0,
        contract_start_date VARCHAR(10) NOT NULL,
        contract_end_date VARCHAR(10) NOT NULL DEFAULT '기한의 정함 없음',
        status VARCHAR(20) NOT NULL DEFAULT 'SENT',
        sent_at TIMESTAMPTZ,
        signed_at TIMESTAMPTZ,
        signature_data_url TEXT NOT NULL DEFAULT '',
        signer_ip VARCHAR(80) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE hr_sa_contract_templates ADD COLUMN IF NOT EXISTS template_code VARCHAR(40) NOT NULL DEFAULT '';

      ALTER TABLE hr_sa_contracts ADD COLUMN IF NOT EXISTS signer_user_agent VARCHAR(255) NOT NULL DEFAULT '';
      ALTER TABLE hr_sa_contracts ADD COLUMN IF NOT EXISTS document_hash VARCHAR(64) NOT NULL DEFAULT '';
      ALTER TABLE hr_sa_contracts ADD COLUMN IF NOT EXISTS biometric_verified BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE hr_sa_contracts ADD COLUMN IF NOT EXISTS biometric_method VARCHAR(40) NOT NULL DEFAULT '';
      ALTER TABLE hr_sa_contracts ADD COLUMN IF NOT EXISTS biometric_device_label VARCHAR(120) NOT NULL DEFAULT '';
      ALTER TABLE hr_sa_contracts ADD COLUMN IF NOT EXISTS biometric_verified_at TIMESTAMPTZ;

      CREATE TABLE IF NOT EXISTS hr_sa_employee_documents (
        id SERIAL PRIMARY KEY,
        employee_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
        doc_type VARCHAR(30) NOT NULL,
        file_name VARCHAR(200) NOT NULL,
        mime_type VARCHAR(80) NOT NULL DEFAULT 'image/jpeg',
        file_size INTEGER NOT NULL DEFAULT 0,
        file_data_url TEXT NOT NULL,
        bank_name VARCHAR(60) NOT NULL DEFAULT '',
        account_number_masked VARCHAR(80) NOT NULL DEFAULT '',
        review_status VARCHAR(20) NOT NULL DEFAULT 'SUBMITTED',
        review_note VARCHAR(255) NOT NULL DEFAULT '',
        reviewed_by_name VARCHAR(80) NOT NULL DEFAULT '',
        reviewed_at TIMESTAMPTZ,
        uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(employee_id, doc_type)
      );
      CREATE INDEX IF NOT EXISTS idx_hr_sa_emp_docs_emp ON hr_sa_employee_documents(employee_id);

      CREATE TABLE IF NOT EXISTS hr_sa_regulations (
        id SERIAL PRIMARY KEY,
        company_id INTEGER REFERENCES hr_sa_companies(id) ON DELETE SET NULL,
        reg_code VARCHAR(60) NOT NULL UNIQUE,
        name VARCHAR(160) NOT NULL,
        category VARCHAR(40) NOT NULL DEFAULT '취업규칙',
        is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS hr_sa_regulation_versions (
        id SERIAL PRIMARY KEY,
        regulation_id INTEGER NOT NULL REFERENCES hr_sa_regulations(id) ON DELETE CASCADE,
        version_no INTEGER NOT NULL,
        status VARCHAR(12) NOT NULL DEFAULT 'DRAFT',
        effective_date VARCHAR(10) NOT NULL DEFAULT '',
        revision_note TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(80) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        published_at TIMESTAMPTZ,
        UNIQUE(regulation_id, version_no)
      );
      CREATE UNIQUE INDEX IF NOT EXISTS uq_hr_sa_reg_version_current ON hr_sa_regulation_versions(regulation_id) WHERE status = 'CURRENT';
      CREATE UNIQUE INDEX IF NOT EXISTS uq_hr_sa_reg_version_draft ON hr_sa_regulation_versions(regulation_id) WHERE status = 'DRAFT';

      CREATE TABLE IF NOT EXISTS hr_sa_regulation_clauses (
        id SERIAL PRIMARY KEY,
        version_id INTEGER NOT NULL REFERENCES hr_sa_regulation_versions(id) ON DELETE CASCADE,
        row_key VARCHAR(40) NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        chapter VARCHAR(160) NOT NULL DEFAULT '',
        article_no INTEGER NOT NULL DEFAULT 0,
        article_sub INTEGER NOT NULL DEFAULT 0,
        article_title VARCHAR(200) NOT NULL DEFAULT '',
        paragraph_no INTEGER NOT NULL DEFAULT 0,
        content TEXT NOT NULL DEFAULT '',
        effective_date VARCHAR(10) NOT NULL DEFAULT '',
        is_deleted BOOLEAN NOT NULL DEFAULT FALSE
      );
      CREATE INDEX IF NOT EXISTS idx_hr_sa_reg_clauses_ver ON hr_sa_regulation_clauses(version_id, sort_order);

      CREATE TABLE IF NOT EXISTS hr_sa_certificates (
        id SERIAL PRIMARY KEY,
        issue_no VARCHAR(40) NOT NULL UNIQUE,
        cert_type VARCHAR(30) NOT NULL DEFAULT 'CERT_EMPLOYMENT',
        employee_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
        purpose VARCHAR(120) NOT NULL DEFAULT '금융기관 제출용',
        submit_to VARCHAR(120) NOT NULL DEFAULT '제출처',
        issuer_name VARCHAR(80) NOT NULL DEFAULT '인사총무팀',
        issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS hr_sa_payrolls (
        id SERIAL PRIMARY KEY,
        year_month VARCHAR(7) NOT NULL,
        employee_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
        work_days INTEGER NOT NULL DEFAULT 21,
        overtime_hours NUMERIC(5,1) NOT NULL DEFAULT 0,
        unpaid_deduct_days NUMERIC(4,1) NOT NULL DEFAULT 0,
        base_pay BIGINT NOT NULL DEFAULT 0,
        overtime_pay BIGINT NOT NULL DEFAULT 0,
        meal_allowance BIGINT NOT NULL DEFAULT 0,
        other_allowance BIGINT NOT NULL DEFAULT 0,
        gross_pay BIGINT NOT NULL DEFAULT 0,
        national_pension BIGINT NOT NULL DEFAULT 0,
        health_insurance BIGINT NOT NULL DEFAULT 0,
        long_term_care BIGINT NOT NULL DEFAULT 0,
        employment_insurance BIGINT NOT NULL DEFAULT 0,
        income_tax BIGINT NOT NULL DEFAULT 0,
        local_income_tax BIGINT NOT NULL DEFAULT 0,
        other_deduction BIGINT NOT NULL DEFAULT 0,
        deduction_total BIGINT NOT NULL DEFAULT 0,
        net_pay BIGINT NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
        published_at TIMESTAMPTZ,
        note TEXT NOT NULL DEFAULT '',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(year_month, employee_id)
      );

      CREATE TABLE IF NOT EXISTS hr_sa_meeting_rooms (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        location VARCHAR(120) NOT NULL DEFAULT '본사 4층',
        capacity INTEGER NOT NULL DEFAULT 8,
        equipment VARCHAR(200) NOT NULL DEFAULT '모니터, 화상카메라, 화이트보드',
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS hr_sa_room_bookings (
        id SERIAL PRIMARY KEY,
        room_id INTEGER NOT NULL REFERENCES hr_sa_meeting_rooms(id) ON DELETE CASCADE,
        employee_id INTEGER NOT NULL REFERENCES hr_sa_employees(id) ON DELETE CASCADE,
        booking_date VARCHAR(10) NOT NULL,
        start_time VARCHAR(10) NOT NULL,
        end_time VARCHAR(10) NOT NULL,
        title VARCHAR(160) NOT NULL,
        attendee_count INTEGER NOT NULL DEFAULT 2,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_hr_sa_att_date ON hr_sa_attendance_logs(work_date);
      CREATE INDEX IF NOT EXISTS idx_hr_sa_att_emp ON hr_sa_attendance_logs(employee_id, work_date);
      CREATE INDEX IF NOT EXISTS idx_hr_sa_req_emp ON hr_sa_requests(employee_id, status);
      CREATE INDEX IF NOT EXISTS idx_hr_sa_board_cat ON hr_sa_board_posts(board_category, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_hr_sa_room_date ON hr_sa_room_bookings(room_id, booking_date);

      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS employment_type VARCHAR(30) NOT NULL DEFAULT 'REGULAR';
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS wage_type VARCHAR(30) NOT NULL DEFAULT 'MONTHLY';
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS work_location_id INTEGER REFERENCES hr_sa_work_locations(id) ON DELETE SET NULL;
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS hourly_wage BIGINT NOT NULL DEFAULT 0;
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS daily_wage BIGINT NOT NULL DEFAULT 0;
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS contract_start_time VARCHAR(10) NOT NULL DEFAULT '';
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS contract_end_time VARCHAR(10) NOT NULL DEFAULT '';
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS contract_break_minutes INTEGER;
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS contract_daily_minutes INTEGER;
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS contract_weekly_hours NUMERIC(5,1);
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS fixed_ot_hours NUMERIC(5,1) NOT NULL DEFAULT 0;
      ALTER TABLE hr_sa_employees ADD COLUMN IF NOT EXISTS ot_approval_required BOOLEAN NOT NULL DEFAULT TRUE;

      ALTER TABLE hr_sa_attendance_logs ADD COLUMN IF NOT EXISTS scheduled_minutes INTEGER NOT NULL DEFAULT 480;
      ALTER TABLE hr_sa_attendance_logs ADD COLUMN IF NOT EXISTS rule_source VARCHAR(30) NOT NULL DEFAULT 'SCHEDULE';
      ALTER TABLE hr_sa_attendance_logs ADD COLUMN IF NOT EXISTS night_minutes INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE hr_sa_attendance_logs ADD COLUMN IF NOT EXISTS is_holiday_work BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE hr_sa_attendance_logs ADD COLUMN IF NOT EXISTS overtime_status VARCHAR(20) NOT NULL DEFAULT 'NONE';
      ALTER TABLE hr_sa_attendance_logs ADD COLUMN IF NOT EXISTS approved_overtime_minutes INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE hr_sa_attendance_logs ADD COLUMN IF NOT EXISTS approved_night_minutes INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE hr_sa_attendance_logs ADD COLUMN IF NOT EXISTS overtime_decided_by VARCHAR(80) NOT NULL DEFAULT '';
      ALTER TABLE hr_sa_attendance_logs ADD COLUMN IF NOT EXISTS overtime_decided_at TIMESTAMPTZ;
      ALTER TABLE hr_sa_attendance_logs ADD COLUMN IF NOT EXISTS overtime_decision_note TEXT NOT NULL DEFAULT '';
      UPDATE hr_sa_attendance_logs
      SET overtime_status = 'PENDING'
      WHERE overtime_status = 'NONE' AND (overtime_minutes > 0 OR night_minutes > 0 OR is_holiday_work = TRUE);

      ALTER TABLE hr_sa_payrolls ADD COLUMN IF NOT EXISTS night_hours NUMERIC(5,1) NOT NULL DEFAULT 0;
      ALTER TABLE hr_sa_payrolls ADD COLUMN IF NOT EXISTS pending_overtime_hours NUMERIC(5,1) NOT NULL DEFAULT 0;
      ALTER TABLE hr_sa_payrolls ADD COLUMN IF NOT EXISTS fixed_ot_hours NUMERIC(5,1) NOT NULL DEFAULT 0;
    `);

    // 멱등 시드 점검: 임직원 0명일 때만 초기 독립 테스트 시드 주입
    const countRes = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM hr_sa_employees`
    );
    const empCount = Number(countRes.rows[0]?.cnt || "0");

    if (empCount === 0) {
      // 1. 부서 트리
      const rootRes = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_departments (name, code, parent_id, sort_order)
         VALUES ('경영총괄본부', 'HQ', NULL, 1) RETURNING id`
      );
      const hqId = rootRes.rows[0].id;

      const deptHr = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_departments (name, code, parent_id, sort_order)
         VALUES ('인사총무팀', 'HR_GA', $1, 10) RETURNING id`,
        [hqId]
      );
      const deptDev = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_departments (name, code, parent_id, sort_order)
         VALUES ('기술개발팀', 'RND_DEV', $1, 20) RETURNING id`,
        [hqId]
      );
      const deptOps = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_departments (name, code, parent_id, sort_order)
         VALUES ('현장운영팀', 'FIELD_OPS', $1, 30) RETURNING id`,
        [hqId]
      );
      const deptSales = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_departments (name, code, parent_id, sort_order)
         VALUES ('기업영업팀', 'B2B_SALES', $1, 40) RETURNING id`,
        [hqId]
      );

      // 2. 근무 스케줄 3종
      const schFixed = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_work_schedules (name, schedule_type, start_time, end_time, break_minutes, work_days, weekly_hours, is_default)
         VALUES ('표준 고정근무 (09:00~18:00)', 'FIXED', '09:00', '18:00', 60, '월,화,수,목,금', 40.0, TRUE) RETURNING id`
      );
      const schEarly = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_work_schedules (name, schedule_type, start_time, end_time, break_minutes, work_days, weekly_hours, is_default)
         VALUES ('시차출퇴근 A형 (08:00~17:00)', 'STAGGERED', '08:00', '17:00', 60, '월,화,수,목,금', 40.0, FALSE) RETURNING id`
      );
      const schFlex = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_work_schedules (name, schedule_type, start_time, end_time, break_minutes, work_days, weekly_hours, is_default)
         VALUES ('시차출퇴근 B형 (10:00~19:00)', 'FLEXIBLE', '10:00', '19:00', 60, '월,화,수,목,금', 40.0, FALSE) RETURNING id`
      );

      // 3. 출퇴근 허용 근무지 (기본 본사·센터 + 베이글리스트 전국 주요 사업장 9개소)
      await client.query(
        `INSERT INTO hr_sa_work_locations (name, address, latitude, longitude, radius_meters, allowed_ips, wifi_ssids, wifi_note, is_active)
         VALUES
           ('본사 사무실', '경기도 안양시 동안구 시민대로 248번길 25', 37.3943, 126.9568, 300, '127.0.0.1,211.234.110.*', 'DragonRPA_HQ_5G,DragonRPA_HQ_2G', '본사 4층 메인 AP · 고정 공인IP 연동', TRUE),
           ('수도권 기술지원센터', '서울특별시 금천구 가산디지털1로 168', 37.4795, 126.8826, 350, '121.162.45.*', 'DragonRPA_Center_5G', '가산센터 정비동 무선공유기', TRUE),
           ('베이글리스트 마곡본점', '서울특별시 강서구 마곡동로 55, 마커스빌딩 102호', 37.560178, 126.833109, 150, '', '', '단독 본점 매장', TRUE),
           ('베이글리스트 현대백화점 압구정본점', '서울특별시 강남구 압구정로 165, B1층', 37.527393, 127.027507, 200, '', '', '현대백화점 압구정본점 B1 식품관', TRUE),
           ('베이글리스트 현대백화점 무역센터점', '서울특별시 강남구 테헤란로 517, B1층', 37.508608, 127.059745, 200, '', '', '현대백화점 무역센터점 B1 식품관', TRUE),
           ('베이글리스트 현대백화점 목동점', '서울특별시 양천구 목동동로 257, B2층', 37.526520, 126.875248, 200, '', '', '현대백화점 목동점 B2 식품관', TRUE),
           ('베이글리스트 신세계 타임스퀘어점', '서울특별시 영등포구 영중로 9, 패션관 B1층', 37.516991, 126.904291, 250, '', '', '신세계백화점 타임스퀘어점 패션관 B1', TRUE),
           ('베이글리스트 현대백화점 판교점', '경기도 성남시 분당구 판교역로146번길 20, B1층', 37.392786, 127.112152, 250, '', '', '현대백화점 판교점 B1 식품관', TRUE),
           ('베이글리스트 현대백화점 중동점', '경기도 부천시 원미구 길주로 180, B1층', 37.504422, 126.762125, 200, '', '', '현대백화점 중동점 B1 식품관', TRUE),
           ('베이글리스트 롯데백화점 평촌점', '경기도 안양시 동안구 시민대로 180, B1층', 37.390059, 126.950299, 200, '', '', '롯데백화점 평촌점 B1 식품관', TRUE),
           ('베이글리스트 현대아울렛 송도점', '인천광역시 연수구 송도국제대로 123, B1층', 37.381498, 126.657522, 250, '', '', '현대프리미엄아울렛 송도점 B1', TRUE)`
      );

      // 4. 독립 테스트 임직원 5명
      const defaultPwd = hashPassword("hr1234!");
      const empAdmin = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_employees
           (employee_no, login_id, password_hash, name, department_id, position_name, duty_name, role_code, employment_status, schedule_id, email, phone, office_ext, hire_date, resident_no_masked, base_salary, meal_allowance, position_allowance, bank_name, bank_account_masked, emergency_contact, address, annual_leave_granted)
         VALUES
           ('HR-2024-001', 'hradmin', $1, '이정용', $2, '대표이사', '본부장', 'ADMIN', 'ACTIVE', $3, 'ceo@dragonrpa.co.kr', '010-9001-1001', '101', '2023-03-02', '780512-1******', 7500000, 200000, 500000, '기업은행', '010-******-01-001', '010-9001-1002', '경기도 안양시 동안구', 20.0)
         RETURNING id`,
        [defaultPwd, hqId, schFixed.rows[0].id]
      );
      const empMgr = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_employees
           (employee_no, login_id, password_hash, name, department_id, position_name, duty_name, role_code, employment_status, schedule_id, email, phone, office_ext, hire_date, resident_no_masked, base_salary, meal_allowance, position_allowance, bank_name, bank_account_masked, emergency_contact, address, annual_leave_granted)
         VALUES
           ('HR-2024-002', 'hrmanager', $1, '박서연', $2, '차장', '팀장', 'MANAGER', 'ACTIVE', $3, 'hr.park@dragonrpa.co.kr', '010-3245-2002', '201', '2024-01-02', '870821-2******', 4800000, 200000, 300000, '국민은행', '110-******-22-109', '010-3245-2099', '서울특별시 동작구', 16.0)
         RETURNING id`,
        [defaultPwd, deptHr.rows[0].id, schFixed.rows[0].id]
      );
      const emp1 = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_employees
           (employee_no, login_id, password_hash, name, department_id, position_name, duty_name, role_code, employment_status, schedule_id, email, phone, office_ext, hire_date, resident_no_masked, base_salary, meal_allowance, position_allowance, bank_name, bank_account_masked, emergency_contact, address, annual_leave_granted)
         VALUES
           ('HR-2025-003', 'emp01', $1, '김민준', $2, '선임연구원', '팀원', 'EMPLOYEE', 'ACTIVE', $3, 'mj.kim@dragonrpa.co.kr', '010-5512-3003', '301', '2025-01-06', '930415-1******', 4200000, 200000, 150000, '신한은행', '110-******-88-304', '010-5512-3099', '경기도 성남시 분당구', 15.0)
         RETURNING id`,
        [defaultPwd, deptDev.rows[0].id, schFlex.rows[0].id]
      );
      const emp2 = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_employees
           (employee_no, login_id, password_hash, name, department_id, position_name, duty_name, role_code, employment_status, schedule_id, email, phone, office_ext, hire_date, resident_no_masked, base_salary, meal_allowance, position_allowance, bank_name, bank_account_masked, emergency_contact, address, annual_leave_granted)
         VALUES
           ('HR-2025-004', 'emp02', $1, '정하윤', $2, '대리', '팀원', 'EMPLOYEE', 'ACTIVE', $3, 'hy.jung@dragonrpa.co.kr', '010-7741-4004', '401', '2025-03-04', '951103-2******', 3600000, 200000, 100000, '우리은행', '1002-****-***-404', '010-7741-4099', '경기도 군포시 산본동', 15.0)
         RETURNING id`,
        [defaultPwd, deptOps.rows[0].id, schEarly.rows[0].id]
      );
      const emp3 = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_employees
           (employee_no, login_id, password_hash, name, department_id, position_name, duty_name, role_code, employment_status, schedule_id, email, phone, office_ext, hire_date, resident_no_masked, base_salary, meal_allowance, position_allowance, bank_name, bank_account_masked, emergency_contact, address, annual_leave_granted)
         VALUES
           ('HR-2026-005', 'emp03', $1, '최도현', $2, '사원', '팀원', 'EMPLOYEE', 'ACTIVE', $3, 'dh.choi@dragonrpa.co.kr', '010-6320-5005', '501', '2026-02-02', '980719-1******', 3200000, 200000, 0, '기업은행', '010-******-04-505', '010-6320-5099', '서울특별시 관악구', 11.0)
         RETURNING id`,
        [defaultPwd, deptSales.rows[0].id, schFixed.rows[0].id]
      );

      // 부서장 연결
      await client.query(`UPDATE hr_sa_departments SET leader_employee_id = $1 WHERE id = $2`, [empAdmin.rows[0].id, hqId]);
      await client.query(`UPDATE hr_sa_departments SET leader_employee_id = $1 WHERE id = $2`, [empMgr.rows[0].id, deptHr.rows[0].id]);
      await client.query(`UPDATE hr_sa_departments SET leader_employee_id = $1 WHERE id = $2`, [emp1.rows[0].id, deptDev.rows[0].id]);

      const todayYmd = getKstTodayYmd();
      const currentYm = getKstCurrentYm();
      const prevDateObj = new Date(`${todayYmd}T00:00:00Z`);
      prevDateObj.setUTCDate(prevDateObj.getUTCDate() - 1);
      const prevYmd = prevDateObj.toISOString().slice(0, 10);

      // 5. 출퇴근 샘플 기록 (전일 정상 완료 + 조퇴 1건 + 범위 외 확인필요 1건 + 금일 출근중 2건)
      await client.query(
        `INSERT INTO hr_sa_attendance_logs
           (employee_id, work_date, schedule_name, scheduled_start, scheduled_end, clock_in_at, early_leave_at, clock_out_at, last_punch_type, work_minutes, overtime_minutes, clock_in_lat, clock_in_lng, distance_meters, client_ip, location_name, verify_status, verify_method, out_of_range_reason, early_leave_reason)
         VALUES
           ($1, $5, '시차출퇴근 B형 (10:00~19:00)', '10:00', '19:00', $7::timestamptz, NULL, $8::timestamptz, 'CLOCK_OUT', 521, 41, 37.3944, 126.9569, 18, '211.234.110.12', '본사 사무실', 'VERIFIED', 'GPS_AND_IP', '', ''),
           ($2, $5, '시차출퇴근 A형 (08:00~17:00)', '08:00', '17:00', $9::timestamptz, $10::timestamptz, $10::timestamptz, 'EARLY_LEAVE', 375, 0, 37.4796, 126.8827, 25, '121.162.45.20', '수도권 기술지원센터', 'VERIFIED', 'GPS_AND_IP', '', '치과 진료 예약으로 인한 조퇴'),
           ($3, $5, '표준 고정근무 (09:00~18:00)', '09:00', '18:00', $11::timestamptz, NULL, $12::timestamptz, 'CLOCK_OUT', 490, 10, 37.5012, 127.0396, 14200, '223.38.44.19', '본사 사무실', 'VERIFY_REQUIRED', 'OUT_OF_RANGE', '역삼 고객사 조기 미팅 현장 직출', ''),
           ($4, $6, '표준 고정근무 (09:00~18:00)', '09:00', '18:00', $13::timestamptz, NULL, NULL, 'CLOCK_IN', 0, 0, 37.3943, 126.9568, 12, '211.234.110.10', '본사 사무실', 'VERIFIED', 'GPS_AND_IP', '', ''),
           ($2, $6, '시차출퇴근 A형 (08:00~17:00)', '08:00', '17:00', $14::timestamptz, NULL, NULL, 'CLOCK_IN', 0, 0, 37.3945, 126.9570, 29, '211.234.110.18', '본사 사무실', 'VERIFIED', 'GPS_AND_IP', '', '')`,
        [
          emp1.rows[0].id,
          emp2.rows[0].id,
          emp3.rows[0].id,
          empMgr.rows[0].id,
          prevYmd,
          todayYmd,
          `${prevYmd}T09:54:00+09:00`,
          `${prevYmd}T19:35:00+09:00`,
          `${prevYmd}T07:55:00+09:00`,
          `${prevYmd}T15:10:00+09:00`,
          `${prevYmd}T09:02:00+09:00`,
          `${prevYmd}T18:12:00+09:00`,
          `${todayYmd}T08:49:00+09:00`,
          `${todayYmd}T07:52:00+09:00`,
        ]
      );

      // 6. 근태·일반 전자결재 신청 시드 (승인 2건, 대기 3건)
      await client.query(
        `INSERT INTO hr_sa_requests
           (employee_id, category, request_type, title, start_date, end_date, start_time, end_time, deduct_days, hours, reason, status, approver_id, approver_name, approver_comment, decided_at)
         VALUES
           ($1, 'ATTENDANCE', 'ANNUAL', '연차 신청 (개인 사유)', $5, $5, '09:00', '18:00', 1.0, 8.0, '가족 행사 참석', 'APPROVED', $4, '박서연', '승인 완료', NOW() - INTERVAL '2 days'),
           ($2, 'ATTENDANCE', 'EARLY_LEAVE_REQ', '조퇴신청 (병원 진료)', $5, $5, '15:00', '17:00', 0.0, 2.0, '치과 치료 예약', 'APPROVED', $4, '박서연', '일정 확인 승인', NOW() - INTERVAL '1 day'),
           ($1, 'ATTENDANCE', 'REMOTE_WORK', '재택근무 신청 (서버 배포 모니터링)', $6, $6, '10:00', '19:00', 0.0, 8.0, '신규 버전 배포 집중 점검', 'PENDING', NULL, '', '', NULL),
           ($3, 'ATTENDANCE', 'FIELD_WORK', '외근 신청 (고객사 기술 미팅)', $6, $6, '13:00', '18:00', 0.0, 5.0, '수원 고객사 도입 실사 방문', 'PENDING', NULL, '', '', NULL),
           ($2, 'GENERAL', 'GENERAL_DOC', '현장 안전보호구 신규 구매 품의', $6, $6, '', '', 0.0, 0.0, '현장운영팀 안전화·절연장갑 5세트 교체 품의 (예산 380,000원)', 'PENDING', NULL, '', '', NULL)`,
        [
          emp1.rows[0].id,
          emp2.rows[0].id,
          emp3.rows[0].id,
          empMgr.rows[0].id,
          prevYmd,
          todayYmd,
        ]
      );

      // 7. 독립 사내공지 및 사내게시판 시드
      const post1 = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_board_posts
           (board_category, board_name, title, content, is_pinned, require_read_receipt, author_id)
         VALUES
           ('NOTICE', '사내공지', '[필독] 모바일 웹앱(/hr) 출퇴근 및 근태신청 운영 안내', '전 임직원은 모바일 기기에서 www.dragonrpa.co.kr/hr 접속 후 홈화면에 웹앱을 추가하여 출근·퇴근·조퇴 기록 및 연차·외근·재택 신청을 진행해 주시기 바랍니다.\n\n1. 근무지 GPS 반경(300m) 또는 사내 WiFi 공인 IP에서 자동 정상인증 처리됩니다.\n2. 현장 직출 등 범위 밖에서 기록하면 사유를 입력해야 하며 확인필요로 표시됩니다.', TRUE, TRUE, $1)
         RETURNING id`,
        [empMgr.rows[0].id]
      );
      await client.query(
        `INSERT INTO hr_sa_board_posts
           (board_category, board_name, title, content, is_pinned, require_read_receipt, author_id)
         VALUES
           ('NOTICE', '사내공지', '연말 연차 사용 계획 제출 및 정산 일정 공지', '잔여 연차 현황을 근태신청 탭에서 확인하시고 월말 전까지 사용 일정을 상신해 주시기 바랍니다.', TRUE, TRUE, $1),
           ('FREE', '자유게시판', '사내 회의실 화상장비 업그레이드 완료 공유', '본사 4층 대회의실에 4K 광각 화상카메라와 스피커폰 설치가 완료되었습니다. 회의실예약 메뉴에서 시간대 예약 후 이용해 주세요.', FALSE, FALSE, $2),
           ('DEPT', '부서게시판', '기술개발팀 코드 리뷰 및 배포 점검 시간 안내', '매주 화·목 14:00~15:00 소회의실 A에서 정기 코드 리뷰를 진행합니다.', FALSE, FALSE, $2)`,
        [empMgr.rows[0].id, emp1.rows[0].id]
      );
      await client.query(
        `INSERT INTO hr_sa_board_reads (post_id, employee_id) VALUES ($1, $2), ($1, $3) ON CONFLICT DO NOTHING`,
        [post1.rows[0].id, empAdmin.rows[0].id, empMgr.rows[0].id]
      );

      // 8. 근로계약서 양식 및 서명대기 문서 시드
      const tplRes = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_contract_templates (title, contract_kind, body_template)
         VALUES ('표준 정규직 근로계약서 양식', '근로계약서', $1) RETURNING id`,
        [STANDARD_CONTRACT_TEMPLATE]
      );
      const tplId = tplRes.rows[0].id;

      const bodyEmp1 = renderContractTemplateBody(STANDARD_CONTRACT_TEMPLATE, {
        성명: "김민준",
        사번: "HR-2025-003",
        부서: "기술개발팀",
        직급: "선임연구원",
        입사일: "2025-01-06",
        계약시작일: `${todayYmd.slice(0, 4)}-01-01`,
        계약종료일: "기한의 정함 없음",
        기본급: (4200000).toLocaleString("ko-KR"),
        소정근로시간: "10:00 ~ 19:00",
        작성일: todayYmd,
      });
      const bodyEmp3 = renderContractTemplateBody(STANDARD_CONTRACT_TEMPLATE, {
        성명: "최도현",
        사번: "HR-2026-005",
        부서: "기업영업팀",
        직급: "사원",
        입사일: "2026-02-02",
        계약시작일: "2026-02-02",
        계약종료일: "기한의 정함 없음",
        기본급: (3200000).toLocaleString("ko-KR"),
        소정근로시간: "09:00 ~ 18:00",
        작성일: todayYmd,
      });

      await client.query(
        `INSERT INTO hr_sa_contracts
           (template_id, contract_kind, title, employee_id, rendered_body, salary_amount, contract_start_date, contract_end_date, status, sent_at)
         VALUES
           ($1, '근로계약서', '연봉 및 근로계약 갱신 계약서 (김민준)', $2, $3, 4200000, $6, '기한의 정함 없음', 'SENT', NOW() - INTERVAL '1 day'),
           ($1, '근로계약서', '신규 입사 근로계약서 (최도현)', $4, $5, 3200000, '2026-02-02', '기한의 정함 없음', 'SENT', NOW() - INTERVAL '1 day')`,
        [tplId, emp1.rows[0].id, bodyEmp1, emp3.rows[0].id, bodyEmp3, `${todayYmd.slice(0, 4)}-01-01`]
      );

      // 9. 증명서 발급 시드 1건
      await client.query(
        `INSERT INTO hr_sa_certificates (issue_no, cert_type, employee_id, purpose, submit_to, issuer_name)
         VALUES ($1, 'CERT_EMPLOYMENT', $2, '주택자금 대출 심사 제출용', '기업은행 안양지점', '인사총무팀')`,
        [`CERT-${todayYmd.replace(/-/g, "")}-001`, emp1.rows[0].id]
      );

      // 10. 회의실 및 금일 예약 시드
      const roomA = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_meeting_rooms (name, location, capacity, equipment, is_active)
         VALUES ('대회의실 (비전홀)', '본사 4층 중앙', 14, '4K 화상회의 시스템, 85인치 모니터, 전자칠판', TRUE) RETURNING id`
      );
      const roomB = await client.query<{ id: number }>(
        `INSERT INTO hr_sa_meeting_rooms (name, location, capacity, equipment, is_active)
         VALUES ('소회의실 A', '본사 4층 동측', 6, '55인치 모니터, 화이트보드', TRUE) RETURNING id`
      );
      await client.query(
        `INSERT INTO hr_sa_meeting_rooms (name, location, capacity, equipment, is_active)
         VALUES ('포커스룸 B', '본사 4층 서측', 4, '듀얼 모니터, 방음 부스', TRUE)`
      );

      await client.query(
        `INSERT INTO hr_sa_room_bookings (room_id, employee_id, booking_date, start_time, end_time, title, attendee_count)
         VALUES
           ($1, $3, $5, '10:00', '11:30', '주간 전사 운영 점검 회의', 8),
           ($2, $4, $5, '14:00', '15:00', '모바일 HR 웹앱 배포 점검', 4)`,
        [roomA.rows[0].id, roomB.rows[0].id, empMgr.rows[0].id, emp1.rows[0].id, todayYmd]
      );

      // 11. 당월 급여정산 초안 시드
      const seedEmps = [
        { id: empAdmin.rows[0].id, base: 7500000, meal: 200000, pos: 500000, ot: 0 },
        { id: empMgr.rows[0].id, base: 4800000, meal: 200000, pos: 300000, ot: 4 },
        { id: emp1.rows[0].id, base: 4200000, meal: 200000, pos: 150000, ot: 6.5 },
        { id: emp2.rows[0].id, base: 3600000, meal: 200000, pos: 100000, ot: 2 },
        { id: emp3.rows[0].id, base: 3200000, meal: 200000, pos: 0, ot: 1.5 },
      ];
      for (const se of seedEmps) {
        const calc = calculateStatutoryPayroll({
          baseSalary: se.base,
          mealAllowance: se.meal,
          positionAllowance: se.pos,
          overtimeHours: se.ot,
          unpaidDeductDays: 0,
        });
        await client.query(
          `INSERT INTO hr_sa_payrolls
             (year_month, employee_id, work_days, overtime_hours, unpaid_deduct_days, base_pay, overtime_pay, meal_allowance, other_allowance, gross_pay, national_pension, health_insurance, long_term_care, employment_insurance, income_tax, local_income_tax, other_deduction, deduction_total, net_pay, status, published_at)
           VALUES
             ($1, $2, 21, $3, 0, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'PUBLISHED', NOW())`,
          [
            currentYm,
            se.id,
            se.ot,
            calc.basePay,
            calc.overtimePay,
            calc.mealAllowance,
            calc.otherAllowance,
            calc.grossPay,
            calc.nationalPension,
            calc.healthInsurance,
            calc.longTermCare,
            calc.employmentInsurance,
            calc.incomeTax,
            calc.localIncomeTax,
            calc.otherDeduction,
            calc.deductionTotal,
            calc.netPay,
          ]
        );
      }
    }

    // 공식 근로계약서 5종 + 비밀유지서약서(NDA) 1종 멱등 동기화
    for (const tpl of OFFICIAL_HR_CONTRACT_TEMPLATES) {
      const exists = await client.query<{ id: number }>(
        `SELECT id FROM hr_sa_contract_templates WHERE template_code = $1 LIMIT 1`,
        [tpl.templateCode]
      );
      if (exists.rows.length === 0) {
        await client.query(
          `INSERT INTO hr_sa_contract_templates (template_code, title, contract_kind, body_template)
           VALUES ($1, $2, $3, $4)`,
          [tpl.templateCode, tpl.title, tpl.contractKind, tpl.bodyTemplate]
        );
      }
    }

    // 사업장(근무지) 목록을 조직 트리에 연동 (멱등)
    await syncWorkLocationDepartments(client);

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

interface HrSqlRunner {
  query(
    text: string,
    params?: unknown[]
  ): Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }>;
}

export const HR_WORKPLACE_ROOT_CODE = "WORKPLACES";

/**
 * 근무지(hr_sa_work_locations) 전체를 조직(hr_sa_departments)의 '사업장' 상위 부서 하위에 1:1 연동한다.
 * - 연동 키: hr_sa_departments.work_location_id
 * - renameLinked=true이면 이미 연동된 부서명을 근무지 명칭으로 갱신한다.
 */
export async function syncWorkLocationDepartments(
  runner: HrSqlRunner,
  opts?: { renameLinked?: boolean }
): Promise<void> {
  // 0명 배속 사업장 자동 미러 부서(WORKPLACES / LOC-*) 생성을 중단하고,
  // 기존 연동 부서가 있는 경우에만 명칭 동기화를 수행한다.
  if (!opts?.renameLinked) return;
  const locRes = await runner.query(
    `SELECT id, name FROM hr_sa_work_locations ORDER BY id ASC`
  );
  for (const loc of locRes.rows) {
    await runner.query(
      `UPDATE hr_sa_departments SET name = $2 WHERE work_location_id = $1`,
      [Number(loc.id), String(loc.name)]
    );
  }
}

export async function ensureHrStandaloneSchema(): Promise<void> {
  if (!globalForHrSchema.hrStandaloneSchemaPromise) {
    globalForHrSchema.hrStandaloneSchemaPromise = initSchemaAndSeedInternal().catch(
      (err) => {
        globalForHrSchema.hrStandaloneSchemaPromise = undefined;
        throw err;
      }
    );
  }
  return globalForHrSchema.hrStandaloneSchemaPromise;
}

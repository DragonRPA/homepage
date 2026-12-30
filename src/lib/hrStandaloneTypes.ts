/**
 * /hr 독립형 인사·근태 웹앱 전 계층 공용 타입 및 상수 SSOT
 * - /erp 도메인 및 테이블과 물리·논리 분리
 * - 헌장 1.4(1단어 1뜻) 및 3.1(무수식어 건조한 명사·동사) 준수
 */

export type HrRoleCode = "ADMIN" | "MANAGER" | "EMPLOYEE";

export type HrEmploymentStatus = "ACTIVE" | "LEAVE" | "RESIGNED";

export type HrEmploymentType =
  | "REGULAR"
  | "CONTRACT"
  | "PART_TIME"
  | "SHORT_TIME"
  | "DAILY";

export type HrWageType = "MONTHLY" | "HOURLY" | "DAILY" | "COMPREHENSIVE";

export type HrOvertimeStatus = "NONE" | "PENDING" | "APPROVED" | "REJECTED";

export type HrRuleSource =
  | "INDIVIDUAL"
  | "SCHEDULE"
  | "LOCATION"
  | "EMPLOYMENT_TYPE"
  | "DEFAULT";

export type HrScheduleType = "FIXED" | "STAGGERED" | "FLEXIBLE";

export type HrPunchType = "CLOCK_IN" | "EARLY_LEAVE" | "CLOCK_OUT";

export type HrVerifyStatus = "VERIFIED" | "VERIFY_REQUIRED";

export type HrVerifyMethod = "GPS" | "WIFI_IP" | "GPS_AND_IP" | "OUT_OF_RANGE" | "ADMIN_MANUAL";

export type HrDeptAttendanceMode = "STANDARD" | "WEEKLY_APPROVAL";

export const HR_DEPT_ATTENDANCE_MODE_LABELS: Record<HrDeptAttendanceMode, string> = {
  STANDARD: "통상 근태 확정",
  WEEKLY_APPROVAL: "주간 팀장 승인",
};

export type HrRequestCategory = "ATTENDANCE" | "GENERAL";

export type HrRequestType =
  | "ANNUAL"
  | "HALF_AM"
  | "HALF_PM"
  | "FAMILY_EVENT"
  | "SUBSTITUTE_LEAVE"
  | "MATERNITY_LEAVE"
  | "SICK_LEAVE"
  | "MILITARY_TRAINING"
  | "PARENTAL_LEAVE"
  | "MILITARY_LOA"
  | "SICK_LOA"
  | "EARLY_LEAVE_REQ"
  | "FIELD_WORK"
  | "REMOTE_WORK"
  | "OVERTIME"
  | "GENERAL_DOC";

export type HrApprovalStatus = "PENDING" | "APPROVED" | "REJECTED";

export type HrContractStatus = "DRAFT" | "SENT" | "SIGNED";

export type HrCertificateType = "CERT_EMPLOYMENT" | "CERT_CAREER";

export type HrPayrollStatus = "DRAFT" | "CONFIRMED" | "PUBLISHED";

export type HrBoardCategory = "NOTICE" | "FREE" | "DEPT" | "CUSTOM";

export type HrMobileTabKey =
  | "PUNCH"
  | "REQUEST"
  | "RECORDS"
  | "BOARD"
  | "DOCS";

export type HrDesktopMenuKey =
  | "ATTENDANCE_LEDGER"
  | "SCHEDULE_LOCATION"
  | "APPROVAL_INBOX"
  | "ORG_DIRECTORY"
  | "CONTRACT_CERT"
  | "PAYROLL_SLIP"
  | "NOTICE_BOARD_ROOM"
  | "REGULATION"
  | "PERMISSION_ADMIN";

export type HrPermissionMenuKey =
  | HrDesktopMenuKey
  | "MOBILE_PUNCH"
  | "MOBILE_REQUEST"
  | "MOBILE_RECORDS"
  | "MOBILE_BOARD"
  | "MOBILE_DOCS"
  | "MOBILE_LOCATION";

export interface HrMenuPermissionGrant {
  canView: boolean;
  canEdit: boolean;
}

export interface HrPermissionGroup {
  id: number;
  code: string;
  name: string;
  description: string;
  isSystem: boolean;
  isActive: boolean;
  sortOrder: number;
  memberCount: number;
  menuPermissions: Record<HrPermissionMenuKey, HrMenuPermissionGrant>;
}

export const HR_PERMISSION_MENU_ITEMS: Array<{
  key: HrPermissionMenuKey;
  surface: "PC" | "MOBILE";
  label: string;
}> = [
  { key: "NOTICE_BOARD_ROOM", surface: "PC", label: "사내소통·규정" },
  { key: "ORG_DIRECTORY", surface: "PC", label: "조직·인사관리" },
  { key: "SCHEDULE_LOCATION", surface: "PC", label: "근무기준·근무지" },
  { key: "ATTENDANCE_LEDGER", surface: "PC", label: "근태·연차관리" },
  { key: "APPROVAL_INBOX", surface: "PC", label: "전자결재관리" },
  { key: "CONTRACT_CERT", surface: "PC", label: "계약·제증명" },
  { key: "PAYROLL_SLIP", surface: "PC", label: "급여관리" },
  { key: "REGULATION", surface: "PC", label: "규정개정관리" },
  { key: "PERMISSION_ADMIN", surface: "PC", label: "권한관리" },
  { key: "MOBILE_PUNCH", surface: "MOBILE", label: "모바일 출퇴근" },
  { key: "MOBILE_REQUEST", surface: "MOBILE", label: "모바일 근태신청" },
  { key: "MOBILE_RECORDS", surface: "MOBILE", label: "모바일 내 기록" },
  { key: "MOBILE_BOARD", surface: "MOBILE", label: "모바일 소통" },
  { key: "MOBILE_DOCS", surface: "MOBILE", label: "모바일 내 문서" },
  { key: "MOBILE_LOCATION", surface: "MOBILE", label: "모바일 근무지설정" },
];

export const HR_ROLE_LABELS: Record<HrRoleCode, string> = {
  ADMIN: "총괄관리자",
  MANAGER: "부서관리자",
  EMPLOYEE: "일반구성원",
};

export const HR_EMPLOYMENT_STATUS_LABELS: Record<HrEmploymentStatus, string> = {
  ACTIVE: "재직",
  LEAVE: "휴직",
  RESIGNED: "퇴직",
};

export const HR_EMPLOYMENT_TYPE_LABELS: Record<HrEmploymentType, string> = {
  REGULAR: "정규직",
  CONTRACT: "계약직",
  PART_TIME: "아르바이트",
  SHORT_TIME: "단시간근로",
  DAILY: "일용직",
};

export const HR_WAGE_TYPE_LABELS: Record<HrWageType, string> = {
  MONTHLY: "월급제",
  HOURLY: "시급제",
  DAILY: "일급제",
  COMPREHENSIVE: "포괄임금제",
};

export const HR_OVERTIME_STATUS_LABELS: Record<HrOvertimeStatus, string> = {
  NONE: "해당없음",
  PENDING: "승인대기",
  APPROVED: "승인완료",
  REJECTED: "반려",
};

export const HR_RULE_SOURCE_LABELS: Record<HrRuleSource, string> = {
  INDIVIDUAL: "개별계약",
  SCHEDULE: "근무스케줄",
  LOCATION: "사업장기준",
  EMPLOYMENT_TYPE: "채용유형",
  DEFAULT: "기본기준",
};

export const HR_SCHEDULE_TYPE_LABELS: Record<HrScheduleType, string> = {
  FIXED: "고정근무",
  STAGGERED: "시차출퇴근",
  FLEXIBLE: "선택적근로",
};

export const HR_PUNCH_TYPE_LABELS: Record<HrPunchType, string> = {
  CLOCK_IN: "출근",
  EARLY_LEAVE: "조퇴",
  CLOCK_OUT: "퇴근",
};

export type HrDeviceMatchStatus =
  | "MATCHED"
  | "UNREGISTERED"
  | "DEVICE_MISMATCH"
  | "SHARED_DEVICE";

export const HR_DEVICE_MATCH_STATUS_LABELS: Record<HrDeviceMatchStatus, string> = {
  MATCHED: "단말일치",
  UNREGISTERED: "미등록",
  DEVICE_MISMATCH: "단말불일치",
  SHARED_DEVICE: "타인기기",
};

export interface HrPunchAttemptLog {
  id: number;
  employeeId: number;
  employeeNo: string;
  employeeName: string;
  departmentName: string;
  punchType: HrPunchType;
  blockReason: string;
  registeredDeviceUid: string;
  attemptedDeviceUid: string;
  attemptedDeviceLabel: string;
  deviceOwnerEmployeeId: number | null;
  deviceOwnerName: string;
  clientIp: string;
  lat: number | null;
  lng: number | null;
  detailMessage: string;
  createdAt: string;
}

export const HR_VERIFY_STATUS_LABELS: Record<HrVerifyStatus, string> = {
  VERIFIED: "정상인증",
  VERIFY_REQUIRED: "확인필요",
};

export const HR_VERIFY_METHOD_LABELS: Record<HrVerifyMethod, string> = {
  GPS: "GPS 반경일치",
  WIFI_IP: "사내IP 일치",
  GPS_AND_IP: "GPS·사내IP 일치",
  OUT_OF_RANGE: "허용범위 외",
  ADMIN_MANUAL: "관리자 수기확정",
};

export const HR_REQUEST_TYPE_LABELS: Record<HrRequestType, string> = {
  ANNUAL: "연차",
  HALF_AM: "오전반차",
  HALF_PM: "오후반차",
  FAMILY_EVENT: "경조휴가",
  SUBSTITUTE_LEAVE: "대체휴무",
  MATERNITY_LEAVE: "출산휴가",
  SICK_LEAVE: "병가",
  MILITARY_TRAINING: "병역(예비군)",
  PARENTAL_LEAVE: "육아휴직",
  MILITARY_LOA: "병역휴직",
  SICK_LOA: "병가휴직",
  EARLY_LEAVE_REQ: "조퇴신청",
  FIELD_WORK: "외근",
  REMOTE_WORK: "재택근무",
  OVERTIME: "초과근무",
  GENERAL_DOC: "일반기안",
};

export const HR_APPROVAL_STATUS_LABELS: Record<HrApprovalStatus, string> = {
  PENDING: "대기",
  APPROVED: "승인",
  REJECTED: "반려",
};

export const HR_CONTRACT_STATUS_LABELS: Record<HrContractStatus, string> = {
  DRAFT: "발송대기",
  SENT: "서명대기",
  SIGNED: "체결완료",
};

export const HR_CERTIFICATE_TYPE_LABELS: Record<HrCertificateType, string> = {
  CERT_EMPLOYMENT: "재직증명서",
  CERT_CAREER: "경력증명서",
};

export const HR_PAYROLL_STATUS_LABELS: Record<HrPayrollStatus, string> = {
  DRAFT: "산출대기",
  CONFIRMED: "정산확정",
  PUBLISHED: "명세서배포",
};

export const HR_BOARD_CATEGORY_LABELS: Record<HrBoardCategory, string> = {
  NOTICE: "사내공지",
  FREE: "자유게시판",
  DEPT: "부서게시판",
  CUSTOM: "사내게시판",
};

export const HR_MOBILE_TABS: Array<{ key: HrMobileTabKey; label: string }> = [
  { key: "PUNCH", label: "출퇴근" },
  { key: "REQUEST", label: "근태신청" },
  { key: "RECORDS", label: "내 기록" },
  { key: "BOARD", label: "소통" },
  { key: "DOCS", label: "내 문서" },
];

export const HR_DESKTOP_MENUS: Array<{
  key: HrDesktopMenuKey;
  group: string;
  label: string;
}> = [
  { key: "NOTICE_BOARD_ROOM", group: "사내소통", label: "사내소통·규정" },
  { key: "ORG_DIRECTORY", group: "조직관리", label: "조직·인사관리" },
  { key: "SCHEDULE_LOCATION", group: "근태관리", label: "근무기준·근무지" },
  { key: "ATTENDANCE_LEDGER", group: "근태관리", label: "근태·연차관리" },
  { key: "APPROVAL_INBOX", group: "전자결재", label: "전자결재관리" },
  { key: "CONTRACT_CERT", group: "계약·증명", label: "계약·제증명" },
  { key: "PAYROLL_SLIP", group: "급여관리", label: "급여관리" },
  { key: "REGULATION", group: "규정", label: "규정개정관리" },
  { key: "PERMISSION_ADMIN", group: "시스템", label: "권한관리" },
];

export interface HrSessionUser {
  id: number;
  employeeNo: string;
  loginId: string;
  name: string;
  departmentId: number | null;
  departmentName: string;
  positionName: string;
  dutyName: string;
  roleCode: HrRoleCode;
  email: string;
  phone: string;
}

export type HrCompanyType = "HQ" | "SUBSIDIARY";

export const HR_COMPANY_TYPE_LABELS: Record<HrCompanyType, string> = {
  HQ: "본사",
  SUBSIDIARY: "자회사",
};

export interface HrCompany {
  id: number;
  code: string;
  name: string;
  companyType: HrCompanyType;
  parentCompanyId: number | null;
  bizRegNo: string;
  ceoName: string;
  address: string;
  isActive: boolean;
  sortOrder: number;
  ciImageDataUrl?: string;
  locationCount: number;
  employeeCount: number;
}

export interface HrDepartment {
  id: number;
  companyId: number | null;
  companyName: string;
  name: string;
  code: string;
  parentId: number | null;
  leaderEmployeeId: number | null;
  leaderName: string;
  attendanceMode: HrDeptAttendanceMode;
  sortOrder: number;
  memberCount: number;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  radiusMeters?: number;
  allowedIps?: string[];
  wifiSsids?: string[];
}

export interface HrEmploymentPolicy {
  id: number;
  employmentType: HrEmploymentType;
  name: string;
  defaultWageType: HrWageType;
  dailyMinutes: number;
  weeklyHours: number;
  breakMinutes: number;
  overtimeMultiplier: number;
  nightMultiplier: number;
  holidayMultiplier: number;
  weeklyHolidayPayYn: boolean;
  otApprovalRequired: boolean;
  note: string;
}

export interface HrEmployeePublic {
  id: number;
  companyId: number | null;
  companyName: string;
  employeeNo: string;
  loginId: string;
  name: string;
  departmentId: number | null;
  departmentName: string;
  positionName: string;
  dutyName: string;
  roleCode: HrRoleCode;
  permissionGroupId: number | null;
  permissionGroupName: string;
  hasBiometricCredential?: boolean;
  biometricDeviceLabel?: string;
  registeredDeviceUid?: string;
  registeredDeviceLabel?: string;
  deviceRegisteredAt?: string | null;
  mustChangePassword?: boolean;
  employmentStatus: HrEmploymentStatus;
  employmentType: HrEmploymentType;
  wageType: HrWageType;
  workLocationId: number | null;
  workLocationName: string;
  workLocationIds?: number[];
  workLocationNames?: string[];
  scheduleId: number | null;
  scheduleName: string;
  scheduledStart: string;
  scheduledEnd: string;
  effectiveDailyMinutes: number;
  effectiveWeeklyHours: number;
  effectiveRuleSource: HrRuleSource;
  email: string;
  phone: string;
  officeExt: string;
  hireDate: string;
  todayStatus: string;
}

export interface HrEmployeeCard extends HrEmployeePublic {
  residentNoMasked: string;
  baseSalary: number;
  hourlyWage: number;
  dailyWage: number;
  mealAllowance: number;
  positionAllowance: number;
  contractStartTime: string;
  contractEndTime: string;
  contractBreakMinutes: number | null;
  contractDailyMinutes: number | null;
  contractWeeklyHours: number | null;
  fixedOtHours: number;
  otApprovalRequired: boolean;
  bankName: string;
  bankAccountMasked: string;
  emergencyContact: string;
  address: string;
  annualLeaveGranted: number;
  annualLeaveUsed: number;
  annualLeaveRemaining: number;
  resignDate: string;
  nationalityType?: string;
  nationalityCode?: string;
  countryName?: string;
  gender?: string;
  zipCode?: string;
  accountHolder?: string;
  note?: string;
}

export interface HrWorkSchedule {
  id: number;
  name: string;
  scheduleType: HrScheduleType;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  workDays: string;
  weeklyHours: number;
  isDefault: boolean;
  assignedCount: number;
}

export interface HrWorkLocation {
  id: number;
  companyId: number | null;
  companyName: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  allowedIps: string[];
  wifiSsids: string[];
  wifiNote: string;
  openTime: string;
  closeTime: string;
  defaultBreakMinutes: number;
  workDays: string;
  isActive: boolean;
}

export interface HrAttendanceRecord {
  id: number;
  employeeId: number;
  employeeNo: string;
  employeeName: string;
  departmentName: string;
  positionName: string;
  employmentType: HrEmploymentType;
  wageType: HrWageType;
  workDate: string;
  scheduleName: string;
  scheduledStart: string;
  scheduledEnd: string;
  scheduledMinutes: number;
  ruleSource: HrRuleSource;
  clockInAt: string | null;
  earlyLeaveAt: string | null;
  clockOutAt: string | null;
  lastPunchType: HrPunchType | null;
  workMinutes: number;
  overtimeMinutes: number;
  nightMinutes: number;
  isHolidayWork: boolean;
  overtimeStatus: HrOvertimeStatus;
  approvedOvertimeMinutes: number;
  approvedNightMinutes: number;
  overtimeDecidedBy: string;
  overtimeDecidedAt: string | null;
  overtimeDecisionNote: string;
  clockInLat: number | null;
  clockInLng: number | null;
  distanceMeters: number | null;
  clientIp: string;
  locationName: string;
  verifyStatus: HrVerifyStatus;
  verifyMethod: HrVerifyMethod;
  outOfRangeReason: string;
  earlyLeaveReason: string;
  verifiedByName: string;
  verifiedAt: string | null;
  note: string;
  deviceUid?: string;
  deviceLabel?: string;
  deviceMatchStatus?: HrDeviceMatchStatus;
}

export type HrLeavePromotionStatus = "SENT" | "ACKNOWLEDGED" | "PLAN_SUBMITTED";

export const HR_LEAVE_PROMOTION_STATUS_LABELS: Record<
  HrLeavePromotionStatus,
  string
> = {
  SENT: "발송완료",
  ACKNOWLEDGED: "열람확인",
  PLAN_SUBMITTED: "계획서제출",
};

export type HrLeavePlanReviewStatus = "PENDING" | "APPROVED" | "REVISION_REQUIRED";

export const HR_LEAVE_PLAN_REVIEW_LABELS: Record<
  HrLeavePlanReviewStatus,
  string
> = {
  PENDING: "검토대기",
  APPROVED: "검토완료",
  REVISION_REQUIRED: "보완요청",
};

export interface HrLeavePlanEntry {
  date: string;
  type: "ANNUAL" | "HALF_AM" | "HALF_PM";
  days: number;
}

export interface HrLeavePromotionRecord {
  id: number;
  promoYear: number;
  quarter: 1 | 2 | 3;
  employeeId: number;
  employeeNo: string;
  employeeName: string;
  companyId: number | null;
  companyName: string;
  departmentName: string;
  positionName: string;
  grantedDays: number;
  usedDays: number;
  remainingDays: number;
  planRequired: boolean;
  noticeTitle: string;
  noticeBody: string;
  dueDate: string;
  displayStartDate?: string;
  displayEndDate?: string;
  status: HrLeavePromotionStatus;
  acknowledgedAt: string | null;
  planItems: HrLeavePlanEntry[];
  plannedDays: number;
  planNote: string;
  planSubmittedAt: string | null;
  reviewStatus: HrLeavePlanReviewStatus;
  reviewComment: string;
  reviewedByName: string;
  reviewedAt: string | null;
  sentByName: string;
  createdAt: string;
}

export type HrApprovalScopeType = "ALL" | "COMPANY" | "DEPARTMENT";
export type HrApprovalSubmitterType = "ANY" | "MEMBER" | "LEADER";
export type HrApprovalStepRole =
  | "DEPT_LEADER"
  | "HR_MANAGER"
  | "CEO"
  | "OTHER_DEPT_LEADER"
  | "SPECIFIC_USER";

export const HR_APPROVAL_SCOPE_LABELS: Record<HrApprovalScopeType, string> = {
  ALL: "전사 공통",
  COMPANY: "특정 회사",
  DEPARTMENT: "특정 부서",
};

export const HR_APPROVAL_SUBMITTER_LABELS: Record<HrApprovalSubmitterType, string> = {
  ANY: "전체",
  MEMBER: "팀원",
  LEADER: "팀장",
};

export const HR_APPROVAL_STEP_ROLE_LABELS: Record<HrApprovalStepRole, string> = {
  DEPT_LEADER: "팀장",
  HR_MANAGER: "인사담당자",
  CEO: "대표이사",
  OTHER_DEPT_LEADER: "타부서장",
  SPECIFIC_USER: "타부서 특정인",
};

export interface HrApprovalLineStepDef {
  stepOrder: 1 | 2 | 3;
  approverType: HrApprovalStepRole;
  targetDepartmentId?: number | null;
  targetDepartmentName?: string;
  targetEmployeeId?: number | null;
  targetEmployeeName?: string;
}

export interface HrApprovalLineTemplate {
  id: number;
  name: string;
  scopeType: HrApprovalScopeType;
  companyId: number | null;
  companyName: string;
  departmentId: number | null;
  departmentName: string;
  submitterType: HrApprovalSubmitterType;
  steps: HrApprovalLineStepDef[];
  isActive: boolean;
  sortOrder: number;
}

export interface HrRequestApprovalStep {
  stepOrder: number;
  approverType: HrApprovalStepRole;
  roleLabel: string;
  approverId: number | null;
  approverName: string;
  status: "WAITING" | "PENDING" | "APPROVED" | "REJECTED";
  comment: string;
  decidedAt: string | null;
}

export interface HrApprovalRequest {
  id: number;
  employeeId: number;
  employeeNo: string;
  employeeName: string;
  companyId?: number | null;
  companyName?: string;
  departmentName: string;
  positionName: string;
  category: HrRequestCategory;
  requestType: HrRequestType;
  title: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  deductDays: number;
  hours: number;
  reason: string;
  attachmentName: string;
  status: HrApprovalStatus;
  approverId: number | null;
  approverName: string;
  approverComment: string;
  decidedAt: string | null;
  createdAt: string;
  approvalLineId?: number | null;
  approvalLineName?: string;
  currentStep?: number;
  totalSteps?: number;
  approvalSteps?: HrRequestApprovalStep[];
}

export interface HrBoardReaderItem {
  employeeId: number;
  employeeName: string;
  departmentName: string;
  readAt: string;
}

export interface HrBoardPost {
  id: number;
  boardCategory: HrBoardCategory;
  boardName: string;
  title: string;
  content: string;
  isPinned: boolean;
  requireReadReceipt: boolean;
  attachmentName: string;
  authorId: number;
  authorName: string;
  departmentName: string;
  createdAt: string;
  readCount: number;
  totalTargetCount: number;
  isReadByMe: boolean;
  readers?: HrBoardReaderItem[];
}

export type HrEmployeeDocType = "BANKBOOK" | "ID_CARD";

export type HrEmployeeDocReviewStatus = "SUBMITTED" | "APPROVED" | "REJECTED";

export const HR_EMPLOYEE_DOC_TYPE_LABELS: Record<HrEmployeeDocType, string> = {
  BANKBOOK: "통장사본",
  ID_CARD: "주민등록등본",
};

export const HR_EMPLOYEE_DOC_REVIEW_LABELS: Record<
  HrEmployeeDocReviewStatus,
  string
> = {
  SUBMITTED: "제출완료",
  APPROVED: "확인완료",
  REJECTED: "보완요청",
};

export interface HrEmployeeDocument {
  id: number;
  employeeId: number;
  employeeNo: string;
  employeeName: string;
  departmentName: string;
  companyName: string;
  docType: HrEmployeeDocType;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileDataUrl: string;
  bankName: string;
  accountNumberMasked: string;
  reviewStatus: HrEmployeeDocReviewStatus;
  reviewNote: string;
  reviewedByName: string;
  reviewedAt: string | null;
  uploadedAt: string;
}

export interface HrContractTemplate {
  id: number;
  templateCode?: string;
  title: string;
  contractKind: string;
  bodyTemplate: string;
  createdAt: string;
}

export interface HrContractDoc {
  id: number;
  templateId: number | null;
  contractKind: string;
  title: string;
  employeeId: number;
  employeeNo: string;
  employeeName: string;
  departmentName: string;
  renderedBody: string;
  salaryAmount: number;
  contractStartDate: string;
  contractEndDate: string;
  status: HrContractStatus;
  sentAt: string | null;
  signedAt: string | null;
  signatureDataUrl: string;
  signerIp: string;
  signerUserAgent?: string;
  documentHash?: string;
  biometricVerified?: boolean;
  biometricMethod?: string;
  biometricDeviceLabel?: string;
  biometricVerifiedAt?: string | null;
}

export interface HrCertificateIssue {
  id: number;
  issueNo: string;
  certType: HrCertificateType;
  employeeId: number;
  employeeNo: string;
  employeeName: string;
  departmentName: string;
  positionName: string;
  hireDate: string;
  resignDate: string;
  purpose: string;
  submitTo: string;
  issuedAt: string;
  issuerName: string;
}

export interface HrPayrollItem {
  id: number;
  yearMonth: string;
  employeeId: number;
  employeeNo: string;
  employeeName: string;
  departmentName: string;
  positionName: string;
  employmentType: HrEmploymentType;
  wageType: HrWageType;
  workDays: number;
  overtimeHours: number;
  nightHours: number;
  pendingOvertimeHours: number;
  fixedOtHours: number;
  unpaidDeductDays: number;
  basePay: number;
  overtimePay: number;
  mealAllowance: number;
  otherAllowance: number;
  grossPay: number;
  nationalPension: number;
  healthInsurance: number;
  longTermCare: number;
  employmentInsurance: number;
  incomeTax: number;
  localIncomeTax: number;
  otherDeduction: number;
  deductionTotal: number;
  netPay: number;
  status: HrPayrollStatus;
  publishedAt: string | null;
  note: string;
}

export interface HrMeetingRoom {
  id: number;
  name: string;
  location: string;
  capacity: number;
  equipment: string;
  isActive: boolean;
}

export interface HrRoomBooking {
  id: number;
  roomId: number;
  roomName: string;
  employeeId: number;
  employeeName: string;
  departmentName: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  title: string;
  attendeeCount: number;
  createdAt: string;
}

export interface HrSubstituteLeaveStatus {
  isWeeklyApprovalDept: boolean;
  departmentName: string;
  lastWeekStart: string;
  lastWeekEnd: string;
  lastWeekWorkDays: number;
  lastWeekHolidayWorkDays: number;
  lastWeekApprovalStatus: "NONE" | HrApprovalStatus;
  earnedDays: number;
  usedOrPendingDays: number;
  availableDays: number;
  eligible: boolean;
  ineligibleReason: string;
}

export type HrWeeklyDayOffType =
  | "NONE"
  | "ANNUAL"
  | "HALF_AM"
  | "HALF_PM"
  | "SUBSTITUTE_LEAVE";

export interface HrWeeklyApprovalDailyItem {
  workDate: string;
  dowLabel: string;
  isWeekend: boolean;
  worked: boolean;
  clockInHm: string;
  clockOutHm: string;
  workMinutes: number;
  verifyStatus: string;
  dayOffType: HrWeeklyDayOffType;
  dayOffStatus: "" | HrApprovalStatus;
}

export interface HrWeeklyApprovalRow {
  employeeId: number;
  employeeNo: string;
  employeeName: string;
  companyId: number | null;
  companyName: string;
  departmentId: number | null;
  departmentName: string;
  positionName: string;
  dutyName: string;
  weekStart: string;
  weekEnd: string;
  workDays: number;
  holidayWorkDays: number;
  totalWorkMinutes: number;
  substituteEarnedDays: number;
  dailyLogs: HrWeeklyApprovalDailyItem[];
  approvalId: number | null;
  status: HrApprovalStatus;
  approvedByName: string;
  approvedAt: string | null;
  note: string;
}

export interface HrBootstrapPayload {
  success: true;
  yearMonth: string;
  selectedDate: string;
  clientIp: string;
  user: HrSessionUser;
  canSwitchAccount?: boolean;
  impersonator?: { id: number; name: string } | null;
  myCard: HrEmployeeCard;
  todayAttendance: HrAttendanceRecord | null;
  myWeeklyMinutes: number;
  substituteLeaveStatus?: HrSubstituteLeaveStatus;
  companies: HrCompany[];
  permissionGroups: HrPermissionGroup[];
  myMenuPermissions: Record<HrPermissionMenuKey, HrMenuPermissionGrant>;
  departments: HrDepartment[];
  employmentPolicies: HrEmploymentPolicy[];
  schedules: HrWorkSchedule[];
  locations: HrWorkLocation[];
  directory: HrEmployeePublic[];
  employeeCards: HrEmployeeCard[];
  attendanceLogs: HrAttendanceRecord[];
  punchAttemptLogs?: HrPunchAttemptLog[];
  leavePromotions?: HrLeavePromotionRecord[];
  requests: HrApprovalRequest[];
  posts: HrBoardPost[];
  contractTemplates: HrContractTemplate[];
  contracts: HrContractDoc[];
  employeeDocuments: HrEmployeeDocument[];
  certificates: HrCertificateIssue[];
  payrolls: HrPayrollItem[];
  rooms: HrMeetingRoom[];
  roomBookings: HrRoomBooking[];
}


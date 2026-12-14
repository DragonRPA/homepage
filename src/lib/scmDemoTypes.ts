/**
 * 식자재 구매관리(SCM) 신규영업 데모 시스템 — 전 계층 단일 타입·도메인 계약 (SSOT)
 * - 헌장 1.4조(1단어 1뜻 단일 의미), 12.6조(Contract-First 분할 개발) 준수
 * - 운영 /erp(erp_*) 및 /hr(hr_sa_*)와 분리된 scm_demo_* 스키마 1:1 매핑
 */

export type ScmRoleCode = "R01" | "R02" | "R03" | "R04" | "R06";

export type ScmPoStatus =
  | "DRAFT" // 임시저장
  | "REQ" // 승인대기
  | "REJ" // 반려
  | "SENT" // 업체 확인대기
  | "NODLV" // 납품 불가
  | "ACK" // 입고대기
  | "PART" // 부분입고
  | "RCV" // 입고완료
  | "DONE" // 구매완료
  | "CANCEL"; // 취소

export const SCM_STATUS_LABELS: Record<ScmPoStatus, string> = {
  DRAFT: "임시저장",
  REQ: "승인대기",
  REJ: "반려",
  SENT: "업체 확인대기",
  NODLV: "납품 불가",
  ACK: "입고대기",
  PART: "부분입고",
  RCV: "입고완료",
  DONE: "구매완료",
  CANCEL: "취소",
};

export const SCM_ROLE_LABELS: Record<ScmRoleCode, string> = {
  R01: "시스템관리자",
  R02: "본사 구매담당",
  R03: "본사 재무담당",
  R04: "발주담당",
  R06: "공급업체 담당",
};

export type ScmOrgType = "본사" | "매장" | "생산";
export type ScmTaxType = "TAX" | "FREE";
export type ScmVendorPortalType = "ALIMTALK" | "RPA_PORTAL" | "PHONE_MANUAL";
export type ScmAckType = "NONE" | "VENDOR" | "HQ_PROXY" | "RPA_AUTO";
export type ScmGrType = "INBOUND" | "RETURN_DEDUCT";

export type ScmOrdererMenuKey =
  | "A01_HOME"
  | "A02_NEW_ORDER"
  | "A03_ORDER_LIST"
  | "A05_INBOUND_PROC"
  | "A06_INBOUND_HIST";

export type ScmHqMenuKey =
  | "B01_DASHBOARD"
  | "B06_SETTLEMENT"
  | "B02_APPROVAL"
  | "B03_INBOUND_CHECK"
  | "B04_PRICE_CHANGE"
  | "B05_VENDOR_RANK"
  | "B07_MASTER";

export interface ScmOrg {
  orgCd: string;
  orgNm: string;
  orgType: ScmOrgType;
  brand: string;
  region: string;
  tel: string;
  shipAddr: string;
  useYn: "Y" | "N";
}

export interface ScmVendor {
  vendorCd: string;
  vendorNm: string;
  bizNo: string;
  category: string;
  contactNm: string;
  tel1: string;
  tel2: string;
  email: string;
  payTerm: string;
  shipDays: string;
  minAmt: number;
  portalType: ScmVendorPortalType;
  portalUrl: string;
  useYn: "Y" | "N";
}

export interface ScmUser {
  userId: string;
  loginId: string;
  userNm: string;
  orgCd: string;
  orgNm: string;
  orgKind: "INTERNAL" | "VENDOR";
  brand: string;
  deptTitle: string;
  mobile: string;
  email: string;
  roleCd: ScmRoleCode;
  priceAuthYn: "Y" | "N";
  useYn: "Y" | "N";
}

export interface ScmAuthLog {
  logId: number;
  targetUserId: string;
  targetUserNm: string;
  permName: string;
  prevVal: "Y" | "N";
  nextVal: "Y" | "N";
  actorId: string;
  actorNm: string;
  reason: string;
  createdAt: string;
}

export interface ScmMaterial {
  matCd: string;
  matNm: string;
  alias: string;
  useYn: "Y" | "N";
}

export interface ScmItem {
  itemCd: string;
  itemNm: string;
  matCd: string;
  matNm: string;
  category: string;
  spec: string;
  unit: string;
  packQty: number;
  taxType: ScmTaxType;
  avgOrderQty: number;
  useYn: "Y" | "N";
}

export interface ScmItemVendor {
  itemCd: string;
  itemNm: string;
  matCd: string;
  matNm: string;
  spec: string;
  unit: string;
  taxType: ScmTaxType;
  vendorCd: string;
  vendorNm: string;
  shipDays: string;
  minAmt: number;
  rankNo: 1 | 2 | 3;
  useYn: "Y" | "N";
  unitPrice: number;
  priceFrom: string;
  scheduledPrice: number | null;
  scheduledFrom: string | null;
  updBy: string;
  updAt: string;
}

export interface ScmPriceHist {
  histId: number;
  itemCd: string;
  itemNm: string;
  vendorCd: string;
  vendorNm: string;
  oldPrice: number;
  newPrice: number;
  changeRate: number;
  priceFrom: string;
  status: "APPLIED" | "SCHEDULED" | "CANCELLED";
  retroYn: "Y" | "N";
  retroCnt: number;
  includeDoneYn: "Y" | "N";
  reason: string;
  actorId: string;
  actorNm: string;
  createdAt: string;
}

export interface ScmPoLine {
  poNo: string;
  lineNo: number;
  matCd: string;
  matNm: string;
  itemCd: string;
  itemNm: string;
  spec: string;
  unit: string;
  taxType: ScmTaxType;
  qty: number;
  origUnitPrice: number;
  unitPrice: number;
  supplyAmt: number;
  vatAmt: number;
  amt: number;
  rcvQty: number;
  returnQty: number;
  netRcvQty: number;
  remainQty: number;
  closeQty: number;
  vendorAvailQty: number | null;
  confSupplyAmt: number;
  confVatAmt: number;
  confAmt: number;
}

export interface ScmPoHeader {
  poNo: string;
  poDt: string;
  regAt: string;
  orgCd: string;
  orgNm: string;
  brand: string;
  shipAddr: string;
  reqUserId: string;
  reqUserNm: string;
  reqUserMobileMasked: string;
  vendorCd: string;
  vendorNm: string;
  vendorShipDays: string;
  vendorMinAmt: number;
  vendorPortalType: ScmVendorPortalType;
  vendorPortalUrl: string;
  vendorContactNm: string;
  vendorMobileMasked: string;
  dueDt: string;
  memo: string;
  lineCnt: number;
  repItemNm: string;
  origPoAmt: number;
  poSupplyAmt: number;
  poVatAmt: number;
  poAmt: number;
  confSupplyAmt: number | null;
  confVatAmt: number | null;
  confAmt: number | null;
  claimDeductAmt: number;
  minOk: "충족" | "미달";
  status: ScmPoStatus;
  delayDays: number;
  delayLabel: string | null;
  lastGrDt: string | null;
  apprBy: string | null;
  apprNm: string | null;
  apprAt: string | null;
  rejectReason: string | null;
  sendBy: string | null;
  sendNm: string | null;
  sendAt: string | null;
  ackBy: string | null;
  ackNm: string | null;
  ackAt: string | null;
  ackType: ScmAckType;
  vendorReplyNote: string | null;
  promisedDt: string | null;
  rpaStatus: "NONE" | "DONE" | "FAILED";
  rpaRefNo: string | null;
  rpaExecutedAt: string | null;
  cancelBy: string | null;
  cancelNm: string | null;
  cancelAt: string | null;
  cancelReason: string | null;
  nodlvReason: string | null;
  nodlvBy: string | null;
  nodlvNm: string | null;
  nodlvAt: string | null;
  originPoNo: string | null;
  replacementPoNo: string | null;
  closeYn: "Y" | "N";
  closeReason: string | null;
  closeBy: string | null;
  closeNm: string | null;
  closeAt: string | null;
  hqConfBy: string | null;
  hqConfNm: string | null;
  hqConfAt: string | null;
  hqMemo: string | null;
  vendorToken: string;
  lines: ScmPoLine[];
}

export interface ScmOcrLineMatch {
  itemNm: string;
  detectedQty: number;
  detectedUnitPrice?: number;
  matchedLineNo: number | null;
  expectedRemainQty: number | null;
  matchStatus: "일치" | "수량차이" | "미매칭";
}

export interface ScmOcrVerificationResult {
  docNo: string;
  docDate: string;
  vendorNm: string;
  totalAmt: number;
  engineMode: "GROQ_VISION" | "TEXT_STRUCTURED";
  items: ScmOcrLineMatch[];
}

export interface ScmGrRecord {
  grId: number;
  grNo: string;
  poNo: string;
  lineNo: number;
  seq: number;
  grType: ScmGrType;
  orgCd: string;
  orgNm: string;
  vendorCd: string;
  vendorNm: string;
  itemCd: string;
  itemNm: string;
  unit: string;
  taxType: ScmTaxType;
  poQty: number;
  grDt: string;
  grQty: number;
  diffQty: number;
  diffReason: string;
  grPrice: number;
  grSupplyAmt: number;
  grVatAmt: number;
  grAmt: number;
  inspBy: string;
  inspNm: string;
  regAt: string;
  attachName: string;
  attachMime: string;
  attachDataUrl: string;
  ocrVerifiedYn: "Y" | "N";
  ocrSummary: string | null;
  hqConfYn: "Y" | "N";
  closeYn: "Y" | "N";
}

export interface ScmGrDraft {
  poNo: string;
  orgCd: string;
  grDt: string;
  quantitiesJson: Record<number, { qty: number; reason: string }>;
  savedBy: string;
  savedAt: string;
}

export interface ScmPoLog {
  logId: number;
  poNo: string;
  orgCd: string;
  actionType: string;
  prevStatus: string | null;
  nextStatus: string | null;
  actorId: string;
  actorNm: string;
  detail: string;
  createdAt: string;
}

export interface ScmNotiLog {
  notiId: number;
  poNo: string;
  recipientNm: string;
  recipientMobile: string;
  recipientOrgCd: string;
  channel: "카카오 알림톡" | "LMS 대체발송" | "이메일";
  templateCode: string;
  title: string;
  message: string;
  buttonLabel: string;
  targetRole: "VENDOR" | "ORDERER" | "HQ";
  targetVendorCd: string | null;
  targetUserId: string | null;
  result: "성공" | "대체성공";
  createdAt: string;
}

export interface ScmRankLog {
  logId: number;
  itemCd: string;
  itemNm: string;
  summary: string;
  reason: string;
  actorId: string;
  actorNm: string;
  createdAt: string;
}

export interface ScmTaxInvoice {
  taxInvId: number;
  yearMonth: string;
  issueDt: string;
  vendorCd: string;
  vendorNm: string;
  bizNo: string;
  docKind: "전자세금계산서(과세)" | "전자계산서(면세)";
  approvalNo: string;
  supplyAmt: number;
  vatAmt: number;
  totalAmt: number;
  diffApprovedYn: "Y" | "N";
  diffMemo: string;
  paymentReqYn: "Y" | "N";
  paymentReqAt: string | null;
}

export interface ScmPeriodLock {
  yearMonth: string;
  lockedYn: "Y" | "N";
  totalConfAmt: number;
  totalTaxInvAmt: number;
  approvedDiffAmt: number;
  unmatchedDiffAmt: number;
  paymentStatus: "미요청" | "지급요청완료";
  lockedBy: string | null;
  lockedNm: string | null;
  lockedAt: string | null;
  note: string;
}

export interface ScmRetroPreviewRow {
  poNo: string;
  poDt: string;
  orgNm: string;
  status: ScmPoStatus;
  qty: number;
  netRcvQty: number;
  taxType: ScmTaxType;
  oldPoLineAmt: number;
  newPoLineAmt: number;
  poDiffAmt: number;
  oldConfLineAmt: number | null;
  newConfLineAmt: number | null;
  confDiffAmt: number;
  lockedMonthYn: "Y" | "N";
}

export interface ScmBootstrapPayload {
  currentDateKst: string;
  activeUser: ScmUser;
  personas: ScmUser[];
  orgs: ScmOrg[];
  vendors: ScmVendor[];
  materials: ScmMaterial[];
  items: ScmItem[];
  itemVendors: ScmItemVendor[];
  priceHists: ScmPriceHist[];
  authLogs: ScmAuthLog[];
  rankLogs: ScmRankLog[];
  pos: ScmPoHeader[];
  grs: ScmGrRecord[];
  grDrafts: ScmGrDraft[];
  poLogs: ScmPoLog[];
  notiLogs: ScmNotiLog[];
  taxInvoices: ScmTaxInvoice[];
  periodLocks: ScmPeriodLock[];
}

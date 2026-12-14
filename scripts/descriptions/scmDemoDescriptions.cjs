"use strict";

/**
 * /scm 식자재 구매관리(SCM) 신규영업 데모 웹앱(/scm, /demo/purchase, /api/scm/*, scm_demo_* 도메인) 기능 명세 사전
 * - 헌장 1.4조, 1.5조, 3.1조(금지 수식어 0건, 건조한 명사·동사 표준) 준수
 */
const SCM_DEMO_DESCRIPTIONS = {
  // =========================================================================
  // L1_SHELL_SECURITY — /scm 및 /demo/purchase 진입 셸·스타일
  // =========================================================================
  "src/app/scm/scm-theme.css": {
    layer: "L1_SHELL_SECURITY",
    menuId: "SCM_SHELL",
    counterpart: "src/app/scm/layout.tsx",
    description:
      "식자재 구매관리 데모 웹앱 스타일시트. 페이퍼·화이트 테마 컬러 토큰, 그림자 제거, 세로 레이블 스택, 39px 고밀도 그리드 및 발주서 인쇄 규칙을 정의한다.",
  },
  "src/app/scm/layout.tsx": {
    layer: "L1_SHELL_SECURITY",
    menuId: "SCM_SHELL",
    counterpart: "src/app/scm/scm-theme.css",
    description:
      "식자재 구매관리 데모 라우트 레이아웃. 뷰포트 규격, 메타데이터 및 전용 테마 스타일시트를 로드한다.",
  },
  "src/app/scm/page.tsx": {
    layer: "L1_SHELL_SECURITY",
    menuId: "SCM_SHELL",
    counterpart: "src/app/api/scm/bootstrap/route.ts",
    description:
      "식자재 구매관리 데모 메인 오케스트레이터 페이지. 역할·페르소나 전환 바, 모바일 프레임 토글, 본사 좌측 LNB, 알림톡 수신함 드로어 및 데이터 초기화 흐름을 제어한다.",
  },
  "src/app/demo/purchase/page.tsx": {
    layer: "L7_LINKED_ROUTES",
    menuId: "SCM_SHELL",
    counterpart: "src/app/scm/page.tsx",
    description:
      "영업 데모 공유 경로(/demo/purchase) 진입 시 쿼리 파라미터를 보존하여 /scm 워크스페이스로 리다이렉트하는 연결 라우트",
  },

  // =========================================================================
  // L2_UI_SHARED — /scm 공통 UI 컴포넌트 및 알림톡 시뮬레이터
  // =========================================================================
  "src/app/scm/components/shared/ScmSharedUi.tsx": {
    layer: "L2_UI_SHARED",
    menuId: "SCM_SHARED",
    counterpart: null,
    description:
      "식자재 구매관리 공용 UI 모듈. 세로 스택 입력 필드(ScmField), 10단계 진행상태·지연 배지(ScmStatusBadge), 오류 표시 모달(ScmErrorModal), 거래명세서 뷰어 및 시연용 명세서 이미지 생성 함수를 제공한다.",
  },
  "src/app/scm/components/shared/AlimtalkDrawer.tsx": {
    layer: "L2_UI_SHARED",
    menuId: "SCM_NOTI",
    counterpart: "src/app/scm/components/vendor/VendorMobileWorkspace.tsx",
    description:
      "카카오 알림톡 및 LMS 대체발송 수신함 슬라이드 드로어(C-00). 수신 역할별 필터링, 말풍선 본문 조회 및 발주서 확인 링크 점프 동작을 제공한다.",
  },

  // =========================================================================
  // L3_UI_TABS — 역할별 주요 워크스페이스 탭 화면
  // =========================================================================
  "src/app/scm/components/orderer/OrdererWorkspace.tsx": {
    layer: "L3_UI_TABS",
    menuId: "SCM_ORDERER_HOME",
    counterpart: "src/app/scm/components/hq/HqDashboardAndApproval.tsx",
    description:
      "발주자 상단 GNB(A-00), 구매관리 홈(A-01 상태 요약 카드·처리 필요 목록·처리 내역 토글) 및 발주·입고 하위 화면 전환을 담당하는 워크스페이스",
  },
  "src/app/scm/components/vendor/VendorMobileWorkspace.tsx": {
    layer: "L3_UI_TABS",
    menuId: "SCM_VENDOR_MOBILE",
    counterpart: "src/app/scm/components/shared/AlimtalkDrawer.tsx",
    description:
      "외부 협력업체 모바일 발주서 확인 화면(C-01·C-02). 보안 토큰 바인딩, 미확인 건수 상단 고정 배너, 아코디언 발주서 인쇄·PDF, 건별 확인 후 다음 미확인 건 자동 펼침, 조건변경 및 납품불가 회신을 제공한다.",
  },
  "src/app/scm/components/hq/HqDashboardAndApproval.tsx": {
    layer: "L3_UI_TABS",
    menuId: "SCM_HQ_APPROVAL",
    counterpart: "src/app/scm/components/orderer/OrdererWorkspace.tsx",
    description:
      "본사 대시보드(B-01) 및 발주 승인 관리(B-02) 화면. 상태 탭, 다건 선택 승인·전송 및 반려, 단건 아코디언 상세, 본사 대리접수, 외부 자체 발주몰 RPA 실행 및 납품불가 대체 재발주를 처리한다.",
  },
  "src/app/scm/components/hq/HqInboundAndSettlement.tsx": {
    layer: "L3_UI_TABS",
    menuId: "SCM_HQ_SETTLEMENT",
    counterpart: "src/app/scm/components/orderer/OrdererInboundView.tsx",
    description:
      "본사 입고 현황 확인(B-03) 및 마감·정산(B-06) 컨테이너 화면. 회차별 입고·거래명세서 대조, 사후 반품·차감 등록, 본사 확인(구매완료) 전환 및 정산 패널 연결을 제어한다.",
  },
  "src/app/scm/components/hq/HqPriceRankMaster.tsx": {
    layer: "L3_UI_TABS",
    menuId: "SCM_HQ_PRICE_MASTER",
    counterpart: "src/app/scm/components/hq/HqRankAndMasterPanels.tsx",
    description:
      "본사 단가 변동 관리(B-04) 및 순위·기준정보 통합 컨테이너. 단가조정 권한 가드, 미래 단가 예약, 과거 기준일 소급 미리보기·마감월 잠금 방어, 엑셀 일괄 단가 업로드 및 권한 관리 모달을 제공한다.",
  },

  // =========================================================================
  // L4_UI_SUBMODULES — 발주자·본사 하위 뷰 및 모달 컴포넌트
  // =========================================================================
  "src/app/scm/components/orderer/OrdererNewOrderView.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "SCM_ORDERER_NEW",
    counterpart: "src/app/scm/components/hq/HqRankAndMasterPanels.tsx",
    description:
      "발주 등록 화면(A-02). 임시저장 배너, 원료·별칭·초성 검색, 활성 1~3순위 업체 선택, 과다수량·배송요일·최소발주금액 경고 배지, 업체별 장바구니 자동 분리 채번 및 지난 발주 불러오기를 제공한다.",
  },
  "src/app/scm/components/orderer/OrdererListView.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "SCM_ORDERER_LIST",
    counterpart: "src/app/scm/components/hq/HqDashboardAndApproval.tsx",
    description:
      "발주 현황 및 단일 행 아코디언 상세 화면(A-03). 소속 조직 공동 조회, 4단계 진행 스텝, 발주 대 순입고 비교 그리드, 처리 이력 조회 및 작성자 본인 전용 수정·취소 제어를 제공한다.",
  },
  "src/app/scm/components/orderer/OrdererInboundView.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "SCM_ORDERER_INBOUND",
    counterpart: "src/app/api/scm/ocr/route.ts",
    description:
      "입고 확인 처리 화면(A-05). 회차별 분할입고 수량 입력, 초과입고 차단, 거래명세서 필수 첨부, 거래명세서 OCR 판독 대조 및 수량 반영, 잔량 마감 처리를 수행한다.",
  },
  "src/app/scm/components/orderer/OrdererInboundHistView.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "SCM_ORDERER_INBOUND_HIST",
    counterpart: "src/app/scm/components/hq/HqInboundAndSettlement.tsx",
    description:
      "발주자 입고 내역 화면(A-06). 소속 조직 입고·반품차감 이력 조회, 거래명세서 열람, 본사 확인 전 입고수량 정정 및 엑셀 내보내기를 제공한다.",
  },
  "src/app/scm/components/hq/HqDashboardPanel.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "SCM_HQ_DASHBOARD",
    counterpart: "src/app/scm/components/hq/HqDashboardAndApproval.tsx",
    description:
      "본사 구매 대시보드 패널(B-01). 납품불가 최상단 고정 경보, 24시간 경과 지연 집계 카드, 당월 발주금액·확정금액 요약 및 조치 대상 목록을 렌더링한다.",
  },
  "src/app/scm/components/hq/HqApprovalModals.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "SCM_HQ_APPROVAL",
    counterpart: "src/app/scm/components/hq/HqDashboardAndApproval.tsx",
    description:
      "본사 발주 승인 보조 모달 모음. 다건 일괄 반려(개별 제외 지원), 정식 발주서 인쇄 미리보기, 본사 발주 취소 및 납품불가 건 후순위 대체업체 단가 비교 재발주 모달을 제공한다.",
  },
  "src/app/scm/components/hq/HqSettlementPanel.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "SCM_HQ_SETTLEMENT",
    counterpart: "src/app/scm/components/hq/HqTaxReconcileModals.tsx",
    description:
      "본사 마감·정산 패널(B-06). 일·주·월·분기·연 단위 및 업체·품목·브랜드별 공급가·부가세·총액 아코디언 집계, 2시트 엑셀 다운로드, 매입 세금계산서 1:1 대사, 월 마감 잠금 및 지급요청 확정을 수행한다.",
  },
  "src/app/scm/components/hq/HqTaxReconcileModals.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "SCM_HQ_SETTLEMENT",
    counterpart: "src/app/scm/components/hq/HqSettlementPanel.tsx",
    description:
      "매입 전자세금계산서·면세계산서 수취 등록 및 대사 차액 소명 승인 모달을 제공하는 하위 컴포넌트",
  },
  "src/app/scm/components/hq/HqRankAndMasterPanels.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "SCM_HQ_PRICE_MASTER",
    counterpart: "src/app/scm/components/hq/HqPriceRankMaster.tsx",
    description:
      "본사 공급업체 순위 관리(B-05 1~3순위 변경·2·3순위 활성 토글·이력 조회) 및 기준정보 관리(B-07 원료·정규화 품목·공급업체 포털유형 CRUD) 패널을 제공한다.",
  },

  // =========================================================================
  // L6_API_ROUTES — /api/scm/* 백엔드 API 라우트
  // =========================================================================
  "src/app/api/scm/bootstrap/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "SCM_SHELL",
    counterpart: "src/app/scm/page.tsx",
    description:
      "GET으로 독립 스키마(scm_demo_*) 및 초기 시드를 보장하고, 요청 사용자 또는 알림톡 보안 토큰 기준 역할·조직 격리가 적용된 부트스트랩 페이로드를 반환하는 API 라우트",
  },
  "src/app/api/scm/action/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "SCM_SHARED",
    counterpart: "src/lib/scmDemoDomain.ts",
    description:
      "POST로 발주 분리 채번·승인전송·반려·본사 대리접수·외부몰 RPA 발주·대체 재발주·업체 회신·분할입고·잔량마감·반품차감·단가 소급·순위·기준정보·세금계산서 대사·월마감·시연 초기화 31개 트랜잭션을 처리하는 API 라우트",
  },
  "src/app/api/scm/ocr/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "SCM_ORDERER_INBOUND",
    counterpart: "src/app/scm/components/orderer/OrdererInboundView.tsx",
    description:
      "POST로 첨부된 거래명세서 이미지·PDF·SVG를 Groq Vision OCR 및 텍스트 파서로 판독하여 대상 발주 품목의 잔여수량과 1:1 대조 결과를 반환하는 API 라우트",
  },

  // =========================================================================
  // L8_DOMAIN_LIBS — /scm 전용 타입·스키마·시드·도메인·클라이언트 유틸
  // =========================================================================
  "src/lib/scmDemoTypes.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "SCM_SHARED",
    counterpart: "src/lib/scmDemoDomain.ts",
    description:
      "식자재 구매관리 데모 전 계층 공용 타입·10단계 진행상태 상수·역할 코드 및 부트스트랩 페이로드 인터페이스를 정의하는 SSOT 모듈",
  },
  "src/lib/scmDemoSchema.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "SCM_SHARED",
    counterpart: "src/lib/scmDemoSeed.ts",
    description:
      "운영 erp_* 및 hr_sa_* 테이블과 분리된 scm_demo_* 17개 PostgreSQL 테이블·인덱스 멱등 생성 및 빈 스키마 시드 자동 적재를 수행하는 서버 모듈",
  },
  "src/lib/scmDemoSeed.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "SCM_SHARED",
    counterpart: "src/lib/scmDemoSchema.ts",
    description:
      "KST 기준일 상대 일자 기반으로 데모 조직 5곳, 공급업체 10곳, 페르소나 계정 10명, 원료·정규화 품목 26종, 복수 순위 단가, 상태별 발주 16건, SVG 거래명세서, 세금계산서 및 월마감 데이터를 적재·초기화하는 시드 모듈",
  },
  "src/lib/scmDemoDomain.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "SCM_SHARED",
    counterpart: "src/lib/scmDemoTypes.ts",
    description:
      "연락처 마스킹, 24시간·납기 경과 지연 산출, 과세·면세 금액 계산, 역할·소속 조직별 조회 범위 격리, 입고·반품 누적 재계산, 단가 소급 시뮬레이션 및 마감월 잠금 방어를 수행하는 도메인 모듈",
  },
  "src/lib/scmClientApi.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "SCM_SHARED",
    counterpart: "src/app/api/scm/action/route.ts",
    description:
      "식자재 구매관리 데모 클라이언트 API 호출 래퍼, 통화·수량 포맷팅, 배송가능요일 매칭 검증, 상태 배지 색상 매핑 및 멀티시트 엑셀(.xlsx) 다운로드 함수를 제공하는 유틸 모듈",
  },

  // =========================================================================
  // L9_DB_RPA_SCRIPTS — 명세 사전 모듈
  // =========================================================================
  "scripts/descriptions/scmDemoDescriptions.cjs": {
    layer: "L9_DB_RPA_SCRIPTS",
    menuId: "SPEC_SSOT",
    counterpart: "scripts/code_file_descriptions.cjs",
    description:
      "식자재 구매관리 데모 웹앱(/scm, /demo/purchase 및 /api/scm/*) 전 구성 파일의 계층·메뉴ID·대칭쌍·기능 명세를 정의하는 사전 모듈",
  },
};

module.exports = { SCM_DEMO_DESCRIPTIONS };

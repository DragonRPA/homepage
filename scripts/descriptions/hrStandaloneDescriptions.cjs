"use strict";

/**
 * /hr 독립형 인사·근태 웹앱(모바일 PWA + PC 통합 워크스페이스 + /api/hr/* + hr_sa_* 도메인) 기능 명세 사전
 * - 헌장 1.4조, 1.5조, 3.1조(금지 수식어 0건, 건조한 명사·동사 표준) 준수
 */
const HR_STANDALONE_DESCRIPTIONS = {
  // =========================================================================
  // L1_SHELL_SECURITY — /hr 진입 셸 및 PWA 매니페스트·서비스워커
  // =========================================================================
  "public/hr-manifest.json": {
    layer: "L1_SHELL_SECURITY",
    menuId: "HR_SHELL",
    counterpart: "src/app/hr/layout.tsx",
    description:
      "독립 인사·근태 웹앱 PWA 매니페스트. 시작 경로(/hr), 스코프(/hr), standalone 표시 모드, 테마 색상 및 아이콘 규격을 정의한다.",
  },
  "public/hr-sw.js": {
    layer: "L1_SHELL_SECURITY",
    menuId: "HR_SHELL",
    counterpart: "public/hr-manifest.json",
    description:
      "독립 인사·근태 모바일 웹앱 서비스 워커. /hr 앱 셸 정적 자산 캐싱 및 네트워크 장애 시 캐시 폴백 응답을 처리한다.",
  },
  "src/app/hr/hr-theme.css": {
    layer: "L1_SHELL_SECURITY",
    menuId: "HR_SHELL",
    counterpart: "src/app/hr/layout.tsx",
    description:
      "독립 인사·근태 웹앱 스타일시트. 웜 코튼 페이퍼·화이트 테마 토큰, 그림자 제거, 세로 레이블 스택, 39px 고밀도 그리드 및 인쇄 규칙을 정의한다.",
  },
  "src/app/hr/layout.tsx": {
    layer: "L1_SHELL_SECURITY",
    menuId: "HR_SHELL",
    counterpart: "public/hr-manifest.json",
    description:
      "독립 인사·근태 라우트 레이아웃. /hr-manifest.json 연결, 모바일 뷰포트 메타데이터 및 Apple 웹앱 속성을 설정한다.",
  },
  "src/app/hr/page.tsx": {
    layer: "L1_SHELL_SECURITY",
    menuId: "HR_SHELL",
    counterpart: "src/app/hr/components/mobile/HrMobileAppShell.tsx",
    description:
      "독립 인사·근태 메인 오케스트레이터 페이지. 세션 검증, /api/hr/bootstrap 로드, 모바일 PWA 표면과 PC 7메뉴 워크스페이스 간 동적 전환 및 지연 로딩을 제어한다.",
  },

  // =========================================================================
  // L2_UI_SHARED — /hr 공통 UI 컴포넌트
  // =========================================================================
  "src/app/hr/components/shared/HrSharedUi.tsx": {
    layer: "L2_UI_SHARED",
    menuId: "HR_SHARED",
    counterpart: null,
    description:
      "독립 인사·근태 공용 UI 모듈. 상태 배지(HrBadge), 세로 스택 입력 필드(HrField), 오류 표시 모달(HrErrorModal), 캔버스 자필 전자서명 패드(HrSignatureCanvas) 및 모바일 전용 바텀시트 선택기(HrMobileSelect)를 제공한다.",
  },
  "src/app/hr/components/shared/HrLocationMap.tsx": {
    layer: "L2_UI_SHARED",
    menuId: "HR_SHARED",
    counterpart: "src/app/hr/components/desktop/DesktopScheduleLocationView.tsx",
    description:
      "독립 인사·근태 공용 Leaflet 지도 컴포넌트. 사업장 GPS 중심점 마커와 허용반경 원 표시, 지도 클릭·마커 드래그 좌표 지정 및 모바일 현재 위치 대조 마커 표기를 제공한다.",
  },

  // =========================================================================
  // L3_UI_TABS — /hr PC 통합 워크스페이스 7대 메뉴 및 로그인 화면
  // =========================================================================
  "src/app/hr/components/desktop/HrLoginScreen.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_AUTH",
    counterpart: "src/app/api/hr/auth/login/route.ts",
    description:
      "독립 인사·근태 로그인 화면. PC·모바일 공통 개인 휴대전화번호 로그인(번호 입력 시 소속회사·부서·성명 사전 확인) 및 모바일 사용안내·부정방지 고지 표시를 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_ATTENDANCE_LEDGER",
    counterpart: "src/app/hr/components/mobile/MobileRecordsTab.tsx",
    description:
      "PC 근태 대시보드·대장 메뉴 뷰. 월별 출근·조퇴·퇴근 고밀도 그리드 조회, 확인필요 건 인라인 정상 확정, 수기 기록 보정, 엑셀 내보내기 및 대차 검증식을 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopScheduleLocationView.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_SCHEDULE_LOCATION",
    counterpart: "src/app/api/hr/schedules/route.ts",
    description:
      "PC 근무기준·근무지 설정 메뉴 뷰. 구성원 고정·순환 근무지 배정, 사업장 GPS 좌표·허용반경·사내 공인IP 관리 및 채용유형별 근로정책 설정을 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopApprovalInboxView.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_APPROVAL_INBOX",
    counterpart: "src/app/hr/components/mobile/MobileRequestTab.tsx",
    description:
      "PC 근태·전자결재함 메뉴 뷰. 연차·조퇴·외근·재택·초과근무 및 일반기안 목록 조회, 잔여연차 대조 상세 검토, 승인·반려 처리 및 기안서 작성을 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopOrgDirectoryView.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_ORG_DIRECTORY",
    counterpart: "src/app/hr/components/mobile/MobileDocsAndOrgTab.tsx",
    description:
      "PC 조직도·구성원 디렉토리 메뉴 뷰. 본사·자회사 관리 탭 연결, 회사별 부서 트리 편집, 구성원 인사카드 등록·수정 및 전사 공개 구성원 디렉토리 조회·엑셀 내보내기를 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopCompanyManagePanel.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_ORG_DIRECTORY",
    counterpart: "src/app/api/hr/organization/route.ts",
    description:
      "PC 본사·자회사 법인 관리 패널. 본사·자회사 등록·편집·삭제, 회사별 CI 이미지 등록·미리보기·삭제, 소속 사업장·임직원 수 집계 및 선택 회사별 엑셀(.xlsx) 임직원 일괄 업로드를 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopContractCertView.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_CONTRACT_CERT",
    counterpart: "src/app/hr/components/mobile/MobileDocsAndOrgTab.tsx",
    description:
      "PC 전자계약·증명서 메뉴 뷰. 근로계약서 양식 관리, 대상 구성원 일괄 계약 발송, 캔버스 전자서명 체결 확인 및 재직·경력증명서 발급·A4 인쇄를 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopPayrollSlipView.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_PAYROLL_SLIP",
    counterpart: "src/app/api/hr/payroll/route.ts",
    description:
      "PC 급여정산·명세서 메뉴 뷰. 근태 연동 월 급여·4대보험·원천세 산출, 수당·공제 보정, 지급·공제 대차 차액 검증, 정산 확정 및 급여명세서 배포·인쇄를 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopNoticeBoardRoomView.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_NOTICE_BOARD_ROOM",
    counterpart: "src/app/hr/components/mobile/MobileBoardTab.tsx",
    description:
      "PC 사내공지·게시판·회의실 메뉴 뷰. 독립 사내공지 열람명단 검증, 자유·부서 게시판 게시글 관리 및 회의실 시간대별 중복 방지 예약 매트릭스를 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopPermissionAdminView.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_PERMISSION_ADMIN",
    counterpart: "src/app/api/hr/permissions/route.ts",
    description:
      "PC 권한관리 독립 메뉴 뷰. 권한그룹 생성·수정·삭제, 그룹별 PC·모바일 메뉴 표시·편집 매트릭스 설정 및 임직원별 권한그룹 개별·일괄 지정을 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopWorkLocationAssignPanel.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_SCHEDULE_LOCATION",
    counterpart: "src/app/api/hr/schedules/route.ts",
    description:
      "PC 구성원 근무지 배정 서브패널. 회사·부서·출근유형(고정/순환/미지정)·근무지별 필터 조회 및 임직원 개별·일괄 고정(1곳)·순환(복수)·미지정 근무지 매핑을 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopLeaveCalendarDashboard.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_ATTENDANCE_LEDGER",
    counterpart: "src/app/api/hr/requests/route.ts",
    description:
      "PC 근태·연차관리 휴가·휴직 캘린더 대시보드. 전체·회사·부서·유형·결재상태 필터, 오늘 휴가·반차·휴직·주간 KPI, 월·주·일 캘린더와 장기 휴직 가로 바, 우측 표시안내·선택일·주간 현황 패널 및 휴가·휴직 신청 모달을 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopLeaveHistoryPanel.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_ATTENDANCE_LEDGER",
    counterpart: "src/app/api/hr/leaves/route.ts",
    description:
      "PC 근태 현황 연차 관리·사용이력 서브패널. 연도·회사·부서별 구성원 부여·사용·대기·잔여 연차 현황 조회, 개인별 연차 초기화, 사용이력 수기등록·취소복원 및 초기화 감사이력 조회를 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopAnnualLeaveRenewModal.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_ATTENDANCE_LEDGER",
    counterpart: "src/app/api/hr/leaves/route.ts",
    description:
      "PC 매년초 전 임직원 법정 연차 일괄갱신 검토·반영 모달. 근로기준법 회계연도 기준 입사일·근속연수별 기본연차·가산연차·비례연차 자동산출과 인사담당자 개별수정·특이사항 입력 및 일괄반영을 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopPersonnelMovementPanel.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_ORG_DIRECTORY",
    counterpart: "src/app/api/hr/movements/route.ts",
    description:
      "PC 조직·구성원 승진·부서전보 서브패널. 좌측 승진인사(대상자 행추가·승진 후 직급)와 우측 부서전보(본사·자회사 간 이동 포함, 회사·부서 선택) 분할 입력 및 하단 발령이력 조회·엑셀 내보내기를 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopDepartmentApproverPanel.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_ORG_DIRECTORY",
    counterpart: "src/app/api/hr/organization/route.ts",
    description:
      "PC 조직·구성원 조직별 결재자 지정 서브패널. 조직당 1명의 결재권자 지정·해제, 개별 적용 및 일괄 저장과 일반 구성원 지정 시 결재승인자 권한 자동 부여 연동을 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopApprovalLineDesignPanel.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_APPROVAL_INBOX",
    counterpart: "src/app/api/hr/approval-lines/route.ts",
    description:
      "PC 결재함 결재선 설계 서브패널. 제한조건(전사·회사·부서) 및 상신자(팀원·팀장) 조건별 1차·2차·3차 다단계 결재선 템플릿 생성·수정·삭제를 제공한다.",
  },

  // =========================================================================
  // L4_UI_SUBMODULES — /hr 임직원 모바일 PWA 셸 및 5대 하단 탭
  // =========================================================================
  "src/app/hr/components/mobile/HrMobileAppShell.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "HR_MOBILE_PWA",
    counterpart: "src/app/hr/page.tsx",
    description:
      "임직원 모바일 단말 PWA 앱 셸. 상단 사용자·PWA 설치·PC 전환 헤더와 하단 5탭(출퇴근·근태신청·근태기록·소통·내문서) 고정 내비게이션을 렌더링한다.",
  },
  "src/app/hr/components/mobile/MobilePunchTab.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "HR_MOBILE_PWA",
    counterpart: "src/app/api/hr/attendance/route.ts",
    description:
      "모바일 출퇴근 탭. GPS 반경 및 사내 공인IP 검증 상태 표시, 범위 외 사유 및 조퇴 사유 입력, 출근·조퇴·퇴근 등록 및 당일 기록 요약을 제공한다.",
  },
  "src/app/hr/components/mobile/MobileRequestTab.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "HR_MOBILE_PWA",
    counterpart: "src/app/hr/components/desktop/DesktopApprovalInboxView.tsx",
    description:
      "모바일 근태신청 탭. 부여·사용·잔여연차 요약 표시, 연차·반차·조퇴·외근·재택·초과근무·일반기안 상신 및 승인·대기·반려 상태 조회와 취소·결재 처리를 제공한다.",
  },
  "src/app/hr/components/mobile/MobileRecordsTab.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "HR_MOBILE_PWA",
    counterpart: "src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx",
    description:
      "모바일 근태기록 탭. 조회연월 선택, 주 52시간 누적 근로 게이지, 월간 근태 달력 및 일자별 출근·조퇴·퇴근 시각·근로시간·인증상태 원장 조회를 제공한다.",
  },
  "src/app/hr/components/mobile/MobileBoardTab.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "HR_MOBILE_PWA",
    counterpart: "src/app/hr/components/desktop/DesktopNoticeBoardRoomView.tsx",
    description:
      "모바일 소통 탭. 독립 사내공지 열람 및 열람확인 기록 처리, 자유·부서 사내게시판 게시글 조회 및 신규 게시글 등록 기능을 제공한다.",
  },
  "src/app/hr/components/mobile/MobileDocsAndOrgTab.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "HR_MOBILE_PWA",
    counterpart: "src/app/hr/components/desktop/DesktopContractCertView.tsx",
    description:
      "모바일 내문서·조직 탭. 근로계약서 캔버스 전자서명 제출, 월별 급여명세서 조회, 재직·경력증명서 발급·인쇄, 회의실 예약, 구성원 디렉토리 검색 및 관리자 근무지 설정 전환을 제공한다.",
  },
  "src/app/hr/components/mobile/MobileLocationManageSection.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "HR_MOBILE_PWA",
    counterpart: "src/app/hr/components/desktop/DesktopScheduleLocationView.tsx",
    description:
      "모바일 근무지 등록·편집 섹션. 모바일 단말 GPS 좌표 반영, 대화형 지도 중심점 지정, 주소 좌표검색, 허용반경·WiFi SSID 및 와일드카드(*) 공인IP 대역 저장을 제공한다.",
  },

  // =========================================================================
  // L6_API_ROUTES — /api/hr/** 독립 백엔드 API 라우트 (12개)
  // =========================================================================
  "src/app/api/hr/auth/login/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_AUTH",
    counterpart: "src/app/hr/components/desktop/HrLoginScreen.tsx",
    description:
      "GET으로 PC·모바일 휴대전화번호 입력 시 소속회사·부서·성명을 사전 조회하고, POST로 휴대전화번호·비밀번호 자격증명을 검증해 독립 세션 쿠키(dragonrpa_hr_session)를 발급하는 로그인 API 라우트",
  },
  "src/app/api/hr/auth/logout/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_AUTH",
    counterpart: null,
    description:
      "POST로 독립 세션 쿠키(dragonrpa_hr_session)를 만료 삭제하는 로그아웃 API 라우트",
  },
  "src/app/api/hr/auth/session/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_AUTH",
    counterpart: null,
    description:
      "GET으로 dragonrpa_hr_session 쿠키 서명 및 hr_sa_employees 재직 상태를 검증하고 접속 공인IP와 사용자 세션을 반환하는 API 라우트",
  },
  "src/app/api/hr/auth/switch/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_AUTH",
    counterpart: "src/app/hr/components/shared/HrAccountSwitchModal.tsx",
    description:
      "GET으로 전환 대상 재직 구성원 목록을 조회하고, POST로 총괄관리자·인사관리자의 테스트 계정 전환(SWITCH) 및 원래 계정 복귀(RESTORE)를 서명 쿠키(impersonatorUid)로 처리하는 API 라우트",
  },
  "src/app/api/hr/bootstrap/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_SHELL",
    counterpart: "src/app/hr/page.tsx",
    description:
      "GET으로 권한 스코프별 조직·구성원·출퇴근·결재·스케줄·근무지·공지·전자계약·증명서·급여·회의실 초기 데이터를 병렬 조회하고 비공개 필드를 분리 반환하는 API 라우트",
  },
  "src/app/api/hr/attendance/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_ATTENDANCE_LEDGER",
    counterpart: "src/app/hr/components/mobile/MobilePunchTab.tsx",
    description:
      "POST로 GPS 반경·공인IP 검증 기반 출근·조퇴·퇴근 기록, 범위 외 사유 저장, 확인필요 건 정상 확정 및 관리자 수기 기록 보정을 처리하는 API 라우트",
  },
  "src/app/api/hr/requests/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_APPROVAL_INBOX",
    counterpart: "src/app/hr/components/mobile/MobileRequestTab.tsx",
    description:
      "POST로 연차·반차·조퇴·외근·재택·초과근무·일반기안 상신, 사전 설계 결재선 기반 1~3차 순차 승인·반려 처리 및 대기 건 취소를 수행하는 API 라우트",
  },
  "src/app/api/hr/approval-lines/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_APPROVAL_INBOX",
    counterpart: "src/app/hr/components/desktop/DesktopApprovalLineDesignPanel.tsx",
    description:
      "GET으로 제한조건(회사·부서·팀원/팀장)에 부합하는 결재선 템플릿 및 단계별 결재자 미리보기를 조회하고, POST로 결재선 템플릿 저장·삭제를 처리하는 API 라우트",
  },
  "src/app/api/hr/leaves/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_ATTENDANCE_LEDGER",
    counterpart: "src/app/hr/components/desktop/DesktopLeaveHistoryPanel.tsx",
    description:
      "GET으로 연도별 구성원 연차 현황·사용이력·초기화 감사이력을 조회하고, POST로 개인별 연차 초기화(RESET_INDIVIDUAL)·수기등록(ADD_MANUAL_USAGE)·사용이력 취소복원(CANCEL_USAGE)을 처리하는 API 라우트",
  },
  "src/app/api/hr/schedules/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_SCHEDULE_LOCATION",
    counterpart: "src/app/hr/components/desktop/DesktopScheduleLocationView.tsx",
    description:
      "POST로 근무스케줄 템플릿 저장, 구성원별 근무스케줄 일괄 배정 및 출퇴근 허용 근무지(GPS 좌표·반경·공인IP) 저장·삭제를 처리하는 API 라우트",
  },
  "src/app/api/hr/organization/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_ORG_DIRECTORY",
    counterpart: "src/app/hr/components/desktop/DesktopOrgDirectoryView.tsx",
    description:
      "POST로 hr_sa_departments 부서 계층 저장·삭제 및 hr_sa_employees 구성원 인사카드·비밀번호 해시 등록·수정을 처리하는 API 라우트",
  },
  "src/app/api/hr/movements/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_ORG_DIRECTORY",
    counterpart: "src/app/hr/components/desktop/DesktopPersonnelMovementPanel.tsx",
    description:
      "GET으로 hr_sa_personnel_movements 승진·부서전보 발령이력을 조회하고, POST로 다수 대상자 승진인사(PROMOTE_BATCH) 및 본사·자회사 간 부서전보(TRANSFER_BATCH)를 트랜잭션 처리하는 API 라우트",
  },
  "src/app/api/hr/board/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_NOTICE_BOARD_ROOM",
    counterpart: "src/app/hr/components/mobile/MobileBoardTab.tsx",
    description:
      "POST로 독립 사내공지 및 자유·부서 게시판 게시글 작성, 공지 열람확인(hr_sa_board_reads) 기록 및 게시글 삭제를 처리하는 API 라우트",
  },
  "src/app/api/hr/contracts/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_CONTRACT_CERT",
    counterpart: "src/app/hr/components/desktop/DesktopContractCertView.tsx",
    description:
      "POST로 근로계약서 양식 저장, 다수 구성원 일괄 계약서 생성·발송, 캔버스 전자서명 체결 기록 및 재직·경력증명서 발급번호 채번 저장을 처리하는 API 라우트",
  },
  "src/app/api/hr/payroll/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_PAYROLL_SLIP",
    counterpart: "src/app/hr/components/desktop/DesktopPayrollSlipView.tsx",
    description:
      "POST로 월 근태·초과근무 연동 급여 및 4대보험·원천세 일괄 산출, 항목 보정 재계산, 정산 확정 및 급여명세서 배포 상태 전환을 처리하는 API 라우트",
  },
  "src/app/api/hr/rooms/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_NOTICE_BOARD_ROOM",
    counterpart: "src/app/hr/components/desktop/DesktopNoticeBoardRoomView.tsx",
    description:
      "POST로 회의실 마스터 저장, 동일 회의실 시간대 교차 중복 검증 기반 예약 등록 및 예약 취소를 처리하는 API 라우트",
  },
  "src/app/api/hr/permissions/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_PERMISSION_ADMIN",
    counterpart: "src/app/hr/components/desktop/DesktopPermissionAdminView.tsx",
    description:
      "POST로 권한그룹 등록·수정·삭제, 그룹별 PC·모바일 메뉴 표시·편집 권한 매트릭스 저장 및 임직원별 권한그룹 일괄 지정을 처리하는 API 라우트",
  },
  "src/app/api/hr/webauthn/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_ATTENDANCE_LEDGER",
    counterpart: "src/lib/hrWebAuthnClient.ts",
    description:
      "POST로 WebAuthn(지문·Face ID) 단말기 등록 챌린지·검증, 출퇴근 본인 생체인증 1회용 토큰 발급 및 관리자 기기 초기화를 처리하는 API 라우트",
  },

  // =========================================================================
  // L8_DOMAIN_LIBS — /hr 전용 도메인·세션·스키마·클라이언트 유틸 (5개)
  // =========================================================================
  "src/lib/hrStandaloneTypes.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "HR_SHARED",
    counterpart: "src/lib/hrStandaloneDomain.ts",
    description:
      "독립 인사·근태 웹앱 전 계층 공용 타입·상수·한글 레이블 매핑 및 부트스트랩 응답 인터페이스(HrBootstrapPayload)를 정의하는 SSOT 모듈",
  },
  "src/lib/hrStandaloneDomain.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "HR_SHARED",
    counterpart: "src/lib/hrStandaloneTypes.ts",
    description:
      "Haversine GPS 거리 계산, 공인IP 패턴 매칭, 출퇴근 인증 판정, 근로시간·연차 차감일수 산출, 4대보험·원천세 급여 계산 및 계약서 변수 치환을 수행하는 순수 도메인 모듈",
  },
  "src/lib/hrApprovalLineResolver.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "HR_APPROVAL_INBOX",
    counterpart: "src/app/api/hr/approval-lines/route.ts",
    description:
      "사전 설계 결재선 템플릿의 제한조건(전사·회사·부서·팀원/팀장) 판별 및 1차·2차·3차 실제 결재권자(팀장·인사담당자·대표이사·타부서장·특정인) 해석을 담당하는 서버 도메인 모듈",
  },
  "src/lib/hrStandaloneSession.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "HR_AUTH",
    counterpart: "src/lib/erpSessionToken.ts",
    description:
      "독립 인사·근태 웹앱 전용 HMAC-SHA256 세션 토큰(dragonrpa_hr_session) 서명·검증, 쿠키 헤더 생성 및 클라이언트 공인IP 추출을 제공하는 보안 모듈",
  },
  "src/lib/hrStandaloneSchema.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "HR_SHARED",
    counterpart: null,
    description:
      "기존 erp_* 테이블과 분리된 hr_sa_* 14개 PostgreSQL 테이블·인덱스 멱등 생성 및 부서·스케줄·근무지·테스트 계정·근태·공지·계약·급여 초기 시드를 초기화하는 서버 모듈",
  },
  "src/lib/hrClientApi.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "HR_SHARED",
    counterpart: null,
    description:
      "독립 인사·근태 클라이언트 fetch 오류 검증 래퍼(hrApiFetch), SheetJS 기반 엑셀(.xlsx) 내보내기(exportHrRowsToXlsx) 및 원화 통화 포맷 함수를 제공하는 유틸 모듈",
  },
  "src/lib/hrEmployeeImportService.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "HR_ORG_DIRECTORY",
    counterpart: "src/app/api/hr/organization/route.ts",
    description:
      "본사·자회사별 임직원 엑셀 일괄 업로드 트랜잭션 서비스. 사원코드 기준 UPSERT, 회사별 부서 자동 생성, 근무지 매칭 및 주민번호·계좌번호 마스킹 저장을 수행한다.",
  },
  "src/lib/hrWebAuthnClient.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "HR_MOBILE_PWA",
    counterpart: "src/app/api/hr/webauthn/route.ts",
    description:
      "삼성 갤럭시 지문 및 애플 아이폰 Face ID·Touch ID 출퇴근·근로계약 본인확인을 위한 브라우저 WebAuthn(navigator.credentials) 등록·검증 클라이언트 모듈",
  },
  "src/lib/hrRegulationTypes.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "HR_REGULATION",
    counterpart: "src/app/api/hr/regulations/route.ts",
    description:
      "규정·차수·조문 행(규정명, 조, 항, 명칭, 내용, 시행일, 삭제여부) 타입과 신구 조문 대조 결과 타입 및 차수 상태 라벨을 정의하는 모듈",
  },
  "src/lib/hrRegulationDomain.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "HR_REGULATION",
    counterpart: "src/app/hr/components/desktop/DesktopRegulationRevisionEditor.tsx",
    description:
      "조문 라벨, 조 단위 묶음, 신구 조문 대조(diff), 단어 단위 변경 표시, 조·항 추가·삭제·번호 이동 편집 함수 및 출력·PDF용 HTML 블록을 생성하는 순수 함수 모듈",
  },
  "src/lib/hrRegulationPdf.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "HR_REGULATION",
    counterpart: "src/lib/hrRegulationDomain.ts",
    description:
      "규정 전문과 신구 조문 대조표를 A4 쪽 단위로 나누어 PDF(jsPDF·html2canvas)로 내려받고 인쇄 창을 여는 클라이언트 모듈",
  },
  "src/lib/hrRegulationExcel.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "HR_REGULATION",
    counterpart: "src/app/hr/components/desktop/DesktopRegulationView.tsx",
    description:
      "규정 조문 엑셀 내보내기, 업로드 양식 내려받기 및 신규·개정 규정 엑셀 파싱(행키·조항 매칭)을 처리하는 클라이언트 유틸리티",
  },
  "src/lib/hrAnnualLeaveExcel.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "HR_APPROVAL",
    counterpart: "src/app/hr/components/desktop/DesktopLeavePromotionPanel.tsx",
    description:
      "회계연도 기준 전 임직원 연차 일괄 업데이트용 엑셀 양식(입사연도·근속·법정참고연차 포함) 생성 및 업로드 파일 파싱 유틸리티",
  },
  "src/app/api/hr/regulations/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_REGULATION",
    counterpart: "src/app/hr/components/desktop/DesktopRegulationView.tsx",
    description:
      "GET으로 규정 목록·차수별 조문·개정 이력·키워드 검색을 제공하고 POST로 규정 등록·수정·삭제, 개정 초안 생성·저장·시행·폐기를 처리하는 API 라우트",
  },
  "src/app/api/hr/settings/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_ATTENDANCE",
    counterpart: "src/app/hr/components/desktop/HrLoginScreen.tsx",
    description:
      "모바일 로그인 화면의 근태·단말기 이용 고지 문구 조회(GET) 및 인사담당자·관리자 편집 저장(POST)을 처리하는 API 라우트",
  },
  "src/app/api/hr/auth/change-password/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_AUTH",
    counterpart: "src/app/hr/components/shared/HrChangePasswordModal.tsx",
    description:
      "로그인된 임직원의 현재 비밀번호를 검증하고 새 비밀번호로 변경하며 초기 비밀번호 변경 플래그를 해제하는 API 라우트",
  },
  "src/app/hr/components/shared/HrChangePasswordModal.tsx": {
    layer: "L2_UI_SHARED",
    menuId: "HR_AUTH",
    counterpart: "src/app/api/hr/auth/change-password/route.ts",
    description:
      "PC와 모바일 공통으로 사용하는 임직원 비밀번호 변경 모달 컴포넌트",
  },
  "src/app/hr/components/shared/HrAccountSwitchModal.tsx": {
    layer: "L2_UI_SHARED",
    menuId: "HR_AUTH",
    counterpart: "src/app/api/hr/auth/switch/route.ts",
    description:
      "PC·모바일 공용 테스트 계정 전환 모달. 총괄관리자·인사관리자가 회사·역할·검색으로 재직 구성원을 선택해 해당 계정으로 전환하거나 원래 계정으로 복귀할 수 있게 한다.",
  },
  "src/app/api/hr/leave-promotions/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_APPROVAL",
    counterpart: "src/app/hr/components/desktop/DesktopLeavePromotionPanel.tsx",
    description:
      "1~3분기말 연차사용 촉진 안내 일괄 발송, 임직원 열람 확인 및 3분기말 잔여연차 사용계획서 제출을 처리하는 API 라우트",
  },
  "src/app/hr/components/desktop/DesktopLeavePromotionPanel.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_APPROVAL",
    counterpart: "src/app/hr/components/mobile/MobileRequestTab.tsx",
    description:
      "PC 결재함 내 연차사용 촉진 서브탭 패널. 1~3분기말 촉진 안내 일괄 발송, 열람·제출 현황 조회, 3분기말 잔여연차 사용계획서 입력·검토 및 엑셀 내보내기를 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopRegulationView.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_REGULATION",
    counterpart: "src/app/hr/components/mobile/MobileRegulationSection.tsx",
    description:
      "PC 규정관리 메뉴 뷰. 규정 조회·키워드 검색, 목차 이동, 규정 PDF 내려받기·출력, 개정 이력별 신구 조문 대조표 및 규정 등록·삭제를 제공한다.",
  },
  "src/app/hr/components/desktop/DesktopRegulationRevisionEditor.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "HR_REGULATION",
    counterpart: "src/app/hr/components/shared/HrRegulationCompareTable.tsx",
    description:
      "PC 규정 개정 편집 화면. 좌측 현행 조문과 우측 개정안을 나란히 배치하고 조·항 추가, 번호 변경, 삭제, 수정, 변경 행 배경색 표시, 초안 저장 및 개정 시행을 제공한다.",
  },
  "src/app/hr/components/shared/HrRegulationCompareTable.tsx": {
    layer: "L2_UI_SHARED",
    menuId: "HR_REGULATION",
    counterpart: "src/app/hr/components/desktop/DesktopRegulationRevisionEditor.tsx",
    description:
      "신설·개정·삭제 변경 구분을 배경색과 단어 단위 표시로 나타내는 신구 조문 대조 표 컴포넌트",
  },
  "src/app/hr/components/mobile/MobileRegulationSection.tsx": {
    layer: "L4_UI_SUBMODULES",
    menuId: "HR_REGULATION",
    counterpart: "src/app/hr/components/desktop/DesktopRegulationView.tsx",
    description:
      "모바일 규정 조회 섹션. 규정 선택, 장·조 접기·펼치기 조회 및 전 규정 키워드 검색 결과 표시를 제공한다.",
  },
  "src/lib/hrContractTemplates.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "HR_CONTRACTS_CERTS",
    counterpart: "src/app/api/hr/contracts/route.ts",
    description:
      "본사 정규직, 매장 정규직(수습), 변경계약서, 파트타임, 일용근로계약서 5종 및 비밀유지서약서(NDA) 1종 표준 양식 본문과 치환 변수를 정의하는 SSOT 모듈",
  },
  "src/lib/hrWeeklyApprovalService.ts": {
    layer: "L8_DOMAIN_LIBS",
    menuId: "HR_ATTENDANCE_LEDGER",
    counterpart: "src/app/api/hr/weekly-approvals/route.ts",
    description:
      "주간 팀장 승인 조직의 1주 단위 근무일수·휴일근무 집계 및 지난 1주 근로일 5일 초과 여부에 따른 대체휴무 가용일수·신청 자격 산출 도메인 서비스",
  },
  "src/app/api/hr/weekly-approvals/route.ts": {
    layer: "L6_API_ROUTES",
    menuId: "HR_ATTENDANCE_LEDGER",
    counterpart: "src/app/hr/components/desktop/DesktopWeeklyApprovalView.tsx",
    description:
      "주간 팀장 승인 조직 대상 1주 단위 근무내역 조회(GET) 및 팀장 단건·일괄 승인·반려·초기화 처리(POST) API 라우트",
  },
  "src/app/hr/components/desktop/DesktopWeeklyApprovalView.tsx": {
    layer: "L3_UI_TABS",
    menuId: "HR_ATTENDANCE_LEDGER",
    counterpart: "src/app/api/hr/weekly-approvals/route.ts",
    description:
      "휴일근무 조직 팀장 전용 주간 근태 승인 화면. 주간(월~일) 일별 출퇴근 현황, 근로일수, 휴일근무, 5일 초과 대체휴무 발생 집계 및 단건·일괄 승인 처리를 제공한다.",
  },

  // =========================================================================
  // L9_DB_RPA_SCRIPTS — 명세 사전 추가 파일
  // =========================================================================
  "scripts/descriptions/hrStandaloneDescriptions.cjs": {
    layer: "L9_DB_RPA_SCRIPTS",
    menuId: "SPEC_SSOT",
    counterpart: "scripts/code_file_descriptions.cjs",
    description:
      "독립 인사·근태 웹앱(/hr 및 /api/hr/*) 전 구성 파일의 계층·메뉴ID·대칭쌍·기능 명세를 정의하는 사전 모듈",
  },
};

module.exports = { HR_STANDALONE_DESCRIPTIONS };

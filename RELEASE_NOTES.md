# Release Notes

## [v0.7.7.Build.34] - 2026-12-31 16:20

### 🧾 임대 월 일괄 청구 생성
- **월 일괄 청구 (`RentalBatchBillingModal.tsx`, `RentalTab.tsx`, `api/erp/rental/billings/route.ts`)**:
  - `일할 매출정산 & 청구` 서브탭에 `월 일괄 청구` 버튼 추가
  - 정산월 기준 가동 중(ACTIVE) 임대계약 중 해당 월 청구가 없는 건을 조회하고 선택한 건을 한 번에 생성
  - `월중 출고 자산 포함`, `월중 반납 자산 포함`, `공급가액 0원` 계약은 확인 필요로 분류해 일괄 생성에서 제외하고 사유 표시
  - 생성 결과(성공·실패 건별 사유)를 모달에 표시하며, 단건 청구 생성 로직을 그대로 재사용해 중복 검사·감가상각 원가·품목 치환 규칙을 동일 적용
  - 미래 월 청구 생성 차단
  - 세금계산서는 기존 `발행 대기` 월 일괄 발행 사용

## [v0.7.7.Build.33] - 2026-12-31 15:57

### 📦 유통 입고 다품목 문서 입력 및 상품 신규 등록, 렌탈 계약 생성 경로 출고 등록 단일화
- **구매 입고 다품목 문서 (`TradeProductPurchaseModals.tsx`, `TradeTab.tsx`, `api/erp/trade/purchases/route.ts`)**:
  - 매입처·구매일자 1회 입력 후 상품 행을 추가해 수량·단가(또는 총액)로 입고 문서 1건 등록 (행별 단가/총액 방식, 정수단가 수량분할 유지)
  - 서버 `items` 배열 지원: 단일 트랜잭션으로 상품별 재고·원가 갱신 및 입고 문서 단위 감사로그 기록 (기존 단건 요청 호환 유지)
- **상품 신규 등록 (입고 모달 내)**:
  - 상품명·단위·기준 매입단가만 입력해 마스터에 등록하고 해당 행에 즉시 연결
- **렌탈 계약 생성 경로 단일화 (`RentalTab.tsx`, `page.tsx`)**:
  - 임대계약 대장의 `신규 임대계약` 버튼을 `출고 등록` 이동으로 변경 (계약 생성·자산 `RENTED` 전환·첫 청구는 출고 등록에서 처리)
  - 세금계산서 발행은 기존 `발행 대기` 월 일괄 발행 유지

## [v0.7.7.Build.32] - 2026-12-31 15:40

### 🔄 세금계산서 메뉴 복귀 및 발행 대기 탭 전환 시 미발행 청구 자동 재조회
- **Keep-Alive 활성 상태 전달 (`src/app/erp/page.tsx`)**:
  - `KeepAlivePane`이 `renderContent(menuKey, isActive)`를 호출하도록 확장하고 `TaxInvoiceTab`에 `isActive` prop 전달
- **미발행 청구 자동 동기화 (`TaxInvoiceTab.tsx`, `useTaxInvoiceController.ts`)**:
  - 다른 ERP 메뉴(임대·용역·판매)에서 청구를 등록한 뒤 `매입·매출 세금계산서`로 복귀할 때 미발행 청구와 발행 대장을 자동 재조회
  - `발행 대기` 서브탭 클릭 전환 시 미발행 청구 목록 자동 재조회

## [v0.7.7.Build.31] - 2026-12-31 15:36

### 📐 정기 용역료 청구·계약 모달 세금계산서 품목 명세 UI 겹침·잘림 개선
- **품목 명세 테이블 레이아웃 정비 (`ContractTaxInvoiceSection.tsx`)**:
  - `품목` 셀 내부 치환식 버튼(`{yyyy}년 {mm}월`, `{yymm}`)을 입력창 하단 컴팩트 칩 행으로 분리해 품목명 잘림 해소
  - `규격`(`w-36 min-w-[136px]`), `비고`(`min-w-[220px]`) 컬럼 폭 확장 및 입력창 `title` 툴팁 보강, 전 셀 `align-top` 정렬
  - 상단 헤더 바, `품목 행 추가` 버튼, 합계 요약 바에 `flex-wrap`/`whitespace-nowrap` 적용으로 겹침 방어
- **청구·계약 모달 너비 통일 (`ServiceBillingModal.tsx`, `ServiceAddContractModal.tsx`, `ServiceEditContractModal.tsx`)**:
  - 모달 최대 너비를 `max-w-6xl`로 확장·통일하고 청구 3열 입력 그리드 반응형(`grid-cols-1 sm:grid-cols-3`) 및 배지·버튼 줄바꿈 방지 보강

## [v0.7.7.Build.30] - 2026-12-31 15:25

### 🧹 정기 용역료 청구 생성 시 당월 이전 퇴사자 표시 제외
- **당월 이전 퇴사자 판별 헬퍼 추가 (`erpHrLaborDomain.ts`)**:
  - `isServiceEmployeeLeftBeforeMonth(leaveDateStr, targetYearMonth)` 추가 — 퇴사일이 청구 기준월 `YYYY-MM-01` 이전이면 제외, 당월 퇴사자는 일할 정산 대상으로 유지
- **청구 생성 모달 및 템플릿 동기화 (`ServiceBillingModal.tsx`, `useServiceTabController.ts`)**:
  - 투입인원 입퇴사 일할계산 배지·월 기본합계·산식 안내 및 초과근무수당 합산 내역에서 당월 이전 퇴사자 제외
  - 계약 마스터의 `assignedEmployees` 원본 데이터는 과거 월 청구 이력 보존을 위해 유지

## [v0.7.7.Build.29] - 2026-12-30 14:32

### 🔀 `/hr` 독립 프로젝트(`onedata-hr`) 이관 완료 — 코드·DB 정리 및 자동 리다이렉트 적용
- **자동 리다이렉트 (`middleware.ts`)**:
  - `/hr` 및 `/hr/*` 요청(쿼리스트링 포함)을 **`https://hr-onedata.vercel.app/hr`**로 `307` 자동 리다이렉트하고 기존 `/api/hr/*` 미들웨어 분기 제거
- **`/hr` 코드 파일 78개 및 DB 테이블 32개 정리**:
  - `src/app/hr/**`, `src/app/api/hr/**`, `src/lib/hr*.ts`, `public/hr-manifest.json`, `public/hr-sw.js`, `scripts/descriptions/hrStandaloneDescriptions.cjs` 제거
  - 명세 스크립트(`generate_code_file_spec.cjs`, `code_file_descriptions.cjs`) 및 코드 명세 SSOT 동기화 완료 (ERP 대상 320개 파일)
  - DB 분리 완료 확인 후 이 프로젝트 Supabase DB의 `hr_sa_*` 32개 테이블 사전 백업 및 `DROP CASCADE` 정리 완료

## [v0.7.7.Build.28] - 2026-12-30 09:32

### 📍 `/hr` 모바일 위치 권한 거부 시 OS별 허용 안내 시트 적용 및 실내 측위 자동 폴백
- **위치 확인 실패 개선 (`MobilePunchTab.tsx`)**:
  - `User denied Geolocation` 영문 오류 팝업 대신 OS·브라우저별(iOS Safari / 안드로이드 Chrome / 카카오톡·네이버 인앱) 위치 권한 허용 순서와 **`다시 위치 확인`** 버튼이 포함된 안내 바텀시트 표출
  - 실내 GPS 타임아웃·수신 불가 시 저전력(Wi-Fi·기지국) 측위로 1회 자동 재시도 추가
- **모바일 비밀번호 권장 배너 정리 (`HrMobileAppShell.tsx`)**:
  - 초기 비밀번호 권장 배너 내 중복 노출되던 `전환` 버튼 제거

## [v0.7.7.Build.27] - 2026-12-30 09:10

### 🔐 `/hr` 지문·Face ID 미등록 단말 출퇴근 시 기기별 등록 안내 및 재시도 적용
- **단말 생체인증 가용성 비파괴 점검 (`hrWebAuthnClient.ts`, `MobilePunchTab.tsx`)**:
  - 출근·퇴근 등록 시 `PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()`로 기기 생체인증 등록 여부를 오류 없이 점검
  - 지문·Face ID 미등록 단말인 경우 오류 팝업 대신 OS별(아이폰 Face ID·Touch ID / 안드로이드 지문·생체 인식) 설정 등록 방법과 **`다시 시도`** 버튼이 포함된 안내 바텀시트 표출

## [v0.7.7.Build.26] - 2026-12-30 09:05

### 🔔 `/hr` 연차사용촉진 노출 기간(시작일·종료일) 트리거 제어, 2026년 테스트 안내 내림 및 모바일 근태신청 하단 겹침 수정
- **연차사용촉진 노출 기간 트리거 제어 (`hrStandaloneSchema.ts`, `hrStandaloneTypes.ts`, `/api/hr/leave-promotions`, `/api/hr/bootstrap`, `DesktopLeavePromotionPanel.tsx`, `MobilePunchTab.tsx`, `MobileRequestTab.tsx`)**:
  - `hr_sa_leave_promotions`에 `display_start_date`, `display_end_date` 컬럼을 신설하여, 설정된 노출 기간(`시작일 <= 오늘 <= 종료일`)에만 모바일 출퇴근·근태신청 화면에 연차촉진 안내가 자동 노출되도록 변경
  - PC `연차사용 촉진`에 **`노출 기간 설정`** 모달(`기간 저장` / `안내 내리기(비노출)`) 및 일괄 발송 시 노출 시작일·종료일 입력란 추가
  - 2026년도 테스트 연차사용촉진 데이터 및 공지글 DB 정리 완료
- **모바일 `근태신청` 하단 `신청 취소` 버튼 겹침 수정 (`MobileRequestTab.tsx`)**:
  - 고정된 `결재 상신` 하단 바에 마지막 신청 카드의 `신청 취소` 버튼이 가려지지 않도록 목록 최하단 여백(`h-20`) 배치

## [v0.7.7.Build.25] - 2026-12-30 08:53

### 📲 `/hr` 모바일 근태신청 `결재 상신` 버튼 하단 고정
- **상신 버튼 항상 표시 (`MobileRequestTab.tsx`)**:
  - 근태신청 탭의 `결재 상신`(전결 시 `전결 승인 등록`) 버튼을 하단 탭 바로 위에 고정하여 입력 양식을 스크롤해도 항상 노출

## [v0.7.7.Build.24] - 2026-12-30 08:52

### 🎨 `/hr` 모바일 UI 디자인·테마 개편(네이비 배경·블루 강조, 로그인 및 전 메뉴 공통) 및 출근 체크 순서 안내 추가
- **모바일 표면 색상 토큰 교체 (`hr-theme.css`, `layout.tsx`, `hr-manifest.json`)**:
  - 배경 `#000000` → 네이비 `#0b1220`, 강조색 `#3b82f6`, 글자 `#e8edf7`, 보조 글자 `#8d99b0`, 구분선 `#25324b`, 카드 `#121c30`, 입력창 `#0f1a2e`로 변경하여 하단 탭·출퇴근·근태신청·내 기록·소통·내 문서 등 모바일 전 메뉴에 동일 적용
  - 입력창·선택기 44px 높이 및 10px 라운드, 버튼 40px 및 10px 라운드, 패널·목록 12px 라운드 적용, 상태바 `theme-color`·PWA `theme_color`·`background_color` 동일 색상 반영
- **모바일 로그인 화면 재구성 (`HrLoginScreen.tsx`)**:
  - 아이콘 입력창(휴대전화번호·비밀번호), 소속회사·부서·성명·CI 확인 카드, 초기 비밀번호 안내 배너, `주요 서비스 안내` 4항목 카드, 설정 문구 기반 `이용 및 보안 안내` 체크 목록 카드 적용
- **출근 체크 순서 안내 추가 (`MobilePunchTab.tsx`)**:
  - 출퇴근 탭 상단(출근 전)에 `1. 위치 확인 버튼을 눌러 근무지 여부를 확인`, `2. 근무지 확인 후 '출근'을 클릭` 순서 안내 배너 표시, 출근 기록 후 자동 숨김

## [v0.7.7.Build.23] - 2026-12-30 08:33

### 📅 `/hr` 주간 근태 승인 기본 조회 주간을 오늘이 포함된 주(이번 주)로 변경
- **주간 근태 승인 기본 주간 전환 (`/api/hr/weekly-approvals`, `DesktopWeeklyApprovalView.tsx`)**:
  - `GET /api/hr/weekly-approvals` 기본 주간을 지난 주(`getKstPreviousWeekRange`)에서 오늘이 포함된 **이번 주(`getKstWeekRange`)**로 변경하고, 상단 단축 버튼 레이블을 **`이번 주`**로 변경

## [v0.7.7.Build.22] - 2026-12-30 08:26

### 🛠️ `/hr` 근무지 설정 목록 테이블과 하단 요약 바 UI 겹침 수정
- **스크롤 컨테이너 높이 제약 및 감사 바 고정 (`DesktopScheduleLocationView.tsx`)**:
  - `근무기준·근무지` → `출퇴근 근무지·사내IP 설정` 및 `채용유형 근로정책` 2단 레이아웃에 `min-h-0 overflow-hidden`과 좌·우 패널 독립 스크롤(`h-full min-h-0 overflow-auto`)을 적용하여, 다수 근무지 행이 하단 요약 바(`등록 근무지 N개소`)와 겹치는 현상 해결

## [v0.7.7.Build.21] - 2026-12-30 08:21

### 📲 `/hr` PC 앱 설치 버튼 숨김 및 모바일 원탭 설치·OS별 설치 안내 시트 적용
- **PC 상단 헤더 `앱 설치` 버튼 제거 (`page.tsx`)**:
  - PC 브라우저 상단 헤더에서 불필요한 `앱 설치` 버튼 완전 제거
- **모바일 `설치` 버튼 동작 개선 (`page.tsx`, `hr-manifest.json`)**:
  - 이미 홈 화면 앱(`standalone`)으로 실행 중인 경우에만 숨기고, 모바일 브라우저 접속 시 `설치` 버튼 상시 표시
  - Android Chrome·삼성인터넷에서 `beforeinstallprompt` 수신 시 즉시 네이티브 앱 설치 팝업 호출, iOS Safari·카카오톡/네이버 인앱 브라우저 등에서는 OS별 홈 화면 추가 단계 안내 바텀시트 표출

## [v0.7.7.Build.20] - 2026-12-30 08:08

### 📅 `/hr` 출퇴근 현황 조회 조건을 기간(시작일·종료일, 기본값 오늘)으로 개편
- **출퇴근 현황 기간 조회 UI 및 서버 쿼리 연동 (`DesktopAttendanceLedgerView.tsx`, `page.tsx`, `/api/hr/bootstrap`)**:
  - `근태·연차관리` → `출퇴근 현황` 상단 `조회연월` 필터를 **`시작일` ~ `종료일`** 기간 필터로 변경하고, 기본값을 **오늘(Today)**로 적용
  - `/api/hr/bootstrap`에 `startDate`·`endDate` 범위 조회 지원 추가(월 경계를 넘는 기간 조회 가능, 모바일 월간 달력 조회 호환 유지) 및 엑셀 내보내기 파일명에 기간 반영

## [v0.7.7.Build.19] - 2026-12-29 16:49

### 🖼️ `/hr` 회사별 CI 이미지 등록 및 PC·모바일·로그인 화면 표시 개편
- **DB·API 회사별 CI 저장 지원 (`hrStandaloneSchema.ts`, `/api/hr/organization`, `/api/hr/bootstrap`, `/api/hr/auth/login`, `hrStandaloneTypes.ts`)**:
  - `hr_sa_companies.ci_image_data_url` 컬럼 신설 및 `SAVE_COMPANY`·`SAVE_COMPANY_CI` 저장·삭제 API 구현 (`PNG·JPG·WebP·SVG`, 2MB 이하)
- **조직관리 CI 등록 UI (`DesktopCompanyManagePanel.tsx`)**:
  - `조직·인사관리` → `본사·자회사 관리`에서 회사별 CI 파일 직접 업로드·변경·삭제, 밝은/어두운 배경 2분할 미리보기 및 회사 목록 썸네일 지원
- **PC·모바일·로그인 화면 CI 표시 (`page.tsx`, `HrMobileAppShell.tsx`, `HrLoginScreen.tsx`)**:
  - PC 상단 헤더, 모바일 상단 헤더(다크 배경 가독성 배지 적용), 로그인 휴대전화번호 확인 카드에 소속 회사 CI 자동 표시

## [v0.7.7.Build.18] - 2026-12-29 16:12

### 📱 `/hr` 모바일 전용 바텀시트 선택기(`HrMobileSelect`) 전면 적용
- **모바일 커스텀 바텀시트 선택기 신설 (`HrSharedUi.tsx`)**:
  - 브라우저 기본 `<select>` 팝업을 대체하는 다크 테마 전용 하단 바텀시트 선택기(`HrMobileSelect`) 구현 (`48px` 터치 영역, 상단 드래그 핸들, 섹션 그룹 구분, 보조 설명, 선택 체크 배지, 안전영역 패딩)
- **모바일 웹앱 전체 11개 선택기 일괄 교체 (`MobileRequestTab.tsx`, `MobilePunchTab.tsx`, `MobileBoardTab.tsx`, `MobileRegulationSection.tsx`, `MobileDocsAndOrgTab.tsx`, `MobileLocationManageSection.tsx`)**:
  - 신청유형(`연차·반차` / `휴무 신청` / `휴직 신청` / `근무·일반` 4그룹), 결재선·결재자, 출퇴근 근무지, 게시판 구분, 사내규정, 급여 귀속연월, 증명서 구분, 회의실, 근무지 회사·사용상태 선택기 전면 적용
- **운영 DB 테스트 결재 데이터 정리**:
  - 테스트용 결재 대기 22건 및 결재 완료 143건(`hr_sa_requests` 총 165건) 정리 완료

## [v0.7.7.Build.17] - 2026-12-29 15:59

### 🧹 `/hr` 개인별 근무스케줄 제거 개편 및 전체 시스템 조퇴 UI·로직 전면 제거
- **개인별 근무스케줄 표시·배정 UI 제거 및 3계층 근로조건 엔진 개편 (`MobilePunchTab.tsx`, `DesktopScheduleLocationView.tsx`, `DesktopOrgDirectoryView.tsx`, `DesktopAttendanceLedgerView.tsx`, `hrStandaloneDomain.ts`)**:
  - 모바일 출퇴근 화면의 개인별 근무스케줄 시간 표시 제거
  - PC `근무기준·근무지`의 `구성원 근무스케줄 배정` 서브탭 제거 (`구성원 근무지 배정` 기본 탭으로 전환), 인사카드 편집 드롭다운 및 구성원 디렉토리·근태 엑셀의 `근무스케줄` 컬럼 제거
  - `resolveEffectiveWorkRule`을 `1.개별계약 → 2.사업장 기준 → 3.채용유형 정책 → 4.기본표준` 3계층으로 단순화하여 수시 교대·변동 지점에서도 오류 없이 동작하도록 개편
- **전체 시스템 `조퇴` 전면 제거 (`attendance/route.ts`, `bootstrap/route.ts`, `MobilePunchTab.tsx`, `MobileRecordsTab.tsx`, `DesktopAttendanceLedgerView.tsx`, `DesktopApprovalInboxView.tsx`, `DesktopOrgDirectoryView.tsx`, `HrLoginScreen.tsx`, `layout.tsx`)**:
  - 반차 신청 후 정상 퇴근 처리 정책에 따라 퇴근 시 자동 조퇴 판정 제거 및 PC·모바일 전 화면의 조퇴 상태·버튼·컬럼·신청 옵션·사유 표시 일괄 제거
- **운영 DB 테스트 임시 계정 정비**:
  - 테스트용 임시 계정 6명(`TEST-HR-001`, `TEST-APR-001`, `TEST-EMP-001~004`) 삭제 (개발자 `이정용` 계정 유지, 실 재직 114명 정비)

## [v0.7.7.Build.16] - 2026-12-29 15:45

### 📱 `/hr` PC·모바일 공통 휴대전화번호 로그인 통일 및 소속회사·부서·성명 사전 표시
- **PC·모바일 로그인 단일화 (`HrLoginScreen.tsx`, `/api/hr/auth/login`)**:
  - PC 로그인도 모바일과 동일하게 개인 휴대전화번호(`010-0000-0000` 자동 포맷)로 로그인하도록 통일
  - 휴대전화번호 입력 시 `GET /api/hr/auth/login?phone=...`로 소속회사·부서·성명을 사전 표시하여 오입력 방지

## [v0.7.7.Build.15] - 2026-12-29 15:35

### 📅 `/hr` 휴가·휴직 캘린더 대시보드, 휴무·휴직 6종 추가 및 모바일 휴대전화번호 로그인 개편
- **휴무·휴직 신청 유형 6종 추가 (`hrStandaloneTypes.ts`, `/api/hr/requests`, `/api/hr/leaves`, `DesktopApprovalInboxView.tsx`, `MobileRequestTab.tsx`)**:
  - 휴무신청 3종(`출산휴가`, `병가`, `병역(예비군)`) 및 휴직신청 3종(`육아휴직`, `병역휴직`, `병가휴직`)을 PC·모바일·API·연차 사용이력에 일괄 반영 (연차 미차감 `0일` 처리)
- **휴가·휴직 캘린더 대시보드 신설 (`DesktopLeaveCalendarDashboard.tsx`, `DesktopAttendanceLedgerView.tsx`)**:
  - `근태·연차관리` → **`휴가·휴직 캘린더`** 서브탭 추가
  - `전체 회사 → 회사(본사/자회사) → 부서 → 유형 구분 → 결재 상태` 계층 필터, 상단 4대 KPI(`오늘 휴가`, `오늘 반차`, `휴직 중`, `이번 주 휴가`), `월/주/일` 캘린더 및 장기 휴직 가로 스팬 바, 우측 3단 요약 패널 및 빠른 신청 모달 구현
- **모바일 휴대전화번호 로그인·오입력 방지 및 테스트 선택 계정 제거 (`HrLoginScreen.tsx`, `/api/hr/auth/login`, `page.tsx`)**:
  - 모바일 로그인 ID를 개인 휴대전화번호(`010-0000-0000` 자동 하이픈 포맷)로 변경하고, 번호 입력 시 `GET /api/hr/auth/login?phone=...`로 소속회사·부서·성명을 사전 표시하여 오입력 방지
  - 로그인 화면에 임시 노출되던 테스트 선택 로그인 계정 목록(PC·모바일 공통) 전면 제거

## [v0.7.7.Build.14] - 2026-12-28 13:50

### 🔀 `/hr` 총괄·인사관리자 테스트 계정 전환 및 전환 시 메뉴 노출 구조 즉시 반영
- **테스트 계정 전환 보안 세션·API (`hrStandaloneSession.ts`, `/api/hr/auth/switch`, `/api/hr/bootstrap`)**:
  - `HttpOnly` 서명 쿠키에 `impersonatorUid`·`impersonatorName` 보존, 총괄관리자(`ADMIN`/`SYS_ADMIN`)·인사관리자(`HR_MANAGER`/인사 직책) 전용 재직 구성원 계정 전환(`SWITCH`) 및 원래 계정 복귀(`RESTORE`) API 구현
- **PC·모바일 공용 전환 UI 및 메뉴 노출 구조 즉시 동기화 (`HrAccountSwitchModal.tsx`, `page.tsx`, `HrMobileAppShell.tsx`)**:
  - PC·모바일 헤더에 `계정 전환` 버튼 및 전환 중 상단 복귀 배너 추가 (회사·역할·검색 필터 1클릭 전환)
  - 계정 전환 완료 시 대상 사용자의 `myMenuPermissions` 기준 PC 사이드 메뉴·모바일 하단 탭·활성 화면을 동일 렌더 프레임에서 즉시 재마운트(`key={user.id}`)하여 이전 관리자 화면 잔존 없이 즉시 반영

## [v0.7.7.Build.13] - 2026-12-28 13:22

### 📱 `/hr` 모바일 기종 무관 능동 적응 레이아웃 적용 및 엑셀 내보내기 3개 메뉴 누락 컬럼 보완
- **모바일 기종·화면 크기 무관 능동 적응 레이아웃 (`hr-theme.css`, `HrMobileAppShell.tsx`, `page.tsx`)**:
  - `window.visualViewport` 실시간 감지로 385px 미만 소형·큰글꼴 단말에서 상단 헤더 여백·버튼 표기 자동 압축 및 `overflow-x-hidden`·`100dvh`·`text-size-adjust: 100%` 적용
  - 모바일 입력창(`input`/`select`/`textarea`) `font-size: 16px` 고정으로 iOS Safari 터치 자동 확대(zoom-in) 원천 차단
  - 상·하단 `env(safe-area-inset-top/bottom)` 패딩 적용 및 터치 모바일 단말 감지 보완
- **엑셀 내보내기 3개 메뉴 누락 컬럼 보완 (`DesktopApprovalInboxView.tsx`, `DesktopOrgDirectoryView.tsx`, `DesktopPayrollSlipView.tsx`)**:
  - `전자결재함`: `회사`, `결재선`, `결재단계`, `단계별결재내역` 컬럼 추가 및 기간 필터 연동 파일명 반영
  - `전사 구성원 디렉토리`: `회사`, `재직상태`, `권한그룹`, `배정근무지` 컬럼 추가
  - `급여관리`: `회사` 컬럼 추가

## [v0.7.7.Build.12] - 2026-12-28 11:50

### 🗂️ `/hr` 전자결재함 권한별 조회 스코프·기간필터·미결재 기본값 적용 및 좌측 주메뉴 포괄명칭 개편
- **전자결재함 3단계 권한별 조회 스코프 (`/api/hr/bootstrap`, `hrStandaloneTypes.ts`)**:
  - 총괄관리자(`ADMIN`/`SYS_ADMIN`)·인사관리자(`HR_MANAGER`/인사 직책): 본사 및 자회사 전체 조회
  - 부서장(조직 결재자 `leader_employee_id` 및 일반 `MANAGER`): 본인 조직 구성원 상신 + 본인 상신 + 본인 지정 결재 건만 조회
  - 기안자(일반 임직원): 본인 상신 건(+ 타부서 특정인 결재 지정 건)만 조회
- **전자결재함 기간 필터·미결재 기본값·승인 선택 표시 (`DesktopApprovalInboxView.tsx`, `MobileRequestTab.tsx`)**:
  - `결재상태` 기본값을 **`미결재 (대기)`**로 변경하고, PC 상단에 **`승인 포함`** 체크박스·`기간 시작일~종료일` 필터·총괄/인사관리자 전용 `회사` 필터 및 `회사` 컬럼 추가
- **좌측 사이드 주메뉴 9종 포괄명칭 통일 (`hrStandaloneTypes.ts`)**:
  - `사내소통·규정` · `조직·인사관리` · `근무기준·근무지` · `근태·연차관리` · `전자결재관리` · `계약·제증명` · `급여관리` · `규정개정관리` · `권한관리` (권한관리 메뉴 매트릭스 동기화)

## [v0.7.7.Build.1] - 2026-12-24 16:40

### 🔀 `/hr` 사전 설계 다단계 결재선(1~3차), 조직별 단일 결재자 지정 및 승진·부서전보 구현
- **사전 설계 결재선 및 1~3차 순차 승인 엔진 (`hr_sa_approval_line_templates`, `hrApprovalLineResolver.ts`, `/api/hr/approval-lines`, `/api/hr/requests`, `DesktopApprovalLineDesignPanel.tsx`, `DesktopApprovalInboxView.tsx`, `MobileRequestTab.tsx`)**:
  - `결재함` → **`결재선 설계`** 서브탭 신설: `결재선 명`, `제한조건(전사·특정 회사·특정 부서)`, `상신자(전체·팀원·팀장)`, `1차·2차·3차 결재자(팀장·인사담당자·대표이사·타부서장·타부서 특정인)` 사전 설계 지원
  - 기본 결재선 4종(`팀원의 연차`, `팀장의연차1 (팀장 전결)`, `팀장의연차2 (인사담당자)`, `팀장의연차3 (대표이사)`) 자동 시드
  - PC·모바일 상신 시 상신자의 소속(회사·부서) 및 팀원/팀장 제한조건에 부합하는 결재선만 노출되며, 선택한 결재선의 1~3차 실제 결재권자를 즉시 미리보기 후 순차 승인(`1차 승인 → 2차 대기 → 3차 예정`) 진행
- **조직별 단일 결재자 지정 (`DesktopDepartmentApproverPanel.tsx`, `/api/hr/organization`)**:
  - `조직·구성원` → **`조직별 결재자 지정`** 서브탭 신설: 조직당 결재권자 1명 지정·해제 및 일괄 저장, 일반 구성원 지정 시 `MANAGER` 권한 자동 부여 및 결재 상신 시 소속 조직 결재자 자동 매핑
- **임직원 승진·부서전보 (`hr_sa_personnel_movements`, `/api/hr/movements`, `DesktopPersonnelMovementPanel.tsx`, `DesktopOrgDirectoryView.tsx`)**:
  - `조직·구성원` → **`승진·부서전보`** 서브탭 신설: 좌측 `승진인사`(대상자 행추가 → 승진 후 직급), 우측 `부서전보`(본사↔자회사·자회사간 이동 포함, 회사·부서 선택) 2분할 구성 및 승진→전보 대상자 복사 연계, 하단 발령 이력 조회·엑셀 내보내기 제공

## [v0.7.6.Build.2] - 2026-12-24 16:00

### 📅 `/hr` `연차 일괄갱신` 버튼명 변경 및 비례연차 0.5/1일 반올림 규칙 적용
- **버튼·모달 명칭 변경 (`DesktopLeaveHistoryPanel.tsx`, `DesktopAnnualLeaveRenewModal.tsx`)**:
  - `매년초 연차 일괄갱신` → **`연차 일괄갱신`**으로 통일
- **비례연차 소수점 처리 규칙 기본값 변경 (`hrStandaloneDomain.ts` — `HALF_STEP_UP`)**:
  - 전년도 중도 입사자 비례연차(`15 × 재직일수 ÷ 365/366`) 소수점 값이 `0.5` 미만이면 `0.5일`, `0.5` 이상이면 `1일`로 산출 (만 1년 이상 근속자 `15 + floor((만 근속연수 - 1) ÷ 2)`, 최대 25일 상한 유지)

## [v0.7.6.Build.1] - 2026-12-24 15:35

### 📅 `/hr` 근로기준법 회계연도 기준 매년초 전 임직원 연차 일괄갱신 및 개별수정 검토 기능 구현
- **법정 연차 자동산출 SSOT (`hrStandaloneDomain.ts` — `calculateFiscalYearAnnualLeave`)**:
  - 노동OK(`nodong.kr/AnnuaVacationCal`) 및 근로기준법 제60조 회계연도(매년 1월 1일) 기준 로직 구현
  - 당해연도 입사자(`0일`, 월차 별도), 전년도 중도입사자 비례연차(`15 × 재직일수/전년도총일수`, 정수 올림·0.5일 올림·소수1자리 반올림 선택), 만 1년 이상 기본 15일 + 만 3년차부터 매 2년마다 +1일 가산 (최대 25일 상한)
- **전 임직원 연차 일괄갱신 API (`POST /api/hr/leaves` — `BULK_RENEW_ANNUAL_LEAVE`)**:
  - 선택 전 임직원의 부여연차를 단일 트랜잭션으로 일괄 갱신하고, 개인별 법정 산출근거 및 인사담당자 개별수정·특이사항 사유를 `hr_sa_leave_reset_logs`(`ANNUAL_RENEW`)에 무누락 기록
- **PC `근태 현황` → `연차 관리·사용이력` 일괄갱신 검토 모달 (`DesktopAnnualLeaveRenewModal.tsx`, `DesktopLeaveHistoryPanel.tsx`)**:
  - 상단 **`매년초 연차 일괄갱신`** 버튼 추가, 갱신 기준연도·비례연차 소수점 처리·회사·변동/개별수정/확인필요 필터 제공
  - 전 구성원의 입사일·현재부여·법정산출·산출근거를 한 화면에서 검토하고, 특이사항(육아휴직·무급휴직·경력인정 등) 대상자의 **`최종 적용(일)`**과 **`특이사항·개별조정 사유`**를 인라인 수정 후 일괄반영

## [v0.7.5.Build.3] - 2026-12-24 15:28

### ✅ `/hr` 연차·근태 상신 오류 보완 및 전결자 `차상위권자 상신` vs `셀프결재` 선택 개편
- **전결자 결재 방식 선택 (`POST /api/hr/requests`, `DesktopApprovalInboxView.tsx`, `MobileRequestTab.tsx`)**:
  - 기존 관리자·팀장 상신 시 무조건 즉시 셀프결재(`APPROVED`)되던 구조를 개편하여, 상신 화면(PC·모바일 공통)에서 **`차상위권자 상신`**과 **`셀프결재 (전결)`** 중 선택할 수 있도록 변경
  - `차상위권자 상신` 선택 시 본인 제외 차상위 결재권자 지정 가능(`PENDING` 상태 상신, 본인 임의 승인 차단 및 지정 결재자·총괄관리자 승인 권한 검증)
  - 일반 임직원은 셀프결재 원천 차단(`403`) 및 결재자 지정 상신 지원
- **연차 상신 오류 원인 제거 및 검증 강화 (`POST /api/hr/requests`, `DesktopApprovalInboxView.tsx`)**:
  - 반차(`오전반차`/`오후반차`)·조퇴 신청 시 PC·서버 모두 종료일을 시작일과 자동 동기화하고 시간(4h)을 일관 정규화
  - 잔여 연차 검증 시 승인(`APPROVED`) + 결재대기(`PENDING`) 합산 가용 일수 검증 및 동일 기간 중복 연차 신청 차단(`409`) 추가, 승인(`DECIDE`) 시점 잔여 연차 재검증 추가
  - PostgreSQL 파라미터 명시 캐스팅(`$1::int`, `$9::numeric`, `$14::int`, `$17::timestamptz`)으로 NULL 파라미터 타입 추론 오류 방지

## [v0.7.5.Build.2] - 2026-12-24 15:10

### 🔄 `/hr` `연차 관리·사용이력`·`연차사용 촉진` 서브탭을 `근태 현황` 메뉴로 이동
- **메뉴 탭 재배치 (`DesktopAttendanceLedgerView.tsx`, `DesktopApprovalInboxView.tsx`)**:
  - `결재함`에 있던 **`연차 관리·사용이력`** 및 **`연차사용 촉진`** 2개 탭을 **`근태 현황`** 메뉴 상단 서브탭(`출퇴근 현황` | `연차 관리·사용이력` | `연차사용 촉진`)으로 이동
  - `결재함`은 전자결재 단일 화면으로 단순화

## [v0.7.5.Build.1] - 2026-12-24 14:55

### 📅 `/hr` 연차 관리·사용이력 및 개인별 초기화, 구성원 고정·순환 근무지 배정 및 소프트 단말 추적 적용
- **연차 관리·사용이력 및 개인별 초기화 (`hrStandaloneSchema.ts`, `/api/hr/leaves`, `DesktopLeaveHistoryPanel.tsx`, `DesktopApprovalInboxView.tsx`)**:
  - `hr_sa_leave_reset_logs` 감사 이력 테이블 신설 및 `결재함` → **`연차 관리·사용이력`** 서브탭 추가
  - 연도·회사·부서·잔여상태별 구성원 부여·사용·대기·잔여 연차 현황 및 개인별 사용이력·초기화 이력 조회
  - **개인별 연차 초기화**(`RESET_INDIVIDUAL`: 부여연차 재설정 + 선택적 당해연도 사용이력 0일 초기화), **연차 수기등록**(`ADD_MANUAL_USAGE`), **승인 사용이력 취소·복원**(`CANCEL_USAGE`) 및 현황 엑셀 내보내기 구현
- **구성원 고정(1곳)·순환(복수) 근무지 배정 (`/api/hr/schedules`, `DesktopWorkLocationAssignPanel.tsx`, `DesktopScheduleLocationView.tsx`)**:
  - `근무 일정·근무지` → **`구성원 근무지 배정`** 서브탭 및 `ASSIGN_WORK_LOCATIONS` 개별·일괄 배정 API 추가
  - 3개 사원 엑셀(113명) 기준 누락 근무지 `라크루뜨 현대아울렛 송도점`(ID #22) 생성 및 전 구성원 실 DB 매핑 완료 (고정 104명, 순환 1명, 미지정 8명)
- **방안 2 소프트 단말 추적 모드 (`/api/hr/attendance`, `HrMobileAppShell.tsx`, `MobilePunchTab.tsx`, `HrLoginScreen.tsx`, `/api/hr/settings`)**:
  - 아이폰 WebAuthn 오작동 리스크 해소를 위해 강제 기기등록·생체인증 차단 제거, 출퇴근 시 단말 고유ID 백그라운드 수집 및 타인 공유·불일치 흔적 사후 적발 로그 기록 유지
- **검증 및 코드 명세 SSOT 동기화**:
  - PostgreSQL `PREPARE` 249개 쿼리 0건 오류, `spec:verify` 385개 파일 통과, `tsc --noEmit` 및 `next build` 통과

## [v0.7.4.Build.1] - 2026-12-24 08:50

### 🔐 `/hr` 초기 비밀번호 `1111` 일괄 적용, 비밀번호 변경·미변경 권장 안내 및 테스트용 기기등록 취소 기능 추가
- **초기 비밀번호 `1111` 일괄 적용 (`hrStandaloneSchema.ts`, `hrEmployeeImportService.ts`, `/api/hr/organization`, `HrLoginScreen.tsx`)**:
  - 운영 DB 전 임직원 120명 초기 비밀번호 `1111` (`must_change_password = TRUE`) 적용 및 신규 등록·엑셀 업로드·테스트 로그인 기본값 `1111` 통일
- **비밀번호 변경 기능 및 미변경 권장 안내 (`/api/hr/auth/change-password`, `HrChangePasswordModal.tsx`, `page.tsx`, `HrMobileAppShell.tsx`)**:
  - PC·모바일 공통 비밀번호 변경 모달 추가 (4자 이상, `1111` 제외, 변경 시 `must_change_password = FALSE` 반영)
  - 초기 비밀번호 미변경 로그인 시 PC·모바일 상단에 변경 권장 배너 표출
- **테스트 기간용 `기기등록 취소` 버튼 (`/api/hr/webauthn`, `HrMobileAppShell.tsx`, `MobilePunchTab.tsx`)**:
  - `UNREGISTER_DEVICE` API(WebAuthn 키·등록 단말 ID 초기화 및 `UNREGISTER` 감사 로그 기록) 및 모바일 기기등록 취소 버튼 추가
- **검증 및 코드 명세 SSOT 동기화**:
  - PostgreSQL `PREPARE` 235개 쿼리 0건 오류, `spec:verify` 382개 파일 통과 및 프로덕션 빌드 완료

## [v0.7.3.Build.3] - 2026-12-24 05:12

### 🔑 `/hr` 웹앱·PC 로그인 화면 아이디·비밀번호 저장 기능 추가
- **로그인 계정 저장 (`HrLoginScreen.tsx`)**:
  - 비밀번호 입력란 하단에 **`아이디·비밀번호 저장`** 체크박스 추가
  - 체크 후 로그인 성공 시 단말 `localStorage`에 저장되어 재접속 시 자동 입력되며, 체크 해제 시 저장 정보 즉시 삭제

## [v0.7.3.Build.2] - 2026-12-24 04:56

### 📍 `/hr` 임직원 복수 근무지(N개) 지정 및 웹앱 지정 근무지 한정 출퇴근 구현
- **직원정보 다중 근무지 지정 (`hrStandaloneSchema.ts`, `hrStandaloneTypes.ts`, `/api/hr/organization`, `/api/hr/bootstrap`, `DesktopOrgDirectoryView.tsx`)**:
  - `hr_sa_employees.work_location_ids` 컬럼 추가 및 PC `조직·구성원` 인사카드에 `주 근무 사업장` + `순회 추가 근무지(복수 체크)` UI 구현 (일반 직원은 1개 유지, 순회 직원은 N개 지정 가능)
- **웹앱 지정 근무지 선택 및 서버 검증 (`MobilePunchTab.tsx`, `/api/hr/attendance`)**:
  - 1개 지정 직원은 고정 근무지로 표시, 2개 이상 지정된 순회 직원은 `출퇴근 근무지 선택` 드롭다운에서 본인에게 지정된 근무지 중에서만 선택해 출근·퇴근 가능
  - 서버 API에서도 미지정 타 근무지 요청 시 `HTTP 403` 차단 및 선택된 지정 근무지 기준 GPS·IP 인증 적용

## [v0.7.3.Build.1] - 2026-12-24 03:03

### 🔍 `/hr` PC 근태 현황 `부정근태 자동검사` 6대 교차 대조 기능 추가
- **부정근태 자동검사 API (`POST /api/hr/attendance` — `AUDIT_FRAUD`)**:
  - 조회연월(및 선택 회사) 기준 6대 항목 자동 교차 검사: ①동일 단말기 복수 계정 사용 ②차단된 부정 출퇴근 시도 이력 ③월 2회 이상 빈번한 기기변경 ④등록 단말기 불일치·미등록 출퇴근 ⑤허용범위 외 반복 등록 ⑥초단기(10분 이내) 출퇴근
- **PC `근태 현황` 자동검사 결과 모달 및 엑셀 내보내기 (`DesktopAttendanceLedgerView.tsx`)**:
  - 우상단 **`부정근태 자동검사`** 버튼 추가, 위험/주의 배지·비교 근거(단말ID·IP·관련자) 테이블 및 **`결과 엑셀`** 내려받기 제공
- **검증 및 코드 명세 SSOT 동기화**:
  - PostgreSQL `PREPARE` 224개 쿼리 0건 오류, `spec:verify` 380개 파일 통과 및 프로덕션 빌드 완료

## [v0.7.2.Build.5] - 2026-12-24 02:36

### 📱 `/hr` 모바일 웹앱 최상단 기기 등록·기기변경등록 강조 배너 적용
- **최상단 고정 배너 및 상태별 활성화 (`HrMobileAppShell.tsx`, `MobilePunchTab.tsx`)**:
  - 기기 미등록 상태에서 로그인 시 UI 최상단에 고대비 청색 배너 + **`기기 등록`** 버튼 활성화
  - 등록된 단말기와 다른 기기에서 로그인 시 UI 최상단에 고대비 적색 배너 + **`기기변경등록`** 버튼 활성화
  - 본인 등록 단말기와 일치하는 정상 로그인 시에는 상단 배너를 숨겨 화면을 간결하게 유지

## [v0.7.2.Build.4] - 2026-12-23 23:17

### 🧹 `/hr` 규정 엑셀 내보내기·업로드 양식에서 내부 `행키` 열 제거
- **규정 엑셀 포맷 단순화 (`src/lib/hrRegulationExcel.ts`)**:
  - 내보내기 파일 및 업로드 양식에서 불필요한 내부 기술값(`행키`) 열 제거
  - 내보내기·업로드 양식 100% 동일 8개 열(`장`, `조`, `조의`, `명칭`, `항`, `내용`, `시행일`, `삭제여부`)로 통일 및 업로드 시 `조·조의·항` 기준 현행 조문 자동 매칭 유지

## [v0.7.2.Build.3] - 2026-12-23 21:37

### 📄 `/hr` 신규입사자 제출서류 명칭 변경 (`신분증사본` → `주민등록등본`, `통장사본` 유지)
- **전 계층 UI·라벨 일괄 변경 (`hrStandaloneTypes.ts`, `DesktopContractCertView.tsx`, `MobileDocsAndOrgTab.tsx`, `HrLoginScreen.tsx`, `hrClientApi.ts`)**:
  - PC `계약·증명서` → `입사서류(통장·주민등록등본)` 및 모바일 `내 문서` → `통장·주민등록등본 제출`·로그인 안내 문구의 `신분증사본` 명칭을 `주민등록등본`으로 통일 (`통장사본` 유지)

## [v0.7.2.Build.2] - 2026-12-23 21:35

### 📊 `/hr` 회계연도 기준 전 임직원 연차 일괄 업데이트(엑셀 양식 다운로드·업로드) 기능 추가
- **연차 업데이트 엑셀 양식 생성·파싱 (`src/lib/hrAnnualLeaveExcel.ts`)**:
  - 재직 임직원 전체(또는 선택 회사) 목록을 자동 채운 엑셀 양식 생성 (`사번`, `회사`, `부서`, `성명`, `직급`, `입사일`, `입사연도`, `근속연수`, `법정참고연차`, `현재부여연차`, `부여연차`)
  - `부여연차` 열 입력 행만 사번 매칭·유효성 검증 (미입력 행 기존 값 유지)
- **연차 일괄 업데이트 API 및 UI (`/api/hr/organization`, `DesktopLeavePromotionPanel.tsx`)**:
  - `BULK_UPDATE_ANNUAL_LEAVE` 단일 트랜잭션 일괄 반영 및 PC `결재함` → `연차사용 촉진` 상단 `연차 일괄 업데이트` 모달(양식 내려받기, 엑셀 업로드, 변경 전/후 미리보기) 구현
- **검증 및 코드 명세 SSOT 동기화**:
  - PostgreSQL `PREPARE` 221개 쿼리 0건 오류, `spec:verify` 380개 파일 통과 및 프로덕션 빌드 완료

## [v0.7.2.Build.1] - 2026-12-23 21:25

### 📅 `/hr` 1~3분기말 연차사용 촉진(게시판 고지), 모바일 연차계획서 작성 및 인사담당자 검토 기능 구현
- **분기별 연차사용 촉진 정책 및 사내공지 게시판 자동 등록 (`hr_sa_leave_promotions`, `/api/hr/leave-promotions`, `/api/hr/settings`)**:
  - 1·2분기말은 인사관리자가 고지 사용 여부를 선택(ON/OFF), 3분기말은 필수 고지 고정
  - 메일 발송 없이 사내공지 게시판(`NOTICE`, 상단고정·필독) 자동 등록 및 재직자 잔여연차 스냅샷 일괄 발송
  - 테스트용 **2026년 3분기말** 연차사용 촉진 고지 및 사내공지 운영 DB 생성 완료
- **모바일 잔여연차 사용계획서 편의 작성 (`MobileRequestTab.tsx`, `MobilePunchTab.tsx`)**:
  - `출퇴근` 탭 최상단 미제출·보완요청 1탭 바로가기 배너 추가
  - `시작일 ~ 종료일` 연속 기간 일괄 추가, 주말(토·일) 자동 제외, `연차(1일)`/`오전(0.5일)`/`오후(0.5일)` 버튼 전환, 잔여·계획·미배정 일수 실시간 대조 및 전체 비우기 지원
- **PC `결재함` → `연차사용 촉진` 및 인사담당자 계획서 검토 (`DesktopApprovalInboxView.tsx`, `DesktopLeavePromotionPanel.tsx`)**:
  - 분기별 고지 정책 토글, 일괄 발송 모달, 제출된 사용계획서 검토(`검토 완료` / `보완 요청` + 검토 의견 전달), 검토상태 필터 및 엑셀 내보내기 구현
- **검증 및 코드 명세 SSOT 동기화**:
  - PostgreSQL `PREPARE` 전체 쿼리 0건 오류, `spec:verify` 379개 파일 통과 및 프로덕션 빌드 완료

## [v0.7.1.Build.2] - 2026-12-23 20:28

### ✏️ `/hr` 모바일 로그인 근태·단말기 고지문구 DB 관리 및 인사담당자 편집 기능 추가
- **설정 테이블 및 API (`/api/hr/settings`, `hrStandaloneSchema.ts`)**:
  - `hr_sa_settings` 테이블 구축 및 운영 DB 반영
  - 로그인 전 모바일 화면 조회(`GET`) 및 인사담당자·관리자 편집 저장(`POST`) 구현, 기본 문구 완화 톤 적용
- **PC `근태 현황` 고지문구 편집 및 모바일 동적 반영 (`DesktopAttendanceLedgerView.tsx`, `HrLoginScreen.tsx`)**:
  - `고지문구 편집` 모달(제목·내용 자유 수정, 기본 문구 복원, 빈 내용 저장 시 고지 숨김) 추가 및 모바일 로그인 화면 즉시 연동
- **검증 및 코드 명세 SSOT 동기화**:
  - PostgreSQL `PREPARE` 208개 쿼리 0건 오류, `spec:verify` 377개 파일 통과 및 프로덕션 빌드 완료

## [v0.7.1.Build.1] - 2026-12-23 20:14

### 🔐 `/hr` 1인 1단말기 생체 바인딩, 불일치 출퇴근 차단·적발 이력 및 모바일 로그인 사용안내·부정방지 고지
- **1인 1단말기 등록·변경 (지문·Face ID 필수) (`hrStandaloneSchema.ts`, `hrWebAuthnClient.ts`, `/api/hr/webauthn`, `MobilePunchTab.tsx`)**:
  - `hr_sa_employees`에 등록 단말기 ID(`registered_device_uid`), 기기명, 등록 시각 저장 및 `hr_sa_device_change_logs` 기기 변경 이력 기록
  - 타인 등록 단말기 중복 등록 차단(`HTTP 409`) 및 기기 변경 시 기존 인증 키 즉시 폐기
- **단말기 불일치·타인기기 출퇴근 차단 및 시도 이력 적발 (`/api/hr/attendance`, `/api/hr/bootstrap`, `DesktopAttendanceLedgerView.tsx`)**:
  - `타인 기기 공유(SHARED_DEVICE)`, `단말기 불일치(DEVICE_MISMATCH)`, `생체인증 미통과(BIOMETRIC_FAILED)` 시 출퇴근 처리 즉시 차단(`HTTP 403`) 및 `hr_sa_punch_attempt_logs` 영구 저장
  - PC `근태 현황`에 `단말기` 컬럼·필터·엑셀 내보내기 및 `차단 시도이력 N건` 적발 모달(시도 시각, 대상 계정, 차단 사유, 단말기 실소유자, 단말기 ID, 접속 IP) 추가
- **모바일 로그인 화면 사용안내 및 부정방지 고지 (`HrLoginScreen.tsx`)**:
  - 신규입사자 5단계 웹앱 이용 안내 및 단말기 불일치 차단·감사 기록·징계 대상 고지 추가
- **검증 및 코드 명세 SSOT 동기화**:
  - PostgreSQL `PREPARE` 전체 쿼리 205개 0건 오류 통과, `spec:verify` 376개 파일 일치 및 프로덕션 빌드 통과

## [v0.7.0.Build.4] - 2026-12-23 19:48

### 🔧 `/hr` PostgreSQL 파라미터 타입 추론 충돌(`inconsistent types deduced`) 일괄 수정 및 전체 SQL 검증
- **근태·기안 신청 등록 오류 수정 (`/api/hr/requests`)**:
  - `VARCHAR` 컬럼 `status($13)`와 `CASE WHEN $13 = 'APPROVED'`의 타입 추론 충돌 제거 (`$17::timestamptz` 별도 바인딩)
- **동일 패턴 잠재 오류 5건 일괄 패치 (`/api/hr/regulations`, `/api/hr/contracts`, `/api/hr/attendance`)**:
  - 규정 엑셀 신규·개정 업로드 및 규정명 수정, 통장사본 은행·계좌 인사카드 동기화, 근태 관리자 수동 확정 쿼리의 파라미터 재사용 및 `CASE WHEN $N <> ''` 패턴을 별도 바인딩 및 `COALESCE(NULLIF($N::text, ''), ...)`로 표준화
- **PostgreSQL `PREPARE` 일괄 검증 완료**:
  - `/api/hr/**` 전체 정적 SQL 197개 쿼리 타입 검증 0건 오류 통과 및 코드 명세 SSOT 동기화 완료

## [v0.7.0.Build.3] - 2026-12-23 19:25

### 📊 `/hr` 규정 엑셀 내보내기·업로드, 승인자 테스터 로그인 반영 및 근태 승인자 셀프결재 구현
- **규정 엑셀 내보내기 및 신규·변경 규정 엑셀 업로드 (`src/lib/hrRegulationExcel.ts`, `/api/hr/regulations`, `DesktopRegulationView.tsx`, `DesktopRegulationRevisionEditor.tsx`)**:
  - `공지·게시판·사내규정` 하단, `규정관리` 상단, `개정 편집` 상단에 `엑셀 내보내기` 추가 (`행키`, `장`, `조`, `조의`, `명칭`, `항`, `내용`, `시행일`, `삭제여부`)
  - `규정관리`에 `엑셀 업로드` 모달(양식 내려받기, 현재 규정 개정안 업로드 / 신규 규정 등록, 즉시 시행 선택) 및 `개정 편집` 내 엑셀 즉시 반영 구현 (행키·조항 자동 매칭으로 신구조문 대조표 연동)
- **승인자 테스터 등록 및 로그인 화면 반영 (`HrLoginScreen.tsx`)**:
  - `approver01` (`정승인` · `(주)원데이타` 경영지원팀 팀장 · 결재승인자 · `STORE_MANAGER`) 운영 DB 등록 및 테스트 계정 목록 반영
- **근태 승인자 셀프결재 및 결재함 보완 (`/api/hr/requests`, `DesktopApprovalInboxView.tsx`, `MobileRequestTab.tsx`)**:
  - `ADMIN`·`MANAGER`의 근태·기안 신청 시 PC·웹앱 공통 즉시 셀프결재(`APPROVED`, 연차 차감 즉시 반영) 처리
  - 일반구성원 결재함 불필요 입력창 숨김 및 `DECIDE` 시 `status = 'PENDING'` 조건으로 중복 결재 차단
- **코드 명세 SSOT 동기화 (`docs/CODE_FILE_SPECIFICATION.md`, `docs/code_file_manifest.json`, `scripts/descriptions/hrStandaloneDescriptions.cjs`)**:
  - 대상 376개 파일 1:1 정합성 검증 통과

## [v0.7.0.Build.2] - 2026-12-23 17:45

### 🛠️ `/hr` 규정 조회 권한·메뉴 분리, GPS 반경 30m 표준화, 근태 회사 필터 및 조퇴 자동 판정 반영
- **사내규정 조회 권한 통제 및 메뉴 분리 (`/api/hr/regulations`, `DesktopNoticeBoardRoomView.tsx`, `DesktopRegulationView.tsx`, `MobileRegulationSection.tsx`, `hrStandaloneTypes.ts`)**:
  - 전사 규정 조회 권한을 총괄관리자(`ADMIN`/`SYS_ADMIN`) 및 인사담당자(`HR_MANAGER`)로 엄격 제한 (일반 임직원·부서관리자는 본인 소속 회사 및 공통 규정만 조회·검색)
  - PC 규정 조회·검색 탭을 `공지·게시판·사내규정` 메뉴로 이동하고, `규정관리` 메뉴에는 `개정 편집` 및 `개정 이력·대조표` 기능만 유지
- **GPS 기본 허용반경 30m 변경 (`hrStandaloneSchema.ts`, `/api/hr/attendance`, `/api/hr/bootstrap`, `/api/hr/organization`, `/api/hr/schedules`, PC·모바일 근무지/부서 관리)**:
  - 신규 근무지·부서 기본 허용반경 및 기 등록 운영 DB(`hr_sa_work_locations`, `hr_sa_departments`) 허용반경 전체 30m 일괄 반영
- **PC 근태 현황 회사 필터 추가 (`DesktopAttendanceLedgerView.tsx`)**:
  - `조회연월`과 `부서` 사이에 `회사` 필터 추가, 선택 회사 기준 부서 드롭다운·근태 목록·엑셀 내보내기 연동
- **웹앱 출퇴근·근태신청 UI 정비 및 조퇴 자동 판정 (`MobilePunchTab.tsx`, `MobileRequestTab.tsx`, `/api/hr/attendance`)**:
  - 모바일 출퇴근 `조퇴` 버튼 제거(`출근`·`퇴근` 2버튼) 및 개인 소정 퇴근시각(`scheduled_end`) 이전 퇴근 시 자동 조퇴 판정·조퇴 시각(`early_leave_at`) 기록·표시
  - 모바일 `근태신청` 신청유형에서 `조퇴신청`, `외근`, `재택근무` 3개 항목 제거
- **코드 명세 SSOT 동기화 (`docs/CODE_FILE_SPECIFICATION.md`, `docs/code_file_manifest.json`)**:
  - 대상 375개 파일 1:1 정합성 검증 통과

## [v0.7.0.Build.1] - 2026-12-23 17:18

### 📜 `/hr` 전사 규정관리(취업규칙·경조기준) DB 적재, 신구조문 대조·개정 편집, PDF 내려받기 및 모바일 조회·검색 구현
- **규정·차수·조문 DB 스키마 및 원본 4종 적재 (`src/lib/hrStandaloneSchema.ts`, `/api/hr/regulations`)**:
  - `hr_sa_regulations`, `hr_sa_regulation_versions`, `hr_sa_regulation_clauses` 테이블 구축 및 운영 DB 4종 규정 적재 (`베이글리스트 취업규칙` 96조 224행, `라크루뜨 취업규칙` 91조 205행, `(주)원데이타 취업규칙` 91조 205행, `공통 경조·출산 지원 기준` 5조 21행)
- **PC 규정관리 메뉴 및 좌우 분할 개정 편집 (`DesktopRegulationView.tsx`, `DesktopRegulationRevisionEditor.tsx`, `HrRegulationCompareTable.tsx`)**:
  - 좌측 메뉴 `규정관리` 추가 및 권한그룹별 표시·편집 권한 연동
  - 규정명·조·항·명칭·내용·시행일·삭제여부 테이블 조회, 목차 이동, 키워드 검색 하이라이트, 규정 PDF 내려받기(`jspdf`·`html2canvas`) 및 출력 지원
  - 개정 시 좌측 현행 조문 / 우측 개정안 분할 편집 (조·조의·항 추가, 번호 이동·정렬, 삭제·복원, 신설/개정/삭제 배경색 및 단어 단위 변경 강조, 신구조문 대조표 출력·PDF, 초안 저장·개정 시행)
- **모바일 규정 조회·검색 (`MobileRegulationSection.tsx`, `MobileDocsAndOrgTab.tsx`)**:
  - `내 문서` → `규정` 탭에서 규정 선택, 장·조 접기/펼치기 조회 및 전 규정 키워드 검색 제공
- **코드 명세 SSOT 동기화 (`docs/CODE_FILE_SPECIFICATION.md`, `docs/code_file_manifest.json`)**:
  - 대상 375개 파일 1:1 정합성 검증 통과

## [v0.6.4.Build.2] - 2026-12-23 11:56

### 👤 `/hr` 테스터 사원 5명(인사관리자 1·일반임직원 4) 등록 및 PC·웹앱 공통 로그인 화면 반영
- **운영 DB 테스터 계정 5명 등록 완료**:
  - 인사관리자 1명(`hrmanager` / 박인사 · `(주)원데이타` 경영지원팀), 일반임직원 4명(`tester01` 김테스트, `tester02` 이테스트, `tester03` 박테스트, `tester04` 최테스트)
- **PC·모바일 웹앱 공통 로그인 화면 개편 (`src/app/hr/components/desktop/HrLoginScreen.tsx`)**:
  - 총괄관리자(`hradmin`) + 인사관리자 1명 + 일반임직원 4명(총 6명) 테스트 계정 목록 표출 (PC 고밀도 테이블 / 모바일 1열 리스트 반응형 지원)
- **코드 명세 SSOT 동기화 (`docs/CODE_FILE_SPECIFICATION.md`, `docs/code_file_manifest.json`)**:
  - 대상 367개 파일 1:1 정합성 검증 통과

## [v0.6.4.Build.1] - 2026-12-23 11:30

### ✍️ `/hr` 계약 유형별 근로계약서 5종·비밀유지서약서(NDA), 모바일 지문·Face ID 체결 및 통장·신분증 업로드 구현
- **공식 근로계약서 5종 + 비밀유지서약서(NDA) 1종 양식 SSOT (`src/lib/hrContractTemplates.ts`, `src/lib/hrStandaloneSchema.ts`)**:
  - `본사 정규직 근로계약서`, `매장 정규직(수습) 근로계약서`, `변경 근로계약서`, `파트타임 근로계약서`, `일용근로계약서`, `비밀유지서약서(NDA)` 6종 양식 멱등 동기화 및 회사·근무지·인적사항·급여·계좌 자동 치환
- **모바일 지문·Face ID 생체인증 계약 체결 및 입사서류 제출 (`MobileDocsAndOrgTab.tsx`, `/api/hr/contracts`)**:
  - 계약서 화면 내 WebAuthn 지문·Face ID 즉시 등록 및 1회용 생체 검증 토큰 기반 전자서명 체결 (`biometric_verified`, `biometric_device_label`, `signed_at`, `signer_ip`, SHA-256 `document_hash` 부인방지 증적 영구 저장)
  - 모바일 `서류제출` 탭에서 `통장사본`(은행·계좌 연동) 및 `신분증사본` 카메라 촬영·이미지/PDF 업로드 (이미지 자동 리사이즈·압축 적용, `hr_sa_employee_documents` 테이블 저장)
- **PC 유형별 발송(NDA 동시 발송) 및 입사서류 검수 화면 (`DesktopContractCertView.tsx`, `/api/hr/bootstrap`)**:
  - 계약 유형 필터, `비밀유지서약서(NDA) 함께 동시 발송` 옵션, 체결본 생체 본인확인 증적 표시 및 `입사서류(통장·신분증)` 미리보기·다운로드·확인완료/보완요청 검수 기능 추가
- **코드 명세 SSOT 동기화 (`docs/CODE_FILE_SPECIFICATION.md`, `docs/code_file_manifest.json`)**:
  - 대상 367개 파일 1:1 정합성 검증 통과

## [v0.6.3.Build.4] - 2026-12-23 10:35

### 🧭 `/hr` 자회사 전체 부서 조회 차단 및 등록 스케줄 기준 접기/펼치기 UI 적용
- **자회사 전체 부서 버튼 숨김 및 조회 차단 (`src/app/hr/components/desktop/DesktopOrgDirectoryView.tsx`)**:
  - `회사(본사·자회사)` 필터에서 자회사 선택 시 `전체 부서` 버튼을 숨기고 해당 자회사의 첫 번째 부서를 자동 선택하도록 변경 (`selectedDeptId === "ALL"` 전체 조회 원천 차단)
  - 본사 선택 시 `본사 전체 부서` 및 본사 인원수 표시, 조직 부서 트리 우측 부서 수를 선택 회사 기준(`filteredDepartments.length`)으로 정합화
- **등록 스케줄 기준 접기/펼치기 토글 적용 (`src/app/hr/components/desktop/DesktopScheduleLocationView.tsx`)**:
  - `구성원 근무스케줄 배정` 화면의 `등록 스케줄 기준` 영역을 기본 접힘 상태로 변경하고 헤더 클릭으로 펼치기/접기 전환 지원 (`max-h-40` 내부 스크롤 적용)
- **코드 명세 SSOT 동기화 (`docs/CODE_FILE_SPECIFICATION.md`, `docs/code_file_manifest.json`)**:
  - 대상 366개 파일 1:1 정합성 검증 통과

## [v0.6.3.Build.3] - 2026-12-23 09:40

### 🧹 `/hr` 미사용 `FIVEIT`(파이브잇) 법인·시드 제거 및 삭제 법인 재생성 방지
- **법인 초기 시드 정리 (`src/lib/hrStandaloneSchema.ts`)**:
  - `FIVEIT` 기본 시드 항목 제거 및 `WHERE NOT EXISTS (SELECT 1 FROM hr_sa_companies)` 가드 적용으로 삭제한 법인이 콜드스타트 시 재생성되지 않도록 수정 (운영 DB `파이브잇` 법인·근무지 1개소 삭제 완료)
- **코드 명세 SSOT 동기화 (`docs/CODE_FILE_SPECIFICATION.md`, `docs/code_file_manifest.json`)**:
  - 대상 366개 파일 1:1 정합성 검증 통과

## [v0.6.3.Build.2] - 2026-12-22 15:01

### 🗂️ `/hr` 좌측 메뉴 재배치(1~8), 회의실 예약 제거 및 0명 빈 조직 정리 배포
- **PC 좌측 메뉴 순서 재배치 및 회의실 예약 기능 제거 (`hrStandaloneTypes.ts`, `src/app/hr/page.tsx`, `DesktopNoticeBoardRoomView.tsx`, `MobileDocsAndOrgTab.tsx`)**:
  - 좌측 메뉴를 `1. 공지·게시판 → 2. 조직·구성원 → 3. 근무 일정·근무지 → 4. 근태 현황 → 5. 결재함 → 6. 계약·증명서 → 7. 급여 → 8. 권한관리` 순서로 개편하고 기본 진입 메뉴를 `공지·게시판`으로 설정
  - PC 1번 메뉴의 `회의실 예약관리` 탭 및 모바일 `회의실예약` 탭 제거
- **0명 배속 빈 조직 정리 및 자동 미러 부서 재생성 중단 (`hrStandaloneSchema.ts`)**:
  - 운영 DB 0명 배속 조직 17개(`WORKPLACES`, `LOC-*`) 삭제 완료 (실제 배속 조직 21개만 유지) 및 `syncWorkLocationDepartments`의 0명 미러 부서 자동 생성 중단
- **코드 명세 SSOT 동기화 (`docs/CODE_FILE_SPECIFICATION.md`, `docs/code_file_manifest.json`)**:
  - 대상 366개 파일 1:1 정합성 검증 통과

## [v0.6.3.Build.1] - 2026-12-22 13:53

### 📍 `/hr` 부서별 주소지·GPS·지도·허용 IP 대역 등록 및 출퇴근 인증 연동 배포
- **부서 마스터 위치·IP 스키마 및 API 확장 (`hrStandaloneSchema.ts`, `hrStandaloneTypes.ts`, `/api/hr/organization`, `/api/hr/bootstrap`)**:
  - `hr_sa_departments`에 `address`, `latitude`, `longitude`, `radius_meters`, `allowed_ips`, `wifi_ssids` 컬럼 추가 및 `SAVE_DEPT` 저장 지원
  - `지점리스트.xlsx` 기반 21개 실제 부서 주소지·GPS 중심 좌표·허용반경 운영 DB 일괄 반영 (구 시드 부서 4개 정리 완료)
- **부서 GPS·IP 대역 출퇴근 인증 자동 연동 (`/api/hr/attendance`)**:
  - 출퇴근 기록 시 기존 사업장(`hr_sa_work_locations`)뿐 아니라 부서에 등록된 GPS 허용반경·공인IP 대역(`*`)까지 통합 검증
- **PC 부서 편집 모달 고도화 (`DesktopOrgDirectoryView.tsx`)**:
  - 부서 추가·편집 모달에 소속 회사, 부서 주소 + `주소 좌표검색`, 위도·경도·허용반경, `현재 GPS 반영`, `IP 대역 a.b.c.* 추가`, WiFi SSID 및 대화형 Leaflet 지도 탑재
- **코드 명세 SSOT 동기화 (`docs/CODE_FILE_SPECIFICATION.md`, `docs/code_file_manifest.json`)**:
  - 대상 366개 파일 1:1 정합성 검증 통과

## [v0.6.2.Build.2] - 2026-12-22 12:54

### 📝 `/hr` 전자 근로계약서 타임스탬프·SHA-256 무결성 해시 부인방지 증적 저장
- **전자 근로계약서 체결 시 부인방지 증적 자동 기록 (`hrStandaloneSchema.ts`, `/api/hr/contracts`)**:
  - 체결 시점의 정확 타임스탬프(`signed_at`), 서명자 접속IP(`signer_ip`), 서명 단말 정보(`signer_user_agent`) 및 계약 본문·당사자·체결시각·IP 조합 **SHA-256 무결성 해시(`document_hash`)**를 영구 저장
  - PC `계약·증명서` 상세·A4 인쇄 및 모바일 `근로계약서` 체결 화면에 서명 타임스탬프, 접속IP, SHA-256 해시 표출 (미도입 6자리 인증번호 전송 절차 제외)
- **코드 명세 SSOT 동기화 (`docs/CODE_FILE_SPECIFICATION.md`, `docs/code_file_manifest.json`)**:
  - 대상 366개 파일 1:1 정합성 검증 통과

## [v0.6.2.Build.1] - 2026-12-22 12:32

### 🔐 `/hr` 권한그룹·메뉴표시 통제, WebAuthn(지문·Face ID) 출퇴근 생체인증 및 PC 고정 레이아웃 배포
- **임직원별 권한그룹 및 메뉴 표시 통제 (`hr_sa_permission_groups`, `DesktopPermissionAdminView.tsx`, `/api/hr/permissions`)**:
  - PC 좌측 8번째 독립 메뉴 **`권한관리`** 신설: 권한그룹 생성·수정·삭제, 그룹별 PC 8메뉴·모바일 6항목 `[메뉴 표시]`·`[편집·승인]` 매트릭스 설정 및 임직원별 권한그룹 개별·일괄 지정 지원
  - PC 좌측 사이드바 및 모바일 하단 탭·`근무지` 버튼의 표시 여부를 로그인 사용자의 권한그룹 설정으로 통제
- **대리 출퇴근 방지 WebAuthn 생체인증 (`/api/hr/webauthn`, `hrWebAuthnClient.ts`, `MobilePunchTab.tsx`)**:
  - 삼성 갤럭시(지문) 및 애플 아이폰(Face ID·Touch ID) 공통 표준 WebAuthn(플랫폼 내장 생체센서 1인 1단말기 바인딩) 적용
  - 모바일 `출퇴근` 화면 1탭 `지문·Face ID 등록` 및 출근·조퇴·퇴근 시 1회용 챌린지 서명 토큰 검증, PC 인사카드 관리자 `생체기기 초기화` 지원
- **PC `/hr` 헤더·사이드바 고정 및 본문 독립 스크롤 레이아웃 (`src/app/hr/page.tsx`)**:
  - 상단 헤더와 좌측 메뉴 사이드바를 뷰포트에 고정하고 우측 `<main>` 본문 영역만 스크롤되도록 개선
- **코드 명세 SSOT 동기화 (`docs/CODE_FILE_SPECIFICATION.md`, `docs/code_file_manifest.json`)**:
  - 대상 366개 파일 1:1 정합성 검증 통과

## [v0.6.1.Build.1] - 2026-12-22 11:26

### 🏢 `/hr` 본사·자회사 통합 관리, 사업장별 법인·GPS·IP 대역 관리 및 엑셀 임직원 일괄 업로드 배포
- **본사·자회사 법인 스키마 및 API 구축 (`hr_sa_companies`, `hrEmployeeImportService.ts`)**:
  - `hr_sa_companies` 테이블 신설 및 부서·사업장·임직원 `company_id` 외래키 연동
  - `/api/hr/organization`에 `SAVE_COMPANY`, `DELETE_COMPANY`, `IMPORT_EMPLOYEES`(사원코드 기준 UPSERT, 회사별 부서 자동 생성, 주민번호·계좌번호 마스킹 저장) 추가
  - 운영 DB 4개 법인(`(주)원데이타` 본사 + `베이글리스트`·`라크루뜨 서울`·`파이븟잇` 자회사), 17개 공식 사업장 및 113명 임직원 업로드 완료
- **PC·모바일 본사·자회사 관리 및 엑셀 업로드 UI 반영**:
  - PC `조직·구성원`에 **`본사·자회사 관리`** 탭(`DesktopCompanyManagePanel.tsx`) 및 회사별 엑셀(`.xlsx`) 임직원 업로드 추가, 회사별 필터 및 인사카드 `소속 회사` 편집 지원
  - PC `출퇴근 근무지·사내IP 설정` 및 모바일 `근무지설정`에 사업장별 `소속 회사` 필터·지정 기능 추가
- **코드 명세 SSOT 동기화 (`docs/CODE_FILE_SPECIFICATION.md`, `docs/code_file_manifest.json`)**:
  - 대상 362개 파일 1:1 정합성 검증 통과

## [v0.6.0.Build.2] - 2026-12-16 11:27

### 📍 `/hr` 베이글리스트 전국 9개 사업장 기본 근무지 데이터 반영
- **기본 근무지 초기 시드 확장 (`src/lib/hrStandaloneSchema.ts`)**:
  - 베이글리스트 마곡본점, 현대백화점(압구정본점·무역센터점·목동점·판교점·중동점), 신세계 타임스퀘어점, 롯데백화점 평촌점, 현대아울렛 송도점 총 9개 사업장의 도로명 주소·GPS 중심 좌표·권장 허용반경 기본 시드 추가 (운영 DB 11개소 동기화 완료)
- **코드 명세 SSOT 동기화 (`docs/CODE_FILE_SPECIFICATION.md`, `docs/code_file_manifest.json`)**:
  - 대상 360개 파일 1:1 정합성 검증 통과

## [v0.6.0.Build.1] - 2026-12-16 11:05

### 🛒 신규영업용 식자재 구매관리(SCM) 데모 시스템 (`/scm` · `/demo/purchase`) 정식 배포
- **운영 격리형 PostgreSQL `scm_demo_*` 17개 테이블 및 단일 쿼리 부트스트랩 구축 (`scmDemoSchema.ts`, `scmDemoSeed.ts`, `scmDemoDomain.ts`)**:
  - 운영 `/erp`(`erp_*`) 및 `/hr`(`hr_sa_*`)과 물리·논리 분리된 17개 전용 테이블, KST 상대 일자 기반 시연 데이터(5개 조직·10개 공급업체·10명 페르소나·26종 과세/면세 정규화 품목·16건 상태별 발주·세금계산서·월마감) 및 `[데모 데이터 초기화]` 복원 지원
  - `json_build_object` 단일 라운드트립 부트스트랩 조회 및 31개 PostgreSQL 트랜잭션 액션(`/api/scm/action`) 구현
- **3대 역할(`WF-A` 발주자 · `WF-B` 본사 구매담당 · `WF-C` 외부 협력업체) 전 화면 및 필수·차별화 보완 전체 적용**:
  - **발주자(`A-00~A-06`)**: 구매관리 홈(24시간·납기 경과 지연 배지), 원료·별칭·초성 검색 기반 발주 등록(1~3순위 업체 제어, 과다수량·배송요일·최소금액 경고, 업체별 장바구니 자동 PO 분리 채번), 단일 행 아코디언 발주 현황(소속 조직 공동 조회 vs 작성자 본인 수정·취소), 입고 확인 처리(거래명세서 필수 첨부·시연용 명세서 생성·Groq Vision + 구조화 파서 3중 방어 OCR 판독 대조·초과입고 차단·분할입고·잔량 마감), 입고 내역
  - **본사 구매(`B-00~B-07`)**: 대시보드(`납품 불가` 최상단 고정), 발주 승인 관리(승인=전송 일체화, 일괄 승인·반려, 유선 벤더 본사 대리접수, 외부 자체 발주몰 `조흥 WOS` RPA 자동발주 실행, 납품불가 건 원PO 취소 + 후순위 업체 대체 재발주), 입고 현황 확인(사후 불량 반품·차감 등록, 본사 확인 `구매완료`), 단가 변동 관리(미래 예약, 과거 소급 미리보기 및 월 마감 잠금 기간 침범 하드 차단, 엑셀 일괄 업로드, R01 권한 관리), 공급업체 순위 및 기준정보 관리(원료·품목·업체 CRUD), 마감/정산(기간·차원별 집계 + 2시트 `.xlsx` 다운로드 + 매입 세금계산서 1:1 대사·월 마감 잠금·통합 지급요청)
  - **외부 협력업체(`C-00~C-02`)**: 카카오 알림톡·LMS 수신함 슬라이드 드로어, 보안 토큰 업체 자동 바인딩, 미확인 건수 상단 고정 배너, 정식 발주서 인쇄/PDF, 건별 확인 시 다음 미확인 건 자동 펼침, 조건변경 및 납품불가 회신
- **코드 명세 SSOT 동기화 (`docs/CODE_FILE_SPECIFICATION.md`, `docs/code_file_manifest.json`)**:
  - `/hr` 근무지 시드 보강 반영 및 전체 대상 360개 파일 1:1 정합성 검증(`spec:verify`) 통과

## [v0.5.0.Build.5] - 2026-12-16 09:30

### 🧭 `/hr` PC·모바일 상호 전환 버튼 제거 및 모바일 근무지 등록 직행 동선 개선
- **PC·모바일 불필요 화면 전환 버튼 제거 (`src/app/hr/page.tsx`, `HrMobileAppShell.tsx`)**:
  - 모바일 헤더의 `PC 화면` 버튼 및 PC 헤더의 `모바일 화면` 버튼을 제거하여 접속 기기 환경에 맞는 전용 화면만 표시
- **모바일 관리자 근무지 설정 1탭 직행 진입 (`HrMobileAppShell.tsx`, `MobileDocsAndOrgTab.tsx`)**:
  - 관리자·부서관리자 모바일 상단 헤더에 `근무지` 바로가기 버튼 배치 및 `내 문서` 첫 번째 서브탭을 `근무지설정`으로 전진 배치하여 현장 GPS·지도·공인IP 대역(`*`) 즉시 등록 지원

## [v0.5.0.Build.4] - 2026-12-16 09:06

### 📱 `/hr` 공인IP `*` 대역 자동 등록 및 모바일 근무지 좌표·IP 설정 추가
- **공인IP 와일드카드(`*`) 대역 자동 변환 (`src/lib/hrStandaloneDomain.ts`, `DesktopScheduleLocationView.tsx`)**:
  - `toIpWildcardBand` 유틸 신설로 접속 공인IP(`a.b.c.d`)를 C클래스 대역(`a.b.c.*`)으로 자동 변환하여 유동 IP 환경에서도 안정적인 사내 WiFi 인증 지원
- **모바일 웹앱 관리자 근무지 설정 추가 (`MobileLocationManageSection.tsx`, `MobileDocsAndOrgTab.tsx`)**:
  - 핸드폰 하단 `내 문서` → `근무지설정` 탭(관리자·부서관리자 전용)에서 현장 `현재 GPS 반영`, `IP 대역` 추가, 대화형 지도 중심점·허용반경 지정, 주소 `좌표검색`, WiFi SSID·허용IP 대역 저장 및 삭제 지원
- **코드 명세 SSOT 동기화 (`docs/CODE_FILE_SPECIFICATION.md`, `docs/code_file_manifest.json`)**:
  - 대상 360개 파일 1:1 정합성 검증 통과

## [v0.5.0.Build.3] - 2026-12-16 08:55

### 🗺️ `/hr` PC 사업장 위치·허용반경 지도 및 모바일 현재 위치 대조 지도 추가
- **공용 Leaflet 지도 컴포넌트 신설 (`src/app/hr/components/shared/HrLocationMap.tsx`)**:
  - OpenStreetMap 타일 기반 사업장 GPS 중심점 마커 및 허용반경 원(Circle) 시각화, `next/dynamic({ ssr: false })` 지연 로딩 적용
- **PC `출퇴근 근무지·사내IP 설정` 지도 및 주소 좌표검색 추가 (`DesktopScheduleLocationView.tsx`)**:
  - `허용 공인IP 목록` 하단에 대화형 지도 배치(지도 클릭·마커 드래그로 위도·경도 즉시 지정, 허용반경 즉시 반영)
  - `주소 좌표검색` 버튼(Nominatim 지오코딩)으로 주소 입력 후 중심점 좌표 자동 이동
- **모바일 `출퇴근` 탭 현재 위치 대조 지도 추가 (`MobilePunchTab.tsx`)**:
  - `위치 확인` 시 측정 좌표·GPS 오차(`±m`)와 함께 사업장 허용반경(청색) 및 현재 위치 핀(적색) 동시 표출
- **코드 명세 SSOT 동기화 (`docs/CODE_FILE_SPECIFICATION.md`, `docs/code_file_manifest.json`)**:
  - 대상 359개 파일 1:1 정합성 검증 통과

## [v0.5.0.Build.2] - 2026-12-16 08:36

### 📍 `/hr` 경로 `Permissions-Policy` GPS 위치 권한 허용 패치
- **`/hr` 및 `/hr/:path*` 동일 출처 Geolocation 허용 (`next.config.ts`)**:
  - 전역 `Permissions-Policy`의 `geolocation=()` 차단을 `/hr` 및 `/hr/:path*` 경로에 한해 `geolocation=(self)`로 오버라이드하여, 모바일 웹앱 출퇴근 `위치 확인` 및 PC 사업장 `현재 브라우저 GPS 좌표 반영`이 정상 동작하도록 수정
  - `/erp` 등 그 외 전 경로는 기존 `geolocation=()` 차단 정책 유지

## [v0.5.0.Build.1] - 2026-12-14 14:37

### 🚀 독립형 통합 인사·근태 웹앱(`/hr`) · 모바일 PWA 구축 및 5색 디자인 개편 배포
- **독립형 `/hr` 아키텍처 및 PostgreSQL `hr_sa_*` 14개 테이블 격리 구축**:
  - 기존 `/erp` 세션·테이블과 100% 물리·논리 분리된 전용 세션 쿠키(`dragonrpa_hr_session`), 독립 미들웨어 인증 가드(`src/middleware.ts`), 전용 PWA 매니페스트(`public/hr-manifest.json`) 및 서비스워커(`public/hr-sw.js`) 배포
- **모바일 임직원 PWA(5탭) 및 PC 통합 관리 워크스페이스(7메뉴) 동시 구현**:
  - **모바일 웹앱(`/hr?mode=mobile`)**: 출근·조퇴·퇴근 기록(GPS 반경 + 사내 공인 IP 이중 검증 및 범위 외 사유 입력), 연차·반차·조퇴·외근·재택·초과근무 신청 및 승인상태 조회, 주 52시간 게이지·월간 근태 기록, 독립 사내공지·게시판, 근로계약 전자서명·급여명세서·증명서 발급·회의실 예약·구성원 조회
  - **PC 통합 관리(`/hr?mode=pc`)**: 근태 현황, 근무 일정·다중 사업장 GPS 반경·WiFi SSID/공유기 메모/공인 IP 설정, 결재함, 조직도·인사카드·공개 디렉토리, 전자계약·증명서 A4 인쇄, 근태 연동 급여 정산(대차 차액 `₩0`)·명세서 배포, 독립 공지·게시판·회의실 중복차단 예약
- **`/hr` 전용 5색 디자인 시스템 개편 및 문서화 (`docs/HR_DESIGN_SYSTEM.md`)**:
  - PC 흰 배경 / 웹앱 검은 배경 이중 표면, 색상 5종(`paper`/`ink`/`muted`/`accent`/`alert`) 제한, 불필요한 UI·장식·비일상 용어 전면 정리
- **코드 명세 SSOT 동기화 및 번들 경량화**:
  - `xlsx` 동적 지연 로딩으로 `/hr` 초기 페이지 청크 경량화 및 `docs/CODE_FILE_SPECIFICATION.md`·`docs/code_file_manifest.json` 최신화

## [v0.4.7.Build.1] - 2026-11-19 03:59

### 🗂️ ERP 전 코드 파일 기능 명세서(SSOT) 구축 및 1~6차 구조·SQL·번들 최적화 배포
- **ERP 코드 파일 기능 명세서(SSOT) 및 정합성 검증 체계 구축 (`docs/CODE_FILE_SPECIFICATION.md`, `docs/code_file_manifest.json`)**:
  - AST 분석 생성기(`scripts/generate_code_file_spec.cjs`) 및 계층별 기능 설명 사전(`scripts/descriptions/*.cjs`) 도입 (`spec:sync`·`spec:verify`·`spec:query`), `/erp` 종단 283개 파일 1:1 매핑 완료 (지문 `801a8ebd7cc2369a`)
- **모듈 크기·의존성 구조 최적화 (`GOD_FILE` 0건, `ORPHAN_CANDIDATE` 0건, 순환 의존 0건)**:
  - 전체 `src/**` `.ts/.tsx` 파일을 `1,140줄`·`53KB` 미만으로 분할(전용 컨트롤러 훅·하위 그리드·모달 분리) 및 미참조 레거시 모듈 제거, 단방향 AST DAG 확립
- **초기 번들 경량화 및 지연 로딩 적용**:
  - `/erp` 셸 정적 임포트를 필수 인증·헤더 2종(`ErpHeader`, `ErpLogin`)으로 한정하고 33개 메뉴 탭 및 대형 모달을 `next/dynamic({ ssr: false })`로 분리 (`/erp` `17.9 kB`, `First Load JS 122 kB`)
- **PostgreSQL 트랜잭션 N+1 루프 `UNNEST` 배치화 및 도메인 서비스 단일화**:
  - 입출고(`erpInoutTxService`), 매매(`trade/sales`), 자산·보증(`forkliftWarrantyService`), 정비·부품재고(`rentalMaintPartStockTx`), 가동시간(`rentalOperatingHoursTxService`), 렌탈사업자DB(`rentalDirectorySyncService`), 조직 일괄저장(`organization/batch`), 은행대사(`erpBankReconcileService`), 세금계산서·홈택스(`erpTaxReconcileEngine`) 등 순차 SQL 루프를 `UNNEST` 일괄 쿼리 및 오름차순 `FOR UPDATE` 락으로 전환
  - OCR 추출(`erpOcrEngine`), 인사·노무 수식(`erpHrLaborDomain`), 계약 치환(`erpContractTemplate`) 중복 로직을 단일 SSOT 모듈로 통합

## [v0.4.6.Build.2] - 2026-09-13 09:37

### ⚡ 구글 슬라이드 전송 전용 벡터 아이콘 탑재 및 F11 원터치 단축키 반영
- **구글 슬라이드 전송 전용 벡터 아이콘 동기화**:
  - 아이콘 보기 전환 시 텍스트 대신 앰버/골드 테마(`#D97706`) 슬라이드 캔버스 프레임과 `G`가 각인된 전용 벡터 아이콘 표출
- **F11 단축키 정의 및 웹 설명서 단축키 맵 최신화**:
  - 파워포인트(F10)와 구글 슬라이드(F11) 단축키 체계 1:1 분리 및 웹 포털 안내 연동
- **v1.4.0.15 최신 바이너리 웹 배포 동기화 (`ManualStudio_Setup_v1.4.0.exe`)**

## [v0.4.6.Build.1] - 2026-09-13 08:58

### 🌐 생성형 AI 검색 엔진 최적화(GEO) 및 매뉴얼 스튜디오 v1.4.0.14 웹 배포
- **차세대 AI 크롤러 13종 전면 접근 허용 (`public/robots.txt`)**:
  - GPTBot, ChatGPT-User, OAI-SearchBot, ClaudeBot, Anthropic-AI, PerplexityBot, Google-Extended, Applebot-Extended, CCBot 등 AI 검색 에이전트 인덱싱 보장 및 `sitemap.xml` 연결
- **고밀도 LLM 표준 명세서 배포 (`public/llms.txt`, `public/llms-full.txt`)**:
  - LLM 모델이 3초 만에 제품 아키텍처, 9대 MCP 도구, 헤드리스 CLI, 다중 포맷 내보내기 사양을 학습할 수 있는 명세서 배포
- **Next.js 15 App Router 100% Server-Side Rendering (SSR) 분리**:
  - `src/app/manual-studio/page.tsx`를 Server Component로 전환하여 Schema.org JSON-LD `@graph` (`SoftwareApplication`, `Organization`, `FAQPage`, `HowTo`) 및 역피라미드형 의미론적 HTML 정적 사전 렌더링(○ Static) 완료
  - `ManualStudioClient.tsx` 분리를 통해 클라이언트 대화형 인터페이스와 완전한 SEO/GEO 분리 실현
- **최신 Nuitka C-컴파일 배포 패키지 동기화**:
  - 3대 고급 그래픽 주석(스포트라이트, 클릭 리플, 돋보기), 선언적 배치 워크플로우 CLI, 9개 MCP 도구가 탑재된 최신 바이너리(`ManualStudio_Setup_v1.4.0.exe`) 웹 배포 디렉토리 배치

## [v0.4.5.Build.2] - 2026-09-12 12:22

### 📦 매뉴얼 스튜디오 최신 C-컴파일 배포 바이너리(`ManualStudio.exe`) 갱신
- **EULA 내장 바이너리 배포 동기화 (`public/downloads/ManualStudio.exe`)**:
  - 프로그램 메뉴바 `EULA(&E)` 및 우측 코너 버튼, `AboutDialog` 내 EULA 뷰어가 내장된 최신 Nuitka C-기계어 단일 실행파일(27.97MB) 배포 패키지 동기화 완료.

## [v0.4.5.Build.1] - 2026-09-12 12:18

### 📜 매뉴얼 스튜디오(Manual Studio) 공식 최종 사용자 라이선스 계약서(EULA) 웹 공표
- **웹 상세 페이지(`src/app/manual-studio/page.tsx`) 4번째 탭(EULA) 신설**:
  - 지식재산권 귀속, 사용권 범위(평가판/정규), 역공학 및 디컴파일 절대 금지, 1PC-1Key 노드락, 위약벌(5배), 전속 관할 법원 등 7개 조항 공표
  - 전체 계약서 원클릭 클립보드 복사 버튼 탑재

## [v0.4.4.Build.1] - 2026-09-12 11:58

### 🚀 매뉴얼 스튜디오(Manual Studio) DragonRPA 공식 포털 단독 이관 및 ERP 분리 완료
- **포트폴리오 & 사업 분과 공식 솔루션 등재**: `portfolioData.ts`, `companyData.ts`, `public/llms.txt`, `layout.tsx` (Schema.org)에 매뉴얼 스튜디오 등재 완료
- **동적 사이트맵 색인 연동 (`sitemap.ts`)**: `https://www.dragonrpa.co.kr/manual-studio` 사이트맵 및 AI 크롤러 색인 연결
- **e-Bro ERP(`Giyuen_Lift`) 내 매뉴얼 스튜디오 모달 제거 및 분리**: 고소작업대 렌탈 ERP와 독립 데스크톱 유틸리티의 R&R 분리 완결

## [v0.4.3.Build.1] - 2026-09-11 15:30

### 📸 매뉴얼 스튜디오 (Manual Studio) 웹 기능설명서 구축 및 메인화면/헤더 다운로드 탑재
- **메인 홈페이지(`src/app/page.tsx`) 매뉴얼 스튜디오 배너 & 헤더 버튼 탑재**:
  - 상단 헤더에 `[📸 매뉴얼 스튜디오]` 바로가기 버튼 배치
  - 메인 화면에 매뉴얼 스튜디오 쇼케이스 카드, 27.97MB C-기계어 단일 실행파일 직접 다운로드 버튼 및 기능설명서 링크 신설
- **매뉴얼 스튜디오 전용 웹 설명서 & 다운로드 페이지 구축 (`src/app/manual-studio/page.tsx`)**:
  - 개요 및 다운로드, 메뉴 및 기능버튼 사전, 단축키 및 실무 워크플로우 3대 탭 구성
  - 평가판 기한(~2026.12.31), Nuitka C 기계어 사양, 조작 순서 안내
- **전체 헤더 네비게이션 동기화**:
  - `src/app/about/page.tsx`, `src/app/portfolio/page.tsx` 상단 헤더에 매뉴얼 스튜디오 진입 버튼 공통 탑재

## [v0.4.2.Build.1] - 2026-09-11 15:26

### 🌱 창업 비전(Founding Motto) 및 고객 가치 중심의 회사소개 정립
- **창업 비전(Founding Motto) 공식 반영**: *"기업의 인적자원은 반복적인 사무에 국한되기에는 너무나 중요합니다. 우리는 고객의 가치창출에 기여하는 것에 자부심을 느낍니다."* 창업 비전 및 전사 개발 사명을 회사소개서 및 메타데이터에 명시
- **기업 중심의 가치 제안 정립**: 개인 이력 서술을 전면 배제하고, 반복 사무 자동화 및 현장 실무 눈높이에 맞춘 비즈니스 파트너십으로 회사소개서 재정비
- **회사소개서(`src/app/about/page.tsx`) & 데이터 SSOT(`src/data/companyData.ts`) 동기화**: 창업 비전 박스 신설 및 현장 중심 4대 핵심 가치 정립
- **GEO AI 검색 표준 (`llms.txt`) 및 Schema.org 고도화**: LLM 에이전트 및 검색 엔진 대상 창업 비전 및 솔루션 메타데이터 정합성 확보

## [v0.4.1.Build.1] - 2026-09-11 15:10

### 👑 18년 코스피 상장 렌탈사 실무 경험 반영 및 AI 검색 최적화 (GEO) 표준 구축
- **18년 코스피 상장 렌탈사 실무 경험 수록**: 건설장비, 산업기계, 특수설비 등 산업 렌탈 전 생애주기를 관통하는 18년 실무 프로세스 이해를 회사소개서 및 메타데이터에 정밀 수록
- **AI 검색 최적화(GEO) `public/llms.txt` 표준 배포**: ChatGPT, Perplexity, Claude, Gemini 등 생성형 AI 검색 엔진이 DragonRPA를 직접 추천 출처로 인용할 수 있도록 최적화된 마크다운 데이터 제공
- **Schema.org JSON-LD 구조화 시맨틱 웹 주입**: `Organization`, `Person`, `SoftwareApplication` 구조화 데이터 연동으로 AI 기계 판독 신뢰도 극대화

## [v0.4.0.Build.1] - 2026-09-11 14:47
## [v0.3.4.Build.1] - 2026-09-05 21:47
## [v0.3.3.Build.1] - 2026-09-05 21:42
## [v0.3.2.Build.1] - 2026-09-05 21:40
## [v0.3.1.Build.1] - 2026-09-05 21:37
## [v0.3.0.Build.1] - 2026-09-05 21:09
## [v0.2.4.Build.1] - 2026-08-27 19:14
## [v0.2.3.Build.1] - 2026-08-27 19:07
## [v0.2.2.Build.1] - 2026-08-27 19:01
## [v0.2.1.Build.1] - 2026-08-27 18:58
## [v0.2.0.Build.1] - 2026-08-27 18:54
## [v0.1.4.Build.1] - 2026-08-27 18:48
## [v0.1.3.Build.1] - 2026-08-27 18:45
## [v0.1.2.Build.1] - 2026-08-27 18:21
## [v0.1.1.Build.1] - 2026-08-27 17:56
## [v0.1.0.Build.1] - 2026-08-27 15:56
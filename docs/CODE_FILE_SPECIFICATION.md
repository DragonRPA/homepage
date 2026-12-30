# `www.dragonrpa.co.kr/erp` 코드 파일 목록 및 기능 명세서 (SSOT)

> [!NOTE]
> 본 문서는 전사 시스템 개발 표준 헌장 **1.5조** 및 **카테고리 XV(15.1~15.5조)**에 따라 TypeScript AST 분석 엔진(`scripts/generate_code_file_spec.cjs`)과 기능 설명 사전(`scripts/code_file_descriptions.cjs`)으로 생성되는 단일 진실의 원천(SSOT)이다.

- **대상 서비스**: `https://www.dragonrpa.co.kr/erp` (드래곤알피에이 통합 ERP & 그룹웨어 웹앱)
- **스키마 버전 / 무결성 지문**: `v1.0.0` / `335affae44e2c89b`
- **총 구성 코드 파일**: **398개** (232,578줄, 12,016.7 KB)
- **기계 판독 매니페스트**: [code_file_manifest.json](file:///D:/01.AntiGravity/www.dragonrpa.co.kr/docs/code_file_manifest.json)
- **비대상 경계**: 동일 저장소 내 공식 홈페이지·스토어·스케치 릴레이·배포 정리 파일(47개)은 부록 B에 분리 명시한다.

---

## 제1장. 개요 및 계층별 요약

### 1.1 아키텍처 구성 및 계층별 통계

| 계층 코드 | 계층명 | 대상 경로 범위 | 파일 수 | 총 라인 수 | 총 용량(KB) | 명세 시작 라인 |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| `L1_SHELL_SECURITY` | 진입 셸 및 보안 가드 계층 | src/app/erp/ · src/middleware.ts · ClientSecurityGuard | 18 | 5,765 | 186.4 | L299 |
| `L2_UI_SHARED` | 공통 UI 컴포넌트 계층 | src/app/erp/components/* | 16 | 4,513 | 159.4 | L447 |
| `L3_UI_TABS` | 메뉴 탭 화면 계층 | src/app/erp/components/*Tab.tsx | 58 | 52,467 | 2,110.5 | L579 |
| `L4_UI_SUBMODULES` | 도메인 하위 패널·모달·타입 계층 | src/app/erp/components/<domain>/* | 111 | 59,985 | 2,654.4 | L1047 |
| `L5_STATIC_DATA` | 회계기준 정적 데이터 계층 | src/app/erp/data/* | 6 | 2,170 | 140.1 | L1939 |
| `L6_API_ROUTES` | 백엔드 API 라우트 및 집계 엔진 계층 | src/app/api/erp/** | 101 | 73,783 | 5,493 | L1991 |
| `L7_LINKED_ROUTES` | 외부 공유·주주명부 연계 라우트 계층 | src/app/share/** · src/app/shareholder-registry/** | 6 | 1,650 | 65 | L2803 |
| `L8_DOMAIN_LIBS` | 공통 도메인·보안·연동 라이브러리 계층 | src/lib/* · src/types/* | 68 | 26,186 | 933.8 | L2855 |
| `L9_DB_RPA_SCRIPTS` | DB 스키마·마이그레이션·RPA·명세 스크립트 계층 | schema.sql · scripts/*.cjs | 14 | 6,059 | 274.2 | L3403 |
| **합계** | **전체 9개 계층** | **`/erp` 종단 의존성 범위 전수** | **398** | **232,578** | **12,016.7** | **L297** |

### 1.2 전체 목차 및 시작 라인 색인

- **제1장. 개요 및 계층별 요약**: L14
- **제2장. 코드 최적화 레이더 (헌장 15.3조 정량 지표)**: L59
- **제3장. 7개 그룹·34개 `ErpMenuKey` 메뉴 ↔ UI 탭 ↔ API ↔ 권한키 1:1 매핑 총괄표**: L254
- **제4장. 계층별 전체 코드 파일 상세 기능 명세 (398개 전수)**: L297
  - **4.1 `L1_SHELL_SECURITY` (진입 셸 및 보안 가드 계층, 18개)**: L299
  - **4.2 `L2_UI_SHARED` (공통 UI 컴포넌트 계층, 16개)**: L447
  - **4.3 `L3_UI_TABS` (메뉴 탭 화면 계층, 58개)**: L579
  - **4.4 `L4_UI_SUBMODULES` (도메인 하위 패널·모달·타입 계층, 111개)**: L1047
  - **4.5 `L5_STATIC_DATA` (회계기준 정적 데이터 계층, 6개)**: L1939
  - **4.6 `L6_API_ROUTES` (백엔드 API 라우트 및 집계 엔진 계층, 101개)**: L1991
  - **4.7 `L7_LINKED_ROUTES` (외부 공유·주주명부 연계 라우트 계층, 6개)**: L2803
  - **4.8 `L8_DOMAIN_LIBS` (공통 도메인·보안·연동 라이브러리 계층, 68개)**: L2855
  - **4.9 `L9_DB_RPA_SCRIPTS` (DB 스키마·마이그레이션·RPA·명세 스크립트 계층, 14개)**: L3403
- **부록 A. ERP 참조 정적 문서 목록 (39종)**: L3521
- **부록 B. 동일 저장소 내 비ERP 제외 파일 경계 (47개)**: L3569

### 1.3 명세 동기화·검증·영향도 조회 명령

| 목적 | 실행 명령 (Windows PowerShell 기준) | 동작 |
| :--- | :--- | :--- |
| 명세서·매니페스트 재생성 | `npm.cmd run spec:sync` | AST 재분석 후 JSON 매니페스트 및 마크다운 명세서 동기화 |
| 정합성·규정 게이트 검증 | `npm.cmd run spec:verify` | 파일 누락·설명 미기재·금지 수식어·민감문자·동기화 상태 검사 (`exit 0`) |
| 수정 전 영향도 조회 | `npm.cmd run spec:query -- <검색어>` | 파일·심볼·테이블·`menuId` 검색 및 `importedBy` 역참조 목록 출력 |

---

## 제2장. 코드 최적화 레이더 (헌장 15.3조 정량 지표)

### 2.1 비대 코드 모듈 (`GOD_FILE`: 7개) 및 대용량 정적 데이터 (`LARGE_STATIC_DATA`: 3개)

코드 파일(`.ts`, `.tsx`, `.cjs`) 기준 `1,500줄 이상` 또는 `80KB 초과` 항목을 `GOD_FILE`로 분류하고, `.json` 및 `src/app/erp/data/*` 정적 데이터 파일은 `LARGE_STATIC_DATA`로 분리 표기한다.

#### 2.1.1 비대 코드 모듈 (`GOD_FILE`)

| 순위 | 파일 경로 | 계층 | 라인 수 | 용량(KB) | `Fan-In` | 권고 분할 경계 |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- |
| 1 | `src/app/hr/components/desktop/DesktopOrgDirectoryView.tsx` | `L3_UI_TABS` | 1996 | 77.1 | 1 | 순수 계산 헬퍼(`*Helpers.ts`)·커스텀 훅(`use*.ts`)·하위 모달 분리 |
| 2 | `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx` | `L3_UI_TABS` | 1693 | 63.8 | 17 | 순수 계산 헬퍼(`*Helpers.ts`)·커스텀 훅(`use*.ts`)·하위 모달 분리 |
| 3 | `src/app/hr/components/desktop/DesktopContractCertView.tsx` | `L3_UI_TABS` | 1672 | 66.5 | 1 | 순수 계산 헬퍼(`*Helpers.ts`)·커스텀 훅(`use*.ts`)·하위 모달 분리 |
| 4 | `src/app/hr/components/desktop/DesktopLeavePromotionPanel.tsx` | `L3_UI_TABS` | 1560 | 59.7 | 1 | 순수 계산 헬퍼(`*Helpers.ts`)·커스텀 훅(`use*.ts`)·하위 모달 분리 |
| 5 | `src/app/hr/components/desktop/DesktopLeaveCalendarDashboard.tsx` | `L3_UI_TABS` | 1541 | 56.4 | 1 | 순수 계산 헬퍼(`*Helpers.ts`)·커스텀 훅(`use*.ts`)·하위 모달 분리 |
| 6 | `src/app/api/hr/attendance/route.ts` | `L6_API_ROUTES` | 1531 | 53.4 | 0 | 도메인 쿼리·계산 서비스(`src/lib/`) 및 액션별 핸들러 분리 |
| 7 | `src/app/api/hr/bootstrap/route.ts` | `L6_API_ROUTES` | 1529 | 58.4 | 0 | 도메인 쿼리·계산 서비스(`src/lib/`) 및 액션별 핸들러 분리 |

#### 2.1.2 대용량 정적 데이터 (`LARGE_STATIC_DATA`)

| 파일 경로 | 계층 | 라인 수 | 용량(KB) | 용도 |
| :--- | :--- | :---: | :---: | :--- |
| `src/app/api/erp/accounting-standards/generalStandardsData.json` | `L6_API_ROUTES` | 1 | 2162.2 | 일반기업회계기준 개념체계, 제1~33장 조문 본문, 실무지침 ID, 검색 키워드, 원문 PDF 경로를 수록한 정적 JSON 데이터셋 |
| `src/app/api/erp/rental-directory/officialDirectoryData.json` | `L6_API_ROUTES` | 27389 | 1422.3 | FL·AWP·OA_PC 업종 검증 렌탈 사업자 상호·사업자번호·대표자·소재지·KSIC·매출상태를 수록한 시드 JSON |
| `src/app/api/erp/accounting-standards/smeStandardsData.json` | `L6_API_ROUTES` | 1 | 189.8 | 중소기업회계기준 메타정보, 기준·해설 장목록, 제1조~부칙·별지서식 조문 데이터를 수록한 정적 JSON 데이터셋 |

### 2.2 고결합 허브 모듈 (`HIGH_COUPLING_HUB`, `Fan-In >= 8`: 34개)

| 순위 | 파일 경로 | 계층 | `Fan-In` | 규모(줄 / KB) | 주요 역할 |
| :---: | :--- | :--- | :---: | :---: | :--- |
| 1 | `src/lib/supabaseErp.ts` | `L8_DOMAIN_LIBS` | 92 | 35L / 1.1KB | Supabase 서비스 클라이언트(supabaseErp)와 전역 싱글턴 pg Pool 연결 풀(getErpPool)을 생성·관리하는 서버 전용 DB 접속 모듈 |
| 2 | `src/lib/erpFormat.ts` | `L8_DOMAIN_LIBS` | 81 | 215L / 7.2KB | 숫자·통화·수량 포맷팅, 정수 입력 정제 및 3단계 테이블 정렬(cycleErpSort, sortErpItems)을 제공하는 전사 공용 포맷·정렬 SSOT 모듈 |
| 3 | `src/lib/hrStandaloneTypes.ts` | `L8_DOMAIN_LIBS` | 52 | 964L / 24.2KB | 독립 인사·근태 웹앱 전 계층 공용 타입·상수·한글 레이블 매핑 및 부트스트랩 응답 인터페이스(HrBootstrapPayload)를 정의하는 SSOT 모듈 |
| 4 | `src/lib/forkliftDomain.ts` | `L8_DOMAIN_LIBS` | 43 | 360L / 12KB | 지게차 완제품·옵션·부품 분류 상수, 제원 JSON 파싱·요약, 장착 옵션 금액 집계 및 보증 만료일·가동시간 기준 보증 상태 판정 함수를 제공 |
| 5 | `src/app/erp/components/SortableTh.tsx` | `L2_UI_SHARED` | 41 | 104L / 3KB | 테이블 3단계 정렬 훅(useErpTableSort) 및 헤더 컴포넌트(SortableTh). 컬럼 클릭 시 오름차순·내림차순·정렬안함 순환 및 aria-sort 속성 반영. |
| 6 | `src/app/hr/components/shared/HrSharedUi.tsx` | `L2_UI_SHARED` | 31 | 396L / 12.2KB | 독립 인사·근태 공용 UI 모듈. 상태 배지(HrBadge), 세로 스택 입력 필드(HrField), 오류 표시 모달(HrErrorModal), 캔버스 자필 전자서명 패드(HrSignatureCanvas) 및 모바일 전용 바텀시트 선택기(HrMobileSelect)를 제공한다. |
| 7 | `src/lib/hrClientApi.ts` | `L8_DOMAIN_LIBS` | 31 | 146L / 4.4KB | 독립 인사·근태 클라이언트 fetch 오류 검증 래퍼(hrApiFetch), SheetJS 기반 엑셀(.xlsx) 내보내기(exportHrRowsToXlsx) 및 원화 통화 포맷 함수를 제공하는 유틸 모듈 |
| 8 | `src/lib/hrStandaloneDomain.ts` | `L8_DOMAIN_LIBS` | 28 | 841L / 26.5KB | Haversine GPS 거리 계산, 공인IP 패턴 매칭, 출퇴근 인증 판정, 근로시간·연차 차감일수 산출, 4대보험·원천세 급여 계산 및 계약서 변수 치환을 수행하는 순수 도메인 모듈 |
| 9 | `src/lib/hrStandaloneSession.ts` | `L8_DOMAIN_LIBS` | 24 | 192L / 5.9KB | 독립 인사·근태 웹앱 전용 HMAC-SHA256 세션 토큰(dragonrpa_hr_session) 서명·검증, 쿠키 헤더 생성 및 클라이언트 공인IP 추출을 제공하는 보안 모듈 |
| 10 | `src/app/erp/components/SearchSelectCombobox.tsx` | `L2_UI_SHARED` | 23 | 813L / 25.1KB | 한글 초성 검색·포탈 드롭다운 지원 콤보박스. 자유 입력(allowFreeText), 초성 필터 바, 배지 색상 표시, 키보드 탐색 및 뷰포트 기준 상하 위치 계산. |
| 11 | `src/lib/erpHrLaborDomain.ts` | `L8_DOMAIN_LIBS` | 23 | 1133L / 38.4KB | 연차 휴가 유형·비례연차 부여·평일수 산출, 공휴일 판별, 초과근무 가산수당 및 209시간 주휴 입퇴사 일할계산을 제공하는 인사·노무 도메인 SSOT 모듈 |
| 12 | `src/lib/hangulSearch.ts` | `L8_DOMAIN_LIBS` | 22 | 307L / 9.6KB | 복자음 분해, 초성 추출, 정규식 매처 캐싱, 다중 토큰 AND 통합검색, 거래처명 정제 및 가나다순 정렬을 수행하는 한글 초성 검색 유틸 |
| 13 | `src/lib/hrStandaloneSchema.ts` | `L8_DOMAIN_LIBS` | 22 | 1124L / 66.6KB | 기존 erp_* 테이블과 분리된 hr_sa_* 14개 PostgreSQL 테이블·인덱스 멱등 생성 및 부서·스케줄·근무지·테스트 계정·근태·공지·계약·급여 초기 시드를 초기화하는 서버 모듈 |
| 14 | `src/lib/rentalFeeUtils.ts` | `L8_DOMAIN_LIBS` | 21 | 176L / 6KB | 월단가·직접입력 일단가·월단가 30분할 천원 반올림 일단가 산출, 레거시 일단가 판별, 과금 기준 추론 및 가동일수 기반 공급가액 계산을 수행 |
| 15 | `src/lib/scmDemoTypes.ts` | `L8_DOMAIN_LIBS` | 21 | 460L / 9.9KB | 식자재 구매관리 데모 전 계층 공용 타입·10단계 진행상태 상수·역할 코드 및 부트스트랩 페이로드 인터페이스를 정의하는 SSOT 모듈 |
| 16 | `src/lib/erpSchemaCache.ts` | `L8_DOMAIN_LIBS` | 20 | 61L / 2.5KB | 프로세스 수명 동안 스키마 DDL 초기화를 키별 1회 실행으로 캐싱하고 erp_* 핵심 조회 테이블의 성능 인덱스를 멱등 생성하는 서버 유틸 |
| 17 | `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx` | `L3_UI_TABS` | 17 | 1693L / 63.8KB | PC 근태 대시보드·대장 메뉴 뷰. 월별 출근·조퇴·퇴근 고밀도 그리드 조회, 확인필요 건 인라인 정상 확정, 수기 기록 보정, 엑셀 내보내기 및 대차 검증식을 제공한다. |
| 18 | `src/lib/piiCrypto.ts` | `L8_DOMAIN_LIBS` | 17 | 185L / 7KB | AES-256-GCM 개인정보 암복호화, HMAC-SHA256 블라인드 인덱스, 주민번호·계좌·전화 마스킹 및 scrypt 비밀번호 해시·검증을 제공 |
| 19 | `src/app/scm/components/shared/ScmSharedUi.tsx` | `L2_UI_SHARED` | 16 | 265L / 8.2KB | 식자재 구매관리 공용 UI 모듈. 세로 스택 입력 필드(ScmField), 10단계 진행상태·지연 배지(ScmStatusBadge), 오류 표시 모달(ScmErrorModal), 거래명세서 뷰어 및 시연용 명세서 이미지 생성 함수를 제공한다. |
| 20 | `src/lib/partnerStatusClient.ts` | `L8_DOMAIN_LIBS` | 16 | 158L / 5.1KB | 사업자번호 정규화, 거래처·국세청 휴폐업 상태 기반 거래차단 판별, 배지 메타정보 생성 및 차단 거래처 매칭을 제공하는 클라이언트·서버 공용 모듈 |
| 21 | `src/lib/scmClientApi.ts` | `L8_DOMAIN_LIBS` | 16 | 161L / 4.7KB | 식자재 구매관리 데모 클라이언트 API 호출 래퍼, 통화·수량 포맷팅, 배송가능요일 매칭 검증, 상태 배지 색상 매핑 및 멀티시트 엑셀(.xlsx) 다운로드 함수를 제공하는 유틸 모듈 |
| 22 | `src/lib/businessEntities.ts` | `L8_DOMAIN_LIBS` | 15 | 103L / 3.4KB | 법인·개인 두 사업자 엔티티의 사업자번호·계좌·자본금·주소 메타데이터 상수와 사업자번호·계좌번호 기반 엔티티 조회 함수를 제공하는 SSOT 모듈 |
| 23 | `src/app/erp/components/ContractTaxInvoiceSection.tsx` | `L2_UI_SHARED` | 13 | 571L / 25.5KB | 계약·청구 내 세금계산서 제원 입력 공통 섹션. 공급받는자 사업자 정보 추출(extractPartnerTaxSpec), 영수·청구 구분, 품목 행 추가·삭제 및 공급가액·세액 합산. |
| 24 | `src/lib/erpContractTemplate.ts` | `L8_DOMAIN_LIBS` | 12 | 139L / 5.7KB | 계약 품목명·세금계산서 비고 치환식 평가(resolveContractItemTemplate, resolveContractTaxItemsTemplate) 및 우선 종목 추출(selectPreferredBizItem)을 제공 |
| 25 | `src/lib/rentalMaintenanceDomain.ts` | `L8_DOMAIN_LIBS` | 12 | 429L / 13KB | 렌탈 장비 정비 유형·점검표·소모품 마모 기준 상수를 정의하고 예방정비 일정(OVERDUE·DUE_SOON) 및 시간 기반 부품 마모도를 계산하는 모듈 |
| 26 | `src/app/erp/components/partners/partnerTypes.ts` | `L4_UI_SUBMODULES` | 11 | 108L / 2.6KB | 은행 목록 상수(KOREAN_BANKS), 문서 뷰어 상태(ActiveDocumentViewer), 거래처 담당자(PartnerContact), 거래처 마스터(Partner) 및 탭 Props 타입을 정의한다. |
| 27 | `src/lib/forkliftSchemaInit.ts` | `L8_DOMAIN_LIBS` | 10 | 113L / 5KB | 매매·렌탈 제품·판매·자산·계약 테이블에 지게차 제원·옵션·보증 컬럼을 추가하고 보증·클레임 테이블을 멱등 생성하는 스키마 초기화 모듈 |
| 28 | `src/app/erp/components/ForkliftOptionAttachPanel.tsx` | `L2_UI_SHARED` | 9 | 277L / 10.8KB | 지게차 부착·설치 옵션 등록 패널. 판매(SALE)·임대(RENTAL) 모드별 카탈로그 초성 검색 선택, 수량·단가·공임·월/일 추가료 입력 및 옵션 합계 산출. |
| 29 | `src/lib/partnerStatusService.ts` | `L8_DOMAIN_LIBS` | 9 | 304L / 9.9KB | erp_partners 국세청 상태 컬럼 보강, 홈택스 사업자 상태 단건·배치 조회 파싱 및 거래 생성 전 차단 거래처 검증 예외 발생을 수행하는 서버 모듈 |
| 30 | `src/lib/erpApprovalLine.ts` | `L8_DOMAIN_LIBS` | 8 | 380L / 14.3KB | 직급·직책 서열 점수 산출, 대표이사 결재 배제, 부서장 전결 및 업무개선활동 결재선 산출과 결재선 역전 검증을 수행하는 순수 도메인 유틸 |
| 31 | `src/lib/erpRbacGuard.ts` | `L8_DOMAIN_LIBS` | 8 | 226L / 6.1KB | 요청 세션 검증, erp_role_permissions 60초 캐시 기반 메뉴별 view·save·bill 권한 검사 및 PII 열람 감사로그 적재를 수행하는 API 가드 |
| 32 | `src/lib/erpSecurityAudit.ts` | `L8_DOMAIN_LIBS` | 8 | 215L / 6.7KB | 클라이언트 IP 추출, 세션 쿠키 헤더 생성, IP·ID별 로그인 5회 실패 10분 잠금 제어 및 erp_security_audit_logs 감사로그 기록을 수행 |
| 33 | `src/lib/r2ErpVault.ts` | `L8_DOMAIN_LIBS` | 8 | 355L / 11KB | 환경변수 또는 erp_system_secrets 복호화 키로 S3 Signature V4 서명을 생성하여 Cloudflare R2 비공개 버킷 업로드·다운로드·삭제·Presigned URL을 제공 |
| 34 | `src/lib/rentalMaintenanceSchema.ts` | `L8_DOMAIN_LIBS` | 8 | 217L / 8.8KB | 정비차량·부품재고·정비이력·가동시간·마모상태 테이블 DDL 멱등 초기화(ensureRentalMaintenanceSchema)와 숫자 정제·검증 오류 클래스를 제공하는 스키마 기반 모듈 |

### 2.3 라우트 셸 코드 스플리팅 점검 (`EAGER_ROUTE_IMPORT`: 2개, `next/dynamic` 지연 로딩: 35개)

`src/app/erp/page.tsx` 기준 활성 `*Tab.tsx` 모듈 33개(`PartnerManagementTab.tsx`는 `CUSTOMER`·`VENDOR` 공용)와 조건부 셸 모달 2개는 `next/dynamic({ ssr: false })`로 지연 로딩되며, 아래 2개 컴포넌트만 정적 `import`로 초기 번들에 포함된다.

| 구분 | 파일 경로 | 용량(KB) | 상태 및 검토 의견 |
| :--- | :--- | :---: | :--- |
| `EAGER_ROUTE_IMPORT` | `src/app/erp/components/ErpHeader.tsx` | 6.7 | 초기 인증/헤더 셸 필수 컴포넌트 (정적 로딩 유지 타당) |
| `EAGER_ROUTE_IMPORT` | `src/app/erp/components/ErpLogin.tsx` | 4.1 | 초기 인증/헤더 셸 필수 컴포넌트 (정적 로딩 유지 타당) |

### 2.4 미참조 데드코드 후보 (`ORPHAN_CANDIDATE`, `Fan-In = 0`: 0개)

진입점(`page.tsx`, `layout.tsx`, `route.ts`, `middleware.ts`, `.css`, `.json`, `.sql`, `scripts/*.cjs`, `.d.ts`)을 제외하고 AST 역참조(`importedBy`)가 0건인 파일 목록이다.

| 파일 경로 | 계층 | 라인 수 | 용량(KB) | 실사 판정 |
| :--- | :--- | :---: | :---: | :--- |

### 2.5 런타임 DB 테이블별 접근 코드 매트릭스 (105개 테이블)

> DDL 정의 전용 파일(`schema.sql`, `scripts/init_erp_supabase.cjs`, `scripts/migrate_*.cjs`)을 제외한 런타임 API·도메인 라이브러리·RPA 스크립트 기준 테이블 접근 현황이다.

| DB 테이블명 | 접근 파일 수 | 접근 파일 목록 |
| :--- | :---: | :--- |
| `consumable_items` | 1 | `src/app/api/erp/consumables/route.ts` |
| `erp_ai_intel_settings` | 2 | `src/app/api/erp/gov-support/route.ts`, `src/lib/groqServerKey.ts` |
| `erp_annual_leave_resets` | 1 | `src/app/api/erp/employees/reset-leave/route.ts` |
| `erp_approval_requests` | 4 | `src/app/api/erp/approvals/route.ts`, `src/app/api/erp/leaves/route.ts`, `src/app/api/erp/overtimes/route.ts`, `src/app/api/erp/work-improvements/route.ts` |
| `erp_approval_rules` | 5 | `src/app/api/erp/approvals/route.ts`, `src/app/api/erp/approvals/rules/route.ts`, `src/app/api/erp/leaves/route.ts`, `src/app/api/erp/overtimes/route.ts`, `src/app/api/erp/work-improvements/route.ts` |
| `erp_approval_steps` | 4 | `src/app/api/erp/approvals/route.ts`, `src/app/api/erp/leaves/route.ts`, `src/app/api/erp/overtimes/route.ts`, `src/app/api/erp/work-improvements/route.ts` |
| `erp_asset_depreciation_logs` | 3 | `src/app/api/erp/assets/depreciation/route.ts`, `src/app/api/erp/rental/depreciation/route.ts`, `src/lib/erpDepreciationSync.ts` |
| `erp_asset_hour_logs` | 5 | `src/app/api/erp/rental/operating-hours/route.ts`, `src/lib/erpInoutTxService.ts`, `src/lib/rentalMaintenanceSchema.ts`, `src/lib/rentalMaintenanceTxService.ts`, `src/lib/rentalOperatingHoursTxService.ts` |
| `erp_asset_inout_logs` | 5 | `src/app/api/erp/assets/logs/route.ts`, `src/app/api/erp/assets/route.ts`, `src/app/api/erp/inout/route.ts`, `src/lib/erpInoutTxService.ts`, `src/lib/erpRentalContractService.ts` |
| `erp_asset_wear_states` | 3 | `src/app/api/erp/rental/operating-hours/route.ts`, `src/lib/rentalMaintenanceSchema.ts`, `src/lib/rentalOperatingHoursTxService.ts` |
| `erp_audit_logs` | 11 | `src/app/api/erp/employees/reset-leave/route.ts`, `src/app/api/erp/partners/check-biz-status/route.ts`, `src/app/api/erp/rental/assets/route.ts`, `src/app/api/erp/rental/contracts/route.ts`, `src/app/api/erp/rental/depreciation/route.ts`, `src/app/api/erp/services/contracts/route.ts`, `src/app/api/erp/tax-invoices/route.ts`, `src/app/api/erp/trade/purchases/route.ts`, `src/app/api/erp/trade/sales/route.ts`, `src/app/api/erp/warranties/claims/route.ts`, `src/lib/erpInoutTxService.ts` |
| `erp_bank_transactions` | 7 | `src/app/api/erp/bank-matching/route.ts`, `src/app/api/erp/financial-report/financialStatementsBuilder.ts`, `src/app/api/erp/financial-report/route.ts`, `src/app/api/erp/tax-invoices/reconcile/route.ts`, `src/app/api/erp/tax-invoices/route.ts`, `src/lib/erpBankClosing.ts`, `src/lib/erpBankReconcileService.ts` |
| `erp_corporate_document_versions` | 1 | `src/app/api/erp/corporate-docs/route.ts` |
| `erp_corporate_documents` | 1 | `src/app/api/erp/corporate-docs/route.ts` |
| `erp_custom_roles` | 1 | `src/app/api/erp/permissions/route.ts` |
| `erp_departments` | 6 | `src/app/api/erp/departments/route.ts`, `src/app/api/erp/employees/reset-leave/route.ts`, `src/app/api/erp/employees/route.ts`, `src/app/api/erp/organization/batch/route.ts`, `src/app/api/erp/work-improvements/route.ts`, `src/lib/erpApprovalServer.ts` |
| `erp_employees` | 25 | `src/app/api/erp/approvals/route.ts`, `src/app/api/erp/auth/change-password/route.ts`, `src/app/api/erp/auth/login/route.ts`, `src/app/api/erp/auth/session/route.ts`, `src/app/api/erp/departments/route.ts`, `src/app/api/erp/employees/reset-leave/route.ts`, `src/app/api/erp/employees/route.ts`, `src/app/api/erp/employment-contracts/route.ts`, `src/app/api/erp/expenses/route.ts`, `src/app/api/erp/leaves/route.ts`, `src/app/api/erp/organization/batch/route.ts`, `src/app/api/erp/overtimes/route.ts`, `src/app/api/erp/payroll/ocr/route.ts`, `src/app/api/erp/payroll/route.ts`, `src/app/api/erp/payroll/settlement/route.ts`, `src/app/api/erp/permissions/route.ts`, `src/app/api/erp/rental/maintenance/route.ts`, `src/app/api/erp/rental/vehicles/route.ts`, `src/app/api/erp/services/contracts/route.ts`, `src/app/api/erp/work-improvements/route.ts`, `src/lib/erpApprovalServer.ts`, `src/lib/erpEmployeeSchema.ts`, `src/lib/erpExpenseSchema.ts`, `src/lib/rentalMaintenanceSchema.ts`, `src/lib/rentalMaintenanceTxService.ts` |
| `erp_employment_contracts` | 1 | `src/app/api/erp/employment-contracts/route.ts` |
| `erp_expense_receipts` | 4 | `src/app/api/erp/expenses/route.ts`, `src/app/api/erp/payroll/route.ts`, `src/app/api/erp/payroll/settlement/route.ts`, `src/lib/erpExpenseSchema.ts` |
| `erp_financial_remarks` | 2 | `src/app/api/erp/financial-report/financialStatementsBuilder.ts`, `src/app/api/erp/financial-report/route.ts` |
| `erp_forklift_warranties` | 8 | `src/app/api/erp/assets/route.ts`, `src/app/api/erp/trade/sales/route.ts`, `src/app/api/erp/warranties/claims/route.ts`, `src/app/api/erp/warranties/route.ts`, `src/lib/erpInoutTxService.ts`, `src/lib/forkliftSchemaInit.ts`, `src/lib/forkliftWarrantyService.ts`, `src/lib/rentalOperatingHoursTxService.ts` |
| `erp_forklift_warranty_claims` | 4 | `src/app/api/erp/trade/sales/route.ts`, `src/app/api/erp/warranties/claims/route.ts`, `src/app/api/erp/warranties/route.ts`, `src/lib/forkliftSchemaInit.ts` |
| `erp_gov_support_items` | 1 | `src/app/api/erp/gov-support/route.ts` |
| `erp_hometax_rpa_settings` | 2 | `scripts/hometax-rpa-collect.cjs`, `src/app/api/erp/tax-invoices/hometax/route.ts` |
| `erp_leave_requests` | 5 | `src/app/api/erp/approvals/route.ts`, `src/app/api/erp/employees/route.ts`, `src/app/api/erp/leaves/route.ts`, `src/app/api/erp/organization/batch/route.ts`, `src/app/api/erp/payroll/settlement/route.ts` |
| `erp_obsidian_notes` | 1 | `src/app/api/erp/obsidian/route.ts` |
| `erp_overtimes` | 4 | `src/app/api/erp/approvals/route.ts`, `src/app/api/erp/overtimes/route.ts`, `src/app/api/erp/payroll/route.ts`, `src/app/api/erp/payroll/settlement/route.ts` |
| `erp_part_stock_movements` | 4 | `src/app/api/erp/rental/vehicle-stocks/route.ts`, `src/app/api/erp/trade/products/route.ts`, `src/lib/rentalMaintPartStockTx.ts`, `src/lib/rentalMaintenanceSchema.ts` |
| `erp_partner_contacts` | 3 | `src/app/api/erp/partners/contacts/route.ts`, `src/app/api/erp/partners/route.ts`, `src/app/api/erp/tax-invoices/route.ts` |
| `erp_partners` | 13 | `src/app/api/erp/inout/route.ts`, `src/app/api/erp/partners/check-biz-status/route.ts`, `src/app/api/erp/partners/route.ts`, `src/app/api/erp/rental-directory/rentalDirectorySyncService.ts`, `src/app/api/erp/rental/contracts/route.ts`, `src/app/api/erp/services/contracts/route.ts`, `src/app/api/erp/tax-invoices/popbill/route.ts`, `src/app/api/erp/tax-invoices/route.ts`, `src/app/api/erp/trade/billings/route.ts`, `src/app/api/erp/trade/sales/route.ts`, `src/lib/erpInoutTxService.ts`, `src/lib/erpRentalContractService.ts`, `src/lib/partnerStatusService.ts` |
| `erp_payroll_records` | 6 | `src/app/api/erp/approvals/route.ts`, `src/app/api/erp/expenses/route.ts`, `src/app/api/erp/payroll/route.ts`, `src/app/api/erp/payroll/settlement/route.ts`, `src/app/api/erp/services/contracts/route.ts`, `src/lib/erpExpenseSchema.ts` |
| `erp_payroll_settlements` | 3 | `src/app/api/erp/payroll/route.ts`, `src/app/api/erp/payroll/settlement/route.ts`, `src/lib/erpPayrollSettlementSchema.ts` |
| `erp_rental_assets` | 23 | `src/app/api/erp/assets/depreciation/route.ts`, `src/app/api/erp/assets/route.ts`, `src/app/api/erp/financial-report/route.ts`, `src/app/api/erp/inout/route.ts`, `src/app/api/erp/products/route.ts`, `src/app/api/erp/rental/assets/route.ts`, `src/app/api/erp/rental/billings/route.ts`, `src/app/api/erp/rental/contracts/route.ts`, `src/app/api/erp/rental/depreciation/route.ts`, `src/app/api/erp/rental/maintenance/route.ts`, `src/app/api/erp/rental/operating-hours/route.ts`, `src/app/api/erp/rental/vehicle-stocks/route.ts`, `src/app/api/erp/tax-invoices/route.ts`, `src/app/api/erp/warranties/claims/route.ts`, `src/app/api/erp/warranties/route.ts`, `src/lib/erpDepreciationSync.ts`, `src/lib/erpInoutTxService.ts`, `src/lib/erpRentalContractService.ts`, `src/lib/forkliftSchemaInit.ts`, `src/lib/rentalMaintenanceSchema.ts`, `src/lib/rentalMaintenanceTxService.ts`, `src/lib/rentalOperatingHoursTxService.ts`, `src/lib/rentalSchemaInit.ts` |
| `erp_rental_billings` | 9 | `scripts/hometax-rpa-collect.cjs`, `src/app/api/erp/inout/route.ts`, `src/app/api/erp/rental/billings/route.ts`, `src/app/api/erp/rental/contracts/route.ts`, `src/app/api/erp/tax-invoices/hometax/route.ts`, `src/app/api/erp/tax-invoices/route.ts`, `src/lib/erpBankReconcileService.ts`, `src/lib/erpInoutTxService.ts`, `src/lib/erpTaxReconcileEngine.ts` |
| `erp_rental_biz_directory` | 2 | `src/app/api/erp/rental-directory/rentalDirectorySyncService.ts`, `src/app/api/erp/rental-directory/route.ts` |
| `erp_rental_contracts` | 9 | `src/app/api/erp/inout/route.ts`, `src/app/api/erp/partners/route.ts`, `src/app/api/erp/rental/billings/route.ts`, `src/app/api/erp/rental/contracts/route.ts`, `src/app/api/erp/tax-invoices/route.ts`, `src/lib/erpInoutTxService.ts`, `src/lib/erpRentalContractService.ts`, `src/lib/forkliftSchemaInit.ts`, `src/lib/rentalSchemaInit.ts` |
| `erp_rental_maintenance_parts` | 4 | `src/app/api/erp/rental/maintenance/route.ts`, `src/lib/rentalMaintPartStockTx.ts`, `src/lib/rentalMaintenanceSchema.ts`, `src/lib/rentalMaintenanceTxService.ts` |
| `erp_rental_maintenances` | 4 | `src/app/api/erp/rental/maintenance/route.ts`, `src/app/api/erp/rental/vehicle-stocks/route.ts`, `src/lib/rentalMaintenanceSchema.ts`, `src/lib/rentalMaintenanceTxService.ts` |
| `erp_rental_products` | 17 | `src/app/api/erp/assets/depreciation/route.ts`, `src/app/api/erp/assets/route.ts`, `src/app/api/erp/financial-report/route.ts`, `src/app/api/erp/inout/route.ts`, `src/app/api/erp/products/route.ts`, `src/app/api/erp/rental/assets/route.ts`, `src/app/api/erp/rental/billings/route.ts`, `src/app/api/erp/rental/contracts/route.ts`, `src/app/api/erp/rental/maintenance/route.ts`, `src/app/api/erp/rental/operating-hours/route.ts`, `src/app/api/erp/rental/products/route.ts`, `src/app/api/erp/tax-invoices/route.ts`, `src/lib/erpDepreciationSync.ts`, `src/lib/erpInoutTxService.ts`, `src/lib/erpRentalContractService.ts`, `src/lib/forkliftSchemaInit.ts`, `src/lib/rentalMaintenanceTxService.ts` |
| `erp_role_permissions` | 3 | `src/app/api/erp/employees/route.ts`, `src/app/api/erp/permissions/route.ts`, `src/lib/erpRbacGuard.ts` |
| `erp_security_audit_logs` | 1 | `src/lib/erpSecurityAudit.ts` |
| `erp_service_billings` | 7 | `scripts/hometax-rpa-collect.cjs`, `src/app/api/erp/services/billings/route.ts`, `src/app/api/erp/services/contracts/route.ts`, `src/app/api/erp/tax-invoices/hometax/route.ts`, `src/app/api/erp/tax-invoices/route.ts`, `src/lib/erpBankReconcileService.ts`, `src/lib/erpTaxReconcileEngine.ts` |
| `erp_service_contracts` | 5 | `src/app/api/erp/partners/route.ts`, `src/app/api/erp/payroll/route.ts`, `src/app/api/erp/services/billings/route.ts`, `src/app/api/erp/services/contracts/route.ts`, `src/app/api/erp/tax-invoices/route.ts` |
| `erp_service_vehicles` | 6 | `src/app/api/erp/rental/maintenance/route.ts`, `src/app/api/erp/rental/vehicle-stocks/route.ts`, `src/app/api/erp/rental/vehicles/route.ts`, `src/lib/rentalMaintPartStockTx.ts`, `src/lib/rentalMaintenanceSchema.ts`, `src/lib/rentalMaintenanceTxService.ts` |
| `erp_share_files` | 4 | `src/app/api/erp/cloud-shares/files/route.ts`, `src/app/api/erp/cloud-shares/route.ts`, `src/app/api/share/[code]/download/route.ts`, `src/app/api/share/[code]/route.ts` |
| `erp_share_folders` | 4 | `src/app/api/erp/cloud-shares/files/route.ts`, `src/app/api/erp/cloud-shares/route.ts`, `src/app/api/share/[code]/download/route.ts`, `src/app/api/share/[code]/route.ts` |
| `erp_shareholder_registry` | 1 | `src/app/api/erp/shareholder-registry/route.ts` |
| `erp_system_secrets` | 2 | `src/app/api/erp/rental-directory/route.ts`, `src/lib/r2ErpVault.ts` |
| `erp_tax_invoices` | 16 | `scripts/hometax-rpa-collect.cjs`, `src/app/api/erp/assets/depreciation/route.ts`, `src/app/api/erp/bank-matching/route.ts`, `src/app/api/erp/financial-report/financialStatementsBuilder.ts`, `src/app/api/erp/financial-report/route.ts`, `src/app/api/erp/rental/billings/route.ts`, `src/app/api/erp/services/billings/route.ts`, `src/app/api/erp/tax-invoices/hometax/route.ts`, `src/app/api/erp/tax-invoices/popbill/route.ts`, `src/app/api/erp/tax-invoices/reconcile/route.ts`, `src/app/api/erp/tax-invoices/route.ts`, `src/app/api/erp/tax-invoices/viewer/route.ts`, `src/app/api/erp/trade/billings/route.ts`, `src/app/api/erp/trade/sales/route.ts`, `src/lib/erpBankReconcileService.ts`, `src/lib/erpDepreciationSync.ts` |
| `erp_tax_payments` | 2 | `src/app/api/erp/financial-report/financialStatementsBuilder.ts`, `src/app/api/erp/financial-report/route.ts` |
| `erp_trade_billings` | 6 | `scripts/hometax-rpa-collect.cjs`, `src/app/api/erp/tax-invoices/hometax/route.ts`, `src/app/api/erp/tax-invoices/route.ts`, `src/app/api/erp/trade/billings/route.ts`, `src/lib/erpBankReconcileService.ts`, `src/lib/erpTaxReconcileEngine.ts` |
| `erp_trade_products` | 11 | `src/app/api/erp/rental/maintenance/route.ts`, `src/app/api/erp/rental/vehicle-stocks/route.ts`, `src/app/api/erp/rental/vehicles/route.ts`, `src/app/api/erp/tax-invoices/route.ts`, `src/app/api/erp/trade/billings/route.ts`, `src/app/api/erp/trade/products/route.ts`, `src/app/api/erp/trade/purchases/route.ts`, `src/app/api/erp/trade/sales/route.ts`, `src/lib/forkliftSchemaInit.ts`, `src/lib/rentalMaintPartStockTx.ts`, `src/lib/rentalMaintenanceSchema.ts` |
| `erp_trade_purchases` | 2 | `src/app/api/erp/trade/products/route.ts`, `src/app/api/erp/trade/purchases/route.ts` |
| `erp_trade_sales` | 8 | `scripts/hometax-rpa-collect.cjs`, `src/app/api/erp/tax-invoices/hometax/route.ts`, `src/app/api/erp/tax-invoices/route.ts`, `src/app/api/erp/trade/billings/route.ts`, `src/app/api/erp/trade/products/route.ts`, `src/app/api/erp/trade/sales/route.ts`, `src/app/api/erp/trade/settlement/route.ts`, `src/lib/forkliftSchemaInit.ts` |
| `erp_vehicle_part_stocks` | 5 | `src/app/api/erp/rental/maintenance/route.ts`, `src/app/api/erp/rental/vehicle-stocks/route.ts`, `src/app/api/erp/rental/vehicles/route.ts`, `src/lib/rentalMaintPartStockTx.ts`, `src/lib/rentalMaintenanceSchema.ts` |
| `erp_work_improvements` | 2 | `src/app/api/erp/approvals/route.ts`, `src/app/api/erp/work-improvements/route.ts` |
| `hr_sa_approval_line_templates` | 4 | `src/app/api/hr/approval-lines/route.ts`, `src/app/api/hr/requests/route.ts`, `src/lib/hrApprovalLineResolver.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_attendance_logs` | 5 | `src/app/api/hr/attendance/route.ts`, `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/payroll/route.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/hrWeeklyApprovalService.ts` |
| `hr_sa_board_posts` | 4 | `src/app/api/hr/board/route.ts`, `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/leave-promotions/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_board_reads` | 3 | `src/app/api/hr/board/route.ts`, `src/app/api/hr/bootstrap/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_certificates` | 3 | `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/contracts/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_companies` | 16 | `src/app/api/hr/approval-lines/route.ts`, `src/app/api/hr/auth/login/route.ts`, `src/app/api/hr/auth/switch/route.ts`, `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/contracts/route.ts`, `src/app/api/hr/leave-promotions/route.ts`, `src/app/api/hr/leaves/route.ts`, `src/app/api/hr/movements/route.ts`, `src/app/api/hr/organization/route.ts`, `src/app/api/hr/regulations/route.ts`, `src/app/api/hr/schedules/route.ts`, `src/app/api/hr/weekly-approvals/route.ts`, `src/lib/hrApprovalLineResolver.ts`, `src/lib/hrEmployeeImportService.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/hrWeeklyApprovalService.ts` |
| `hr_sa_contract_templates` | 3 | `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/contracts/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_contracts` | 3 | `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/contracts/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_departments` | 19 | `src/app/api/hr/approval-lines/route.ts`, `src/app/api/hr/attendance/route.ts`, `src/app/api/hr/auth/login/route.ts`, `src/app/api/hr/auth/session/route.ts`, `src/app/api/hr/auth/switch/route.ts`, `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/contracts/route.ts`, `src/app/api/hr/leave-promotions/route.ts`, `src/app/api/hr/leaves/route.ts`, `src/app/api/hr/movements/route.ts`, `src/app/api/hr/organization/route.ts`, `src/app/api/hr/payroll/route.ts`, `src/app/api/hr/requests/route.ts`, `src/app/api/hr/schedules/route.ts`, `src/app/api/hr/weekly-approvals/route.ts`, `src/lib/hrApprovalLineResolver.ts`, `src/lib/hrEmployeeImportService.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/hrWeeklyApprovalService.ts` |
| `hr_sa_device_change_logs` | 3 | `src/app/api/hr/attendance/route.ts`, `src/app/api/hr/webauthn/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_employee_documents` | 3 | `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/contracts/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_employees` | 26 | `src/app/api/hr/approval-lines/route.ts`, `src/app/api/hr/attendance/route.ts`, `src/app/api/hr/auth/change-password/route.ts`, `src/app/api/hr/auth/login/route.ts`, `src/app/api/hr/auth/session/route.ts`, `src/app/api/hr/auth/switch/route.ts`, `src/app/api/hr/board/route.ts`, `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/contracts/route.ts`, `src/app/api/hr/leave-promotions/route.ts`, `src/app/api/hr/leaves/route.ts`, `src/app/api/hr/movements/route.ts`, `src/app/api/hr/organization/route.ts`, `src/app/api/hr/payroll/route.ts`, `src/app/api/hr/permissions/route.ts`, `src/app/api/hr/regulations/route.ts`, `src/app/api/hr/requests/route.ts`, `src/app/api/hr/rooms/route.ts`, `src/app/api/hr/schedules/route.ts`, `src/app/api/hr/settings/route.ts`, `src/app/api/hr/webauthn/route.ts`, `src/app/api/hr/weekly-approvals/route.ts`, `src/lib/hrApprovalLineResolver.ts`, `src/lib/hrEmployeeImportService.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/hrWeeklyApprovalService.ts` |
| `hr_sa_employment_policies` | 5 | `src/app/api/hr/attendance/route.ts`, `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/payroll/route.ts`, `src/app/api/hr/schedules/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_leave_promotions` | 3 | `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/leave-promotions/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_leave_reset_logs` | 2 | `src/app/api/hr/leaves/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_meeting_rooms` | 3 | `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/rooms/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_payrolls` | 3 | `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/payroll/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_permission_group_menus` | 4 | `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/permissions/route.ts`, `src/app/api/hr/regulations/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_permission_groups` | 6 | `src/app/api/hr/auth/switch/route.ts`, `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/permissions/route.ts`, `src/app/api/hr/regulations/route.ts`, `src/app/api/hr/weekly-approvals/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_personnel_movements` | 2 | `src/app/api/hr/movements/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_punch_attempt_logs` | 3 | `src/app/api/hr/attendance/route.ts`, `src/app/api/hr/bootstrap/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_regulation_clauses` | 2 | `src/app/api/hr/regulations/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_regulation_versions` | 2 | `src/app/api/hr/regulations/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_regulations` | 2 | `src/app/api/hr/regulations/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_requests` | 6 | `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/leave-promotions/route.ts`, `src/app/api/hr/leaves/route.ts`, `src/app/api/hr/requests/route.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/hrWeeklyApprovalService.ts` |
| `hr_sa_room_bookings` | 3 | `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/rooms/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_settings` | 3 | `src/app/api/hr/leave-promotions/route.ts`, `src/app/api/hr/settings/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_webauthn_challenges` | 3 | `src/app/api/hr/contracts/route.ts`, `src/app/api/hr/webauthn/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_webauthn_credentials` | 4 | `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/contracts/route.ts`, `src/app/api/hr/webauthn/route.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_weekly_approvals` | 3 | `src/app/api/hr/weekly-approvals/route.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/hrWeeklyApprovalService.ts` |
| `hr_sa_work_locations` | 8 | `src/app/api/hr/attendance/route.ts`, `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/contracts/route.ts`, `src/app/api/hr/organization/route.ts`, `src/app/api/hr/payroll/route.ts`, `src/app/api/hr/schedules/route.ts`, `src/lib/hrEmployeeImportService.ts`, `src/lib/hrStandaloneSchema.ts` |
| `hr_sa_work_schedules` | 8 | `src/app/api/hr/attendance/route.ts`, `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/contracts/route.ts`, `src/app/api/hr/organization/route.ts`, `src/app/api/hr/payroll/route.ts`, `src/app/api/hr/schedules/route.ts`, `src/lib/hrEmployeeImportService.ts`, `src/lib/hrStandaloneSchema.ts` |
| `scm_demo_auth_logs` | 4 | `src/app/api/scm/action/route.ts`, `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts` |
| `scm_demo_gr_drafts` | 4 | `src/app/api/scm/action/route.ts`, `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts` |
| `scm_demo_grs` | 4 | `src/app/api/scm/action/route.ts`, `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts` |
| `scm_demo_item_vendors` | 4 | `src/app/api/scm/action/route.ts`, `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts` |
| `scm_demo_items` | 5 | `src/app/api/scm/action/route.ts`, `src/app/api/scm/ocr/route.ts`, `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts` |
| `scm_demo_materials` | 4 | `src/app/api/scm/action/route.ts`, `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts` |
| `scm_demo_noti_logs` | 3 | `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts` |
| `scm_demo_orgs` | 4 | `src/app/api/scm/action/route.ts`, `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts` |
| `scm_demo_period_locks` | 4 | `src/app/api/scm/action/route.ts`, `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts` |
| `scm_demo_po_lines` | 5 | `src/app/api/scm/action/route.ts`, `src/app/api/scm/ocr/route.ts`, `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts` |
| `scm_demo_po_logs` | 4 | `src/app/api/scm/action/route.ts`, `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts` |
| `scm_demo_pos` | 5 | `src/app/api/scm/action/route.ts`, `src/app/api/scm/ocr/route.ts`, `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts` |
| `scm_demo_price_hists` | 4 | `src/app/api/scm/action/route.ts`, `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts` |
| `scm_demo_rank_logs` | 4 | `src/app/api/scm/action/route.ts`, `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts` |
| `scm_demo_tax_invoices` | 4 | `src/app/api/scm/action/route.ts`, `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts` |
| `scm_demo_users` | 4 | `src/app/api/scm/action/route.ts`, `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts` |
| `scm_demo_vendors` | 5 | `src/app/api/scm/action/route.ts`, `src/app/api/scm/ocr/route.ts`, `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts` |

---

## 제3장. 7개 그룹·34개 `ErpMenuKey` 메뉴 ↔ UI 탭 ↔ API ↔ 권한키 1:1 매핑 총괄표

`src/app/erp/erpMenuConfig.ts`의 `CATEGORIES` 및 `MENU_PERM_KEY_MAP`과 `src/app/erp/page.tsx`의 `renderMenuContent` 분기를 AST로 추출한 메뉴 연결 표이다.

| 그룹 | `ErpMenuKey` | 메뉴 레이블 | 권한키(`permKey`) | 연결 UI 탭 컴포넌트 | 하위 모듈·데이터 파일 | 호출 API 엔드포인트 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 인사·근태 (`HR`) | `ORG` | 조직 인사관리 | `org` | `src/app/erp/components/OrganizationTab.tsx` | `src/app/erp/components/organization/OrgActionModalsAndAuditBar.tsx`, `src/app/erp/components/organization/OrgTreeAndMemberGrid.tsx`, `src/app/erp/components/organization/ProfileCompensationAndLeaveSection.tsx`, `src/app/erp/components/organization/SelectedProfilePanel.tsx`, `src/app/erp/components/organization/organizationTypes.ts`, `src/app/erp/components/organization/useOrganizationController.ts` | `/api/erp/departments`, `/api/erp/employees`, `/api/erp/organization/batch` |
| 인사·근태 (`HR`) | `CORPORATE_DOCS` | 법인 중요문서 (설립·정관) | `org` | `src/app/erp/components/CorporateDocumentTab.tsx` | `src/app/erp/components/corporate-docs/CorporateDocVaultSubTab.tsx`, `src/app/erp/components/corporate-docs/EntityManualSubTabs.tsx`, `src/app/erp/components/corporate-docs/TemplateStudioPreviewSheet.tsx`, `src/app/erp/components/corporate-docs/TemplateStudioSubTab.tsx`, `src/app/erp/components/corporate-docs/UploadDocModal.tsx`, `src/app/erp/components/corporate-docs/corporateDocTemplates.ts`, `src/app/erp/components/corporate-docs/corporateDocTypes.ts` | `/api/erp/corporate-docs`, `/api/erp/shareholder-registry` |
| 인사·근태 (`HR`) | `EMPLOYMENT_CONTRACT` | 근로계약서 관리 | `org` | `src/app/erp/components/EmploymentContractTab.tsx` | `src/app/erp/components/employment-contracts/ContractDocumentPreviewPanel.tsx`, `src/app/erp/components/employment-contracts/EmploymentContractFormAndListPanel.tsx`, `src/app/erp/components/employment-contracts/employmentContractTypes.ts` | `/api/erp/employees`, `/api/erp/employment-contracts`, `/api/erp/employment-contracts/ocr`, `/api/erp/vault` |
| 인사·근태 (`HR`) | `PERMISSIONS` | 사용자 및 권한 | `users` | `src/app/erp/components/PermissionsTab.tsx` | 없음 | `/api/erp/employees`, `/api/erp/permissions` |
| 인사·근태 (`HR`) | `LEAVE_APPLY` | 연차 신청 | `leave_apply` | `src/app/erp/components/LeaveApplyTab.tsx` | 없음 | `/api/erp/employees`, `/api/erp/leaves` |
| 인사·근태 (`HR`) | `LEAVE_MANAGE` | 연차 관리 | `leave_manage` | `src/app/erp/components/LeaveManageTab.tsx` | 없음 | `/api/erp/departments`, `/api/erp/employees`, `/api/erp/employees/reset-leave`, `/api/erp/leaves` |
| 인사·근태 (`HR`) | `OT_MANAGE` | 초과근무 관리 | `ot_manage` | `src/app/erp/components/OtManagementTab.tsx` | `src/app/erp/components/overtime/OtRequestModal.tsx` | `/api/erp/departments`, `/api/erp/employees`, `/api/erp/overtimes` |
| 인사·근태 (`HR`) | `EXPENSE_RECEIPT` | 개인경비 영수증 등록 | `expense_receipt` | `src/app/erp/components/ExpenseReceiptTab.tsx` | `src/app/erp/components/expenses/ExpenseCreateAndPreviewModals.tsx` | `/api/erp/departments`, `/api/erp/employees`, `/api/erp/expenses`, `/api/erp/vault` |
| 인사·근태 (`HR`) | `WORK_RULES` | 취업규칙 (표준안) | `work_rules` | `src/app/erp/components/WorkRulesTab.tsx` | `src/app/erp/data/workRulesStandardData.ts` | 없음 |
| 인사·근태 (`HR`) | `RETIREMENT_PENSION_GUIDE` | 퇴직연금 도입 안내 | `work_rules` | `src/app/erp/components/RetirementPensionGuideTab.tsx` | 없음 | 없음 |
| 전자결재 (`APPROVAL`) | `APPROVAL_INBOX` | 내 결재함 | `approval_inbox` | `src/app/erp/components/ApprovalInboxTab.tsx` | 없음 | `/api/erp/approvals` |
| 전자결재 (`APPROVAL`) | `WORK_IMPROVEMENT` | 업무개선 보고서 | `work_improvement` | `src/app/erp/components/WorkImprovementTab.tsx` | `src/app/erp/components/work-improvement/WorkImprovementA4Studio.tsx`, `src/app/erp/components/work-improvement/workImprovementTypes.ts` | `/api/erp/work-improvements` |
| 전자결재 (`APPROVAL`) | `APPROVAL_RULES` | 결재선 규칙 설정 | `approval_rules` | `src/app/erp/components/ApprovalRulesTab.tsx` | 없음 | `/api/erp/approvals/rules` |
| 재무·회계 (`FINANCE`) | `FINANCIAL_REPORT` | 경영지표 보고서 | `bank_matching` | `src/app/erp/components/FinancialReportTab.tsx` | `src/app/erp/components/financial-report/AccountingStandardModals.tsx`, `src/app/erp/components/financial-report/FinancialDetailLedgerSection.tsx`, `src/app/erp/components/financial-report/FinancialStatementsBoard.tsx`, `src/app/erp/components/financial-report/MonthlyAccountMatrixSection.tsx`, `src/app/erp/components/financial-report/financialReportTypes.ts`, `src/app/erp/data/accountSubjectStandardsMap.ts`, `src/app/erp/data/accountingStandardsMeta.ts` | `/api/erp/accounting-standards`, `/api/erp/financial-report` |
| 재무·회계 (`FINANCE`) | `BANK_MATCHING` | 은행 입출금 대장 | `bank_matching` | `src/app/erp/components/BankMatchingTab.tsx` | `src/app/erp/components/bank-matching/BankLedgerGridAndSummary.tsx`, `src/app/erp/components/bank-matching/BankMatchModal.tsx`, `src/app/erp/components/bank-matching/BankUploadModal.tsx`, `src/app/erp/components/bank-matching/ManualTransactionModal.tsx`, `src/app/erp/components/bank-matching/bankMatchingTypes.ts` | `/api/erp/bank-matching`, `/api/erp/tax-invoices` |
| 재무·회계 (`FINANCE`) | `PAYROLL` | 급여 정산관리 | `payroll` | `src/app/erp/components/PayrollTab.tsx` | `src/app/erp/components/payroll/PayrollEditAndOcrModals.tsx`, `src/app/erp/components/payroll/PayrollLedgerSubView.tsx`, `src/app/erp/components/payroll/PayrollSettlementFolderAndNotes.tsx`, `src/app/erp/components/payroll/PayrollTaxAccountantSubView.tsx` | `/api/erp/payroll`, `/api/erp/payroll/ocr`, `/api/erp/payroll/settlement` |
| 재무·회계 (`FINANCE`) | `ACCOUNTING_STANDARD` | 중소기업회계기준 | `bank_matching` | `src/app/erp/components/AccountingStandardsTab.tsx` | `src/app/erp/data/accountingStandardsMeta.ts` | `/api/erp/accounting-standards` |
| 재무·회계 (`FINANCE`) | `GENERAL_ACCOUNTING_STANDARD` | 일반기업회계기준 | `bank_matching` | `src/app/erp/components/GeneralAccountingStandardsTab.tsx` | `src/app/erp/data/generalAccountingStandardsTypes.ts` | `/api/erp/accounting-standards` |
| 거래처 관리 (`PARTNER`) | `CUSTOMER` | 고객 관리 (매출처) | `customer` | `src/app/erp/components/PartnerManagementTab.tsx` | `src/app/erp/components/partners/BankCopyOcrModal.tsx`, `src/app/erp/components/partners/BizCertOcrModal.tsx`, `src/app/erp/components/partners/BizStatusBatchModal.tsx`, `src/app/erp/components/partners/ContactFormModal.tsx`, `src/app/erp/components/partners/PartnerDocViewerModal.tsx`, `src/app/erp/components/partners/PartnerDossierPanel.tsx`, `src/app/erp/components/partners/PartnerFormModal.tsx`, `src/app/erp/components/partners/PartnerListPanel.tsx`, `src/app/erp/components/partners/partnerFormHelpers.ts`, `src/app/erp/components/partners/partnerPdfUtils.ts`, `src/app/erp/components/partners/partnerTypes.ts`, `src/app/erp/components/partners/usePartnerDocAndNtsActions.ts` | `/api/erp/employees`, `/api/erp/partners`, `/api/erp/partners/check-biz-status`, `/api/erp/partners/contacts`, `/api/erp/partners/ocr-bank`, `/api/erp/partners/ocr-biz-cert`, `/api/erp/partners/ocr-card` |
| 거래처 관리 (`PARTNER`) | `VENDOR` | 매입거래처 관리 | `vendor` | `src/app/erp/components/PartnerManagementTab.tsx` | `src/app/erp/components/partners/BankCopyOcrModal.tsx`, `src/app/erp/components/partners/BizCertOcrModal.tsx`, `src/app/erp/components/partners/BizStatusBatchModal.tsx`, `src/app/erp/components/partners/ContactFormModal.tsx`, `src/app/erp/components/partners/PartnerDocViewerModal.tsx`, `src/app/erp/components/partners/PartnerDossierPanel.tsx`, `src/app/erp/components/partners/PartnerFormModal.tsx`, `src/app/erp/components/partners/PartnerListPanel.tsx`, `src/app/erp/components/partners/partnerFormHelpers.ts`, `src/app/erp/components/partners/partnerPdfUtils.ts`, `src/app/erp/components/partners/partnerTypes.ts`, `src/app/erp/components/partners/usePartnerDocAndNtsActions.ts` | `/api/erp/employees`, `/api/erp/partners`, `/api/erp/partners/check-biz-status`, `/api/erp/partners/contacts`, `/api/erp/partners/ocr-bank`, `/api/erp/partners/ocr-biz-cert`, `/api/erp/partners/ocr-card` |
| 자산관리 (`ASSET`) | `PRODUCT` | 제품 관리 | `product` | `src/app/erp/components/ProductManagementTab.tsx` | `src/app/erp/components/products/ProductDossierAndAddModal.tsx` | `/api/erp/assets`, `/api/erp/products` |
| 자산관리 (`ASSET`) | `ASSET` | 자산 관리 | `asset` | `src/app/erp/components/AssetManagementTab.tsx` | `src/app/erp/components/assets/AssetAcquireModal.tsx`, `src/app/erp/components/assets/AssetDepreciationLedgerView.tsx`, `src/app/erp/components/assets/AssetDossierDrawer.tsx`, `src/app/erp/components/assets/AssetSummaryAndDetailTables.tsx`, `src/app/erp/components/assets/assetTypes.ts` | `/api/erp/assets`, `/api/erp/assets/depreciation`, `/api/erp/assets/logs`, `/api/erp/products`, `/api/erp/trade/products` |
| 자산관리 (`ASSET`) | `WARRANTY` | 차대번호 보증관리 | `warranty` | `src/app/erp/components/WarrantyManagementTab.tsx` | `src/app/erp/components/warranty/WarrantyDossierAndAddModal.tsx` | `/api/erp/assets`, `/api/erp/partners`, `/api/erp/warranties`, `/api/erp/warranties/claims` |
| 자산관리 (`ASSET`) | `RENTAL_MAINTENANCE` | 렌탈 정비·부품관리 | `rental_maintenance` | `src/app/erp/components/RentalMaintenanceTab.tsx` | `src/app/erp/components/rental-maintenance/HoursWearAndVehicleStockTabs.tsx`, `src/app/erp/components/rental-maintenance/MaintenanceActivitiesAndPmSubTabs.tsx`, `src/app/erp/components/rental-maintenance/RentalMaintActivityModal.tsx`, `src/app/erp/components/rental-maintenance/RentalMaintStockVehicleModals.tsx`, `src/app/erp/components/rental-maintenance/rentalMaintenanceTypes.ts` | `/api/erp/rental/maintenance`, `/api/erp/rental/operating-hours`, `/api/erp/rental/vehicle-stocks`, `/api/erp/rental/vehicles` |
| 입출고관리 (`INOUT`) | `OUTBOUND_REG` | 출고등록 | `outbound_reg` | `src/app/erp/components/OutboundRegTab.tsx` | `src/app/erp/components/outbound/OutboundBillingAndLogsPanel.tsx` | `/api/erp/inout`, `/api/erp/products`, `/api/erp/trade/products` |
| 입출고관리 (`INOUT`) | `INBOUND_REG` | 입고등록 | `inbound_reg` | `src/app/erp/components/InboundRegTab.tsx` | 없음 | `/api/erp/inout` |
| 영업·계약 (`BUSINESS`) | `TRADE` | 판매용 (커머스) | `trade` | `src/app/erp/components/TradeTab.tsx` | `src/app/erp/components/trade/TradeInventoryAndProductsSubTabs.tsx`, `src/app/erp/components/trade/TradeProductPurchaseModals.tsx`, `src/app/erp/components/trade/TradeSaleBillingModals.tsx`, `src/app/erp/components/trade/TradeSalesBillingSubTabs.tsx`, `src/app/erp/components/trade/tradeHelpers.ts` | `/api/erp/partners`, `/api/erp/tax-invoices`, `/api/erp/trade/billings`, `/api/erp/trade/products`, `/api/erp/trade/purchases`, `/api/erp/trade/sales`, `/api/erp/trade/settlement` |
| 영업·계약 (`BUSINESS`) | `RENTAL` | 임대 계약/청구 | `rental` | `src/app/erp/components/RentalTab.tsx` | `src/app/erp/components/rental/RentalAddContractModal.tsx`, `src/app/erp/components/rental/RentalAssetModelModals.tsx`, `src/app/erp/components/rental/RentalEditContractModal.tsx`, `src/app/erp/components/rental/RentalSubTabGrids.tsx`, `src/app/erp/components/rental/rentalTypes.ts`, `src/app/erp/components/rental/useRentalTabController.ts` | `/api/erp/partners`, `/api/erp/rental/assets`, `/api/erp/rental/billings`, `/api/erp/rental/contracts`, `/api/erp/rental/depreciation`, `/api/erp/rental/products`, `/api/erp/tax-invoices`, `/api/erp/trade/products` |
| 영업·계약 (`BUSINESS`) | `SERVICES` | 용역 관리 (운영/개발) | `service` | `src/app/erp/components/ServiceTab.tsx` | `src/app/erp/components/service/ProRataFormulaGuideBox.tsx`, `src/app/erp/components/service/ServiceAddContractModal.tsx`, `src/app/erp/components/service/ServiceBillingModal.tsx`, `src/app/erp/components/service/ServiceEditContractModal.tsx`, `src/app/erp/components/service/ServiceLedgersAndDocModal.tsx`, `src/app/erp/components/service/serviceTypes.ts`, `src/app/erp/components/service/useServiceTabController.ts` | `/api/erp/employees`, `/api/erp/overtimes`, `/api/erp/partners`, `/api/erp/services/billings`, `/api/erp/services/contracts` |
| 영업·계약 (`BUSINESS`) | `TAX` | 매입·매출 세금계산서 | `tax_invoice` | `src/app/erp/components/TaxInvoiceTab.tsx` | `src/app/erp/components/tax-invoice/TaxInvoiceIssueAndDetailModals.tsx`, `src/app/erp/components/tax-invoice/TaxInvoiceReconcileModal.tsx`, `src/app/erp/components/tax-invoice/TaxKpiAndFilterBar.tsx`, `src/app/erp/components/tax-invoice/TaxLedgerSubTab.tsx`, `src/app/erp/components/tax-invoice/TaxUnissuedAndSyncSubTabs.tsx`, `src/app/erp/components/tax-invoice/useTaxInvoiceController.ts` | `/api/erp/partners`, `/api/erp/tax-invoices`, `/api/erp/tax-invoices/hometax`, `/api/erp/tax-invoices/popbill`, `/api/erp/tax-invoices/reconcile` |
| 영업·계약 (`BUSINESS`) | `CLOUD_SHARE` | 클라우드 자료실 | `cloud_share` | `src/app/erp/components/CloudShareTab.tsx` | 없음 | `/api/erp/cloud-shares`, `/api/erp/cloud-shares/files`, `/api/share/[code]/download` |
| 영업·계약 (`BUSINESS`) | `GOV_SUPPORT` | 정부지원·뉴스·트렌드 | `gov_support` | `src/app/erp/components/GovSupportIntelTab.tsx` | `src/app/erp/components/gov-support/GovSupportDossierPanel.tsx`, `src/app/erp/components/gov-support/GovSupportModals.tsx`, `src/app/erp/components/gov-support/govSupportTypes.ts` | `/api/erp/gov-support`, `/api/erp/obsidian` |
| 영업·계약 (`BUSINESS`) | `RENTAL_BIZ_DIR` | 렌탈 사업자 DB (FL·AWP·OA) | `rental_biz_dir` | `src/app/erp/components/RentalBizDirectoryTab.tsx` | `src/app/erp/components/rental-biz-dir/PortalGuideModal.tsx`, `src/app/erp/components/rental-biz-dir/RentalBizDetailPanel.tsx`, `src/app/erp/components/rental-biz-dir/RentalBizFormModal.tsx`, `src/app/erp/components/rental-biz-dir/RentalBizToolbarAndGrid.tsx`, `src/app/erp/components/rental-biz-dir/rentalBizTypes.ts` | `/api/erp/obsidian`, `/api/erp/rental-directory` |
| 영업·계약 (`BUSINESS`) | `OBSIDIAN_VAULT` | 옵시디언 노트 (PC·폰 연동) | `obsidian_vault` | `src/app/erp/components/ObsidianVaultTab.tsx` | `src/app/erp/components/obsidian/ObsidianSyncAndErrorModals.tsx`, `src/app/erp/components/obsidian/obsidianMarkdownPreview.tsx` | `/api/erp/obsidian` |

---

## 제4장. 계층별 전체 코드 파일 상세 기능 명세 (398개 전수)

### 4.1 `L1_SHELL_SECURITY` — 진입 셸 및 보안 가드 계층 (18개)

대상 범위: src/app/erp/ · src/middleware.ts · ClientSecurityGuard

#### 4.1.1 `public/erp-manifest.json`
- **규모 / 계층 / 메뉴ID**: 31줄 (0.7 KB) / `L1_SHELL_SECURITY` / `SHELL` / 대칭·연관 쌍: `src/app/erp/layout.tsx`
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: ERP 웹앱 PWA 매니페스트 파일. 앱 명칭, 시작 경로(/erp), 스코프(/erp), standalone 디스플레이 모드, 배경·테마 색상, 아이콘 규격 정의.

#### 4.1.2 `public/hr-manifest.json`
- **규모 / 계층 / 메뉴ID**: 32줄 (0.7 KB) / `L1_SHELL_SECURITY` / `HR_SHELL` / 대칭·연관 쌍: `src/app/hr/layout.tsx`
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 독립 인사·근태 웹앱 PWA 매니페스트. 시작 경로(/hr), 스코프(/hr), standalone 표시 모드, 테마 색상 및 아이콘 규격을 정의한다.

#### 4.1.3 `public/hr-sw.js`
- **규모 / 계층 / 메뉴ID**: 47줄 (1.3 KB) / `L1_SHELL_SECURITY` / `HR_SHELL` / 대칭·연관 쌍: `public/hr-manifest.json`
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 독립 인사·근태 모바일 웹앱 서비스 워커. /hr 앱 셸 정적 자산 캐싱 및 네트워크 장애 시 캐시 폴백 응답을 처리한다.

#### 4.1.4 `src/app/erp/erp-theme.css`
- **규모 / 계층 / 메뉴ID**: 1054줄 (33.9 KB) / `L1_SHELL_SECURITY` / `SHELL` / 대칭·연관 쌍: `src/app/erp/components/ErpHeader.tsx`
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/erp/components/ErpLogin.tsx`, `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: ERP 테마 스타일시트. 라이트(웜 코튼 페이퍼 텍스처)·화이트(#ffffff) 모드 CSS 변수, 그림자 제거, 다중 페이지 인쇄(@media print) 규칙 정의.

#### 4.1.5 `src/app/erp/erpMenuConfig.ts`
- **규모 / 계층 / 메뉴ID**: 212줄 (6 KB) / `L1_SHELL_SECURITY` / `SHELL` / 대칭·연관 쌍: `src/app/erp/page.tsx`
- **주요 Export 심볼**: `ErpCategoryKey`, `ErpMenuKey`, `MenuItem`, `CategoryConfig`, `ErpMenuPrefs`, `CATEGORIES`, `MENU_PERM_KEY_MAP`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 3`)**: `src/app/erp/components/MenuPersonalizeModal.tsx`, `src/app/erp/page.tsx`, `src/app/erp/useErpShellController.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: ERP 7대 카테고리 및 34개 메뉴 키(ErpMenuKey), 아이콘, 메뉴별 권한 키 매핑 테이블(MENU_PERM_KEY_MAP), 개인화 설정 타입 정의.

#### 4.1.6 `src/app/erp/layout.tsx`
- **규모 / 계층 / 메뉴ID**: 21줄 (0.5 KB) / `L1_SHELL_SECURITY` / `SHELL` / 대칭·연관 쌍: `public/erp-manifest.json`
- **주요 Export 심볼**: `metadata`, `default (ErpLayout)`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: ERP 경로 레이아웃 컴포넌트. 메타데이터 제목·설명·PWA 매니페스트(/erp-manifest.json)·iOS 웹앱 설정 정의 및 하위 페이지 래핑 수행.

#### 4.1.7 `src/app/erp/page.tsx`
- **규모 / 계층 / 메뉴ID**: 762줄 (27.3 KB) / `L1_SHELL_SECURITY` / `SHELL` / 대칭·연관 쌍: `src/app/erp/useErpShellController.ts`
- **주요 Export 심볼**: `ErpCategoryKey`, `ErpMenuKey`, `default (ErpMainPage)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/AccountingStandardsTab.tsx`, `src/app/erp/components/ApprovalInboxTab.tsx`, `src/app/erp/components/ApprovalRulesTab.tsx`, `src/app/erp/components/AssetManagementTab.tsx`, `src/app/erp/components/BankMatchingTab.tsx`, `src/app/erp/components/CloudShareTab.tsx`, `src/app/erp/components/CorporateDocumentTab.tsx`, `src/app/erp/components/EmploymentContractTab.tsx`, `src/app/erp/components/ErpHeader.tsx`, `src/app/erp/components/ErpLogin.tsx`, `src/app/erp/components/ExpenseReceiptTab.tsx`, `src/app/erp/components/FinancialReportTab.tsx`, `src/app/erp/components/GeneralAccountingStandardsTab.tsx`, `src/app/erp/components/GovSupportIntelTab.tsx`, `src/app/erp/components/InboundRegTab.tsx`, `src/app/erp/components/LeaveApplyTab.tsx`, `src/app/erp/components/LeaveManageTab.tsx`, `src/app/erp/components/MenuPersonalizeModal.tsx`, `src/app/erp/components/ObsidianVaultTab.tsx`, `src/app/erp/components/OrganizationTab.tsx`, `src/app/erp/components/OtManagementTab.tsx`, `src/app/erp/components/OutboundRegTab.tsx`, `src/app/erp/components/PartnerManagementTab.tsx`, `src/app/erp/components/PasswordChangeModal.tsx`, `src/app/erp/components/PayrollTab.tsx`, `src/app/erp/components/PermissionsTab.tsx`, `src/app/erp/components/ProductManagementTab.tsx`, `src/app/erp/components/RentalBizDirectoryTab.tsx`, `src/app/erp/components/RentalMaintenanceTab.tsx`, `src/app/erp/components/RentalTab.tsx`, `src/app/erp/components/RetirementPensionGuideTab.tsx`, `src/app/erp/components/ServiceTab.tsx`, `src/app/erp/components/TaxInvoiceTab.tsx`, `src/app/erp/components/TradeTab.tsx`, `src/app/erp/components/WarrantyManagementTab.tsx`, `src/app/erp/components/WorkImprovementTab.tsx`, `src/app/erp/components/WorkRulesTab.tsx`, `src/app/erp/erp-theme.css`, `src/app/erp/erpMenuConfig.ts`, `src/app/erp/useErpShellController.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: ERP 메인 셸 페이지. 33개 탭·모달 지연 로딩 선언, 34개 메뉴 스위치 라우팅(renderMenuContent), KeepAlivePane 및 트리 사이드바·모바일 하단바 렌더링.

#### 4.1.8 `src/app/erp/useErpShellController.ts`
- **규모 / 계층 / 메뉴ID**: 781줄 (24.9 KB) / `L1_SHELL_SECURITY` / `SHELL` / 대칭·연관 쌍: `src/app/erp/page.tsx`
- **주요 Export 심볼**: `RolePermissionEntry`, `MenuPrefsState`, `useErpShellController`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ErpHeader.tsx`, `src/app/erp/erpMenuConfig.ts`, `src/lib/erpMenuHistory.ts` · 호출 API `/api/erp/auth/logout`, `/api/erp/auth/session`, `/api/erp/permissions`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 세션·권한 병렬 프리페치, 역할·개인화 메뉴 트리 필터링, 12개 LRU 탭 유지, 수동 스크롤 스냅샷 복원, 마우스·키보드 이력 탐색 및 30분 유휴 로그아웃 제어 훅.

#### 4.1.9 `src/app/globals.css`
- **규모 / 계층 / 메뉴ID**: 31줄 (0.6 KB) / `L1_SHELL_SECURITY` / `SHELL` / 대칭·연관 쌍: `src/app/layout.tsx`
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/layout.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 전역 스타일시트. Tailwind CSS base·components·utilities 지시어 선언, 루트 전경·배경 색상 변수, 본문 폰트 스택 및 스크롤바 스타일 정의.

#### 4.1.10 `src/app/hr/hr-theme.css`
- **규모 / 계층 / 메뉴ID**: 376줄 (8.2 KB) / `L1_SHELL_SECURITY` / `HR_SHELL` / 대칭·연관 쌍: `src/app/hr/layout.tsx`
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/layout.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 독립 인사·근태 웹앱 스타일시트. 웜 코튼 페이퍼·화이트 테마 토큰, 그림자 제거, 세로 레이블 스택, 39px 고밀도 그리드 및 인쇄 규칙을 정의한다.

#### 4.1.11 `src/app/hr/layout.tsx`
- **규모 / 계층 / 메뉴ID**: 30줄 (0.7 KB) / `L1_SHELL_SECURITY` / `HR_SHELL` / 대칭·연관 쌍: `public/hr-manifest.json`
- **주요 Export 심볼**: `viewport`, `metadata`, `default (HrStandaloneLayout)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/hr-theme.css` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 독립 인사·근태 라우트 레이아웃. /hr-manifest.json 연결, 모바일 뷰포트 메타데이터 및 Apple 웹앱 속성을 설정한다.

#### 4.1.12 `src/app/hr/page.tsx`
- **규모 / 계층 / 메뉴ID**: 768줄 (27.8 KB) / `L1_SHELL_SECURITY` / `HR_SHELL` / 대칭·연관 쌍: `src/app/hr/components/mobile/HrMobileAppShell.tsx`
- **주요 Export 심볼**: `default (HrStandalonePage)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopApprovalInboxView.tsx`, `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/desktop/DesktopContractCertView.tsx`, `src/app/hr/components/desktop/DesktopNoticeBoardRoomView.tsx`, `src/app/hr/components/desktop/DesktopOrgDirectoryView.tsx`, `src/app/hr/components/desktop/DesktopPayrollSlipView.tsx`, `src/app/hr/components/desktop/DesktopPermissionAdminView.tsx`, `src/app/hr/components/desktop/DesktopRegulationView.tsx`, `src/app/hr/components/desktop/DesktopScheduleLocationView.tsx`, `src/app/hr/components/desktop/HrLoginScreen.tsx`, `src/app/hr/components/mobile/HrMobileAppShell.tsx`, `src/app/hr/components/shared/HrAccountSwitchModal.tsx`, `src/app/hr/components/shared/HrChangePasswordModal.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/auth/logout`, `/api/hr/auth/session`, `/api/hr/auth/switch`, `/api/hr/bootstrap`
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 독립 인사·근태 메인 오케스트레이터 페이지. 세션 검증, /api/hr/bootstrap 로드, 모바일 PWA 표면과 PC 7메뉴 워크스페이스 간 동적 전환 및 지연 로딩을 제어한다.

#### 4.1.13 `src/app/layout.tsx`
- **규모 / 계층 / 메뉴ID**: 176줄 (7 KB) / `L1_SHELL_SECURITY` / `SHELL` / 대칭·연관 쌍: `src/app/globals.css`
- **주요 Export 심볼**: `viewport`, `metadata`, `default (RootLayout)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/globals.css`, `src/components/security/ClientSecurityGuard.tsx` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 루트 HTML 레이아웃. SEO 메타데이터, JSON-LD 구조화 데이터, 애드센스 스크립트, ClientSecurityGuard 전역 마운트 구성.

#### 4.1.14 `src/app/scm/layout.tsx`
- **규모 / 계층 / 메뉴ID**: 24줄 (0.7 KB) / `L1_SHELL_SECURITY` / `SCM_SHELL` / 대칭·연관 쌍: `src/app/scm/scm-theme.css`
- **주요 Export 심볼**: `viewport`, `metadata`, `default (ScmDemoLayout)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/scm/scm-theme.css` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 식자재 구매관리 데모 라우트 레이아웃. 뷰포트 규격, 메타데이터 및 전용 테마 스타일시트를 로드한다.

#### 4.1.15 `src/app/scm/page.tsx`
- **규모 / 계층 / 메뉴ID**: 793줄 (28.2 KB) / `L1_SHELL_SECURITY` / `SCM_SHELL` / 대칭·연관 쌍: `src/app/api/scm/bootstrap/route.ts`
- **주요 Export 심볼**: `default (ScmDemoMainPage)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/scm/components/hq/HqDashboardAndApproval.tsx`, `src/app/scm/components/hq/HqInboundAndSettlement.tsx`, `src/app/scm/components/hq/HqPriceRankMaster.tsx`, `src/app/scm/components/orderer/OrdererWorkspace.tsx`, `src/app/scm/components/shared/AlimtalkDrawer.tsx`, `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/app/scm/components/vendor/VendorMobileWorkspace.tsx`, `src/lib/scmClientApi.ts`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 식자재 구매관리 데모 메인 오케스트레이터 페이지. 역할·페르소나 전환 바, 모바일 프레임 토글, 본사 좌측 LNB, 알림톡 수신함 드로어 및 데이터 초기화 흐름을 제어한다.

#### 4.1.16 `src/app/scm/scm-theme.css`
- **규모 / 계층 / 메뉴ID**: 304줄 (6.6 KB) / `L1_SHELL_SECURITY` / `SCM_SHELL` / 대칭·연관 쌍: `src/app/scm/layout.tsx`
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/scm/layout.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 식자재 구매관리 데모 웹앱 스타일시트. 페이퍼·화이트 테마 컬러 토큰, 그림자 제거, 세로 레이블 스택, 39px 고밀도 그리드 및 발주서 인쇄 규칙을 정의한다.

#### 4.1.17 `src/components/security/ClientSecurityGuard.tsx`
- **규모 / 계층 / 메뉴ID**: 178줄 (6.2 KB) / `L1_SHELL_SECURITY` / `SECURITY` / 대칭·연관 쌍: `src/app/layout.tsx`
- **주요 Export 심볼**: `default (ClientSecurityGuard)`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/layout.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 전역 클라이언트 보안 가드. 프로덕션 console 출력 무력화, 우클릭·F12·개발자도구·소스보기 단축키 차단, 보호 경로 창 크기 급변 시 잠금 오버레이 표시.

#### 4.1.18 `src/middleware.ts`
- **규모 / 계층 / 메뉴ID**: 145줄 (5.2 KB) / `L1_SHELL_SECURITY` / `SECURITY` / 대칭·연관 쌍: `src/components/security/ClientSecurityGuard.tsx`
- **주요 Export 심볼**: `middleware`, `config`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpSessionToken.ts`, `src/lib/hrStandaloneSession.ts` · 호출 API `/api/erp`, `/api/erp/auth/login`, `/api/erp/auth/logout`, `/api/erp/auth/session`, `/api/hr`, `/api/hr/auth/login`, `/api/hr/auth/logout`, `/api/hr/auth/session`
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: Next.js 요청 미들웨어. 소스맵(.map) 차단, 보안 헤더 및 캐시 무효화 적용, x-erp-* 위조 헤더 제거, /api/erp/*·/api/products 세션 검증.

### 4.2 `L2_UI_SHARED` — 공통 UI 컴포넌트 계층 (16개)

대상 범위: src/app/erp/components/*

#### 4.2.1 `src/app/erp/components/ContractTaxInvoiceSection.tsx`
- **규모 / 계층 / 메뉴ID**: 571줄 (25.5 KB) / `L2_UI_SHARED` / `SHARED` / 대칭·연관 쌍: `src/app/erp/components/TaxInvoiceTab.tsx`
- **주요 Export 심볼**: `TaxInvoiceLineItem`, `BuyerTaxSpec`, `createDefaultTaxSpec`, `extractPartnerTaxSpec`, `ContractTaxInvoiceSection`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpContractTemplate.ts`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 13`)**: `src/app/erp/components/TradeTab.tsx`, `src/app/erp/components/rental/RentalAddContractModal.tsx`, `src/app/erp/components/rental/RentalAssetModelModals.tsx`, `src/app/erp/components/rental/RentalEditContractModal.tsx`, `src/app/erp/components/rental/useRentalTabController.ts`, `src/app/erp/components/service/ServiceAddContractModal.tsx`, `src/app/erp/components/service/ServiceBillingModal.tsx`, `src/app/erp/components/service/ServiceEditContractModal.tsx`, `src/app/erp/components/service/useServiceTabController.ts`, `src/app/erp/components/tax-invoice/TaxInvoiceIssueAndDetailModals.tsx`, `src/app/erp/components/tax-invoice/useTaxInvoiceController.ts`, `src/app/erp/components/trade/TradeSaleBillingModals.tsx`, `src/app/erp/components/trade/tradeHelpers.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 계약·청구 내 세금계산서 제원 입력 공통 섹션. 공급받는자 사업자 정보 추출(extractPartnerTaxSpec), 영수·청구 구분, 품목 행 추가·삭제 및 공급가액·세액 합산.

#### 4.2.2 `src/app/erp/components/ErpHeader.tsx`
- **규모 / 계층 / 메뉴ID**: 172줄 (6.7 KB) / `L2_UI_SHARED` / `SHARED` / 대칭·연관 쌍: `src/app/erp/page.tsx`
- **주요 Export 심볼**: `EntityScope`, `ErpThemeMode`, `ErpHeader`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/businessEntities.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/erp/page.tsx`, `src/app/erp/useErpShellController.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `EAGER_ROUTE_IMPORT`
- **핵심 기능 명세**: ERP 상단 헤더 컴포넌트. 모바일 메뉴 토글, 운영 사업자(ALL/CORP/INDIVIDUAL) 선택기 및 계좌 배지, 테마 전환, 사용자 정보 칩, 비밀번호 변경·로그아웃 버튼 제공.

#### 4.2.3 `src/app/erp/components/ErpLogin.tsx`
- **규모 / 계층 / 메뉴ID**: 120줄 (4.1 KB) / `L2_UI_SHARED` / `SHARED` / 대칭·연관 쌍: `src/app/erp/page.tsx`
- **주요 Export 심볼**: `ErpLogin`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/erp-theme.css` · 호출 API `/api/erp/auth/login`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `EAGER_ROUTE_IMPORT`
- **핵심 기능 명세**: ERP 로그인 화면 컴포넌트. 아이디·비밀번호 입력 폼 검증 및 /api/erp/auth/login POST 인증 요청 후 사용자 객체 상위 전달.

#### 4.2.4 `src/app/erp/components/ForkliftOptionAttachPanel.tsx`
- **규모 / 계층 / 메뉴ID**: 277줄 (10.8 KB) / `L2_UI_SHARED` / `SHARED` / 대칭·연관 쌍: `src/app/erp/components/ForkliftSpecEditor.tsx`
- **주요 Export 심볼**: `CatalogOptionItem`, `default (ForkliftOptionAttachPanel)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SearchSelectCombobox.tsx`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 9`)**: `src/app/erp/components/AssetManagementTab.tsx`, `src/app/erp/components/OutboundRegTab.tsx`, `src/app/erp/components/assets/AssetAcquireModal.tsx`, `src/app/erp/components/assets/AssetDossierDrawer.tsx`, `src/app/erp/components/rental/RentalAddContractModal.tsx`, `src/app/erp/components/rental/RentalEditContractModal.tsx`, `src/app/erp/components/rental/useRentalTabController.ts`, `src/app/erp/components/trade/TradeSaleBillingModals.tsx`, `src/app/erp/components/trade/tradeHelpers.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 지게차 부착·설치 옵션 등록 패널. 판매(SALE)·임대(RENTAL) 모드별 카탈로그 초성 검색 선택, 수량·단가·공임·월/일 추가료 입력 및 옵션 합계 산출.

#### 4.2.5 `src/app/erp/components/ForkliftSpecEditor.tsx`
- **규모 / 계층 / 메뉴ID**: 352줄 (13.3 KB) / `L2_UI_SHARED` / `SHARED` / 대칭·연관 쌍: `src/app/erp/components/ForkliftOptionAttachPanel.tsx`
- **주요 Export 심볼**: `default (ForkliftSpecEditor)`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/erp/components/products/ProductDossierAndAddModal.tsx`, `src/app/erp/components/trade/TradeProductPurchaseModals.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 품목 분류(FORKLIFT/OPTION/PART/GENERAL)별 제원 편집기. 동력원, 정격하중, 마스트, 인상고, 타이어, 전압·배터리, 호환기종 입력 및 요약 문자열 생성.

#### 4.2.6 `src/app/erp/components/MenuPersonalizeModal.tsx`
- **규모 / 계층 / 메뉴ID**: 267줄 (10.9 KB) / `L2_UI_SHARED` / `SHARED` / 대칭·연관 쌍: `src/app/erp/page.tsx`
- **주요 Export 심볼**: `MenuPersonalizeModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/erpMenuConfig.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 사이드바 메뉴 개인화 설정 모달. 인가된 메뉴 그룹·항목 상하 순서 이동, 메뉴 표시·숨김 토글, 로그인 기본 시작 메뉴 지정 및 초기화 처리.

#### 4.2.7 `src/app/erp/components/PasswordChangeModal.tsx`
- **규모 / 계층 / 메뉴ID**: 156줄 (6.2 KB) / `L2_UI_SHARED` / `SHARED` / 대칭·연관 쌍: `src/app/erp/components/ErpHeader.tsx`
- **주요 Export 심볼**: `PasswordChangeModal`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API `/api/erp/auth/change-password`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 사용자 비밀번호 변경 모달. 현재 비밀번호·새 비밀번호(4자 이상)·확인 입력값 검증 후 /api/erp/auth/change-password POST 요청 처리.

#### 4.2.8 `src/app/erp/components/SearchSelectCombobox.tsx`
- **규모 / 계층 / 메뉴ID**: 813줄 (25.1 KB) / `L2_UI_SHARED` / `SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `SearchSelectBadgeColor`, `SearchSelectOption`, `SearchSelectComboboxProps`, `SearchSelectCombobox`, `default (SearchSelectCombobox)`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hangulSearch.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 23`)**: `src/app/erp/components/AssetManagementTab.tsx`, `src/app/erp/components/ForkliftOptionAttachPanel.tsx`, `src/app/erp/components/InboundRegTab.tsx`, `src/app/erp/components/OutboundRegTab.tsx`, `src/app/erp/components/RentalMaintenanceTab.tsx`, `src/app/erp/components/assets/AssetAcquireModal.tsx`, `src/app/erp/components/rental-maintenance/RentalMaintActivityModal.tsx`, `src/app/erp/components/rental-maintenance/RentalMaintStockVehicleModals.tsx`, `src/app/erp/components/rental/RentalAddContractModal.tsx`, `src/app/erp/components/rental/RentalAssetModelModals.tsx`, `src/app/erp/components/rental/RentalEditContractModal.tsx`, `src/app/erp/components/rental/useRentalTabController.ts`, `src/app/erp/components/service/ServiceAddContractModal.tsx`, `src/app/erp/components/service/ServiceBillingModal.tsx`, `src/app/erp/components/service/ServiceEditContractModal.tsx`, `src/app/erp/components/service/useServiceTabController.ts`, `src/app/erp/components/tax-invoice/TaxInvoiceIssueAndDetailModals.tsx`, `src/app/erp/components/tax-invoice/useTaxInvoiceController.ts`, `src/app/erp/components/trade/TradeInventoryAndProductsSubTabs.tsx`, `src/app/erp/components/trade/TradeProductPurchaseModals.tsx`, `src/app/erp/components/trade/TradeSaleBillingModals.tsx`, `src/app/erp/components/trade/tradeHelpers.ts`, `src/app/erp/components/warranty/WarrantyDossierAndAddModal.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 한글 초성 검색·포탈 드롭다운 지원 콤보박스. 자유 입력(allowFreeText), 초성 필터 바, 배지 색상 표시, 키보드 탐색 및 뷰포트 기준 상하 위치 계산.

#### 4.2.9 `src/app/erp/components/SortableTh.tsx`
- **규모 / 계층 / 메뉴ID**: 104줄 (3 KB) / `L2_UI_SHARED` / `SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `useErpTableSort`, `SortableThProps`, `SortableTh`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 41`)**: `src/app/erp/components/ApprovalRulesTab.tsx`, `src/app/erp/components/AssetManagementTab.tsx`, `src/app/erp/components/BankMatchingTab.tsx`, `src/app/erp/components/CloudShareTab.tsx`, `src/app/erp/components/ExpenseReceiptTab.tsx`, `src/app/erp/components/FinancialReportTab.tsx`, `src/app/erp/components/GovSupportIntelTab.tsx`, `src/app/erp/components/InboundRegTab.tsx`, `src/app/erp/components/LeaveApplyTab.tsx`, `src/app/erp/components/LeaveManageTab.tsx`, `src/app/erp/components/OtManagementTab.tsx`, `src/app/erp/components/OutboundRegTab.tsx`, `src/app/erp/components/PartnerManagementTab.tsx`, `src/app/erp/components/PayrollTab.tsx`, `src/app/erp/components/PermissionsTab.tsx`, `src/app/erp/components/ProductManagementTab.tsx`, `src/app/erp/components/RentalBizDirectoryTab.tsx`, `src/app/erp/components/RentalMaintenanceTab.tsx`, `src/app/erp/components/TradeTab.tsx`, `src/app/erp/components/WarrantyManagementTab.tsx`, `src/app/erp/components/assets/AssetDepreciationLedgerView.tsx`, `src/app/erp/components/assets/AssetSummaryAndDetailTables.tsx`, `src/app/erp/components/bank-matching/BankLedgerGridAndSummary.tsx`, `src/app/erp/components/bank-matching/BankMatchModal.tsx`, `src/app/erp/components/corporate-docs/CorporateDocVaultSubTab.tsx`, `src/app/erp/components/employment-contracts/EmploymentContractFormAndListPanel.tsx`, `src/app/erp/components/financial-report/FinancialDetailLedgerSection.tsx`, `src/app/erp/components/outbound/OutboundBillingAndLogsPanel.tsx`, `src/app/erp/components/partners/BizStatusBatchModal.tsx`, `src/app/erp/components/payroll/PayrollLedgerSubView.tsx`, `src/app/erp/components/rental-biz-dir/PortalGuideModal.tsx`, `src/app/erp/components/rental-biz-dir/RentalBizToolbarAndGrid.tsx`, `src/app/erp/components/rental-maintenance/HoursWearAndVehicleStockTabs.tsx`, `src/app/erp/components/rental-maintenance/MaintenanceActivitiesAndPmSubTabs.tsx`, `src/app/erp/components/rental/RentalSubTabGrids.tsx`, `src/app/erp/components/service/ServiceLedgersAndDocModal.tsx`, `src/app/erp/components/tax-invoice/TaxInvoiceReconcileModal.tsx`, `src/app/erp/components/tax-invoice/TaxLedgerSubTab.tsx`, `src/app/erp/components/tax-invoice/TaxUnissuedAndSyncSubTabs.tsx`, `src/app/erp/components/tax-invoice/useTaxInvoiceController.ts`, `src/app/share/[code]/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 테이블 3단계 정렬 훅(useErpTableSort) 및 헤더 컴포넌트(SortableTh). 컬럼 클릭 시 오름차순·내림차순·정렬안함 순환 및 aria-sort 속성 반영.

#### 4.2.10 `src/app/hr/components/shared/HrAccountSwitchModal.tsx`
- **규모 / 계층 / 메뉴ID**: 300줄 (10 KB) / `L2_UI_SHARED` / `HR_AUTH` / 대칭·연관 쌍: `src/app/api/hr/auth/switch/route.ts`
- **주요 Export 심볼**: `HrAccountSwitchModalProps`, `HrAccountSwitchModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/auth/switch`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: PC·모바일 공용 테스트 계정 전환 모달. 총괄관리자·인사관리자가 회사·역할·검색으로 재직 구성원을 선택해 해당 계정으로 전환하거나 원래 계정으로 복귀할 수 있게 한다.

#### 4.2.11 `src/app/hr/components/shared/HrChangePasswordModal.tsx`
- **규모 / 계층 / 메뉴ID**: 135줄 (4.1 KB) / `L2_UI_SHARED` / `HR_AUTH` / 대칭·연관 쌍: `src/app/api/hr/auth/change-password/route.ts`
- **주요 Export 심볼**: `HrChangePasswordModalProps`, `HrChangePasswordModal`, `default (HrChangePasswordModal)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts` · 호출 API `/api/hr/auth/change-password`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: PC와 모바일 공통으로 사용하는 임직원 비밀번호 변경 모달 컴포넌트

#### 4.2.12 `src/app/hr/components/shared/HrLocationMap.tsx`
- **규모 / 계층 / 메뉴ID**: 181줄 (5.1 KB) / `L2_UI_SHARED` / `HR_SHARED` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopScheduleLocationView.tsx`
- **주요 Export 심볼**: `HrLocationMapProps`, `HrLocationMap`, `default (HrLocationMap)`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 4`)**: `src/app/hr/components/desktop/DesktopOrgDirectoryView.tsx`, `src/app/hr/components/desktop/DesktopScheduleLocationView.tsx`, `src/app/hr/components/mobile/MobileLocationManageSection.tsx`, `src/app/hr/components/mobile/MobilePunchTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 독립 인사·근태 공용 Leaflet 지도 컴포넌트. 사업장 GPS 중심점 마커와 허용반경 원 표시, 지도 클릭·마커 드래그 좌표 지정 및 모바일 현재 위치 대조 마커 표기를 제공한다.

#### 4.2.13 `src/app/hr/components/shared/HrRegulationCompareTable.tsx`
- **규모 / 계층 / 메뉴ID**: 148줄 (4.4 KB) / `L2_UI_SHARED` / `HR_REGULATION` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopRegulationRevisionEditor.tsx`
- **주요 Export 심볼**: `HR_DIFF_ROW_TINT`, `HR_DIFF_BADGE_TINT`, `HrDiffParts`, `clauseHeadText`, `HrRegulationCompareTable`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrRegulationDomain.ts`, `src/lib/hrRegulationTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/hr/components/desktop/DesktopRegulationRevisionEditor.tsx`, `src/app/hr/components/desktop/DesktopRegulationView.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 신설·개정·삭제 변경 구분을 배경색과 단어 단위 표시로 나타내는 신구 조문 대조 표 컴포넌트

#### 4.2.14 `src/app/hr/components/shared/HrSharedUi.tsx`
- **규모 / 계층 / 메뉴ID**: 396줄 (12.2 KB) / `L2_UI_SHARED` / `HR_SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `HrBadgeTone`, `HrBadge`, `HrField`, `HrErrorModal`, `HrSignatureCanvas`, `HrMobileSelectOption`, `HrMobileSelectProps`, `HrMobileSelect`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 31`)**: `src/app/hr/components/desktop/DesktopAnnualLeaveRenewModal.tsx`, `src/app/hr/components/desktop/DesktopApprovalInboxView.tsx`, `src/app/hr/components/desktop/DesktopApprovalLineDesignPanel.tsx`, `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/desktop/DesktopCompanyManagePanel.tsx`, `src/app/hr/components/desktop/DesktopContractCertView.tsx`, `src/app/hr/components/desktop/DesktopDepartmentApproverPanel.tsx`, `src/app/hr/components/desktop/DesktopLeaveCalendarDashboard.tsx`, `src/app/hr/components/desktop/DesktopLeaveHistoryPanel.tsx`, `src/app/hr/components/desktop/DesktopLeavePromotionPanel.tsx`, `src/app/hr/components/desktop/DesktopNoticeBoardRoomView.tsx`, `src/app/hr/components/desktop/DesktopOrgDirectoryView.tsx`, `src/app/hr/components/desktop/DesktopPayrollSlipView.tsx`, `src/app/hr/components/desktop/DesktopPermissionAdminView.tsx`, `src/app/hr/components/desktop/DesktopPersonnelMovementPanel.tsx`, `src/app/hr/components/desktop/DesktopRegulationRevisionEditor.tsx`, `src/app/hr/components/desktop/DesktopRegulationView.tsx`, `src/app/hr/components/desktop/DesktopScheduleLocationView.tsx`, `src/app/hr/components/desktop/DesktopWeeklyApprovalView.tsx`, `src/app/hr/components/desktop/DesktopWorkLocationAssignPanel.tsx`, `src/app/hr/components/desktop/HrLoginScreen.tsx`, `src/app/hr/components/mobile/MobileBoardTab.tsx`, `src/app/hr/components/mobile/MobileDocsAndOrgTab.tsx`, `src/app/hr/components/mobile/MobileLocationManageSection.tsx`, `src/app/hr/components/mobile/MobilePunchTab.tsx`, `src/app/hr/components/mobile/MobileRecordsTab.tsx`, `src/app/hr/components/mobile/MobileRegulationSection.tsx`, `src/app/hr/components/mobile/MobileRequestTab.tsx`, `src/app/hr/components/shared/HrAccountSwitchModal.tsx`, `src/app/hr/components/shared/HrChangePasswordModal.tsx`, `src/app/hr/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 독립 인사·근태 공용 UI 모듈. 상태 배지(HrBadge), 세로 스택 입력 필드(HrField), 오류 표시 모달(HrErrorModal), 캔버스 자필 전자서명 패드(HrSignatureCanvas) 및 모바일 전용 바텀시트 선택기(HrMobileSelect)를 제공한다.

#### 4.2.15 `src/app/scm/components/shared/AlimtalkDrawer.tsx`
- **규모 / 계층 / 메뉴ID**: 256줄 (9.8 KB) / `L2_UI_SHARED` / `SCM_NOTI` / 대칭·연관 쌍: `src/app/scm/components/vendor/VendorMobileWorkspace.tsx`
- **주요 Export 심볼**: `AlimtalkDrawerProps`, `default (AlimtalkDrawer)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/scm/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 카카오 알림톡 및 LMS 대체발송 수신함 슬라이드 드로어(C-00). 수신 역할별 필터링, 말풍선 본문 조회 및 발주서 확인 링크 점프 동작을 제공한다.

#### 4.2.16 `src/app/scm/components/shared/ScmSharedUi.tsx`
- **규모 / 계층 / 메뉴ID**: 265줄 (8.2 KB) / `L2_UI_SHARED` / `SCM_SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `ScmField`, `ScmStatusBadge`, `ScmErrorModal`, `ScmStatementPreviewModal`, `buildSampleStatementImage`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/scmClientApi.ts`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 16`)**: `src/app/scm/components/hq/HqApprovalModals.tsx`, `src/app/scm/components/hq/HqDashboardAndApproval.tsx`, `src/app/scm/components/hq/HqDashboardPanel.tsx`, `src/app/scm/components/hq/HqInboundAndSettlement.tsx`, `src/app/scm/components/hq/HqPriceRankMaster.tsx`, `src/app/scm/components/hq/HqRankAndMasterPanels.tsx`, `src/app/scm/components/hq/HqSettlementPanel.tsx`, `src/app/scm/components/hq/HqTaxReconcileModals.tsx`, `src/app/scm/components/orderer/OrdererInboundHistView.tsx`, `src/app/scm/components/orderer/OrdererInboundView.tsx`, `src/app/scm/components/orderer/OrdererListView.tsx`, `src/app/scm/components/orderer/OrdererNewOrderView.tsx`, `src/app/scm/components/orderer/OrdererWorkspace.tsx`, `src/app/scm/components/shared/AlimtalkDrawer.tsx`, `src/app/scm/components/vendor/VendorMobileWorkspace.tsx`, `src/app/scm/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 식자재 구매관리 공용 UI 모듈. 세로 스택 입력 필드(ScmField), 10단계 진행상태·지연 배지(ScmStatusBadge), 오류 표시 모달(ScmErrorModal), 거래명세서 뷰어 및 시연용 명세서 이미지 생성 함수를 제공한다.

### 4.3 `L3_UI_TABS` — 메뉴 탭 화면 계층 (58개)

대상 범위: src/app/erp/components/*Tab.tsx

#### 4.3.1 `src/app/erp/components/AccountingStandardsTab.tsx`
- **규모 / 계층 / 메뉴ID**: 1012줄 (43.7 KB) / `L3_UI_TABS` / `ACCOUNTING_STANDARD` / 대칭·연관 쌍: `src/app/erp/components/GeneralAccountingStandardsTab.tsx`
- **주요 Export 심볼**: `default (AccountingStandardsTab)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/data/accountingStandardsMeta.ts` · 호출 API `/api/erp/accounting-standards`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 중소기업회계기준 열람 탭. /api/erp/accounting-standards?kind=sme 조회, 기준서 조문·해설서 좌우 분할 스크롤, 장별 필터, 키워드 검색어 강조 표시.

#### 4.3.2 `src/app/erp/components/ApprovalInboxTab.tsx`
- **규모 / 계층 / 메뉴ID**: 568줄 (26.5 KB) / `L3_UI_TABS` / `APPROVAL_INBOX` / 대칭·연관 쌍: `src/app/erp/components/ApprovalRulesTab.tsx`
- **주요 Export 심볼**: `ApprovalInboxTab`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpApprovalLine.ts`, `src/lib/erpFormat.ts` · 호출 API `/api/erp/approvals`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 내 결재함 탭. /api/erp/approvals 상태별(대기·승인·반려·전체) 목록 조회, 결재 단계별 권한 판별, 승인·사유 입력 반려 PATCH 및 업무개선 보고서 연계.

#### 4.3.3 `src/app/erp/components/ApprovalRulesTab.tsx`
- **규모 / 계층 / 메뉴ID**: 298줄 (13.8 KB) / `L3_UI_TABS` / `APPROVAL_RULES` / 대칭·연관 쌍: `src/app/erp/components/ApprovalInboxTab.tsx`
- **주요 Export 심볼**: `ApprovalRulesTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/lib/erpFormat.ts` · 호출 API `/api/erp/approvals/rules`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 결재선 규칙 설정 탭. /api/erp/approvals/rules 이벤트별 최소 승인 티어(Tier 1~4), 부서합의·활성화 여부, 규칙 설명 조회 및 관리자 PUT 일괄 저장.

#### 4.3.4 `src/app/erp/components/AssetManagementTab.tsx`
- **규모 / 계층 / 메뉴ID**: 995줄 (37.2 KB) / `L3_UI_TABS` / `ASSET` / 대칭·연관 쌍: `src/app/erp/components/ProductManagementTab.tsx`
- **주요 Export 심볼**: `AssetManagementTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ForkliftOptionAttachPanel.tsx`, `src/app/erp/components/SearchSelectCombobox.tsx`, `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/assets/AssetAcquireModal.tsx`, `src/app/erp/components/assets/AssetDepreciationLedgerView.tsx`, `src/app/erp/components/assets/AssetDossierDrawer.tsx`, `src/app/erp/components/assets/AssetSummaryAndDetailTables.tsx`, `src/app/erp/components/assets/assetTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts`, `src/lib/hangulSearch.ts`, `src/lib/rentalFeeUtils.ts` · 호출 API `/api/erp/assets`, `/api/erp/assets/depreciation`, `/api/erp/assets/logs`, `/api/erp/products`, `/api/erp/trade/products`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 자산 관리 탭. /api/erp/assets·depreciation·logs 연동, 기종 요약·상세 목록 관리 및 감가상각 원장·상세 드로어·자산 취득 모달 지연 로딩 제어.

#### 4.3.5 `src/app/erp/components/BankMatchingTab.tsx`
- **규모 / 계층 / 메뉴ID**: 1195줄 (47.1 KB) / `L3_UI_TABS` / `BANK_MATCHING` / 대칭·연관 쌍: `src/app/erp/components/TaxInvoiceTab.tsx`
- **주요 Export 심볼**: `BankMatchingTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/bank-matching/BankLedgerGridAndSummary.tsx`, `src/app/erp/components/bank-matching/BankMatchModal.tsx`, `src/app/erp/components/bank-matching/BankUploadModal.tsx`, `src/app/erp/components/bank-matching/ManualTransactionModal.tsx`, `src/app/erp/components/bank-matching/bankMatchingTypes.ts`, `src/lib/erpAccountSubjects.ts`, `src/lib/erpFormat.ts`, `src/lib/hangulSearch.ts` · 호출 API `/api/erp/bank-matching`, `/api/erp/tax-invoices`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 은행 입출금 대장 오케스트레이터 탭. /api/erp/bank-matching·tax-invoices API 호출, 계좌별 기간 필터·일괄 계정 지정 조율 및 지연 로딩 모달 제어.

#### 4.3.6 `src/app/erp/components/CloudShareTab.tsx`
- **규모 / 계층 / 메뉴ID**: 963줄 (42.8 KB) / `L3_UI_TABS` / `CLOUD_SHARE` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `CloudShareTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/lib/erpFormat.ts` · 호출 API `/api/erp/cloud-shares`, `/api/erp/cloud-shares/files`, `/api/share/[code]/download`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 클라우드 자료실 탭. /api/erp/cloud-shares·files 연동, 공유 폴더 생성·수정·만료일·비밀번호·활성 상태 관리, 파일 업로드·삭제 및 공개 링크 복사.

#### 4.3.7 `src/app/erp/components/CorporateDocumentTab.tsx`
- **규모 / 계층 / 메뉴ID**: 581줄 (25.5 KB) / `L3_UI_TABS` / `CORPORATE_DOCS` / 대칭·연관 쌍: `src/app/erp/components/corporate-docs/CorporateDocVaultSubTab.tsx`
- **주요 Export 심볼**: `CorporateDocumentTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/corporate-docs/CorporateDocVaultSubTab.tsx`, `src/app/erp/components/corporate-docs/EntityManualSubTabs.tsx`, `src/app/erp/components/corporate-docs/TemplateStudioSubTab.tsx`, `src/app/erp/components/corporate-docs/UploadDocModal.tsx`, `src/app/erp/components/corporate-docs/corporateDocTemplates.ts`, `src/app/erp/components/corporate-docs/corporateDocTypes.ts`, `src/lib/businessEntities.ts` · 호출 API `/api/erp/corporate-docs`, `/api/erp/shareholder-registry`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 법인 중요문서 탭 오케스트레이터. /api/erp/corporate-docs·shareholder-registry 상태 관리, 문서 보관함 서브탭(CorporateDocVaultSubTab), 절차 매뉴얼·서식 스튜디오·템플릿 동적 로딩 및 업로드 모달 제어.

#### 4.3.8 `src/app/erp/components/EmploymentContractTab.tsx`
- **규모 / 계층 / 메뉴ID**: 992줄 (40.3 KB) / `L3_UI_TABS` / `EMPLOYMENT_CONTRACT` / 대칭·연관 쌍: `src/app/erp/components/OrganizationTab.tsx`
- **주요 Export 심볼**: `EmploymentContractItem`, `EmploymentContractTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/employment-contracts/ContractDocumentPreviewPanel.tsx`, `src/app/erp/components/employment-contracts/EmploymentContractFormAndListPanel.tsx`, `src/app/erp/components/employment-contracts/employmentContractTypes.ts` · 호출 API `/api/erp/employees`, `/api/erp/employment-contracts`, `/api/erp/employment-contracts/ocr`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 근로계약서·정보보호서약서 오케스트레이터 탭. /api/erp/employment-contracts·ocr 연동, 스캔 추출·사원 마스터 동기화 및 좌우 분할 패널 제어.

#### 4.3.9 `src/app/erp/components/ExpenseReceiptTab.tsx`
- **규모 / 계층 / 메뉴ID**: 928줄 (37.1 KB) / `L3_UI_TABS` / `EXPENSE_RECEIPT` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `ExpenseReceiptTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/expenses/ExpenseCreateAndPreviewModals.tsx`, `src/lib/erpFormat.ts` · 호출 API `/api/erp/departments`, `/api/erp/employees`, `/api/erp/expenses`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 개인경비 영수증 관리 탭. /api/erp/expenses 연동 월별 경비 목록·KPI·결재 승인반려 조율 및 경비등록·증빙미리보기 모달 지연 로딩 제어.

#### 4.3.10 `src/app/erp/components/FinancialReportTab.tsx`
- **규모 / 계층 / 메뉴ID**: 715줄 (30 KB) / `L3_UI_TABS` / `FINANCIAL_REPORT` / 대칭·연관 쌍: `src/app/erp/components/BankMatchingTab.tsx`
- **주요 Export 심볼**: `FinancialReportTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/financial-report/AccountingStandardModals.tsx`, `src/app/erp/components/financial-report/FinancialDetailLedgerSection.tsx`, `src/app/erp/components/financial-report/FinancialStatementsBoard.tsx`, `src/app/erp/components/financial-report/MonthlyAccountMatrixSection.tsx`, `src/app/erp/components/financial-report/financialReportTypes.ts`, `src/app/erp/data/accountSubjectStandardsMap.ts`, `src/app/erp/data/accountingStandardsMeta.ts`, `src/lib/erpFormat.ts` · 호출 API `/api/erp/financial-report`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 경영지표 보고서 탭. /api/erp/financial-report 연도·사업자·공급가 기준 손익계산서·월별 매트릭스·감가상각·전표 드릴다운 조회, 지연 로딩 기준 모달 및 주석 저장.

#### 4.3.11 `src/app/erp/components/GeneralAccountingStandardsTab.tsx`
- **규모 / 계층 / 메뉴ID**: 1137줄 (49.9 KB) / `L3_UI_TABS` / `GENERAL_ACCOUNTING_STANDARD` / 대칭·연관 쌍: `src/app/erp/components/AccountingStandardsTab.tsx`
- **주요 Export 심볼**: `default (GeneralAccountingStandardsTab)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/data/generalAccountingStandardsTypes.ts` · 호출 API `/api/erp/accounting-standards`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 일반기업회계기준 열람 탭. /api/erp/accounting-standards?kind=general 조회, 조문·부록해설 좌우 분할 스크롤, 장별 원문 PDF 연결, 키워드 검색·강조.

#### 4.3.12 `src/app/erp/components/GovSupportIntelTab.tsx`
- **규모 / 계층 / 메뉴ID**: 957줄 (38.1 KB) / `L3_UI_TABS` / `GOV_SUPPORT` / 대칭·연관 쌍: `src/app/erp/components/gov-support/GovSupportDossierPanel.tsx`
- **주요 Export 심볼**: `GovSupportIntelTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/gov-support/GovSupportDossierPanel.tsx`, `src/app/erp/components/gov-support/GovSupportModals.tsx`, `src/app/erp/components/gov-support/govSupportTypes.ts`, `src/lib/erpFormat.ts` · 호출 API `/api/erp/gov-support`, `/api/erp/obsidian`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 정부지원·뉴스·트렌드 오케스트레이터 탭. /api/erp/gov-support 공고 발굴·AI 탐색·옵시디언 내보내기 조율, 좌측 목록 필터 및 우측 상세 패널(GovSupportDossierPanel)·지연 로딩 모달 제어.

#### 4.3.13 `src/app/erp/components/InboundRegTab.tsx`
- **규모 / 계층 / 메뉴ID**: 1262줄 (54.8 KB) / `L3_UI_TABS` / `INBOUND_REG` / 대칭·연관 쌍: `src/app/erp/components/OutboundRegTab.tsx`
- **주요 Export 심볼**: `InboundRegTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SearchSelectCombobox.tsx`, `src/app/erp/components/SortableTh.tsx`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts`, `src/lib/hangulSearch.ts` · 호출 API `/api/erp/inout`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 렌탈자산 입고등록 탭. /api/erp/inout?mode=INBOUND 연동, 자산·차대번호 자동 매칭, 반납 후 상태(임대가능·수리중)·가동시간 기록 및 계약 차감.

#### 4.3.14 `src/app/erp/components/LeaveApplyTab.tsx`
- **규모 / 계층 / 메뉴ID**: 830줄 (36.3 KB) / `L3_UI_TABS` / `LEAVE_APPLY` / 대칭·연관 쌍: `src/app/erp/components/LeaveManageTab.tsx`
- **주요 Export 심볼**: `LeaveApplyTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/lib/erpFormat.ts`, `src/lib/erpHrLaborDomain.ts` · 호출 API `/api/erp/employees`, `/api/erp/leaves`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 연차 신청 탭. /api/erp/employees·leaves 연동 로그인 본인 근속·부여·잔여연차 집계, 휴가 유형별 차감일수 평일 산정, 신청 상신 및 취소 처리.

#### 4.3.15 `src/app/erp/components/LeaveManageTab.tsx`
- **규모 / 계층 / 메뉴ID**: 946줄 (39.6 KB) / `L3_UI_TABS` / `LEAVE_MANAGE` / 대칭·연관 쌍: `src/app/erp/components/LeaveApplyTab.tsx`
- **주요 Export 심볼**: `LeaveManageTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/lib/erpFormat.ts`, `src/lib/erpHrLaborDomain.ts` · 호출 API `/api/erp/departments`, `/api/erp/employees`, `/api/erp/employees/reset-leave`, `/api/erp/leaves`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 연차 관리 탭. 권한 스코프(전사·부서·본인)별 임직원 부여·사용·잔여연차 및 휴가 이력 조회, 부여일수 개별 조정, 연간 연차 일괄 초기화, CSV 내보내기.

#### 4.3.16 `src/app/erp/components/ObsidianVaultTab.tsx`
- **규모 / 계층 / 메뉴ID**: 949줄 (38 KB) / `L3_UI_TABS` / `OBSIDIAN_VAULT` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `ObsidianVaultTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/obsidian/ObsidianSyncAndErrorModals.tsx`, `src/app/erp/components/obsidian/obsidianMarkdownPreview.tsx` · 호출 API `/api/erp/obsidian`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 옵시디언 노트 탭. /api/erp/obsidian·R2·로컬 폴더 동기화, 마크다운 분할 편집기, 태그·폴더 필터링 및 동기화 가이드·오류 모달 지연 로딩 제어.

#### 4.3.17 `src/app/erp/components/OrganizationTab.tsx`
- **규모 / 계층 / 메뉴ID**: 432줄 (13.7 KB) / `L3_UI_TABS` / `ORG` / 대칭·연관 쌍: `src/app/erp/components/PermissionsTab.tsx`
- **주요 Export 심볼**: `DEFAULT_POSITION_TIERS`, `DEFAULT_DUTY_TIERS`, `getUserEffectiveTier`, `UNIVERSAL_FUNCTIONAL_ATTRIBUTES`, `getDepartmentFunctionalTags`, `maskPhoneNumber`, `maskEmail`, `maskName`, `maskAddress`, `ApprovalTierConfig`, `FunctionalAttributeConfig`, `Department` 외 3개
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/organization/OrgActionModalsAndAuditBar.tsx`, `src/app/erp/components/organization/OrgTreeAndMemberGrid.tsx`, `src/app/erp/components/organization/SelectedProfilePanel.tsx`, `src/app/erp/components/organization/organizationTypes.ts`, `src/app/erp/components/organization/useOrganizationController.ts`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 조직·인사관리 오케스트레이터 탭. useOrganizationController 연동 조직 상태 조율, 감사 요약·엑셀 내보내기, OrgTreeAndMemberGrid 및 SelectedProfilePanel 지연 로딩 구성.

#### 4.3.18 `src/app/erp/components/OtManagementTab.tsx`
- **규모 / 계층 / 메뉴ID**: 799줄 (32.2 KB) / `L3_UI_TABS` / `OT_MANAGE` / 대칭·연관 쌍: `src/app/erp/components/PayrollTab.tsx`
- **주요 Export 심볼**: `OtManagementTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/overtime/OtRequestModal.tsx`, `src/lib/erpFormat.ts`, `src/lib/erpHrLaborDomain.ts` · 호출 API `/api/erp/departments`, `/api/erp/employees`, `/api/erp/overtimes`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 초과근무 관리 탭. /api/erp/overtimes 월별 연장·야간·휴일 근로 집계·승인반려·CSV 내보내기 처리 및 OtRequestModal 지연 로딩 제어.

#### 4.3.19 `src/app/erp/components/OutboundRegTab.tsx`
- **규모 / 계층 / 메뉴ID**: 816줄 (35.4 KB) / `L3_UI_TABS` / `OUTBOUND_REG` / 대칭·연관 쌍: `src/app/erp/components/InboundRegTab.tsx`
- **주요 Export 심볼**: `OutboundRegTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ForkliftOptionAttachPanel.tsx`, `src/app/erp/components/SearchSelectCombobox.tsx`, `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/outbound/OutboundBillingAndLogsPanel.tsx`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts`, `src/lib/hangulSearch.ts`, `src/lib/partnerStatusClient.ts`, `src/lib/rentalFeeUtils.ts` · 호출 API `/api/erp/inout`, `/api/erp/products`, `/api/erp/trade/products`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 렌탈자산 출고등록 탭. /api/erp/inout 연동, 임대가능 자산·거래처 차단 검증·부착옵션 선택, 월정액·일할 요율 미리보기, 출고 등록 및 조건부 동적 청구·이력 패널(OutboundBillingAndLogsPanel) 제어.

#### 4.3.20 `src/app/erp/components/PartnerManagementTab.tsx`
- **규모 / 계층 / 메뉴ID**: 937줄 (37 KB) / `L3_UI_TABS` / `CUSTOMER|VENDOR` / 대칭·연관 쌍: `src/app/erp/components/TaxInvoiceTab.tsx`
- **주요 Export 심볼**: `KOREAN_BANKS`, `ActiveDocumentViewer`, `PartnerContact`, `Partner`, `PartnerManagementTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/partners/BankCopyOcrModal.tsx`, `src/app/erp/components/partners/BizCertOcrModal.tsx`, `src/app/erp/components/partners/BizStatusBatchModal.tsx`, `src/app/erp/components/partners/ContactFormModal.tsx`, `src/app/erp/components/partners/PartnerDocViewerModal.tsx`, `src/app/erp/components/partners/PartnerDossierPanel.tsx`, `src/app/erp/components/partners/PartnerFormModal.tsx`, `src/app/erp/components/partners/PartnerListPanel.tsx`, `src/app/erp/components/partners/partnerFormHelpers.ts`, `src/app/erp/components/partners/partnerPdfUtils.ts`, `src/app/erp/components/partners/partnerTypes.ts`, `src/app/erp/components/partners/usePartnerDocAndNtsActions.ts`, `src/lib/erpFormat.ts`, `src/lib/erpMasterDataBus.ts`, `src/lib/hangulSearch.ts` · 호출 API `/api/erp/employees`, `/api/erp/partners`, `/api/erp/partners/contacts`, `/api/erp/partners/ocr-card`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 거래처 관리(매출처·매입처) 탭. 목록·상세 패널, usePartnerDocAndNtsActions 훅 연동, 지연 로딩 OCR·일괄조회·문서뷰어 모달 제어.

#### 4.3.21 `src/app/erp/components/PayrollTab.tsx`
- **규모 / 계층 / 메뉴ID**: 963줄 (38.6 KB) / `L3_UI_TABS` / `PAYROLL` / 대칭·연관 쌍: `src/app/erp/components/OtManagementTab.tsx`
- **주요 Export 심볼**: `PayrollRecord`, `PayrollTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/payroll/PayrollEditAndOcrModals.tsx`, `src/app/erp/components/payroll/PayrollLedgerSubView.tsx`, `src/app/erp/components/payroll/PayrollTaxAccountantSubView.tsx`, `src/lib/erpFolderAccessClient.ts`, `src/lib/erpFormat.ts`, `src/lib/erpPayrollSettlementExcel.ts` · 호출 API `/api/erp/payroll`, `/api/erp/payroll/ocr`, `/api/erp/payroll/settlement`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 통합 급여 정산관리 탭. 공유 귀속연월 기준 1단계 세무사 전달 내역·폴더구조 엑셀 생성과 2단계 확정 급여대장(OCR·용역수지·승인지급 마감) 2단계 워크플로우 제어.

#### 4.3.22 `src/app/erp/components/PermissionsTab.tsx`
- **규모 / 계층 / 메뉴ID**: 751줄 (35 KB) / `L3_UI_TABS` / `PERMISSIONS` / 대칭·연관 쌍: `src/app/erp/components/OrganizationTab.tsx`
- **주요 Export 심볼**: `PermissionsTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/lib/erpFormat.ts` · 호출 API `/api/erp/employees`, `/api/erp/permissions`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 사용자 및 권한 탭. /api/erp/permissions·employees 연동, 역할(Role) 생성 및 메뉴별 조회(canView)·저장(canSave)·청구(canBill) 권한 매트릭스 설정.

#### 4.3.23 `src/app/erp/components/ProductManagementTab.tsx`
- **규모 / 계층 / 메뉴ID**: 729줄 (29.1 KB) / `L3_UI_TABS` / `PRODUCT` / 대칭·연관 쌍: `src/app/erp/components/AssetManagementTab.tsx`
- **주요 Export 심볼**: `ProductManagementTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/products/ProductDossierAndAddModal.tsx`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts`, `src/lib/hangulSearch.ts`, `src/lib/rentalFeeUtils.ts` · 호출 API `/api/erp/assets`, `/api/erp/products`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 제품 관리 탭. /api/erp/products·assets 분류 필터·카탈로그 목록·CSV 내보내기 관리 및 제품 상세 드로어·신규 등록 모달 지연 로딩 제어.

#### 4.3.24 `src/app/erp/components/RentalBizDirectoryTab.tsx`
- **규모 / 계층 / 메뉴ID**: 660줄 (23.7 KB) / `L3_UI_TABS` / `RENTAL_BIZ_DIR` / 대칭·연관 쌍: `src/app/erp/components/PartnerManagementTab.tsx`
- **주요 Export 심볼**: `RentalBizDirectoryTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/rental-biz-dir/PortalGuideModal.tsx`, `src/app/erp/components/rental-biz-dir/RentalBizDetailPanel.tsx`, `src/app/erp/components/rental-biz-dir/RentalBizFormModal.tsx`, `src/app/erp/components/rental-biz-dir/RentalBizToolbarAndGrid.tsx`, `src/app/erp/components/rental-biz-dir/rentalBizTypes.ts`, `src/lib/erpFormat.ts` · 호출 API `/api/erp/obsidian`, `/api/erp/rental-directory`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 렌탈 사업자 DB 오케스트레이터 탭. /api/erp/rental-directory 연동, 업종별 발굴·일괄 거래처 전환 조율 및 RentalBizToolbarAndGrid·상세 패널·지연 로딩 모달 제어.

#### 4.3.25 `src/app/erp/components/RentalMaintenanceTab.tsx`
- **규모 / 계층 / 메뉴ID**: 1063줄 (48.6 KB) / `L3_UI_TABS` / `RENTAL_MAINTENANCE` / 대칭·연관 쌍: `src/app/erp/components/WarrantyManagementTab.tsx`
- **주요 Export 심볼**: `default (RentalMaintenanceTab)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SearchSelectCombobox.tsx`, `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/rental-maintenance/HoursWearAndVehicleStockTabs.tsx`, `src/app/erp/components/rental-maintenance/MaintenanceActivitiesAndPmSubTabs.tsx`, `src/app/erp/components/rental-maintenance/RentalMaintActivityModal.tsx`, `src/app/erp/components/rental-maintenance/RentalMaintStockVehicleModals.tsx`, `src/app/erp/components/rental-maintenance/rentalMaintenanceTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts`, `src/lib/rentalMaintenanceDomain.ts` · 호출 API `/api/erp/rental/maintenance`, `/api/erp/rental/operating-hours`, `/api/erp/rental/vehicle-stocks`, `/api/erp/rental/vehicles`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 렌탈 정비·부품관리 오케스트레이터 탭. /api/erp/rental/maintenance·operating-hours·vehicle-stocks 상태·CRUD 핸들러 조율 및 지연 로딩 모달 제어.

#### 4.3.26 `src/app/erp/components/RentalTab.tsx`
- **규모 / 계층 / 메뉴ID**: 284줄 (15.9 KB) / `L3_UI_TABS` / `RENTAL` / 대칭·연관 쌍: `src/app/erp/components/rental/useRentalTabController.ts`
- **주요 Export 심볼**: `RentalTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/rental/RentalAddContractModal.tsx`, `src/app/erp/components/rental/RentalAssetModelModals.tsx`, `src/app/erp/components/rental/RentalEditContractModal.tsx`, `src/app/erp/components/rental/RentalSubTabGrids.tsx`, `src/app/erp/components/rental/useRentalTabController.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 임대 계약·청구 오케스트레이터 뷰. useRentalTabController 훅 연동, RentalSubTabGrids 렌더링 및 감가상각·증빙뷰어·계약·모델 모달 조건부 지연 로딩 제어.

#### 4.3.27 `src/app/erp/components/RetirementPensionGuideTab.tsx`
- **규모 / 계층 / 메뉴ID**: 400줄 (24.1 KB) / `L3_UI_TABS` / `RETIREMENT_PENSION_GUIDE` / 대칭·연관 쌍: `src/app/erp/components/WorkRulesTab.tsx`
- **주요 Export 심볼**: `RetirementPensionGuideTab`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 퇴직연금 도입 안내 탭. 확정기여형(DC) 및 중소기업퇴직연금기금(푸른씨앗) 제도 비교표 열람, HTML 문서(/docs/retirement-pension-guide.html) 별도 창 열기 및 인쇄.

#### 4.3.28 `src/app/erp/components/ServiceTab.tsx`
- **규모 / 계층 / 메뉴ID**: 212줄 (12.2 KB) / `L3_UI_TABS` / `SERVICES` / 대칭·연관 쌍: `src/app/erp/components/service/useServiceTabController.ts`
- **주요 Export 심볼**: `ServiceTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/service/ServiceAddContractModal.tsx`, `src/app/erp/components/service/ServiceBillingModal.tsx`, `src/app/erp/components/service/ServiceEditContractModal.tsx`, `src/app/erp/components/service/ServiceLedgersAndDocModal.tsx`, `src/app/erp/components/service/useServiceTabController.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 용역 관리(운영/개발) 오케스트레이터 뷰. useServiceTabController 훅 연동, 대장 렌더링 및 계약 등록·수정·청구 모달 조건부 지연 로딩 제어.

#### 4.3.29 `src/app/erp/components/TaxInvoiceTab.tsx`
- **규모 / 계층 / 메뉴ID**: 367줄 (11.9 KB) / `L3_UI_TABS` / `TAX` / 대칭·연관 쌍: `src/app/erp/components/tax-invoice/useTaxInvoiceController.ts`
- **주요 Export 심볼**: `TaxInvoiceTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/tax-invoice/TaxInvoiceIssueAndDetailModals.tsx`, `src/app/erp/components/tax-invoice/TaxInvoiceReconcileModal.tsx`, `src/app/erp/components/tax-invoice/TaxKpiAndFilterBar.tsx`, `src/app/erp/components/tax-invoice/TaxLedgerSubTab.tsx`, `src/app/erp/components/tax-invoice/TaxUnissuedAndSyncSubTabs.tsx`, `src/app/erp/components/tax-invoice/useTaxInvoiceController.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 매입·매출 세금계산서 오케스트레이터 뷰. useTaxInvoiceController 훅 연동 및 미발행 청구·홈택스 수집·통장 대사·발행·상세 모달 조건부 지연 로딩 제어.

#### 4.3.30 `src/app/erp/components/TradeTab.tsx`
- **규모 / 계층 / 메뉴ID**: 1075줄 (52.8 KB) / `L3_UI_TABS` / `TRADE` / 대칭·연관 쌍: `src/app/erp/components/TaxInvoiceTab.tsx`
- **주요 Export 심볼**: `TradeTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ContractTaxInvoiceSection.tsx`, `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/trade/TradeInventoryAndProductsSubTabs.tsx`, `src/app/erp/components/trade/TradeProductPurchaseModals.tsx`, `src/app/erp/components/trade/TradeSaleBillingModals.tsx`, `src/app/erp/components/trade/TradeSalesBillingSubTabs.tsx`, `src/app/erp/components/trade/tradeHelpers.ts`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts`, `src/lib/hangulSearch.ts`, `src/lib/partnerStatusClient.ts`, `src/lib/tradeInventoryDomain.ts` · 호출 API `/api/erp/partners`, `/api/erp/tax-invoices`, `/api/erp/trade/billings`, `/api/erp/trade/products`, `/api/erp/trade/purchases`, `/api/erp/trade/sales`, `/api/erp/trade/settlement`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 판매용(커머스) 오케스트레이터 탭. 유통 재고·상품·매입·판매·청구·정산 상태 및 API CRUD 핸들러 조율과 지연 로딩 모달 제어.

#### 4.3.31 `src/app/erp/components/WarrantyManagementTab.tsx`
- **규모 / 계층 / 메뉴ID**: 775줄 (32.1 KB) / `L3_UI_TABS` / `WARRANTY` / 대칭·연관 쌍: `src/app/erp/components/RentalMaintenanceTab.tsx`
- **주요 Export 심볼**: `default (WarrantyManagementTab)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/warranty/WarrantyDossierAndAddModal.tsx`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts`, `src/lib/hangulSearch.ts` · 호출 API `/api/erp/assets`, `/api/erp/partners`, `/api/erp/warranties`, `/api/erp/warranties/claims`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 차대번호 보증관리 탭. /api/erp/warranties·claims 목록 필터·상태 집계 처리 및 보증 상세 드로어·수동 등록 모달 지연 로딩 제어.

#### 4.3.32 `src/app/erp/components/WorkImprovementTab.tsx`
- **규모 / 계층 / 메뉴ID**: 912줄 (37 KB) / `L3_UI_TABS` / `WORK_IMPROVEMENT` / 대칭·연관 쌍: `src/app/erp/components/ApprovalInboxTab.tsx`
- **주요 Export 심볼**: `WorkImprovementTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/work-improvement/WorkImprovementA4Studio.tsx`, `src/app/erp/components/work-improvement/workImprovementTypes.ts`, `src/lib/erpApprovalLine.ts` · 호출 API `/api/erp/work-improvements`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 업무개선 보고서 오케스트레이터 탭. /api/erp/work-improvements 목록·저장·결재 상신·HTML 내보내기·인쇄 조율 및 좌측 보고서 목록 렌더링.

#### 4.3.33 `src/app/erp/components/WorkRulesTab.tsx`
- **규모 / 계층 / 메뉴ID**: 334줄 (16.4 KB) / `L3_UI_TABS` / `WORK_RULES` / 대칭·연관 쌍: `src/app/erp/data/workRulesStandardData.ts`
- **주요 Export 심볼**: `WorkRulesTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/data/workRulesStandardData.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 취업규칙(표준안) 탭. workRulesStandardData 참조, 필수·선택 기재사항 필터, 조문·키워드 검색, 장별 목차 탐색 및 인쇄 기능 제공.

#### 4.3.34 `src/app/hr/components/desktop/DesktopAnnualLeaveRenewModal.tsx`
- **규모 / 계층 / 메뉴ID**: 545줄 (19.2 KB) / `L3_UI_TABS` / `HR_ATTENDANCE_LEDGER` / 대칭·연관 쌍: `src/app/api/hr/leaves/route.ts`
- **주요 Export 심볼**: `AnnualRenewTargetEmployee`, `DesktopAnnualLeaveRenewModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/leaves`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/desktop/DesktopLeaveHistoryPanel.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: PC 매년초 전 임직원 법정 연차 일괄갱신 검토·반영 모달. 근로기준법 회계연도 기준 입사일·근속연수별 기본연차·가산연차·비례연차 자동산출과 인사담당자 개별수정·특이사항 입력 및 일괄반영을 제공한다.

#### 4.3.35 `src/app/hr/components/desktop/DesktopApprovalInboxView.tsx`
- **규모 / 계층 / 메뉴ID**: 1320줄 (50.2 KB) / `L3_UI_TABS` / `HR_APPROVAL_INBOX` / 대칭·연관 쌍: `src/app/hr/components/mobile/MobileRequestTab.tsx`
- **주요 Export 심볼**: `DesktopApprovalInboxView`, `default (DesktopApprovalInboxView)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopApprovalLineDesignPanel.tsx`, `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/desktop/DesktopDepartmentApproverPanel.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/approval-lines`, `/api/hr/requests`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: PC 근태·전자결재함 메뉴 뷰. 연차·조퇴·외근·재택·초과근무 및 일반기안 목록 조회, 잔여연차 대조 상세 검토, 승인·반려 처리 및 기안서 작성을 제공한다.

#### 4.3.36 `src/app/hr/components/desktop/DesktopApprovalLineDesignPanel.tsx`
- **규모 / 계층 / 메뉴ID**: 697줄 (23.6 KB) / `L3_UI_TABS` / `HR_APPROVAL_INBOX` / 대칭·연관 쌍: `src/app/api/hr/approval-lines/route.ts`
- **주요 Export 심볼**: `DesktopApprovalLineDesignPanel`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/approval-lines`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/desktop/DesktopApprovalInboxView.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: PC 결재함 결재선 설계 서브패널. 제한조건(전사·회사·부서) 및 상신자(팀원·팀장) 조건별 1차·2차·3차 다단계 결재선 템플릿 생성·수정·삭제를 제공한다.

#### 4.3.37 `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`
- **규모 / 계층 / 메뉴ID**: 1693줄 (63.8 KB) / `L3_UI_TABS` / `HR_ATTENDANCE_LEDGER` / 대칭·연관 쌍: `src/app/hr/components/mobile/MobileRecordsTab.tsx`
- **주요 Export 심볼**: `HrDesktopViewProps`, `DesktopAttendanceLedgerView`, `default (DesktopAttendanceLedgerView)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopLeaveCalendarDashboard.tsx`, `src/app/hr/components/desktop/DesktopLeaveHistoryPanel.tsx`, `src/app/hr/components/desktop/DesktopLeavePromotionPanel.tsx`, `src/app/hr/components/desktop/DesktopWeeklyApprovalView.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/attendance`, `/api/hr/settings`
- **역방향 피참조 (`In`, `Fan-In: 17`)**: `src/app/hr/components/desktop/DesktopApprovalInboxView.tsx`, `src/app/hr/components/desktop/DesktopApprovalLineDesignPanel.tsx`, `src/app/hr/components/desktop/DesktopContractCertView.tsx`, `src/app/hr/components/desktop/DesktopDepartmentApproverPanel.tsx`, `src/app/hr/components/desktop/DesktopLeaveCalendarDashboard.tsx`, `src/app/hr/components/desktop/DesktopLeaveHistoryPanel.tsx`, `src/app/hr/components/desktop/DesktopLeavePromotionPanel.tsx`, `src/app/hr/components/desktop/DesktopNoticeBoardRoomView.tsx`, `src/app/hr/components/desktop/DesktopOrgDirectoryView.tsx`, `src/app/hr/components/desktop/DesktopPayrollSlipView.tsx`, `src/app/hr/components/desktop/DesktopPermissionAdminView.tsx`, `src/app/hr/components/desktop/DesktopPersonnelMovementPanel.tsx`, `src/app/hr/components/desktop/DesktopRegulationView.tsx`, `src/app/hr/components/desktop/DesktopScheduleLocationView.tsx`, `src/app/hr/components/desktop/DesktopWeeklyApprovalView.tsx`, `src/app/hr/components/desktop/DesktopWorkLocationAssignPanel.tsx`, `src/app/hr/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `GOD_FILE`, `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: PC 근태 대시보드·대장 메뉴 뷰. 월별 출근·조퇴·퇴근 고밀도 그리드 조회, 확인필요 건 인라인 정상 확정, 수기 기록 보정, 엑셀 내보내기 및 대차 검증식을 제공한다.

#### 4.3.38 `src/app/hr/components/desktop/DesktopCompanyManagePanel.tsx`
- **규모 / 계층 / 메뉴ID**: 635줄 (23.1 KB) / `L3_UI_TABS` / `HR_ORG_DIRECTORY` / 대칭·연관 쌍: `src/app/api/hr/organization/route.ts`
- **주요 Export 심볼**: `DesktopCompanyManagePanelProps`, `DesktopCompanyManagePanel`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/organization`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/desktop/DesktopOrgDirectoryView.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: PC 본사·자회사 법인 관리 패널. 본사·자회사 등록·편집·삭제, 회사별 CI 이미지 등록·미리보기·삭제, 소속 사업장·임직원 수 집계 및 선택 회사별 엑셀(.xlsx) 임직원 일괄 업로드를 제공한다.

#### 4.3.39 `src/app/hr/components/desktop/DesktopContractCertView.tsx`
- **규모 / 계층 / 메뉴ID**: 1672줄 (66.5 KB) / `L3_UI_TABS` / `HR_CONTRACT_CERT` / 대칭·연관 쌍: `src/app/hr/components/mobile/MobileDocsAndOrgTab.tsx`
- **주요 Export 심볼**: `DesktopContractCertView`, `default (DesktopContractCertView)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/contracts`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `GOD_FILE`
- **핵심 기능 명세**: PC 전자계약·증명서 메뉴 뷰. 근로계약서 양식 관리, 대상 구성원 일괄 계약 발송, 캔버스 전자서명 체결 확인 및 재직·경력증명서 발급·A4 인쇄를 제공한다.

#### 4.3.40 `src/app/hr/components/desktop/DesktopDepartmentApproverPanel.tsx`
- **규모 / 계층 / 메뉴ID**: 481줄 (17.1 KB) / `L3_UI_TABS` / `HR_ORG_DIRECTORY` / 대칭·연관 쌍: `src/app/api/hr/organization/route.ts`
- **주요 Export 심볼**: `DesktopDepartmentApproverPanel`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/organization`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/desktop/DesktopApprovalInboxView.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: PC 조직·구성원 조직별 결재자 지정 서브패널. 조직당 1명의 결재권자 지정·해제, 개별 적용 및 일괄 저장과 일반 구성원 지정 시 결재승인자 권한 자동 부여 연동을 제공한다.

#### 4.3.41 `src/app/hr/components/desktop/DesktopLeaveCalendarDashboard.tsx`
- **규모 / 계층 / 메뉴ID**: 1541줄 (56.4 KB) / `L3_UI_TABS` / `HR_ATTENDANCE_LEDGER` / 대칭·연관 쌍: `src/app/api/hr/requests/route.ts`
- **주요 Export 심볼**: `DesktopLeaveCalendarDashboard`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/approval-lines`, `/api/hr/requests`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `GOD_FILE`
- **핵심 기능 명세**: PC 근태·연차관리 휴가·휴직 캘린더 대시보드. 전체·회사·부서·유형·결재상태 필터, 오늘 휴가·반차·휴직·주간 KPI, 월·주·일 캘린더와 장기 휴직 가로 바, 우측 표시안내·선택일·주간 현황 패널 및 휴가·휴직 신청 모달을 제공한다.

#### 4.3.42 `src/app/hr/components/desktop/DesktopLeaveHistoryPanel.tsx`
- **규모 / 계층 / 메뉴ID**: 1121줄 (42.9 KB) / `L3_UI_TABS` / `HR_ATTENDANCE_LEDGER` / 대칭·연관 쌍: `src/app/api/hr/leaves/route.ts`
- **주요 Export 심볼**: `DesktopLeaveHistoryPanel`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopAnnualLeaveRenewModal.tsx`, `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/leaves`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: PC 근태 현황 연차 관리·사용이력 서브패널. 연도·회사·부서별 구성원 부여·사용·대기·잔여 연차 현황 조회, 개인별 연차 초기화, 사용이력 수기등록·취소복원 및 초기화 감사이력 조회를 제공한다.

#### 4.3.43 `src/app/hr/components/desktop/DesktopLeavePromotionPanel.tsx`
- **규모 / 계층 / 메뉴ID**: 1560줄 (59.7 KB) / `L3_UI_TABS` / `HR_APPROVAL` / 대칭·연관 쌍: `src/app/hr/components/mobile/MobileRequestTab.tsx`
- **주요 Export 심볼**: `DesktopLeavePromotionPanel`, `default (DesktopLeavePromotionPanel)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrAnnualLeaveExcel.ts`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/leave-promotions`, `/api/hr/organization`, `/api/hr/settings`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `GOD_FILE`
- **핵심 기능 명세**: PC 결재함 내 연차사용 촉진 서브탭 패널. 1~3분기말 촉진 안내 일괄 발송, 열람·제출 현황 조회, 3분기말 잔여연차 사용계획서 입력·검토 및 엑셀 내보내기를 제공한다.

#### 4.3.44 `src/app/hr/components/desktop/DesktopNoticeBoardRoomView.tsx`
- **규모 / 계층 / 메뉴ID**: 1186줄 (42.5 KB) / `L3_UI_TABS` / `HR_NOTICE_BOARD_ROOM` / 대칭·연관 쌍: `src/app/hr/components/mobile/MobileBoardTab.tsx`
- **주요 Export 심볼**: `DesktopNoticeBoardRoomView`, `default (DesktopNoticeBoardRoomView)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/desktop/DesktopRegulationView.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/board`, `/api/hr/rooms`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: PC 사내공지·게시판·회의실 메뉴 뷰. 독립 사내공지 열람명단 검증, 자유·부서 게시판 게시글 관리 및 회의실 시간대별 중복 방지 예약 매트릭스를 제공한다.

#### 4.3.45 `src/app/hr/components/desktop/DesktopOrgDirectoryView.tsx`
- **규모 / 계층 / 메뉴ID**: 1996줄 (77.1 KB) / `L3_UI_TABS` / `HR_ORG_DIRECTORY` / 대칭·연관 쌍: `src/app/hr/components/mobile/MobileDocsAndOrgTab.tsx`
- **주요 Export 심볼**: `DesktopOrgDirectoryView`, `default (DesktopOrgDirectoryView)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/desktop/DesktopCompanyManagePanel.tsx`, `src/app/hr/components/desktop/DesktopPersonnelMovementPanel.tsx`, `src/app/hr/components/shared/HrLocationMap.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/organization`, `/api/hr/webauthn`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `GOD_FILE`
- **핵심 기능 명세**: PC 조직도·구성원 디렉토리 메뉴 뷰. 본사·자회사 관리 탭 연결, 회사별 부서 트리 편집, 구성원 인사카드 등록·수정 및 전사 공개 구성원 디렉토리 조회·엑셀 내보내기를 제공한다.

#### 4.3.46 `src/app/hr/components/desktop/DesktopPayrollSlipView.tsx`
- **규모 / 계층 / 메뉴ID**: 765줄 (29.5 KB) / `L3_UI_TABS` / `HR_PAYROLL_SLIP` / 대칭·연관 쌍: `src/app/api/hr/payroll/route.ts`
- **주요 Export 심볼**: `DesktopPayrollSlipView`, `default (DesktopPayrollSlipView)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/payroll`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: PC 급여정산·명세서 메뉴 뷰. 근태 연동 월 급여·4대보험·원천세 산출, 수당·공제 보정, 지급·공제 대차 차액 검증, 정산 확정 및 급여명세서 배포·인쇄를 제공한다.

#### 4.3.47 `src/app/hr/components/desktop/DesktopPermissionAdminView.tsx`
- **규모 / 계층 / 메뉴ID**: 820줄 (31.1 KB) / `L3_UI_TABS` / `HR_PERMISSION_ADMIN` / 대칭·연관 쌍: `src/app/api/hr/permissions/route.ts`
- **주요 Export 심볼**: `DesktopPermissionAdminView`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/permissions`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: PC 권한관리 독립 메뉴 뷰. 권한그룹 생성·수정·삭제, 그룹별 PC·모바일 메뉴 표시·편집 매트릭스 설정 및 임직원별 권한그룹 개별·일괄 지정을 제공한다.

#### 4.3.48 `src/app/hr/components/desktop/DesktopPersonnelMovementPanel.tsx`
- **규모 / 계층 / 메뉴ID**: 1177줄 (43 KB) / `L3_UI_TABS` / `HR_ORG_DIRECTORY` / 대칭·연관 쌍: `src/app/api/hr/movements/route.ts`
- **주요 Export 심볼**: `DesktopPersonnelMovementPanel`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/movements`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/desktop/DesktopOrgDirectoryView.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: PC 조직·구성원 승진·부서전보 서브패널. 좌측 승진인사(대상자 행추가·승진 후 직급)와 우측 부서전보(본사·자회사 간 이동 포함, 회사·부서 선택) 분할 입력 및 하단 발령이력 조회·엑셀 내보내기를 제공한다.

#### 4.3.49 `src/app/hr/components/desktop/DesktopRegulationView.tsx`
- **규모 / 계층 / 메뉴ID**: 1289줄 (46.9 KB) / `L3_UI_TABS` / `HR_REGULATION` / 대칭·연관 쌍: `src/app/hr/components/mobile/MobileRegulationSection.tsx`
- **주요 Export 심볼**: `DesktopRegulationViewProps`, `DesktopRegulationView`, `default (DesktopRegulationView)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/desktop/DesktopRegulationRevisionEditor.tsx`, `src/app/hr/components/shared/HrRegulationCompareTable.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrRegulationDomain.ts`, `src/lib/hrRegulationExcel.ts`, `src/lib/hrRegulationPdf.ts`, `src/lib/hrRegulationTypes.ts` · 호출 API `/api/hr/regulations`
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/hr/components/desktop/DesktopNoticeBoardRoomView.tsx`, `src/app/hr/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: PC 규정관리 메뉴 뷰. 규정 조회·키워드 검색, 목차 이동, 규정 PDF 내려받기·출력, 개정 이력별 신구 조문 대조표 및 규정 등록·삭제를 제공한다.

#### 4.3.50 `src/app/hr/components/desktop/DesktopScheduleLocationView.tsx`
- **규모 / 계층 / 메뉴ID**: 1262줄 (49.5 KB) / `L3_UI_TABS` / `HR_SCHEDULE_LOCATION` / 대칭·연관 쌍: `src/app/api/hr/schedules/route.ts`
- **주요 Export 심볼**: `DesktopScheduleLocationView`, `default (DesktopScheduleLocationView)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/desktop/DesktopWorkLocationAssignPanel.tsx`, `src/app/hr/components/shared/HrLocationMap.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/schedules`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: PC 근무기준·근무지 설정 메뉴 뷰. 구성원 고정·순환 근무지 배정, 사업장 GPS 좌표·허용반경·사내 공인IP 관리 및 채용유형별 근로정책 설정을 제공한다.

#### 4.3.51 `src/app/hr/components/desktop/DesktopWeeklyApprovalView.tsx`
- **규모 / 계층 / 메뉴ID**: 590줄 (21.7 KB) / `L3_UI_TABS` / `HR_ATTENDANCE_LEDGER` / 대칭·연관 쌍: `src/app/api/hr/weekly-approvals/route.ts`
- **주요 Export 심볼**: `DesktopWeeklyApprovalView`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/weekly-approvals`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 휴일근무 조직 팀장 전용 주간 근태 승인 화면. 주간(월~일) 일별 출퇴근 현황, 근로일수, 휴일근무, 5일 초과 대체휴무 발생 집계 및 단건·일괄 승인 처리를 제공한다.

#### 4.3.52 `src/app/hr/components/desktop/DesktopWorkLocationAssignPanel.tsx`
- **규모 / 계층 / 메뉴ID**: 675줄 (25.7 KB) / `L3_UI_TABS` / `HR_SCHEDULE_LOCATION` / 대칭·연관 쌍: `src/app/api/hr/schedules/route.ts`
- **주요 Export 심볼**: `DesktopWorkLocationAssignPanel`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/schedules`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/desktop/DesktopScheduleLocationView.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: PC 구성원 근무지 배정 서브패널. 회사·부서·출근유형(고정/순환/미지정)·근무지별 필터 조회 및 임직원 개별·일괄 고정(1곳)·순환(복수)·미지정 근무지 매핑을 제공한다.

#### 4.3.53 `src/app/hr/components/desktop/HrLoginScreen.tsx`
- **규모 / 계층 / 메뉴ID**: 525줄 (18.9 KB) / `L3_UI_TABS` / `HR_AUTH` / 대칭·연관 쌍: `src/app/api/hr/auth/login/route.ts`
- **주요 Export 심볼**: `HrLoginScreenProps`, `HrLoginScreen`, `default (HrLoginScreen)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts` · 호출 API `/api/hr/auth/login`, `/api/hr/settings`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 독립 인사·근태 로그인 화면. PC·모바일 공통 개인 휴대전화번호 로그인(번호 입력 시 소속회사·부서·성명 사전 확인) 및 모바일 사용안내·부정방지 고지 표시를 제공한다.

#### 4.3.54 `src/app/scm/components/hq/HqDashboardAndApproval.tsx`
- **규모 / 계층 / 메뉴ID**: 1391줄 (62.4 KB) / `L3_UI_TABS` / `SCM_HQ_APPROVAL` / 대칭·연관 쌍: `src/app/scm/components/orderer/OrdererWorkspace.tsx`
- **주요 Export 심볼**: `ScmHqViewProps`, `default (HqDashboardAndApproval)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/scm/components/hq/HqApprovalModals.tsx`, `src/app/scm/components/hq/HqDashboardPanel.tsx`, `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/lib/scmClientApi.ts`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 5`)**: `src/app/scm/components/hq/HqInboundAndSettlement.tsx`, `src/app/scm/components/hq/HqPriceRankMaster.tsx`, `src/app/scm/components/hq/HqRankAndMasterPanels.tsx`, `src/app/scm/components/hq/HqSettlementPanel.tsx`, `src/app/scm/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 본사 대시보드(B-01) 및 발주 승인 관리(B-02) 화면. 상태 탭, 다건 선택 승인·전송 및 반려, 단건 아코디언 상세, 본사 대리접수, 외부 자체 발주몰 RPA 실행 및 납품불가 대체 재발주를 처리한다.

#### 4.3.55 `src/app/scm/components/hq/HqInboundAndSettlement.tsx`
- **규모 / 계층 / 메뉴ID**: 967줄 (39.1 KB) / `L3_UI_TABS` / `SCM_HQ_SETTLEMENT` / 대칭·연관 쌍: `src/app/scm/components/orderer/OrdererInboundView.tsx`
- **주요 Export 심볼**: `default (HqInboundAndSettlement)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/scm/components/hq/HqDashboardAndApproval.tsx`, `src/app/scm/components/hq/HqSettlementPanel.tsx`, `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/lib/scmClientApi.ts`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/scm/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 본사 입고 현황 확인(B-03) 및 마감·정산(B-06) 컨테이너 화면. 회차별 입고·거래명세서 대조, 사후 반품·차감 등록, 본사 확인(구매완료) 전환 및 정산 패널 연결을 제어한다.

#### 4.3.56 `src/app/scm/components/hq/HqPriceRankMaster.tsx`
- **규모 / 계층 / 메뉴ID**: 1110줄 (45.5 KB) / `L3_UI_TABS` / `SCM_HQ_PRICE_MASTER` / 대칭·연관 쌍: `src/app/scm/components/hq/HqRankAndMasterPanels.tsx`
- **주요 Export 심볼**: `default (HqPriceRankMaster)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/scm/components/hq/HqDashboardAndApproval.tsx`, `src/app/scm/components/hq/HqRankAndMasterPanels.tsx`, `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/lib/scmClientApi.ts`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/scm/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 본사 단가 변동 관리(B-04) 및 순위·기준정보 통합 컨테이너. 단가조정 권한 가드, 미래 단가 예약, 과거 기준일 소급 미리보기·마감월 잠금 방어, 엑셀 일괄 단가 업로드 및 권한 관리 모달을 제공한다.

#### 4.3.57 `src/app/scm/components/orderer/OrdererWorkspace.tsx`
- **규모 / 계층 / 메뉴ID**: 653줄 (21.8 KB) / `L3_UI_TABS` / `SCM_ORDERER_HOME` / 대칭·연관 쌍: `src/app/scm/components/hq/HqDashboardAndApproval.tsx`
- **주요 Export 심볼**: `OrdererWorkspaceProps`, `default (OrdererWorkspace)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/scm/components/orderer/OrdererInboundHistView.tsx`, `src/app/scm/components/orderer/OrdererInboundView.tsx`, `src/app/scm/components/orderer/OrdererListView.tsx`, `src/app/scm/components/orderer/OrdererNewOrderView.tsx`, `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/lib/scmClientApi.ts`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/scm/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 발주자 상단 GNB(A-00), 구매관리 홈(A-01 상태 요약 카드·처리 필요 목록·처리 내역 토글) 및 발주·입고 하위 화면 전환을 담당하는 워크스페이스

#### 4.3.58 `src/app/scm/components/vendor/VendorMobileWorkspace.tsx`
- **규모 / 계층 / 메뉴ID**: 959줄 (37.1 KB) / `L3_UI_TABS` / `SCM_VENDOR_MOBILE` / 대칭·연관 쌍: `src/app/scm/components/shared/AlimtalkDrawer.tsx`
- **주요 Export 심볼**: `VendorMobileWorkspaceProps`, `default (VendorMobileWorkspace)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/lib/scmClientApi.ts`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/scm/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 외부 협력업체 모바일 발주서 확인 화면(C-01·C-02). 보안 토큰 바인딩, 미확인 건수 상단 고정 배너, 아코디언 발주서 인쇄·PDF, 건별 확인 후 다음 미확인 건 자동 펼침, 조건변경 및 납품불가 회신을 제공한다.

### 4.4 `L4_UI_SUBMODULES` — 도메인 하위 패널·모달·타입 계층 (111개)

대상 범위: src/app/erp/components/<domain>/*

#### 4.4.1 `src/app/erp/components/assets/AssetAcquireModal.tsx`
- **규모 / 계층 / 메뉴ID**: 328줄 (13.5 KB) / `L4_UI_SUBMODULES` / `ASSET` / 대칭·연관 쌍: `src/app/erp/components/AssetManagementTab.tsx`
- **주요 Export 심볼**: `AssetAcquireModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ForkliftOptionAttachPanel.tsx`, `src/app/erp/components/SearchSelectCombobox.tsx`, `src/app/erp/components/assets/assetTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/AssetManagementTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 신규 자산 취득 등록 모달로 자산번호 일괄 채번 구간 미리보기, 매핑 제품 모델 선택, 원가·내용연수·보증정보·부착옵션 입력 폼을 제공한다.

#### 4.4.2 `src/app/erp/components/assets/AssetDepreciationLedgerView.tsx`
- **규모 / 계층 / 메뉴ID**: 614줄 (37.8 KB) / `L4_UI_SUBMODULES` / `ASSET` / 대칭·연관 쌍: `src/app/erp/components/AssetManagementTab.tsx`
- **주요 Export 심볼**: `AssetDepreciationLedgerView`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/assets/assetTypes.ts`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/AssetManagementTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 렌탈 매출세금계산서 4대 매출 유형 분리 카드, 월별 자산 가치·매출·순수익 정산표, 모델별 명세표 및 모델별 월별 매트릭스를 렌더링한다.

#### 4.4.3 `src/app/erp/components/assets/AssetDossierDrawer.tsx`
- **규모 / 계층 / 메뉴ID**: 538줄 (24.6 KB) / `L4_UI_SUBMODULES` / `ASSET` / 대칭·연관 쌍: `src/app/erp/components/AssetManagementTab.tsx`
- **주요 Export 심볼**: `AssetDossierDrawer`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ForkliftOptionAttachPanel.tsx`, `src/app/erp/components/assets/assetTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/AssetManagementTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 선택 자산의 상태·소유·가동시간·보증·부착옵션 조회 및 수정, 정액법 감가상각 대차대조 지표 표시, 생애주기 감사 이력 조회·기록을 처리한다.

#### 4.4.4 `src/app/erp/components/assets/AssetSummaryAndDetailTables.tsx`
- **규모 / 계층 / 메뉴ID**: 356줄 (16.2 KB) / `L4_UI_SUBMODULES` / `ASSET` / 대칭·연관 쌍: `src/app/erp/components/AssetManagementTab.tsx`
- **주요 Export 심볼**: `AssetSummaryTable`, `AssetDetailTable`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/assets/assetTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/AssetManagementTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 모델별 수량·취득원가·감가상각·장부가액·매출·원가회수율 요약 테이블(AssetSummaryTable)과 개별 자산 정렬·상세선택·삭제 상세 테이블(AssetDetailTable)을 제공한다.

#### 4.4.5 `src/app/erp/components/assets/assetTypes.ts`
- **규모 / 계층 / 메뉴ID**: 236줄 (6.3 KB) / `L4_UI_SUBMODULES` / `ASSET` / 대칭·연관 쌍: `src/app/erp/components/AssetManagementTab.tsx`
- **주요 Export 심볼**: `AssetSubTab`, `DepMatrixMode`, `AssetRecord`, `AssetLog`, `ModelSummaryRow`, `ModelSummaryTotals`, `AssetKpiStats`, `NewAssetFormState`, `AssetManagementTabProps`, `computeNextAssetNo`, `getAssetNoRangePreview`, `exportAssetsCsv`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/forkliftDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 5`)**: `src/app/erp/components/AssetManagementTab.tsx`, `src/app/erp/components/assets/AssetAcquireModal.tsx`, `src/app/erp/components/assets/AssetDepreciationLedgerView.tsx`, `src/app/erp/components/assets/AssetDossierDrawer.tsx`, `src/app/erp/components/assets/AssetSummaryAndDetailTables.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 자산 레코드·이력·모델 요약·KPI·취득 폼 타입을 정의하고 DR+yymm+순번 자산번호 채번 함수(computeNextAssetNo), 구간 미리보기, CSV 내보내기 함수를 제공한다.

#### 4.4.6 `src/app/erp/components/bank-matching/BankLedgerGridAndSummary.tsx`
- **규모 / 계층 / 메뉴ID**: 533줄 (26 KB) / `L4_UI_SUBMODULES` / `BANK_MATCHING` / 대칭·연관 쌍: `src/app/erp/components/BankMatchingTab.tsx`
- **주요 Export 심볼**: `BankLedgerGridAndSummaryProps`, `BankLedgerGridAndSummary`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/bank-matching/bankMatchingTypes.ts`, `src/lib/erpAccountSubjects.ts`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/BankMatchingTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 은행 입출금 모바일 카드 대장, PC 고밀도 정렬 테이블(대사 조치 컬럼 좌측 고정) 및 우하단 입금액·출금액·대사건수 대차대조 합계 검증 바를 렌더링한다.

#### 4.4.7 `src/app/erp/components/bank-matching/BankMatchModal.tsx`
- **규모 / 계층 / 메뉴ID**: 386줄 (18.6 KB) / `L4_UI_SUBMODULES` / `BANK_MATCHING` / 대칭·연관 쌍: `src/app/erp/components/BankMatchingTab.tsx`
- **주요 Export 심볼**: `BankMatchModalProps`, `BankMatchModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/bank-matching/bankMatchingTypes.ts`, `src/lib/erpAccountSubjects.ts`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/BankMatchingTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 통장 거래 건의 표준 계정과목 지정 대사 탭과 미결 매출·매입 세금계산서 복수 선택·부분정산·차액 종결 사유 기반 완납 연결 탭을 제공한다.

#### 4.4.8 `src/app/erp/components/bank-matching/BankUploadModal.tsx`
- **규모 / 계층 / 메뉴ID**: 185줄 (7.8 KB) / `L4_UI_SUBMODULES` / `BANK_MATCHING` / 대칭·연관 쌍: `src/app/erp/components/BankMatchingTab.tsx`
- **주요 Export 심볼**: `BankUploadModalProps`, `BankUploadModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/bank-matching/bankMatchingTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/BankMatchingTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 계좌별 최종 거래일시 현황 표시, 법인·개인 귀속 계좌 선택, 입출금내역 파일 복수 업로드 및 텍스트 붙여넣기 DB 저장 결과 표시 모달을 제공한다.

#### 4.4.9 `src/app/erp/components/bank-matching/ManualTransactionModal.tsx`
- **규모 / 계층 / 메뉴ID**: 252줄 (10.6 KB) / `L4_UI_SUBMODULES` / `BANK_MATCHING` / 대칭·연관 쌍: `src/app/erp/components/BankMatchingTab.tsx`
- **주요 Export 심볼**: `ManualTransactionModalProps`, `ManualTransactionModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/bank-matching/bankMatchingTypes.ts`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/BankMatchingTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 법인·개인 계좌 선택, 거래일시, 입출금 구분, 거래금액, 거래후 잔액, 거래내용, 상대은행·예금주, 메모를 입력해 은행 거래내역을 수동 등록하는 모달이다.

#### 4.4.10 `src/app/erp/components/bank-matching/bankMatchingTypes.ts`
- **규모 / 계층 / 메뉴ID**: 92줄 (2.2 KB) / `L4_UI_SUBMODULES` / `BANK_MATCHING` / 대칭·연관 쌍: `src/app/erp/components/BankMatchingTab.tsx`
- **주요 Export 심볼**: `BankTransaction`, `BankMatchingTabProps`, `AccountStatusItem`, `BankSummary`, `NewTransactionState`, `UploadResultState`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 5`)**: `src/app/erp/components/BankMatchingTab.tsx`, `src/app/erp/components/bank-matching/BankLedgerGridAndSummary.tsx`, `src/app/erp/components/bank-matching/BankMatchModal.tsx`, `src/app/erp/components/bank-matching/BankUploadModal.tsx`, `src/app/erp/components/bank-matching/ManualTransactionModal.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 통장 거래내역(BankTransaction), 계좌 현황(AccountStatusItem), 입출금 요약(BankSummary), 수동등록 폼 및 업로드 결과 타입을 정의한다.

#### 4.4.11 `src/app/erp/components/corporate-docs/CorporateDocVaultSubTab.tsx`
- **규모 / 계층 / 메뉴ID**: 680줄 (33.3 KB) / `L4_UI_SUBMODULES` / `CORPORATE_DOCS` / 대칭·연관 쌍: `src/app/erp/components/CorporateDocumentTab.tsx`
- **주요 Export 심볼**: `CorporateDocVaultSubTabProps`, `CorporateDocVaultSubTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/corporate-docs/corporateDocTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/hangulSearch.ts` · 호출 API `/api/erp/corporate-docs`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/CorporateDocumentTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 법인 중요문서 보관함 서브탭으로 사업장·분류·검색 필터, 7컬럼 정렬 마스터 목록, 버전 이력 타임라인·순번재정렬·수정·삭제 및 PDF 미리보기 패널을 제공한다.

#### 4.4.12 `src/app/erp/components/corporate-docs/EntityManualSubTabs.tsx`
- **규모 / 계층 / 메뉴ID**: 517줄 (29.9 KB) / `L4_UI_SUBMODULES` / `CORPORATE_DOCS` / 대칭·연관 쌍: `src/app/erp/components/CorporateDocumentTab.tsx`
- **주요 Export 심볼**: `CorpManualSubTab`, `IndivManualSubTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/corporate-docs/corporateDocTypes.ts`, `src/lib/businessEntities.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/CorporateDocumentTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 법인 정관변경·전자등기 5단계 절차 안내 서브탭(CorpManualSubTab)과 개인사업장 운영 절차·법인 대비표 서브탭(IndivManualSubTab) 및 문서함 이동 버튼을 제공한다.

#### 4.4.13 `src/app/erp/components/corporate-docs/TemplateStudioPreviewSheet.tsx`
- **규모 / 계층 / 메뉴ID**: 669줄 (27 KB) / `L4_UI_SUBMODULES` / `CORPORATE_DOCS` / 대칭·연관 쌍: `src/app/erp/components/corporate-docs/TemplateStudioSubTab.tsx`
- **주요 Export 심볼**: `TemplateStudioPreviewSheetProps`, `TemplateStudioPreviewSheet`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/corporate-docs/corporateDocTypes.ts`, `src/lib/businessEntities.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/corporate-docs/TemplateStudioSubTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 주주명세서·주주서면결의서·신구조문대비표·등기용 주주명부 4종 서식의 우측 A4 미리보기 시트와 텍스트 복사·인쇄 액션 헤더를 렌더링한다.

#### 4.4.14 `src/app/erp/components/corporate-docs/TemplateStudioSubTab.tsx`
- **규모 / 계층 / 메뉴ID**: 597줄 (27.4 KB) / `L4_UI_SUBMODULES` / `CORPORATE_DOCS` / 대칭·연관 쌍: `src/app/erp/components/CorporateDocumentTab.tsx`
- **주요 Export 심볼**: `TemplateStudioSubTabProps`, `TemplateStudioSubTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/corporate-docs/TemplateStudioPreviewSheet.tsx`, `src/app/erp/components/corporate-docs/corporateDocTypes.ts`, `src/lib/businessEntities.ts`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/CorporateDocumentTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 주주명세서·주주서면결의서·신구조문대비표·등기용 주주명부 4종 서식 선택·좌측 제원 입력 패널을 제공하고 TemplateStudioPreviewSheet로 미리보기를 연계한다.

#### 4.4.15 `src/app/erp/components/corporate-docs/UploadDocModal.tsx`
- **규모 / 계층 / 메뉴ID**: 191줄 (7.6 KB) / `L4_UI_SUBMODULES` / `CORPORATE_DOCS` / 대칭·연관 쌍: `src/app/erp/components/CorporateDocumentTab.tsx`
- **주요 Export 심볼**: `UploadDocModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/corporate-docs/corporateDocTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/CorporateDocumentTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 사업장 구분·문서 분류·문서명·시행일·버전·개정 사유와 파일을 입력받아 신규 중요문서 마스터를 등록하거나 기존 문서의 신규 개정 버전을 업로드한다.

#### 4.4.16 `src/app/erp/components/corporate-docs/corporateDocTemplates.ts`
- **규모 / 계층 / 메뉴ID**: 694줄 (30.9 KB) / `L4_UI_SUBMODULES` / `CORPORATE_DOCS` / 대칭·연관 쌍: `src/app/erp/components/CorporateDocumentTab.tsx`
- **주요 Export 심볼**: `buildGeneratedTemplateText`, `printCorporateTemplate`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/corporate-docs/corporateDocTypes.ts`, `src/lib/businessEntities.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/CorporateDocumentTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 법인 제원과 입력 상태로 주주서면결의서·신구조문대비표·주주명부 텍스트를 생성(buildGeneratedTemplateText)하고 4종 A4 인쇄 팝업을 출력(printCorporateTemplate)한다.

#### 4.4.17 `src/app/erp/components/corporate-docs/corporateDocTypes.ts`
- **규모 / 계층 / 메뉴ID**: 88줄 (2.1 KB) / `L4_UI_SUBMODULES` / `CORPORATE_DOCS` / 대칭·연관 쌍: `src/app/erp/components/CorporateDocumentTab.tsx`
- **주요 Export 심볼**: `DocVersionItem`, `CorporateDocItem`, `CorporateDocumentTabProps`, `DOC_CATEGORIES`, `MainSubTab`, `CorporateTemplateType`, `TemplateStudioState`, `formatBytes`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 7`)**: `src/app/erp/components/CorporateDocumentTab.tsx`, `src/app/erp/components/corporate-docs/CorporateDocVaultSubTab.tsx`, `src/app/erp/components/corporate-docs/EntityManualSubTabs.tsx`, `src/app/erp/components/corporate-docs/TemplateStudioPreviewSheet.tsx`, `src/app/erp/components/corporate-docs/TemplateStudioSubTab.tsx`, `src/app/erp/components/corporate-docs/UploadDocModal.tsx`, `src/app/erp/components/corporate-docs/corporateDocTemplates.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 법인 중요문서 및 버전 타입, 문서 카테고리 상수(DOC_CATEGORIES), 서식 스튜디오 상태 타입(TemplateStudioState) 및 바이트 단위 변환 함수(formatBytes)를 정의한다.

#### 4.4.18 `src/app/erp/components/employment-contracts/ContractDocumentPreviewPanel.tsx`
- **규모 / 계층 / 메뉴ID**: 560줄 (24.7 KB) / `L4_UI_SUBMODULES` / `EMPLOYMENT_CONTRACT` / 대칭·연관 쌍: `src/app/erp/components/EmploymentContractTab.tsx`
- **주요 Export 심볼**: `ContractDocumentPreviewPanelProps`, `ContractDocumentPreviewPanel`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/employment-contracts/employmentContractTypes.ts` · 호출 API `/api/erp/vault`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/EmploymentContractTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 표준 근로계약서·정보보호서약서 A4 양식 렌더링과 등록된 계약서·서약서 스캔본(PDF·이미지) 미리보기, 다운로드, 파일 업로드 트리거 및 A4 출력 기능을 제공한다.

#### 4.4.19 `src/app/erp/components/employment-contracts/EmploymentContractFormAndListPanel.tsx`
- **규모 / 계층 / 메뉴ID**: 712줄 (30.3 KB) / `L4_UI_SUBMODULES` / `EMPLOYMENT_CONTRACT` / 대칭·연관 쌍: `src/app/erp/components/EmploymentContractTab.tsx`
- **주요 Export 심볼**: `EmploymentContractDraftForm`, `EmploymentContractFormAndListPanelProps`, `EmploymentContractFormAndListPanel`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/employment-contracts/employmentContractTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/hangulSearch.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/EmploymentContractTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 연도별 근로계약서·보안서약서 보관 대장 테이블(정렬·초성검색 지원)과 8행 계약·서약서·임금 상세 입력 폼 및 사원 마스터 동기화 옵션을 렌더링한다.

#### 4.4.20 `src/app/erp/components/employment-contracts/employmentContractTypes.ts`
- **규모 / 계층 / 메뉴ID**: 145줄 (3.6 KB) / `L4_UI_SUBMODULES` / `EMPLOYMENT_CONTRACT` / 대칭·연관 쌍: `src/app/erp/components/EmploymentContractTab.tsx`
- **주요 Export 심볼**: `EmploymentContractItem`, `EmployeeOption`, `RightViewMode`, `EmploymentContractFormState`, `CONTRACT_TYPE_LABELS`, `formatKoreanDateParts`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 3`)**: `src/app/erp/components/EmploymentContractTab.tsx`, `src/app/erp/components/employment-contracts/ContractDocumentPreviewPanel.tsx`, `src/app/erp/components/employment-contracts/EmploymentContractFormAndListPanel.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 근로계약서·임직원 옵션·폼 상태·우측 뷰 모드 타입과 계약 유형 배지 상수(CONTRACT_TYPE_LABELS), 연월일 분리 함수(formatKoreanDateParts)를 정의한다.

#### 4.4.21 `src/app/erp/components/expenses/ExpenseCreateAndPreviewModals.tsx`
- **규모 / 계층 / 메뉴ID**: 454줄 (19.3 KB) / `L4_UI_SUBMODULES` / `EXPENSE_RECEIPT` / 대칭·연관 쌍: `src/app/erp/components/ExpenseReceiptTab.tsx`
- **주요 Export 심볼**: `ExpenseReceiptItem`, `EmployeeOption`, `ExpenseCreateFormState`, `ExpenseCreateAndPreviewModalsProps`, `ExpenseCreateAndPreviewModals`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpFormat.ts` · 호출 API `/api/erp/vault`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/ExpenseReceiptTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: AI 영수증 스캔 자동입력 경비 등록 모달과 /api/erp/vault 기반 PDF·이미지 증빙 미리보기 모달(ExpenseCreateAndPreviewModals)을 지연 로딩 단위로 제공한다.

#### 4.4.22 `src/app/erp/components/financial-report/AccountingStandardModals.tsx`
- **규모 / 계층 / 메뉴ID**: 471줄 (25.6 KB) / `L4_UI_SUBMODULES` / `FINANCIAL_REPORT` / 대칭·연관 쌍: `src/app/erp/components/FinancialReportTab.tsx`
- **주요 Export 심볼**: `AccountingStandardModals`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/data/accountSubjectStandardsMap.ts`, `src/app/erp/data/accountingStandardsMeta.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/FinancialReportTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 계정과목별 준용 중소기업회계기준 요약·조문 원문·해설 지침을 표시하는 회계기준 모달과 6대 영역 부합성 검증 총괄 보고서 모달을 렌더링한다.

#### 4.4.23 `src/app/erp/components/financial-report/FinancialDetailLedgerSection.tsx`
- **규모 / 계층 / 메뉴ID**: 275줄 (14.2 KB) / `L4_UI_SUBMODULES` / `FINANCIAL_REPORT` / 대칭·연관 쌍: `src/app/erp/components/FinancialReportTab.tsx`
- **주요 Export 심볼**: `FinancialDetailLedgerSection`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/financial-report/financialReportTypes.ts`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/FinancialReportTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 계정대분류·월·세목 필터와 검색을 지원하며 모바일 전표 카드 목록 및 PC 정렬 상세 전표 테이블을 렌더링하고 더블클릭 시 회계기준 모달을 호출한다.

#### 4.4.24 `src/app/erp/components/financial-report/FinancialStatementsBoard.tsx`
- **규모 / 계층 / 메뉴ID**: 857줄 (50.8 KB) / `L4_UI_SUBMODULES` / `FINANCIAL_REPORT` / 대칭·연관 쌍: `src/app/erp/components/FinancialReportTab.tsx`
- **주요 Export 심볼**: `FinancialStatementsBoard`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/financial-report/financialReportTypes.ts`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/FinancialReportTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 재무상태표(BS)·손익계산서(PL)·현금흐름표(CF) 보드, 매출채권·매입채무 미결 내역 팝오버, 연도별 주석 및 세무 4대 항목 입력·저장 UI를 제공한다.

#### 4.4.25 `src/app/erp/components/financial-report/MonthlyAccountMatrixSection.tsx`
- **규모 / 계층 / 메뉴ID**: 669줄 (35.7 KB) / `L4_UI_SUBMODULES` / `FINANCIAL_REPORT` / 대칭·연관 쌍: `src/app/erp/components/FinancialReportTab.tsx`
- **주요 Export 심볼**: `MonthlyAccountMatrixSection`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/financial-report/financialReportTypes.ts`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/FinancialReportTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 월별 계정과목 손익·수지 매트릭스(접기·드릴다운·회계기준 조회)와 월별 유형자산 가치 변동 및 감가상각 명세표를 렌더링한다.

#### 4.4.26 `src/app/erp/components/financial-report/financialReportTypes.ts`
- **규모 / 계층 / 메뉴ID**: 316줄 (8.8 KB) / `L4_UI_SUBMODULES` / `FINANCIAL_REPORT` / 대칭·연관 쌍: `src/app/erp/components/FinancialReportTab.tsx`
- **주요 Export 심볼**: `MajorAccountKey`, `FinancialDetailItem`, `AccountRow`, `MonthlyTotal`, `UnsettledInvoiceBreakdownItem`, `StatementsData`, `FinancialSummary`, `FinancialReportTabProps`, `MAJOR_LABELS`, `CORP_FOUNDING_YEAR`, `EARLIEST_DATA_YEAR`, `formatFiscalTermLabel` 외 1개
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 5`)**: `src/app/api/erp/financial-report/financialStatementsBuilder.ts`, `src/app/erp/components/FinancialReportTab.tsx`, `src/app/erp/components/financial-report/FinancialDetailLedgerSection.tsx`, `src/app/erp/components/financial-report/FinancialStatementsBoard.tsx`, `src/app/erp/components/financial-report/MonthlyAccountMatrixSection.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 재무제표(BS·PL·CF)·계정행·전표상세 타입, 대분류 스타일 상수(MAJOR_LABELS), 회계기수 라벨 포맷터 및 손익·주석 CSV 내보내기 함수를 정의한다.

#### 4.4.27 `src/app/erp/components/gov-support/GovSupportDossierPanel.tsx`
- **규모 / 계층 / 메뉴ID**: 375줄 (18 KB) / `L4_UI_SUBMODULES` / `GOV_SUPPORT` / 대칭·연관 쌍: `src/app/erp/components/GovSupportIntelTab.tsx`
- **주요 Export 심볼**: `GovSupportDossierPanel`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/gov-support/govSupportTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/GovSupportIntelTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 선택된 정부지원·뉴스 항목의 제원 요약, 원문·요약 전환 뷰, Google AI Ultra 프롬프트 복사·연결, 자격요건·실행플랜·검토메모 편집 패널(GovSupportDossierPanel)을 제공한다.

#### 4.4.28 `src/app/erp/components/gov-support/GovSupportModals.tsx`
- **규모 / 계층 / 메뉴ID**: 477줄 (20.4 KB) / `L4_UI_SUBMODULES` / `GOV_SUPPORT` / 대칭·연관 쌍: `src/app/erp/components/GovSupportIntelTab.tsx`
- **주요 Export 심볼**: `GovSupportModals`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/gov-support/govSupportTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/GovSupportIntelTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 수집 원문 전체보기 리더 모달, Gemini API 키·기업 프로필 설정 모달 및 정부지원·뉴스 수동 등록 모달을 지연 로딩 단위로 제공한다.

#### 4.4.29 `src/app/erp/components/gov-support/govSupportTypes.ts`
- **규모 / 계층 / 메뉴ID**: 105줄 (3.4 KB) / `L4_UI_SUBMODULES` / `GOV_SUPPORT` / 대칭·연관 쌍: `src/app/erp/components/GovSupportIntelTab.tsx`
- **주요 Export 심볼**: `GovSupportItem`, `AiIntelSettings`, `GovSupportCreateForm`, `CATEGORY_META`, `STATUS_META`, `QUICK_TOPICS`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 3`)**: `src/app/erp/components/GovSupportIntelTab.tsx`, `src/app/erp/components/gov-support/GovSupportDossierPanel.tsx`, `src/app/erp/components/gov-support/GovSupportModals.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 정부지원·조달·뉴스 항목(GovSupportItem), AI 연동 설정(AiIntelSettings), 수동 등록 폼 타입, 분류·진행상태 배지 메타 및 탐색 프리셋 상수를 정의한다.

#### 4.4.30 `src/app/erp/components/obsidian/ObsidianSyncAndErrorModals.tsx`
- **규모 / 계층 / 메뉴ID**: 174줄 (8.9 KB) / `L4_UI_SUBMODULES` / `OBSIDIAN_VAULT` / 대칭·연관 쌍: `src/app/erp/components/ObsidianVaultTab.tsx`
- **주요 Export 심볼**: `R2SyncConfig`, `ObsidianSyncAndErrorModalsProps`, `ObsidianSyncAndErrorModals`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/ObsidianVaultTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 옵시디언 노트 오류 안내 모달 및 로컬 폴더·Cloudflare R2 Remotely Save 연동 설정 가이드 모달(ObsidianSyncAndErrorModals)을 지연 로딩 단위로 제공한다.

#### 4.4.31 `src/app/erp/components/obsidian/obsidianMarkdownPreview.tsx`
- **규모 / 계층 / 메뉴ID**: 193줄 (6.3 KB) / `L4_UI_SUBMODULES` / `OBSIDIAN_VAULT` / 대칭·연관 쌍: `src/app/erp/components/ObsidianVaultTab.tsx`
- **주요 Export 심볼**: `ObsidianNoteRecord`, `formatObsidianDateTime`, `renderObsidianPreview`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/ObsidianVaultTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 옵시디언 노트 레코드 인터페이스(ObsidianNoteRecord), 일시 포맷터 및 위키링크·콜아웃·마크다운 JSX 렌더러(renderObsidianPreview)를 제공한다.

#### 4.4.32 `src/app/erp/components/organization/OrgActionModalsAndAuditBar.tsx`
- **규모 / 계층 / 메뉴ID**: 291줄 (10.4 KB) / `L4_UI_SUBMODULES` / `ORG` / 대칭·연관 쌍: `src/app/erp/components/OrganizationTab.tsx`
- **주요 Export 심볼**: `OrgAuditSummary`, `OrgActionModalsAndAuditBarProps`, `OrgActionModalsAndAuditBar`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/organization/organizationTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/OrganizationTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 임직원 퇴사·업무이관 확인 모달, 부서 삭제 확인 모달, 오류 안내 모달, 알림 토스트 및 하단 Z-패턴 조직·인사 대차대조 검증 바를 렌더링한다.

#### 4.4.33 `src/app/erp/components/organization/OrgTreeAndMemberGrid.tsx`
- **규모 / 계층 / 메뉴ID**: 745줄 (27.3 KB) / `L4_UI_SUBMODULES` / `ORG` / 대칭·연관 쌍: `src/app/erp/components/OrganizationTab.tsx`
- **주요 Export 심볼**: `OrgTreeAndMemberGridProps`, `OrgTreeAndMemberGrid`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/organization/organizationTypes.ts`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/OrganizationTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 좌측 재귀 부서 트리, 미배정 인력풀 드롭존, 9대 보편 기능 칩 매핑 패널 및 드래그앤드롭 배속 지원 임직원 카드·리스트 그리드를 렌더링한다.

#### 4.4.34 `src/app/erp/components/organization/ProfileCompensationAndLeaveSection.tsx`
- **규모 / 계층 / 메뉴ID**: 506줄 (17.3 KB) / `L4_UI_SUBMODULES` / `ORG` / 대칭·연관 쌍: `src/app/erp/components/organization/SelectedProfilePanel.tsx`
- **주요 Export 심볼**: `ProfileCompensationAndLeaveSectionProps`, `ProfileCompensationAndLeaveSection`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/organization/organizationTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/erpHrLaborDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/organization/SelectedProfilePanel.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 선택 직원의 급여 수령 계좌(은행명·예금주·계좌번호), 월 급여(계약 기본급·통상임금·식대·차량보조금·합계) 및 4대보험 가입여부 일괄 토글 편집 섹션을 제공한다.

#### 4.4.35 `src/app/erp/components/organization/SelectedProfilePanel.tsx`
- **규모 / 계층 / 메뉴ID**: 629줄 (27.3 KB) / `L4_UI_SUBMODULES` / `ORG` / 대칭·연관 쌍: `src/app/erp/components/OrganizationTab.tsx`
- **주요 Export 심볼**: `SelectedProfilePanelProps`, `SelectedProfilePanel`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/organization/ProfileCompensationAndLeaveSection.tsx`, `src/app/erp/components/organization/organizationTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/OrganizationTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 선택 직원의 프로필 사진·로그인ID·비밀번호·재직상태·직급·직책(결재 티어)·역할·소속부서·입퇴사일 편집 및 ProfileCompensationAndLeaveSection 연계를 제공한다.

#### 4.4.36 `src/app/erp/components/organization/organizationTypes.ts`
- **규모 / 계층 / 메뉴ID**: 218줄 (9.2 KB) / `L4_UI_SUBMODULES` / `ORG` / 대칭·연관 쌍: `src/app/erp/components/OrganizationTab.tsx`
- **주요 Export 심볼**: `ApprovalTierConfig`, `DEFAULT_POSITION_TIERS`, `DEFAULT_DUTY_TIERS`, `getUserEffectiveTier`, `FunctionalAttributeConfig`, `UNIVERSAL_FUNCTIONAL_ATTRIBUTES`, `Department`, `getDepartmentFunctionalTags`, `UserNode`, `maskPhoneNumber`, `maskEmail`, `maskName` 외 2개
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpHrLaborDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 7`)**: `src/app/erp/components/OrganizationTab.tsx`, `src/app/erp/components/organization/OrgActionModalsAndAuditBar.tsx`, `src/app/erp/components/organization/OrgTreeAndMemberGrid.tsx`, `src/app/erp/components/organization/ProfileCompensationAndLeaveSection.tsx`, `src/app/erp/components/organization/SelectedProfilePanel.tsx`, `src/app/erp/components/organization/useOrganizationController.ts`, `src/lib/erpApprovalLine.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 직급·직책 결재 티어 설정, 기능 속성(UNIVERSAL_FUNCTIONAL_ATTRIBUTES), 부서·사원 노드 타입, 유효 티어 판정(getUserEffectiveTier) 및 개인정보 마스킹 함수를 정의한다.

#### 4.4.37 `src/app/erp/components/organization/useOrganizationController.ts`
- **규모 / 계층 / 메뉴ID**: 830줄 (29.3 KB) / `L4_UI_SUBMODULES` / `ORG` / 대칭·연관 쌍: `src/app/erp/components/OrganizationTab.tsx`
- **주요 Export 심볼**: `useOrganizationController`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/organization/organizationTypes.ts`, `src/lib/erpFormat.ts` · 호출 API `/api/erp/departments`, `/api/erp/employees`, `/api/erp/organization/batch`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/OrganizationTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 조직도·임직원 상태 조회(/api/erp/departments·employees), /api/erp/organization/batch 일괄 저장, 부서·직무 태그 CRUD, 드래그앤드롭 배속 및 퇴사·삭제 핸들러를 제어하는 전용 훅.

#### 4.4.38 `src/app/erp/components/outbound/OutboundBillingAndLogsPanel.tsx`
- **규모 / 계층 / 메뉴ID**: 385줄 (20 KB) / `L4_UI_SUBMODULES` / `OUTBOUND_REG` / 대칭·연관 쌍: `src/app/erp/components/OutboundRegTab.tsx`
- **주요 Export 심볼**: `RentalAssetItem`, `BillingItem`, `CustomerBillingSummary`, `InoutLogItem`, `OutboundActiveView`, `TableSortControl`, `OutboundBillingAndLogsPanelProps`, `OutboundBillingAndLogsPanel`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts`, `src/lib/rentalFeeUtils.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/OutboundRegTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 출고등록 탭에서 조건부 동적 로딩되는 매출청구 집계 및 출고이력 패널(OutboundBillingAndLogsPanel)과 공용 타입(RentalAssetItem, BillingItem, InoutLogItem)·정렬 컨트롤(TableSortControl)을 제공한다.

#### 4.4.39 `src/app/erp/components/overtime/OtRequestModal.tsx`
- **규모 / 계층 / 메뉴ID**: 490줄 (23.6 KB) / `L4_UI_SUBMODULES` / `OT_MANAGE` / 대칭·연관 쌍: `src/app/erp/components/OtManagementTab.tsx`
- **주요 Export 심볼**: `OtEmployee`, `OtFormState`, `OtLiveBreakdown`, `OtRequestModal`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpFormat.ts`, `src/lib/erpHrLaborDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/OtManagementTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 24시간 시분 키보드 입력, 단축 시간 프리셋, 연장·야간·휴일 판별 및 수당 계산 명세를 포함하는 초과근무 신청 등록 모달(OtRequestModal)을 제공한다.

#### 4.4.40 `src/app/erp/components/partners/BankCopyOcrModal.tsx`
- **규모 / 계층 / 메뉴ID**: 243줄 (12.2 KB) / `L4_UI_SUBMODULES` / `CUSTOMER|VENDOR` / 대칭·연관 쌍: `src/app/erp/components/PartnerManagementTab.tsx`
- **주요 Export 심볼**: `BankCopyOcrModalProps`, `BankCopyOcrModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/partners/partnerTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/PartnerManagementTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 통장사본 파일 드래그·업로드, AI OCR 계좌 정보(은행명·계좌번호·예금주·개설지점) 추출 결과 편집, 원본 미리보기 및 매입거래처 폼 자동 채우기 모달을 제공한다.

#### 4.4.41 `src/app/erp/components/partners/BizCertOcrModal.tsx`
- **규모 / 계층 / 메뉴ID**: 284줄 (15.4 KB) / `L4_UI_SUBMODULES` / `CUSTOMER|VENDOR` / 대칭·연관 쌍: `src/app/erp/components/PartnerManagementTab.tsx`
- **주요 Export 심볼**: `BizCertOcrModalProps`, `BizCertOcrModal`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/partnerStatusClient.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/PartnerManagementTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 사업자등록증 파일 드래그·업로드, OCR 인식 결과(상호·사업자번호·대표자·업태·종목·주소·이메일) 편집, 국세청 휴폐업 상태 표시 및 거래처 등록 양식 반영 모달을 제공한다.

#### 4.4.42 `src/app/erp/components/partners/BizStatusBatchModal.tsx`
- **규모 / 계층 / 메뉴ID**: 342줄 (21.3 KB) / `L4_UI_SUBMODULES` / `CUSTOMER|VENDOR` / 대칭·연관 쌍: `src/app/erp/components/PartnerManagementTab.tsx`
- **주요 Export 심볼**: `BizStatusBatchModalProps`, `BizStatusBatchModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/partners/partnerTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/partnerStatusClient.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/PartnerManagementTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 거래처 범위(매출처·필터목록·전체) 선택과 휴·폐업 거래불가 자동적용 옵션으로 국세청 휴폐업 일괄조회를 실행하고 결과 KPI·정렬 테이블·정상 복원 조치를 제공한다.

#### 4.4.43 `src/app/erp/components/partners/ContactFormModal.tsx`
- **규모 / 계층 / 메뉴ID**: 236줄 (12.4 KB) / `L4_UI_SUBMODULES` / `CUSTOMER|VENDOR` / 대칭·연관 쌍: `src/app/erp/components/PartnerManagementTab.tsx`
- **주요 Export 심볼**: `ContactFormModalProps`, `ContactFormModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/partners/partnerTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/PartnerManagementTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 거래처 담당자의 성명·부서·직책·연락처·이메일·대표담당자 여부·업무 메모와 명함 앞·뒷면 사진 업로드 및 이미지 확대 미리보기를 입력·수정하는 모달을 제공한다.

#### 4.4.44 `src/app/erp/components/partners/PartnerDocViewerModal.tsx`
- **규모 / 계층 / 메뉴ID**: 625줄 (31.9 KB) / `L4_UI_SUBMODULES` / `CUSTOMER|VENDOR` / 대칭·연관 쌍: `src/app/erp/components/PartnerManagementTab.tsx`
- **주요 Export 심볼**: `PartnerDocViewerModalProps`, `PartnerDocViewerModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/partners/partnerPdfUtils.ts`, `src/app/erp/components/partners/partnerTypes.ts`, `src/lib/partnerStatusClient.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/PartnerManagementTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 거래처 증빙(PDF·이미지)의 확대·축소·회전·파일 교체·새 탭 열기·인쇄·다운로드 뷰어를 제공하며 파트너 ID 존재 시 좌측 원본 대조 우측 거래처 정보 수정 스튜디오를 렌더링한다.

#### 4.4.45 `src/app/erp/components/partners/PartnerDossierPanel.tsx`
- **규모 / 계층 / 메뉴ID**: 846줄 (48.2 KB) / `L4_UI_SUBMODULES` / `CUSTOMER|VENDOR` / 대칭·연관 쌍: `src/app/erp/components/PartnerManagementTab.tsx`
- **주요 Export 심볼**: `PartnerDossierPanelProps`, `PartnerDossierPanel`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/partners/partnerTypes.ts`, `src/lib/partnerStatusClient.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/PartnerManagementTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 선택 거래처의 정산 마감조건·사업자 제원·국세청 휴폐업 조회·수신 이메일 인라인 편집·사업자등록증/계약서/통장사본 보관함·담당자 및 명함 목록을 표시하는 상세 패널을 제공한다.

#### 4.4.46 `src/app/erp/components/partners/PartnerFormModal.tsx`
- **규모 / 계층 / 메뉴ID**: 856줄 (47.7 KB) / `L4_UI_SUBMODULES` / `CUSTOMER|VENDOR` / 대칭·연관 쌍: `src/app/erp/components/PartnerManagementTab.tsx`
- **주요 Export 심볼**: `PartnerFormModalProps`, `PartnerFormModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/partners/partnerPdfUtils.ts`, `src/app/erp/components/partners/partnerTypes.ts`, `src/lib/partnerStatusClient.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/PartnerManagementTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 거래처 신규 등록·수정 모달로 사업자등록증·통장사본 OCR 추출, 국세청 휴폐업 조회, 정산 마감일·계좌·계약서 파일 첨부 및 기본 제원 입력 폼을 제공한다.

#### 4.4.47 `src/app/erp/components/partners/PartnerListPanel.tsx`
- **규모 / 계층 / 메뉴ID**: 245줄 (14.6 KB) / `L4_UI_SUBMODULES` / `CUSTOMER|VENDOR` / 대칭·연관 쌍: `src/app/erp/components/PartnerManagementTab.tsx`
- **주요 Export 심볼**: `PartnerListPanelProps`, `PartnerListPanel`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/partners/partnerTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/partnerStatusClient.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/PartnerManagementTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 매출처·매입처·전체 거래처 목록 테이블과 계약서·등록증·통장사본 보관 요약 KPI, 증빙 열람 뱃지 버튼, 담당자 수 및 국세청·거래불가 상태 뱃지를 렌더링한다.

#### 4.4.48 `src/app/erp/components/partners/partnerFormHelpers.ts`
- **규모 / 계층 / 메뉴ID**: 358줄 (11.1 KB) / `L4_UI_SUBMODULES` / `CUSTOMER|VENDOR` / 대칭·연관 쌍: `src/app/erp/components/PartnerManagementTab.tsx`
- **주요 Export 심볼**: `PartnerFileBundle`, `createDefaultPartnerForm`, `createPartnerFormFromPartner`, `createDefaultPartnerBankOcrForm`, `createPartnerFormFromBizCertOcr`, `createViewerFormFromPartner`, `createDefaultContactForm`, `createContactFormFromContact`, `buildPartnerPutPayload`, `mergeBizCertParsedIntoForm`, `mergeNtsStatusIntoForm`, `mergePreloadedFilesIntoPartnerForm` 외 3개
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/partners/partnerTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/erp/components/PartnerManagementTab.tsx`, `src/app/erp/components/partners/usePartnerDocAndNtsActions.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 거래처·담당자·통장OCR·원본뷰어 폼 초기값 생성기, PUT 페이로드 빌더(buildPartnerPutPayload), OCR·국세청 상태 병합 및 PDF Blob 변환 순수 헬퍼를 제공한다.

#### 4.4.49 `src/app/erp/components/partners/partnerPdfUtils.ts`
- **규모 / 계층 / 메뉴ID**: 320줄 (9.9 KB) / `L4_UI_SUBMODULES` / `CUSTOMER|VENDOR` / 대칭·연관 쌍: `src/app/erp/components/PartnerManagementTab.tsx`
- **주요 Export 심볼**: `extractPdfImageAndTextFromSource`, `resizeImageToBase64`, `exportPartnersToCsv`, `readFileAsDataUrl`, `isPdfDocument`, `processBankCopyOcr`, `extractBizCertOcrFromFile`, `queryNtsByBizNoClient`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/partners/partnerTypes.ts`, `src/lib/partnerStatusClient.ts` · 호출 API `/api/erp/partners/check-biz-status`, `/api/erp/partners/ocr-bank`, `/api/erp/partners/ocr-biz-cert`
- **역방향 피참조 (`In`, `Fan-In: 4`)**: `src/app/erp/components/PartnerManagementTab.tsx`, `src/app/erp/components/partners/PartnerDocViewerModal.tsx`, `src/app/erp/components/partners/PartnerFormModal.tsx`, `src/app/erp/components/partners/usePartnerDocAndNtsActions.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: pdf.js 기반 PDF 1페이지 이미지·텍스트 추출, 캔버스 이미지 리사이즈, 거래처 CSV 내보내기, 통장사본·사업자등록증 OCR 및 국세청 휴폐업 조회 API 호출 함수를 제공한다.

#### 4.4.50 `src/app/erp/components/partners/partnerTypes.ts`
- **규모 / 계층 / 메뉴ID**: 108줄 (2.6 KB) / `L4_UI_SUBMODULES` / `CUSTOMER|VENDOR` / 대칭·연관 쌍: `src/app/erp/components/PartnerManagementTab.tsx`
- **주요 Export 심볼**: `KOREAN_BANKS`, `ActiveDocumentViewer`, `PartnerContact`, `Partner`, `PartnerManagementTabProps`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 11`)**: `src/app/erp/components/PartnerManagementTab.tsx`, `src/app/erp/components/partners/BankCopyOcrModal.tsx`, `src/app/erp/components/partners/BizStatusBatchModal.tsx`, `src/app/erp/components/partners/ContactFormModal.tsx`, `src/app/erp/components/partners/PartnerDocViewerModal.tsx`, `src/app/erp/components/partners/PartnerDossierPanel.tsx`, `src/app/erp/components/partners/PartnerFormModal.tsx`, `src/app/erp/components/partners/PartnerListPanel.tsx`, `src/app/erp/components/partners/partnerFormHelpers.ts`, `src/app/erp/components/partners/partnerPdfUtils.ts`, `src/app/erp/components/partners/usePartnerDocAndNtsActions.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 은행 목록 상수(KOREAN_BANKS), 문서 뷰어 상태(ActiveDocumentViewer), 거래처 담당자(PartnerContact), 거래처 마스터(Partner) 및 탭 Props 타입을 정의한다.

#### 4.4.51 `src/app/erp/components/partners/usePartnerDocAndNtsActions.ts`
- **규모 / 계층 / 메뉴ID**: 938줄 (34.7 KB) / `L4_UI_SUBMODULES` / `CUSTOMER|VENDOR` / 대칭·연관 쌍: `src/app/erp/components/PartnerManagementTab.tsx`
- **주요 Export 심볼**: `UsePartnerDocAndNtsActionsParams`, `usePartnerDocAndNtsActions`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/partners/partnerFormHelpers.ts`, `src/app/erp/components/partners/partnerPdfUtils.ts`, `src/app/erp/components/partners/partnerTypes.ts`, `src/lib/partnerStatusClient.ts` · 호출 API `/api/erp/partners`, `/api/erp/partners/check-biz-status`, `/api/erp/partners/ocr-bank`, `/api/erp/partners/ocr-biz-cert`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/PartnerManagementTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 거래처 증빙 온디맨드 로드·업로드·삭제, 사업자등록증·통장사본·계약서 OCR, 단건·일괄 국세청 휴폐업 조회 및 분할 뷰어 저장 액션 훅(usePartnerDocAndNtsActions)을 제공한다.

#### 4.4.52 `src/app/erp/components/payroll/PayrollEditAndOcrModals.tsx`
- **규모 / 계층 / 메뉴ID**: 347줄 (16.9 KB) / `L4_UI_SUBMODULES` / `PAYROLL` / 대칭·연관 쌍: `src/app/erp/components/PayrollTab.tsx`
- **주요 Export 심볼**: `PayrollRecord`, `OcrPayrollResult`, `PayrollEditAndOcrModals`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/erp/components/PayrollTab.tsx`, `src/app/erp/components/payroll/PayrollLedgerSubView.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 급여대장 PDF 업로드 OCR 추출·대조 모달과 개인별 급여 항목 세부 편집·저장 모달(PayrollEditAndOcrModals)을 지연 로딩 단위로 제공한다.

#### 4.4.53 `src/app/erp/components/payroll/PayrollLedgerSubView.tsx`
- **규모 / 계층 / 메뉴ID**: 560줄 (30.2 KB) / `L4_UI_SUBMODULES` / `PAYROLL` / 대칭·연관 쌍: `src/app/erp/components/PayrollTab.tsx`
- **주요 Export 심볼**: `PayrollLedgerSubViewProps`, `PayrollLedgerSubView`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/payroll/PayrollEditAndOcrModals.tsx`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/PayrollTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 급여 정산관리 2단계 확정 급여대장·이체마감 그리드, 용역 계약금액 인라인 저장, 순 용역 수익 및 대차대조 요약 뷰를 제공한다.

#### 4.4.54 `src/app/erp/components/payroll/PayrollSettlementFolderAndNotes.tsx`
- **규모 / 계층 / 메뉴ID**: 302줄 (11.5 KB) / `L4_UI_SUBMODULES` / `PAYROLL` / 대칭·연관 쌍: `src/app/erp/components/PayrollTab.tsx`
- **주요 Export 심볼**: `PayrollSettlementFolderBarProps`, `PayrollSettlementFolderBar`, `PayrollSettlementNotesEditorProps`, `PayrollSettlementNotesEditor`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpFolderAccessClient.ts`, `src/lib/erpPayrollSettlementExcel.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/payroll/PayrollTaxAccountantSubView.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 급여 정산관리 상단 기준 폴더·경로·파일명 규칙 바(PayrollSettlementFolderBar)와 하단 세무사 전달 주석·미사용 연차 블록 편집기(PayrollSettlementNotesEditor)를 제공한다.

#### 4.4.55 `src/app/erp/components/payroll/PayrollTaxAccountantSubView.tsx`
- **규모 / 계층 / 메뉴ID**: 452줄 (19.3 KB) / `L4_UI_SUBMODULES` / `PAYROLL` / 대칭·연관 쌍: `src/app/erp/components/PayrollTab.tsx`
- **주요 Export 심볼**: `PayrollTaxAccountantSubViewProps`, `PayrollTaxAccountantSubView`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/payroll/PayrollSettlementFolderAndNotes.tsx`, `src/lib/erpFolderAccessClient.ts`, `src/lib/erpFormat.ts`, `src/lib/erpHrLaborDomain.ts`, `src/lib/erpPayrollSettlementExcel.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/PayrollTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 급여 정산관리 1단계 세무사 전달 내역 편집 그리드, 미결재·변동 알림, 폴더구조 엑셀 파일 생성 및 전달완료 액션 뷰를 제공한다.

#### 4.4.56 `src/app/erp/components/products/ProductDossierAndAddModal.tsx`
- **규모 / 계층 / 메뉴ID**: 569줄 (28.4 KB) / `L4_UI_SUBMODULES` / `PRODUCT` / 대칭·연관 쌍: `src/app/erp/components/ProductManagementTab.tsx`
- **주요 Export 심볼**: `ProductModel`, `ProductAddFormState`, `ProductDossierAndAddModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ForkliftSpecEditor.tsx`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts`, `src/lib/rentalFeeUtils.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/ProductManagementTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 제품 슬라이드오버 상세·연결 자산·ForkliftSpecEditor 제원 편집 패널과 신규 제품 모델 등록 모달(ProductDossierAndAddModal)을 지연 로딩 단위로 제공한다.

#### 4.4.57 `src/app/erp/components/rental-biz-dir/PortalGuideModal.tsx`
- **규모 / 계층 / 메뉴ID**: 359줄 (21.4 KB) / `L4_UI_SUBMODULES` / `RENTAL_BIZ_DIR` / 대칭·연관 쌍: `src/app/erp/components/RentalBizDirectoryTab.tsx`
- **주요 Export 심볼**: `PortalGuideModalProps`, `PortalGuideModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/api/erp/rental-directory/officialMolitStats.json`, `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/rental-biz-dir/rentalBizTypes.ts`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/RentalBizDirectoryTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 국토교통부·대한건설기계협회 시도별 사업자 현황표, 27개 기종별 등록현황표, 지자체 인허가 CSV 원부 다운로드 표 및 공식 원천기관 링크 4개 탭 모달을 제공한다.

#### 4.4.58 `src/app/erp/components/rental-biz-dir/RentalBizDetailPanel.tsx`
- **규모 / 계층 / 메뉴ID**: 240줄 (10.2 KB) / `L4_UI_SUBMODULES` / `RENTAL_BIZ_DIR` / 대칭·연관 쌍: `src/app/erp/components/RentalBizDirectoryTab.tsx`
- **주요 Export 심볼**: `RentalBizDetailPanelProps`, `RentalBizDetailPanel`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/rental-biz-dir/rentalBizTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/RentalBizDirectoryTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 선택된 렌탈 사업자의 업종·OA공급유형·영업상태 변경, ERP 매출처·매입처 등록 연동, 사업자번호·원천·취급 브랜드·품목 상세 조회 및 제휴 메모 저장 패널을 제공한다.

#### 4.4.59 `src/app/erp/components/rental-biz-dir/RentalBizFormModal.tsx`
- **규모 / 계층 / 메뉴ID**: 188줄 (7.2 KB) / `L4_UI_SUBMODULES` / `RENTAL_BIZ_DIR` / 대칭·연관 쌍: `src/app/erp/components/RentalBizDirectoryTab.tsx`
- **주요 Export 심볼**: `RentalBizFormModalProps`, `RentalBizFormModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/rental-biz-dir/rentalBizTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/RentalBizDirectoryTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 렌탈·판매 사업자의 업종 구분(FL·AWP·OA_PC), 상호, 사업자번호, 대표자, 권역, 연락처, 주소, 영업 형태, 취급 브랜드·품목, 홈페이지 등록 및 수정 모달을 제공한다.

#### 4.4.60 `src/app/erp/components/rental-biz-dir/RentalBizToolbarAndGrid.tsx`
- **규모 / 계층 / 메뉴ID**: 756줄 (33.1 KB) / `L4_UI_SUBMODULES` / `RENTAL_BIZ_DIR` / 대칭·연관 쌍: `src/app/erp/components/RentalBizDirectoryTab.tsx`
- **주요 Export 심볼**: `RentalBizCounts`, `RentalBizToolbarAndGridProps`, `RentalBizToolbarAndGrid`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/rental-biz-dir/rentalBizTypes.ts`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/RentalBizDirectoryTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 렌탈 사업자 DB 상단 툴바, 업종·OA 공급 필터, AI·공식 게시판 발굴 바, 검색·외부 DB 조회 바 및 SortableTh 마스터 테이블 그리드를 렌더링한다.

#### 4.4.61 `src/app/erp/components/rental-biz-dir/rentalBizTypes.ts`
- **규모 / 계층 / 메뉴ID**: 158줄 (6.3 KB) / `L4_UI_SUBMODULES` / `RENTAL_BIZ_DIR` / 대칭·연관 쌍: `src/app/erp/components/RentalBizDirectoryTab.tsx`
- **주요 Export 심볼**: `RentalBizRecord`, `SECTOR_META`, `OaSupplyType`, `OA_SUPPLY_META`, `resolveOaSupplyType`, `SALES_STATUS_META`, `OFFICIAL_PORTAL_LINKS`, `RentalBizFormData`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 5`)**: `src/app/erp/components/RentalBizDirectoryTab.tsx`, `src/app/erp/components/rental-biz-dir/PortalGuideModal.tsx`, `src/app/erp/components/rental-biz-dir/RentalBizDetailPanel.tsx`, `src/app/erp/components/rental-biz-dir/RentalBizFormModal.tsx`, `src/app/erp/components/rental-biz-dir/RentalBizToolbarAndGrid.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 렌탈 사업자 레코드(RentalBizRecord)·폼 타입, 업종·OA공급·영업상태 메타 상수, 공식 포털 링크 목록 및 OA 공급유형 판별 함수(resolveOaSupplyType)를 정의한다.

#### 4.4.62 `src/app/erp/components/rental-maintenance/HoursWearAndVehicleStockTabs.tsx`
- **규모 / 계층 / 메뉴ID**: 880줄 (52 KB) / `L4_UI_SUBMODULES` / `RENTAL_MAINTENANCE` / 대칭·연관 쌍: `src/app/erp/components/RentalMaintenanceTab.tsx`
- **주요 Export 심볼**: `HoursWearSubTabProps`, `HoursWearSubTab`, `VehicleStockSubTabProps`, `VehicleStockSubTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/rental-maintenance/rentalMaintenanceTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/rentalMaintenanceDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/RentalMaintenanceTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 가동시간 기록·부품 열화율 설정 및 가동시간 이력을 관리하는 HoursWearSubTab과 정비차량·주기장 부품 재고·차량간 이동·이력을 관리하는 VehicleStockSubTab을 제공한다.

#### 4.4.63 `src/app/erp/components/rental-maintenance/MaintenanceActivitiesAndPmSubTabs.tsx`
- **규모 / 계층 / 메뉴ID**: 533줄 (29.3 KB) / `L4_UI_SUBMODULES` / `RENTAL_MAINTENANCE` / 대칭·연관 쌍: `src/app/erp/components/RentalMaintenanceTab.tsx`
- **주요 Export 심볼**: `MaintenanceActivitiesAndPmSubTabsProps`, `MaintenanceActivitiesAndPmSubTabs`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/rental-maintenance/rentalMaintenanceTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/rentalMaintenanceDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/RentalMaintenanceTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 렌탈 정비활동 필터·KPI·고밀도 대장·원가검증 푸터 서브탭(ACTIVITIES)과 정기 사전점검 일정 대상·완료 처리 서브탭(PREVENTIVE_PM)을 렌더링한다.

#### 4.4.64 `src/app/erp/components/rental-maintenance/RentalMaintActivityModal.tsx`
- **규모 / 계층 / 메뉴ID**: 634줄 (30.8 KB) / `L4_UI_SUBMODULES` / `RENTAL_MAINTENANCE` / 대칭·연관 쌍: `src/app/erp/components/RentalMaintenanceTab.tsx`
- **주요 Export 심볼**: `MaintModalProps`, `MaintModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SearchSelectCombobox.tsx`, `src/app/erp/components/rental-maintenance/rentalMaintenanceTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/rentalMaintenanceDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/RentalMaintenanceTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 정비활동 등록·수정 및 7항목 점검 체크리스트·사용 부품 소진·열화 리셋 처리를 수행하는 지연 로딩 모달(MaintModal)을 제공한다.

#### 4.4.65 `src/app/erp/components/rental-maintenance/RentalMaintStockVehicleModals.tsx`
- **규모 / 계층 / 메뉴ID**: 689줄 (28.6 KB) / `L4_UI_SUBMODULES` / `RENTAL_MAINTENANCE` / 대칭·연관 쌍: `src/app/erp/components/RentalMaintenanceTab.tsx`
- **주요 Export 심볼**: `TransferModalProps`, `TransferModal`, `VehicleModalProps`, `VehicleModal`, `QuickPartModalProps`, `QuickPartModal`, `YardReceiptModalProps`, `YardReceiptModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SearchSelectCombobox.tsx`, `src/app/erp/components/rental-maintenance/rentalMaintenanceTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/rentalMaintenanceDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/RentalMaintenanceTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 부품 재고 이동(TransferModal), 정비차량 등록·수정(VehicleModal), 신규 부품 SKU 등록(QuickPartModal) 및 주기장 부품 입고(YardReceiptModal) 모달을 제공한다.

#### 4.4.66 `src/app/erp/components/rental-maintenance/rentalMaintenanceTypes.ts`
- **규모 / 계층 / 메뉴ID**: 287줄 (7.7 KB) / `L4_UI_SUBMODULES` / `RENTAL_MAINTENANCE` / 대칭·연관 쌍: `src/app/erp/components/RentalMaintenanceTab.tsx`
- **주요 Export 심볼**: `SubTabKey`, `CurrentUserInfo`, `MaintenanceAssetOption`, `EmployeeOption`, `VehicleStockItem`, `ServiceVehicleRecord`, `PartCatalogItem`, `MaintenanceRecord`, `PmScheduleRow`, `AssetWearRow`, `HourLogRow`, `PartMovementRow` 외 9개
- **정방향 의존 (`Out`)**: 내부 import `src/lib/rentalMaintenanceDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 5`)**: `src/app/erp/components/RentalMaintenanceTab.tsx`, `src/app/erp/components/rental-maintenance/HoursWearAndVehicleStockTabs.tsx`, `src/app/erp/components/rental-maintenance/MaintenanceActivitiesAndPmSubTabs.tsx`, `src/app/erp/components/rental-maintenance/RentalMaintActivityModal.tsx`, `src/app/erp/components/rental-maintenance/RentalMaintStockVehicleModals.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 렌탈 정비·사전점검·열화율·가동시간 이력·정비차량·부품 재고이동 인터페이스, 상태·열화·이동유형 라벨/뱃지 상수 및 소수점 입력 정제 함수(sanitizeDecimalText)를 정의한다.

#### 4.4.67 `src/app/erp/components/rental/RentalAddContractModal.tsx`
- **규모 / 계층 / 메뉴ID**: 738줄 (37.3 KB) / `L4_UI_SUBMODULES` / `RENTAL` / 대칭·연관 쌍: `src/app/erp/components/RentalTab.tsx`
- **주요 Export 심볼**: `AddContractModalProps`, `AddContractModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ContractTaxInvoiceSection.tsx`, `src/app/erp/components/ForkliftOptionAttachPanel.tsx`, `src/app/erp/components/SearchSelectCombobox.tsx`, `src/app/erp/components/rental/rentalTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts`, `src/lib/rentalFeeUtils.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/RentalTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 귀속 사업자·고객사 연동·재고 제품 다중 선택·부착옵션·전자세금계산서 제원·계약서 파일 첨부를 지원하는 신규 임대계약 체결 모달(AddContractModal)을 제공한다.

#### 4.4.68 `src/app/erp/components/rental/RentalAssetModelModals.tsx`
- **규모 / 계층 / 메뉴ID**: 722줄 (31.6 KB) / `L4_UI_SUBMODULES` / `RENTAL` / 대칭·연관 쌍: `src/app/erp/components/RentalTab.tsx`
- **주요 Export 심볼**: `AcquireAssetModalProps`, `AcquireAssetModal`, `AddModelModalProps`, `AddModelModal`, `AddBillingModalProps`, `AddBillingModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ContractTaxInvoiceSection.tsx`, `src/app/erp/components/SearchSelectCombobox.tsx`, `src/lib/erpFormat.ts`, `src/lib/rentalFeeUtils.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/RentalTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 장비 구매 및 자산 일괄 취득 등록 모달(AcquireAssetModal), 임대 기종 모델·단가 등록 모달(AddModelModal), 과금기준·일할 정산 청구서 생성 모달(AddBillingModal)을 제공한다.

#### 4.4.69 `src/app/erp/components/rental/RentalEditContractModal.tsx`
- **규모 / 계층 / 메뉴ID**: 701줄 (36.6 KB) / `L4_UI_SUBMODULES` / `RENTAL` / 대칭·연관 쌍: `src/app/erp/components/RentalTab.tsx`
- **주요 Export 심볼**: `EditContractModalProps`, `EditContractModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ContractTaxInvoiceSection.tsx`, `src/app/erp/components/ForkliftOptionAttachPanel.tsx`, `src/app/erp/components/SearchSelectCombobox.tsx`, `src/app/erp/components/rental/rentalTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts`, `src/lib/rentalFeeUtils.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/RentalTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 체결된 임대계약의 계약조건·재고 제품 다중 선택·부착옵션·세금계산서 제원·계약서 파일 첨부 교체를 수행하는 임대계약 수정 모달(EditContractModal)을 제공한다.

#### 4.4.70 `src/app/erp/components/rental/RentalSubTabGrids.tsx`
- **규모 / 계층 / 메뉴ID**: 677줄 (34.2 KB) / `L4_UI_SUBMODULES` / `RENTAL` / 대칭·연관 쌍: `src/app/erp/components/RentalTab.tsx`
- **주요 Export 심볼**: `RentalSubTabKey`, `RentalDocViewerState`, `RentalSubTabGridsProps`, `RentalSubTabGrids`, `RentalDeprecModal`, `RentalDocViewerModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts`, `src/lib/hangulSearch.ts`, `src/lib/rentalFeeUtils.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/erp/components/RentalTab.tsx`, `src/app/erp/components/rental/useRentalTabController.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 임대 자산·계약·청구·모델 4대 서브탭 필터·정렬 그리드(RentalSubTabGrids), 대차대조 합계 검증 푸터, 감가상각 실행 모달 및 계약서 증빙 뷰어 모달을 제공한다.

#### 4.4.71 `src/app/erp/components/rental/rentalTypes.ts`
- **규모 / 계층 / 메뉴ID**: 6줄 (0.1 KB) / `L4_UI_SUBMODULES` / `RENTAL` / 대칭·연관 쌍: `src/app/erp/components/RentalTab.tsx`
- **주요 Export 심볼**: `RentalItemDraft`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 3`)**: `src/app/erp/components/rental/RentalAddContractModal.tsx`, `src/app/erp/components/rental/RentalEditContractModal.tsx`, `src/app/erp/components/rental/useRentalTabController.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 임대계약 등록·수정 시 재고 제품 선택 행의 제품 ID·수량·단가 입력 상태인 RentalItemDraft 인터페이스를 정의한다.

#### 4.4.72 `src/app/erp/components/rental/useRentalTabController.ts`
- **규모 / 계층 / 메뉴ID**: 1089줄 (44.4 KB) / `L4_UI_SUBMODULES` / `RENTAL` / 대칭·연관 쌍: `src/app/erp/components/RentalTab.tsx`
- **주요 Export 심볼**: `UseRentalTabControllerParams`, `toValidRentalItemsPayload`, `toTaxSpecPayloadFields`, `useRentalTabController`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ContractTaxInvoiceSection.tsx`, `src/app/erp/components/ForkliftOptionAttachPanel.tsx`, `src/app/erp/components/SearchSelectCombobox.tsx`, `src/app/erp/components/rental/RentalSubTabGrids.tsx`, `src/app/erp/components/rental/rentalTypes.ts`, `src/lib/erpContractTemplate.ts`, `src/lib/erpFormat.ts`, `src/lib/erpMasterDataBus.ts`, `src/lib/forkliftDomain.ts`, `src/lib/hangulSearch.ts`, `src/lib/partnerStatusClient.ts`, `src/lib/rentalFeeUtils.ts` · 호출 API `/api/erp/partners`, `/api/erp/rental/assets`, `/api/erp/rental/billings`, `/api/erp/rental/contracts`, `/api/erp/rental/depreciation`, `/api/erp/rental/products`, `/api/erp/tax-invoices`, `/api/erp/trade/products`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/RentalTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 임대계약·자산·모델·청구 데이터 조회, useMasterDataSync 캐시 동기화, 콤보박스 옵션 파생 및 계약·청구·감가상각 CRUD 핸들러 훅(useRentalTabController)을 제공한다.

#### 4.4.73 `src/app/erp/components/service/ProRataFormulaGuideBox.tsx`
- **규모 / 계층 / 메뉴ID**: 120줄 (4.8 KB) / `L4_UI_SUBMODULES` / `SERVICES` / 대칭·연관 쌍: `src/app/erp/components/ServiceTab.tsx`
- **주요 Export 심볼**: `ProRataFormulaGuideBoxProps`, `ProRataFormulaGuideBox`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/service/serviceTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/erpHrLaborDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 3`)**: `src/app/erp/components/service/ServiceAddContractModal.tsx`, `src/app/erp/components/service/ServiceBillingModal.tsx`, `src/app/erp/components/service/ServiceEditContractModal.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 투입인원 입퇴사 월 급여 209시간 주휴 및 일할계산 산식 기준 안내 박스를 렌더링하는 공용 컴포넌트(ProRataFormulaGuideBox)를 제공한다.

#### 4.4.74 `src/app/erp/components/service/ServiceAddContractModal.tsx`
- **규모 / 계층 / 메뉴ID**: 885줄 (46.1 KB) / `L4_UI_SUBMODULES` / `SERVICES` / 대칭·연관 쌍: `src/app/erp/components/ServiceTab.tsx`
- **주요 Export 심볼**: `AddContractModalProps`, `AddContractModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ContractTaxInvoiceSection.tsx`, `src/app/erp/components/SearchSelectCombobox.tsx`, `src/app/erp/components/service/ProRataFormulaGuideBox.tsx`, `src/app/erp/components/service/serviceTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/erpHrLaborDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/ServiceTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 귀속 사업자·거래처·투입 임직원 편성·초과근무 연동·세금계산서 제원·계약서 파일 첨부를 지원하는 신규 용역계약 등록 모달을 제공한다.

#### 4.4.75 `src/app/erp/components/service/ServiceBillingModal.tsx`
- **규모 / 계층 / 메뉴ID**: 334줄 (16 KB) / `L4_UI_SUBMODULES` / `SERVICES` / 대칭·연관 쌍: `src/app/erp/components/ServiceTab.tsx`
- **주요 Export 심볼**: `AddBillingModalProps`, `AddBillingModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ContractTaxInvoiceSection.tsx`, `src/app/erp/components/SearchSelectCombobox.tsx`, `src/app/erp/components/service/ProRataFormulaGuideBox.tsx`, `src/app/erp/components/service/serviceTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/erpHrLaborDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/ServiceTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 체결 용역계약 선택, 투입인원 입퇴사 일할계산·초과근무수당 합산 반영, 세금계산서 다중 품목 명세 연동을 포함하는 정기 용역료·기성금 청구 생성 모달을 제공한다.

#### 4.4.76 `src/app/erp/components/service/ServiceEditContractModal.tsx`
- **규모 / 계층 / 메뉴ID**: 854줄 (45.1 KB) / `L4_UI_SUBMODULES` / `SERVICES` / 대칭·연관 쌍: `src/app/erp/components/ServiceTab.tsx`
- **주요 Export 심볼**: `EditContractModalProps`, `EditContractModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ContractTaxInvoiceSection.tsx`, `src/app/erp/components/SearchSelectCombobox.tsx`, `src/app/erp/components/service/ProRataFormulaGuideBox.tsx`, `src/app/erp/components/service/serviceTypes.ts`, `src/lib/erpFormat.ts`, `src/lib/erpHrLaborDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/ServiceTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 체결된 용역계약의 계약금액·투입 임직원·일할기준·초과근무 반영·전자세금계산서 제원·계약서 첨부파일 교체를 수행하는 계약 수정 모달을 제공한다.

#### 4.4.77 `src/app/erp/components/service/ServiceLedgersAndDocModal.tsx`
- **규모 / 계층 / 메뉴ID**: 605줄 (29.1 KB) / `L4_UI_SUBMODULES` / `SERVICES` / 대칭·연관 쌍: `src/app/erp/components/ServiceTab.tsx`
- **주요 Export 심볼**: `ServiceDocViewerState`, `ServiceLedgersAndDocModalProps`, `ServiceLedgersAndDocModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/lib/erpFormat.ts`, `src/lib/hangulSearch.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/erp/components/ServiceTab.tsx`, `src/app/erp/components/service/useServiceTabController.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 용역계약 대장 테이블, 기간·계약·검색 필터 기반 월별 청구·수납 대장, 합계 검증 푸터 및 계약서 증빙 뷰어 모달을 렌더링한다.

#### 4.4.78 `src/app/erp/components/service/serviceTypes.ts`
- **규모 / 계층 / 메뉴ID**: 19줄 (0.9 KB) / `L4_UI_SUBMODULES` / `SERVICES` / 대칭·연관 쌍: `src/app/erp/components/ServiceTab.tsx`
- **주요 Export 심볼**: `AssignedServiceEmployee`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpHrLaborDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 5`)**: `src/app/erp/components/service/ProRataFormulaGuideBox.tsx`, `src/app/erp/components/service/ServiceAddContractModal.tsx`, `src/app/erp/components/service/ServiceBillingModal.tsx`, `src/app/erp/components/service/ServiceEditContractModal.tsx`, `src/app/erp/components/service/useServiceTabController.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 용역계약 투입 임직원의 사번·성명·입퇴사일·기본급·월 계약금액·일할계산 적용여부·비고를 표현하는 AssignedServiceEmployee 인터페이스를 정의한다.

#### 4.4.79 `src/app/erp/components/service/useServiceTabController.ts`
- **규모 / 계층 / 메뉴ID**: 1088줄 (43.2 KB) / `L4_UI_SUBMODULES` / `SERVICES` / 대칭·연관 쌍: `src/app/erp/components/ServiceTab.tsx`
- **주요 Export 심볼**: `OtBreakdownState`, `EMPTY_OT_BREAKDOWN`, `RETIRED_EMP_STATUSES`, `toTaxSpecPayload`, `UseServiceTabControllerParams`, `useServiceTabController`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ContractTaxInvoiceSection.tsx`, `src/app/erp/components/SearchSelectCombobox.tsx`, `src/app/erp/components/service/ServiceLedgersAndDocModal.tsx`, `src/app/erp/components/service/serviceTypes.ts`, `src/lib/erpContractTemplate.ts`, `src/lib/erpFormat.ts`, `src/lib/erpHrLaborDomain.ts`, `src/lib/hangulSearch.ts`, `src/lib/partnerStatusClient.ts` · 호출 API `/api/erp/employees`, `/api/erp/overtimes`, `/api/erp/partners`, `/api/erp/services/billings`, `/api/erp/services/contracts`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/ServiceTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 용역계약·청구·거래처·임직원 조회, 초과근무 집계·입퇴사 일할계산 및 계약·청구·증빙 뷰어 CRUD 핸들러 훅(useServiceTabController)을 제공한다.

#### 4.4.80 `src/app/erp/components/tax-invoice/TaxInvoiceIssueAndDetailModals.tsx`
- **규모 / 계층 / 메뉴ID**: 490줄 (24.7 KB) / `L4_UI_SUBMODULES` / `TAX` / 대칭·연관 쌍: `src/app/erp/components/TaxInvoiceTab.tsx`
- **주요 Export 심볼**: `IssueModalProps`, `IssueModal`, `DetailModalProps`, `DetailModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ContractTaxInvoiceSection.tsx`, `src/app/erp/components/SearchSelectCombobox.tsx`, `src/lib/businessEntities.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/TaxInvoiceTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 매출·매입 전자세금계산서 수동 발행·등록 모달(IssueModal)과 국세청 양식 테이블·팝빌 열기·출력·통장 대사 연결·삭제 버튼을 포함하는 상세조회 모달(DetailModal)을 제공한다.

#### 4.4.81 `src/app/erp/components/tax-invoice/TaxInvoiceReconcileModal.tsx`
- **규모 / 계층 / 메뉴ID**: 493줄 (28.2 KB) / `L4_UI_SUBMODULES` / `TAX` / 대칭·연관 쌍: `src/app/erp/components/TaxInvoiceTab.tsx`
- **주요 Export 심볼**: `ReconcileModalProps`, `ReconcileModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/lib/erpAccountSubjects.ts`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/TaxInvoiceTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 세금계산서와 통장 입출금 후보 내역 비교 대사, 복수 선택 일괄 계정과목 정리, 차액 종결 사유 선택 완납 종결, 부분수납 및 직접 정산액 입력 모달을 제공한다.

#### 4.4.82 `src/app/erp/components/tax-invoice/TaxKpiAndFilterBar.tsx`
- **규모 / 계층 / 메뉴ID**: 638줄 (28.7 KB) / `L4_UI_SUBMODULES` / `TAX` / 대칭·연관 쌍: `src/app/erp/components/TaxInvoiceTab.tsx`
- **주요 Export 심볼**: `TaxSubTab`, `SettlementFilter`, `TaxLedgerStats`, `UnpaidPartnerSummary`, `SelectedBillingSummary`, `PopbillLiveStatus`, `TaxKpiAndFilterBarProps`, `TaxKpiAndFilterBar`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/businessEntities.ts`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 3`)**: `src/app/erp/components/TaxInvoiceTab.tsx`, `src/app/erp/components/tax-invoice/TaxLedgerSubTab.tsx`, `src/app/erp/components/tax-invoice/useTaxInvoiceController.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 세금계산서 4대 서브탭 전환 바, 상단 실행 버튼군, 4대 KPI 카드, 거래처별 미결 요약 바, Z-패턴 필터 툴바 및 CSV 내보내기 기능을 제공한다.

#### 4.4.83 `src/app/erp/components/tax-invoice/TaxLedgerSubTab.tsx`
- **규모 / 계층 / 메뉴ID**: 412줄 (20.8 KB) / `L4_UI_SUBMODULES` / `TAX` / 대칭·연관 쌍: `src/app/erp/components/TaxInvoiceTab.tsx`
- **주요 Export 심볼**: `TaxLedgerSubTabProps`, `TaxLedgerSubTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/tax-invoice/TaxKpiAndFilterBar.tsx`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/TaxInvoiceTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 매출·매입 세금계산서 모바일 카드 대장, PC 고밀도 정렬 테이블, 통장 대사·발행·삭제 인라인 액션 및 우하단 대차대조 검증 푸터 바를 렌더링한다.

#### 4.4.84 `src/app/erp/components/tax-invoice/TaxUnissuedAndSyncSubTabs.tsx`
- **규모 / 계층 / 메뉴ID**: 439줄 (21.2 KB) / `L4_UI_SUBMODULES` / `TAX` / 대칭·연관 쌍: `src/app/erp/components/TaxInvoiceTab.tsx`
- **주요 Export 심볼**: `HometaxSyncLogItem`, `TaxUnissuedSubTabProps`, `TaxUnissuedSubTab`, `TaxHometaxSyncSubTabProps`, `TaxHometaxSyncSubTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/erp/components/TaxInvoiceTab.tsx`, `src/app/erp/components/tax-invoice/useTaxInvoiceController.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 미발행 청구 일괄 세금계산서 발행 테이블(TaxUnissuedSubTab)과 홈택스 RPA 수집 설정·실행·엑셀 업로드·동기화 로그(TaxHometaxSyncSubTab)를 제공한다.

#### 4.4.85 `src/app/erp/components/tax-invoice/useTaxInvoiceController.ts`
- **규모 / 계층 / 메뉴ID**: 1139줄 (44.4 KB) / `L4_UI_SUBMODULES` / `TAX` / 대칭·연관 쌍: `src/app/erp/components/TaxInvoiceTab.tsx`
- **주요 Export 심볼**: `UseTaxInvoiceControllerParams`, `computeTaxLedgerStats`, `useTaxInvoiceController`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ContractTaxInvoiceSection.tsx`, `src/app/erp/components/SearchSelectCombobox.tsx`, `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/tax-invoice/TaxKpiAndFilterBar.tsx`, `src/app/erp/components/tax-invoice/TaxUnissuedAndSyncSubTabs.tsx`, `src/lib/businessEntities.ts`, `src/lib/erpAccountSubjects.ts`, `src/lib/erpFormat.ts`, `src/lib/hangulSearch.ts`, `src/lib/partnerStatusClient.ts` · 호출 API `/api/erp/partners`, `/api/erp/tax-invoices`, `/api/erp/tax-invoices/hometax`, `/api/erp/tax-invoices/popbill`, `/api/erp/tax-invoices/reconcile`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/TaxInvoiceTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 세금계산서 탭의 조회·매출/매입 KPI·미결 요약 집계·팝빌 발행/전송·홈택스 수집/업로드·통장 대사·수동정산 상태와 API 핸들러를 제어하는 훅(useTaxInvoiceController)을 제공한다.

#### 4.4.86 `src/app/erp/components/trade/TradeInventoryAndProductsSubTabs.tsx`
- **규모 / 계층 / 메뉴ID**: 795줄 (35.1 KB) / `L4_UI_SUBMODULES` / `TRADE` / 대칭·연관 쌍: `src/app/erp/components/TradeTab.tsx`
- **주요 Export 심볼**: `TradeScopeFilterBarProps`, `TradeScopeFilterBar`, `TradeInventorySubTabProps`, `TradeInventorySubTab`, `TradeProductsSubTabProps`, `TradeProductsSubTab`, `TradeDocViewerModalProps`, `TradeDocViewerModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SearchSelectCombobox.tsx`, `src/app/erp/components/trade/tradeHelpers.ts`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts`, `src/lib/tradeInventoryDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/TradeTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 유통 스코프 필터바(TradeScopeFilterBar), 재고 요약·로트 테이블(TradeInventorySubTab), 상품 테이블(TradeProductsSubTab) 및 증빙 뷰어 모달(TradeDocViewerModal)을 제공한다.

#### 4.4.87 `src/app/erp/components/trade/TradeProductPurchaseModals.tsx`
- **규모 / 계층 / 메뉴ID**: 674줄 (32.2 KB) / `L4_UI_SUBMODULES` / `TRADE` / 대칭·연관 쌍: `src/app/erp/components/TradeTab.tsx`
- **주요 Export 심볼**: `ProductModalProps`, `ProductModal`, `PurchaseModalProps`, `PurchaseModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ForkliftSpecEditor.tsx`, `src/app/erp/components/SearchSelectCombobox.tsx`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/TradeTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 품목구분·제원·옵션단가·보증기준을 입력하는 상품 등록·수정 모달(ProductModal)과 단가/총액·부가세 모드 전환 및 정수단가 분할 미리보기를 제공하는 구매 입고 모달(PurchaseModal)을 제공한다.

#### 4.4.88 `src/app/erp/components/trade/TradeSaleBillingModals.tsx`
- **규모 / 계층 / 메뉴ID**: 972줄 (46.6 KB) / `L4_UI_SUBMODULES` / `TRADE` / 대칭·연관 쌍: `src/app/erp/components/TradeTab.tsx`
- **주요 Export 심볼**: `AddSaleModalProps`, `AddSaleModal`, `EditSaleModalProps`, `EditSaleModal`, `AddBillingModalProps`, `AddBillingModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ContractTaxInvoiceSection.tsx`, `src/app/erp/components/ForkliftOptionAttachPanel.tsx`, `src/app/erp/components/SearchSelectCombobox.tsx`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/TradeTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 귀속 사업자·판매유형·다중 제품·차대번호 보증·부대옵션·세금계산서 제원을 입력하는 판매 계약 등록·수정 모달(AddSaleModal, EditSaleModal)과 유통 청구 생성 모달(AddBillingModal)을 제공한다.

#### 4.4.89 `src/app/erp/components/trade/TradeSalesBillingSubTabs.tsx`
- **규모 / 계층 / 메뉴ID**: 547줄 (29.1 KB) / `L4_UI_SUBMODULES` / `TRADE` / 대칭·연관 쌍: `src/app/erp/components/TradeTab.tsx`
- **주요 Export 심볼**: `PurchasesSubTabProps`, `PurchasesSubTab`, `SalesSubTabProps`, `SalesSubTab`, `BillingsSubTabProps`, `BillingsSubTab`, `SettlementSubTabProps`, `SettlementSubTab`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/TradeTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 유통 메뉴의 구매 입고 내역 테이블(PurchasesSubTab), 판매 계약 관리·묶음 선택 테이블(SalesSubTab), 청구·계산서 발행 테이블(BillingsSubTab) 및 매출·마진 정산 서브탭(SettlementSubTab)을 제공한다.

#### 4.4.90 `src/app/erp/components/trade/tradeHelpers.ts`
- **규모 / 계층 / 메뉴ID**: 879줄 (30.3 KB) / `L4_UI_SUBMODULES` / `TRADE` / 대칭·연관 쌍: `src/app/erp/components/TradeTab.tsx`
- **주요 Export 심볼**: `TradeSubTabKey`, `TradeEntityFilter`, `TradeInventoryViewMode`, `TradeStockScopeFilter`, `TradeSaleCategory`, `TradeDocViewerState`, `TradeSaleItemDraft`, `TradePurchaseSplitRow`, `TradePurchaseSplitPreview`, `TradeInventorySummaryRow`, `TradeInventoryStats`, `TradeProductFilterMetadata` 외 27개
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/ContractTaxInvoiceSection.tsx`, `src/app/erp/components/ForkliftOptionAttachPanel.tsx`, `src/app/erp/components/SearchSelectCombobox.tsx`, `src/lib/erpContractTemplate.ts`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts`, `src/lib/hangulSearch.ts`, `src/lib/partnerStatusClient.ts`, `src/lib/tradeInventoryDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/erp/components/TradeTab.tsx`, `src/app/erp/components/trade/TradeInventoryAndProductsSubTabs.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 유통 재고 요약·정렬·통계 집계, 매입 정수단가 분할, 판매·청구·세금계산서 페이로드 빌더 및 재고 CSV 내보내기 순수 함수를 제공한다.

#### 4.4.91 `src/app/erp/components/warranty/WarrantyDossierAndAddModal.tsx`
- **규모 / 계층 / 메뉴ID**: 666줄 (33.4 KB) / `L4_UI_SUBMODULES` / `WARRANTY` / 대칭·연관 쌍: `src/app/erp/components/WarrantyManagementTab.tsx`
- **주요 Export 심볼**: `WarrantyClaimItem`, `WarrantyRecord`, `WarrantyEditFormState`, `WarrantyClaimFormState`, `WarrantyAddFormState`, `WarrantyDossierAndAddModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SearchSelectCombobox.tsx`, `src/lib/erpFormat.ts`, `src/lib/forkliftDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/WarrantyManagementTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 차대번호 보증 슬라이드오버 상세·AS 클레임 이력 관리 패널과 수동 보증 등록 모달(WarrantyDossierAndAddModal)을 지연 로딩 단위로 제공한다.

#### 4.4.92 `src/app/erp/components/work-improvement/WorkImprovementA4Studio.tsx`
- **규모 / 계층 / 메뉴ID**: 924줄 (43.1 KB) / `L4_UI_SUBMODULES` / `WORK_IMPROVEMENT` / 대칭·연관 쌍: `src/app/erp/components/WorkImprovementTab.tsx`
- **주요 Export 심볼**: `WorkImprovementA4Studio`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/work-improvement/workImprovementTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/WorkImprovementTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 업무개선 보고서 A4 양식 헤더·3단 결재란·개요·현황·개선방안·기대효과·예산·파일첨부·검토승인 의견 패널 및 사진 확대 모달을 렌더링한다.

#### 4.4.93 `src/app/erp/components/work-improvement/workImprovementTypes.ts`
- **규모 / 계층 / 메뉴ID**: 177줄 (4.8 KB) / `L4_UI_SUBMODULES` / `WORK_IMPROVEMENT` / 대칭·연관 쌍: `src/app/erp/components/WorkImprovementTab.tsx`
- **주요 Export 심볼**: `NumberedItemsMap`, `PhotoItem`, `AttachedFileItem`, `WorkImprovementReport`, `EmployeeOption`, `IMPROVE_TYPE_OPTIONS`, `getTodayIso`, `getTodayDot`, `formatShortDate`, `formatFileSize`, `createBlankReport`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpApprovalLine.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/erp/components/WorkImprovementTab.tsx`, `src/app/erp/components/work-improvement/WorkImprovementA4Studio.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 업무개선 보고서·번호항목맵·사진·첨부파일·임직원 옵션 인터페이스, 개선유형 상수, 날짜·용량 포맷터 및 결재선 연동 초기 보고서 생성기를 정의한다.

#### 4.4.94 `src/app/hr/components/desktop/DesktopRegulationRevisionEditor.tsx`
- **규모 / 계층 / 메뉴ID**: 720줄 (25 KB) / `L4_UI_SUBMODULES` / `HR_REGULATION` / 대칭·연관 쌍: `src/app/hr/components/shared/HrRegulationCompareTable.tsx`
- **주요 Export 심볼**: `DesktopRegulationRevisionEditorProps`, `DesktopRegulationRevisionEditor`, `default (DesktopRegulationRevisionEditor)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/shared/HrRegulationCompareTable.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrRegulationDomain.ts`, `src/lib/hrRegulationExcel.ts`, `src/lib/hrRegulationPdf.ts`, `src/lib/hrRegulationTypes.ts` · 호출 API `/api/hr/regulations`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/desktop/DesktopRegulationView.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: PC 규정 개정 편집 화면. 좌측 현행 조문과 우측 개정안을 나란히 배치하고 조·항 추가, 번호 변경, 삭제, 수정, 변경 행 배경색 표시, 초안 저장 및 개정 시행을 제공한다.

#### 4.4.95 `src/app/hr/components/mobile/HrMobileAppShell.tsx`
- **규모 / 계층 / 메뉴ID**: 432줄 (14.4 KB) / `L4_UI_SUBMODULES` / `HR_MOBILE_PWA` / 대칭·연관 쌍: `src/app/hr/page.tsx`
- **주요 Export 심볼**: `HrMobileAppShellProps`, `HrMobileAppShell`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/mobile/MobileBoardTab.tsx`, `src/app/hr/components/mobile/MobileDocsAndOrgTab.tsx`, `src/app/hr/components/mobile/MobilePunchTab.tsx`, `src/app/hr/components/mobile/MobileRecordsTab.tsx`, `src/app/hr/components/mobile/MobileRequestTab.tsx`, `src/lib/hrStandaloneTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 임직원 모바일 단말 PWA 앱 셸. 상단 사용자·PWA 설치·PC 전환 헤더와 하단 5탭(출퇴근·근태신청·근태기록·소통·내문서) 고정 내비게이션을 렌더링한다.

#### 4.4.96 `src/app/hr/components/mobile/MobileBoardTab.tsx`
- **규모 / 계층 / 메뉴ID**: 353줄 (13.2 KB) / `L4_UI_SUBMODULES` / `HR_MOBILE_PWA` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopNoticeBoardRoomView.tsx`
- **주요 Export 심볼**: `MobileBoardTabProps`, `MobileBoardTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/board`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/mobile/HrMobileAppShell.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 모바일 소통 탭. 독립 사내공지 열람 및 열람확인 기록 처리, 자유·부서 사내게시판 게시글 조회 및 신규 게시글 등록 기능을 제공한다.

#### 4.4.97 `src/app/hr/components/mobile/MobileDocsAndOrgTab.tsx`
- **규모 / 계층 / 메뉴ID**: 1376줄 (57.2 KB) / `L4_UI_SUBMODULES` / `HR_MOBILE_PWA` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopContractCertView.tsx`
- **주요 Export 심볼**: `MobileDocsAndOrgTabProps`, `MobileDocsAndOrgTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/mobile/MobileLocationManageSection.tsx`, `src/app/hr/components/mobile/MobileRegulationSection.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/hrWebAuthnClient.ts` · 호출 API `/api/hr/contracts`, `/api/hr/rooms`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/mobile/HrMobileAppShell.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 모바일 내문서·조직 탭. 근로계약서 캔버스 전자서명 제출, 월별 급여명세서 조회, 재직·경력증명서 발급·인쇄, 회의실 예약, 구성원 디렉토리 검색 및 관리자 근무지 설정 전환을 제공한다.

#### 4.4.98 `src/app/hr/components/mobile/MobileLocationManageSection.tsx`
- **규모 / 계층 / 메뉴ID**: 490줄 (15.4 KB) / `L4_UI_SUBMODULES` / `HR_MOBILE_PWA` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopScheduleLocationView.tsx`
- **주요 Export 심볼**: `MobileLocationManageSectionProps`, `MobileLocationManageSection`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/shared/HrLocationMap.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/schedules`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/mobile/MobileDocsAndOrgTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 모바일 근무지 등록·편집 섹션. 모바일 단말 GPS 좌표 반영, 대화형 지도 중심점 지정, 주소 좌표검색, 허용반경·WiFi SSID 및 와일드카드(*) 공인IP 대역 저장을 제공한다.

#### 4.4.99 `src/app/hr/components/mobile/MobilePunchTab.tsx`
- **규모 / 계층 / 메뉴ID**: 586줄 (22.3 KB) / `L4_UI_SUBMODULES` / `HR_MOBILE_PWA` / 대칭·연관 쌍: `src/app/api/hr/attendance/route.ts`
- **주요 Export 심볼**: `MobilePunchTabProps`, `MobilePunchTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/shared/HrLocationMap.tsx`, `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/hrWebAuthnClient.ts` · 호출 API `/api/hr/attendance`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/mobile/HrMobileAppShell.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 모바일 출퇴근 탭. GPS 반경 및 사내 공인IP 검증 상태 표시, 범위 외 사유 및 조퇴 사유 입력, 출근·조퇴·퇴근 등록 및 당일 기록 요약을 제공한다.

#### 4.4.100 `src/app/hr/components/mobile/MobileRecordsTab.tsx`
- **규모 / 계층 / 메뉴ID**: 395줄 (14.2 KB) / `L4_UI_SUBMODULES` / `HR_MOBILE_PWA` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`
- **주요 Export 심볼**: `MobileRecordsTabProps`, `MobileRecordsTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/mobile/HrMobileAppShell.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 모바일 근태기록 탭. 조회연월 선택, 주 52시간 누적 근로 게이지, 월간 근태 달력 및 일자별 출근·조퇴·퇴근 시각·근로시간·인증상태 원장 조회를 제공한다.

#### 4.4.101 `src/app/hr/components/mobile/MobileRegulationSection.tsx`
- **규모 / 계층 / 메뉴ID**: 272줄 (9.2 KB) / `L4_UI_SUBMODULES` / `HR_REGULATION` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopRegulationView.tsx`
- **주요 Export 심볼**: `MobileRegulationSection`, `default (MobileRegulationSection)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrRegulationDomain.ts`, `src/lib/hrRegulationTypes.ts` · 호출 API `/api/hr/regulations`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/mobile/MobileDocsAndOrgTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 모바일 규정 조회 섹션. 규정 선택, 장·조 접기·펼치기 조회 및 전 규정 키워드 검색 결과 표시를 제공한다.

#### 4.4.102 `src/app/hr/components/mobile/MobileRequestTab.tsx`
- **규모 / 계층 / 메뉴ID**: 1245줄 (48.3 KB) / `L4_UI_SUBMODULES` / `HR_MOBILE_PWA` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopApprovalInboxView.tsx`
- **주요 Export 심볼**: `MobileRequestTabProps`, `MobileRequestTab`
- **정방향 의존 (`Out`)**: 내부 import `src/app/hr/components/shared/HrSharedUi.tsx`, `src/lib/hrClientApi.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API `/api/hr/approval-lines`, `/api/hr/leave-promotions`, `/api/hr/requests`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/mobile/HrMobileAppShell.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 모바일 근태신청 탭. 부여·사용·잔여연차 요약 표시, 연차·반차·조퇴·외근·재택·초과근무·일반기안 상신 및 승인·대기·반려 상태 조회와 취소·결재 처리를 제공한다.

#### 4.4.103 `src/app/scm/components/hq/HqApprovalModals.tsx`
- **규모 / 계층 / 메뉴ID**: 633줄 (21.3 KB) / `L4_UI_SUBMODULES` / `SCM_HQ_APPROVAL` / 대칭·연관 쌍: `src/app/scm/components/hq/HqDashboardAndApproval.tsx`
- **주요 Export 심볼**: `hqPortalBadgeInfo`, `AltVendorCandidate`, `HqBatchRejectModal`, `HqPoPrintPreviewModal`, `HqProxyAckModal`, `HqCancelPoModal`, `HqReorderAltVendorModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/lib/scmClientApi.ts`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/scm/components/hq/HqDashboardAndApproval.tsx`, `src/app/scm/components/hq/HqDashboardPanel.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 본사 발주 승인 보조 모달 모음. 다건 일괄 반려(개별 제외 지원), 정식 발주서 인쇄 미리보기, 본사 발주 취소 및 납품불가 건 후순위 대체업체 단가 비교 재발주 모달을 제공한다.

#### 4.4.104 `src/app/scm/components/hq/HqDashboardPanel.tsx`
- **규모 / 계층 / 메뉴ID**: 510줄 (19.4 KB) / `L4_UI_SUBMODULES` / `SCM_HQ_DASHBOARD` / 대칭·연관 쌍: `src/app/scm/components/hq/HqDashboardAndApproval.tsx`
- **주요 Export 심볼**: `HqDashboardStats`, `default (HqDashboardPanel)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/scm/components/hq/HqApprovalModals.tsx`, `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/lib/scmClientApi.ts`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/scm/components/hq/HqDashboardAndApproval.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 본사 구매 대시보드 패널(B-01). 납품불가 최상단 고정 경보, 24시간 경과 지연 집계 카드, 당월 발주금액·확정금액 요약 및 조치 대상 목록을 렌더링한다.

#### 4.4.105 `src/app/scm/components/hq/HqRankAndMasterPanels.tsx`
- **규모 / 계층 / 메뉴ID**: 1367줄 (50.6 KB) / `L4_UI_SUBMODULES` / `SCM_HQ_PRICE_MASTER` / 대칭·연관 쌍: `src/app/scm/components/hq/HqPriceRankMaster.tsx`
- **주요 Export 심볼**: `default (HqRankAndMasterPanels)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/scm/components/hq/HqDashboardAndApproval.tsx`, `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/lib/scmClientApi.ts`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/scm/components/hq/HqPriceRankMaster.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 본사 공급업체 순위 관리(B-05 1~3순위 변경·2·3순위 활성 토글·이력 조회) 및 기준정보 관리(B-07 원료·정규화 품목·공급업체 포털유형 CRUD) 패널을 제공한다.

#### 4.4.106 `src/app/scm/components/hq/HqSettlementPanel.tsx`
- **규모 / 계층 / 메뉴ID**: 1384줄 (52.1 KB) / `L4_UI_SUBMODULES` / `SCM_HQ_SETTLEMENT` / 대칭·연관 쌍: `src/app/scm/components/hq/HqTaxReconcileModals.tsx`
- **주요 Export 심볼**: `default (HqSettlementPanel)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/scm/components/hq/HqDashboardAndApproval.tsx`, `src/app/scm/components/hq/HqTaxReconcileModals.tsx`, `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/lib/scmClientApi.ts`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/scm/components/hq/HqInboundAndSettlement.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 본사 마감·정산 패널(B-06). 일·주·월·분기·연 단위 및 업체·품목·브랜드별 공급가·부가세·총액 아코디언 집계, 2시트 엑셀 다운로드, 매입 세금계산서 1:1 대사, 월 마감 잠금 및 지급요청 확정을 수행한다.

#### 4.4.107 `src/app/scm/components/hq/HqTaxReconcileModals.tsx`
- **규모 / 계층 / 메뉴ID**: 273줄 (8.5 KB) / `L4_UI_SUBMODULES` / `SCM_HQ_SETTLEMENT` / 대칭·연관 쌍: `src/app/scm/components/hq/HqSettlementPanel.tsx`
- **주요 Export 심볼**: `HqTaxInvoiceUpsertModal`, `HqTaxDiffApproveModal`
- **정방향 의존 (`Out`)**: 내부 import `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/lib/scmClientApi.ts`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/scm/components/hq/HqSettlementPanel.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 매입 전자세금계산서·면세계산서 수취 등록 및 대사 차액 소명 승인 모달을 제공하는 하위 컴포넌트

#### 4.4.108 `src/app/scm/components/orderer/OrdererInboundHistView.tsx`
- **규모 / 계층 / 메뉴ID**: 560줄 (19.5 KB) / `L4_UI_SUBMODULES` / `SCM_ORDERER_INBOUND_HIST` / 대칭·연관 쌍: `src/app/scm/components/hq/HqInboundAndSettlement.tsx`
- **주요 Export 심볼**: `OrdererInboundHistProps`, `default (OrdererInboundHistView)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/lib/hangulSearch.ts`, `src/lib/scmClientApi.ts`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/scm/components/orderer/OrdererWorkspace.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 발주자 입고 내역 화면(A-06). 소속 조직 입고·반품차감 이력 조회, 거래명세서 열람, 본사 확인 전 입고수량 정정 및 엑셀 내보내기를 제공한다.

#### 4.4.109 `src/app/scm/components/orderer/OrdererInboundView.tsx`
- **규모 / 계층 / 메뉴ID**: 1069줄 (39.1 KB) / `L4_UI_SUBMODULES` / `SCM_ORDERER_INBOUND` / 대칭·연관 쌍: `src/app/api/scm/ocr/route.ts`
- **주요 Export 심볼**: `OrdererInboundProcProps`, `OrdererInboundProcSection`
- **정방향 의존 (`Out`)**: 내부 import `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/lib/hangulSearch.ts`, `src/lib/scmClientApi.ts`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/scm/components/orderer/OrdererWorkspace.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 입고 확인 처리 화면(A-05). 회차별 분할입고 수량 입력, 초과입고 차단, 거래명세서 필수 첨부, 거래명세서 OCR 판독 대조 및 수량 반영, 잔량 마감 처리를 수행한다.

#### 4.4.110 `src/app/scm/components/orderer/OrdererListView.tsx`
- **규모 / 계층 / 메뉴ID**: 953줄 (42 KB) / `L4_UI_SUBMODULES` / `SCM_ORDERER_LIST` / 대칭·연관 쌍: `src/app/scm/components/hq/HqDashboardAndApproval.tsx`
- **주요 Export 심볼**: `OrderListStatusFilter`, `default (OrdererListView)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/lib/hangulSearch.ts`, `src/lib/scmClientApi.ts`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/scm/components/orderer/OrdererWorkspace.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 발주 현황 및 단일 행 아코디언 상세 화면(A-03). 소속 조직 공동 조회, 4단계 진행 스텝, 발주 대 순입고 비교 그리드, 처리 이력 조회 및 작성자 본인 전용 수정·취소 제어를 제공한다.

#### 4.4.111 `src/app/scm/components/orderer/OrdererNewOrderView.tsx`
- **규모 / 계층 / 메뉴ID**: 1096줄 (39.8 KB) / `L4_UI_SUBMODULES` / `SCM_ORDERER_NEW` / 대칭·연관 쌍: `src/app/scm/components/hq/HqRankAndMasterPanels.tsx`
- **주요 Export 심볼**: `CartEntry`, `OrdererNewOrderViewProps`, `default (OrdererNewOrderView)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/lib/hangulSearch.ts`, `src/lib/scmClientApi.ts`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/scm/components/orderer/OrdererWorkspace.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 발주 등록 화면(A-02). 임시저장 배너, 원료·별칭·초성 검색, 활성 1~3순위 업체 선택, 과다수량·배송요일·최소발주금액 경고 배지, 업체별 장바구니 자동 분리 채번 및 지난 발주 불러오기를 제공한다.

### 4.5 `L5_STATIC_DATA` — 회계기준 정적 데이터 계층 (6개)

대상 범위: src/app/erp/data/*

#### 4.5.1 `src/app/erp/data/accountSubjectStandardsBsEntries.ts`
- **규모 / 계층 / 메뉴ID**: 503줄 (34.3 KB) / `L5_STATIC_DATA` / `FINANCIAL_REPORT` / 대칭·연관 쌍: `src/app/erp/data/accountSubjectStandardsMap.ts`
- **주요 Export 심볼**: `AccountSubjectStandardInfo`, `BS_ACCOUNT_SUBJECT_STANDARDS`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/erp/data/accountSubjectStandardsMap.ts`, `src/app/erp/data/accountSubjectStandardsPlCfEntries.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: AccountSubjectStandardInfo 인터페이스와 대차대조표 자산·부채·자본·세무대리 항목 30종에 대한 중소기업회계기준 매핑 상수(BS_ACCOUNT_SUBJECT_STANDARDS)를 정의한다.

#### 4.5.2 `src/app/erp/data/accountSubjectStandardsMap.ts`
- **규모 / 계층 / 메뉴ID**: 155줄 (8.2 KB) / `L5_STATIC_DATA` / `FINANCIAL_REPORT` / 대칭·연관 쌍: `src/app/erp/components/FinancialReportTab.tsx`
- **주요 Export 심볼**: `AccountSubjectStandardInfo`, `SMEAccountingAuditItem`, `SME_ACCOUNTING_COMPLIANCE_SUMMARY`, `ACCOUNT_SUBJECT_STANDARDS_MAP`, `resolveAccountSubjectStandard`, `fetchLinkedArticlesAndCommentaries`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/data/accountSubjectStandardsBsEntries.ts`, `src/app/erp/data/accountSubjectStandardsPlCfEntries.ts`, `src/app/erp/data/accountingStandardsMeta.ts` · 호출 API `/api/erp/accounting-standards`
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/erp/components/FinancialReportTab.tsx`, `src/app/erp/components/financial-report/AccountingStandardModals.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: BS·PL·CF 분할 매핑을 통합한 ACCOUNT_SUBJECT_STANDARDS_MAP(68종), 6대 영역 부합성 요약 및 /api/erp/accounting-standards 조문·해설 조회 함수를 정의한다.

#### 4.5.3 `src/app/erp/data/accountSubjectStandardsPlCfEntries.ts`
- **규모 / 계층 / 메뉴ID**: 644줄 (48.2 KB) / `L5_STATIC_DATA` / `FINANCIAL_REPORT` / 대칭·연관 쌍: `src/app/erp/data/accountSubjectStandardsMap.ts`
- **주요 Export 심볼**: `PL_CF_ACCOUNT_SUBJECT_STANDARDS`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/data/accountSubjectStandardsBsEntries.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/data/accountSubjectStandardsMap.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 손익계산서(매출·매출원가·급여·판관비)·현금흐름표·감가상각명세·대분류 요약 38종의 중소기업회계기준 매핑 상수(PL_CF_ACCOUNT_SUBJECT_STANDARDS)를 정의한다.

#### 4.5.4 `src/app/erp/data/accountingStandardsMeta.ts`
- **규모 / 계층 / 메뉴ID**: 91줄 (3.5 KB) / `L5_STATIC_DATA` / `ACCOUNTING_STANDARD` / 대칭·연관 쌍: `src/app/erp/components/AccountingStandardsTab.tsx`
- **주요 Export 심볼**: `StandardArticle`, `CommentaryCase`, `CommentaryReference`, `CommentarySection`, `ACCOUNTING_STANDARDS_META`, `STANDARD_CHAPTERS`, `COMMENTARY_CHAPTERS`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 4`)**: `src/app/erp/components/AccountingStandardsTab.tsx`, `src/app/erp/components/FinancialReportTab.tsx`, `src/app/erp/components/financial-report/AccountingStandardModals.tsx`, `src/app/erp/data/accountSubjectStandardsMap.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 중소기업회계기준 및 해설서 타입(StandardArticle, CommentarySection), 고시 메타 상수(ACCOUNTING_STANDARDS_META) 및 장 목록 상수를 정의한다.

#### 4.5.5 `src/app/erp/data/generalAccountingStandardsTypes.ts`
- **규모 / 계층 / 메뉴ID**: 34줄 (0.6 KB) / `L5_STATIC_DATA` / `GENERAL_ACCOUNTING_STANDARD` / 대칭·연관 쌍: `src/app/erp/components/GeneralAccountingStandardsTab.tsx`
- **주요 Export 심볼**: `GeneralStandardArticle`, `GeneralGuidanceSection`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/GeneralAccountingStandardsTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 일반기업회계기준 본문 조문 인터페이스(GeneralStandardArticle)와 실무지침·결론도출근거 섹션 인터페이스(GeneralGuidanceSection)를 정의한다.

#### 4.5.6 `src/app/erp/data/workRulesStandardData.ts`
- **규모 / 계층 / 메뉴ID**: 743줄 (45.3 KB) / `L5_STATIC_DATA` / `WORK_RULES` / 대칭·연관 쌍: `src/app/erp/components/WorkRulesTab.tsx`
- **주요 Export 심볼**: `WorkRuleArticle`, `WorkRuleChapter`, `MOEL_STANDARD_WORK_RULES`, `WORK_RULES_REVISION_DATE`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/WorkRulesTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 고용노동부 표준취업규칙 17장 전문 상수(MOEL_STANDARD_WORK_RULES), 개정일자(WORK_RULES_REVISION_DATE) 및 조문·장 인터페이스(WorkRuleArticle, WorkRuleChapter)를 정의한다.

### 4.6 `L6_API_ROUTES` — 백엔드 API 라우트 및 집계 엔진 계층 (101개)

대상 범위: src/app/api/erp/**

#### 4.6.1 `src/app/api/erp/accounting-standards/generalStandardsData.json`
- **규모 / 계층 / 메뉴ID**: 1줄 (2162.2 KB) / `L6_API_ROUTES` / `GENERAL_ACCOUNTING_STANDARD` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/api/erp/accounting-standards/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `LARGE_STATIC_DATA`
- **핵심 기능 명세**: 일반기업회계기준 개념체계, 제1~33장 조문 본문, 실무지침 ID, 검색 키워드, 원문 PDF 경로를 수록한 정적 JSON 데이터셋

#### 4.6.2 `src/app/api/erp/accounting-standards/route.ts`
- **규모 / 계층 / 메뉴ID**: 38줄 (1.1 KB) / `L6_API_ROUTES` / `ACCOUNTING_STANDARD` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `GET`
- **정방향 의존 (`Out`)**: 내부 import `src/app/api/erp/accounting-standards/generalStandardsData.json`, `src/app/api/erp/accounting-standards/smeStandardsData.json` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: GET 요청에서 kind(sme/general) 분기에 따라 중소·일반기업회계기준 JSON을 동적 로드하고 캐싱 응답 반환

#### 4.6.3 `src/app/api/erp/accounting-standards/smeStandardsData.json`
- **규모 / 계층 / 메뉴ID**: 1줄 (189.8 KB) / `L6_API_ROUTES` / `ACCOUNTING_STANDARD` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/api/erp/accounting-standards/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `LARGE_STATIC_DATA`
- **핵심 기능 명세**: 중소기업회계기준 메타정보, 기준·해설 장목록, 제1조~부칙·별지서식 조문 데이터를 수록한 정적 JSON 데이터셋

#### 4.6.4 `src/app/api/erp/approvals/route.ts`
- **규모 / 계층 / 메뉴ID**: 524줄 (18.8 KB) / `L6_API_ROUTES` / `APPROVAL_INBOX` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PATCH`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpApprovalLine.ts`, `src/lib/erpApprovalServer.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_approval_requests`, `erp_approval_rules`, `erp_approval_steps`, `erp_employees`, `erp_leave_requests`, `erp_overtimes`, `erp_payroll_records`, `erp_work_improvements` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PATCH로 PostgreSQL 기반 전자결재 상신·부서장 전결 배정·승인반려 및 연차·OT·급여·업무개선 상태 연동

#### 4.6.5 `src/app/api/erp/approvals/rules/route.ts`
- **규모 / 계층 / 메뉴ID**: 87줄 (3.1 KB) / `L6_API_ROUTES` / `APPROVAL_RULES` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `PUT`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpSchemaCache.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_approval_rules` · 시그널 없음
- **핵심 기능 명세**: GET·PUT으로 Supabase erp_approval_rules 결재선 단계·전결티어·합의규칙 조회 및 Tier 4 상한 보정 갱신

#### 4.6.6 `src/app/api/erp/assets/depreciation/route.ts`
- **규모 / 계층 / 메뉴ID**: 343줄 (12.3 KB) / `L6_API_ROUTES` / `ASSET` / 대칭·연관 쌍: `src/lib/erpDepreciationSync.ts`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpDepreciation.ts`, `src/lib/erpDepreciationSync.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_asset_depreciation_logs`, `erp_rental_assets`, `erp_rental_products`, `erp_tax_invoices` · 시그널 없음
- **핵심 기능 명세**: GET·POST로 PostgreSQL 자산 감가상각 롤포워드·모델별 매출·처분손실 집계 및 erpDepreciationSync UNNEST 배치 원장 동기화 실행

#### 4.6.7 `src/app/api/erp/assets/logs/route.ts`
- **규모 / 계층 / 메뉴ID**: 83줄 (2.6 KB) / `L6_API_ROUTES` / `ASSET` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_asset_inout_logs` · 시그널 없음
- **핵심 기능 명세**: GET·POST로 PostgreSQL erp_asset_inout_logs 기반 자산별 입출고·정비·대차 생애주기 이력 조회 및 등록

#### 4.6.8 `src/app/api/erp/assets/route.ts`
- **규모 / 계층 / 메뉴ID**: 789줄 (31.3 KB) / `L6_API_ROUTES` / `ASSET` / 대칭·연관 쌍: `src/lib/forkliftWarrantyService.ts`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PUT`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpDepreciation.ts`, `src/lib/forkliftDomain.ts`, `src/lib/forkliftSchemaInit.ts`, `src/lib/forkliftWarrantyService.ts`, `src/lib/rentalFeeUtils.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_asset_inout_logs`, `erp_forklift_warranties`, `erp_rental_assets`, `erp_rental_products` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PUT·DELETE로 PostgreSQL 자산 대장 CRUD, DR 채번, 정액법 감가상각 및 forkliftWarrantyService 배치 보증카드·이력 동기화 처리

#### 4.6.9 `src/app/api/erp/auth/change-password/route.ts`
- **규모 / 계층 / 메뉴ID**: 91줄 (3 KB) / `L6_API_ROUTES` / `AUTH` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpSecurityAudit.ts`, `src/lib/piiCrypto.ts`, `src/lib/supabaseErp.ts` · 호출 API `/api/erp/auth/change-password:`
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_employees` · 시그널 없음
- **핵심 기능 명세**: POST로 세션·관리자 권한 검증 후 PostgreSQL 사원 비밀번호 scrypt 해시 갱신 및 PASSWORD_CHANGE 감사로그 기록

#### 4.6.10 `src/app/api/erp/auth/login/route.ts`
- **규모 / 계층 / 메뉴ID**: 182줄 (5.9 KB) / `L6_API_ROUTES` / `AUTH` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpSecurityAudit.ts`, `src/lib/erpSessionToken.ts`, `src/lib/piiCrypto.ts`, `src/lib/supabaseErp.ts` · 호출 API `/api/erp/auth/login`
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_employees` · 시그널 없음
- **핵심 기능 명세**: POST로 PostgreSQL 사원 인증, 로그인 제한, 퇴사자 차단, scrypt 해시 업그레이드, HttpOnly 세션 쿠키 발급

#### 4.6.11 `src/app/api/erp/auth/logout/route.ts`
- **규모 / 계층 / 메뉴ID**: 35줄 (1.1 KB) / `L6_API_ROUTES` / `AUTH` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpSecurityAudit.ts` · 호출 API `/api/erp/auth/logout`
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: POST로 현재 세션 검증 후 PostgreSQL LOGOUT 보안 감사로그 기록 및 세션 쿠키 삭제 헤더 반환

#### 4.6.12 `src/app/api/erp/auth/session/route.ts`
- **규모 / 계층 / 메뉴ID**: 88줄 (3.2 KB) / `L6_API_ROUTES` / `AUTH` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpSecurityAudit.ts`, `src/lib/erpSessionToken.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_employees` · 시그널 없음
- **핵심 기능 명세**: GET으로 세션 토큰 및 PostgreSQL 재직상태 검증, 사용자 정보 반환, 슬라이딩 세션 쿠키 갱신 처리

#### 4.6.13 `src/app/api/erp/bank-matching/route.ts`
- **규모 / 계층 / 메뉴ID**: 961줄 (34.8 KB) / `L6_API_ROUTES` / `BANK_MATCHING` / 대칭·연관 쌍: `src/lib/erpBankReconcileService.ts`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PATCH`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpBankClosing.ts`, `src/lib/erpBankReconcileService.ts`, `src/lib/erpRbacGuard.ts`, `src/lib/ibkBankParser.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_bank_transactions`, `erp_tax_invoices` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PATCH·DELETE로 RBAC 검증, 통장 거래 조회·업로드, ANY/applyBatchInvoiceSettlementUpdatesTx 배치 대사·대사취소 및 계좌마감 동기화를 수행

#### 4.6.14 `src/app/api/erp/cloud-shares/files/route.ts`
- **규모 / 계층 / 메뉴ID**: 183줄 (6.6 KB) / `L6_API_ROUTES` / `CLOUD_SHARE` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `POST`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/r2ErpVault.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_share_files`, `erp_share_folders` · 시그널 없음
- **핵심 기능 명세**: POST·DELETE로 Cloudflare R2 Presigned URL 발급·파일 업로드 및 PostgreSQL erp_share_files 메타 관리

#### 4.6.15 `src/app/api/erp/cloud-shares/route.ts`
- **규모 / 계층 / 메뉴ID**: 260줄 (8.8 KB) / `L6_API_ROUTES` / `CLOUD_SHARE` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PATCH`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpSchemaCache.ts`, `src/lib/r2ErpVault.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_share_files`, `erp_share_folders` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PATCH·DELETE로 PostgreSQL 공유폴더 SHA-256 잠금·용량 집계 및 Cloudflare R2 파일 일괄 삭제

#### 4.6.16 `src/app/api/erp/consumables/route.ts`
- **규모 / 계층 / 메뉴ID**: 27줄 (0.7 KB) / `L6_API_ROUTES` / `SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/db.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `consumable_items` · 시그널 없음
- **핵심 기능 명세**: GET으로 @/lib/db SQL 기반 consumable_items 소모품 품목코드·재고·안전재고·단가 목록 조회 처리

#### 4.6.17 `src/app/api/erp/corporate-docs/route.ts`
- **규모 / 계층 / 메뉴ID**: 516줄 (18.4 KB) / `L6_API_ROUTES` / `CORPORATE_DOCS` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PATCH`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpSchemaCache.ts`, `src/lib/r2ErpVault.ts`, `src/lib/supabaseErp.ts` · 호출 API `/api/erp/vault`
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_corporate_document_versions`, `erp_corporate_documents` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PATCH·DELETE로 Cloudflare R2 파일 업로드·삭제 및 PostgreSQL 법인문서·버전 순번 관리

#### 4.6.18 `src/app/api/erp/departments/route.ts`
- **규모 / 계층 / 메뉴ID**: 187줄 (6.9 KB) / `L6_API_ROUTES` / `ORG` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PUT`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_departments`, `erp_employees` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PUT·DELETE로 Supabase erp_departments 부서 계층·기능태그·인원수 조회 및 사원 부서명 동기화

#### 4.6.19 `src/app/api/erp/employees/reset-leave/route.ts`
- **규모 / 계층 / 메뉴ID**: 112줄 (3.9 KB) / `L6_API_ROUTES` / `LEAVE_MANAGE` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpHrLaborDomain.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_annual_leave_resets`, `erp_audit_logs`, `erp_departments`, `erp_employees` · 시그널 없음
- **핵심 기능 명세**: POST로 PostgreSQL 재직 사원 입사일 기준 연차 재계산, UNNEST 일괄 잔여연차 갱신, 초기화·감사 로그 기록 처리

#### 4.6.20 `src/app/api/erp/employees/route.ts`
- **규모 / 계층 / 메뉴ID**: 554줄 (23 KB) / `L6_API_ROUTES` / `ORG` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PUT`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpEmployeeSchema.ts`, `src/lib/erpHrLaborDomain.ts`, `src/lib/erpSecurityAudit.ts`, `src/lib/piiCrypto.ts`, `src/lib/supabaseErp.ts` · 호출 API `/api/erp/employees`
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_departments`, `erp_employees`, `erp_leave_requests`, `erp_role_permissions` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PUT으로 PostgreSQL 사원 마스터 CRUD, 비례연차 계산, scrypt·AES 암호화 및 PII 감사로그 기록

#### 4.6.21 `src/app/api/erp/employment-contracts/ocr/route.ts`
- **규모 / 계층 / 메뉴ID**: 232줄 (9.9 KB) / `L6_API_ROUTES` / `EMPLOYMENT_CONTRACT` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `maxDuration`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpOcrEngine.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: POST로 erpOcrEngine PDF CMap 텍스트 추출·Groq JSON 파싱·정규식 기반 근로계약서·보안서약서 항목 판독

#### 4.6.22 `src/app/api/erp/employment-contracts/route.ts`
- **규모 / 계층 / 메뉴ID**: 811줄 (29.6 KB) / `L6_API_ROUTES` / `EMPLOYMENT_CONTRACT` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PUT`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpHrLaborDomain.ts`, `src/lib/erpRbacGuard.ts`, `src/lib/erpSchemaCache.ts`, `src/lib/piiCrypto.ts`, `src/lib/r2ErpVault.ts`, `src/lib/supabaseErp.ts` · 호출 API `/api/erp/vault`
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_employees`, `erp_employment_contracts` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PUT·DELETE로 RBAC 기반 근로계약서 CRUD, R2 업로드, 주민번호 복호화, 사원 마스터 동기화

#### 4.6.23 `src/app/api/erp/expenses/route.ts`
- **규모 / 계층 / 메뉴ID**: 585줄 (21.3 KB) / `L6_API_ROUTES` / `EXPENSE_RECEIPT` / 대칭·연관 쌍: `src/lib/erpExpenseSchema.ts`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PATCH`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpExpenseSchema.ts`, `src/lib/erpOcrEngine.ts`, `src/lib/erpRbacGuard.ts`, `src/lib/r2ErpVault.ts`, `src/lib/supabaseErp.ts` · 호출 API `/api/erp/vault`
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_employees`, `erp_expense_receipts`, `erp_payroll_records` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PATCH·DELETE로 R2 영수증 업로드, erpOcrEngine Vision OCR 판독, 경비 결재 및 급여정산 연동

#### 4.6.24 `src/app/api/erp/financial-report/financialReportEngine.ts`
- **규모 / 계층 / 메뉴ID**: 451줄 (18.4 KB) / `L6_API_ROUTES` / `FINANCIAL_REPORT` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `FinancialDetailItem`, `isCapitalizedAssetPurchaseInvoice`, `getPartialCapitalizedInvoiceSupply`, `isCapitalizedBankCardTx`, `classifyTaxPaymentSubAccount`, `parseTaxPayDate`, `parseTaxPayNum`, `ParsedTaxPaymentRow`, `parseHometaxTaxPaymentRows`, `classifyPurchaseInvoiceSubAccount`, `classifyBankTxAccount`, `isVatInclusiveBankExpense`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/businessEntities.ts`, `src/lib/erpAccountSubjects.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/api/erp/financial-report/financialStatementsBuilder.ts`, `src/app/api/erp/financial-report/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 매입세금계산서·통장거래 계정과목 분류, 자산화 판별, 홈택스 납부세액 파싱을 수행하는 재무제표 계산 엔진 TS 모듈

#### 4.6.25 `src/app/api/erp/financial-report/financialStatementsBuilder.ts`
- **규모 / 계층 / 메뉴ID**: 1067줄 (41.6 KB) / `L6_API_ROUTES` / `FINANCIAL_REPORT` / 대칭·연관 쌍: `src/app/api/erp/financial-report/route.ts`
- **주요 Export 심볼**: `FinancialRemarkRow`, `FinancialTaxItems`, `FinancialTaxInvoiceRow`, `FinancialBankTxRow`, `FinancialTaxPaymentRow`, `BuildFinancialReportInput`, `FinancialReportPayload`, `buildFinancialReportPayload`
- **정방향 의존 (`Out`)**: 내부 import `src/app/api/erp/financial-report/financialReportEngine.ts`, `src/app/erp/components/financial-report/financialReportTypes.ts`, `src/lib/businessEntities.ts`, `src/lib/erpDepreciation.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/api/erp/financial-report/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_bank_transactions`, `erp_financial_remarks`, `erp_tax_invoices`, `erp_tax_payments` · 시그널 없음
- **핵심 기능 명세**: 세금계산서·통장·납부세액 전표 적재, 렌탈자산 감가상각 전표 생성, 월별 계정 매트릭스 및 BS·PL·CF 재무제표 구조 산출 엔진 모듈

#### 4.6.26 `src/app/api/erp/financial-report/route.ts`
- **규모 / 계층 / 메뉴ID**: 578줄 (21.4 KB) / `L6_API_ROUTES` / `FINANCIAL_REPORT` / 대칭·연관 쌍: `src/app/api/erp/financial-report/financialStatementsBuilder.ts`
- **주요 Export 심볼**: `dynamic`, `FinancialDetailItem`, `ParsedTaxPaymentRow`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/app/api/erp/financial-report/financialReportEngine.ts`, `src/app/api/erp/financial-report/financialStatementsBuilder.ts`, `src/lib/erpRbacGuard.ts`, `src/lib/erpSchemaCache.ts`, `src/lib/ibkBankParser.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_bank_transactions`, `erp_financial_remarks`, `erp_rental_assets`, `erp_rental_products`, `erp_tax_invoices`, `erp_tax_payments` · 시그널 없음
- **핵심 기능 명세**: GET·POST로 RBAC 검증, PostgreSQL 7개 테이블 병렬 조회, buildFinancialReportPayload 호출 및 재무제표 주석·세무 항목 저장을 수행

#### 4.6.27 `src/app/api/erp/gov-support/govSupportSeedData.ts`
- **규모 / 계층 / 메뉴ID**: 307줄 (22.5 KB) / `L6_API_ROUTES` / `GOV_SUPPORT` / 대칭·연관 쌍: `src/app/api/erp/gov-support/route.ts`
- **주요 Export 심볼**: `GovSupportSeedItem`, `SEED_ORIGINAL_CONTENTS`, `GOV_SUPPORT_SEED_ITEMS`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/api/erp/gov-support/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: GovSupportSeedItem 인터페이스, 공고 원문 매핑 상수(SEED_ORIGINAL_CONTENTS) 및 초기 시드 배열(GOV_SUPPORT_SEED_ITEMS)을 정의하는 서버 시드 모듈

#### 4.6.28 `src/app/api/erp/gov-support/route.ts`
- **규모 / 계층 / 메뉴ID**: 858줄 (32.9 KB) / `L6_API_ROUTES` / `GOV_SUPPORT` / 대칭·연관 쌍: `src/app/api/erp/gov-support/govSupportSeedData.ts`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PATCH`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/app/api/erp/gov-support/govSupportSeedData.ts`, `src/lib/erpSchemaCache.ts`, `src/lib/piiCrypto.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_ai_intel_settings`, `erp_gov_support_items` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PATCH·DELETE로 PostgreSQL 정부지원·조달 목록 CRUD, govSupportSeedData UNNEST 배치 시딩·보정, 웹 스크래핑 및 ANY/UNNEST 중복제거 RSS·Gemini 탐색

#### 4.6.29 `src/app/api/erp/inout/route.ts`
- **규모 / 계층 / 메뉴ID**: 294줄 (11 KB) / `L6_API_ROUTES` / `OUTBOUND_REG` / 대칭·연관 쌍: `src/lib/erpInoutTxService.ts`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpInoutTxService.ts`, `src/lib/forkliftSchemaInit.ts`, `src/lib/partnerStatusService.ts`, `src/lib/rentalFeeUtils.ts`, `src/lib/rentalMaintenanceSchema.ts`, `src/lib/rentalSchemaInit.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_asset_inout_logs`, `erp_partners`, `erp_rental_assets`, `erp_rental_billings`, `erp_rental_contracts`, `erp_rental_products` · 시그널 없음
- **핵심 기능 명세**: GET·POST로 PostgreSQL 입출고·자산·월정산 청구 조회 및 erpInoutTxService OUTBOUND·INBOUND 트랜잭션 디스패치 처리

#### 4.6.30 `src/app/api/erp/leaves/route.ts`
- **규모 / 계층 / 메뉴ID**: 300줄 (10.4 KB) / `L6_API_ROUTES` / `LEAVE_APPLY` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `DELETE`, `PATCH`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpApprovalLine.ts`, `src/lib/erpApprovalServer.ts`, `src/lib/erpHrLaborDomain.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_approval_requests`, `erp_approval_rules`, `erp_approval_steps`, `erp_employees`, `erp_leave_requests` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PATCH·DELETE로 PostgreSQL 연차 상신·부서장 전결 배정·승인반려 및 전자결재 요청 테이블 동기화

#### 4.6.31 `src/app/api/erp/obsidian/route.ts`
- **규모 / 계층 / 메뉴ID**: 525줄 (18.4 KB) / `L6_API_ROUTES` / `OBSIDIAN_VAULT` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpSchemaCache.ts`, `src/lib/r2ErpVault.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_obsidian_notes` · 시그널 없음
- **핵심 기능 명세**: GET·POST·DELETE로 PostgreSQL 마크다운 노트·frontmatter·태그 관리 및 Cloudflare R2 .md 백업

#### 4.6.32 `src/app/api/erp/organization/batch/route.ts`
- **규모 / 계층 / 메뉴ID**: 692줄 (29.6 KB) / `L6_API_ROUTES` / `ORG` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpEmployeeSchema.ts`, `src/lib/erpHrLaborDomain.ts`, `src/lib/erpSecurityAudit.ts`, `src/lib/piiCrypto.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_departments`, `erp_employees`, `erp_leave_requests` · 시그널 없음
- **핵심 기능 명세**: POST로 세션 검증 후 PostgreSQL 부서 계층·parent_id 2패스 UNNEST 일괄 업서트·삭제 및 사원 PII 암호화·연차 산정 UNNEST 일괄 반영 트랜잭션

#### 4.6.33 `src/app/api/erp/overtimes/route.ts`
- **규모 / 계층 / 메뉴ID**: 424줄 (15.3 KB) / `L6_API_ROUTES` / `OT_MANAGE` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PATCH`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpApprovalLine.ts`, `src/lib/erpApprovalServer.ts`, `src/lib/erpHrLaborDomain.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_approval_requests`, `erp_approval_rules`, `erp_approval_steps`, `erp_employees`, `erp_overtimes` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PATCH·DELETE로 PostgreSQL 초과근무 수당 산정, 부서장 전결 결재, OT_REQUEST 결재선 동기화

#### 4.6.34 `src/app/api/erp/partners/check-biz-status/route.ts`
- **규모 / 계층 / 메뉴ID**: 288줄 (9 KB) / `L6_API_ROUTES` / `CUSTOMER` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/partnerStatusClient.ts`, `src/lib/partnerStatusService.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_audit_logs`, `erp_partners` · 시그널 없음
- **핵심 기능 명세**: POST로 국세청 사업자등록 상태조회 API 단건·일괄 호출 및 PostgreSQL 거래처 휴폐업 BLOCKED 전환·로그 기록

#### 4.6.35 `src/app/api/erp/partners/contacts/route.ts`
- **규모 / 계층 / 메뉴ID**: 264줄 (6.8 KB) / `L6_API_ROUTES` / `CUSTOMER` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PUT`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_partner_contacts` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PUT·DELETE로 PostgreSQL 거래처별 담당자·명함 URL·대표담당자 플래그 조회 및 갱신

#### 4.6.36 `src/app/api/erp/partners/ocr-bank/route.ts`
- **규모 / 계층 / 메뉴ID**: 158줄 (6 KB) / `L6_API_ROUTES` / `CUSTOMER` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpOcrEngine.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: POST로 erpOcrEngine PDF 추출·Groq JSON 파싱·은행명 정규화·정규식 기반 통장사본 계좌 정보 판독

#### 4.6.37 `src/app/api/erp/partners/ocr-biz-cert/route.ts`
- **규모 / 계층 / 메뉴ID**: 264줄 (9.4 KB) / `L6_API_ROUTES` / `CUSTOMER` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpContractTemplate.ts`, `src/lib/erpOcrEngine.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: POST로 erpOcrEngine PDF CMap 추출·Groq JSON 파싱·사업자번호 포맷·정규식 기반 사업자등록증 정보 추출

#### 4.6.38 `src/app/api/erp/partners/ocr-card/route.ts`
- **규모 / 계층 / 메뉴ID**: 84줄 (2.8 KB) / `L6_API_ROUTES` / `CUSTOMER` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpOcrEngine.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: POST로 erpOcrEngine Groq Vision qwen3.8-27b 및 정규식 파싱 기반 명함 상호·성명·부서·직급·연락처·이메일 추출

#### 4.6.39 `src/app/api/erp/partners/route.ts`
- **규모 / 계층 / 메뉴ID**: 780줄 (27.8 KB) / `L6_API_ROUTES` / `CUSTOMER` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PUT`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpContractTemplate.ts`, `src/lib/erpSchemaCache.ts`, `src/lib/partnerStatusService.ts`, `src/lib/piiCrypto.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_partner_contacts`, `erp_partners`, `erp_rental_contracts`, `erp_service_contracts` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PUT·DELETE로 PostgreSQL 거래처 CRUD, 코드 채번, AES 계좌 암호화, 계약·담당자 동기화

#### 4.6.40 `src/app/api/erp/payroll/ocr/route.ts`
- **규모 / 계층 / 메뉴ID**: 924줄 (31.8 KB) / `L6_API_ROUTES` / `PAYROLL` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `maxDuration`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/groqServerKey.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_employees` · 시그널 없음
- **핵심 기능 명세**: POST로 PDF 2D 좌표 그리드·Groq AI qwen3.8-27b·회계보존 파서 기반 급여대장 추출 및 사원 매핑

#### 4.6.41 `src/app/api/erp/payroll/route.ts`
- **규모 / 계층 / 메뉴ID**: 991줄 (41.6 KB) / `L6_API_ROUTES` / `PAYROLL` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PATCH`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpEmployeeSchema.ts`, `src/lib/erpExpenseSchema.ts`, `src/lib/erpHrLaborDomain.ts`, `src/lib/erpPayrollSettlementSchema.ts`, `src/lib/erpRbacGuard.ts`, `src/lib/erpSchemaCache.ts`, `src/lib/piiCrypto.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_employees`, `erp_expense_receipts`, `erp_overtimes`, `erp_payroll_records`, `erp_payroll_settlements`, `erp_service_contracts` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PATCH로 RBAC 검증, Promise.all 병렬 급여 집계, 단일 트랜잭션 BATCH_SAVE 및 급여정산 마감을 수행

#### 4.6.42 `src/app/api/erp/payroll/settlement/route.ts`
- **규모 / 계층 / 메뉴ID**: 605줄 (22.4 KB) / `L6_API_ROUTES` / `PAYROLL` / 대칭·연관 쌍: `src/app/erp/components/PayrollTab.tsx`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpEmployeeSchema.ts`, `src/lib/erpExpenseSchema.ts`, `src/lib/erpHrLaborDomain.ts`, `src/lib/erpPayrollSettlementExcel.ts`, `src/lib/erpPayrollSettlementSchema.ts`, `src/lib/erpRbacGuard.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_employees`, `erp_expense_receipts`, `erp_leave_requests`, `erp_overtimes`, `erp_payroll_records`, `erp_payroll_settlements` · 시그널 없음
- **핵심 기능 명세**: GET·POST로 월별 사원 급여·초과근무·개인경비·입퇴사·미사용 연차 정산내역 자동 집계 및 erp_payroll_settlements 저장을 처리

#### 4.6.43 `src/app/api/erp/permissions/route.ts`
- **규모 / 계층 / 메뉴ID**: 188줄 (6.5 KB) / `L6_API_ROUTES` / `PERMISSIONS` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PUT`, `PATCH`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpRbacGuard.ts`, `src/lib/erpSchemaCache.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_custom_roles`, `erp_employees`, `erp_role_permissions` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PUT·PATCH로 역할 생성, CROSS JOIN 기본권한 일괄 보장, 메뉴권한 UNNEST 업서트, 사원 역할 동기화 및 캐시 무효화

#### 4.6.44 `src/app/api/erp/products/route.ts`
- **규모 / 계층 / 메뉴ID**: 373줄 (14.4 KB) / `L6_API_ROUTES` / `PRODUCT` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PUT`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/forkliftDomain.ts`, `src/lib/forkliftSchemaInit.ts`, `src/lib/rentalFeeUtils.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_rental_assets`, `erp_rental_products` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PUT·DELETE로 PostgreSQL 제품 모델 CRUD, 지게차 제원 정규화 및 보유·대여·정비 자산 통계 집계

#### 4.6.45 `src/app/api/erp/rental-directory/officialDirectoryData.json`
- **규모 / 계층 / 메뉴ID**: 27389줄 (1422.3 KB) / `L6_API_ROUTES` / `RENTAL_BIZ_DIR` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/api/erp/rental-directory/rentalDirectorySyncService.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `LARGE_STATIC_DATA`
- **핵심 기능 명세**: FL·AWP·OA_PC 업종 검증 렌탈 사업자 상호·사업자번호·대표자·소재지·KSIC·매출상태를 수록한 시드 JSON

#### 4.6.46 `src/app/api/erp/rental-directory/officialMolitStats.json`
- **규모 / 계층 / 메뉴ID**: 1296줄 (21.9 KB) / `L6_API_ROUTES` / `RENTAL_BIZ_DIR` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/components/rental-biz-dir/PortalGuideModal.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 국토교통부·대한건설기계협회 기준 지역·용도별 건설기계 등록현황 및 사업자 공식 통계를 수록한 JSON 데이터셋

#### 4.6.47 `src/app/api/erp/rental-directory/rentalDirectorySeedData.ts`
- **규모 / 계층 / 메뉴ID**: 988줄 (49.8 KB) / `L6_API_ROUTES` / `RENTAL_BIZ_DIR` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `RentalBizSeed`, `INITIAL_VERIFIED_OPERATORS`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/api/erp/rental-directory/rentalDirectorySyncService.ts`, `src/app/api/erp/rental-directory/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: RentalBizSeed 인터페이스와 INITIAL_VERIFIED_OPERATORS 초기 검증 렌탈 사업자 시드 배열 정의 TS 모듈

#### 4.6.48 `src/app/api/erp/rental-directory/rentalDirectorySyncService.ts`
- **규모 / 계층 / 메뉴ID**: 994줄 (40 KB) / `L6_API_ROUTES` / `RENTAL_BIZ_DIR` / 대칭·연관 쌍: `src/app/api/erp/rental-directory/route.ts`
- **주요 Export 심볼**: `syncRentalDirectorySeeds`, `ensureRentalDirectoryTable`, `fetchDirectoryWithPartnerStatus`, `upsertDiscoveredRentalBizBatch`, `crawlOfficialBoardsLive`, `registerDirectoryPartnersTx`
- **정방향 의존 (`Out`)**: 내부 import `src/app/api/erp/rental-directory/officialDirectoryData.json`, `src/app/api/erp/rental-directory/rentalDirectorySeedData.ts`, `src/lib/erpSchemaCache.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/api/erp/rental-directory/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_partners`, `erp_rental_biz_directory` · 시그널 없음
- **핵심 기능 명세**: 렌탈 사업자 DB 테이블 초기화, UNNEST 500건 배치 시드 동기화, 발굴·크롤링 결과 배치 업서트 및 erp_partners 단일 트랜잭션 거래처 전환 서비스 모듈

#### 4.6.49 `src/app/api/erp/rental-directory/route.ts`
- **규모 / 계층 / 메뉴ID**: 413줄 (15.6 KB) / `L6_API_ROUTES` / `RENTAL_BIZ_DIR` / 대칭·연관 쌍: `src/app/api/erp/rental-directory/rentalDirectorySyncService.ts`
- **주요 Export 심볼**: `dynamic`, `RentalBizSeed`, `GET`, `POST`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/app/api/erp/rental-directory/rentalDirectorySeedData.ts`, `src/app/api/erp/rental-directory/rentalDirectorySyncService.ts`, `src/lib/piiCrypto.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_rental_biz_directory`, `erp_system_secrets` · 시그널 없음
- **핵심 기능 명세**: GET·POST·DELETE로 PostgreSQL 렌탈 사업자 DB 관리, 일괄 거래처 이관, 웹 게시판 크롤링, Gemini 검색 탐색을 rentalDirectorySyncService와 연계 처리

#### 4.6.50 `src/app/api/erp/rental/assets/route.ts`
- **규모 / 계층 / 메뉴ID**: 210줄 (7.2 KB) / `L6_API_ROUTES` / `RENTAL` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_audit_logs`, `erp_rental_assets`, `erp_rental_products` · 시그널 없음
- **핵심 기능 명세**: GET·POST로 PostgreSQL erp_rental_assets·제품 결합 조회, 단건·일괄 DR 채번 등록 및 감사로그 기록

#### 4.6.51 `src/app/api/erp/rental/billings/route.ts`
- **규모 / 계층 / 메뉴ID**: 317줄 (12.5 KB) / `L6_API_ROUTES` / `RENTAL` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpContractTemplate.ts`, `src/lib/rentalFeeUtils.ts`, `src/lib/rentalSchemaInit.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_rental_assets`, `erp_rental_billings`, `erp_rental_contracts`, `erp_rental_products`, `erp_tax_invoices` · 시그널 없음
- **핵심 기능 명세**: GET·POST·DELETE로 PostgreSQL 임대 월정산 청구 조회, 일할·감가상각 원가 합산 생성, 미발행 청구 삭제

#### 4.6.52 `src/app/api/erp/rental/contracts/route.ts`
- **규모 / 계층 / 메뉴ID**: 739줄 (29.1 KB) / `L6_API_ROUTES` / `RENTAL` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PUT`, `DELETE`, `PATCH`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpRentalContractService.ts`, `src/lib/forkliftDomain.ts`, `src/lib/forkliftSchemaInit.ts`, `src/lib/partnerStatusService.ts`, `src/lib/rentalFeeUtils.ts`, `src/lib/rentalSchemaInit.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_audit_logs`, `erp_partners`, `erp_rental_assets`, `erp_rental_billings`, `erp_rental_contracts`, `erp_rental_products` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PUT·DELETE·PATCH로 PostgreSQL 임대계약 CRUD, erpRentalContractService 배치 자산 예약·출고·청구 동기화 및 상태 전이 처리

#### 4.6.53 `src/app/api/erp/rental/depreciation/route.ts`
- **규모 / 계층 / 메뉴ID**: 123줄 (4.5 KB) / `L6_API_ROUTES` / `RENTAL` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_asset_depreciation_logs`, `erp_audit_logs`, `erp_rental_assets` · 시그널 없음
- **핵심 기능 명세**: POST로 대상 연월 중복 검증(ROLLBACK 해제) 후 UNNEST 배치 UPDATE·INSERT 기반 정액법 감가상각 및 감사 로그 기록

#### 4.6.54 `src/app/api/erp/rental/maintenance/route.ts`
- **규모 / 계층 / 메뉴ID**: 476줄 (17 KB) / `L6_API_ROUTES` / `RENTAL_MAINTENANCE` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PUT`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/forkliftDomain.ts`, `src/lib/rentalMaintenanceDomain.ts`, `src/lib/rentalMaintenanceSchema.ts`, `src/lib/rentalMaintenanceTxService.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_employees`, `erp_rental_assets`, `erp_rental_maintenance_parts`, `erp_rental_maintenances`, `erp_rental_products`, `erp_service_vehicles`, `erp_trade_products`, `erp_vehicle_part_stocks` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PUT으로 PostgreSQL 정비이력·사용부품·PM 스케줄 조회 및 트랜잭션 기반 정비 등록·수정 처리

#### 4.6.55 `src/app/api/erp/rental/operating-hours/route.ts`
- **규모 / 계층 / 메뉴ID**: 235줄 (8.2 KB) / `L6_API_ROUTES` / `RENTAL_MAINTENANCE` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/forkliftDomain.ts`, `src/lib/rentalMaintenanceDomain.ts`, `src/lib/rentalMaintenanceSchema.ts`, `src/lib/rentalOperatingHoursTxService.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_asset_hour_logs`, `erp_asset_wear_states`, `erp_rental_assets`, `erp_rental_products` · 시그널 없음
- **핵심 기능 명세**: GET·POST로 PostgreSQL 자산별 가동시간·소모품 열화도·PM 일정 조회, 마모주기 설정 및 가동시간 이력 기록

#### 4.6.56 `src/app/api/erp/rental/products/route.ts`
- **규모 / 계층 / 메뉴ID**: 110줄 (3.8 KB) / `L6_API_ROUTES` / `RENTAL` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/forkliftDomain.ts`, `src/lib/forkliftSchemaInit.ts`, `src/lib/rentalFeeUtils.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_rental_products` · 시그널 없음
- **핵심 기능 명세**: GET·POST로 PostgreSQL erp_rental_products 임대 모델 목록 조회, 지게차 제원 정규화 및 신규 모델 등록

#### 4.6.57 `src/app/api/erp/rental/vehicle-stocks/route.ts`
- **규모 / 계층 / 메뉴ID**: 238줄 (9.2 KB) / `L6_API_ROUTES` / `RENTAL_MAINTENANCE` / 대칭·연관 쌍: `src/lib/rentalMaintPartStockTx.ts`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/forkliftDomain.ts`, `src/lib/rentalMaintPartStockTx.ts`, `src/lib/rentalMaintenanceDomain.ts`, `src/lib/rentalMaintenanceSchema.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_part_stock_movements`, `erp_rental_assets`, `erp_rental_maintenances`, `erp_service_vehicles`, `erp_trade_products`, `erp_vehicle_part_stocks` · 시그널 없음
- **핵심 기능 명세**: GET·POST로 PostgreSQL 차량·주기장 부품 입출고 이력·재고 조회, 적정재고 설정, rentalMaintPartStockTx 연계 입고·이동 트랜잭션 처리

#### 4.6.58 `src/app/api/erp/rental/vehicles/route.ts`
- **규모 / 계층 / 메뉴ID**: 394줄 (13.2 KB) / `L6_API_ROUTES` / `RENTAL_MAINTENANCE` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PUT`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/rentalMaintenanceSchema.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_employees`, `erp_service_vehicles`, `erp_trade_products`, `erp_vehicle_part_stocks` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PUT으로 PostgreSQL 정비차량 목록·적재 부품재고 조회, 부품 등록 및 정비차량 등록·수정 처리

#### 4.6.59 `src/app/api/erp/services/billings/route.ts`
- **규모 / 계층 / 메뉴ID**: 193줄 (7.2 KB) / `L6_API_ROUTES` / `SERVICES` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpContractTemplate.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_service_billings`, `erp_service_contracts`, `erp_tax_invoices` · 시그널 없음
- **핵심 기능 명세**: GET·POST·DELETE로 Supabase erp_service_billings 용역 청구 조회, 템플릿 치환 생성, 미발행 청구 삭제

#### 4.6.60 `src/app/api/erp/services/contracts/route.ts`
- **규모 / 계층 / 메뉴ID**: 748줄 (28.6 KB) / `L6_API_ROUTES` / `SERVICES` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PUT`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpEmployeeSchema.ts`, `src/lib/erpHrLaborDomain.ts`, `src/lib/partnerStatusService.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_audit_logs`, `erp_employees`, `erp_partners`, `erp_payroll_records`, `erp_service_billings`, `erp_service_contracts` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PUT·DELETE로 PostgreSQL 용역계약 CRUD, 투입인원 급여단가·거래처 이메일 동기화 및 감사로그

#### 4.6.61 `src/app/api/erp/shareholder-registry/route.ts`
- **규모 / 계층 / 메뉴ID**: 208줄 (7.5 KB) / `L6_API_ROUTES` / `CORPORATE_DOCS` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `ShareholderRecord`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpSchemaCache.ts`, `src/lib/erpSecurityAudit.ts`, `src/lib/piiCrypto.ts`, `src/lib/supabaseErp.ts` · 호출 API `/api/erp/shareholder-registry:`
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_shareholder_registry` · 시그널 없음
- **핵심 기능 명세**: GET·POST로 세션 검증 후 PostgreSQL 주주명부 PII AES 암호화 저장·복호화 마스킹 조회 및 감사로그 기록

#### 4.6.62 `src/app/api/erp/tax-invoices/hometax/route.ts`
- **규모 / 계층 / 메뉴ID**: 1103줄 (45.3 KB) / `L6_API_ROUTES` / `TAX` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/businessEntities.ts`, `src/lib/ibkBankParser.ts`, `src/lib/popbillService.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_hometax_rpa_settings`, `erp_rental_billings`, `erp_service_billings`, `erp_tax_invoices`, `erp_trade_billings`, `erp_trade_sales` · 시그널 없음
- **핵심 기능 명세**: GET·POST로 홈택스 Excel/CSV 파싱, 단건 프리페치·메모리 색인 기반 수정세금계산서 상계, UNNEST 보정 및 청크 일괄 적재 처리

#### 4.6.63 `src/app/api/erp/tax-invoices/popbill/route.ts`
- **규모 / 계층 / 메뉴ID**: 309줄 (12.4 KB) / `L6_API_ROUTES` / `TAX` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/popbillService.ts`, `src/lib/supabaseErp.ts` · 호출 API `/api/erp/tax-invoices/viewer`
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_partners`, `erp_tax_invoices` · 시그널 없음
- **핵심 기능 명세**: POST로 팝빌 API 연동 세금계산서 정발행, 국세청 전송, 메일 발송, 상태 동기화 및 뷰어·관리 URL 발급

#### 4.6.64 `src/app/api/erp/tax-invoices/reconcile/route.ts`
- **규모 / 계층 / 메뉴ID**: 619줄 (24.9 KB) / `L6_API_ROUTES` / `TAX` / 대칭·연관 쌍: `src/lib/erpTaxReconcileEngine.ts`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpAccountSubjects.ts`, `src/lib/erpBankClosing.ts`, `src/lib/erpTaxReconcileEngine.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_bank_transactions`, `erp_tax_invoices` · 시그널 없음
- **핵심 기능 명세**: GET·POST로 erpTaxReconcileEngine 점수·부분합 기반 세금계산서·통장 후보 조회, UNNEST 일괄 자동대사, 수동대사 및 취소 처리를 수행

#### 4.6.65 `src/app/api/erp/tax-invoices/route.ts`
- **규모 / 계층 / 메뉴ID**: 968줄 (42.1 KB) / `L6_API_ROUTES` / `TAX` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/businessEntities.ts`, `src/lib/erpBankClosing.ts`, `src/lib/erpContractTemplate.ts`, `src/lib/erpRbacGuard.ts`, `src/lib/partnerStatusService.ts`, `src/lib/popbillService.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_audit_logs`, `erp_bank_transactions`, `erp_partner_contacts`, `erp_partners`, `erp_rental_assets`, `erp_rental_billings`, `erp_rental_contracts`, `erp_rental_products`, `erp_service_billings`, `erp_service_contracts`, `erp_tax_invoices`, `erp_trade_billings`, `erp_trade_products`, `erp_trade_sales` · 시그널 없음
- **핵심 기능 명세**: GET·POST·DELETE로 RBAC 기반 세금계산서·미발행청구 조회, 팝빌 전자발행 및 ANY($1) 배치 청구 연결·통장대사·발행 취소 삭제

#### 4.6.66 `src/app/api/erp/tax-invoices/viewer/route.ts`
- **규모 / 계층 / 메뉴ID**: 273줄 (11.4 KB) / `L6_API_ROUTES` / `TAX` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/businessEntities.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_tax_invoices` · 시그널 없음
- **핵심 기능 명세**: GET으로 invoiceNo 기반 PostgreSQL erp_tax_invoices 조회 및 전자세금계산서 인쇄용 HTML 렌더링 반환

#### 4.6.67 `src/app/api/erp/trade/billings/route.ts`
- **규모 / 계층 / 메뉴ID**: 269줄 (10.4 KB) / `L6_API_ROUTES` / `TRADE` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpContractTemplate.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_partners`, `erp_tax_invoices`, `erp_trade_billings`, `erp_trade_products`, `erp_trade_sales` · 시그널 없음
- **핵심 기능 명세**: GET·POST·DELETE로 PostgreSQL 유통 청구·거래처·세금계산서 결합 조회, 다건 판매 묶음 청구 생성·삭제

#### 4.6.68 `src/app/api/erp/trade/products/route.ts`
- **규모 / 계층 / 메뉴ID**: 390줄 (14.2 KB) / `L6_API_ROUTES` / `TRADE` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PUT`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/forkliftDomain.ts`, `src/lib/forkliftSchemaInit.ts`, `src/lib/rentalFeeUtils.ts`, `src/lib/supabaseErp.ts`, `src/lib/tradeInventoryDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_part_stock_movements`, `erp_trade_products`, `erp_trade_purchases`, `erp_trade_sales` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PUT·DELETE로 PostgreSQL 유통 상품 CRUD, SKU 채번, 역FIFO 재고 에이징·로트 집계 처리

#### 4.6.69 `src/app/api/erp/trade/purchases/route.ts`
- **규모 / 계층 / 메뉴ID**: 176줄 (6 KB) / `L6_API_ROUTES` / `TRADE` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/partnerStatusService.ts`, `src/lib/supabaseErp.ts`, `src/lib/tradeInventoryDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_audit_logs`, `erp_trade_products`, `erp_trade_purchases` · 시그널 없음
- **핵심 기능 명세**: GET·POST로 PostgreSQL 매입 조회, 거래처 검증, 단건·분할 매입 등록, 상품 재고·원가 갱신 및 감사로그 기록

#### 4.6.70 `src/app/api/erp/trade/sales/route.ts`
- **규모 / 계층 / 메뉴ID**: 744줄 (27.7 KB) / `L6_API_ROUTES` / `TRADE` / 대칭·연관 쌍: `src/lib/forkliftWarrantyService.ts`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PUT`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/forkliftDomain.ts`, `src/lib/forkliftSchemaInit.ts`, `src/lib/forkliftWarrantyService.ts`, `src/lib/partnerStatusService.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_audit_logs`, `erp_forklift_warranties`, `erp_forklift_warranty_claims`, `erp_partners`, `erp_tax_invoices`, `erp_trade_products`, `erp_trade_sales` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PUT·DELETE로 PostgreSQL 유통 판매 CRUD, 오름차순 FOR UPDATE·UNNEST 재고 차감/복구 및 forkliftWarrantyService 배치 보증카드 동기화

#### 4.6.71 `src/app/api/erp/trade/settlement/route.ts`
- **규모 / 계층 / 메뉴ID**: 56줄 (1.9 KB) / `L6_API_ROUTES` / `TRADE` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_trade_sales` · 시그널 없음
- **핵심 기능 명세**: GET으로 PostgreSQL erp_trade_sales 기간별 매출·원가·마진·마진율 총계 및 거래처별 정산 집계 조회

#### 4.6.72 `src/app/api/erp/vault/route.ts`
- **규모 / 계층 / 메뉴ID**: 113줄 (4.1 KB) / `L6_API_ROUTES` / `SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/r2ErpVault.ts` · 호출 API `/api/erp/vault`
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: GET·POST로 Cloudflare R2 비공개 버킷 객체 inline·attachment 스트리밍 조회 및 파일·base64 업로드

#### 4.6.73 `src/app/api/erp/warranties/claims/route.ts`
- **규모 / 계층 / 메뉴ID**: 227줄 (7.2 KB) / `L6_API_ROUTES` / `WARRANTY` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/forkliftDomain.ts`, `src/lib/forkliftSchemaInit.ts`, `src/lib/rentalFeeUtils.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_audit_logs`, `erp_forklift_warranties`, `erp_forklift_warranty_claims`, `erp_rental_assets` · 시그널 없음
- **핵심 기능 명세**: GET·POST·DELETE로 PostgreSQL 보증 AS/수리 이력 관리, 가동시간·보증상태·렌탈자산 연동 및 감사로그 기록

#### 4.6.74 `src/app/api/erp/warranties/route.ts`
- **규모 / 계층 / 메뉴ID**: 415줄 (14.2 KB) / `L6_API_ROUTES` / `WARRANTY` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PUT`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/forkliftDomain.ts`, `src/lib/forkliftSchemaInit.ts`, `src/lib/rentalFeeUtils.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_forklift_warranties`, `erp_forklift_warranty_claims`, `erp_rental_assets` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PUT·DELETE로 PostgreSQL 차대번호 보증카드 CRUD, 잔여기간·시간 산출 및 렌탈자산 보증 동기화

#### 4.6.75 `src/app/api/erp/work-improvements/route.ts`
- **규모 / 계층 / 메뉴ID**: 985줄 (32.9 KB) / `L6_API_ROUTES` / `WORK_IMPROVEMENT` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`, `PUT`, `PATCH`, `DELETE`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpApprovalLine.ts`, `src/lib/erpApprovalServer.ts`, `src/lib/erpSchemaCache.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_approval_requests`, `erp_approval_rules`, `erp_approval_steps`, `erp_departments`, `erp_employees`, `erp_work_improvements` · 시그널 없음
- **핵심 기능 명세**: GET·POST·PUT·PATCH·DELETE로 PostgreSQL 업무개선보고서 CRUD, 부서장 전결 검토·승인 및 결재함 동기화

#### 4.6.76 `src/app/api/hr/approval-lines/route.ts`
- **규모 / 계층 / 메뉴ID**: 328줄 (10.6 KB) / `L6_API_ROUTES` / `HR_APPROVAL_INBOX` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopApprovalLineDesignPanel.tsx`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrApprovalLineResolver.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_approval_line_templates`, `hr_sa_companies`, `hr_sa_departments`, `hr_sa_employees` · 시그널 없음
- **핵심 기능 명세**: GET으로 제한조건(회사·부서·팀원/팀장)에 부합하는 결재선 템플릿 및 단계별 결재자 미리보기를 조회하고, POST로 결재선 템플릿 저장·삭제를 처리하는 API 라우트

#### 4.6.77 `src/app/api/hr/attendance/route.ts`
- **규모 / 계층 / 메뉴ID**: 1531줄 (53.4 KB) / `L6_API_ROUTES` / `HR_ATTENDANCE_LEDGER` / 대칭·연관 쌍: `src/app/hr/components/mobile/MobilePunchTab.tsx`
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_attendance_logs`, `hr_sa_departments`, `hr_sa_device_change_logs`, `hr_sa_employees`, `hr_sa_employment_policies`, `hr_sa_punch_attempt_logs`, `hr_sa_work_locations`, `hr_sa_work_schedules` · 시그널 `GOD_FILE`
- **핵심 기능 명세**: POST로 GPS 반경·공인IP 검증 기반 출근·조퇴·퇴근 기록, 범위 외 사유 저장, 확인필요 건 정상 확정 및 관리자 수기 기록 보정을 처리하는 API 라우트

#### 4.6.78 `src/app/api/hr/auth/change-password/route.ts`
- **규모 / 계층 / 메뉴ID**: 94줄 (2.9 KB) / `L6_API_ROUTES` / `HR_AUTH` / 대칭·연관 쌍: `src/app/hr/components/shared/HrChangePasswordModal.tsx`
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/piiCrypto.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_employees` · 시그널 없음
- **핵심 기능 명세**: 로그인된 임직원의 현재 비밀번호를 검증하고 새 비밀번호로 변경하며 초기 비밀번호 변경 플래그를 해제하는 API 라우트

#### 4.6.79 `src/app/api/hr/auth/login/route.ts`
- **규모 / 계층 / 메뉴ID**: 266줄 (7.1 KB) / `L6_API_ROUTES` / `HR_AUTH` / 대칭·연관 쌍: `src/app/hr/components/desktop/HrLoginScreen.tsx`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/piiCrypto.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_companies`, `hr_sa_departments`, `hr_sa_employees` · 시그널 없음
- **핵심 기능 명세**: GET으로 PC·모바일 휴대전화번호 입력 시 소속회사·부서·성명을 사전 조회하고, POST로 휴대전화번호·비밀번호 자격증명을 검증해 독립 세션 쿠키(dragonrpa_hr_session)를 발급하는 로그인 API 라우트

#### 4.6.80 `src/app/api/hr/auth/logout/route.ts`
- **규모 / 계층 / 메뉴ID**: 31줄 (0.8 KB) / `L6_API_ROUTES` / `HR_AUTH` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: POST로 독립 세션 쿠키(dragonrpa_hr_session)를 만료 삭제하는 로그아웃 API 라우트

#### 4.6.81 `src/app/api/hr/auth/session/route.ts`
- **규모 / 계층 / 메뉴ID**: 114줄 (2.9 KB) / `L6_API_ROUTES` / `HR_AUTH` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `dynamic`, `GET`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_departments`, `hr_sa_employees` · 시그널 없음
- **핵심 기능 명세**: GET으로 dragonrpa_hr_session 쿠키 서명 및 hr_sa_employees 재직 상태를 검증하고 접속 공인IP와 사용자 세션을 반환하는 API 라우트

#### 4.6.82 `src/app/api/hr/auth/switch/route.ts`
- **규모 / 계층 / 메뉴ID**: 285줄 (8.6 KB) / `L6_API_ROUTES` / `HR_AUTH` / 대칭·연관 쌍: `src/app/hr/components/shared/HrAccountSwitchModal.tsx`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_companies`, `hr_sa_departments`, `hr_sa_employees`, `hr_sa_permission_groups` · 시그널 없음
- **핵심 기능 명세**: GET으로 전환 대상 재직 구성원 목록을 조회하고, POST로 총괄관리자·인사관리자의 테스트 계정 전환(SWITCH) 및 원래 계정 복귀(RESTORE)를 서명 쿠키(impersonatorUid)로 처리하는 API 라우트

#### 4.6.83 `src/app/api/hr/board/route.ts`
- **규모 / 계층 / 메뉴ID**: 201줄 (5.9 KB) / `L6_API_ROUTES` / `HR_NOTICE_BOARD_ROOM` / 대칭·연관 쌍: `src/app/hr/components/mobile/MobileBoardTab.tsx`
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_board_posts`, `hr_sa_board_reads`, `hr_sa_employees` · 시그널 없음
- **핵심 기능 명세**: POST로 독립 사내공지 및 자유·부서 게시판 게시글 작성, 공지 열람확인(hr_sa_board_reads) 기록 및 게시글 삭제를 처리하는 API 라우트

#### 4.6.84 `src/app/api/hr/bootstrap/route.ts`
- **규모 / 계층 / 메뉴ID**: 1529줄 (58.4 KB) / `L6_API_ROUTES` / `HR_SHELL` / 대칭·연관 쌍: `src/app/hr/page.tsx`
- **주요 Export 심볼**: `dynamic`, `GET`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/hrWeeklyApprovalService.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_attendance_logs`, `hr_sa_board_posts`, `hr_sa_board_reads`, `hr_sa_certificates`, `hr_sa_companies`, `hr_sa_contract_templates`, `hr_sa_contracts`, `hr_sa_departments`, `hr_sa_employee_documents`, `hr_sa_employees`, `hr_sa_employment_policies`, `hr_sa_leave_promotions`, `hr_sa_meeting_rooms`, `hr_sa_payrolls`, `hr_sa_permission_group_menus`, `hr_sa_permission_groups`, `hr_sa_punch_attempt_logs`, `hr_sa_requests`, `hr_sa_room_bookings`, `hr_sa_webauthn_credentials`, `hr_sa_work_locations`, `hr_sa_work_schedules` · 시그널 `GOD_FILE`
- **핵심 기능 명세**: GET으로 권한 스코프별 조직·구성원·출퇴근·결재·스케줄·근무지·공지·전자계약·증명서·급여·회의실 초기 데이터를 병렬 조회하고 비공개 필드를 분리 반환하는 API 라우트

#### 4.6.85 `src/app/api/hr/contracts/route.ts`
- **규모 / 계층 / 메뉴ID**: 793줄 (27 KB) / `L6_API_ROUTES` / `HR_CONTRACT_CERT` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopContractCertView.tsx`
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_certificates`, `hr_sa_companies`, `hr_sa_contract_templates`, `hr_sa_contracts`, `hr_sa_departments`, `hr_sa_employee_documents`, `hr_sa_employees`, `hr_sa_webauthn_challenges`, `hr_sa_webauthn_credentials`, `hr_sa_work_locations`, `hr_sa_work_schedules` · 시그널 없음
- **핵심 기능 명세**: POST로 근로계약서 양식 저장, 다수 구성원 일괄 계약서 생성·발송, 캔버스 전자서명 체결 기록 및 재직·경력증명서 발급번호 채번 저장을 처리하는 API 라우트

#### 4.6.86 `src/app/api/hr/leave-promotions/route.ts`
- **규모 / 계층 / 메뉴ID**: 672줄 (23.9 KB) / `L6_API_ROUTES` / `HR_APPROVAL` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopLeavePromotionPanel.tsx`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_board_posts`, `hr_sa_companies`, `hr_sa_departments`, `hr_sa_employees`, `hr_sa_leave_promotions`, `hr_sa_requests`, `hr_sa_settings` · 시그널 없음
- **핵심 기능 명세**: 1~3분기말 연차사용 촉진 안내 일괄 발송, 임직원 열람 확인 및 3분기말 잔여연차 사용계획서 제출을 처리하는 API 라우트

#### 4.6.87 `src/app/api/hr/leaves/route.ts`
- **규모 / 계층 / 메뉴ID**: 893줄 (31 KB) / `L6_API_ROUTES` / `HR_ATTENDANCE_LEDGER` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopLeaveHistoryPanel.tsx`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/hrWeeklyApprovalService.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_companies`, `hr_sa_departments`, `hr_sa_employees`, `hr_sa_leave_reset_logs`, `hr_sa_requests` · 시그널 없음
- **핵심 기능 명세**: GET으로 연도별 구성원 연차 현황·사용이력·초기화 감사이력을 조회하고, POST로 개인별 연차 초기화(RESET_INDIVIDUAL)·수기등록(ADD_MANUAL_USAGE)·사용이력 취소복원(CANCEL_USAGE)을 처리하는 API 라우트

#### 4.6.88 `src/app/api/hr/movements/route.ts`
- **규모 / 계층 / 메뉴ID**: 555줄 (18 KB) / `L6_API_ROUTES` / `HR_ORG_DIRECTORY` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopPersonnelMovementPanel.tsx`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_companies`, `hr_sa_departments`, `hr_sa_employees`, `hr_sa_personnel_movements` · 시그널 없음
- **핵심 기능 명세**: GET으로 hr_sa_personnel_movements 승진·부서전보 발령이력을 조회하고, POST로 다수 대상자 승진인사(PROMOTE_BATCH) 및 본사·자회사 간 부서전보(TRANSFER_BATCH)를 트랜잭션 처리하는 API 라우트

#### 4.6.89 `src/app/api/hr/organization/route.ts`
- **규모 / 계층 / 메뉴ID**: 1375줄 (46.6 KB) / `L6_API_ROUTES` / `HR_ORG_DIRECTORY` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopOrgDirectoryView.tsx`
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrEmployeeImportService.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/piiCrypto.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_companies`, `hr_sa_departments`, `hr_sa_employees`, `hr_sa_work_locations`, `hr_sa_work_schedules` · 시그널 없음
- **핵심 기능 명세**: POST로 hr_sa_departments 부서 계층 저장·삭제 및 hr_sa_employees 구성원 인사카드·비밀번호 해시 등록·수정을 처리하는 API 라우트

#### 4.6.90 `src/app/api/hr/payroll/route.ts`
- **규모 / 계층 / 메뉴ID**: 636줄 (22.5 KB) / `L6_API_ROUTES` / `HR_PAYROLL_SLIP` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopPayrollSlipView.tsx`
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_attendance_logs`, `hr_sa_departments`, `hr_sa_employees`, `hr_sa_employment_policies`, `hr_sa_payrolls`, `hr_sa_work_locations`, `hr_sa_work_schedules` · 시그널 없음
- **핵심 기능 명세**: POST로 월 근태·초과근무 연동 급여 및 4대보험·원천세 일괄 산출, 항목 보정 재계산, 정산 확정 및 급여명세서 배포 상태 전환을 처리하는 API 라우트

#### 4.6.91 `src/app/api/hr/permissions/route.ts`
- **규모 / 계층 / 메뉴ID**: 260줄 (8.6 KB) / `L6_API_ROUTES` / `HR_PERMISSION_ADMIN` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopPermissionAdminView.tsx`
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_employees`, `hr_sa_permission_group_menus`, `hr_sa_permission_groups` · 시그널 없음
- **핵심 기능 명세**: POST로 권한그룹 등록·수정·삭제, 그룹별 PC·모바일 메뉴 표시·편집 권한 매트릭스 저장 및 임직원별 권한그룹 일괄 지정을 처리하는 API 라우트

#### 4.6.92 `src/app/api/hr/regulations/route.ts`
- **규모 / 계층 / 메뉴ID**: 745줄 (30.1 KB) / `L6_API_ROUTES` / `HR_REGULATION` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopRegulationView.tsx`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrRegulationTypes.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_companies`, `hr_sa_employees`, `hr_sa_permission_group_menus`, `hr_sa_permission_groups`, `hr_sa_regulation_clauses`, `hr_sa_regulation_versions`, `hr_sa_regulations` · 시그널 없음
- **핵심 기능 명세**: GET으로 규정 목록·차수별 조문·개정 이력·키워드 검색을 제공하고 POST로 규정 등록·수정·삭제, 개정 초안 생성·저장·시행·폐기를 처리하는 API 라우트

#### 4.6.93 `src/app/api/hr/requests/route.ts`
- **규모 / 계층 / 메뉴ID**: 795줄 (27.2 KB) / `L6_API_ROUTES` / `HR_APPROVAL_INBOX` / 대칭·연관 쌍: `src/app/hr/components/mobile/MobileRequestTab.tsx`
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrApprovalLineResolver.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/hrWeeklyApprovalService.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_approval_line_templates`, `hr_sa_departments`, `hr_sa_employees`, `hr_sa_requests` · 시그널 없음
- **핵심 기능 명세**: POST로 연차·반차·조퇴·외근·재택·초과근무·일반기안 상신, 사전 설계 결재선 기반 1~3차 순차 승인·반려 처리 및 대기 건 취소를 수행하는 API 라우트

#### 4.6.94 `src/app/api/hr/rooms/route.ts`
- **규모 / 계층 / 메뉴ID**: 270줄 (8.3 KB) / `L6_API_ROUTES` / `HR_NOTICE_BOARD_ROOM` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopNoticeBoardRoomView.tsx`
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_employees`, `hr_sa_meeting_rooms`, `hr_sa_room_bookings` · 시그널 없음
- **핵심 기능 명세**: POST로 회의실 마스터 저장, 동일 회의실 시간대 교차 중복 검증 기반 예약 등록 및 예약 취소를 처리하는 API 라우트

#### 4.6.95 `src/app/api/hr/schedules/route.ts`
- **규모 / 계층 / 메뉴ID**: 552줄 (18.4 KB) / `L6_API_ROUTES` / `HR_SCHEDULE_LOCATION` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopScheduleLocationView.tsx`
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_companies`, `hr_sa_departments`, `hr_sa_employees`, `hr_sa_employment_policies`, `hr_sa_work_locations`, `hr_sa_work_schedules` · 시그널 없음
- **핵심 기능 명세**: POST로 근무스케줄 템플릿 저장, 구성원별 근무스케줄 일괄 배정 및 출퇴근 허용 근무지(GPS 좌표·반경·공인IP) 저장·삭제를 처리하는 API 라우트

#### 4.6.96 `src/app/api/hr/settings/route.ts`
- **규모 / 계층 / 메뉴ID**: 165줄 (5.8 KB) / `L6_API_ROUTES` / `HR_ATTENDANCE` / 대칭·연관 쌍: `src/app/hr/components/desktop/HrLoginScreen.tsx`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_employees`, `hr_sa_settings` · 시그널 없음
- **핵심 기능 명세**: 모바일 로그인 화면의 근태·단말기 이용 고지 문구 조회(GET) 및 인사담당자·관리자 편집 저장(POST)을 처리하는 API 라우트

#### 4.6.97 `src/app/api/hr/webauthn/route.ts`
- **규모 / 계층 / 메뉴ID**: 503줄 (17.4 KB) / `L6_API_ROUTES` / `HR_ATTENDANCE_LEDGER` / 대칭·연관 쌍: `src/lib/hrWebAuthnClient.ts`
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneSchema.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_device_change_logs`, `hr_sa_employees`, `hr_sa_webauthn_challenges`, `hr_sa_webauthn_credentials` · 시그널 없음
- **핵심 기능 명세**: POST로 WebAuthn(지문·Face ID) 단말기 등록 챌린지·검증, 출퇴근 본인 생체인증 1회용 토큰 발급 및 관리자 기기 초기화를 처리하는 API 라우트

#### 4.6.98 `src/app/api/hr/weekly-approvals/route.ts`
- **규모 / 계층 / 메뉴ID**: 407줄 (13.2 KB) / `L6_API_ROUTES` / `HR_ATTENDANCE_LEDGER` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopWeeklyApprovalView.tsx`
- **주요 Export 심볼**: `dynamic`, `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrStandaloneTypes.ts`, `src/lib/hrWeeklyApprovalService.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_companies`, `hr_sa_departments`, `hr_sa_employees`, `hr_sa_permission_groups`, `hr_sa_weekly_approvals` · 시그널 없음
- **핵심 기능 명세**: 주간 팀장 승인 조직 대상 1주 단위 근무내역 조회(GET) 및 팀장 단건·일괄 승인·반려·초기화 처리(POST) API 라우트

#### 4.6.99 `src/app/api/scm/action/route.ts`
- **규모 / 계층 / 메뉴ID**: 1368줄 (75.1 KB) / `L6_API_ROUTES` / `SCM_SHARED` / 대칭·연관 쌍: `src/lib/scmDemoDomain.ts`
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts`, `src/lib/scmDemoTypes.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `scm_demo_auth_logs`, `scm_demo_gr_drafts`, `scm_demo_grs`, `scm_demo_item_vendors`, `scm_demo_items`, `scm_demo_materials`, `scm_demo_orgs`, `scm_demo_period_locks`, `scm_demo_po_lines`, `scm_demo_po_logs`, `scm_demo_pos`, `scm_demo_price_hists`, `scm_demo_rank_logs`, `scm_demo_tax_invoices`, `scm_demo_users`, `scm_demo_vendors` · 시그널 없음
- **핵심 기능 명세**: POST로 발주 분리 채번·승인전송·반려·본사 대리접수·외부몰 RPA 발주·대체 재발주·업체 회신·분할입고·잔량마감·반품차감·단가 소급·순위·기준정보·세금계산서 대사·월마감·시연 초기화 31개 트랜잭션을 처리하는 API 라우트

#### 4.6.100 `src/app/api/scm/bootstrap/route.ts`
- **규모 / 계층 / 메뉴ID**: 34줄 (1.2 KB) / `L6_API_ROUTES` / `SCM_SHELL` / 대칭·연관 쌍: `src/app/scm/page.tsx`
- **주요 Export 심볼**: `dynamic`, `GET`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: GET으로 독립 스키마(scm_demo_*) 및 초기 시드를 보장하고, 요청 사용자 또는 알림톡 보안 토큰 기준 역할·조직 격리가 적용된 부트스트랩 페이로드를 반환하는 API 라우트

#### 4.6.101 `src/app/api/scm/ocr/route.ts`
- **규모 / 계층 / 메뉴ID**: 558줄 (17.6 KB) / `L6_API_ROUTES` / `SCM_ORDERER_INBOUND` / 대칭·연관 쌍: `src/app/scm/components/orderer/OrdererInboundView.tsx`
- **주요 Export 심볼**: `dynamic`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpOcrEngine.ts`, `src/lib/scmDemoSchema.ts`, `src/lib/scmDemoSeed.ts`, `src/lib/scmDemoTypes.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `scm_demo_items`, `scm_demo_po_lines`, `scm_demo_pos`, `scm_demo_vendors` · 시그널 없음
- **핵심 기능 명세**: POST로 첨부된 거래명세서 이미지·PDF·SVG를 Groq Vision OCR 및 텍스트 파서로 판독하여 대상 발주 품목의 잔여수량과 1:1 대조 결과를 반환하는 API 라우트

### 4.7 `L7_LINKED_ROUTES` — 외부 공유·주주명부 연계 라우트 계층 (6개)

대상 범위: src/app/share/** · src/app/shareholder-registry/**

#### 4.7.1 `src/app/api/share/[code]/download/route.ts`
- **규모 / 계층 / 메뉴ID**: 99줄 (3.8 KB) / `L7_LINKED_ROUTES` / `SHARE` / 대칭·연관 쌍: `src/app/share/[code]/page.tsx`
- **주요 Export 심볼**: `GET`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/r2ErpVault.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_share_files`, `erp_share_folders` · 시그널 없음
- **핵심 기능 명세**: 공유 파일 다운로드 횟수를 증가시키고 25MB 초과·redirect 모드는 R2 Presigned URL 리다이렉트, 일반 파일은 스트리밍 응답하는 GET API

#### 4.7.2 `src/app/api/share/[code]/route.ts`
- **규모 / 계층 / 메뉴ID**: 161줄 (4.9 KB) / `L7_LINKED_ROUTES` / `SHARE` / 대칭·연관 쌍: `src/app/share/[code]/page.tsx`
- **주요 Export 심볼**: `GET`, `POST`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_share_files`, `erp_share_folders` · 시그널 없음
- **핵심 기능 명세**: 공유 코드로 erp_share_folders와 erp_share_files를 조회하고 활성·만료·비밀번호(SHA-256) 검증 후 파일 목록을 반환하는 GET·POST API

#### 4.7.3 `src/app/demo/purchase/page.tsx`
- **규모 / 계층 / 메뉴ID**: 17줄 (0.5 KB) / `L7_LINKED_ROUTES` / `SCM_SHELL` / 대칭·연관 쌍: `src/app/scm/page.tsx`
- **주요 Export 심볼**: `default (PurchaseDemoRedirectPage)`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 영업 데모 공유 경로(/demo/purchase) 진입 시 쿼리 파라미터를 보존하여 /scm 워크스페이스로 리다이렉트하는 연결 라우트

#### 4.7.4 `src/app/share/[code]/page.tsx`
- **규모 / 계층 / 메뉴ID**: 441줄 (18.2 KB) / `L7_LINKED_ROUTES` / `SHARE` / 대칭·연관 쌍: `src/app/api/share/[code]/route.ts`
- **주요 Export 심볼**: `default (PublicShareFolderPage)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/SortableTh.tsx`, `src/lib/erpFormat.ts` · 호출 API `/api/share/[code]`, `/api/share/[code]/download`
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 외부 공유 링크 코드 기반 폴더 정보 조회, 비밀번호 검증, 파일명 검색·정렬 및 개별·순차 다운로드와 PDF·이미지 열람을 수행하는 클라이언트 페이지

#### 4.7.5 `src/app/shareholder-registry/ShareholderRegistryClient.tsx`
- **규모 / 계층 / 메뉴ID**: 919줄 (37.1 KB) / `L7_LINKED_ROUTES` / `CORPORATE_DOCS` / 대칭·연관 쌍: `src/app/shareholder-registry/page.tsx`
- **주요 Export 심볼**: `Shareholder`, `default (ShareholderRegistryClient)`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API `/api/erp/shareholder-registry`
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/shareholder-registry/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 주주명세서 데이터 서버 조회·암호화 저장, 주민번호 마스킹 토글, 지분율·금액 계산 및 A4 규격 인쇄 화면을 제공하는 클라이언트 컴포넌트

#### 4.7.6 `src/app/shareholder-registry/page.tsx`
- **규모 / 계층 / 메뉴ID**: 13줄 (0.5 KB) / `L7_LINKED_ROUTES` / `CORPORATE_DOCS` / 대칭·연관 쌍: `src/app/shareholder-registry/ShareholderRegistryClient.tsx`
- **주요 Export 심볼**: `metadata`, `default (ShareholderRegistryPage)`
- **정방향 의존 (`Out`)**: 내부 import `src/app/shareholder-registry/ShareholderRegistryClient.tsx` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 주주명세서 발급 화면의 메타데이터를 정의하고 ShareholderRegistryClient 컴포넌트를 렌더링하는 Next.js 페이지 엔트리

### 4.8 `L8_DOMAIN_LIBS` — 공통 도메인·보안·연동 라이브러리 계층 (68개)

대상 범위: src/lib/* · src/types/*

#### 4.8.1 `src/lib/businessEntities.ts`
- **규모 / 계층 / 메뉴ID**: 103줄 (3.4 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `EntityType`, `BusinessEntity`, `BUSINESS_ENTITIES`, `BUSINESS_ENTITY_LIST`, `getEntity`, `getEntityByBizNum`, `getEntityByAccountNo`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 15`)**: `src/app/api/erp/financial-report/financialReportEngine.ts`, `src/app/api/erp/financial-report/financialStatementsBuilder.ts`, `src/app/api/erp/tax-invoices/hometax/route.ts`, `src/app/api/erp/tax-invoices/route.ts`, `src/app/api/erp/tax-invoices/viewer/route.ts`, `src/app/erp/components/CorporateDocumentTab.tsx`, `src/app/erp/components/ErpHeader.tsx`, `src/app/erp/components/corporate-docs/EntityManualSubTabs.tsx`, `src/app/erp/components/corporate-docs/TemplateStudioPreviewSheet.tsx`, `src/app/erp/components/corporate-docs/TemplateStudioSubTab.tsx`, `src/app/erp/components/corporate-docs/corporateDocTemplates.ts`, `src/app/erp/components/tax-invoice/TaxInvoiceIssueAndDetailModals.tsx`, `src/app/erp/components/tax-invoice/TaxKpiAndFilterBar.tsx`, `src/app/erp/components/tax-invoice/useTaxInvoiceController.ts`, `src/lib/popbillService.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 법인·개인 두 사업자 엔티티의 사업자번호·계좌·자본금·주소 메타데이터 상수와 사업자번호·계좌번호 기반 엔티티 조회 함수를 제공하는 SSOT 모듈

#### 4.8.2 `src/lib/db.ts`
- **규모 / 계층 / 메뉴ID**: 9줄 (0.2 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `sql`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/api/erp/consumables/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 서버 전용 환경변수 DATABASE_URL 기반으로 Neon Serverless PostgreSQL 쿼리 클라이언트(sql)를 생성·내보내는 DB 연결 모듈

#### 4.8.3 `src/lib/erpAccountSubjects.ts`
- **규모 / 계층 / 메뉴ID**: 421줄 (13.8 KB) / `L8_DOMAIN_LIBS` / `BANK_MATCHING` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `StandardAccountSubject`, `STANDARD_ACCOUNT_SUBJECTS`, `resolveExplicitAccountSubject`, `recommendAccountSubjectForTx`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 7`)**: `src/app/api/erp/financial-report/financialReportEngine.ts`, `src/app/api/erp/tax-invoices/reconcile/route.ts`, `src/app/erp/components/BankMatchingTab.tsx`, `src/app/erp/components/bank-matching/BankLedgerGridAndSummary.tsx`, `src/app/erp/components/bank-matching/BankMatchModal.tsx`, `src/app/erp/components/tax-invoice/TaxInvoiceReconcileModal.tsx`, `src/app/erp/components/tax-invoice/useTaxInvoiceController.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 입출금 표준 계정과목 목록을 정의하고 매칭 명칭·키워드 기반 계정과목 해석 및 은행 거래 행(적요·예금주·채널)별 계정과목 추천 함수를 제공

#### 4.8.4 `src/lib/erpApprovalLine.ts`
- **규모 / 계층 / 메뉴ID**: 380줄 (14.3 KB) / `L8_DOMAIN_LIBS` / `APPROVAL_INBOX` / 대칭·연관 쌍: `src/lib/erpApprovalServer.ts`
- **주요 Export 심볼**: `ApprovalEmployeeLike`, `ApprovalDepartmentLike`, `inferApprovalRankFromText`, `isCeoEmployee`, `getEffectiveApprovalRank`, `isDepartmentHeadEmployee`, `isActiveEmployeeRecord`, `resolveDepartmentHeadFromList`, `resolveWorkImprovementApprovalLine`, `ApprovalLineValidationResult`, `validateApprovalLineNoInversion`
- **정방향 의존 (`Out`)**: 내부 import `src/app/erp/components/organization/organizationTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 8`)**: `src/app/api/erp/approvals/route.ts`, `src/app/api/erp/leaves/route.ts`, `src/app/api/erp/overtimes/route.ts`, `src/app/api/erp/work-improvements/route.ts`, `src/app/erp/components/ApprovalInboxTab.tsx`, `src/app/erp/components/WorkImprovementTab.tsx`, `src/app/erp/components/work-improvement/workImprovementTypes.ts`, `src/lib/erpApprovalServer.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 직급·직책 서열 점수 산출, 대표이사 결재 배제, 부서장 전결 및 업무개선활동 결재선 산출과 결재선 역전 검증을 수행하는 순수 도메인 유틸

#### 4.8.5 `src/lib/erpApprovalServer.ts`
- **규모 / 계층 / 메뉴ID**: 271줄 (10.8 KB) / `L8_DOMAIN_LIBS` / `APPROVAL_INBOX` / 대칭·연관 쌍: `src/lib/erpApprovalLine.ts`
- **주요 Export 심볼**: `LoadedOrgApprovalContext`, `loadOrgApprovalContext`, `resolveServerDepartmentHeadApprover`, `WorkImprovementLineResolution`, `resolveAndValidateServerWorkImprovementLine`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpApprovalLine.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 4`)**: `src/app/api/erp/approvals/route.ts`, `src/app/api/erp/leaves/route.ts`, `src/app/api/erp/overtimes/route.ts`, `src/app/api/erp/work-improvements/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_departments`, `erp_employees` · 시그널 없음
- **핵심 기능 명세**: erp_employees와 erp_departments를 조회하여 부서장 전결권자 산출 및 업무개선활동 결재선 서버 검증·정규화를 수행하는 서버 모듈

#### 4.8.6 `src/lib/erpBankClosing.ts`
- **규모 / 계층 / 메뉴ID**: 67줄 (2.3 KB) / `L8_DOMAIN_LIBS` / `BANK_MATCHING` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `ensureBankClosingColumns`, `syncBankAccountClosingState`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpSchemaCache.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 4`)**: `src/app/api/erp/bank-matching/route.ts`, `src/app/api/erp/tax-invoices/reconcile/route.ts`, `src/app/api/erp/tax-invoices/route.ts`, `src/lib/erpBankReconcileService.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_bank_transactions` · 시그널 없음
- **핵심 기능 명세**: erp_bank_transactions 마감 컬럼·인덱스를 멱등 생성하고 계좌별 미매칭 건수 기준으로 입출금 마감 상태(is_closed)를 동기화하는 모듈

#### 4.8.7 `src/lib/erpBankReconcileService.ts`
- **규모 / 계층 / 메뉴ID**: 720줄 (25.9 KB) / `L8_DOMAIN_LIBS` / `BANK_MATCHING` / 대칭·연관 쌍: `src/app/api/erp/bank-matching/route.ts`
- **주요 Export 심볼**: `PayrollClassificationResult`, `BulkUpsertBankTransactionsResult`, `KNOWN_PAYROLL_ACCOUNTS`, `prevYearMonth`, `classifyPayrollItem`, `normalizeCompanyForMatch`, `RECONCILE_DAY_MS`, `parseReconcileDayMs`, `isBankTxCounterpartyMatch`, `InvoiceSettlementBatchItem`, `applyBatchInvoiceSettlementUpdatesTx`, `applyBankReconcileMatch` 외 3개
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpBankClosing.ts`, `src/lib/ibkBankParser.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/api/erp/bank-matching/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_bank_transactions`, `erp_rental_billings`, `erp_service_billings`, `erp_tax_invoices`, `erp_trade_billings` · 시그널 없음
- **핵심 기능 명세**: 통장 적요 기반 급여 분류, 미결 세금계산서 단일·다중 합산 자동 대사, applyBatchInvoiceSettlementUpdatesTx UNNEST 4대 테이블 배치 정산 동기화 및 일괄 업서트를 수행하는 서비스 모듈

#### 4.8.8 `src/lib/erpContractTemplate.ts`
- **규모 / 계층 / 메뉴ID**: 139줄 (5.7 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: `src/lib/erpFormat.ts`
- **주요 Export 심볼**: `ContractTemplateContext`, `resolveContractItemTemplate`, `resolveContractTaxItemsTemplate`, `selectPreferredBizItem`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 12`)**: `src/app/api/erp/partners/ocr-biz-cert/route.ts`, `src/app/api/erp/partners/route.ts`, `src/app/api/erp/rental/billings/route.ts`, `src/app/api/erp/services/billings/route.ts`, `src/app/api/erp/tax-invoices/route.ts`, `src/app/api/erp/trade/billings/route.ts`, `src/app/erp/components/ContractTaxInvoiceSection.tsx`, `src/app/erp/components/rental/useRentalTabController.ts`, `src/app/erp/components/service/useServiceTabController.ts`, `src/app/erp/components/trade/tradeHelpers.ts`, `src/lib/erpInoutTxService.ts`, `src/lib/popbillService.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 계약 품목명·세금계산서 비고 치환식 평가(resolveContractItemTemplate, resolveContractTaxItemsTemplate) 및 우선 종목 추출(selectPreferredBizItem)을 제공

#### 4.8.9 `src/lib/erpDepreciation.ts`
- **규모 / 계층 / 메뉴ID**: 952줄 (36.5 KB) / `L8_DOMAIN_LIBS` / `RENTAL` / 대칭·연관 쌍: `src/lib/erpDepreciationSync.ts`
- **주요 Export 심볼**: `RentalAssetForDepreciation`, `AssetMonthDepreciationRow`, `MonthlyAssetRollForwardSummary`, `RentalSalesRevenueCategoryCode`, `ModelRevenueAttributionItem`, `ClassifiedRentalInvoiceRow`, `RentalSalesSeparationSummary`, `OWNED_ASSET_INVOICE_ATTRIBUTION_MAP`, `classifyRentalSalesInvoice`, `buildRentalSalesSeparationAndModelRevenue`, `allocateModelMonthRevenueToAssets`, `resolveUsefulLifeMonths` 외 7개
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 4`)**: `src/app/api/erp/assets/depreciation/route.ts`, `src/app/api/erp/assets/route.ts`, `src/app/api/erp/financial-report/financialStatementsBuilder.ts`, `src/lib/erpDepreciationSync.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 렌탈 매출세금계산서 4대 유형 분리, 모델별 매출 귀속 및 자산 월할 감가상각·폐기손실·Roll-Forward 스케줄을 산출하는 순수 계산 모듈

#### 4.8.10 `src/lib/erpDepreciationSync.ts`
- **규모 / 계층 / 메뉴ID**: 370줄 (12.2 KB) / `L8_DOMAIN_LIBS` / `RENTAL` / 대칭·연관 쌍: `src/lib/erpDepreciation.ts`
- **주요 Export 심볼**: `syncAllRentalAssetDepreciationLogs`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpDepreciation.ts`, `src/lib/erpSchemaCache.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/api/erp/assets/depreciation/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_asset_depreciation_logs`, `erp_rental_assets`, `erp_rental_products`, `erp_tax_invoices` · 시그널 없음
- **핵심 기능 명세**: runSchemaInitOnce 1회 스키마 보강 후 UNNEST 배치 UPSERT·UPDATE로 erp_asset_depreciation_logs 및 erp_rental_assets를 동기화하는 DB 동기화 서비스

#### 4.8.11 `src/lib/erpEmployeeSchema.ts`
- **규모 / 계층 / 메뉴ID**: 29줄 (1.2 KB) / `L8_DOMAIN_LIBS` / `ORGANIZATION` / 대칭·연관 쌍: `src/app/api/erp/employees/route.ts`
- **주요 Export 심볼**: `ensureEmployeeEmploymentColumns`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpSchemaCache.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 5`)**: `src/app/api/erp/employees/route.ts`, `src/app/api/erp/organization/batch/route.ts`, `src/app/api/erp/payroll/route.ts`, `src/app/api/erp/payroll/settlement/route.ts`, `src/app/api/erp/services/contracts/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_employees` · 시그널 없음
- **핵심 기능 명세**: runSchemaInitOnce 1회 캐싱으로 erp_employees 고용형태(employment_type) 및 계약 지급조건(contract_pay_basis, contract_pay_note) 컬럼을 멱등 초기화하는 서버 SSOT 모듈

#### 4.8.12 `src/lib/erpExpenseSchema.ts`
- **규모 / 계층 / 메뉴ID**: 36줄 (1.4 KB) / `L8_DOMAIN_LIBS` / `EXPENSE_RECEIPT` / 대칭·연관 쌍: `src/app/api/erp/expenses/route.ts`
- **주요 Export 심볼**: `ensureExpenseSchema`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpSchemaCache.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 3`)**: `src/app/api/erp/expenses/route.ts`, `src/app/api/erp/payroll/route.ts`, `src/app/api/erp/payroll/settlement/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_employees`, `erp_expense_receipts`, `erp_payroll_records` · 시그널 없음
- **핵심 기능 명세**: runSchemaInitOnce 1회 캐싱으로 erp_expense_receipts 테이블 및 급여 개인경비 정산 컬럼(personal_expense_amount)을 멱등 초기화하는 서버 SSOT 모듈

#### 4.8.13 `src/lib/erpFolderAccessClient.ts`
- **규모 / 계층 / 메뉴ID**: 214줄 (6.6 KB) / `L8_DOMAIN_LIBS` / `PAYROLL` / 대칭·연관 쌍: `src/app/erp/components/PayrollTab.tsx`
- **주요 Export 심볼**: `DirectoryPermissionState`, `isDirectoryPickerSupported`, `loadSavedPayrollDirectoryHandle`, `savePayrollDirectoryHandle`, `clearSavedPayrollDirectoryHandle`, `queryPayrollDirectoryPermission`, `ensurePayrollDirectoryWritePermission`, `pickAndSavePayrollDirectoryHandle`, `writeWorkbookToDesignatedFolder`, `downloadXlsxBytes`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 3`)**: `src/app/erp/components/PayrollTab.tsx`, `src/app/erp/components/payroll/PayrollSettlementFolderAndNotes.tsx`, `src/app/erp/components/payroll/PayrollTaxAccountantSubView.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: IndexedDB로 로컬 기준 폴더 핸들을 유지하고 지정된 연도·월 폴더 구조 하위에 엑셀 파일을 기록하는 브라우저 폴더 접근 헬퍼

#### 4.8.14 `src/lib/erpFormat.ts`
- **규모 / 계층 / 메뉴ID**: 215줄 (7.2 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `formatErpNumber`, `formatErpInputNumber`, `formatErpSignedInputNumber`, `toErpInputString`, `cleanErpNumber`, `formatErpCurrency`, `formatErpQty`, `SortDirection`, `SortState`, `ErpSortState`, `cycleErpSort`, `sortErpItems`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 81`)**: `src/app/erp/components/ApprovalInboxTab.tsx`, `src/app/erp/components/ApprovalRulesTab.tsx`, `src/app/erp/components/AssetManagementTab.tsx`, `src/app/erp/components/BankMatchingTab.tsx`, `src/app/erp/components/CloudShareTab.tsx`, `src/app/erp/components/ContractTaxInvoiceSection.tsx`, `src/app/erp/components/ExpenseReceiptTab.tsx`, `src/app/erp/components/FinancialReportTab.tsx`, `src/app/erp/components/ForkliftOptionAttachPanel.tsx`, `src/app/erp/components/ForkliftSpecEditor.tsx`, `src/app/erp/components/GovSupportIntelTab.tsx`, `src/app/erp/components/InboundRegTab.tsx`, `src/app/erp/components/LeaveApplyTab.tsx`, `src/app/erp/components/LeaveManageTab.tsx`, `src/app/erp/components/OrganizationTab.tsx`, `src/app/erp/components/OtManagementTab.tsx`, `src/app/erp/components/OutboundRegTab.tsx`, `src/app/erp/components/PartnerManagementTab.tsx`, `src/app/erp/components/PayrollTab.tsx`, `src/app/erp/components/PermissionsTab.tsx`, `src/app/erp/components/ProductManagementTab.tsx`, `src/app/erp/components/RentalBizDirectoryTab.tsx`, `src/app/erp/components/RentalMaintenanceTab.tsx`, `src/app/erp/components/SortableTh.tsx`, `src/app/erp/components/TradeTab.tsx`, `src/app/erp/components/WarrantyManagementTab.tsx`, `src/app/erp/components/assets/AssetAcquireModal.tsx`, `src/app/erp/components/assets/AssetDepreciationLedgerView.tsx`, `src/app/erp/components/assets/AssetDossierDrawer.tsx`, `src/app/erp/components/assets/AssetSummaryAndDetailTables.tsx`, `src/app/erp/components/bank-matching/BankLedgerGridAndSummary.tsx`, `src/app/erp/components/bank-matching/BankMatchModal.tsx`, `src/app/erp/components/bank-matching/ManualTransactionModal.tsx`, `src/app/erp/components/corporate-docs/CorporateDocVaultSubTab.tsx`, `src/app/erp/components/corporate-docs/TemplateStudioSubTab.tsx`, `src/app/erp/components/employment-contracts/EmploymentContractFormAndListPanel.tsx`, `src/app/erp/components/expenses/ExpenseCreateAndPreviewModals.tsx`, `src/app/erp/components/financial-report/FinancialDetailLedgerSection.tsx`, `src/app/erp/components/financial-report/FinancialStatementsBoard.tsx`, `src/app/erp/components/financial-report/MonthlyAccountMatrixSection.tsx`, `src/app/erp/components/organization/OrgTreeAndMemberGrid.tsx`, `src/app/erp/components/organization/ProfileCompensationAndLeaveSection.tsx`, `src/app/erp/components/organization/useOrganizationController.ts`, `src/app/erp/components/outbound/OutboundBillingAndLogsPanel.tsx`, `src/app/erp/components/overtime/OtRequestModal.tsx`, `src/app/erp/components/partners/BizStatusBatchModal.tsx`, `src/app/erp/components/partners/PartnerListPanel.tsx`, `src/app/erp/components/payroll/PayrollEditAndOcrModals.tsx`, `src/app/erp/components/payroll/PayrollLedgerSubView.tsx`, `src/app/erp/components/payroll/PayrollTaxAccountantSubView.tsx`, `src/app/erp/components/products/ProductDossierAndAddModal.tsx`, `src/app/erp/components/rental-biz-dir/PortalGuideModal.tsx`, `src/app/erp/components/rental-biz-dir/RentalBizToolbarAndGrid.tsx`, `src/app/erp/components/rental-maintenance/HoursWearAndVehicleStockTabs.tsx`, `src/app/erp/components/rental-maintenance/MaintenanceActivitiesAndPmSubTabs.tsx`, `src/app/erp/components/rental-maintenance/RentalMaintActivityModal.tsx`, `src/app/erp/components/rental-maintenance/RentalMaintStockVehicleModals.tsx`, `src/app/erp/components/rental/RentalAddContractModal.tsx`, `src/app/erp/components/rental/RentalAssetModelModals.tsx`, `src/app/erp/components/rental/RentalEditContractModal.tsx`, `src/app/erp/components/rental/RentalSubTabGrids.tsx`, `src/app/erp/components/rental/useRentalTabController.ts`, `src/app/erp/components/service/ProRataFormulaGuideBox.tsx`, `src/app/erp/components/service/ServiceAddContractModal.tsx`, `src/app/erp/components/service/ServiceBillingModal.tsx`, `src/app/erp/components/service/ServiceEditContractModal.tsx`, `src/app/erp/components/service/ServiceLedgersAndDocModal.tsx`, `src/app/erp/components/service/useServiceTabController.ts`, `src/app/erp/components/tax-invoice/TaxInvoiceReconcileModal.tsx`, `src/app/erp/components/tax-invoice/TaxKpiAndFilterBar.tsx`, `src/app/erp/components/tax-invoice/TaxLedgerSubTab.tsx`, `src/app/erp/components/tax-invoice/TaxUnissuedAndSyncSubTabs.tsx`, `src/app/erp/components/tax-invoice/useTaxInvoiceController.ts`, `src/app/erp/components/trade/TradeInventoryAndProductsSubTabs.tsx`, `src/app/erp/components/trade/TradeProductPurchaseModals.tsx`, `src/app/erp/components/trade/TradeSaleBillingModals.tsx`, `src/app/erp/components/trade/TradeSalesBillingSubTabs.tsx`, `src/app/erp/components/trade/tradeHelpers.ts`, `src/app/erp/components/warranty/WarrantyDossierAndAddModal.tsx`, `src/app/share/[code]/page.tsx`, `src/lib/erpHrLaborDomain.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 숫자·통화·수량 포맷팅, 정수 입력 정제 및 3단계 테이블 정렬(cycleErpSort, sortErpItems)을 제공하는 전사 공용 포맷·정렬 SSOT 모듈

#### 4.8.15 `src/lib/erpHrLaborDomain.ts`
- **규모 / 계층 / 메뉴ID**: 1133줄 (38.4 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: `src/lib/erpFormat.ts`
- **주요 Export 심볼**: `formatErpLeaveDays`, `LeaveTypeCode`, `LeaveTypeMeta`, `LEAVE_TYPE_LIST`, `LEAVE_TYPE_MAP`, `isNonDeductingLeaveType`, `getLeaveTypeLabel`, `calculateWeekdayCount`, `calculateAnnualLeaveEntitlement`, `isKoreanNonWorkingDay`, `OvertimeBreakdownResult`, `calculateOvertimeBreakdown` 외 16개
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpFormat.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 23`)**: `src/app/api/erp/employees/reset-leave/route.ts`, `src/app/api/erp/employees/route.ts`, `src/app/api/erp/employment-contracts/route.ts`, `src/app/api/erp/leaves/route.ts`, `src/app/api/erp/organization/batch/route.ts`, `src/app/api/erp/overtimes/route.ts`, `src/app/api/erp/payroll/route.ts`, `src/app/api/erp/payroll/settlement/route.ts`, `src/app/api/erp/services/contracts/route.ts`, `src/app/erp/components/LeaveApplyTab.tsx`, `src/app/erp/components/LeaveManageTab.tsx`, `src/app/erp/components/OtManagementTab.tsx`, `src/app/erp/components/organization/ProfileCompensationAndLeaveSection.tsx`, `src/app/erp/components/organization/organizationTypes.ts`, `src/app/erp/components/overtime/OtRequestModal.tsx`, `src/app/erp/components/payroll/PayrollTaxAccountantSubView.tsx`, `src/app/erp/components/service/ProRataFormulaGuideBox.tsx`, `src/app/erp/components/service/ServiceAddContractModal.tsx`, `src/app/erp/components/service/ServiceBillingModal.tsx`, `src/app/erp/components/service/ServiceEditContractModal.tsx`, `src/app/erp/components/service/serviceTypes.ts`, `src/app/erp/components/service/useServiceTabController.ts`, `src/lib/erpPayrollSettlementExcel.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 연차 휴가 유형·비례연차 부여·평일수 산출, 공휴일 판별, 초과근무 가산수당 및 209시간 주휴 입퇴사 일할계산을 제공하는 인사·노무 도메인 SSOT 모듈

#### 4.8.16 `src/lib/erpInoutTxService.ts`
- **규모 / 계층 / 메뉴ID**: 1185줄 (37.7 KB) / `L8_DOMAIN_LIBS` / `OUTBOUND_REG` / 대칭·연관 쌍: `src/app/api/erp/inout/route.ts`
- **주요 Export 심볼**: `InoutValidationError`, `computeMonthlyProRata`, `executeOutboundInoutTx`, `executeInboundInoutTx`, `executeBatchInboundInoutTx`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpContractTemplate.ts`, `src/lib/forkliftDomain.ts`, `src/lib/partnerStatusService.ts`, `src/lib/rentalFeeUtils.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/api/erp/inout/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_asset_hour_logs`, `erp_asset_inout_logs`, `erp_audit_logs`, `erp_forklift_warranties`, `erp_partners`, `erp_rental_assets`, `erp_rental_billings`, `erp_rental_contracts`, `erp_rental_products` · 시그널 없음
- **핵심 기능 명세**: 월할 일할계산(computeMonthlyProRata), UNNEST 배치 월별 청구 생성·갱신 기반 출고 트랜잭션(executeOutboundInoutTx) 및 입고 회수 트랜잭션(executeInboundInoutTx)을 제공

#### 4.8.17 `src/lib/erpMasterDataBus.ts`
- **규모 / 계층 / 메뉴ID**: 153줄 (4.1 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `MasterDataDomain`, `fetchCachedMasterData`, `invalidateMasterData`, `onMasterDataInvalidated`, `useMasterDataSync`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/erp/components/PartnerManagementTab.tsx`, `src/app/erp/components/rental/useRentalTabController.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 클라이언트 마스터 데이터 45초 메모리 캐싱, 중복 요청 병합, 도메인별 캐시 무효화 이벤트 발행 및 Keep-Alive 탭 동기화 훅을 제공하는 모듈

#### 4.8.18 `src/lib/erpMenuHistory.ts`
- **규모 / 계층 / 메뉴ID**: 165줄 (4.2 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `MenuHistoryEntry`, `MenuHistoryState`, `MAX_MENU_HISTORY`, `createMenuHistory`, `pushMenuHistory`, `stepMenuHistoryBack`, `stepMenuHistoryForward`, `pruneMenuHistoryByAllowed`, `canStepMenuBack`, `canStepMenuForward`, `getPrevMenuEntry`, `getNextMenuEntry`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/erp/useErpShellController.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: ERP 메뉴 방문 이력 스택(최대 50건)의 추가, 이전·다음 이동 및 허용 메뉴 집합 기준 이력 정리를 처리하는 순수 상태 머신 유틸

#### 4.8.19 `src/lib/erpOcrEngine.ts`
- **규모 / 계층 / 메뉴ID**: 436줄 (14.5 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: `src/lib/groqServerKey.ts`
- **주요 Export 심볼**: `GroqJsonOcrOptions`, `extractTextFromPdfBuffer`, `extractCleanJsonObject`, `callGroqJsonOcr`, `normalizeKoreanBankName`, `cleanBankAccountNo`, `formatBizRegNo`, `formatCorpRegNo`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/groqServerKey.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 6`)**: `src/app/api/erp/employment-contracts/ocr/route.ts`, `src/app/api/erp/expenses/route.ts`, `src/app/api/erp/partners/ocr-bank/route.ts`, `src/app/api/erp/partners/ocr-biz-cert/route.ts`, `src/app/api/erp/partners/ocr-card/route.ts`, `src/app/api/scm/ocr/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: PDF ToUnicode CMap 텍스트 해독, Groq LLM JSON 펜스 제거·재시도 파싱, 한국 은행명·계좌번호·사업자번호 정규화를 통합 제공하는 OCR 엔진 SSOT

#### 4.8.20 `src/lib/erpPayrollSettlementExcel.ts`
- **규모 / 계층 / 메뉴ID**: 752줄 (26.7 KB) / `L8_DOMAIN_LIBS` / `PAYROLL` / 대칭·연관 쌍: `src/app/api/erp/payroll/settlement/route.ts`
- **주요 Export 심볼**: `PayrollSettlementItem`, `PayrollSettlementNoteBlock`, `resolvePayrollFolderTokens`, `resolvePayrollFileName`, `dedupeSubpathAgainstRootName`, `ymdToExcelSerial`, `buildPayrollSettlementXlsxBytes`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpHrLaborDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 4`)**: `src/app/api/erp/payroll/settlement/route.ts`, `src/app/erp/components/PayrollTab.tsx`, `src/app/erp/components/payroll/PayrollSettlementFolderAndNotes.tsx`, `src/app/erp/components/payroll/PayrollTaxAccountantSubView.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 월별 세무사 전달용 지급내역 엑셀 통합문서 생성(SUM 수식·회계서식·하단 미사용 연차 블록) 및 연월 기반 폴더 경로·파일명 치환 유틸리티

#### 4.8.21 `src/lib/erpPayrollSettlementSchema.ts`
- **규모 / 계층 / 메뉴ID**: 35줄 (1.3 KB) / `L8_DOMAIN_LIBS` / `PAYROLL` / 대칭·연관 쌍: `src/app/api/erp/payroll/settlement/route.ts`
- **주요 Export 심볼**: `ensurePayrollSettlementSchema`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpSchemaCache.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/api/erp/payroll/route.ts`, `src/app/api/erp/payroll/settlement/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_payroll_settlements` · 시그널 없음
- **핵심 기능 명세**: runSchemaInitOnce 1회 캐싱으로 erp_payroll_settlements 월별 급여 정산관리 및 폴더 경로 설정 테이블을 멱등 초기화하는 서버 SSOT 모듈

#### 4.8.22 `src/lib/erpRbacGuard.ts`
- **규모 / 계층 / 메뉴ID**: 226줄 (6.1 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: `src/lib/erpSessionToken.ts`
- **주요 Export 심볼**: `invalidateRbacCache`, `getRolePermissionMap`, `RbacGuardResult`, `requireMenuPermission`, `logPiiReadAudit`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpSecurityAudit.ts`, `src/lib/erpSessionToken.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 8`)**: `src/app/api/erp/bank-matching/route.ts`, `src/app/api/erp/employment-contracts/route.ts`, `src/app/api/erp/expenses/route.ts`, `src/app/api/erp/financial-report/route.ts`, `src/app/api/erp/payroll/route.ts`, `src/app/api/erp/payroll/settlement/route.ts`, `src/app/api/erp/permissions/route.ts`, `src/app/api/erp/tax-invoices/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_role_permissions` · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 요청 세션 검증, erp_role_permissions 60초 캐시 기반 메뉴별 view·save·bill 권한 검사 및 PII 열람 감사로그 적재를 수행하는 API 가드

#### 4.8.23 `src/lib/erpRentalContractService.ts`
- **규모 / 계층 / 메뉴ID**: 537줄 (17.8 KB) / `L8_DOMAIN_LIBS` / `RENTAL` / 대칭·연관 쌍: `src/app/api/erp/rental/contracts/route.ts`
- **주요 Export 심볼**: `RentalItemAssignInput`, `ReservedRentalAsset`, `RentalContractRateTerms`, `normalizeRentalContractRows`, `resolveContractRateTerms`, `buildOptionAddonTaxRows`, `buildGroupedTaxItemsForContract`, `buildContractTaxSummaryTx`, `reserveRentalContractAssetsTx`, `assignAssetsToRentalContractBatchTx`, `syncPartnerTaxEmailsTx`, `releaseContractAssetsTx` 외 1개
- **정방향 의존 (`Out`)**: 내부 import `src/lib/forkliftDomain.ts`, `src/lib/rentalFeeUtils.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/api/erp/rental/contracts/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_asset_inout_logs`, `erp_partners`, `erp_rental_assets`, `erp_rental_contracts`, `erp_rental_products` · 시그널 없음
- **핵심 기능 명세**: 임대계약 자산 예약(LATERAL FOR UPDATE)·UNNEST 배치 출고 배정·반납 해제·거래처 세금계산서 수신이메일 동기화 및 과세 요약 생성을 수행하는 트랜잭션 서비스

#### 4.8.24 `src/lib/erpSchemaCache.ts`
- **규모 / 계층 / 메뉴ID**: 61줄 (2.5 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `runSchemaInitOnce`, `ensureErpCoreIndexes`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 20`)**: `src/app/api/erp/approvals/rules/route.ts`, `src/app/api/erp/cloud-shares/route.ts`, `src/app/api/erp/corporate-docs/route.ts`, `src/app/api/erp/employment-contracts/route.ts`, `src/app/api/erp/financial-report/route.ts`, `src/app/api/erp/gov-support/route.ts`, `src/app/api/erp/obsidian/route.ts`, `src/app/api/erp/partners/route.ts`, `src/app/api/erp/payroll/route.ts`, `src/app/api/erp/permissions/route.ts`, `src/app/api/erp/rental-directory/rentalDirectorySyncService.ts`, `src/app/api/erp/shareholder-registry/route.ts`, `src/app/api/erp/work-improvements/route.ts`, `src/lib/erpBankClosing.ts`, `src/lib/erpDepreciationSync.ts`, `src/lib/erpEmployeeSchema.ts`, `src/lib/erpExpenseSchema.ts`, `src/lib/erpPayrollSettlementSchema.ts`, `src/lib/erpSecurityAudit.ts`, `src/lib/partnerStatusService.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 프로세스 수명 동안 스키마 DDL 초기화를 키별 1회 실행으로 캐싱하고 erp_* 핵심 조회 테이블의 성능 인덱스를 멱등 생성하는 서버 유틸

#### 4.8.25 `src/lib/erpSecurityAudit.ts`
- **규모 / 계층 / 메뉴ID**: 215줄 (6.7 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `getClientIpFromRequest`, `isHttpsRequest`, `buildSessionCookieHeader`, `buildClearSessionCookieHeader`, `checkLoginRateLimit`, `recordLoginFailure`, `clearLoginFailures`, `getErpSessionFromRequest`, `ensureSecurityAuditSchema`, `SecurityAuditEventInput`, `logSecurityAuditEvent`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpSchemaCache.ts`, `src/lib/erpSessionToken.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 8`)**: `src/app/api/erp/auth/change-password/route.ts`, `src/app/api/erp/auth/login/route.ts`, `src/app/api/erp/auth/logout/route.ts`, `src/app/api/erp/auth/session/route.ts`, `src/app/api/erp/employees/route.ts`, `src/app/api/erp/organization/batch/route.ts`, `src/app/api/erp/shareholder-registry/route.ts`, `src/lib/erpRbacGuard.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_security_audit_logs` · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 클라이언트 IP 추출, 세션 쿠키 헤더 생성, IP·ID별 로그인 5회 실패 10분 잠금 제어 및 erp_security_audit_logs 감사로그 기록을 수행

#### 4.8.26 `src/lib/erpSessionToken.ts`
- **규모 / 계층 / 메뉴ID**: 143줄 (4.2 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: `src/lib/erpSecurityAudit.ts`
- **주요 Export 심볼**: `ERP_SESSION_COOKIE_NAME`, `ERP_SESSION_TTL_SECONDS`, `ErpSessionPayload`, `signErpSessionToken`, `verifyErpSessionToken`, `extractCookieValue`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 5`)**: `src/app/api/erp/auth/login/route.ts`, `src/app/api/erp/auth/session/route.ts`, `src/lib/erpRbacGuard.ts`, `src/lib/erpSecurityAudit.ts`, `src/middleware.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: Web Crypto HMAC-SHA256 기반 8시간 만료 ERP 세션 토큰 서명·검증 및 요청 Cookie 헤더 값 추출을 제공하는 Edge·Node 공용 모듈

#### 4.8.27 `src/lib/erpTaxReconcileEngine.ts`
- **규모 / 계층 / 메뉴ID**: 740줄 (27.9 KB) / `L8_DOMAIN_LIBS` / `TAX` / 대칭·연관 쌍: `src/app/api/erp/tax-invoices/reconcile/route.ts`
- **주요 Export 심볼**: `DAY_MS`, `CompanyAliasMatchResult`, `MatchScoreResult`, `InvoiceMatchPartitionItem`, `PartitionAutoMatchOutput`, `AutoMatchResultItem`, `LinkedBillingSyncTarget`, `parseIsoDayMs`, `extractPositiveIds`, `normalizeCompanyName`, `checkCompanyAliasMatch`, `computeMatchScore` 외 5개
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/api/erp/tax-invoices/reconcile/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_rental_billings`, `erp_service_billings`, `erp_trade_billings` · 시그널 없음
- **핵심 기능 명세**: 거래처 별칭 정규화, 세금계산서·통장 점수 산출, 부분합 다중매칭, 파티션 자동대사 엔진 및 청구대장 상태 일괄 동기화를 제공하는 서버 모듈

#### 4.8.28 `src/lib/forkliftDomain.ts`
- **규모 / 계층 / 메뉴ID**: 360줄 (12 KB) / `L8_DOMAIN_LIBS` / `RENTAL` / 대칭·연관 쌍: `src/lib/forkliftSchemaInit.ts`
- **주요 Export 심볼**: `ForkliftItemClass`, `ForkliftWarrantyStatus`, `FORKLIFT_ITEM_CLASS_OPTIONS`, `FORKLIFT_POWER_TYPES`, `FORKLIFT_MAST_TYPES`, `FORKLIFT_TIRE_TYPES`, `FORKLIFT_OPTION_GROUPS`, `FORKLIFT_PART_GROUPS`, `ForkliftSpecData`, `AttachedForkliftOption`, `normalizeItemClass`, `getItemClassLabel` 외 8개
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 43`)**: `src/app/api/erp/assets/route.ts`, `src/app/api/erp/products/route.ts`, `src/app/api/erp/rental/contracts/route.ts`, `src/app/api/erp/rental/maintenance/route.ts`, `src/app/api/erp/rental/operating-hours/route.ts`, `src/app/api/erp/rental/products/route.ts`, `src/app/api/erp/rental/vehicle-stocks/route.ts`, `src/app/api/erp/trade/products/route.ts`, `src/app/api/erp/trade/sales/route.ts`, `src/app/api/erp/warranties/claims/route.ts`, `src/app/api/erp/warranties/route.ts`, `src/app/erp/components/AssetManagementTab.tsx`, `src/app/erp/components/ForkliftOptionAttachPanel.tsx`, `src/app/erp/components/ForkliftSpecEditor.tsx`, `src/app/erp/components/InboundRegTab.tsx`, `src/app/erp/components/OutboundRegTab.tsx`, `src/app/erp/components/ProductManagementTab.tsx`, `src/app/erp/components/RentalMaintenanceTab.tsx`, `src/app/erp/components/TradeTab.tsx`, `src/app/erp/components/WarrantyManagementTab.tsx`, `src/app/erp/components/assets/AssetAcquireModal.tsx`, `src/app/erp/components/assets/AssetDossierDrawer.tsx`, `src/app/erp/components/assets/AssetSummaryAndDetailTables.tsx`, `src/app/erp/components/assets/assetTypes.ts`, `src/app/erp/components/outbound/OutboundBillingAndLogsPanel.tsx`, `src/app/erp/components/products/ProductDossierAndAddModal.tsx`, `src/app/erp/components/rental/RentalAddContractModal.tsx`, `src/app/erp/components/rental/RentalEditContractModal.tsx`, `src/app/erp/components/rental/RentalSubTabGrids.tsx`, `src/app/erp/components/rental/useRentalTabController.ts`, `src/app/erp/components/trade/TradeInventoryAndProductsSubTabs.tsx`, `src/app/erp/components/trade/TradeProductPurchaseModals.tsx`, `src/app/erp/components/trade/TradeSaleBillingModals.tsx`, `src/app/erp/components/trade/TradeSalesBillingSubTabs.tsx`, `src/app/erp/components/trade/tradeHelpers.ts`, `src/app/erp/components/warranty/WarrantyDossierAndAddModal.tsx`, `src/lib/erpInoutTxService.ts`, `src/lib/erpRentalContractService.ts`, `src/lib/rentalMaintPartStockTx.ts`, `src/lib/rentalMaintenanceDomain.ts`, `src/lib/rentalMaintenanceTxService.ts`, `src/lib/rentalOperatingHoursTxService.ts`, `src/lib/tradeInventoryDomain.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 지게차 완제품·옵션·부품 분류 상수, 제원 JSON 파싱·요약, 장착 옵션 금액 집계 및 보증 만료일·가동시간 기준 보증 상태 판정 함수를 제공

#### 4.8.29 `src/lib/forkliftSchemaInit.ts`
- **규모 / 계층 / 메뉴ID**: 113줄 (5 KB) / `L8_DOMAIN_LIBS` / `RENTAL` / 대칭·연관 쌍: `src/lib/forkliftDomain.ts`
- **주요 Export 심볼**: `FORKLIFT_DDL_STATEMENTS`, `ensureForkliftSchema`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 10`)**: `src/app/api/erp/assets/route.ts`, `src/app/api/erp/inout/route.ts`, `src/app/api/erp/products/route.ts`, `src/app/api/erp/rental/contracts/route.ts`, `src/app/api/erp/rental/products/route.ts`, `src/app/api/erp/trade/products/route.ts`, `src/app/api/erp/trade/sales/route.ts`, `src/app/api/erp/warranties/claims/route.ts`, `src/app/api/erp/warranties/route.ts`, `src/lib/rentalMaintenanceSchema.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_forklift_warranties`, `erp_forklift_warranty_claims`, `erp_rental_assets`, `erp_rental_contracts`, `erp_rental_products`, `erp_trade_products`, `erp_trade_sales` · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 매매·렌탈 제품·판매·자산·계약 테이블에 지게차 제원·옵션·보증 컬럼을 추가하고 보증·클레임 테이블을 멱등 생성하는 스키마 초기화 모듈

#### 4.8.30 `src/lib/forkliftWarrantyService.ts`
- **규모 / 계층 / 메뉴ID**: 219줄 (6.1 KB) / `L8_DOMAIN_LIBS` / `WARRANTY` / 대칭·연관 쌍: `src/app/api/erp/assets/route.ts`
- **주요 Export 심볼**: `ForkliftWarrantyUpsertInput`, `upsertForkliftWarrantiesBatchTx`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/api/erp/assets/route.ts`, `src/app/api/erp/trade/sales/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_forklift_warranties` · 시그널 없음
- **핵심 기능 명세**: 렌탈자산 취득(RENTAL_ASSET)과 유통판매(SALE) 경로의 차대번호 기준 보증카드 일괄 UPSERT(upsertForkliftWarrantiesBatchTx)를 수행하는 UNNEST 트랜잭션 SSOT 모듈

#### 4.8.31 `src/lib/groqServerKey.ts`
- **규모 / 계층 / 메뉴ID**: 39줄 (1.1 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `getGroqApiKey`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/piiCrypto.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/api/erp/payroll/ocr/route.ts`, `src/lib/erpOcrEngine.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_ai_intel_settings` · 시그널 없음
- **핵심 기능 명세**: 환경변수 GROQ_API_KEY 또는 erp_ai_intel_settings 암호화 키를 복호화해 5분 메모리 캐시로 제공하는 서버 전용 키 조회 모듈

#### 4.8.32 `src/lib/hangulSearch.ts`
- **규모 / 계층 / 메뉴ID**: 307줄 (9.6 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `CHOSUNG_LIST`, `COMPLEX_CONSONANT_MAP`, `decomposeComplexConsonants`, `HANGUL_BASE`, `HANGUL_END`, `isHangulSyllable`, `isChosungChar`, `getChosung`, `extractChosung`, `createHangulSearchRegex`, `containsChosung`, `HangulMatcher` 외 10개
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 22`)**: `src/app/erp/components/AssetManagementTab.tsx`, `src/app/erp/components/BankMatchingTab.tsx`, `src/app/erp/components/InboundRegTab.tsx`, `src/app/erp/components/OutboundRegTab.tsx`, `src/app/erp/components/PartnerManagementTab.tsx`, `src/app/erp/components/ProductManagementTab.tsx`, `src/app/erp/components/SearchSelectCombobox.tsx`, `src/app/erp/components/TradeTab.tsx`, `src/app/erp/components/WarrantyManagementTab.tsx`, `src/app/erp/components/corporate-docs/CorporateDocVaultSubTab.tsx`, `src/app/erp/components/employment-contracts/EmploymentContractFormAndListPanel.tsx`, `src/app/erp/components/rental/RentalSubTabGrids.tsx`, `src/app/erp/components/rental/useRentalTabController.ts`, `src/app/erp/components/service/ServiceLedgersAndDocModal.tsx`, `src/app/erp/components/service/useServiceTabController.ts`, `src/app/erp/components/tax-invoice/useTaxInvoiceController.ts`, `src/app/erp/components/trade/tradeHelpers.ts`, `src/app/scm/components/orderer/OrdererInboundHistView.tsx`, `src/app/scm/components/orderer/OrdererInboundView.tsx`, `src/app/scm/components/orderer/OrdererListView.tsx`, `src/app/scm/components/orderer/OrdererNewOrderView.tsx`, `src/lib/tradeInventoryDomain.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 복자음 분해, 초성 추출, 정규식 매처 캐싱, 다중 토큰 AND 통합검색, 거래처명 정제 및 가나다순 정렬을 수행하는 한글 초성 검색 유틸

#### 4.8.33 `src/lib/hrAnnualLeaveExcel.ts`
- **규모 / 계층 / 메뉴ID**: 205줄 (6.3 KB) / `L8_DOMAIN_LIBS` / `HR_APPROVAL` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopLeavePromotionPanel.tsx`
- **주요 Export 심볼**: `downloadAnnualLeaveTemplateXlsx`, `ParsedAnnualLeaveUpdateRow`, `ParsedAnnualLeaveUploadResult`, `parseAnnualLeaveUploadXlsx`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/hr/components/desktop/DesktopLeavePromotionPanel.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 회계연도 기준 전 임직원 연차 일괄 업데이트용 엑셀 양식(입사연도·근속·법정참고연차 포함) 생성 및 업로드 파일 파싱 유틸리티

#### 4.8.34 `src/lib/hrApprovalLineResolver.ts`
- **규모 / 계층 / 메뉴ID**: 593줄 (17.4 KB) / `L8_DOMAIN_LIBS` / `HR_APPROVAL_INBOX` / 대칭·연관 쌍: `src/app/api/hr/approval-lines/route.ts`
- **주요 Export 심볼**: `parseApprovalLineSteps`, `parseRequestApprovalSteps`, `seedSampleApprovalLineTemplates`, `ensureDefaultApprovalLineTemplates`, `SubmitterContext`, `loadSubmitterContext`, `isTemplateEligibleForSubmitter`, `resolveApprovalLineSteps`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/api/hr/approval-lines/route.ts`, `src/app/api/hr/requests/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_approval_line_templates`, `hr_sa_companies`, `hr_sa_departments`, `hr_sa_employees` · 시그널 없음
- **핵심 기능 명세**: 사전 설계 결재선 템플릿의 제한조건(전사·회사·부서·팀원/팀장) 판별 및 1차·2차·3차 실제 결재권자(팀장·인사담당자·대표이사·타부서장·특정인) 해석을 담당하는 서버 도메인 모듈

#### 4.8.35 `src/lib/hrClientApi.ts`
- **규모 / 계층 / 메뉴ID**: 146줄 (4.4 KB) / `L8_DOMAIN_LIBS` / `HR_SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `hrApiFetch`, `exportHrRowsToXlsx`, `formatKrCurrency`, `readHrDocumentFileAsDataUrl`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 31`)**: `src/app/hr/components/desktop/DesktopAnnualLeaveRenewModal.tsx`, `src/app/hr/components/desktop/DesktopApprovalInboxView.tsx`, `src/app/hr/components/desktop/DesktopApprovalLineDesignPanel.tsx`, `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/desktop/DesktopCompanyManagePanel.tsx`, `src/app/hr/components/desktop/DesktopContractCertView.tsx`, `src/app/hr/components/desktop/DesktopDepartmentApproverPanel.tsx`, `src/app/hr/components/desktop/DesktopLeaveCalendarDashboard.tsx`, `src/app/hr/components/desktop/DesktopLeaveHistoryPanel.tsx`, `src/app/hr/components/desktop/DesktopLeavePromotionPanel.tsx`, `src/app/hr/components/desktop/DesktopNoticeBoardRoomView.tsx`, `src/app/hr/components/desktop/DesktopOrgDirectoryView.tsx`, `src/app/hr/components/desktop/DesktopPayrollSlipView.tsx`, `src/app/hr/components/desktop/DesktopPermissionAdminView.tsx`, `src/app/hr/components/desktop/DesktopPersonnelMovementPanel.tsx`, `src/app/hr/components/desktop/DesktopRegulationRevisionEditor.tsx`, `src/app/hr/components/desktop/DesktopRegulationView.tsx`, `src/app/hr/components/desktop/DesktopScheduleLocationView.tsx`, `src/app/hr/components/desktop/DesktopWeeklyApprovalView.tsx`, `src/app/hr/components/desktop/DesktopWorkLocationAssignPanel.tsx`, `src/app/hr/components/desktop/HrLoginScreen.tsx`, `src/app/hr/components/mobile/MobileBoardTab.tsx`, `src/app/hr/components/mobile/MobileDocsAndOrgTab.tsx`, `src/app/hr/components/mobile/MobileLocationManageSection.tsx`, `src/app/hr/components/mobile/MobilePunchTab.tsx`, `src/app/hr/components/mobile/MobileRegulationSection.tsx`, `src/app/hr/components/mobile/MobileRequestTab.tsx`, `src/app/hr/components/shared/HrAccountSwitchModal.tsx`, `src/app/hr/components/shared/HrChangePasswordModal.tsx`, `src/app/hr/page.tsx`, `src/lib/hrWebAuthnClient.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 독립 인사·근태 클라이언트 fetch 오류 검증 래퍼(hrApiFetch), SheetJS 기반 엑셀(.xlsx) 내보내기(exportHrRowsToXlsx) 및 원화 통화 포맷 함수를 제공하는 유틸 모듈

#### 4.8.36 `src/lib/hrContractTemplates.ts`
- **규모 / 계층 / 메뉴ID**: 447줄 (32 KB) / `L8_DOMAIN_LIBS` / `HR_CONTRACTS_CERTS` / 대칭·연관 쌍: `src/app/api/hr/contracts/route.ts`
- **주요 Export 심볼**: `OfficialHrContractTemplateDef`, `OFFICIAL_HR_CONTRACT_TEMPLATES`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/lib/hrStandaloneSchema.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 본사 정규직, 매장 정규직(수습), 변경계약서, 파트타임, 일용근로계약서 5종 및 비밀유지서약서(NDA) 1종 표준 양식 본문과 치환 변수를 정의하는 SSOT 모듈

#### 4.8.37 `src/lib/hrEmployeeImportService.ts`
- **규모 / 계층 / 메뉴ID**: 329줄 (10.7 KB) / `L8_DOMAIN_LIBS` / `HR_ORG_DIRECTORY` / 대칭·연관 쌍: `src/app/api/hr/organization/route.ts`
- **주요 Export 심볼**: `HrEmployeeImportRow`, `HrEmployeeImportResult`, `importHrEmployeesForCompany`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneDomain.ts`, `src/lib/piiCrypto.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/api/hr/organization/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_companies`, `hr_sa_departments`, `hr_sa_employees`, `hr_sa_work_locations`, `hr_sa_work_schedules` · 시그널 없음
- **핵심 기능 명세**: 본사·자회사별 임직원 엑셀 일괄 업로드 트랜잭션 서비스. 사원코드 기준 UPSERT, 회사별 부서 자동 생성, 근무지 매칭 및 주민번호·계좌번호 마스킹 저장을 수행한다.

#### 4.8.38 `src/lib/hrRegulationDomain.ts`
- **규모 / 계층 / 메뉴ID**: 593줄 (19.2 KB) / `L8_DOMAIN_LIBS` / `HR_REGULATION` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopRegulationRevisionEditor.tsx`
- **주요 Export 심볼**: `formatParagraphMark`, `formatArticleLabel`, `formatArticleHeading`, `regulationPartOf`, `newClauseRowKey`, `escapeHtml`, `HrArticleGroup`, `groupByArticle`, `diffClauses`, `HrDiffPart`, `wordDiff`, `splitKeywords` 외 16개
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrRegulationTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 6`)**: `src/app/hr/components/desktop/DesktopRegulationRevisionEditor.tsx`, `src/app/hr/components/desktop/DesktopRegulationView.tsx`, `src/app/hr/components/mobile/MobileRegulationSection.tsx`, `src/app/hr/components/shared/HrRegulationCompareTable.tsx`, `src/lib/hrRegulationExcel.ts`, `src/lib/hrRegulationPdf.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 조문 라벨, 조 단위 묶음, 신구 조문 대조(diff), 단어 단위 변경 표시, 조·항 추가·삭제·번호 이동 편집 함수 및 출력·PDF용 HTML 블록을 생성하는 순수 함수 모듈

#### 4.8.39 `src/lib/hrRegulationExcel.ts`
- **규모 / 계층 / 메뉴ID**: 317줄 (9.9 KB) / `L8_DOMAIN_LIBS` / `HR_REGULATION` / 대칭·연관 쌍: `src/app/hr/components/desktop/DesktopRegulationView.tsx`
- **주요 Export 심볼**: `exportRegulationClausesToXlsx`, `downloadRegulationTemplateXlsx`, `ParsedRegulationExcelResult`, `parseRegulationXlsxFile`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrRegulationDomain.ts`, `src/lib/hrRegulationTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/hr/components/desktop/DesktopRegulationRevisionEditor.tsx`, `src/app/hr/components/desktop/DesktopRegulationView.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 규정 조문 엑셀 내보내기, 업로드 양식 내려받기 및 신규·개정 규정 엑셀 파싱(행키·조항 매칭)을 처리하는 클라이언트 유틸리티

#### 4.8.40 `src/lib/hrRegulationPdf.ts`
- **규모 / 계층 / 메뉴ID**: 139줄 (4.4 KB) / `L8_DOMAIN_LIBS` / `HR_REGULATION` / 대칭·연관 쌍: `src/lib/hrRegulationDomain.ts`
- **주요 Export 심볼**: `HrPdfOptions`, `downloadRegulationPdf`, `printRegulationHtml`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrRegulationDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/hr/components/desktop/DesktopRegulationRevisionEditor.tsx`, `src/app/hr/components/desktop/DesktopRegulationView.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 규정 전문과 신구 조문 대조표를 A4 쪽 단위로 나누어 PDF(jsPDF·html2canvas)로 내려받고 인쇄 창을 여는 클라이언트 모듈

#### 4.8.41 `src/lib/hrRegulationTypes.ts`
- **규모 / 계층 / 메뉴ID**: 116줄 (2.7 KB) / `L8_DOMAIN_LIBS` / `HR_REGULATION` / 대칭·연관 쌍: `src/app/api/hr/regulations/route.ts`
- **주요 Export 심볼**: `HrRegulationVersionStatus`, `HR_REGULATION_VERSION_STATUS_LABELS`, `HrRegulationSummary`, `HrRegulationClause`, `HrRegulationVersion`, `HrRegulationHead`, `HrRegulationDetail`, `HrRegulationSearchHit`, `HrClauseChangeStatus`, `HR_CLAUSE_CHANGE_LABELS`, `HrClauseDiffItem`, `HrClauseDiffResult`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 7`)**: `src/app/api/hr/regulations/route.ts`, `src/app/hr/components/desktop/DesktopRegulationRevisionEditor.tsx`, `src/app/hr/components/desktop/DesktopRegulationView.tsx`, `src/app/hr/components/mobile/MobileRegulationSection.tsx`, `src/app/hr/components/shared/HrRegulationCompareTable.tsx`, `src/lib/hrRegulationDomain.ts`, `src/lib/hrRegulationExcel.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 규정·차수·조문 행(규정명, 조, 항, 명칭, 내용, 시행일, 삭제여부) 타입과 신구 조문 대조 결과 타입 및 차수 상태 라벨을 정의하는 모듈

#### 4.8.42 `src/lib/hrStandaloneDomain.ts`
- **규모 / 계층 / 메뉴ID**: 841줄 (26.5 KB) / `L8_DOMAIN_LIBS` / `HR_SHARED` / 대칭·연관 쌍: `src/lib/hrStandaloneTypes.ts`
- **주요 Export 심볼**: `calculateHaversineMeters`, `normalizeClientIp`, `toIpWildcardBand`, `matchesAllowedIp`, `AttendanceVerifyEvaluation`, `evaluateAttendanceVerification`, `parseHmToMinutes`, `computeSpanNetMinutes`, `EffectiveWorkRuleInput`, `EffectiveWorkRule`, `resolveEffectiveWorkRule`, `calculateNightMinutes` 외 14개
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 28`)**: `src/app/api/hr/attendance/route.ts`, `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/contracts/route.ts`, `src/app/api/hr/leaves/route.ts`, `src/app/api/hr/movements/route.ts`, `src/app/api/hr/organization/route.ts`, `src/app/api/hr/payroll/route.ts`, `src/app/api/hr/requests/route.ts`, `src/app/api/hr/weekly-approvals/route.ts`, `src/app/hr/components/desktop/DesktopAnnualLeaveRenewModal.tsx`, `src/app/hr/components/desktop/DesktopApprovalInboxView.tsx`, `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/desktop/DesktopContractCertView.tsx`, `src/app/hr/components/desktop/DesktopLeaveCalendarDashboard.tsx`, `src/app/hr/components/desktop/DesktopLeaveHistoryPanel.tsx`, `src/app/hr/components/desktop/DesktopOrgDirectoryView.tsx`, `src/app/hr/components/desktop/DesktopPersonnelMovementPanel.tsx`, `src/app/hr/components/desktop/DesktopScheduleLocationView.tsx`, `src/app/hr/components/desktop/DesktopWeeklyApprovalView.tsx`, `src/app/hr/components/mobile/MobileDocsAndOrgTab.tsx`, `src/app/hr/components/mobile/MobileLocationManageSection.tsx`, `src/app/hr/components/mobile/MobilePunchTab.tsx`, `src/app/hr/components/mobile/MobileRecordsTab.tsx`, `src/app/hr/components/mobile/MobileRequestTab.tsx`, `src/app/hr/page.tsx`, `src/lib/hrEmployeeImportService.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/hrWeeklyApprovalService.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: Haversine GPS 거리 계산, 공인IP 패턴 매칭, 출퇴근 인증 판정, 근로시간·연차 차감일수 산출, 4대보험·원천세 급여 계산 및 계약서 변수 치환을 수행하는 순수 도메인 모듈

#### 4.8.43 `src/lib/hrStandaloneSchema.ts`
- **규모 / 계층 / 메뉴ID**: 1124줄 (66.6 KB) / `L8_DOMAIN_LIBS` / `HR_SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `HR_WORKPLACE_ROOT_CODE`, `syncWorkLocationDepartments`, `ensureHrStandaloneSchema`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrContractTemplates.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/piiCrypto.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 22`)**: `src/app/api/hr/approval-lines/route.ts`, `src/app/api/hr/attendance/route.ts`, `src/app/api/hr/auth/change-password/route.ts`, `src/app/api/hr/auth/login/route.ts`, `src/app/api/hr/auth/logout/route.ts`, `src/app/api/hr/auth/session/route.ts`, `src/app/api/hr/auth/switch/route.ts`, `src/app/api/hr/board/route.ts`, `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/contracts/route.ts`, `src/app/api/hr/leave-promotions/route.ts`, `src/app/api/hr/leaves/route.ts`, `src/app/api/hr/movements/route.ts`, `src/app/api/hr/organization/route.ts`, `src/app/api/hr/payroll/route.ts`, `src/app/api/hr/permissions/route.ts`, `src/app/api/hr/regulations/route.ts`, `src/app/api/hr/requests/route.ts`, `src/app/api/hr/rooms/route.ts`, `src/app/api/hr/schedules/route.ts`, `src/app/api/hr/settings/route.ts`, `src/app/api/hr/webauthn/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_approval_line_templates`, `hr_sa_attendance_logs`, `hr_sa_board_posts`, `hr_sa_board_reads`, `hr_sa_certificates`, `hr_sa_companies`, `hr_sa_contract_templates`, `hr_sa_contracts`, `hr_sa_departments`, `hr_sa_device_change_logs`, `hr_sa_employee_documents`, `hr_sa_employees`, `hr_sa_employment_policies`, `hr_sa_leave_promotions`, `hr_sa_leave_reset_logs`, `hr_sa_meeting_rooms`, `hr_sa_payrolls`, `hr_sa_permission_group_menus`, `hr_sa_permission_groups`, `hr_sa_personnel_movements`, `hr_sa_punch_attempt_logs`, `hr_sa_regulation_clauses`, `hr_sa_regulation_versions`, `hr_sa_regulations`, `hr_sa_requests`, `hr_sa_room_bookings`, `hr_sa_settings`, `hr_sa_webauthn_challenges`, `hr_sa_webauthn_credentials`, `hr_sa_weekly_approvals`, `hr_sa_work_locations`, `hr_sa_work_schedules` · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 기존 erp_* 테이블과 분리된 hr_sa_* 14개 PostgreSQL 테이블·인덱스 멱등 생성 및 부서·스케줄·근무지·테스트 계정·근태·공지·계약·급여 초기 시드를 초기화하는 서버 모듈

#### 4.8.44 `src/lib/hrStandaloneSession.ts`
- **규모 / 계층 / 메뉴ID**: 192줄 (5.9 KB) / `L8_DOMAIN_LIBS` / `HR_AUTH` / 대칭·연관 쌍: `src/lib/erpSessionToken.ts`
- **주요 Export 심볼**: `HR_SESSION_COOKIE_NAME`, `HR_SESSION_TTL_SECONDS`, `HrSessionPayload`, `signHrSessionToken`, `verifyHrSessionToken`, `extractHrCookieValue`, `getHrSessionFromRequest`, `buildHrSessionSetCookieHeader`, `buildHrSessionClearCookieHeader`, `extractHrRequestClientIp`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 24`)**: `src/app/api/hr/approval-lines/route.ts`, `src/app/api/hr/attendance/route.ts`, `src/app/api/hr/auth/change-password/route.ts`, `src/app/api/hr/auth/login/route.ts`, `src/app/api/hr/auth/logout/route.ts`, `src/app/api/hr/auth/session/route.ts`, `src/app/api/hr/auth/switch/route.ts`, `src/app/api/hr/board/route.ts`, `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/contracts/route.ts`, `src/app/api/hr/leave-promotions/route.ts`, `src/app/api/hr/leaves/route.ts`, `src/app/api/hr/movements/route.ts`, `src/app/api/hr/organization/route.ts`, `src/app/api/hr/payroll/route.ts`, `src/app/api/hr/permissions/route.ts`, `src/app/api/hr/regulations/route.ts`, `src/app/api/hr/requests/route.ts`, `src/app/api/hr/rooms/route.ts`, `src/app/api/hr/schedules/route.ts`, `src/app/api/hr/settings/route.ts`, `src/app/api/hr/webauthn/route.ts`, `src/app/api/hr/weekly-approvals/route.ts`, `src/middleware.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 독립 인사·근태 웹앱 전용 HMAC-SHA256 세션 토큰(dragonrpa_hr_session) 서명·검증, 쿠키 헤더 생성 및 클라이언트 공인IP 추출을 제공하는 보안 모듈

#### 4.8.45 `src/lib/hrStandaloneTypes.ts`
- **규모 / 계층 / 메뉴ID**: 964줄 (24.2 KB) / `L8_DOMAIN_LIBS` / `HR_SHARED` / 대칭·연관 쌍: `src/lib/hrStandaloneDomain.ts`
- **주요 Export 심볼**: `HrRoleCode`, `HrEmploymentStatus`, `HrEmploymentType`, `HrWageType`, `HrOvertimeStatus`, `HrRuleSource`, `HrScheduleType`, `HrPunchType`, `HrVerifyStatus`, `HrVerifyMethod`, `HrDeptAttendanceMode`, `HR_DEPT_ATTENDANCE_MODE_LABELS` 외 79개
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 52`)**: `src/app/api/hr/approval-lines/route.ts`, `src/app/api/hr/attendance/route.ts`, `src/app/api/hr/auth/login/route.ts`, `src/app/api/hr/auth/session/route.ts`, `src/app/api/hr/auth/switch/route.ts`, `src/app/api/hr/board/route.ts`, `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/contracts/route.ts`, `src/app/api/hr/leave-promotions/route.ts`, `src/app/api/hr/leaves/route.ts`, `src/app/api/hr/movements/route.ts`, `src/app/api/hr/organization/route.ts`, `src/app/api/hr/payroll/route.ts`, `src/app/api/hr/permissions/route.ts`, `src/app/api/hr/requests/route.ts`, `src/app/api/hr/rooms/route.ts`, `src/app/api/hr/schedules/route.ts`, `src/app/api/hr/settings/route.ts`, `src/app/api/hr/webauthn/route.ts`, `src/app/api/hr/weekly-approvals/route.ts`, `src/app/hr/components/desktop/DesktopAnnualLeaveRenewModal.tsx`, `src/app/hr/components/desktop/DesktopApprovalInboxView.tsx`, `src/app/hr/components/desktop/DesktopApprovalLineDesignPanel.tsx`, `src/app/hr/components/desktop/DesktopAttendanceLedgerView.tsx`, `src/app/hr/components/desktop/DesktopCompanyManagePanel.tsx`, `src/app/hr/components/desktop/DesktopContractCertView.tsx`, `src/app/hr/components/desktop/DesktopDepartmentApproverPanel.tsx`, `src/app/hr/components/desktop/DesktopLeaveCalendarDashboard.tsx`, `src/app/hr/components/desktop/DesktopLeaveHistoryPanel.tsx`, `src/app/hr/components/desktop/DesktopLeavePromotionPanel.tsx`, `src/app/hr/components/desktop/DesktopNoticeBoardRoomView.tsx`, `src/app/hr/components/desktop/DesktopOrgDirectoryView.tsx`, `src/app/hr/components/desktop/DesktopPayrollSlipView.tsx`, `src/app/hr/components/desktop/DesktopPermissionAdminView.tsx`, `src/app/hr/components/desktop/DesktopPersonnelMovementPanel.tsx`, `src/app/hr/components/desktop/DesktopScheduleLocationView.tsx`, `src/app/hr/components/desktop/DesktopWeeklyApprovalView.tsx`, `src/app/hr/components/desktop/DesktopWorkLocationAssignPanel.tsx`, `src/app/hr/components/mobile/HrMobileAppShell.tsx`, `src/app/hr/components/mobile/MobileBoardTab.tsx`, `src/app/hr/components/mobile/MobileDocsAndOrgTab.tsx`, `src/app/hr/components/mobile/MobileLocationManageSection.tsx`, `src/app/hr/components/mobile/MobilePunchTab.tsx`, `src/app/hr/components/mobile/MobileRecordsTab.tsx`, `src/app/hr/components/mobile/MobileRequestTab.tsx`, `src/app/hr/components/shared/HrAccountSwitchModal.tsx`, `src/app/hr/page.tsx`, `src/lib/hrAnnualLeaveExcel.ts`, `src/lib/hrApprovalLineResolver.ts`, `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneSession.ts`, `src/lib/hrWeeklyApprovalService.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 독립 인사·근태 웹앱 전 계층 공용 타입·상수·한글 레이블 매핑 및 부트스트랩 응답 인터페이스(HrBootstrapPayload)를 정의하는 SSOT 모듈

#### 4.8.46 `src/lib/hrWebAuthnClient.ts`
- **규모 / 계층 / 메뉴ID**: 276줄 (8.7 KB) / `L8_DOMAIN_LIBS` / `HR_MOBILE_PWA` / 대칭·연관 쌍: `src/app/api/hr/webauthn/route.ts`
- **주요 Export 심볼**: `getOrCreateHrDeviceUid`, `isWebAuthnSupported`, `HrBiometricDeviceOs`, `detectBiometricDeviceOs`, `checkDeviceBiometricAvailable`, `registerHrBiometricDevice`, `verifyHrBiometricForPunch`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrClientApi.ts` · 호출 API `/api/hr/webauthn`
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/hr/components/mobile/MobileDocsAndOrgTab.tsx`, `src/app/hr/components/mobile/MobilePunchTab.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 삼성 갤럭시 지문 및 애플 아이폰 Face ID·Touch ID 출퇴근·근로계약 본인확인을 위한 브라우저 WebAuthn(navigator.credentials) 등록·검증 클라이언트 모듈

#### 4.8.47 `src/lib/hrWeeklyApprovalService.ts`
- **규모 / 계층 / 메뉴ID**: 461줄 (14.9 KB) / `L8_DOMAIN_LIBS` / `HR_ATTENDANCE_LEDGER` / 대칭·연관 쌍: `src/app/api/hr/weekly-approvals/route.ts`
- **주요 Export 심볼**: `getKstWeekRange`, `getKstPreviousWeekRange`, `shiftWeekStart`, `countInclusiveCalendarDays`, `computeSubstituteLeaveStatus`, `buildWeeklyApprovalRows`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/hrStandaloneDomain.ts`, `src/lib/hrStandaloneTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 4`)**: `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/leaves/route.ts`, `src/app/api/hr/requests/route.ts`, `src/app/api/hr/weekly-approvals/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `hr_sa_attendance_logs`, `hr_sa_companies`, `hr_sa_departments`, `hr_sa_employees`, `hr_sa_requests`, `hr_sa_weekly_approvals` · 시그널 없음
- **핵심 기능 명세**: 주간 팀장 승인 조직의 1주 단위 근무일수·휴일근무 집계 및 지난 1주 근로일 5일 초과 여부에 따른 대체휴무 가용일수·신청 자격 산출 도메인 서비스

#### 4.8.48 `src/lib/ibkBankParser.ts`
- **규모 / 계층 / 메뉴ID**: 447줄 (14.6 KB) / `L8_DOMAIN_LIBS` / `BANK_MATCHING` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `ParsedBankTransaction`, `BankImportMeta`, `parseXlsxBufferToRows`, `decodeTextBuffer`, `parseCsvOrTsvTextToRows`, `extractBankTransactionsFromRows`, `parseBankFileBuffer`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 4`)**: `src/app/api/erp/bank-matching/route.ts`, `src/app/api/erp/financial-report/route.ts`, `src/app/api/erp/tax-invoices/hometax/route.ts`, `src/lib/erpBankReconcileService.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: IBK기업은행 XLSX(ZIP)·CSV·TSV·HTML 표 파일을 디코딩·파싱하여 계좌 메타데이터와 중복 방지 txHash 포함 입출금 거래 내역을 추출

#### 4.8.49 `src/lib/partnerStatusClient.ts`
- **규모 / 계층 / 메뉴ID**: 158줄 (5.1 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: `src/lib/partnerStatusService.ts`
- **주요 Export 심볼**: `NtsBizState`, `PartnerStatusType`, `PartnerTradeCheckTarget`, `PartnerTradeBlockInfo`, `normalizeBizNoDigits`, `formatBizNoHyphen`, `isPartnerTradeBlocked`, `getPartnerTradeBlockInfo`, `findBlockedPartnerMatch`, `getNtsBizStateBadgeLabel`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 16`)**: `src/app/api/erp/partners/check-biz-status/route.ts`, `src/app/erp/components/OutboundRegTab.tsx`, `src/app/erp/components/TradeTab.tsx`, `src/app/erp/components/partners/BizCertOcrModal.tsx`, `src/app/erp/components/partners/BizStatusBatchModal.tsx`, `src/app/erp/components/partners/PartnerDocViewerModal.tsx`, `src/app/erp/components/partners/PartnerDossierPanel.tsx`, `src/app/erp/components/partners/PartnerFormModal.tsx`, `src/app/erp/components/partners/PartnerListPanel.tsx`, `src/app/erp/components/partners/partnerPdfUtils.ts`, `src/app/erp/components/partners/usePartnerDocAndNtsActions.ts`, `src/app/erp/components/rental/useRentalTabController.ts`, `src/app/erp/components/service/useServiceTabController.ts`, `src/app/erp/components/tax-invoice/useTaxInvoiceController.ts`, `src/app/erp/components/trade/tradeHelpers.ts`, `src/lib/partnerStatusService.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 사업자번호 정규화, 거래처·국세청 휴폐업 상태 기반 거래차단 판별, 배지 메타정보 생성 및 차단 거래처 매칭을 제공하는 클라이언트·서버 공용 모듈

#### 4.8.50 `src/lib/partnerStatusService.ts`
- **규모 / 계층 / 메뉴ID**: 304줄 (9.9 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: `src/lib/partnerStatusClient.ts`
- **주요 Export 심볼**: `NtsBizStatusResult`, `PartnerTradeBlockedError`, `ensurePartnerStatusSchema`, `parseHomeTaxStatusPayload`, `queryNtsBizStatusSingle`, `queryNtsBizStatusBatch`, `assertPartnerTradable`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/erpSchemaCache.ts`, `src/lib/partnerStatusClient.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 9`)**: `src/app/api/erp/inout/route.ts`, `src/app/api/erp/partners/check-biz-status/route.ts`, `src/app/api/erp/partners/route.ts`, `src/app/api/erp/rental/contracts/route.ts`, `src/app/api/erp/services/contracts/route.ts`, `src/app/api/erp/tax-invoices/route.ts`, `src/app/api/erp/trade/purchases/route.ts`, `src/app/api/erp/trade/sales/route.ts`, `src/lib/erpInoutTxService.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_partners` · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: erp_partners 국세청 상태 컬럼 보강, 홈택스 사업자 상태 단건·배치 조회 파싱 및 거래 생성 전 차단 거래처 검증 예외 발생을 수행하는 서버 모듈

#### 4.8.51 `src/lib/piiCrypto.ts`
- **규모 / 계층 / 메뉴ID**: 185줄 (7 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `isEncryptedPii`, `encryptPii`, `decryptPii`, `hmacPiiBlindIndex`, `maskResidentRegNo`, `maskBankAccount`, `maskPhone`, `hashPassword`, `verifyPassword`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 17`)**: `src/app/api/erp/auth/change-password/route.ts`, `src/app/api/erp/auth/login/route.ts`, `src/app/api/erp/employees/route.ts`, `src/app/api/erp/employment-contracts/route.ts`, `src/app/api/erp/gov-support/route.ts`, `src/app/api/erp/organization/batch/route.ts`, `src/app/api/erp/partners/route.ts`, `src/app/api/erp/payroll/route.ts`, `src/app/api/erp/rental-directory/route.ts`, `src/app/api/erp/shareholder-registry/route.ts`, `src/app/api/hr/auth/change-password/route.ts`, `src/app/api/hr/auth/login/route.ts`, `src/app/api/hr/organization/route.ts`, `src/lib/groqServerKey.ts`, `src/lib/hrEmployeeImportService.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/r2ErpVault.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: AES-256-GCM 개인정보 암복호화, HMAC-SHA256 블라인드 인덱스, 주민번호·계좌·전화 마스킹 및 scrypt 비밀번호 해시·검증을 제공

#### 4.8.52 `src/lib/popbillService.ts`
- **규모 / 계층 / 메뉴ID**: 656줄 (24.6 KB) / `L8_DOMAIN_LIBS` / `TAX` / 대칭·연관 쌍: `src/types/popbill.d.ts`
- **주요 Export 심볼**: `popbillTaxService`, `POPBILL_REGISTERED_CORP_NUM`, `POPBILL_INDIVIDUAL_CORP_NUM`, `resolvePopbillCorpNum`, `PopbillTaxItem`, `PopbillIssueParams`, `registIssuePopbill`, `getPopbillInfo`, `getPopbillPopUpURL`, `getPopbillPrintURL`, `getPopbillPortalURL`, `getPopbillLiveStatus` 외 5개
- **정방향 의존 (`Out`)**: 내부 import `src/lib/businessEntities.ts`, `src/lib/erpContractTemplate.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 3`)**: `src/app/api/erp/tax-invoices/hometax/route.ts`, `src/app/api/erp/tax-invoices/popbill/route.ts`, `src/app/api/erp/tax-invoices/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 팝빌 SDK 기반 전자세금계산서 정식발행·임시등록·국세청 즉시전송·이메일 재전송·인증서 검증·잔액 및 포털 URL 조회를 수행하는 서버 모듈

#### 4.8.53 `src/lib/r2ErpVault.ts`
- **규모 / 계층 / 메뉴ID**: 355줄 (11 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `putErpPrivateObject`, `getErpPrivateObject`, `deleteErpPrivateObject`, `createErpPresignedUrl`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/piiCrypto.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 8`)**: `src/app/api/erp/cloud-shares/files/route.ts`, `src/app/api/erp/cloud-shares/route.ts`, `src/app/api/erp/corporate-docs/route.ts`, `src/app/api/erp/employment-contracts/route.ts`, `src/app/api/erp/expenses/route.ts`, `src/app/api/erp/obsidian/route.ts`, `src/app/api/erp/vault/route.ts`, `src/app/api/share/[code]/download/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_system_secrets` · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 환경변수 또는 erp_system_secrets 복호화 키로 S3 Signature V4 서명을 생성하여 Cloudflare R2 비공개 버킷 업로드·다운로드·삭제·Presigned URL을 제공

#### 4.8.54 `src/lib/rentalFeeUtils.ts`
- **규모 / 계층 / 메뉴ID**: 176줄 (6 KB) / `L8_DOMAIN_LIBS` / `RENTAL` / 대칭·연관 쌍: `src/lib/rentalSchemaInit.ts`
- **주요 Export 심볼**: `RentalRateBasis`, `RENTAL_RATE_BASIS_OPTIONS`, `parseNumericInput`, `calculateAutoDailyRentalFee`, `isLegacyAutoDividedDailyFee`, `resolveDailyRentalFee`, `normalizeRentalRateBasis`, `inferRentalRateBasis`, `getRentalRateBasisLabel`, `getRentalRateBasisShortLabel`, `computeRentalSupplyByBasis`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 21`)**: `src/app/api/erp/assets/route.ts`, `src/app/api/erp/inout/route.ts`, `src/app/api/erp/products/route.ts`, `src/app/api/erp/rental/billings/route.ts`, `src/app/api/erp/rental/contracts/route.ts`, `src/app/api/erp/rental/products/route.ts`, `src/app/api/erp/trade/products/route.ts`, `src/app/api/erp/warranties/claims/route.ts`, `src/app/api/erp/warranties/route.ts`, `src/app/erp/components/AssetManagementTab.tsx`, `src/app/erp/components/OutboundRegTab.tsx`, `src/app/erp/components/ProductManagementTab.tsx`, `src/app/erp/components/outbound/OutboundBillingAndLogsPanel.tsx`, `src/app/erp/components/products/ProductDossierAndAddModal.tsx`, `src/app/erp/components/rental/RentalAddContractModal.tsx`, `src/app/erp/components/rental/RentalAssetModelModals.tsx`, `src/app/erp/components/rental/RentalEditContractModal.tsx`, `src/app/erp/components/rental/RentalSubTabGrids.tsx`, `src/app/erp/components/rental/useRentalTabController.ts`, `src/lib/erpInoutTxService.ts`, `src/lib/erpRentalContractService.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 월단가·직접입력 일단가·월단가 30분할 천원 반올림 일단가 산출, 레거시 일단가 판별, 과금 기준 추론 및 가동일수 기반 공급가액 계산을 수행

#### 4.8.55 `src/lib/rentalMaintPartStockTx.ts`
- **규모 / 계층 / 메뉴ID**: 748줄 (26 KB) / `L8_DOMAIN_LIBS` / `RENTAL_MAINTENANCE` / 대칭·연관 쌍: `src/lib/rentalMaintenanceSchema.ts`
- **주요 Export 심볼**: `ServiceVehicleLockRow`, `PartStockMovementInput`, `PartTransferInput`, `PartTransferResult`, `lockVehicleRowsOrdered`, `insertPartStockMovementTx`, `applyMaintenancePartsTx`, `reverseMaintenancePartsTx`, `executePartStockTransferTx`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/forkliftDomain.ts`, `src/lib/rentalMaintenanceDomain.ts`, `src/lib/rentalMaintenanceSchema.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/api/erp/rental/vehicle-stocks/route.ts`, `src/lib/rentalMaintenanceTxService.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_part_stock_movements`, `erp_rental_maintenance_parts`, `erp_service_vehicles`, `erp_trade_products`, `erp_vehicle_part_stocks` · 시그널 없음
- **핵심 기능 명세**: 렌탈 정비·차량재고 이동 트랜잭션 전용 부품·차량 락 및 UNNEST 기반 일괄 차감·환입·이력 적재 서버 모듈

#### 4.8.56 `src/lib/rentalMaintenanceDomain.ts`
- **규모 / 계층 / 메뉴ID**: 429줄 (13 KB) / `L8_DOMAIN_LIBS` / `RENTAL_MAINTENANCE` / 대칭·연관 쌍: `src/lib/rentalMaintenanceSchema.ts`
- **주요 Export 심볼**: `MaintenanceType`, `MaintenanceResultStatus`, `PmChecklistStatus`, `PartStockSource`, `PartTransferType`, `PmDueStatus`, `WearSeverityStatus`, `PmChecklistItem`, `WearComponentDefinition`, `AssetWearConfigItem`, `AssetWearComputedItem`, `AssetWearSummary` 외 20개
- **정방향 의존 (`Out`)**: 내부 import `src/lib/forkliftDomain.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 12`)**: `src/app/api/erp/rental/maintenance/route.ts`, `src/app/api/erp/rental/operating-hours/route.ts`, `src/app/api/erp/rental/vehicle-stocks/route.ts`, `src/app/erp/components/RentalMaintenanceTab.tsx`, `src/app/erp/components/rental-maintenance/HoursWearAndVehicleStockTabs.tsx`, `src/app/erp/components/rental-maintenance/MaintenanceActivitiesAndPmSubTabs.tsx`, `src/app/erp/components/rental-maintenance/RentalMaintActivityModal.tsx`, `src/app/erp/components/rental-maintenance/RentalMaintStockVehicleModals.tsx`, `src/app/erp/components/rental-maintenance/rentalMaintenanceTypes.ts`, `src/lib/rentalMaintPartStockTx.ts`, `src/lib/rentalMaintenanceTxService.ts`, `src/lib/rentalOperatingHoursTxService.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 렌탈 장비 정비 유형·점검표·소모품 마모 기준 상수를 정의하고 예방정비 일정(OVERDUE·DUE_SOON) 및 시간 기반 부품 마모도를 계산하는 모듈

#### 4.8.57 `src/lib/rentalMaintenanceSchema.ts`
- **규모 / 계층 / 메뉴ID**: 217줄 (8.8 KB) / `L8_DOMAIN_LIBS` / `RENTAL_MAINTENANCE` / 대칭·연관 쌍: `src/lib/rentalMaintenanceDomain.ts`
- **주요 Export 심볼**: `RentalMaintenanceValidationError`, `cleanNumericValue`, `ensureRentalMaintenanceSchema`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/forkliftSchemaInit.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 8`)**: `src/app/api/erp/inout/route.ts`, `src/app/api/erp/rental/maintenance/route.ts`, `src/app/api/erp/rental/operating-hours/route.ts`, `src/app/api/erp/rental/vehicle-stocks/route.ts`, `src/app/api/erp/rental/vehicles/route.ts`, `src/lib/rentalMaintPartStockTx.ts`, `src/lib/rentalMaintenanceTxService.ts`, `src/lib/rentalOperatingHoursTxService.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_asset_hour_logs`, `erp_asset_wear_states`, `erp_employees`, `erp_part_stock_movements`, `erp_rental_assets`, `erp_rental_maintenance_parts`, `erp_rental_maintenances`, `erp_service_vehicles`, `erp_trade_products`, `erp_vehicle_part_stocks` · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 정비차량·부품재고·정비이력·가동시간·마모상태 테이블 DDL 멱등 초기화(ensureRentalMaintenanceSchema)와 숫자 정제·검증 오류 클래스를 제공하는 스키마 기반 모듈

#### 4.8.58 `src/lib/rentalMaintenanceTxService.ts`
- **규모 / 계층 / 메뉴ID**: 579줄 (22.7 KB) / `L8_DOMAIN_LIBS` / `RENTAL_MAINTENANCE` / 대칭·연관 쌍: `src/lib/rentalMaintPartStockTx.ts`
- **주요 Export 심볼**: `CreateRentalMaintenanceParams`, `UpdateRentalMaintenanceParams`, `normalizeMaintenanceType`, `normalizeMaintenanceResult`, `normalizePartLinesInput`, `createRentalMaintenanceTx`, `updateRentalMaintenanceTx`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/forkliftDomain.ts`, `src/lib/rentalMaintPartStockTx.ts`, `src/lib/rentalMaintenanceDomain.ts`, `src/lib/rentalMaintenanceSchema.ts`, `src/lib/rentalOperatingHoursTxService.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `src/app/api/erp/rental/maintenance/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_asset_hour_logs`, `erp_employees`, `erp_rental_assets`, `erp_rental_maintenance_parts`, `erp_rental_maintenances`, `erp_rental_products`, `erp_service_vehicles` · 시그널 없음
- **핵심 기능 명세**: 렌탈 정비 등록·수정 오케스트레이션, 정비차량·장비 검증 및 rentalMaintPartStockTx 연계 정비이력·예방정비 알림 트랜잭션 서버 서비스 모듈

#### 4.8.59 `src/lib/rentalOperatingHoursTxService.ts`
- **규모 / 계층 / 메뉴ID**: 346줄 (10.9 KB) / `L8_DOMAIN_LIBS` / `RENTAL_MAINTENANCE` / 대칭·연관 쌍: `src/lib/rentalMaintenanceSchema.ts`
- **주요 Export 심볼**: `syncWarrantyOperatingHoursTx`, `applyWearComponentResetsTx`, `recordAssetOperatingHoursTx`, `saveAssetWearConfigTx`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/forkliftDomain.ts`, `src/lib/rentalMaintenanceDomain.ts`, `src/lib/rentalMaintenanceSchema.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/api/erp/rental/operating-hours/route.ts`, `src/lib/rentalMaintenanceTxService.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_asset_hour_logs`, `erp_asset_wear_states`, `erp_forklift_warranties`, `erp_rental_assets` · 시그널 없음
- **핵심 기능 명세**: 장비 누적 가동시간 기록, 지게차 보증 가동시간 동기화 및 UNNEST 기반 소모품 마모 상태 일괄 리셋·기준 설정 트랜잭션 서버 서비스 모듈

#### 4.8.60 `src/lib/rentalSchemaInit.ts`
- **규모 / 계층 / 메뉴ID**: 33줄 (1 KB) / `L8_DOMAIN_LIBS` / `RENTAL` / 대칭·연관 쌍: `src/lib/rentalFeeUtils.ts`
- **주요 Export 심볼**: `ensureRentalRateSchema`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 3`)**: `src/app/api/erp/inout/route.ts`, `src/app/api/erp/rental/billings/route.ts`, `src/app/api/erp/rental/contracts/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_rental_assets`, `erp_rental_contracts` · 시그널 없음
- **핵심 기능 명세**: erp_rental_contracts.rate_basis 및 erp_rental_assets.current_daily_rate 컬럼을 멱등 추가하는 서버 전용 렌탈 스키마 초기화 모듈

#### 4.8.61 `src/lib/scmClientApi.ts`
- **규모 / 계층 / 메뉴ID**: 161줄 (4.7 KB) / `L8_DOMAIN_LIBS` / `SCM_SHARED` / 대칭·연관 쌍: `src/app/api/scm/action/route.ts`
- **주요 Export 심볼**: `ScmActionResult`, `fetchScmBootstrap`, `postScmAction`, `runScmStatementOcr`, `fmtKrw`, `fmtNum`, `calcLineAmounts`, `checkShipDayMatch`, `statusTone`, `exportScmExcelSheets`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/scmDemoTypes.ts` · 호출 API `/api/scm/action`, `/api/scm/bootstrap`, `/api/scm/ocr`
- **역방향 피참조 (`In`, `Fan-In: 16`)**: `src/app/scm/components/hq/HqApprovalModals.tsx`, `src/app/scm/components/hq/HqDashboardAndApproval.tsx`, `src/app/scm/components/hq/HqDashboardPanel.tsx`, `src/app/scm/components/hq/HqInboundAndSettlement.tsx`, `src/app/scm/components/hq/HqPriceRankMaster.tsx`, `src/app/scm/components/hq/HqRankAndMasterPanels.tsx`, `src/app/scm/components/hq/HqSettlementPanel.tsx`, `src/app/scm/components/hq/HqTaxReconcileModals.tsx`, `src/app/scm/components/orderer/OrdererInboundHistView.tsx`, `src/app/scm/components/orderer/OrdererInboundView.tsx`, `src/app/scm/components/orderer/OrdererListView.tsx`, `src/app/scm/components/orderer/OrdererNewOrderView.tsx`, `src/app/scm/components/orderer/OrdererWorkspace.tsx`, `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/app/scm/components/vendor/VendorMobileWorkspace.tsx`, `src/app/scm/page.tsx`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 식자재 구매관리 데모 클라이언트 API 호출 래퍼, 통화·수량 포맷팅, 배송가능요일 매칭 검증, 상태 배지 색상 매핑 및 멀티시트 엑셀(.xlsx) 다운로드 함수를 제공하는 유틸 모듈

#### 4.8.62 `src/lib/scmDemoDomain.ts`
- **규모 / 계층 / 메뉴ID**: 1182줄 (47.6 KB) / `L8_DOMAIN_LIBS` / `SCM_SHARED` / 대칭·연관 쌍: `src/lib/scmDemoTypes.ts`
- **주요 Export 심볼**: `ScmDomainError`, `ExecuteScmActionOutput`, `assertHqRole`, `maskMobileNumber`, `calcScmLineAmounts`, `parseKstTimestampMs`, `computePoDelayInfo`, `resolveScmActiveUser`, `buildScmBootstrapPayload`, `nextPoNo`, `nextGrNo`, `insertPoLog` 외 6개
- **정방향 의존 (`Out`)**: 내부 import `src/lib/scmDemoSeed.ts`, `src/lib/scmDemoTypes.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 2`)**: `src/app/api/scm/action/route.ts`, `src/app/api/scm/bootstrap/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `scm_demo_auth_logs`, `scm_demo_gr_drafts`, `scm_demo_grs`, `scm_demo_item_vendors`, `scm_demo_items`, `scm_demo_materials`, `scm_demo_noti_logs`, `scm_demo_orgs`, `scm_demo_period_locks`, `scm_demo_po_lines`, `scm_demo_po_logs`, `scm_demo_pos`, `scm_demo_price_hists`, `scm_demo_rank_logs`, `scm_demo_tax_invoices`, `scm_demo_users`, `scm_demo_vendors` · 시그널 없음
- **핵심 기능 명세**: 연락처 마스킹, 24시간·납기 경과 지연 산출, 과세·면세 금액 계산, 역할·소속 조직별 조회 범위 격리, 입고·반품 누적 재계산, 단가 소급 시뮬레이션 및 마감월 잠금 방어를 수행하는 도메인 모듈

#### 4.8.63 `src/lib/scmDemoSchema.ts`
- **규모 / 계층 / 메뉴ID**: 378줄 (12.7 KB) / `L8_DOMAIN_LIBS` / `SCM_SHARED` / 대칭·연관 쌍: `src/lib/scmDemoSeed.ts`
- **주요 Export 심볼**: `ensureScmDemoReady`
- **정방향 의존 (`Out`)**: 내부 import `src/lib/scmDemoSeed.ts`, `src/lib/supabaseErp.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 3`)**: `src/app/api/scm/action/route.ts`, `src/app/api/scm/bootstrap/route.ts`, `src/app/api/scm/ocr/route.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `scm_demo_auth_logs`, `scm_demo_gr_drafts`, `scm_demo_grs`, `scm_demo_item_vendors`, `scm_demo_items`, `scm_demo_materials`, `scm_demo_noti_logs`, `scm_demo_orgs`, `scm_demo_period_locks`, `scm_demo_po_lines`, `scm_demo_po_logs`, `scm_demo_pos`, `scm_demo_price_hists`, `scm_demo_rank_logs`, `scm_demo_tax_invoices`, `scm_demo_users`, `scm_demo_vendors` · 시그널 없음
- **핵심 기능 명세**: 운영 erp_* 및 hr_sa_* 테이블과 분리된 scm_demo_* 17개 PostgreSQL 테이블·인덱스 멱등 생성 및 빈 스키마 시드 자동 적재를 수행하는 서버 모듈

#### 4.8.64 `src/lib/scmDemoSeed.ts`
- **규모 / 계층 / 메뉴ID**: 1327줄 (60.1 KB) / `L8_DOMAIN_LIBS` / `SCM_SHARED` / 대칭·연관 쌍: `src/lib/scmDemoSchema.ts`
- **주요 Export 심볼**: `getKstNowParts`, `shiftKstYmd`, `getPrevYearMonth`, `StatementSvgLine`, `buildKoreanStatementSvgDataUrl`, `seedScmDemoData`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 4`)**: `src/app/api/scm/action/route.ts`, `src/app/api/scm/ocr/route.ts`, `src/lib/scmDemoDomain.ts`, `src/lib/scmDemoSchema.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB `scm_demo_auth_logs`, `scm_demo_gr_drafts`, `scm_demo_grs`, `scm_demo_item_vendors`, `scm_demo_items`, `scm_demo_materials`, `scm_demo_noti_logs`, `scm_demo_orgs`, `scm_demo_period_locks`, `scm_demo_po_lines`, `scm_demo_po_logs`, `scm_demo_pos`, `scm_demo_price_hists`, `scm_demo_rank_logs`, `scm_demo_tax_invoices`, `scm_demo_users`, `scm_demo_vendors` · 시그널 없음
- **핵심 기능 명세**: KST 기준일 상대 일자 기반으로 데모 조직 5곳, 공급업체 10곳, 페르소나 계정 10명, 원료·정규화 품목 26종, 복수 순위 단가, 상태별 발주 16건, SVG 거래명세서, 세금계산서 및 월마감 데이터를 적재·초기화하는 시드 모듈

#### 4.8.65 `src/lib/scmDemoTypes.ts`
- **규모 / 계층 / 메뉴ID**: 460줄 (9.9 KB) / `L8_DOMAIN_LIBS` / `SCM_SHARED` / 대칭·연관 쌍: `src/lib/scmDemoDomain.ts`
- **주요 Export 심볼**: `ScmRoleCode`, `ScmPoStatus`, `SCM_STATUS_LABELS`, `SCM_ROLE_LABELS`, `ScmOrgType`, `ScmTaxType`, `ScmVendorPortalType`, `ScmAckType`, `ScmGrType`, `ScmOrdererMenuKey`, `ScmHqMenuKey`, `ScmOrg` 외 20개
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 21`)**: `src/app/api/scm/action/route.ts`, `src/app/api/scm/ocr/route.ts`, `src/app/scm/components/hq/HqApprovalModals.tsx`, `src/app/scm/components/hq/HqDashboardAndApproval.tsx`, `src/app/scm/components/hq/HqDashboardPanel.tsx`, `src/app/scm/components/hq/HqInboundAndSettlement.tsx`, `src/app/scm/components/hq/HqPriceRankMaster.tsx`, `src/app/scm/components/hq/HqRankAndMasterPanels.tsx`, `src/app/scm/components/hq/HqSettlementPanel.tsx`, `src/app/scm/components/hq/HqTaxReconcileModals.tsx`, `src/app/scm/components/orderer/OrdererInboundHistView.tsx`, `src/app/scm/components/orderer/OrdererInboundView.tsx`, `src/app/scm/components/orderer/OrdererListView.tsx`, `src/app/scm/components/orderer/OrdererNewOrderView.tsx`, `src/app/scm/components/orderer/OrdererWorkspace.tsx`, `src/app/scm/components/shared/AlimtalkDrawer.tsx`, `src/app/scm/components/shared/ScmSharedUi.tsx`, `src/app/scm/components/vendor/VendorMobileWorkspace.tsx`, `src/app/scm/page.tsx`, `src/lib/scmClientApi.ts`, `src/lib/scmDemoDomain.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: 식자재 구매관리 데모 전 계층 공용 타입·10단계 진행상태 상수·역할 코드 및 부트스트랩 페이로드 인터페이스를 정의하는 SSOT 모듈

#### 4.8.66 `src/lib/supabaseErp.ts`
- **규모 / 계층 / 메뉴ID**: 35줄 (1.1 KB) / `L8_DOMAIN_LIBS` / `SHARED` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `supabaseErp`, `getErpPool`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 92`)**: `src/app/api/erp/approvals/route.ts`, `src/app/api/erp/approvals/rules/route.ts`, `src/app/api/erp/assets/depreciation/route.ts`, `src/app/api/erp/assets/logs/route.ts`, `src/app/api/erp/assets/route.ts`, `src/app/api/erp/auth/change-password/route.ts`, `src/app/api/erp/auth/login/route.ts`, `src/app/api/erp/auth/session/route.ts`, `src/app/api/erp/bank-matching/route.ts`, `src/app/api/erp/cloud-shares/files/route.ts`, `src/app/api/erp/cloud-shares/route.ts`, `src/app/api/erp/corporate-docs/route.ts`, `src/app/api/erp/departments/route.ts`, `src/app/api/erp/employees/reset-leave/route.ts`, `src/app/api/erp/employees/route.ts`, `src/app/api/erp/employment-contracts/route.ts`, `src/app/api/erp/expenses/route.ts`, `src/app/api/erp/financial-report/route.ts`, `src/app/api/erp/gov-support/route.ts`, `src/app/api/erp/inout/route.ts`, `src/app/api/erp/leaves/route.ts`, `src/app/api/erp/obsidian/route.ts`, `src/app/api/erp/organization/batch/route.ts`, `src/app/api/erp/overtimes/route.ts`, `src/app/api/erp/partners/check-biz-status/route.ts`, `src/app/api/erp/partners/contacts/route.ts`, `src/app/api/erp/partners/route.ts`, `src/app/api/erp/payroll/ocr/route.ts`, `src/app/api/erp/payroll/route.ts`, `src/app/api/erp/payroll/settlement/route.ts`, `src/app/api/erp/permissions/route.ts`, `src/app/api/erp/products/route.ts`, `src/app/api/erp/rental-directory/route.ts`, `src/app/api/erp/rental/assets/route.ts`, `src/app/api/erp/rental/billings/route.ts`, `src/app/api/erp/rental/contracts/route.ts`, `src/app/api/erp/rental/depreciation/route.ts`, `src/app/api/erp/rental/maintenance/route.ts`, `src/app/api/erp/rental/operating-hours/route.ts`, `src/app/api/erp/rental/products/route.ts`, `src/app/api/erp/rental/vehicle-stocks/route.ts`, `src/app/api/erp/rental/vehicles/route.ts`, `src/app/api/erp/services/billings/route.ts`, `src/app/api/erp/services/contracts/route.ts`, `src/app/api/erp/shareholder-registry/route.ts`, `src/app/api/erp/tax-invoices/hometax/route.ts`, `src/app/api/erp/tax-invoices/popbill/route.ts`, `src/app/api/erp/tax-invoices/reconcile/route.ts`, `src/app/api/erp/tax-invoices/route.ts`, `src/app/api/erp/tax-invoices/viewer/route.ts`, `src/app/api/erp/trade/billings/route.ts`, `src/app/api/erp/trade/products/route.ts`, `src/app/api/erp/trade/purchases/route.ts`, `src/app/api/erp/trade/sales/route.ts`, `src/app/api/erp/trade/settlement/route.ts`, `src/app/api/erp/warranties/claims/route.ts`, `src/app/api/erp/warranties/route.ts`, `src/app/api/erp/work-improvements/route.ts`, `src/app/api/hr/approval-lines/route.ts`, `src/app/api/hr/attendance/route.ts`, `src/app/api/hr/auth/change-password/route.ts`, `src/app/api/hr/auth/login/route.ts`, `src/app/api/hr/auth/session/route.ts`, `src/app/api/hr/auth/switch/route.ts`, `src/app/api/hr/board/route.ts`, `src/app/api/hr/bootstrap/route.ts`, `src/app/api/hr/contracts/route.ts`, `src/app/api/hr/leave-promotions/route.ts`, `src/app/api/hr/leaves/route.ts`, `src/app/api/hr/movements/route.ts`, `src/app/api/hr/organization/route.ts`, `src/app/api/hr/payroll/route.ts`, `src/app/api/hr/permissions/route.ts`, `src/app/api/hr/regulations/route.ts`, `src/app/api/hr/requests/route.ts`, `src/app/api/hr/rooms/route.ts`, `src/app/api/hr/schedules/route.ts`, `src/app/api/hr/settings/route.ts`, `src/app/api/hr/webauthn/route.ts`, `src/app/api/hr/weekly-approvals/route.ts`, `src/app/api/scm/action/route.ts`, `src/app/api/scm/bootstrap/route.ts`, `src/app/api/scm/ocr/route.ts`, `src/app/api/share/[code]/download/route.ts`, `src/app/api/share/[code]/route.ts`, `src/lib/erpBankReconcileService.ts`, `src/lib/erpRbacGuard.ts`, `src/lib/erpSecurityAudit.ts`, `src/lib/groqServerKey.ts`, `src/lib/hrStandaloneSchema.ts`, `src/lib/r2ErpVault.ts`, `src/lib/scmDemoSchema.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 `HIGH_COUPLING_HUB`
- **핵심 기능 명세**: Supabase 서비스 클라이언트(supabaseErp)와 전역 싱글턴 pg Pool 연결 풀(getErpPool)을 생성·관리하는 서버 전용 DB 접속 모듈

#### 4.8.67 `src/lib/tradeInventoryDomain.ts`
- **규모 / 계층 / 메뉴ID**: 517줄 (16.1 KB) / `L8_DOMAIN_LIBS` / `TRADE` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: `AgingTier`, `AGING_TIER_LABELS`, `TradeInboundProductInput`, `TradeInboundPurchaseEventInput`, `TradeYardReceiptEventInput`, `TradeInventoryLotRow`, `TradeProductInventorySummary`, `TradeInventoryFilterCriteria`, `getTodayKstDateString`, `normalizeDateStr`, `computeElapsedDays`, `resolveAgingTier` 외 6개
- **정방향 의존 (`Out`)**: 내부 import `src/lib/forkliftDomain.ts`, `src/lib/hangulSearch.ts` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 5`)**: `src/app/api/erp/trade/products/route.ts`, `src/app/api/erp/trade/purchases/route.ts`, `src/app/erp/components/TradeTab.tsx`, `src/app/erp/components/trade/TradeInventoryAndProductsSubTabs.tsx`, `src/app/erp/components/trade/tradeHelpers.ts`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 매입전표·주기장입고 기반 Reverse-FIFO 잔여 재고 로트 산출, 입고 경과일수·장기재고 구간 분류 및 다중 조건 재고 필터링을 수행하는 도메인 모듈

#### 4.8.68 `src/types/popbill.d.ts`
- **규모 / 계층 / 메뉴ID**: 5줄 (0.1 KB) / `L8_DOMAIN_LIBS` / `TAX` / 대칭·연관 쌍: `src/lib/popbillService.ts`
- **주요 Export 심볼**: `default (popbill)`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 외부 popbill CommonJS 패키지의 TypeScript 모듈 임포트 타입 체크 통과를 위한 ambient 모듈 선언 파일

### 4.9 `L9_DB_RPA_SCRIPTS` — DB 스키마·마이그레이션·RPA·명세 스크립트 계층 (14개)

대상 범위: schema.sql · scripts/*.cjs

#### 4.9.1 `schema.sql`
- **규모 / 계층 / 메뉴ID**: 320줄 (14.3 KB) / `L9_DB_RPA_SCRIPTS` / `SCHEMA` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `asset_logs`, `assets`, `consumable_items`, `consumable_logs`, `contract_history`, `contracts`, `dispatches`, `document_folders`, `documents`, `employees`, `invoices`, `leave_requests`, `license_activations`, `licenses`, `orders`, `overtimes`, `product_plans`, `products`, `tax_invoices` · 시그널 없음
- **핵심 기능 명세**: 임직원·근태·문서함·렌탈자산·계약·배차·소모품·전표·세금계산서·소프트웨어 주문·라이선스·상품 플랜 등 19개 코어 테이블을 정의하는 PostgreSQL DDL

#### 4.9.2 `scripts/code_file_descriptions.cjs`
- **규모 / 계층 / 메뉴ID**: 75줄 (2.3 KB) / `L9_DB_RPA_SCRIPTS` / `SHARED` / 대칭·연관 쌍: `scripts/generate_code_file_spec.cjs`
- **주요 Export 심볼**: `LAYERS`, `FILES`
- **정방향 의존 (`Out`)**: 내부 import `scripts/descriptions/hrStandaloneDescriptions.cjs`, `scripts/descriptions/scmDemoDescriptions.cjs`, `scripts/descriptions/serverDescriptions.cjs`, `scripts/descriptions/uiDescriptions.cjs`, `scripts/descriptions/uiSubmoduleDescriptions.cjs` · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 계층별 분할 사전(uiDescriptions.cjs, uiSubmoduleDescriptions.cjs, serverDescriptions.cjs)을 병합해 www.dragonrpa.co.kr/erp 구성 코드 파일 명세 사전(SSOT)을 내보내는 엔트리 모듈

#### 4.9.3 `scripts/descriptions/hrStandaloneDescriptions.cjs`
- **규모 / 계층 / 메뉴ID**: 584줄 (32.8 KB) / `L9_DB_RPA_SCRIPTS` / `SPEC_SSOT` / 대칭·연관 쌍: `scripts/code_file_descriptions.cjs`
- **주요 Export 심볼**: `HR_STANDALONE_DESCRIPTIONS`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `scripts/code_file_descriptions.cjs`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 독립 인사·근태 웹앱(/hr 및 /api/hr/*) 전 구성 파일의 계층·메뉴ID·대칭쌍·기능 명세를 정의하는 사전 모듈

#### 4.9.4 `scripts/descriptions/scmDemoDescriptions.cjs`
- **규모 / 계층 / 메뉴ID**: 241줄 (13.7 KB) / `L9_DB_RPA_SCRIPTS` / `SPEC_SSOT` / 대칭·연관 쌍: `scripts/code_file_descriptions.cjs`
- **주요 Export 심볼**: `SCM_DEMO_DESCRIPTIONS`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `scripts/code_file_descriptions.cjs`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: 식자재 구매관리 데모 웹앱(/scm, /demo/purchase 및 /api/scm/*) 전 구성 파일의 계층·메뉴ID·대칭쌍·기능 명세를 정의하는 사전 모듈

#### 4.9.5 `scripts/descriptions/serverDescriptions.cjs`
- **규모 / 계층 / 메뉴ID**: 1005줄 (45.1 KB) / `L9_DB_RPA_SCRIPTS` / `SHARED` / 대칭·연관 쌍: `scripts/descriptions/uiDescriptions.cjs`
- **주요 Export 심볼**: `SERVER_FILE_DESCRIPTIONS`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `scripts/code_file_descriptions.cjs`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: L6~L9 API 라우트·연계 라우트·도메인 라이브러리·DB/RPA/명세 스크립트 파일의 계층·menuId·연관 쌍·무수식어 기능 명세 사전 모듈

#### 4.9.6 `scripts/descriptions/uiDescriptions.cjs`
- **규모 / 계층 / 메뉴ID**: 431줄 (22.5 KB) / `L9_DB_RPA_SCRIPTS` / `SHARED` / 대칭·연관 쌍: `scripts/descriptions/uiSubmoduleDescriptions.cjs`
- **주요 Export 심볼**: `UI_FILE_DESCRIPTIONS`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `scripts/code_file_descriptions.cjs`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: L1~L3 및 L5 UI 셸·공통 컴포넌트·탭·정적 데이터 계층 파일의 계층·menuId·연관 쌍·무수식어 기능 명세 사전 모듈

#### 4.9.7 `scripts/descriptions/uiSubmoduleDescriptions.cjs`
- **규모 / 계층 / 메뉴ID**: 665줄 (39.1 KB) / `L9_DB_RPA_SCRIPTS` / `SHARED` / 대칭·연관 쌍: `scripts/descriptions/uiDescriptions.cjs`
- **주요 Export 심볼**: `UI_SUBMODULE_DESCRIPTIONS`
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 1`)**: `scripts/code_file_descriptions.cjs`
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: L4 도메인 하위 패널·모달·타입·훅 계층 파일의 계층·menuId·연관 쌍·무수식어 기능 명세 사전 모듈

#### 4.9.8 `scripts/generate_code_file_spec.cjs`
- **규모 / 계층 / 메뉴ID**: 1457줄 (50.8 KB) / `L9_DB_RPA_SCRIPTS` / `SHARED` / 대칭·연관 쌍: `scripts/code_file_descriptions.cjs`
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API `/api/share/[code]`
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB 없음 · 시그널 없음
- **핵심 기능 명세**: TypeScript AST 정·역방향 의존성·Export·DB 테이블·최적화 지표를 추출해 docs/CODE_FILE_SPECIFICATION.md 및 docs/code_file_manifest.json을 생성·검증·조회하는 엔진

#### 4.9.9 `scripts/hometax-rpa-collect.cjs`
- **규모 / 계층 / 메뉴ID**: 566줄 (24.8 KB) / `L9_DB_RPA_SCRIPTS` / `RPA` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_hometax_rpa_settings`, `erp_rental_billings`, `erp_service_billings`, `erp_tax_invoices`, `erp_trade_billings`, `erp_trade_sales` · 시그널 없음
- **핵심 기능 명세**: 다운로드 폴더 홈택스 세금계산서 엑셀·CSV를 파싱해 매입·매출 유형 분류, 수정세금계산서 상계 및 중복 검사 후 erp_tax_invoices에 적재하는 RPA 스크립트

#### 4.9.10 `scripts/init_erp_supabase.cjs`
- **규모 / 계층 / 메뉴ID**: 273줄 (11 KB) / `L9_DB_RPA_SCRIPTS` / `SCHEMA` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_annual_leave_resets`, `erp_asset_depreciation_logs`, `erp_audit_logs`, `erp_employees`, `erp_leave_requests`, `erp_rental_assets`, `erp_rental_billings`, `erp_rental_contracts`, `erp_rental_products`, `erp_service_billings`, `erp_service_contracts`, `erp_tax_invoices`, `erp_trade_products`, `erp_trade_purchases`, `erp_trade_sales` · 시그널 없음
- **핵심 기능 명세**: erp_employees·연차·매매·렌탈·용역·세금계산서·감사로그 등 15개 ERP 초기 테이블 DDL을 실행하고 초기 관리자 계정을 삽입하는 초기화 스크립트

#### 4.9.11 `scripts/migrate_ebro_features.cjs`
- **규모 / 계층 / 메뉴ID**: 169줄 (6.9 KB) / `L9_DB_RPA_SCRIPTS` / `SCHEMA` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_approval_requests`, `erp_approval_rules`, `erp_approval_steps`, `erp_bank_transactions`, `erp_departments`, `erp_employees`, `erp_overtimes`, `erp_payroll_records` · 시그널 없음
- **핵심 기능 명세**: 부서(erp_departments), 사원 확장 컬럼, 결재규칙·결재요청·결재단계, 연장근무, 은행거래 및 급여정산 테이블을 생성·시딩하는 마이그레이션 스크립트

#### 4.9.12 `scripts/migrate_ebro_org.cjs`
- **규모 / 계층 / 메뉴ID**: 82줄 (3.4 KB) / `L9_DB_RPA_SCRIPTS` / `ORG` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_departments`, `erp_employees` · 시그널 없음
- **핵심 기능 명세**: erp_departments 기능 태그와 erp_employees 부서 외래키·프로필 이미지 컬럼을 추가하고 부서 트리 및 직원 department_id를 동기화하는 스크립트

#### 4.9.13 `scripts/migrate_multi_entity.cjs`
- **규모 / 계층 / 메뉴ID**: 74줄 (3.2 KB) / `L9_DB_RPA_SCRIPTS` / `SCHEMA` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_bank_transactions`, `erp_rental_contracts`, `erp_service_contracts`, `erp_tax_invoices`, `erp_trade_purchases`, `erp_trade_sales` · 시그널 없음
- **핵심 기능 명세**: erp_tax_invoices 공급자 정보 컬럼과 매매·렌탈·용역·은행거래 테이블의 사업자 구분(entity_type) 컬럼을 추가·보정하는 마이그레이션 스크립트

#### 4.9.14 `scripts/migrate_permissions.cjs`
- **규모 / 계층 / 메뉴ID**: 117줄 (4.1 KB) / `L9_DB_RPA_SCRIPTS` / `PERMISSIONS` / 대칭·연관 쌍: 없음
- **주요 Export 심볼**: 없음 (진입점/설정/정적파일)
- **정방향 의존 (`Out`)**: 내부 import 없음 · 호출 API 없음
- **역방향 피참조 (`In`, `Fan-In: 0`)**: 없음
- **접근 DB 테이블 / 최적화 시그널**: DB `erp_custom_roles`, `erp_employees`, `erp_role_permissions` · 시그널 없음
- **핵심 기능 명세**: 역할 마스터(erp_custom_roles)·메뉴권한(erp_role_permissions)·사원 role_code 컬럼을 생성하고 5개 기본 역할·권한을 시딩하는 스크립트

---

## 부록 A. ERP 참조 정적 문서 목록 (39종)

`public/docs/` 및 `public/documents/` 하위에 배치되어 ERP 화면에서 조회·임베드하는 정적 HTML·PDF 문서 목록이다.

| 경로 | URL 경로 | 용량(KB) | 참조 ERP 파일 |
| :--- | :--- | :---: | :--- |
| `public/docs/accounting/kgaap/00_재무회계개념체계.pdf` | `/docs/accounting/kgaap/00_재무회계개념체계.pdf` | 520.7 | 없음 |
| `public/docs/accounting/kgaap/99_시행일_및_경과규정.pdf` | `/docs/accounting/kgaap/99_시행일_및_경과규정.pdf` | 172.5 | 없음 |
| `public/docs/accounting/kgaap/제01장_목적_구성_및_적용.pdf` | `/docs/accounting/kgaap/제01장_목적_구성_및_적용.pdf` | 46.2 | 없음 |
| `public/docs/accounting/kgaap/제02장_재무제표의_작성과_표시1.pdf` | `/docs/accounting/kgaap/제02장_재무제표의_작성과_표시1.pdf` | 338.3 | 없음 |
| `public/docs/accounting/kgaap/제03장_재무제표의_작성과_표시2_금융업.pdf` | `/docs/accounting/kgaap/제03장_재무제표의_작성과_표시2_금융업.pdf` | 285.8 | 없음 |
| `public/docs/accounting/kgaap/제04장_연결재무제표.pdf` | `/docs/accounting/kgaap/제04장_연결재무제표.pdf` | 542.8 | 없음 |
| `public/docs/accounting/kgaap/제05장_회계정책_회계추정의_변경_및_오류.pdf` | `/docs/accounting/kgaap/제05장_회계정책_회계추정의_변경_및_오류.pdf` | 108 | 없음 |
| `public/docs/accounting/kgaap/제06장_금융자산_금융부채.pdf` | `/docs/accounting/kgaap/제06장_금융자산_금융부채.pdf` | 731.8 | 없음 |
| `public/docs/accounting/kgaap/제07장_재고자산.pdf` | `/docs/accounting/kgaap/제07장_재고자산.pdf` | 164.5 | 없음 |
| `public/docs/accounting/kgaap/제08장_지분법.pdf` | `/docs/accounting/kgaap/제08장_지분법.pdf` | 290.8 | 없음 |
| `public/docs/accounting/kgaap/제09장_조인트벤처투자.pdf` | `/docs/accounting/kgaap/제09장_조인트벤처투자.pdf` | 1868.2 | 없음 |
| `public/docs/accounting/kgaap/제10장_유형자산.pdf` | `/docs/accounting/kgaap/제10장_유형자산.pdf` | 183.7 | 없음 |
| `public/docs/accounting/kgaap/제11장_무형자산.pdf` | `/docs/accounting/kgaap/제11장_무형자산.pdf` | 146.9 | 없음 |
| `public/docs/accounting/kgaap/제12장_사업결합.pdf` | `/docs/accounting/kgaap/제12장_사업결합.pdf` | 447.3 | 없음 |
| `public/docs/accounting/kgaap/제13장_리스.pdf` | `/docs/accounting/kgaap/제13장_리스.pdf` | 438 | 없음 |
| `public/docs/accounting/kgaap/제14장_충당부채_우발부채_및_우발자산.pdf` | `/docs/accounting/kgaap/제14장_충당부채_우발부채_및_우발자산.pdf` | 204.6 | 없음 |
| `public/docs/accounting/kgaap/제15장_자본.pdf` | `/docs/accounting/kgaap/제15장_자본.pdf` | 192.9 | 없음 |
| `public/docs/accounting/kgaap/제16장_수익.pdf` | `/docs/accounting/kgaap/제16장_수익.pdf` | 362 | 없음 |
| `public/docs/accounting/kgaap/제17장_정부보조금의_회계처리.pdf` | `/docs/accounting/kgaap/제17장_정부보조금의_회계처리.pdf` | 95.9 | 없음 |
| `public/docs/accounting/kgaap/제18장_차입원가자본화.pdf` | `/docs/accounting/kgaap/제18장_차입원가자본화.pdf` | 371.3 | 없음 |
| `public/docs/accounting/kgaap/제19장_주식기준보상.pdf` | `/docs/accounting/kgaap/제19장_주식기준보상.pdf` | 443.4 | 없음 |
| `public/docs/accounting/kgaap/제20장_자산손상.pdf` | `/docs/accounting/kgaap/제20장_자산손상.pdf` | 287.6 | 없음 |
| `public/docs/accounting/kgaap/제21장_종업원급여.pdf` | `/docs/accounting/kgaap/제21장_종업원급여.pdf` | 459.3 | 없음 |
| `public/docs/accounting/kgaap/제22장_법인세회계.pdf` | `/docs/accounting/kgaap/제22장_법인세회계.pdf` | 366.3 | 없음 |
| `public/docs/accounting/kgaap/제23장_환율변동효과.pdf` | `/docs/accounting/kgaap/제23장_환율변동효과.pdf` | 107 | 없음 |
| `public/docs/accounting/kgaap/제24장_보고기간후사건.pdf` | `/docs/accounting/kgaap/제24장_보고기간후사건.pdf` | 94.8 | 없음 |
| `public/docs/accounting/kgaap/제25장_특수관계자_공시.pdf` | `/docs/accounting/kgaap/제25장_특수관계자_공시.pdf` | 144 | 없음 |
| `public/docs/accounting/kgaap/제26장_기본주당이익.pdf` | `/docs/accounting/kgaap/제26장_기본주당이익.pdf` | 346.5 | 없음 |
| `public/docs/accounting/kgaap/제27장_특수활동.pdf` | `/docs/accounting/kgaap/제27장_특수활동.pdf` | 180.9 | 없음 |
| `public/docs/accounting/kgaap/제28장_중단사업.pdf` | `/docs/accounting/kgaap/제28장_중단사업.pdf` | 179.2 | 없음 |
| `public/docs/accounting/kgaap/제29장_중간재무제표.pdf` | `/docs/accounting/kgaap/제29장_중간재무제표.pdf` | 210.8 | 없음 |
| `public/docs/accounting/kgaap/제30장_일반기업회계기준의_최초채택.pdf` | `/docs/accounting/kgaap/제30장_일반기업회계기준의_최초채택.pdf` | 167.6 | 없음 |
| `public/docs/accounting/kgaap/제31장_중소기업_회계처리_특례.pdf` | `/docs/accounting/kgaap/제31장_중소기업_회계처리_특례.pdf` | 227.2 | `src/app/erp/components/GeneralAccountingStandardsTab.tsx` |
| `public/docs/accounting/kgaap/제32장_동일지배거래.pdf` | `/docs/accounting/kgaap/제32장_동일지배거래.pdf` | 286.3 | 없음 |
| `public/docs/accounting/kgaap/제33장_온실가스_배출권과_배출부채.pdf` | `/docs/accounting/kgaap/제33장_온실가스_배출권과_배출부채.pdf` | 177.2 | 없음 |
| `public/docs/accounting/법무부고시_제2013-0029호_중소기업회계기준.pdf` | `/docs/accounting/법무부고시_제2013-0029호_중소기업회계기준.pdf` | 413.5 | `src/app/erp/data/accountingStandardsMeta.ts` |
| `public/docs/accounting/중소기업회계기준_해설_2013_v1.2.pdf` | `/docs/accounting/중소기업회계기준_해설_2013_v1.2.pdf` | 1472.6 | `src/app/erp/data/accountingStandardsMeta.ts` |
| `public/docs/retirement-pension-guide.html` | `/docs/retirement-pension-guide.html` | 23.7 | `src/app/erp/components/RetirementPensionGuideTab.tsx` |
| `public/documents/주주명세서_양식_발급기.html` | `/documents/주주명세서_양식_발급기.html` | 18.8 | 없음 |

---

## 부록 B. 동일 저장소 내 비ERP 제외 파일 경계 (47개)

동일 저장소(`www.dragonrpa.co.kr`) 내 존재하나 `/erp` 진입 셸 및 `/api/erp`·공유·주주명부 의존성 범위 외부에 속하는 공식 홈페이지·라이선스 스토어·스케치 릴레이·배포 정리 파일 목록이다.

| 파일 경로 | 분류 도메인 | 라인 수 | 용량(KB) |
| :--- | :--- | :---: | :---: |
| `scripts/vercel-autopurge.cjs` | Vercel 배포 슬롯 정리 스크립트 | 53 | 1.7 |
| `src/app/about/page.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 386 | 18.9 |
| `src/app/admin/products/AdminProductsClient.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 888 | 37.2 |
| `src/app/admin/products/page.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 13 | 0.4 |
| `src/app/api/contact/route.ts` | 공식 홈페이지·스토어 API | 41 | 1.5 |
| `src/app/api/license/lookup/route.ts` | 라이선스·결제 API | 85 | 2.8 |
| `src/app/api/license/verify/route.ts` | 라이선스·결제 API | 29 | 0.8 |
| `src/app/api/payments/global/webhook/route.ts` | 라이선스·결제 API | 93 | 3 |
| `src/app/api/payments/test-checkout/route.ts` | 라이선스·결제 API | 60 | 1.9 |
| `src/app/api/payments/toss/confirm/route.ts` | 라이선스·결제 API | 88 | 2.6 |
| `src/app/api/products/route.ts` | 공식 홈페이지·스토어 API | 73 | 2.4 |
| `src/app/api/sketch/pull/route.ts` | 스케치 릴레이 API | 67 | 1.8 |
| `src/app/api/sketch/save/route.ts` | 스케치 릴레이 API | 70 | 2.2 |
| `src/app/label-station/LabelStationClient.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 234 | 12.9 |
| `src/app/label-station/page.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 87 | 3.6 |
| `src/app/license-lookup/page.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 374 | 17.3 |
| `src/app/manual-studio/ManualStudioClient.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 681 | 41.1 |
| `src/app/manual-studio/page.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 248 | 12.9 |
| `src/app/page.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 179 | 8.7 |
| `src/app/payment/fail/page.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 69 | 3.1 |
| `src/app/payment/success/page.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 152 | 7 |
| `src/app/portfolio/page.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 615 | 29.4 |
| `src/app/pricing/page.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 6 | 0.1 |
| `src/app/products/ProductsClient.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 554 | 24.9 |
| `src/app/products/page.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 58 | 2.1 |
| `src/app/robots.ts` | 공식 홈페이지·마케팅·스토어 화면 | 35 | 0.7 |
| `src/app/sitemap.ts` | 공식 홈페이지·마케팅·스토어 화면 | 58 | 1.2 |
| `src/app/sketch/route.ts` | 스케치 릴레이 API | 2028 | 76.2 |
| `src/components/About.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 87 | 4.2 |
| `src/components/AdSenseSlot.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 51 | 1.5 |
| `src/components/Contact.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 272 | 12.7 |
| `src/components/Footer.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 137 | 6 |
| `src/components/Header.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 126 | 5 |
| `src/components/Hero.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 118 | 6.5 |
| `src/components/PaymentModal.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 485 | 18.6 |
| `src/components/PublicDataDemo.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 308 | 13.1 |
| `src/components/Solutions.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 120 | 5.4 |
| `src/components/TechStack.tsx` | 공식 홈페이지·마케팅·스토어 화면 | 79 | 3.2 |
| `src/data/companyData.ts` | 공식 홈페이지·마케팅·스토어 화면 | 147 | 8.4 |
| `src/data/portfolioData.ts` | 공식 홈페이지·마케팅·스토어 화면 | 502 | 30.2 |
| `src/lib/emailService.ts` | 라이선스·제품·메일 도메인 서비스 | 340 | 16.3 |
| `src/lib/licenseService.ts` | 라이선스·제품·메일 도메인 서비스 | 311 | 9.2 |
| `src/lib/productService.ts` | 라이선스·제품·메일 도메인 서비스 | 285 | 8.3 |
| `src/scripts/migrate_license_tables.js` | 라이선스·제품·스케치 DB 초기화 스크립트 | 79 | 2.8 |
| `src/scripts/migrate_product_catalog.js` | 라이선스·제품·스케치 DB 초기화 스크립트 | 127 | 5.2 |
| `src/scripts/migrate_sketch_relay.js` | 라이선스·제품·스케치 DB 초기화 스크립트 | 42 | 1.2 |
| `src/scripts/sync_release_db.js` | 라이선스·제품·스케치 DB 초기화 스크립트 | 35 | 1 |

import "server-only";
import type { PoolClient } from "pg";

/**
 * 식자재 구매관리(SCM) 신규영업 데모 시스템 — 시드 데이터 및 거래명세서 SVG 생성기
 * - KST 오늘 날짜 기준으로 상대 일자를 동적 계산하여 언제 시연하더라도 지연 경보(24h+), 당월 대사, 전월 마감 잠금이 즉시 작동한다.
 */

export function getKstNowParts(): {
  ymd: string;
  ym: string;
  hms: string;
  full: string;
} {
  const kstMs = Date.now() + 9 * 60 * 60 * 1000;
  const d = new Date(kstMs);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  const ss = String(d.getUTCSeconds()).padStart(2, "0");
  const ymd = `${yyyy}-${mm}-${dd}`;
  const ym = `${yyyy}-${mm}`;
  const hms = `${hh}:${mi}:${ss}`;
  return { ymd, ym, hms, full: `${ymd} ${hms}` };
}

export function shiftKstYmd(baseYmd: string, deltaDays: number): string {
  const [y, m, d] = baseYmd.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d + deltaDays);
  const dt = new Date(utc);
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function getPrevYearMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, "0")}`;
}

function clampToMonthStart(ymd: string, ym: string): string {
  const monthStart = `${ym}-01`;
  return ymd < monthStart ? monthStart : ymd;
}

function escXml(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface StatementSvgLine {
  itemNm: string;
  specUnit: string;
  qty: number;
  unitPrice: number;
  supplyAmt: number;
  vatAmt: number;
}

/**
 * 한국형 전자 거래명세서 SVG Data URL 생성기 (실물 명세서 열람 및 구조화 OCR 테스트 겸용)
 */
export function buildKoreanStatementSvgDataUrl(params: {
  docNo: string;
  docDate: string;
  vendorNm: string;
  vendorBizNo: string;
  vendorContact: string;
  orgNm: string;
  poNo: string;
  lines: StatementSvgLine[];
}): string {
  const totalSupply = params.lines.reduce((a, b) => a + b.supplyAmt, 0);
  const totalVat = params.lines.reduce((a, b) => a + b.vatAmt, 0);
  const grandTotal = totalSupply + totalVat;

  const rowHeight = 32;
  const baseRowsY = 238;
  const svgHeight = Math.max(460, baseRowsY + params.lines.length * rowHeight + 130);

  const lineRowsSvg = params.lines
    .map((ln, idx) => {
      const y = baseRowsY + idx * rowHeight;
      return `
        <rect x="28" y="${y}" width="664" height="${rowHeight}" fill="${idx % 2 === 0 ? "#ffffff" : "#f8fafc"}" stroke="#cbd5e1" stroke-width="1"/>
        <text x="46" y="${y + 21}" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" fill="#334155">${idx + 1}</text>
        <text x="78" y="${y + 21}" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" font-weight="600" fill="#0f172a">${escXml(ln.itemNm)}</text>
        <text x="295" y="${y + 21}" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="11" fill="#475569">${escXml(ln.specUnit)}</text>
        <text x="410" y="${y + 21}" text-anchor="end" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" font-weight="700" fill="#0f172a">${ln.qty.toLocaleString("ko-KR")}</text>
        <text x="498" y="${y + 21}" text-anchor="end" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" fill="#334155">${ln.unitPrice.toLocaleString("ko-KR")}</text>
        <text x="596" y="${y + 21}" text-anchor="end" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" fill="#0f172a">${ln.supplyAmt.toLocaleString("ko-KR")}</text>
        <text x="680" y="${y + 21}" text-anchor="end" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" fill="#475569">${ln.vatAmt.toLocaleString("ko-KR")}</text>
      `;
    })
    .join("");

  const footerY = baseRowsY + params.lines.length * rowHeight + 14;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="${svgHeight}" viewBox="0 0 720 ${svgHeight}">
    <rect width="720" height="${svgHeight}" fill="#f1f5f9"/>
    <rect x="14" y="14" width="692" height="${svgHeight - 28}" rx="4" fill="#ffffff" stroke="#1e3a8a" stroke-width="2"/>
    <text x="360" y="52" text-anchor="middle" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="22" font-weight="800" fill="#1e3a8a" letter-spacing="6">거 래 명 세 서</text>
    <text x="360" y="72" text-anchor="middle" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="11" fill="#64748b">(공급받는자 보관용 / 발주번호: ${escXml(params.poNo)})</text>

    <rect x="28" y="88" width="324" height="96" fill="#f8fafc" stroke="#94a3b8" stroke-width="1"/>
    <text x="40" y="110" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" font-weight="700" fill="#1e3a8a">[공급자]</text>
    <text x="40" y="130" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="13" font-weight="700" fill="#0f172a">상호: ${escXml(params.vendorNm)}</text>
    <text x="40" y="150" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" fill="#334155">사업자번호: ${escXml(params.vendorBizNo)}</text>
    <text x="40" y="170" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" fill="#334155">담당자: ${escXml(params.vendorContact)}</text>
    <circle cx="314" cy="126" r="20" fill="none" stroke="#dc2626" stroke-width="2"/>
    <text x="314" y="131" text-anchor="middle" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="11" font-weight="700" fill="#dc2626">검수인</text>

    <rect x="368" y="88" width="324" height="96" fill="#f8fafc" stroke="#94a3b8" stroke-width="1"/>
    <text x="380" y="110" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" font-weight="700" fill="#1e3a8a">[공급받는자]</text>
    <text x="380" y="130" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="13" font-weight="700" fill="#0f172a">납품처: 드래곤푸드 (${escXml(params.orgNm)})</text>
    <text x="380" y="150" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" fill="#334155">문서번호: ${escXml(params.docNo)}</text>
    <text x="380" y="170" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" fill="#334155">납품일자: ${escXml(params.docDate)}</text>

    <rect x="28" y="206" width="664" height="32" fill="#1e3a8a"/>
    <text x="42" y="226" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" font-weight="700" fill="#ffffff">No</text>
    <text x="78" y="226" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" font-weight="700" fill="#ffffff">품목명</text>
    <text x="295" y="226" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" font-weight="700" fill="#ffffff">규격/단위</text>
    <text x="410" y="226" text-anchor="end" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" font-weight="700" fill="#ffffff">수량</text>
    <text x="498" y="226" text-anchor="end" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" font-weight="700" fill="#ffffff">단가</text>
    <text x="596" y="226" text-anchor="end" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" font-weight="700" fill="#ffffff">공급가액</text>
    <text x="680" y="226" text-anchor="end" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="12" font-weight="700" fill="#ffffff">세액</text>

    ${lineRowsSvg}

    <rect x="28" y="${footerY}" width="664" height="44" fill="#eff6ff" stroke="#1e3a8a" stroke-width="1.5"/>
    <text x="44" y="${footerY + 27}" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="13" font-weight="700" fill="#1e3a8a">공급가액 합계: ₩${totalSupply.toLocaleString("ko-KR")}   |   부가세 합계: ₩${totalVat.toLocaleString("ko-KR")}</text>
    <text x="678" y="${footerY + 27}" text-anchor="end" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="15" font-weight="800" fill="#0f172a">합계금액: ₩${grandTotal.toLocaleString("ko-KR")}</text>
    <text x="360" y="${footerY + 72}" text-anchor="middle" font-family="Pretendard, Malgun Gothic, sans-serif" font-size="11" fill="#64748b">위 품목을 정히 납품(인수)하였음을 확인합니다.</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * 데모 초기 시드 및 전체 리셋 실행 (호출 측 트랜잭션 내부에서 실행)
 */
export async function seedScmDemoData(
  client: PoolClient,
  resetExisting: boolean
): Promise<void> {
  if (resetExisting) {
    await client.query(`
      TRUNCATE TABLE
        scm_demo_period_locks,
        scm_demo_tax_invoices,
        scm_demo_noti_logs,
        scm_demo_po_logs,
        scm_demo_gr_drafts,
        scm_demo_grs,
        scm_demo_po_lines,
        scm_demo_pos,
        scm_demo_rank_logs,
        scm_demo_price_hists,
        scm_demo_item_vendors,
        scm_demo_items,
        scm_demo_materials,
        scm_demo_auth_logs,
        scm_demo_users,
        scm_demo_vendors,
        scm_demo_orgs
      RESTART IDENTITY CASCADE;
    `);
  }

  const now = getKstNowParts();
  const today = now.ymd;
  const currentYm = now.ym;
  const prevYm = getPrevYearMonth(currentYm);
  const dMinus1 = shiftKstYmd(today, -1);
  const dMinus2 = shiftKstYmd(today, -2);
  const dMinus3 = shiftKstYmd(today, -3);
  const dMinus4 = shiftKstYmd(today, -4);
  const dMinus5 = shiftKstYmd(today, -5);
  const dPlus1 = shiftKstYmd(today, 1);
  const dPlus2 = shiftKstYmd(today, 2);
  const dPlus3 = shiftKstYmd(today, 3);
  const dPlus7 = shiftKstYmd(today, 7);

  // 당월 구매완료 전표 일자 (월초 1~3일 시연 시에도 반드시 당월에 귀속되도록 클램핑)
  const curDonePoDt1 = clampToMonthStart(dMinus4, currentYm);
  const curDoneGrDt1 = clampToMonthStart(dMinus2, currentYm);
  const curDonePoDt2 = clampToMonthStart(dMinus3, currentYm);
  const curDoneGrDt2 = clampToMonthStart(dMinus1, currentYm);

  // 전월 마감 완료 전표 일자
  const prevDonePoDt = `${prevYm}-18`;
  const prevDoneGrDt = `${prevYm}-20`;
  const priceBaseFrom = `${prevYm}-01`;

  // 1. 조직 (scm_demo_orgs) — 5개 브랜드 마스킹 조직
  const orgs = [
    ["S001", "드래곤푸드 본사", "본사", "공통", "서울 성동", "02-460-1000", "서울특별시 성동구 아차산로 100 드래곤타워 8층", "Y"],
    ["S002", "성수 플래그십 매장", "매장", "성수베이글", "서울 성동", "02-462-2045", "서울특별시 성동구 연무장길 45 1층", "Y"],
    ["S003", "강남 플래그십 매장", "매장", "강남크루아상", "서울 강남", "02-558-3210", "서울특별시 강남구 테헤란로 210 1층", "Y"],
    ["S004", "성수 베이글 생산팀", "생산", "성수베이글", "서울 성동", "02-465-8802", "서울특별시 성동구 성수이로 88 2층 생산센터", "Y"],
    ["S005", "강남 크루아상 생산팀", "생산", "강남크루아상", "서울 강남", "02-542-1420", "서울특별시 강남구 봉은사로 142 지하1층 공방", "Y"],
  ] as const;

  for (const o of orgs) {
    await client.query(
      `INSERT INTO scm_demo_orgs (org_cd, org_nm, org_type, brand, region, tel, ship_addr, use_yn)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [...o]
    );
  }

  // 2. 공급업체 (scm_demo_vendors) — 10개사 (ALIMTALK / PHONE_MANUAL / RPA_PORTAL 포함)
  const vendors = [
    ["V001", "사조동아원", "106-81-23451", "밀가루", "백향목 사원", "02-789-3100", "010-3241-7781", "order@sajodongaone-demo.co.kr", "익월 말 현금", "월,목", 100000, "ALIMTALK", "", "Y"],
    ["V002", "제니코식품", "214-86-51209", "버터/치즈", "김혜영 사원", "031-765-4410", "010-4812-9034", "sales@jenico-demo.co.kr", "익월 15일 현금", "매일", 50000, "ALIMTALK", "", "Y"],
    ["V003", "씨제이프레시웨이", "104-81-67890", "유제품/크림치즈", "황다솜 사원", "02-2149-6100", "010-5591-2840", "b2b@cjfreshway-demo.co.kr", "익월 말 현금", "화,금", 80000, "ALIMTALK", "", "Y"],
    ["V004", "GNFS", "129-86-30912", "베이커리 종합", "김지안 대리", "031-339-8200", "010-6320-1195", "order@gnfs-demo.co.kr", "익월 말 현금", "월,수,금", 60000, "ALIMTALK", "", "Y"],
    ["V005", "웰푸드시스템", "135-81-99402", "밀가루/분말", "박진수 과장", "031-421-5570", "010-7140-6628", "park@wellfood-demo.co.kr", "익월 25일 현금", "매일", 30000, "ALIMTALK", "", "Y"],
    ["V006", "프레롱", "220-87-44108", "프랑스 냉동생지/버터", "조선경 대리", "02-517-9040", "010-8912-3407", "order@frelon-demo.co.kr", "익월 말 현금", "수", 150000, "ALIMTALK", "", "Y"],
    ["V007", "르구르망", "211-88-77315", "이즈니버터/치즈", "안미영 주임", "02-549-7120", "010-9234-5510", "cs@legourmand-demo.co.kr", "익월 말 현금", "화,목", 100000, "ALIMTALK", "", "Y"],
    ["V008", "서울우유상암대리점", "105-19-83214", "우유/생크림", "오영란 대표", "02-372-1937", "010-2845-1937", "sangam@seoulmilk-demo.co.kr", "익월 10일 현금", "매일", 40000, "PHONE_MANUAL", "", "Y"],
    ["V009", "선인", "124-81-11820", "블루베리/필링/분말", "온누리 사원", "031-284-9100", "010-4109-8832", "order@sunin-demo.co.kr", "익월 말 현금", "월,수,금", 50000, "ALIMTALK", "", "Y"],
    ["V015", "조흥", "123-81-04519", "명란마요소스/이스트", "박치경 과장", "031-452-3101", "010-6774-3101", "wos@choheung-demo.co.kr", "익월 말 현금", "화,금", 70000, "RPA_PORTAL", "https://wos.choheung.co.kr/", "Y"],
  ] as const;

  for (const v of vendors) {
    await client.query(
      `INSERT INTO scm_demo_vendors
       (vendor_cd, vendor_nm, biz_no, category, contact_nm, tel1, tel2, email, pay_term, ship_days, min_amt, portal_type, portal_url, use_yn)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [...v]
    );
  }

  // 3. 시연 페르소나 계정 (scm_demo_users)
  const users = [
    ["U0001", "hong.gd", "홍길동", "S004", "성수 베이글 생산팀", "INTERNAL", "성수베이글", "생산1파트장", "010-8993-5722", "hong.gd@dragonfood.co.kr", "R04", "N", "Y"],
    ["U0002", "kim.cs", "김철수", "S004", "성수 베이글 생산팀", "INTERNAL", "성수베이글", "생산사원", "010-3412-8841", "kim.cs@dragonfood.co.kr", "R04", "N", "Y"],
    ["U0003", "lee.yh", "이영희", "S005", "강남 크루아상 생산팀", "INTERNAL", "강남크루아상", "생산팀장", "010-7721-4092", "lee.yh@dragonfood.co.kr", "R04", "N", "Y"],
    ["U0004", "park.mgr", "박매니저", "S002", "성수 플래그십 매장", "INTERNAL", "성수베이글", "점장", "010-6501-2045", "park.mgr@dragonfood.co.kr", "R04", "N", "Y"],
    ["U0010", "choi.buy", "최구매", "S001", "드래곤푸드 본사", "INTERNAL", "공통", "구매팀 과장", "010-9100-3310", "choi.buy@dragonfood.co.kr", "R02", "Y", "Y"],
    ["U0011", "jung.buy", "정구매", "S001", "드래곤푸드 본사", "INTERNAL", "공통", "구매팀 사원", "010-9100-3318", "jung.buy@dragonfood.co.kr", "R02", "N", "Y"],
    ["U0012", "han.admin", "한관리", "S001", "드래곤푸드 본사", "INTERNAL", "공통", "시스템관리자", "010-9100-1004", "han.admin@dragonfood.co.kr", "R01", "Y", "Y"],
    ["U0021", "sajo.baek", "백향목", "V001", "사조동아원", "VENDOR", "공급사", "영업담당", "010-3241-7781", "order@sajodongaone-demo.co.kr", "R06", "N", "Y"],
    ["U0022", "cj.hwang", "황다솜", "V003", "씨제이프레시웨이", "VENDOR", "공급사", "영업담당", "010-5591-2840", "b2b@cjfreshway-demo.co.kr", "R06", "N", "Y"],
    ["U0023", "gnfs.kim", "김지안", "V004", "GNFS", "VENDOR", "공급사", "영업담당", "010-6320-1195", "order@gnfs-demo.co.kr", "R06", "N", "Y"],
  ] as const;

  for (const u of users) {
    await client.query(
      `INSERT INTO scm_demo_users
       (user_id, login_id, user_nm, org_cd, org_nm, org_kind, brand, dept_title, mobile, email, role_cd, price_auth_yn, use_yn)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [...u]
    );
  }

  // 권한 이력 샘플 1건
  await client.query(
    `INSERT INTO scm_demo_auth_logs
     (target_user_id, target_user_nm, perm_name, prev_val, next_val, actor_id, actor_nm, reason, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      "U0010",
      "최구매",
      "단가 조정 권한(priceAuthYn)",
      "N",
      "Y",
      "U0012",
      "한관리",
      "본사 구매팀 단가 총괄 책임자 지정",
      `${prevYm}-02 09:10:00`,
    ]
  );

  // 4. 원료 마스터 (scm_demo_materials) — 10종
  const materials = [
    ["M001", "밀가루", "강력분,박력분,중력분,통밀가루,호밀가루,프랑스밀,베이글분,T55,T65", "Y"],
    ["M002", "버터", "무염버터,가염버터,발효버터,이즈니버터,앵커버터,시트버터,롤인버터,고메버터", "Y"],
    ["M003", "치즈", "크림치즈,모짜렐라,체다치즈,파마산,마스카포네,끼리,필라델피아,에멘탈", "Y"],
    ["M004", "생크림·우유", "우유,원유,흰우유,동물성생크림,휘핑크림,연유,버터밀크", "Y"],
    ["M005", "설탕·소금", "백설탕,황설탕,비정제원당,슈가파우더,천일염,게랑드소금,아카시아꿀,벌꿀", "Y"],
    ["M006", "초콜릿·코코아", "다크초콜릿,밀크초콜릿,발로나,코코아파우더,초코칩,바통초콜릿", "Y"],
    ["M007", "과일필링·분말", "블루베리필링,건무화과,건크랜베리,말차파우더,흑임자분말,아몬드분말", "Y"],
    ["M008", "소스·토핑", "명란마요소스,어니언시즈닝,갈릭소스,참깨,검은깨,양파플레이크,올리브", "Y"],
    ["M009", "이스트·개량제", "생이스트,인스턴트드라이이스트,사프이스트,베이킹파우더,제빵개량제,몰트", "Y"],
    ["M010", "포장·베이커리용품", "베이글유산지,크루아상트레이,크라프트봉투,포장박스,쇼핑백", "Y"],
  ] as const;

  for (const m of materials) {
    await client.query(
      `INSERT INTO scm_demo_materials (mat_cd, mat_nm, alias, use_yn) VALUES ($1,$2,$3,$4)`,
      [...m]
    );
  }

  // 5. 품목 마스터 (scm_demo_items) — 25종 (면세 FREE / 과세 TAX 구분)
  const items = [
    ["I001", "강력1등F 밀가루 20kg", "M001", "제분/원곡", "20kg/지대", "포", 1, "FREE", 15, "Y"],
    ["I002", "유기농 통밀가루 20kg", "M001", "제분/원곡", "20kg/지대", "포", 1, "FREE", 6, "Y"],
    ["I003", "프랑스밀 T55 바게트용 25kg", "M001", "수입제분", "25kg/지대", "포", 1, "FREE", 8, "Y"],
    ["I004", "독일산 호밀가루 10kg", "M001", "수입제분", "10kg/지대", "포", 1, "FREE", 4, "Y"],
    ["I005", "앵커 무염버터 454g×20입", "M002", "유가공/버터", "9.08kg/박스(20입)", "박스", 20, "TAX", 8, "Y"],
    ["I006", "이즈니 AOP 롤인 시트버터 1kg×10입", "M002", "수입버터", "10kg/박스(10매)", "박스", 10, "TAX", 5, "Y"],
    ["I007", "프랑스 발효 고메버터 블록 5kg", "M002", "수입버터", "5kg/블록", "박스", 1, "TAX", 4, "Y"],
    ["I008", "필라델피아 크림치즈 1.36kg×6입", "M003", "크림치즈", "8.16kg/박스(6통)", "박스", 6, "TAX", 10, "Y"],
    ["I009", "자연산 슈레드 모짜렐라치즈 2.5kg×4입", "M003", "자연치즈", "10kg/박스(4봉)", "박스", 4, "TAX", 6, "Y"],
    ["I010", "에멘탈 슬라이스 치즈 1kg×5입", "M003", "자연치즈", "5kg/박스", "박스", 5, "TAX", 3, "Y"],
    ["I011", "동물성 휘핑크림 38% 1L×12입", "M004", "생크림", "12L/박스(12팩)", "박스", 12, "TAX", 8, "Y"],
    ["I012", "서울우유 1급A 원유 1000ml×12입", "M004", "시유/면세", "12L/박스(12팩)", "박스", 12, "FREE", 10, "Y"],
    ["I013", "신안 도초 천일염(세척탈수) 20kg", "M005", "소금/면세", "20kg/포", "포", 1, "FREE", 3, "Y"],
    ["I014", "국내산 아카시아 천연벌꿀 2.4kg", "M005", "천연당/면세", "2.4kg/병", "통", 1, "FREE", 4, "Y"],
    ["I015", "정백당(백설탕) 15kg", "M005", "당류", "15kg/지대", "포", 1, "TAX", 6, "Y"],
    ["I016", "프랑스 비정제 사탕수수원당 10kg", "M005", "당류", "10kg/포", "포", 1, "TAX", 4, "Y"],
    ["I017", "발로나 크루아상 바통 다크초콜릿 1.6kg", "M006", "초콜릿", "1.6kg/박스(300스틱)", "박스", 1, "TAX", 5, "Y"],
    ["I018", "다크 커버춰 초콜릿 버튼 5kg", "M006", "초콜릿", "5kg/봉", "봉", 1, "TAX", 4, "Y"],
    ["I019", "네덜란드 무가당 코코아파우더 5kg", "M006", "코코아", "5kg/박스", "박스", 1, "TAX", 3, "Y"],
    ["I020", "와일드 블루베리 과육필링 5kg", "M007", "과일필링", "5kg/통", "통", 1, "TAX", 6, "Y"],
    ["I021", "터키산 자연건조 무화과 원물 5kg", "M007", "건과원물/면세", "5kg/박스", "박스", 1, "FREE", 5, "Y"],
    ["I022", "제주 유기농 첫물 말차분말 1kg", "M007", "분말", "1kg/봉", "봉", 1, "TAX", 4, "Y"],
    ["I023", "특제 명란마요 베이커리소스 2kg×6입", "M008", "소스", "12kg/박스(6파우치)", "박스", 6, "TAX", 6, "Y"],
    ["I024", "사프 인스턴트 드라이이스트(골드) 500g×20입", "M009", "이스트", "10kg/박스(20봉)", "박스", 20, "TAX", 4, "Y"],
    ["I025", "베이글 전용 실리콘 코팅 유산지 1000매", "M010", "포장부자재", "400×600mm/박스", "박스", 1000, "TAX", 3, "Y"],
    ["I026", "프랑스 AOP 버터 크루아상 냉동생지 70g×90입", "M002", "냉동생지", "6.3kg/박스(90개)", "박스", 90, "TAX", 6, "Y"],
  ] as const;

  for (const it of items) {
    await client.query(
      `INSERT INTO scm_demo_items
       (item_cd, item_nm, mat_cd, category, spec, unit, pack_qty, tax_type, avg_order_qty, use_yn)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [...it]
    );
  }

  // 6. 품목별 공급업체·순위·단가 매핑 (scm_demo_item_vendors) — 핵심 품목 1~3순위 복수 배정
  const itemVendors: Array<
    [string, string, number, "Y" | "N", number, string, number | null, string | null]
  > = [
    // I001 강력1등F: 1순위 사조동아원, 2순위 웰푸드시스템, 3순위 GNFS (재발주·순위변경·단가소급 핵심 품목)
    ["I001", "V001", 1, "Y", 26500, priceBaseFrom, 27200, dPlus7],
    ["I001", "V005", 2, "Y", 27000, priceBaseFrom, null, null],
    ["I001", "V004", 3, "Y", 27500, priceBaseFrom, null, null],
    // I002 통밀가루: 1순위 사조동아원, 2순위 웰푸드시스템
    ["I002", "V001", 1, "Y", 31000, priceBaseFrom, null, null],
    ["I002", "V005", 2, "Y", 31800, priceBaseFrom, null, null],
    // I003 프랑스밀 T55: 1순위 GNFS, 2순위 사조동아원, 3순위 씨제이프레시웨이 (NODLV 대체재발주 핵심 품목)
    ["I003", "V004", 1, "Y", 44000, priceBaseFrom, null, null],
    ["I003", "V001", 2, "Y", 44500, priceBaseFrom, null, null],
    ["I003", "V003", 3, "Y", 45200, priceBaseFrom, null, null],
    // I004 호밀가루
    ["I004", "V001", 1, "Y", 24000, priceBaseFrom, null, null],
    ["I004", "V005", 2, "Y", 24500, priceBaseFrom, null, null],
    // I005 앵커 무염버터: 1순위 제니코식품, 2순위 씨제이프레시웨이, 3순위 GNFS
    ["I005", "V002", 1, "Y", 124000, priceBaseFrom, null, null],
    ["I005", "V003", 2, "Y", 126000, priceBaseFrom, null, null],
    ["I005", "V004", 3, "Y", 127500, priceBaseFrom, null, null],
    // I006 이즈니 롤인 시트버터: 1순위 르구르망, 2순위 프레롱
    ["I006", "V007", 1, "Y", 168000, priceBaseFrom, null, null],
    ["I006", "V006", 2, "Y", 171000, priceBaseFrom, null, null],
    // I007 발효 고메버터: 1순위 프레롱, 2순위 르구르망
    ["I007", "V006", 1, "Y", 89000, priceBaseFrom, null, null],
    ["I007", "V007", 2, "Y", 91000, priceBaseFrom, null, null],
    // I008 필라델피아 크림치즈: 1순위 씨제이프레시웨이, 2순위 제니코식품, 3순위 GNFS
    ["I008", "V003", 1, "Y", 86000, priceBaseFrom, null, null],
    ["I008", "V002", 2, "Y", 87500, priceBaseFrom, null, null],
    ["I008", "V004", 3, "Y", 88000, priceBaseFrom, null, null],
    // I009 모짜렐라치즈: 1순위 제니코식품, 2순위 씨제이프레시웨이, 3순위 르구르망
    ["I009", "V002", 1, "Y", 92000, priceBaseFrom, null, null],
    ["I009", "V003", 2, "Y", 93500, priceBaseFrom, null, null],
    ["I009", "V007", 3, "Y", 95000, priceBaseFrom, null, null],
    // I010 에멘탈치즈
    ["I010", "V007", 1, "Y", 74000, priceBaseFrom, null, null],
    ["I010", "V002", 2, "Y", 75500, priceBaseFrom, null, null],
    // I011 동물성 휘핑크림: 1순위 씨제이프레시웨이, 2순위 서울우유상암대리점, 3순위 제니코식품
    ["I011", "V003", 1, "Y", 72000, priceBaseFrom, null, null],
    ["I011", "V008", 2, "Y", 71000, priceBaseFrom, null, null],
    ["I011", "V002", 3, "Y", 73500, priceBaseFrom, null, null],
    // I012 서울우유 원유: 1순위 서울우유상암대리점, 2순위 씨제이프레시웨이
    ["I012", "V008", 1, "Y", 28800, priceBaseFrom, null, null],
    ["I012", "V003", 2, "Y", 30000, priceBaseFrom, null, null],
    // I013 천일염
    ["I013", "V005", 1, "Y", 22000, priceBaseFrom, null, null],
    ["I013", "V001", 2, "Y", 22500, priceBaseFrom, null, null],
    // I014 아카시아꿀
    ["I014", "V009", 1, "Y", 38000, priceBaseFrom, null, null],
    ["I014", "V004", 2, "Y", 39500, priceBaseFrom, null, null],
    // I015 백설탕
    ["I015", "V001", 1, "Y", 21500, priceBaseFrom, null, null],
    ["I015", "V005", 2, "Y", 22000, priceBaseFrom, null, null],
    // I016 비정제원당
    ["I016", "V004", 1, "Y", 29000, priceBaseFrom, null, null],
    ["I016", "V009", 2, "Y", 29800, priceBaseFrom, null, null],
    // I017 발로나 바통 초콜릿
    ["I017", "V006", 1, "Y", 48000, priceBaseFrom, null, null],
    ["I017", "V009", 2, "Y", 49500, priceBaseFrom, null, null],
    // I018 다크 커버춰
    ["I018", "V009", 1, "Y", 64000, priceBaseFrom, null, null],
    ["I018", "V004", 2, "Y", 65500, priceBaseFrom, null, null],
    // I019 코코아파우더
    ["I019", "V009", 1, "Y", 58000, priceBaseFrom, null, null],
    ["I019", "V005", 2, "Y", 59000, priceBaseFrom, null, null],
    // I020 블루베리 과육필링
    ["I020", "V009", 1, "Y", 42000, priceBaseFrom, null, null],
    ["I020", "V004", 2, "Y", 43500, priceBaseFrom, null, null],
    // I021 건조 무화과
    ["I021", "V009", 1, "Y", 54000, priceBaseFrom, null, null],
    ["I021", "V004", 2, "Y", 55000, priceBaseFrom, null, null],
    // I022 제주 말차분말
    ["I022", "V009", 1, "Y", 46000, priceBaseFrom, null, null],
    ["I022", "V005", 2, "Y", 47500, priceBaseFrom, null, null],
    // I023 명란마요 베이커리소스: 1순위 조흥(RPA_PORTAL), 2순위 씨제이프레시웨이
    ["I023", "V015", 1, "Y", 68000, priceBaseFrom, null, null],
    ["I023", "V003", 2, "Y", 70500, priceBaseFrom, null, null],
    // I024 사프 드라이이스트: 1순위 조흥(RPA_PORTAL), 2순위 선인, 3순위 GNFS
    ["I024", "V015", 1, "Y", 76000, priceBaseFrom, null, null],
    ["I024", "V009", 2, "Y", 78000, priceBaseFrom, null, null],
    ["I024", "V004", 3, "Y", 79000, priceBaseFrom, null, null],
    // I025 베이글 유산지
    ["I025", "V004", 1, "Y", 34000, priceBaseFrom, null, null],
    ["I025", "V005", 2, "Y", 35000, priceBaseFrom, null, null],
    // I026 크루아상 냉동생지
    ["I026", "V006", 1, "Y", 96000, priceBaseFrom, null, null],
    ["I026", "V007", 2, "Y", 98500, priceBaseFrom, null, null],
  ];

  for (const iv of itemVendors) {
    await client.query(
      `INSERT INTO scm_demo_item_vendors
       (item_cd, vendor_cd, rank_no, use_yn, unit_price, price_from, scheduled_price, scheduled_from, upd_by, upd_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [...iv, "최구매", `${prevYm}-01 09:00:00`]
    );
  }

  // 단가 변경 이력 초기 시드 2건 (적용완료 1건 + 예약 1건)
  await client.query(
    `INSERT INTO scm_demo_price_hists
     (item_cd, vendor_cd, old_price, new_price, change_rate, price_from, status, retro_yn, retro_cnt, include_done_yn, reason, actor_id, actor_nm, created_at)
     VALUES
     ($1,$2,$3,$4,$5,$6,'APPLIED','N',0,'N',$7,'U0010','최구매',$8),
     ($9,$10,$11,$12,$13,$14,'SCHEDULED','N',0,'N',$15,'U0010','최구매',$16)`,
    [
      "I005", "V002", 120000, 124000, 3.33, priceBaseFrom, "뉴질랜드 원유가 인상에 따른 분기 단가 합의", `${prevYm}-01 10:20:00`,
      "I001", "V001", 26500, 27200, 2.64, dPlus7, "차주 수입 원맥 환율 반영 예정 단가 예약", `${dMinus1} 16:40:00`,
    ]
  );

  // 순위 변경 로그 초기 시드 1건
  await client.query(
    `INSERT INTO scm_demo_rank_logs
     (item_cd, item_nm, summary, reason, actor_id, actor_nm, created_at)
     VALUES ($1,$2,$3,$4,'U0010','최구매',$5)`,
    [
      "I001",
      "강력1등F 밀가루 20kg",
      "1순위: 사조동아원, 2순위: 웰푸드시스템, 3순위: GNFS",
      "연간 제분 단가 경쟁입찰 결과 반영",
      `${prevYm}-03 14:00:00`,
    ]
  );

  // 품목 세율 맵 (시드 계산용)
  const itemTaxMap = new Map<string, "TAX" | "FREE">();
  const itemMetaMap = new Map<string, { itemNm: string; spec: string; unit: string }>();
  for (const it of items) {
    itemTaxMap.set(it[0], it[7]);
    itemMetaMap.set(it[0], { itemNm: it[1], spec: it[4], unit: it[5] });
  }

  interface SeedPoLineSpec {
    itemCd: string;
    qty: number;
    unitPrice: number;
    rcvQty?: number;
    returnQty?: number;
    closeQty?: number;
    vendorAvailQty?: number | null;
  }

  interface SeedPoSpec {
    poNo: string;
    poDt: string;
    regAt: string;
    orgCd: string;
    reqUserId: string;
    reqUserNm: string;
    vendorCd: string;
    dueDt: string;
    memo: string;
    status: string;
    lastGrDt?: string | null;
    apprBy?: string | null;
    apprNm?: string | null;
    apprAt?: string | null;
    rejectReason?: string | null;
    sendBy?: string | null;
    sendNm?: string | null;
    sendAt?: string | null;
    ackBy?: string | null;
    ackNm?: string | null;
    ackAt?: string | null;
    ackType?: string;
    vendorReplyNote?: string | null;
    promisedDt?: string | null;
    rpaStatus?: string;
    rpaRefNo?: string | null;
    rpaExecutedAt?: string | null;
    nodlvReason?: string | null;
    nodlvBy?: string | null;
    nodlvNm?: string | null;
    nodlvAt?: string | null;
    closeYn?: "Y" | "N";
    closeReason?: string | null;
    closeBy?: string | null;
    closeNm?: string | null;
    closeAt?: string | null;
    hqConfBy?: string | null;
    hqConfNm?: string | null;
    hqConfAt?: string | null;
    hqMemo?: string | null;
    lines: SeedPoLineSpec[];
  }

  const ymCompact = currentYm.replace("-", "");
  const prevCompact = prevYm.replace("-", "");

  const seedPos: SeedPoSpec[] = [
    // 1. DRAFT (홍길동 작성 임시저장 — A-02 상단 임시저장 배너 즉시 불러오기)
    {
      poNo: `PO-${ymCompact}-001`,
      poDt: today,
      regAt: `${today} 08:15:00`,
      orgCd: "S004",
      reqUserId: "U0001",
      reqUserNm: "홍길동",
      vendorCd: "V001",
      dueDt: dPlus2,
      memo: "주말 성수 플래그십 베이글 증산분 사전 준비 (수량 최종 점검 중)",
      status: "DRAFT",
      lines: [
        { itemCd: "I001", qty: 10, unitPrice: 26500 },
        { itemCd: "I004", qty: 4, unitPrice: 24000 },
      ],
    },
    // 2-1. REQ (홍길동 2일 전 요청 — 24h 초과 지연 ⚠ 2일째)
    {
      poNo: `PO-${ymCompact}-002`,
      poDt: dMinus2,
      regAt: `${dMinus2} 08:20:00`,
      orgCd: "S004",
      reqUserId: "U0001",
      reqUserNm: "홍길동",
      vendorCd: "V002",
      dueDt: dPlus1,
      memo: "어니언·치즈베이글 생산라인 버터·모짜렐라 정기 발주",
      status: "REQ",
      lines: [
        { itemCd: "I005", qty: 5, unitPrice: 124000 },
        { itemCd: "I009", qty: 3, unitPrice: 92000 },
      ],
    },
    // 2-2. REQ (홍길동 당일 요청 — V015 조흥 RPA_PORTAL 외부 자체 발주몰 자동발주 시연용)
    {
      poNo: `PO-${ymCompact}-003`,
      poDt: today,
      regAt: `${today} 08:45:00`,
      orgCd: "S004",
      reqUserId: "U0001",
      reqUserNm: "홍길동",
      vendorCd: "V015",
      dueDt: dPlus2,
      memo: "시그니처 명란마요 베이글용 특제소스 및 사프 골드 이스트 보충",
      status: "REQ",
      lines: [
        { itemCd: "I023", qty: 6, unitPrice: 68000 },
        { itemCd: "I024", qty: 3, unitPrice: 76000 },
      ],
    },
    // 2-3. REQ (이영희 S005 강남 크루아상 생산팀 당일 요청 — 타 조직 데이터 격리 시연용)
    {
      poNo: `PO-${ymCompact}-004`,
      poDt: today,
      regAt: `${today} 09:05:00`,
      orgCd: "S005",
      reqUserId: "U0003",
      reqUserNm: "이영희",
      vendorCd: "V006",
      dueDt: dPlus3,
      memo: "강남 크루아상 공방 프랑스 발효버터 및 바통 다크초콜릿 발주",
      status: "REQ",
      lines: [
        { itemCd: "I007", qty: 4, unitPrice: 89000 },
        { itemCd: "I017", qty: 5, unitPrice: 48000 },
        { itemCd: "I026", qty: 4, unitPrice: 96000 },
      ],
    },
    // 3. REJ (홍길동 발주 반려 건 — 홍길동만 수정 가능, 동료 김철수는 수정 불가)
    {
      poNo: `PO-${ymCompact}-005`,
      poDt: dMinus1,
      regAt: `${dMinus1} 11:10:00`,
      orgCd: "S004",
      reqUserId: "U0001",
      reqUserNm: "홍길동",
      vendorCd: "V007",
      dueDt: dPlus2,
      memo: "신메뉴 프레첼 버터샌드 테스트용 이즈니 시트버터 요청",
      status: "REJ",
      apprBy: "U0010",
      apprNm: "최구매",
      apprAt: `${dMinus1} 14:20:00`,
      rejectReason: "본사 냉동창고 안전재고 우선 이관 후 부족분 3박스 이내로 수량 조정하여 재요청 바랍니다.",
      lines: [
        { itemCd: "I006", qty: 6, unitPrice: 168000 },
      ],
    },
    // 4-1. SENT (V001 사조동아원 당일 전송 건 — 외부업체 C-02 미확인 1번 건)
    {
      poNo: `PO-${ymCompact}-006`,
      poDt: today,
      regAt: `${today} 07:50:00`,
      orgCd: "S004",
      reqUserId: "U0001",
      reqUserNm: "홍길동",
      vendorCd: "V001",
      dueDt: dPlus2,
      memo: "오전 7시 이전 생산센터 화물엘리베이터 하차 요망",
      status: "SENT",
      apprBy: "U0010",
      apprNm: "최구매",
      apprAt: `${today} 08:30:00`,
      sendBy: "U0010",
      sendNm: "최구매",
      sendAt: `${today} 08:30:00`,
      lines: [
        { itemCd: "I001", qty: 12, unitPrice: 26500 },
        { itemCd: "I015", qty: 4, unitPrice: 21500 },
      ],
    },
    // 4-2. SENT (V001 사조동아원 2일 전 전송 지연 건 — 외부업체 C-02 미확인 2번 건, ⚠ 2일째)
    {
      poNo: `PO-${ymCompact}-007`,
      poDt: dMinus2,
      regAt: `${dMinus2} 09:00:00`,
      orgCd: "S002",
      reqUserId: "U0004",
      reqUserNm: "박매니저",
      vendorCd: "V001",
      dueDt: dPlus1,
      memo: "성수 플래그십 매장 오픈 베이크용 소분 밀가루 발주",
      status: "SENT",
      apprBy: "U0010",
      apprNm: "최구매",
      apprAt: `${dMinus2} 09:30:00`,
      sendBy: "U0010",
      sendNm: "최구매",
      sendAt: `${dMinus2} 09:30:00`,
      lines: [
        { itemCd: "I001", qty: 6, unitPrice: 26500 },
        { itemCd: "I002", qty: 3, unitPrice: 31000 },
      ],
    },
    // 4-3. SENT (V008 서울우유상암대리점 PHONE_MANUAL — 본사 B-02 대리접수 시연용)
    {
      poNo: `PO-${ymCompact}-008`,
      poDt: today,
      regAt: `${today} 08:05:00`,
      orgCd: "S004",
      reqUserId: "U0002",
      reqUserNm: "김철수",
      vendorCd: "V008",
      dueDt: dPlus1,
      memo: "생크림 베이글 샌드용 원유 및 휘핑크림 익일 새벽 입고 요청",
      status: "SENT",
      apprBy: "U0010",
      apprNm: "최구매",
      apprAt: `${today} 08:40:00`,
      sendBy: "U0010",
      sendNm: "최구매",
      sendAt: `${today} 08:40:00`,
      lines: [
        { itemCd: "I012", qty: 8, unitPrice: 28800 },
        { itemCd: "I011", qty: 4, unitPrice: 71000 },
      ],
    },
    // 5. NODLV (V004 GNFS 납품 불가 회신 — B-01/B-02 최상단 경보 & 사조동아원/CJ 후순위 재발주 시연용)
    {
      poNo: `PO-${ymCompact}-009`,
      poDt: dMinus1,
      regAt: `${dMinus1} 09:15:00`,
      orgCd: "S004",
      reqUserId: "U0001",
      reqUserNm: "홍길동",
      vendorCd: "V004",
      dueDt: dPlus1,
      memo: "프랑스밀 바게트 베이글 생산 긴급 투입분",
      status: "NODLV",
      apprBy: "U0010",
      apprNm: "최구매",
      apprAt: `${dMinus1} 10:00:00`,
      sendBy: "U0010",
      sendNm: "최구매",
      sendAt: `${dMinus1} 10:00:00`,
      nodlvReason: "원료 수급 지연으로 금주 납품 불가",
      nodlvBy: "U0023",
      nodlvNm: "김지안",
      nodlvAt: `${dMinus1} 11:25:00`,
      lines: [
        { itemCd: "I003", qty: 8, unitPrice: 44000 },
        { itemCd: "I001", qty: 6, unitPrice: 27500 },
      ],
    },
    // 6. ACK (V001 사조동아원 확인 완료, 입고예정일 3일 경과 지연 ⚠ 3일 경과 — A-05 입고 & AI OCR 대조 시연용)
    {
      poNo: `PO-${ymCompact}-010`,
      poDt: dMinus5,
      regAt: `${dMinus5} 09:10:00`,
      orgCd: "S004",
      reqUserId: "U0001",
      reqUserNm: "홍길동",
      vendorCd: "V001",
      dueDt: dMinus3,
      memo: "성수 생산센터 주간 메인 밀가루·통밀가루 발주 (명세서 검수 입고 대상)",
      status: "ACK",
      apprBy: "U0010",
      apprNm: "최구매",
      apprAt: `${dMinus5} 09:40:00`,
      sendBy: "U0010",
      sendNm: "최구매",
      sendAt: `${dMinus5} 09:40:00`,
      ackBy: "U0021",
      ackNm: "백향목",
      ackAt: `${dMinus5} 10:15:00`,
      ackType: "VENDOR",
      vendorReplyNote: "전량 정상 출고 확정 (오전 06:30 도착 예정)",
      promisedDt: dMinus3,
      lines: [
        { itemCd: "I001", qty: 15, unitPrice: 26500, vendorAvailQty: 15 },
        { itemCd: "I002", qty: 5, unitPrice: 31000, vendorAvailQty: 5 },
      ],
    },
    // 7. PART (V003 씨제이프레시웨이 1차 부분입고 완료 + SVG 거래명세서 첨부, due_dt 4일 경과 ⚠ 4일 경과)
    {
      poNo: `PO-${ymCompact}-011`,
      poDt: dMinus5,
      regAt: `${dMinus5} 10:00:00`,
      orgCd: "S004",
      reqUserId: "U0001",
      reqUserNm: "홍길동",
      vendorCd: "V003",
      dueDt: dMinus4,
      memo: "크림치즈 라인업 대량 생산분 (크림치즈 4박스 미입고 잔량 존재)",
      status: "PART",
      lastGrDt: dMinus4,
      apprBy: "U0010",
      apprNm: "최구매",
      apprAt: `${dMinus5} 10:30:00`,
      sendBy: "U0010",
      sendNm: "최구매",
      sendAt: `${dMinus5} 10:30:00`,
      ackBy: "U0022",
      ackNm: "황다솜",
      ackAt: `${dMinus5} 11:10:00`,
      ackType: "VENDOR",
      vendorReplyNote: "필라델피아 크림치즈 8박스 선발송, 잔여 4박스 차주 입고 협의",
      promisedDt: dMinus4,
      lines: [
        { itemCd: "I008", qty: 12, unitPrice: 86000, rcvQty: 8, vendorAvailQty: 8 },
        { itemCd: "I011", qty: 6, unitPrice: 72000, rcvQty: 6, vendorAvailQty: 6 },
      ],
    },
    // 8-1. RCV (V001 사조동아원 잔량마감 closeYn='Y' 완료 건 — B-03 본사 확인 시연용)
    {
      poNo: `PO-${ymCompact}-012`,
      poDt: dMinus3,
      regAt: `${dMinus3} 08:40:00`,
      orgCd: "S004",
      reqUserId: "U0001",
      reqUserNm: "홍길동",
      vendorCd: "V001",
      dueDt: dMinus1,
      memo: "베이글 베이스 강력분 발주 (파렛트 적재 한도로 18포 인수 후 2포 잔량마감)",
      status: "RCV",
      lastGrDt: dMinus1,
      apprBy: "U0010",
      apprNm: "최구매",
      apprAt: `${dMinus3} 09:10:00`,
      sendBy: "U0010",
      sendNm: "최구매",
      sendAt: `${dMinus3} 09:10:00`,
      ackBy: "U0021",
      ackNm: "백향목",
      ackAt: `${dMinus3} 09:50:00`,
      ackType: "VENDOR",
      vendorReplyNote: "정상 납품 확인",
      promisedDt: dMinus1,
      closeYn: "Y",
      closeReason: "생산창고 적재 공간 부족으로 미입고 2포 합의 잔량마감",
      closeBy: "U0001",
      closeNm: "홍길동",
      closeAt: `${dMinus1} 11:30:00`,
      lines: [
        { itemCd: "I001", qty: 20, unitPrice: 26500, rcvQty: 18, closeQty: 2, vendorAvailQty: 20 },
      ],
    },
    // 8-2. RCV (V002 제니코식품 전량 입고완료 건 — B-03 반품·차감 등록 및 본사 확인 ➔ 구매완료 시연용)
    {
      poNo: `PO-${ymCompact}-013`,
      poDt: dMinus2,
      regAt: `${dMinus2} 09:30:00`,
      orgCd: "S004",
      reqUserId: "U0001",
      reqUserNm: "홍길동",
      vendorCd: "V002",
      dueDt: dMinus1,
      memo: "앵커 무염버터 및 자연산 모짜렐라 전량 입고 검수 완료",
      status: "RCV",
      lastGrDt: dMinus1,
      apprBy: "U0010",
      apprNm: "최구매",
      apprAt: `${dMinus2} 10:05:00`,
      sendBy: "U0010",
      sendNm: "최구매",
      sendAt: `${dMinus2} 10:05:00`,
      ackBy: "U0010",
      ackNm: "김혜영",
      ackAt: `${dMinus2} 10:40:00`,
      ackType: "VENDOR",
      vendorReplyNote: "냉장탑차 직배송 완료",
      promisedDt: dMinus1,
      lines: [
        { itemCd: "I005", qty: 6, unitPrice: 124000, rcvQty: 6, vendorAvailQty: 6 },
        { itemCd: "I009", qty: 4, unitPrice: 92000, rcvQty: 4, vendorAvailQty: 4 },
      ],
    },
    // 9-1. DONE (전월 lockedMonth 구매완료 1건 — 단가 과거 소급 시 마감월 잠금 방어 lockedMonthYn='Y' 시연용)
    {
      poNo: `PO-${prevCompact}-091`,
      poDt: prevDonePoDt,
      regAt: `${prevDonePoDt} 09:00:00`,
      orgCd: "S004",
      reqUserId: "U0001",
      reqUserNm: "홍길동",
      vendorCd: "V001",
      dueDt: prevDoneGrDt,
      memo: "전월 정기 제분 원료 입고 및 월마감 정산 확정분",
      status: "DONE",
      lastGrDt: prevDoneGrDt,
      apprBy: "U0010",
      apprNm: "최구매",
      apprAt: `${prevDonePoDt} 09:30:00`,
      sendBy: "U0010",
      sendNm: "최구매",
      sendAt: `${prevDonePoDt} 09:30:00`,
      ackBy: "U0021",
      ackNm: "백향목",
      ackAt: `${prevDonePoDt} 10:00:00`,
      ackType: "VENDOR",
      vendorReplyNote: "납품 완료",
      promisedDt: prevDoneGrDt,
      hqConfBy: "U0010",
      hqConfNm: "최구매",
      hqConfAt: `${prevDoneGrDt} 17:00:00`,
      hqMemo: "전월 전자계산서 대사 및 마감 확정",
      lines: [
        { itemCd: "I001", qty: 25, unitPrice: 26500, rcvQty: 25, vendorAvailQty: 25 },
      ],
    },
    // 9-2. DONE (당월 currentMonth 구매완료 1번 건 — V001 사조동아원 면세 840,000원 전자계산서 100% 일치 시연용)
    {
      poNo: `PO-${ymCompact}-014`,
      poDt: curDonePoDt1,
      regAt: `${curDonePoDt1} 08:30:00`,
      orgCd: "S004",
      reqUserId: "U0001",
      reqUserNm: "홍길동",
      vendorCd: "V001",
      dueDt: curDoneGrDt1,
      memo: "당월 1차 밀가루·통밀가루 정기 입고 완료분",
      status: "DONE",
      lastGrDt: curDoneGrDt1,
      apprBy: "U0010",
      apprNm: "최구매",
      apprAt: `${curDonePoDt1} 09:00:00`,
      sendBy: "U0010",
      sendNm: "최구매",
      sendAt: `${curDonePoDt1} 09:00:00`,
      ackBy: "U0021",
      ackNm: "백향목",
      ackAt: `${curDonePoDt1} 09:35:00`,
      ackType: "VENDOR",
      vendorReplyNote: "정상 출고 완료",
      promisedDt: curDoneGrDt1,
      hqConfBy: "U0010",
      hqConfNm: "최구매",
      hqConfAt: `${curDoneGrDt1} 16:20:00`,
      hqMemo: "거래명세서 수량 일치 본사 매입확정",
      lines: [
        { itemCd: "I001", qty: 20, unitPrice: 26500, rcvQty: 20, vendorAvailQty: 20 },
        { itemCd: "I002", qty: 10, unitPrice: 31000, rcvQty: 10, vendorAvailQty: 10 },
      ],
    },
    // 9-3. DONE (당월 currentMonth 구매완료 2번 건 — V002 제니코식품 과세 1,091,200원 vs 세금계산서 1,091,300원 단수차액 100원 대사 시연용)
    {
      poNo: `PO-${ymCompact}-015`,
      poDt: curDonePoDt2,
      regAt: `${curDonePoDt2} 09:00:00`,
      orgCd: "S005",
      reqUserId: "U0003",
      reqUserNm: "이영희",
      vendorCd: "V002",
      dueDt: curDoneGrDt2,
      memo: "강남 크루아상 공방 앵커 무염버터 정기 매입 확정분",
      status: "DONE",
      lastGrDt: curDoneGrDt2,
      apprBy: "U0010",
      apprNm: "최구매",
      apprAt: `${curDonePoDt2} 09:25:00`,
      sendBy: "U0010",
      sendNm: "최구매",
      sendAt: `${curDonePoDt2} 09:25:00`,
      ackBy: "U0010",
      ackNm: "김혜영",
      ackAt: `${curDonePoDt2} 10:10:00`,
      ackType: "VENDOR",
      vendorReplyNote: "정상 납품 완료",
      promisedDt: curDoneGrDt2,
      hqConfBy: "U0010",
      hqConfNm: "최구매",
      hqConfAt: `${curDoneGrDt2} 17:10:00`,
      hqMemo: "본사 매입검수 완료",
      lines: [
        { itemCd: "I005", qty: 8, unitPrice: 124000, rcvQty: 8, vendorAvailQty: 8 },
      ],
    },
  ];

  // 발주 헤더 + 라인 적재
  for (const po of seedPos) {
    let poSupply = 0;
    let poVat = 0;
    let confSupplyTotal = 0;
    let confVatTotal = 0;
    const hasInbound = po.status === "PART" || po.status === "RCV" || po.status === "DONE";

    const computedLines = po.lines.map((ln, idx) => {
      const taxType = itemTaxMap.get(ln.itemCd) ?? "TAX";
      const supplyAmt = ln.qty * ln.unitPrice;
      const vatAmt = taxType === "TAX" ? Math.trunc(supplyAmt * 0.1) : 0;
      const amt = supplyAmt + vatAmt;
      poSupply += supplyAmt;
      poVat += vatAmt;

      const rcvQty = ln.rcvQty ?? 0;
      const returnQty = ln.returnQty ?? 0;
      const closeQty = ln.closeQty ?? 0;
      const netQty = Math.max(0, rcvQty - returnQty);
      const confSupply = hasInbound ? netQty * ln.unitPrice : 0;
      const confVat = hasInbound && taxType === "TAX" ? Math.trunc(confSupply * 0.1) : 0;
      const confAmt = confSupply + confVat;
      confSupplyTotal += confSupply;
      confVatTotal += confVat;

      return {
        lineNo: idx + 1,
        itemCd: ln.itemCd,
        qty: ln.qty,
        unitPrice: ln.unitPrice,
        supplyAmt,
        vatAmt,
        amt,
        rcvQty,
        returnQty,
        closeQty,
        vendorAvailQty: ln.vendorAvailQty ?? null,
        confSupply,
        confVat,
        confAmt,
      };
    });

    const poAmt = poSupply + poVat;
    const confAmtTotal = confSupplyTotal + confVatTotal;
    const token = `VTOK-${po.vendorCd}-${po.poNo}`;

    await client.query(
      `INSERT INTO scm_demo_pos (
        po_no, po_dt, reg_at, org_cd, req_user_id, req_user_nm, vendor_cd, due_dt, memo,
        orig_po_amt, po_supply_amt, po_vat_amt, po_amt,
        conf_supply_amt, conf_vat_amt, conf_amt, claim_deduct_amt,
        status, last_gr_dt,
        appr_by, appr_nm, appr_at, reject_reason,
        send_by, send_nm, send_at,
        ack_by, ack_nm, ack_at, ack_type, vendor_reply_note, promised_dt,
        rpa_status, rpa_ref_no, rpa_executed_at,
        nodlv_reason, nodlv_by, nodlv_nm, nodlv_at,
        close_yn, close_reason, close_by, close_nm, close_at,
        hq_conf_by, hq_conf_nm, hq_conf_at, hq_memo, vendor_token
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,
        $10,$11,$12,$13,
        $14,$15,$16,0,
        $17,$18,
        $19,$20,$21,$22,
        $23,$24,$25,
        $26,$27,$28,$29,$30,$31,
        $32,$33,$34,
        $35,$36,$37,$38,
        $39,$40,$41,$42,$43,
        $44,$45,$46,$47,$48
      )`,
      [
        po.poNo, po.poDt, po.regAt, po.orgCd, po.reqUserId, po.reqUserNm, po.vendorCd, po.dueDt, po.memo,
        poAmt, poSupply, poVat, poAmt,
        hasInbound ? confSupplyTotal : null,
        hasInbound ? confVatTotal : null,
        hasInbound ? confAmtTotal : null,
        po.status, po.lastGrDt ?? null,
        po.apprBy ?? null, po.apprNm ?? null, po.apprAt ?? null, po.rejectReason ?? null,
        po.sendBy ?? null, po.sendNm ?? null, po.sendAt ?? null,
        po.ackBy ?? null, po.ackNm ?? null, po.ackAt ?? null, po.ackType ?? "NONE", po.vendorReplyNote ?? null, po.promisedDt ?? null,
        po.rpaStatus ?? "NONE", po.rpaRefNo ?? null, po.rpaExecutedAt ?? null,
        po.nodlvReason ?? null, po.nodlvBy ?? null, po.nodlvNm ?? null, po.nodlvAt ?? null,
        po.closeYn ?? "N", po.closeReason ?? null, po.closeBy ?? null, po.closeNm ?? null, po.closeAt ?? null,
        po.hqConfBy ?? null, po.hqConfNm ?? null, po.hqConfAt ?? null, po.hqMemo ?? null, token,
      ]
    );

    for (const cl of computedLines) {
      await client.query(
        `INSERT INTO scm_demo_po_lines (
          po_no, line_no, item_cd, qty, orig_unit_price, unit_price,
          supply_amt, vat_amt, amt,
          rcv_qty, return_qty, close_qty, vendor_avail_qty,
          conf_supply_amt, conf_vat_amt, conf_amt
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [
          po.poNo, cl.lineNo, cl.itemCd, cl.qty, cl.unitPrice, cl.unitPrice,
          cl.supplyAmt, cl.vatAmt, cl.amt,
          cl.rcvQty, cl.returnQty, cl.closeQty, cl.vendorAvailQty,
          cl.confSupply, cl.confVat, cl.confAmt,
        ]
      );
    }

    // 상태 이력 기본 적재
    await client.query(
      `INSERT INTO scm_demo_po_logs (po_no, org_cd, action_type, prev_status, next_status, actor_id, actor_nm, detail, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        po.poNo,
        po.orgCd,
        po.status === "DRAFT" ? "임시저장" : "발주요청",
        null,
        po.status === "DRAFT" ? "DRAFT" : "REQ",
        po.reqUserId,
        po.reqUserNm,
        po.memo,
        po.regAt,
      ]
    );

    if (po.apprAt && po.status !== "REJ") {
      await client.query(
        `INSERT INTO scm_demo_po_logs (po_no, org_cd, action_type, prev_status, next_status, actor_id, actor_nm, detail, created_at)
         VALUES ($1,$2,'본사승인·전송','REQ','SENT',$3,$4,'본사 승인 및 공급업체 발주서 전송',$5)`,
        [po.poNo, po.orgCd, po.apprBy, po.apprNm, po.apprAt]
      );
    }
    if (po.status === "REJ" && po.apprAt) {
      await client.query(
        `INSERT INTO scm_demo_po_logs (po_no, org_cd, action_type, prev_status, next_status, actor_id, actor_nm, detail, created_at)
         VALUES ($1,$2,'본사반려','REQ','REJ',$3,$4,$5,$6)`,
        [po.poNo, po.orgCd, po.apprBy, po.apprNm, po.rejectReason ?? "", po.apprAt]
      );
    }
    if (po.status === "NODLV" && po.nodlvAt) {
      await client.query(
        `INSERT INTO scm_demo_po_logs (po_no, org_cd, action_type, prev_status, next_status, actor_id, actor_nm, detail, created_at)
         VALUES ($1,$2,'납품불가회신','SENT','NODLV',$3,$4,$5,$6)`,
        [po.poNo, po.orgCd, po.nodlvBy, po.nodlvNm, po.nodlvReason ?? "", po.nodlvAt]
      );
    }
    if (po.ackAt) {
      await client.query(
        `INSERT INTO scm_demo_po_logs (po_no, org_cd, action_type, prev_status, next_status, actor_id, actor_nm, detail, created_at)
         VALUES ($1,$2,'업체납품확인','SENT','ACK',$3,$4,$5,$6)`,
        [po.poNo, po.orgCd, po.ackBy, po.ackNm, po.vendorReplyNote ?? "납품 확인", po.ackAt]
      );
    }
  }

  // 7. 입고 이력 및 실물 한국형 SVG 거래명세서 첨부 (PART / RCV / DONE 총 6개 발주건)
  const vendorMeta = new Map<string, { nm: string; biz: string; contact: string; mobile: string }>(
    vendors.map((v) => [v[0], { nm: v[1], biz: v[2], contact: v[4], mobile: v[6] }])
  );
  const orgNameMap = new Map<string, string>(orgs.map((o) => [o[0], o[1]]));

  let grSeqCounter = 1;
  for (const po of seedPos) {
    if (!["PART", "RCV", "DONE"].includes(po.status)) continue;
    const grDt = po.lastGrDt ?? today;
    const vInfo = vendorMeta.get(po.vendorCd)!;
    const orgNm = orgNameMap.get(po.orgCd) ?? po.orgCd;

    const svgLines: StatementSvgLine[] = po.lines.map((ln) => {
      const meta = itemMetaMap.get(ln.itemCd)!;
      const tax = itemTaxMap.get(ln.itemCd) ?? "TAX";
      const rcv = ln.rcvQty ?? 0;
      const sup = rcv * ln.unitPrice;
      const vat = tax === "TAX" ? Math.trunc(sup * 0.1) : 0;
      return {
        itemNm: meta.itemNm,
        specUnit: `${meta.spec} (${meta.unit})`,
        qty: rcv,
        unitPrice: ln.unitPrice,
        supplyAmt: sup,
        vatAmt: vat,
      };
    });

    const docNo = `ST-${grDt.replace(/-/g, "")}-${String(grSeqCounter).padStart(3, "0")}`;
    const svgUrl = buildKoreanStatementSvgDataUrl({
      docNo,
      docDate: grDt,
      vendorNm: vInfo.nm,
      vendorBizNo: vInfo.biz,
      vendorContact: vInfo.contact,
      orgNm,
      poNo: po.poNo,
      lines: svgLines,
    });

    const inspBy = po.poNo.endsWith("-013") ? "U0002" : po.reqUserId;
    const inspNm = po.poNo.endsWith("-013") ? "김철수" : po.reqUserNm;
    const grNo = `GR-${grDt.replace(/-/g, "")}-${String(grSeqCounter).padStart(3, "0")}`;
    grSeqCounter += 1;

    for (let idx = 0; idx < po.lines.length; idx++) {
      const ln = po.lines[idx];
      const rcv = ln.rcvQty ?? 0;
      if (rcv <= 0) continue;
      const tax = itemTaxMap.get(ln.itemCd) ?? "TAX";
      const sup = rcv * ln.unitPrice;
      const vat = tax === "TAX" ? Math.trunc(sup * 0.1) : 0;
      const diffQty = rcv - ln.qty;
      const diffReason =
        diffQty < 0
          ? po.closeYn === "Y"
            ? "적재 한도 초과분 합의 잔량마감"
            : "1차 선발송 부분입고 (잔량 차주 입고 예정)"
          : "";

      await client.query(
        `INSERT INTO scm_demo_grs (
          gr_no, po_no, line_no, seq, gr_type,
          org_cd, vendor_cd, item_cd, po_qty, gr_dt, gr_qty, diff_qty, diff_reason,
          gr_price, gr_supply_amt, gr_vat_amt, gr_amt,
          insp_by, insp_nm, reg_at,
          attach_name, attach_mime, attach_data_url,
          ocr_verified_yn, ocr_summary, hq_conf_yn, close_yn
        ) VALUES (
          $1,$2,$3,1,'INBOUND',
          $4,$5,$6,$7,$8,$9,$10,$11,
          $12,$13,$14,$15,
          $16,$17,$18,
          $19,'image/svg+xml',$20,
          'Y',$21,$22,$23
        )`,
        [
          grNo, po.poNo, idx + 1,
          po.orgCd, po.vendorCd, ln.itemCd, ln.qty, grDt, rcv, diffQty, diffReason,
          ln.unitPrice, sup, vat, sup + vat,
          inspBy, inspNm, `${grDt} 10:30:00`,
          `거래명세서_${vInfo.nm}_${po.poNo}.svg`, svgUrl,
          `문서번호 ${docNo} | ${po.lines.length}개 품목 AI OCR 대조 완료`,
          po.status === "DONE" ? "Y" : "N",
          po.closeYn ?? "N",
        ]
      );
    }

    await client.query(
      `INSERT INTO scm_demo_po_logs (po_no, org_cd, action_type, prev_status, next_status, actor_id, actor_nm, detail, created_at)
       VALUES ($1,$2,$3,'ACK',$4,$5,$6,$7,$8)`,
      [
        po.poNo,
        po.orgCd,
        po.status === "PART" ? "1차부분입고" : "입고검수완료",
        po.status === "PART" ? "PART" : "RCV",
        inspBy,
        inspNm,
        `거래명세서(${docNo}) 첨부 및 실물 수량 검수 등록`,
        `${grDt} 10:30:00`,
      ]
    );

    if (po.closeYn === "Y" && po.closeAt) {
      await client.query(
        `INSERT INTO scm_demo_po_logs (po_no, org_cd, action_type, prev_status, next_status, actor_id, actor_nm, detail, created_at)
         VALUES ($1,$2,'잔량마감','PART','RCV',$3,$4,$5,$6)`,
        [po.poNo, po.orgCd, po.closeBy, po.closeNm, po.closeReason ?? "", po.closeAt]
      );
    }

    if (po.status === "DONE" && po.hqConfAt) {
      await client.query(
        `INSERT INTO scm_demo_po_logs (po_no, org_cd, action_type, prev_status, next_status, actor_id, actor_nm, detail, created_at)
         VALUES ($1,$2,'본사매입확정','RCV','DONE',$3,$4,$5,$6)`,
        [po.poNo, po.orgCd, po.hqConfBy, po.hqConfNm, po.hqMemo ?? "", po.hqConfAt]
      );
    }
  }

  // 8. 알림톡·문자 발송 이력 시드 (scm_demo_noti_logs)
  const notiLogs = [
    [
      `PO-${ymCompact}-006`, "백향목 사원 (사조동아원)", "010-3241-7781", "V001",
      "카카오 알림톡", "TPL_PO_SEND_01", "[드래곤푸드] 신규 발주서 도착 안내",
      `사조동아원 귀중, 성수 베이글 생산팀 발주서(PO-${ymCompact}-006, ₩412,600)가 접수되었습니다. 납품 가능 여부를 확인해 주세요.`,
      "발주서 확인 및 납품회신", "VENDOR", "V001", null, "성공", `${today} 08:30:05`,
    ],
    [
      `PO-${ymCompact}-007`, "백향목 사원 (사조동아원)", "010-3241-7781", "V001",
      "카카오 알림톡", "TPL_PO_SEND_01", "[드래곤푸드] 신규 발주서 도착 안내",
      `사조동아원 귀중, 성수 플래그십 매장 발주서(PO-${ymCompact}-007, ₩252,000)가 접수되었습니다. 24시간 이상 미확인 상태입니다.`,
      "발주서 확인 및 납품회신", "VENDOR", "V001", null, "성공", `${dMinus2} 09:30:05`,
    ],
    [
      `PO-${ymCompact}-009`, "최구매 과장 (드래곤푸드 본사)", "010-9100-3310", "S001",
      "카카오 알림톡", "TPL_PO_NODLV_99", "[긴급] 공급업체 납품 불가 회신 경보",
      `GNFS에서 발주서(PO-${ymCompact}-009) 납품 불가를 회신했습니다. 사유: 원료 수급 지연으로 금주 납품 불가. 후순위 업체로 즉시 재발주 바랍니다.`,
      "대체 공급업체 재발주", "HQ", null, "U0010", "성공", `${dMinus1} 11:25:03`,
    ],
    [
      `PO-${ymCompact}-005`, "홍길동 파트장 (성수 베이글 생산팀)", "010-8993-5722", "S004",
      "카카오 알림톡", "TPL_PO_REJ_02", "[드래곤푸드] 발주 요청 반려 안내",
      `요청하신 발주서(PO-${ymCompact}-005)가 반려되었습니다. 사유: 본사 안전재고 우선 이관 후 수량 조정 재요청 요망.`,
      "반려 발주서 수정하기", "ORDERER", null, "U0001", "성공", `${dMinus1} 14:20:04`,
    ],
  ] as const;

  for (const nl of notiLogs) {
    await client.query(
      `INSERT INTO scm_demo_noti_logs (
        po_no, recipient_nm, recipient_mobile, recipient_org_cd,
        channel, template_code, title, message, button_label,
        target_role, target_vendor_cd, target_user_id, result, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [...nl]
    );
  }

  // 9. 세금계산서·계산서 (scm_demo_tax_invoices) & 월 마감 잠금 (scm_demo_period_locks)
  // 전월: V001 사조동아원 면세 662,500원 100% 일치 -> 마감 잠금(locked_yn='Y') & 지급요청완료
  await client.query(
    `INSERT INTO scm_demo_tax_invoices (
      year_month, issue_dt, vendor_cd, doc_kind, approval_no,
      supply_amt, vat_amt, total_amt, diff_approved_yn, diff_memo, payment_req_yn, payment_req_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
      prevYm,
      `${prevYm}-28`,
      "V001",
      "전자계산서(면세)",
      `${prevCompact}28-41000112-88210041`,
      662500,
      0,
      662500,
      "N",
      "",
      "Y",
      `${currentYm}-02 10:00:00`,
    ]
  );

  await client.query(
    `INSERT INTO scm_demo_period_locks (
      year_month, locked_yn, total_conf_amt, total_tax_inv_amt,
      approved_diff_amt, unmatched_diff_amt, payment_status,
      locked_by, locked_nm, locked_at, note
    ) VALUES ($1,'Y',662500,662500,0,0,'지급요청완료','U0010','최구매',$2,$3)`,
    [
      prevYm,
      `${currentYm}-02 09:50:00`,
      "전월 매입 세금계산서·계산서 1:1 대사 완료 및 재무팀 지급이체 확정",
    ]
  );

  // 당월: V001 사조동아원 면세 840,000원(100% 일치) + V002 제니코식품 과세 1,091,300원(단수차액 100원 -> 차액승인/월마감/지급요청 시연용)
  await client.query(
    `INSERT INTO scm_demo_tax_invoices (
      year_month, issue_dt, vendor_cd, doc_kind, approval_no,
      supply_amt, vat_amt, total_amt, diff_approved_yn, diff_memo, payment_req_yn, payment_req_at
    ) VALUES
    ($1,$2,'V001','전자계산서(면세)',$3,840000,0,840000,'N','','N',NULL),
    ($1,$4,'V002','전자세금계산서(과세)',$5,992091,99209,1091300,'N','원단위 세액 반올림 단수차액(₩100) 확인 대기','N',NULL)`,
    [
      currentYm,
      curDoneGrDt1,
      `${ymCompact}10-41000219-90112034`,
      curDoneGrDt2,
      `${ymCompact}12-10200384-55192018`,
    ]
  );

  await client.query(
    `INSERT INTO scm_demo_period_locks (
      year_month, locked_yn, total_conf_amt, total_tax_inv_amt,
      approved_diff_amt, unmatched_diff_amt, payment_status,
      locked_by, locked_nm, locked_at, note
    ) VALUES ($1,'N',1931200,1931300,0,100,'미요청',NULL,NULL,NULL,$2)`,
    [
      currentYm,
      "당월 매입 정산 대사 진행 중 (제니코식품 ₩100 단수차액 승인 후 마감 가능)",
    ]
  );
}

import { NextRequest, NextResponse } from "next/server";
import { getErpPool } from "@/lib/supabaseErp";
import { callGroqJsonOcr, extractTextFromPdfBuffer } from "@/lib/erpOcrEngine";
import { ensureScmDemoReady } from "@/lib/scmDemoSchema";
import { getKstNowParts } from "@/lib/scmDemoSeed";
import type {
  ScmOcrLineMatch,
  ScmOcrVerificationResult,
} from "@/lib/scmDemoTypes";

export const dynamic = "force-dynamic";

interface DbPoLineTarget {
  lineNo: number;
  itemCd: string;
  itemNm: string;
  spec: string;
  unit: string;
  unitPrice: number;
  qty: number;
  rcvQty: number;
  closeQty: number;
  remainQty: number;
}

interface RawExtractedItem {
  itemNm: string;
  qty: number;
  unitPrice?: number;
}

function normalizeToken(s: string): string {
  return String(s || "")
    .toLowerCase()
    .replace(/[\s()[\]{}.,/·×x*-]+/g, "");
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extractLinesFromSvgXml(svgXml: string): string[] {
  const rowMap = new Map<string, Array<{ x: number; text: string }>>();
  const unordered: string[] = [];
  const textTagRegex = /<text\b([^>]*)>([\s\S]*?)<\/text>/gi;
  let m: RegExpExecArray | null;

  while ((m = textTagRegex.exec(svgXml)) !== null) {
    const attrs = m[1] || "";
    const inner = decodeXmlEntities(m[2].replace(/<[^>]+>/g, " ")).trim();
    if (!inner) continue;

    const yMatch = attrs.match(/\by\s*=\s*["']([0-9.]+)["']/i);
    const xMatch = attrs.match(/\bx\s*=\s*["']([0-9.]+)["']/i);
    if (yMatch) {
      const yKey = String(Math.round(Number(yMatch[1])));
      const xVal = xMatch ? Number(xMatch[1]) : 0;
      const list = rowMap.get(yKey) ?? [];
      list.push({ x: xVal, text: inner });
      rowMap.set(yKey, list);
    } else {
      unordered.push(inner);
    }
  }

  const sortedY = Array.from(rowMap.keys()).sort((a, b) => Number(a) - Number(b));
  const lines = sortedY.map((yKey) => {
    const cols = rowMap.get(yKey) ?? [];
    cols.sort((a, b) => a.x - b.x);
    return cols.map((c) => c.text).join(" | ");
  });

  return [...lines, ...unordered];
}

function decodeDataUrlContent(fileDataUrl: string): {
  mime: string;
  buffer: Buffer | null;
  svgOrText: string;
} {
  if (!fileDataUrl || !fileDataUrl.startsWith("data:")) {
    return { mime: "", buffer: null, svgOrText: "" };
  }
  const commaIdx = fileDataUrl.indexOf(",");
  if (commaIdx === -1) {
    return { mime: "", buffer: null, svgOrText: "" };
  }
  const header = fileDataUrl.slice(5, commaIdx);
  const payload = fileDataUrl.slice(commaIdx + 1);
  const isBase64 = /;base64/i.test(header);
  const mime = header.split(";")[0].trim().toLowerCase();

  if (mime === "image/svg+xml") {
    const rawSvg = isBase64
      ? Buffer.from(payload, "base64").toString("utf8")
      : decodeURIComponent(payload);
    const lines = extractLinesFromSvgXml(rawSvg);
    return {
      mime,
      buffer: Buffer.from(rawSvg, "utf8"),
      svgOrText: lines.join("\n"),
    };
  }

  if (mime.startsWith("text/")) {
    const txt = isBase64
      ? Buffer.from(payload, "base64").toString("utf8")
      : decodeURIComponent(payload);
    return { mime, buffer: Buffer.from(txt, "utf8"), svgOrText: txt };
  }

  if (isBase64) {
    const buf = Buffer.from(payload, "base64");
    return { mime, buffer: buf, svgOrText: "" };
  }

  return { mime, buffer: null, svgOrText: decodeURIComponent(payload) };
}

function matchTargetPoLine(
  detectedName: string,
  poLines: DbPoLineTarget[],
  usedLineNos: Set<number>
): DbPoLineTarget | null {
  const normDet = normalizeToken(detectedName);
  if (!normDet) return null;

  // 1차: 완전 정규화 일치 또는 상호 포함
  for (const pl of poLines) {
    const normTarget = normalizeToken(pl.itemNm);
    if (
      normDet === normTarget ||
      normTarget.includes(normDet) ||
      normDet.includes(normTarget)
    ) {
      return pl;
    }
  }

  // 2차: 주요 한글·영문 토큰 2글자 이상 중첩 점수 매칭
  const detWords = String(detectedName)
    .split(/[\s/|(),×x*-]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);

  let best: DbPoLineTarget | null = null;
  let bestScore = 0;
  for (const pl of poLines) {
    if (usedLineNos.has(pl.lineNo)) continue;
    let score = 0;
    for (const w of detWords) {
      if (pl.itemNm.toLowerCase().includes(w.toLowerCase())) {
        score += w.length;
      }
    }
    if (score > bestScore && score >= 2) {
      bestScore = score;
      best = pl;
    }
  }
  return best;
}

/**
 * 결정론적 구조화 텍스트 라인 파서 (SVG 텍스트, PDF 추출 텍스트, rawTextHint 대조용)
 */
function parseStructuredStatementText(
  rawText: string,
  poLines: DbPoLineTarget[],
  fallbackVendorNm: string,
  todayKst: string
): {
  docNo: string;
  docDate: string;
  vendorNm: string;
  totalAmt: number;
  items: RawExtractedItem[];
} {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let docNo = "";
  let docDate = "";
  let vendorNm = "";
  let totalAmt = 0;

  for (const ln of lines) {
    if (!docNo) {
      const mDoc = ln.match(/(?:문서번호|명세서번호|전표번호|No\.?)\s*[:：]\s*([A-Za-z0-9-_]+)/i);
      if (mDoc) docNo = mDoc[1].trim();
    }
    if (!docDate) {
      const mDt = ln.match(/(?:납품일자|거래일자|발행일자|일자)\s*[:：]?\s*(\d{4}[-./]\d{2}[-./]\d{2})/);
      if (mDt) docDate = mDt[1].replace(/[./]/g, "-");
    }
    if (!vendorNm) {
      const mVen = ln.match(/(?:상호|공급자|업체명)\s*[:：]\s*([^|\n]+)/);
      if (mVen) vendorNm = mVen[1].trim();
    }
    const mTot = ln.match(/합계금액\s*[:：]?\s*[₩\\]?\s*([0-9,]+)/);
    if (mTot) {
      totalAmt = Number(mTot[1].replace(/,/g, "")) || totalAmt;
    }
  }

  if (!docDate) {
    const anyDate = rawText.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
    docDate = anyDate ? anyDate[1] : todayKst;
  }

  const extractedItems: RawExtractedItem[] = [];

  for (const ln of lines) {
    if (/^(No\s*\||\[공급자\]|\[공급받는자\]|거\s*래\s*명\s*세\s*서|공급가액\s*합계|위\s*품목을)/i.test(ln)) {
      continue;
    }

    // 파이프(|) 구분 테이블 행 파싱 (SVG / 구조화 텍스트 표준)
    if (ln.includes("|")) {
      const cols = ln.split("|").map((c) => c.trim()).filter(Boolean);
      if (cols.length >= 3) {
        const startIdx = /^\d+$/.test(cols[0]) ? 1 : 0;
        const candidateName = cols[startIdx] ?? "";
        if (
          candidateName &&
          !/품목명|합계금액|문서번호|사업자번호/.test(candidateName)
        ) {
          const numericCols = cols
            .slice(startIdx + 1)
            .map((c) => c.replace(/[₩\\,원개포박스팩통봉]/g, "").trim())
            .filter((c) => /^\d+$/.test(c))
            .map(Number);

          if (numericCols.length >= 1) {
            const qty = numericCols[0];
            const unitPrice = numericCols.length >= 2 ? numericCols[1] : undefined;
            if (qty > 0) {
              extractedItems.push({ itemNm: candidateName, qty, unitPrice });
              continue;
            }
          }
        }
      }
    }

    // 일반 자유 형식 텍스트 행 파싱 (예: "강력1등F 밀가루 20kg  15포  26,500" 또는 "품목명 : 수량 15")
    for (const pl of poLines) {
      const coreWords = pl.itemNm
        .split(/\s+/)
        .filter((w) => w.length >= 2 && !/^\d+(kg|g|ml|l)/i.test(w));
      const matchedCore =
        ln.includes(pl.itemNm) ||
        (coreWords.length > 0 && coreWords.slice(0, 2).every((w) => ln.includes(w)));

      if (matchedCore) {
        const afterName = ln.replace(pl.itemNm, " ");
        const qtyExplicit =
          afterName.match(/(?:수량|입고)\s*[:：]?\s*([0-9,]+)/) ||
          afterName.match(/\b([0-9]{1,4})\s*(?:포|박스|팩|통|봉|개|캔)\b/);
        let qty = qtyExplicit ? Number(qtyExplicit[1].replace(/,/g, "")) : 0;
        let unitPrice: number | undefined;

        const allNums = (afterName.match(/\b[0-9]{1,3}(?:,[0-9]{3})+\b|\b[0-9]+\b/g) || [])
          .map((n) => Number(n.replace(/,/g, "")))
          .filter((n) => n > 0);

        if (!qty && allNums.length > 0) {
          const smallNums = allNums.filter((n) => n < 5000 && n !== pl.unitPrice);
          qty = smallNums[0] ?? allNums[0];
        }
        const priceCandidate = allNums.find((n) => n >= 1000 && n !== qty);
        if (priceCandidate) unitPrice = priceCandidate;

        if (qty > 0 && !extractedItems.some((e) => e.itemNm === pl.itemNm)) {
          extractedItems.push({ itemNm: pl.itemNm, qty, unitPrice });
        }
        break;
      }
    }
  }

  if (!totalAmt && extractedItems.length > 0) {
    totalAmt = extractedItems.reduce(
      (acc, it) => acc + it.qty * (it.unitPrice ?? 0),
      0
    );
  }

  return {
    docNo: docNo || `ST-${docDate.replace(/-/g, "")}-OCR`,
    docDate,
    vendorNm: vendorNm || fallbackVendorNm,
    totalAmt,
    items: extractedItems,
  };
}

export async function POST(req: NextRequest) {
  let client;
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return NextResponse.json(
        { ok: false, error: "유효하지 않은 OCR 요청입니다." },
        { status: 400 }
      );
    }

    const poNo = String(body.poNo ?? "").trim();
    const fileDataUrl = String(body.fileDataUrl ?? "").trim();
    const fileName = String(body.fileName ?? "").trim();
    const rawTextHint = String(body.rawTextHint ?? "").trim();

    if (!poNo) {
      return NextResponse.json(
        { ok: false, error: "대조할 발주번호(poNo)가 필요합니다." },
        { status: 400 }
      );
    }
    if (!fileDataUrl && !rawTextHint) {
      return NextResponse.json(
        { ok: false, error: "판독할 거래명세서 파일 데이터가 비어 있습니다." },
        { status: 400 }
      );
    }

    await ensureScmDemoReady();
    const pool = getErpPool();
    client = await pool.connect();

    const poRes = await client.query<{ vendor_nm: string }>(
      `SELECT COALESCE(v.vendor_nm, p.vendor_cd) AS vendor_nm
       FROM scm_demo_pos p
       LEFT JOIN scm_demo_vendors v ON v.vendor_cd = p.vendor_cd
       WHERE p.po_no = $1 LIMIT 1`,
      [poNo]
    );
    if (!poRes.rows[0]) {
      return NextResponse.json(
        { ok: false, error: `발주서(${poNo})를 찾을 수 없습니다.` },
        { status: 404 }
      );
    }
    const expectedVendorNm = String(poRes.rows[0].vendor_nm);

    const linesRes = await client.query(
      `SELECT pl.line_no, pl.item_cd, pl.qty, pl.rcv_qty, pl.close_qty, pl.unit_price,
              i.item_nm, i.spec, i.unit
       FROM scm_demo_po_lines pl
       JOIN scm_demo_items i ON i.item_cd = pl.item_cd
       WHERE pl.po_no = $1
       ORDER BY pl.line_no ASC`,
      [poNo]
    );

    const poLines: DbPoLineTarget[] = linesRes.rows.map((r) => {
      const qty = Number(r.qty ?? 0);
      const rcvQty = Number(r.rcv_qty ?? 0);
      const closeQty = Number(r.close_qty ?? 0);
      return {
        lineNo: Number(r.line_no),
        itemCd: String(r.item_cd),
        itemNm: String(r.item_nm),
        spec: String(r.spec ?? ""),
        unit: String(r.unit ?? ""),
        unitPrice: Number(r.unit_price ?? 0),
        qty,
        rcvQty,
        closeQty,
        remainQty: Math.max(0, qty - rcvQty - closeQty),
      };
    });

    const todayKst = getKstNowParts().ymd;
    const decoded = decodeDataUrlContent(fileDataUrl);
    const isRasterImage =
      decoded.mime === "image/png" ||
      decoded.mime === "image/jpeg" ||
      decoded.mime === "image/jpg" ||
      decoded.mime === "image/webp";
    const isPdf =
      decoded.mime === "application/pdf" || fileName.toLowerCase().endsWith(".pdf");

    const poContextSummary = poLines
      .map(
        (l) =>
          `- 라인${l.lineNo}: 품목명="${l.itemNm}", 단위="${l.unit}", 잔여예정수량=${l.remainQty}, 단가=${l.unitPrice}`
      )
      .join("\n");

    const ocrPrompt = `당신은 식자재 거래명세서 전문 판독 AI입니다.
첨부된 거래명세서에서 문서번호, 납품일자(YYYY-MM-DD), 공급업체명, 합계금액(숫자), 품목별 납품내역을 추출해 순수 JSON 객체로만 응답하세요.

[참고 발주 품목 목록]
${poContextSummary}

[응답 JSON 스키마]
{
  "docNo": "명세서 문서번호",
  "docDate": "YYYY-MM-DD",
  "vendorNm": "공급자 상호",
  "totalAmt": 0,
  "items": [
    { "itemNm": "품목명", "qty": 0, "unitPrice": 0 }
  ]
}`;

    let engineMode: "GROQ_VISION" | "TEXT_STRUCTURED" = "TEXT_STRUCTURED";
    let docNo = "";
    let docDate = todayKst;
    let vendorNm = expectedVendorNm;
    let totalAmt = 0;
    let extractedItems: RawExtractedItem[] = [];

    // 1단계: PNG/JPEG 실물 이미지는 Groq Vision OCR 우선 호출
    if (isRasterImage) {
      const llmJson = await callGroqJsonOcr({
        prompt: ocrPrompt,
        imageBase64: fileDataUrl,
        timeoutMs: 16000,
        maxTokens: 900,
      });

      if (llmJson && Array.isArray(llmJson.items) && llmJson.items.length > 0) {
        engineMode = "GROQ_VISION";
        docNo = String(llmJson.docNo || `ST-${todayKst.replace(/-/g, "")}-VIS`);
        docDate = String(llmJson.docDate || todayKst);
        vendorNm = String(llmJson.vendorNm || expectedVendorNm);
        totalAmt = Number(llmJson.totalAmt || 0);
        extractedItems = llmJson.items
          .map((it: Record<string, unknown>) => ({
            itemNm: String(it?.itemNm ?? "").trim(),
            qty: Math.max(0, Math.trunc(Number(it?.qty) || 0)),
            unitPrice:
              it?.unitPrice !== undefined ? Number(it.unitPrice) || undefined : undefined,
          }))
          .filter((it: RawExtractedItem) => it.itemNm && it.qty > 0);
      }
    }

    // 2단계: PDF 파일은 바이너리 스트림 텍스트 추출 후 Groq LLM + 구조화 파서 연계
    let pdfExtractedText = "";
    if (isPdf && decoded.buffer && decoded.buffer.length > 0) {
      pdfExtractedText = extractTextFromPdfBuffer(decoded.buffer).trim();
      if (pdfExtractedText.length > 10 && extractedItems.length === 0) {
        const llmJson = await callGroqJsonOcr({
          prompt: `${ocrPrompt}\n\n[PDF 추출 원문 텍스트]\n${pdfExtractedText.slice(0, 6000)}`,
          timeoutMs: 15000,
          maxTokens: 900,
        });
        if (llmJson && Array.isArray(llmJson.items) && llmJson.items.length > 0) {
          engineMode = "GROQ_VISION";
          docNo = String(llmJson.docNo || `ST-${todayKst.replace(/-/g, "")}-PDF`);
          docDate = String(llmJson.docDate || todayKst);
          vendorNm = String(llmJson.vendorNm || expectedVendorNm);
          totalAmt = Number(llmJson.totalAmt || 0);
          extractedItems = llmJson.items
            .map((it: Record<string, unknown>) => ({
              itemNm: String(it?.itemNm ?? "").trim(),
              qty: Math.max(0, Math.trunc(Number(it?.qty) || 0)),
              unitPrice:
                it?.unitPrice !== undefined ? Number(it.unitPrice) || undefined : undefined,
            }))
            .filter((it: RawExtractedItem) => it.itemNm && it.qty > 0);
        }
      }
    }

    // 3단계: SVG 전자 거래명세서, PDF 텍스트 폴백, rawTextHint 결정론적 구조화 파싱
    if (extractedItems.length === 0) {
      const combinedText = [decoded.svgOrText, pdfExtractedText, rawTextHint]
        .filter(Boolean)
        .join("\n")
        .trim();

      if (combinedText) {
        const parsed = parseStructuredStatementText(
          combinedText,
          poLines,
          expectedVendorNm,
          todayKst
        );
        engineMode = "TEXT_STRUCTURED";
        docNo = parsed.docNo;
        docDate = parsed.docDate;
        vendorNm = parsed.vendorNm;
        totalAmt = parsed.totalAmt;
        extractedItems = parsed.items;
      }
    }

    if (extractedItems.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "첨부된 파일에서 거래명세서 품목·수량 정보를 판독할 수 없습니다. 선명한 명세서 이미지, PDF 또는 전자명세서(SVG)를 첨부해 주세요.",
        },
        { status: 422 }
      );
    }

    // 발주 라인 잔여수량(qty - rcv_qty - close_qty)과 1:1 대조 판정
    const usedLineNos = new Set<number>();
    const matchedResults: ScmOcrLineMatch[] = extractedItems.map((ext) => {
      const target = matchTargetPoLine(ext.itemNm, poLines, usedLineNos);
      if (!target) {
        return {
          itemNm: ext.itemNm,
          detectedQty: ext.qty,
          detectedUnitPrice: ext.unitPrice,
          matchedLineNo: null,
          expectedRemainQty: null,
          matchStatus: "미매칭",
        };
      }
      usedLineNos.add(target.lineNo);
      const isExact = ext.qty === target.remainQty;
      return {
        itemNm: ext.itemNm,
        detectedQty: ext.qty,
        detectedUnitPrice: ext.unitPrice,
        matchedLineNo: target.lineNo,
        expectedRemainQty: target.remainQty,
        matchStatus: isExact ? "일치" : "수량차이",
      };
    });

    const verificationResult: ScmOcrVerificationResult = {
      docNo,
      docDate,
      vendorNm,
      totalAmt,
      engineMode,
      items: matchedResults,
    };

    return NextResponse.json({
      ok: true,
      result: verificationResult,
    });
  } catch (err) {
    console.error("[/api/scm/ocr] error:", err);
    const message =
      err instanceof Error ? err.message : "거래명세서 OCR 판독 중 오류가 발생했습니다.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  } finally {
    if (client) client.release();
  }
}

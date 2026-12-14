import type {
  ScmBootstrapPayload,
  ScmOcrVerificationResult,
  ScmPoStatus,
  ScmRetroPreviewRow,
  ScmTaxType,
} from "./scmDemoTypes";

export interface ScmActionResult {
  ok: boolean;
  message?: string;
  error?: string;
  createdPoNos?: string[];
  previewRows?: ScmRetroPreviewRow[];
  payload?: ScmBootstrapPayload;
}

export async function fetchScmBootstrap(params?: {
  userId?: string;
  vendorToken?: string;
}): Promise<ScmBootstrapPayload> {
  const qs = new URLSearchParams();
  if (params?.userId) qs.set("userId", params.userId);
  if (params?.vendorToken) qs.set("vendorToken", params.vendorToken);
  const url = `/api/scm/bootstrap${qs.toString() ? `?${qs.toString()}` : ""}`;
  const res = await fetch(url, { method: "GET", cache: "no-store" });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok || !json?.payload) {
    throw new Error(json?.error || `초기 데이터 조회 실패 (HTTP ${res.status})`);
  }
  return json.payload as ScmBootstrapPayload;
}

export async function postScmAction(
  action: string,
  actorUserId: string,
  body?: Record<string, unknown>
): Promise<ScmActionResult> {
  const res = await fetch("/api/scm/action", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action,
      actorUserId,
      ...(body || {}),
    }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) {
    return {
      ok: false,
      error: json?.error || `요청 처리 실패 (HTTP ${res.status})`,
    };
  }
  return json as ScmActionResult;
}

export async function runScmStatementOcr(params: {
  poNo: string;
  fileDataUrl: string;
  fileName: string;
  rawTextHint?: string;
}): Promise<ScmOcrVerificationResult> {
  const res = await fetch("/api/scm/ocr", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok || !json?.result) {
    throw new Error(json?.error || `거래명세서 OCR 판독 실패 (HTTP ${res.status})`);
  }
  return json.result as ScmOcrVerificationResult;
}

export function fmtKrw(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "-";
  return `₩${Math.trunc(Number(n)).toLocaleString("ko-KR")}`;
}

export function fmtNum(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "-";
  return Math.trunc(Number(n)).toLocaleString("ko-KR");
}

export function calcLineAmounts(
  qty: number,
  unitPrice: number,
  taxType: ScmTaxType
): { supplyAmt: number; vatAmt: number; totalAmt: number } {
  const safeQty = Math.max(0, Math.trunc(Number(qty) || 0));
  const safePrice = Math.max(0, Math.trunc(Number(unitPrice) || 0));
  const supplyAmt = safeQty * safePrice;
  const vatAmt = taxType === "TAX" ? Math.trunc(supplyAmt * 0.1) : 0;
  return {
    supplyAmt,
    vatAmt,
    totalAmt: supplyAmt + vatAmt,
  };
}

export function checkShipDayMatch(dueDt: string, shipDays: string): {
  matched: boolean;
  dayName: string;
} {
  if (!dueDt || !shipDays) return { matched: true, dayName: "" };
  const names = ["일", "월", "화", "수", "목", "금", "토"];
  const parts = dueDt.split("-").map(Number);
  if (parts.length !== 3) return { matched: true, dayName: "" };
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  const dayName = names[dt.getDay()] || "";
  if (shipDays.includes("매일")) return { matched: true, dayName };
  const allowed = shipDays
    .split(/[,/\s·]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowed.length === 0) return { matched: true, dayName };
  return { matched: allowed.includes(dayName), dayName };
}

export function statusTone(
  status: ScmPoStatus
): "neutral" | "amber" | "blue" | "sky" | "green" | "darkgreen" | "red" {
  switch (status) {
    case "DRAFT":
    case "CANCEL":
      return "neutral";
    case "REQ":
    case "PART":
      return "amber";
    case "SENT":
      return "sky";
    case "ACK":
      return "blue";
    case "RCV":
      return "green";
    case "DONE":
      return "darkgreen";
    case "REJ":
    case "NODLV":
      return "red";
    default:
      return "neutral";
  }
}

export async function exportScmExcelSheets(
  fileName: string,
  sheets: Array<{ sheetName: string; rows: Array<Record<string, string | number>> }>
): Promise<void> {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const ws = XLSX.utils.json_to_sheet(
      sheet.rows.length > 0 ? sheet.rows : [{ 안내: "조회 데이터 없음" }]
    );
    XLSX.utils.book_append_sheet(wb, ws, sheet.sheetName.slice(0, 31));
  }
  XLSX.writeFile(wb, fileName);
}

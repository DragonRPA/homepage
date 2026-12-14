/**
 * /hr 클라이언트 API 호출 및 엑셀 내보내기 유틸리티
 * - 헌장 5.2 무음 실패 방지: HTTP 비정상 또는 success === false 시 즉시 Error throw
 * - 헌장 15.3.3 번들 경량화: xlsx 라이브러리는 내보내기 실행 시점에 동적 로드
 */

export async function hrApiFetch<T>(
  url: string,
  init?: RequestInit
): Promise<T> {
  const headers = new Headers(init?.headers || {});
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, {
    ...init,
    headers,
    credentials: "include",
    cache: "no-store",
  });

  let payload: Record<string, unknown> | null = null;
  try {
    payload = (await res.json()) as Record<string, unknown>;
  } catch {
    payload = null;
  }

  if (!res.ok || !payload || payload.success === false) {
    const errMsg =
      (payload && typeof payload.error === "string" && payload.error) ||
      `요청 처리 실패 (HTTP ${res.status})`;
    throw new Error(errMsg);
  }

  return payload as unknown as T;
}

export function exportHrRowsToXlsx(
  filename: string,
  sheetName: string,
  rows: Array<Record<string, string | number>>
): void {
  void import("xlsx").then((XLSX) => {
    const ws = XLSX.utils.json_to_sheet(rows);
    const keys = rows.length > 0 ? Object.keys(rows[0]) : [];
    ws["!cols"] = keys.map((k) => {
      let maxLen = k.length * 2;
      for (const r of rows) {
        const val = String(r[k] ?? "");
        maxLen = Math.max(maxLen, Math.min(42, val.length * 1.6));
      }
      return { wch: Math.max(10, Math.ceil(maxLen) + 2) };
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    const safeName = filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`;
    XLSX.writeFile(wb, safeName);
  });
}

export function formatKrCurrency(amount: number | null | undefined): string {
  const n = Number(amount || 0);
  return `₩${Math.round(n).toLocaleString("ko-KR")}`;
}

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

/**
 * 입사서류(통장사본·주민등록등본) 이미지/PDF 파일을 Data URL로 변환한다.
 * - 스마트폰 고해상도 사진은 최대 1280px JPEG(0.82)로 자동 압축해 전송한다.
 */
export async function readHrDocumentFileAsDataUrl(file: File): Promise<{
  fileName: string;
  mimeType: string;
  fileDataUrl: string;
}> {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  const isImage = file.type.startsWith("image/");

  if (!isPdf && !isImage) {
    throw new Error("이미지(JPG/PNG/WEBP) 또는 PDF 파일만 선택할 수 있습니다.");
  }

  if (isPdf) {
    if (file.size > 3.5 * 1024 * 1024) {
      throw new Error("PDF 파일은 3.5MB 이하만 업로드할 수 있습니다.");
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("파일 읽기에 실패했습니다."));
      reader.readAsDataURL(file);
    });
    return {
      fileName: file.name,
      mimeType: "application/pdf",
      fileDataUrl: dataUrl,
    };
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("이미지 읽기에 실패했습니다."));
    reader.readAsDataURL(file);
  });

  const compressed = await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1280;
      let w = img.width;
      let h = img.height;
      if (w > maxDim || h > maxDim) {
        if (w >= h) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });

  return {
    fileName: file.name,
    mimeType: "image/jpeg",
    fileDataUrl: compressed,
  };
}

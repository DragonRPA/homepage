"use client";

const DB_NAME = "dragonrpa_erp_dir_handles_v1";
const STORE_NAME = "handles";
const PAYROLL_ROOT_KEY = "payroll_settlement_root";

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB 미지원 브라우저"));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB 열기 실패"));
  });
}

export function isDirectoryPickerSupported(): boolean {
  return typeof window !== "undefined" && typeof (window as any).showDirectoryPicker === "function";
}

export async function loadSavedPayrollDirectoryHandle(): Promise<any | null> {
  try {
    const db = await openHandleDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(PAYROLL_ROOT_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function savePayrollDirectoryHandle(handle: any): Promise<void> {
  const db = await openHandleDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(handle, PAYROLL_ROOT_KEY);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error("폴더 핸들 저장 실패"));
  });
}

export async function clearSavedPayrollDirectoryHandle(): Promise<void> {
  try {
    const db = await openHandleDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(PAYROLL_ROOT_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // ignore cleanup failure
  }
}

export async function pickAndSavePayrollDirectoryHandle(): Promise<any | null> {
  if (!isDirectoryPickerSupported()) {
    throw new Error(
      "현재 브라우저에서는 로컬 폴더 지정 기능을 지원하지 않습니다. (Chrome 또는 Edge 사용 필요)"
    );
  }
  const picker = (window as any).showDirectoryPicker;
  const handle = await picker({ mode: "readwrite" });
  if (!handle) return null;
  await savePayrollDirectoryHandle(handle);
  return handle;
}

async function verifyReadWritePermission(handle: any): Promise<boolean> {
  if (!handle) return false;
  if (typeof handle.queryPermission === "function") {
    const cur = await handle.queryPermission({ mode: "readwrite" });
    if (cur === "granted") return true;
  }
  if (typeof handle.requestPermission === "function") {
    const next = await handle.requestPermission({ mode: "readwrite" });
    return next === "granted";
  }
  return true;
}

/**
 * 지정된 로컬 기준 폴더 하위에 연도/월 폴더 구조를 생성하고 엑셀 파일 버퍼를 기록한다.
 */
export async function writeWorkbookToDesignatedFolder(params: {
  rootHandle: any;
  subpathSegments: string[];
  fileName: string;
  monthSubfolderName?: string | null;
  buffer: ArrayBuffer;
}): Promise<{ writtenDisplayPath: string; createdMonthFolder?: string }> {
  const { rootHandle, subpathSegments, fileName, monthSubfolderName, buffer } = params;
  const granted = await verifyReadWritePermission(rootHandle);
  if (!granted) {
    throw new Error("선택한 폴더에 쓰기 권한이 허용되지 않았습니다.");
  }

  let curHandle = rootHandle;
  const traversed: string[] = [String(rootHandle?.name || "").trim()].filter(Boolean);

  for (const seg of subpathSegments) {
    const clean = String(seg || "").trim();
    if (!clean) continue;
    curHandle = await curHandle.getDirectoryHandle(clean, { create: true });
    traversed.push(clean);
  }

  let createdMonthFolder: string | undefined;
  if (monthSubfolderName && String(monthSubfolderName).trim()) {
    const cleanMonth = String(monthSubfolderName).trim();
    await curHandle.getDirectoryHandle(cleanMonth, { create: true });
    createdMonthFolder = cleanMonth;
  }

  const fileHandle = await curHandle.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(buffer);
  await writable.close();

  const writtenDisplayPath = [...traversed, fileName].join("\\");
  return { writtenDisplayPath, createdMonthFolder };
}

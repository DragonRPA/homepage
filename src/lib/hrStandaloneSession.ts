import type { HrRoleCode } from "./hrStandaloneTypes";

/**
 * /hr 전용 독립 세션 토큰 서명·검증 모듈 (Edge Middleware 및 Node API 공용)
 * - /erp 세션 쿠키(dragonrpa_erp_session)와 물리적으로 완전히 분리된 dragonrpa_hr_session 쿠키 사용
 */

export const HR_SESSION_COOKIE_NAME = "dragonrpa_hr_session";
export const HR_SESSION_TTL_SECONDS = 60 * 60 * 12; // 12시간

export interface HrSessionPayload {
  uid: number;
  employeeNo: string;
  loginId: string;
  name: string;
  departmentName: string;
  positionName: string;
  roleCode: HrRoleCode;
  impersonatorUid?: number;
  impersonatorName?: string;
  iat: number;
  exp: number;
}

function getHrSigningSecret(): string {
  const key =
    process.env.ERP_PII_ENCRYPTION_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "dragonrpa-hr-standalone-hmac-secret-2026";
  return `hr-standalone-v1:${key}`;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded =
    input.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHrHmacKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return globalThis.crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signHrSessionToken(
  data: Omit<HrSessionPayload, "iat" | "exp">,
  ttlSeconds: number = HR_SESSION_TTL_SECONDS
): Promise<string> {
  const secret = getHrSigningSecret();
  const now = Math.floor(Date.now() / 1000);
  const payload: HrSessionPayload = {
    uid: Number(data.uid),
    employeeNo: String(data.employeeNo || ""),
    loginId: String(data.loginId || ""),
    name: String(data.name || ""),
    departmentName: String(data.departmentName || ""),
    positionName: String(data.positionName || ""),
    roleCode: (String(data.roleCode || "EMPLOYEE").toUpperCase() as HrRoleCode),
    ...(data.impersonatorUid && Number(data.impersonatorUid) > 0
      ? {
          impersonatorUid: Number(data.impersonatorUid),
          impersonatorName: String(data.impersonatorName || ""),
        }
      : {}),
    iat: now,
    exp: now + ttlSeconds,
  };

  const payloadBytes = new TextEncoder().encode(JSON.stringify(payload));
  const payloadB64 = bytesToBase64Url(payloadBytes);
  const key = await importHrHmacKey(secret);
  const sigBuf = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payloadB64)
  );
  const sigB64 = bytesToBase64Url(new Uint8Array(sigBuf));
  return `${payloadB64}.${sigB64}`;
}

export async function verifyHrSessionToken(
  token: string | null | undefined
): Promise<HrSessionPayload | null> {
  if (!token || typeof token !== "string") return null;
  const trimmed = token.trim();
  const dotIdx = trimmed.indexOf(".");
  if (dotIdx <= 0 || dotIdx === trimmed.length - 1) return null;

  const payloadB64 = trimmed.slice(0, dotIdx);
  const sigB64 = trimmed.slice(dotIdx + 1);
  if (sigB64.includes(".")) return null;

  try {
    const key = await importHrHmacKey(getHrSigningSecret());
    const sigBytes = base64UrlToBytes(sigB64);
    const valid = await globalThis.crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes.buffer as ArrayBuffer,
      new TextEncoder().encode(payloadB64)
    );
    if (!valid) return null;

    const payloadJson = new TextDecoder().decode(base64UrlToBytes(payloadB64));
    const parsed = JSON.parse(payloadJson) as HrSessionPayload;
    if (!parsed || !parsed.uid || !parsed.exp) return null;

    const now = Math.floor(Date.now() / 1000);
    if (now >= Number(parsed.exp)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function extractHrCookieValue(
  cookieHeader: string | null | undefined,
  name: string = HR_SESSION_COOKIE_NAME
): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const k = part.slice(0, eqIdx).trim();
    if (k === name) {
      try {
        return decodeURIComponent(part.slice(eqIdx + 1).trim());
      } catch {
        return part.slice(eqIdx + 1).trim();
      }
    }
  }
  return null;
}

export async function getHrSessionFromRequest(
  req: Request
): Promise<HrSessionPayload | null> {
  const cookieHeader = req.headers.get("cookie");
  const token = extractHrCookieValue(cookieHeader, HR_SESSION_COOKIE_NAME);
  return verifyHrSessionToken(token);
}

export function buildHrSessionSetCookieHeader(
  token: string,
  maxAgeSeconds: number = HR_SESSION_TTL_SECONDS
): string {
  const isProd = process.env.NODE_ENV === "production";
  const secureAttr = isProd ? "; Secure" : "";
  return `${HR_SESSION_COOKIE_NAME}=${encodeURIComponent(
    token
  )}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secureAttr}`;
}

export function buildHrSessionClearCookieHeader(): string {
  const isProd = process.env.NODE_ENV === "production";
  const secureAttr = isProd ? "; Secure" : "";
  return `${HR_SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureAttr}`;
}

export function extractHrRequestClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0].trim();
    if (first) return first.startsWith("::ffff:") ? first.slice(7) : first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp.startsWith("::ffff:") ? realIp.slice(7) : realIp;
  }
  return "127.0.0.1";
}

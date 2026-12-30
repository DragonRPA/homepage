"use client";

import { hrApiFetch } from "@/lib/hrClientApi";

/**
 * /hr WebAuthn(지문·Face ID) 클라이언트 헬퍼
 * - 삼성 갤럭시(Android 지문) 및 애플 아이폰(iOS Face ID / Touch ID) 공통 표준
 */

function base64UrlToBuffer(base64url: string): ArrayBuffer {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const b64 = (base64url + pad).replace(/-/g, "+").replace(/_/g, "/");
  const bin = window.atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

function bufferToBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return window
    .btoa(bin)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

const HR_DEVICE_UID_STORAGE_KEY = "hr_sa_device_uid_v1";

/**
 * 단말기 영구 식별 ID(DEV-XXXX-XXXX-XXXX)를 조회하거나 최초 생성하여 반환한다.
 * - 브라우저/OS 보안 정책상 하드웨어 MAC 주소 접근이 차단되므로,
 *   WebAuthn 하드웨어 보안칩 키(Secure Enclave/Knox)와 함께 단말 식별자로 사용한다.
 */
export function getOrCreateHrDeviceUid(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.localStorage.getItem(HR_DEVICE_UID_STORAGE_KEY);
    if (existing && /^DEV-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(existing)) {
      return existing;
    }
    const bytes = new Uint8Array(6);
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i += 1) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
    const uid = `DEV-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
    window.localStorage.setItem(HR_DEVICE_UID_STORAGE_KEY, uid);
    return uid;
  } catch {
    return "";
  }
}

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.credentials)
  );
}

export type HrBiometricDeviceOs = "IOS" | "ANDROID" | "OTHER";

export function detectBiometricDeviceOs(): HrBiometricDeviceOs {
  if (typeof navigator === "undefined") return "OTHER";
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod/i.test(ua)) return "IOS";
  if (/Android/i.test(ua)) return "ANDROID";
  return "OTHER";
}

/**
 * 단말기에 지문·Face ID 등 플랫폼 생체인증이 등록·활성화되어 있는지 비파괴 점검한다.
 * - 오류를 발생시키지 않고 available 여부와 단말 OS 종류를 반환한다.
 */
export async function checkDeviceBiometricAvailable(): Promise<{
  available: boolean;
  deviceOs: HrBiometricDeviceOs;
}> {
  const deviceOs = detectBiometricDeviceOs();
  if (!isWebAuthnSupported()) {
    return { available: false, deviceOs };
  }
  try {
    if (
      typeof window.PublicKeyCredential
        .isUserVerifyingPlatformAuthenticatorAvailable !== "function"
    ) {
      return { available: false, deviceOs };
    }
    const available =
      await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    return { available: Boolean(available), deviceOs };
  } catch {
    return { available: false, deviceOs };
  }
}

export async function registerHrBiometricDevice(
  mode: "REGISTER" | "CHANGE" = "REGISTER"
): Promise<{ deviceLabel: string; deviceUid: string; actionType: string }> {
  if (!isWebAuthnSupported()) {
    throw new Error("현재 기기 또는 브라우저에서 생체인증을 지원하지 않습니다.");
  }

  const deviceUid = getOrCreateHrDeviceUid();

  const optRes = await hrApiFetch<{
    success: true;
    options: {
      challenge: string;
      rp: PublicKeyCredentialRpEntity;
      user: { id: string; name: string; displayName: string };
      pubKeyCredParams: PublicKeyCredentialParameters[];
      timeout?: number;
      excludeCredentials?: Array<{ id: string; type: "public-key"; transports?: AuthenticatorTransport[] }>;
      authenticatorSelection?: AuthenticatorSelectionCriteria;
      attestation?: AttestationConveyancePreference;
    };
  }>("/api/hr/webauthn", {
    method: "POST",
    body: JSON.stringify({ action: "REGISTER_OPTIONS", mode, deviceUid }),
  });

  const opt = optRes.options;
  const publicKey: PublicKeyCredentialCreationOptions = {
    challenge: base64UrlToBuffer(opt.challenge),
    rp: opt.rp,
    user: {
      id: base64UrlToBuffer(opt.user.id),
      name: opt.user.name,
      displayName: opt.user.displayName,
    },
    pubKeyCredParams: opt.pubKeyCredParams,
    timeout: opt.timeout ?? 60000,
    attestation: opt.attestation ?? "none",
    authenticatorSelection: opt.authenticatorSelection ?? {
      authenticatorAttachment: "platform",
      userVerification: "required",
      residentKey: "preferred",
    },
    excludeCredentials: (opt.excludeCredentials || []).map((c) => ({
      id: base64UrlToBuffer(c.id),
      type: "public-key",
      transports: c.transports,
    })),
  };

  const cred = (await navigator.credentials.create({
    publicKey,
  })) as PublicKeyCredential | null;

  if (!cred) {
    throw new Error("생체인증 등록이 취소되었습니다.");
  }

  const attResp = cred.response as AuthenticatorAttestationResponse;
  const transports =
    typeof attResp.getTransports === "function" ? attResp.getTransports() : ["internal"];

  const payload = {
    id: cred.id,
    rawId: bufferToBase64Url(cred.rawId),
    type: cred.type,
    authenticatorAttachment: cred.authenticatorAttachment ?? "platform",
    clientExtensionResults: cred.getClientExtensionResults(),
    response: {
      clientDataJSON: bufferToBase64Url(attResp.clientDataJSON),
      attestationObject: bufferToBase64Url(attResp.attestationObject),
      transports,
    },
  };

  const verRes = await hrApiFetch<{
    success: true;
    deviceLabel: string;
    deviceUid: string;
    actionType: string;
  }>("/api/hr/webauthn", {
    method: "POST",
    body: JSON.stringify({
      action: "REGISTER_VERIFY",
      mode,
      deviceUid,
      response: payload,
    }),
  });

  return {
    deviceLabel: verRes.deviceLabel,
    deviceUid: verRes.deviceUid || deviceUid,
    actionType: verRes.actionType || mode,
  };
}

export async function verifyHrBiometricForPunch(): Promise<string> {
  if (!isWebAuthnSupported()) {
    throw new Error("현재 기기 또는 브라우저에서 생체인증을 지원하지 않습니다.");
  }

  const optRes = await hrApiFetch<{
    success: true;
    options: {
      challenge: string;
      rpId?: string;
      timeout?: number;
      userVerification?: UserVerificationRequirement;
      allowCredentials?: Array<{ id: string; type: "public-key"; transports?: AuthenticatorTransport[] }>;
    };
  }>("/api/hr/webauthn", {
    method: "POST",
    body: JSON.stringify({ action: "AUTH_OPTIONS" }),
  });

  const opt = optRes.options;
  const publicKey: PublicKeyCredentialRequestOptions = {
    challenge: base64UrlToBuffer(opt.challenge),
    rpId: opt.rpId,
    timeout: opt.timeout ?? 60000,
    userVerification: opt.userVerification ?? "required",
    allowCredentials: (opt.allowCredentials || []).map((c) => ({
      id: base64UrlToBuffer(c.id),
      type: "public-key",
      transports: c.transports,
    })),
  };

  const assertion = (await navigator.credentials.get({
    publicKey,
  })) as PublicKeyCredential | null;

  if (!assertion) {
    throw new Error("생체인증(지문·Face ID) 확인이 취소되었습니다.");
  }

  const authResp = assertion.response as AuthenticatorAssertionResponse;
  const payload = {
    id: assertion.id,
    rawId: bufferToBase64Url(assertion.rawId),
    type: assertion.type,
    authenticatorAttachment: assertion.authenticatorAttachment ?? "platform",
    clientExtensionResults: assertion.getClientExtensionResults(),
    response: {
      clientDataJSON: bufferToBase64Url(authResp.clientDataJSON),
      authenticatorData: bufferToBase64Url(authResp.authenticatorData),
      signature: bufferToBase64Url(authResp.signature),
      userHandle: authResp.userHandle
        ? bufferToBase64Url(authResp.userHandle)
        : undefined,
    },
  };

  const verRes = await hrApiFetch<{ success: true; biometricToken: string }>(
    "/api/hr/webauthn",
    {
      method: "POST",
      body: JSON.stringify({ action: "AUTH_VERIFY", response: payload }),
    }
  );
  return verRes.biometricToken;
}

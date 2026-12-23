import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { ensureHrStandaloneSchema } from "@/lib/hrStandaloneSchema";
import { getErpPool } from "@/lib/supabaseErp";
import {
  extractHrRequestClientIp,
  getHrSessionFromRequest,
} from "@/lib/hrStandaloneSession";
import type { HrRoleCode } from "@/lib/hrStandaloneTypes";

export const dynamic = "force-dynamic";

function resolveRpAndOrigin(req: Request): { rpID: string; expectedOrigin: string } {
  const originHeader = req.headers.get("origin") || "";
  if (originHeader) {
    try {
      const u = new URL(originHeader);
      return { rpID: u.hostname, expectedOrigin: u.origin };
    } catch {
      // fallback below
    }
  }
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "www.dragonrpa.co.kr")
    .split(",")[0]
    .trim();
  const proto = (req.headers.get("x-forwarded-proto") || (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https"))
    .split(",")[0]
    .trim();
  const rpID = host.split(":")[0];
  return { rpID, expectedOrigin: `${proto}://${host}` };
}

function parseDeviceLabel(ua: string): string {
  const s = ua || "";
  if (/iPhone/i.test(s)) return "Apple iPhone (Face ID / Touch ID)";
  if (/iPad/i.test(s)) return "Apple iPad";
  if (/SM-|Samsung|Galaxy/i.test(s)) return "Samsung Galaxy (지문)";
  if (/Android/i.test(s)) return "Android 단말 (지문)";
  if (/Windows/i.test(s)) return "Windows 단말";
  if (/Macintosh|Mac OS/i.test(s)) return "Mac 단말";
  return "등록 단말";
}

export async function POST(req: Request) {
  try {
    await ensureHrStandaloneSchema();

    const session = await getHrSessionFromRequest(req);
    if (!session) {
      return NextResponse.json(
        { success: false, error: "로그인이 필요합니다." },
        { status: 401 }
      );
    }

    const pool = getErpPool();
    const meRes = await pool.query<{
      id: number;
      employee_no: string;
      login_id: string;
      name: string;
      role_code: string;
      registered_device_uid: string;
      registered_device_label: string;
    }>(
      `SELECT id, employee_no, login_id, name, role_code,
              COALESCE(registered_device_uid, '') AS registered_device_uid,
              COALESCE(registered_device_label, '') AS registered_device_label
       FROM hr_sa_employees
       WHERE id = $1 AND employment_status <> 'RESIGNED'
       LIMIT 1`,
      [session.uid]
    );
    const me = meRes.rows[0];
    if (!me) {
      return NextResponse.json(
        { success: false, error: "유효하지 않은 사용자 계정입니다." },
        { status: 401 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "").toUpperCase();
    const { rpID, expectedOrigin } = resolveRpAndOrigin(req);

    // 1. 생체인증 등록 옵션 발급 (최초 등록 및 기기 변경 모두 지문·Face ID 필수)
    if (action === "REGISTER_OPTIONS") {
      const regMode = String(body.mode || "REGISTER").toUpperCase();
      const deviceUid = String(body.deviceUid || "").trim().slice(0, 80);
      if (deviceUid) {
        const ownerRes = await pool.query<{ id: number; name: string }>(
          `SELECT id, name
           FROM hr_sa_employees
           WHERE registered_device_uid = $1
             AND id <> $2
             AND employment_status <> 'RESIGNED'
           LIMIT 1`,
          [deviceUid, me.id]
        );
        if (ownerRes.rows.length > 0) {
          return NextResponse.json(
            {
              success: false,
              error: `이미 다른 임직원(${ownerRes.rows[0].name})에게 등록된 단말기입니다. 본인 단말기에서 진행하십시오.`,
            },
            { status: 409 }
          );
        }
      }

      const existing =
        regMode === "CHANGE"
          ? { rows: [] as Array<{ credential_id: string; transports: string }> }
          : await pool.query<{ credential_id: string; transports: string }>(
              `SELECT credential_id, transports FROM hr_sa_webauthn_credentials WHERE employee_id = $1`,
              [me.id]
            );
      const options = await generateRegistrationOptions({
        rpName: "인사·근태 시스템",
        rpID,
        userID: new TextEncoder().encode(`hr-emp-${me.id}`),
        userName: me.login_id || me.employee_no,
        userDisplayName: `${me.name} (${me.employee_no})`,
        attestationType: "none",
        excludeCredentials: existing.rows.map((r) => ({
          id: r.credential_id,
          transports: (r.transports ? r.transports.split(",") : ["internal"]) as AuthenticatorTransport[],
        })),
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "required",
          residentKey: "preferred",
        },
        timeout: 60000,
      });

      await pool.query(
        `DELETE FROM hr_sa_webauthn_challenges WHERE employee_id = $1 AND purpose = 'REGISTER'`,
        [me.id]
      );
      await pool.query(
        `INSERT INTO hr_sa_webauthn_challenges (employee_id, challenge, purpose, expires_at)
         VALUES ($1, $2, 'REGISTER', NOW() + INTERVAL '5 minutes')`,
        [me.id, options.challenge]
      );

      return NextResponse.json({ success: true, options });
    }

    // 2. 생체인증 등록 검증 및 단말기 1:1 바인딩 저장
    if (action === "REGISTER_VERIFY") {
      const response = body.response as RegistrationResponseJSON | undefined;
      if (!response?.id) {
        return NextResponse.json(
          { success: false, error: "생체인증 등록 응답 데이터가 누락되었습니다." },
          { status: 400 }
        );
      }

      const chRes = await pool.query<{ id: number; challenge: string }>(
        `SELECT id, challenge
         FROM hr_sa_webauthn_challenges
         WHERE employee_id = $1 AND purpose = 'REGISTER' AND expires_at > NOW()
         ORDER BY id DESC
         LIMIT 1`,
        [me.id]
      );
      const ch = chRes.rows[0];
      if (!ch) {
        return NextResponse.json(
          { success: false, error: "등록 세션이 만료되었습니다. 다시 시도해 주세요." },
          { status: 400 }
        );
      }

      const verification = await verifyRegistrationResponse({
        response,
        expectedChallenge: ch.challenge,
        expectedOrigin,
        expectedRPID: rpID,
        requireUserVerification: true,
      });

      if (!verification.verified || !verification.registrationInfo) {
        return NextResponse.json(
          { success: false, error: "생체인증 기기 검증에 실패했습니다." },
          { status: 400 }
        );
      }

      const { credential } = verification.registrationInfo;
      const pubKeyB64 = Buffer.from(credential.publicKey).toString("base64url");
      const transports = Array.isArray(response.response?.transports)
        ? response.response.transports.join(",")
        : "internal";
      const deviceLabel = parseDeviceLabel(req.headers.get("user-agent") || "");
      const deviceUid =
        String(body.deviceUid || "").trim().slice(0, 80) ||
        `CRED-${credential.id.slice(0, 12).toUpperCase()}`;
      const clientIp = extractHrRequestClientIp(req);

      const ownerCheck = await pool.query<{ id: number; name: string }>(
        `SELECT id, name
         FROM hr_sa_employees
         WHERE registered_device_uid = $1
           AND id <> $2
           AND employment_status <> 'RESIGNED'
         LIMIT 1`,
        [deviceUid, me.id]
      );
      if (ownerCheck.rows.length > 0) {
        return NextResponse.json(
          {
            success: false,
            error: `이미 다른 임직원(${ownerCheck.rows[0].name})에게 등록된 단말기입니다.`,
          },
          { status: 409 }
        );
      }

      const prevUid = String(me.registered_device_uid || "");
      const prevLabel = String(me.registered_device_label || "");
      const actionType = prevUid ? "CHANGE" : "REGISTER";

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        // 대리 출퇴근 방지를 위해 1인 1단말기 정책 적용
        await client.query(
          `DELETE FROM hr_sa_webauthn_credentials WHERE employee_id = $1`,
          [me.id]
        );
        await client.query(
          `INSERT INTO hr_sa_webauthn_credentials (employee_id, credential_id, public_key, counter, transports, device_label, last_used_at)
           VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
          [me.id, credential.id, pubKeyB64, credential.counter, transports, deviceLabel]
        );
        await client.query(
          `UPDATE hr_sa_employees
           SET registered_device_uid = $2,
               registered_device_label = $3,
               device_registered_at = NOW()
           WHERE id = $1`,
          [me.id, deviceUid, deviceLabel]
        );
        await client.query(
          `INSERT INTO hr_sa_device_change_logs
             (employee_id, action_type, prev_device_uid, prev_device_label, new_device_uid, new_device_label, credential_id, client_ip)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [me.id, actionType, prevUid, prevLabel, deviceUid, deviceLabel, credential.id, clientIp]
        );
        await client.query(
          `DELETE FROM hr_sa_webauthn_challenges WHERE id = $1`,
          [ch.id]
        );
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }

      return NextResponse.json({
        success: true,
        deviceLabel,
        deviceUid,
        actionType,
      });
    }

    // 2-1. 기기등록 취소 (테스트 기간 본인 기기 해제 또는 관리자 해제)
    if (action === "UNREGISTER_DEVICE") {
      const meRole = String(me.role_code || "EMPLOYEE").toUpperCase() as HrRoleCode;
      const isManagerOrAdmin = meRole === "ADMIN" || meRole === "MANAGER";
      const requestedEmpId = Number(body.employeeId || 0);
      const targetEmpId =
        requestedEmpId > 0 && isManagerOrAdmin ? requestedEmpId : me.id;

      const curRes = await pool.query<{
        registered_device_uid: string;
        registered_device_label: string;
      }>(
        `SELECT COALESCE(registered_device_uid, '') AS registered_device_uid,
                COALESCE(registered_device_label, '') AS registered_device_label
         FROM hr_sa_employees
         WHERE id = $1
         LIMIT 1`,
        [targetEmpId]
      );
      const prevUid = String(curRes.rows[0]?.registered_device_uid || "");
      const prevLabel = String(curRes.rows[0]?.registered_device_label || "");
      const clientIp = extractHrRequestClientIp(req);

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query(
          `DELETE FROM hr_sa_webauthn_credentials WHERE employee_id = $1`,
          [targetEmpId]
        );
        await client.query(
          `UPDATE hr_sa_employees
           SET registered_device_uid = '',
               registered_device_label = '',
               device_registered_at = NULL
           WHERE id = $1`,
          [targetEmpId]
        );
        await client.query(
          `INSERT INTO hr_sa_device_change_logs
             (employee_id, action_type, prev_device_uid, prev_device_label, new_device_uid, new_device_label, credential_id, client_ip)
           VALUES ($1, 'UNREGISTER', $2, $3, '', '', '', $4)`,
          [targetEmpId, prevUid, prevLabel, clientIp]
        );
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }

      return NextResponse.json({ success: true, employeeId: targetEmpId });
    }

    // 3. 출퇴근 생체인증 챌린지 발급
    if (action === "AUTH_OPTIONS") {
      const creds = await pool.query<{ credential_id: string; transports: string }>(
        `SELECT credential_id, transports
         FROM hr_sa_webauthn_credentials
         WHERE employee_id = $1`,
        [me.id]
      );
      if (creds.rows.length === 0) {
        return NextResponse.json(
          { success: false, error: "등록된 생체인증 기기가 없습니다. 먼저 지문·Face ID를 등록해 주세요." },
          { status: 400 }
        );
      }

      const options = await generateAuthenticationOptions({
        rpID,
        userVerification: "required",
        allowCredentials: creds.rows.map((r) => ({
          id: r.credential_id,
          transports: (r.transports ? r.transports.split(",") : ["internal"]) as AuthenticatorTransport[],
        })),
        timeout: 60000,
      });

      await pool.query(
        `DELETE FROM hr_sa_webauthn_challenges WHERE employee_id = $1 AND purpose = 'AUTH' AND verified_at IS NULL`,
        [me.id]
      );
      await pool.query(
        `INSERT INTO hr_sa_webauthn_challenges (employee_id, challenge, purpose, expires_at)
         VALUES ($1, $2, 'AUTH', NOW() + INTERVAL '3 minutes')`,
        [me.id, options.challenge]
      );

      return NextResponse.json({ success: true, options });
    }

    // 4. 출퇴근 생체인증 서명 검증 및 1회용 biometricToken 발급
    if (action === "AUTH_VERIFY") {
      const response = body.response as AuthenticationResponseJSON | undefined;
      if (!response?.id) {
        return NextResponse.json(
          { success: false, error: "생체인증 서명 데이터가 누락되었습니다." },
          { status: 400 }
        );
      }

      const [chRes, credRes] = await Promise.all([
        pool.query<{ id: number; challenge: string }>(
          `SELECT id, challenge
           FROM hr_sa_webauthn_challenges
           WHERE employee_id = $1 AND purpose = 'AUTH' AND verified_at IS NULL AND expires_at > NOW()
           ORDER BY id DESC
           LIMIT 1`,
          [me.id]
        ),
        pool.query<{
          id: number;
          credential_id: string;
          public_key: string;
          counter: string;
          transports: string;
        }>(
          `SELECT id, credential_id, public_key, counter::text, transports
           FROM hr_sa_webauthn_credentials
           WHERE employee_id = $1 AND credential_id = $2
           LIMIT 1`,
          [me.id, response.id]
        ),
      ]);

      const ch = chRes.rows[0];
      const cred = credRes.rows[0];
      if (!ch || !cred) {
        return NextResponse.json(
          { success: false, error: "등록된 본인 단말기의 생체인증이 아닙니다." },
          { status: 400 }
        );
      }

      const verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: ch.challenge,
        expectedOrigin,
        expectedRPID: rpID,
        requireUserVerification: true,
        credential: {
          id: cred.credential_id,
          publicKey: new Uint8Array(Buffer.from(cred.public_key, "base64url")),
          counter: Number(cred.counter || 0),
          transports: (cred.transports ? cred.transports.split(",") : ["internal"]) as AuthenticatorTransport[],
        },
      });

      if (!verification.verified) {
        return NextResponse.json(
          { success: false, error: "생체인증(지문·Face ID) 검증에 실패했습니다." },
          { status: 400 }
        );
      }

      const biometricToken = crypto.randomUUID();
      await pool.query(
        `UPDATE hr_sa_webauthn_credentials
         SET counter = $2, last_used_at = NOW()
         WHERE id = $1`,
        [cred.id, verification.authenticationInfo.newCounter]
      );
      await pool.query(
        `UPDATE hr_sa_webauthn_challenges
         SET token = $2, verified_at = NOW(), expires_at = NOW() + INTERVAL '2 minutes'
         WHERE id = $1`,
        [ch.id, biometricToken]
      );

      return NextResponse.json({
        success: true,
        biometricToken,
      });
    }

    // 5. 관리자: 직원 단말기 생체인증 초기화 (기기 교체·분실 대응)
    if (action === "ADMIN_RESET") {
      const meRole = String(me.role_code || "").toUpperCase() as HrRoleCode;
      if (meRole !== "ADMIN" && meRole !== "MANAGER") {
        return NextResponse.json(
          { success: false, error: "생체인증 기기 초기화는 관리자 권한이 필요합니다." },
          { status: 403 }
        );
      }
      const targetEmployeeId = Number(body.employeeId || 0);
      if (!targetEmployeeId) {
        return NextResponse.json(
          { success: false, error: "초기화할 대상 임직원 ID가 필요합니다." },
          { status: 400 }
        );
      }
      await pool.query(
        `DELETE FROM hr_sa_webauthn_credentials WHERE employee_id = $1`,
        [targetEmployeeId]
      );
      await pool.query(
        `DELETE FROM hr_sa_webauthn_challenges WHERE employee_id = $1`,
        [targetEmployeeId]
      );
      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { success: false, error: "지원하지 않는 요청 구분입니다." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/hr/webauthn]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "생체인증 처리 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}

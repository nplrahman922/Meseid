import crypto from "node:crypto";
import { env } from "../config/env";
import { signHmac, verifyHmacSignature } from "./crypto";

export interface SessionPayload {
  userId: string;
  ownerId?: string | null;
  role: "owner" | "admin";
  email?: string;
  jti?: string;
  iat?: number;
  exp: number; // Unix timestamp in milliseconds
}

export const SESSION_COOKIE_NAME = "meseid_session";
export const OWNER_SESSION_DURATION_MS = 24 * 60 * 60 * 1000; // 24 jam (pola ketat ala Tailscale)
export const ADMIN_SESSION_DURATION_MS = 12 * 60 * 60 * 1000; // 12 jam khusus Admin Sistem
export const DEFAULT_SESSION_DURATION_MS = OWNER_SESSION_DURATION_MS;

/**
 * Mengembalikan durasi sesi sesuai peran (Admin 12 jam, Owner 24 jam).
 */
export function getSessionDurationMs(role: "owner" | "admin"): number {
  return role === "admin" ? ADMIN_SESSION_DURATION_MS : OWNER_SESSION_DURATION_MS;
}

/**
 * Mengekstrak raw session token dari header Authorization Bearer atau cookie.
 */
export function extractRawSessionToken(
  headers: Record<string, string | undefined>,
  cookieToken?: string
): string | null {
  const authHeader = headers?.authorization || headers?.Authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    return bearer || null;
  }
  return cookieToken && typeof cookieToken === "string" ? cookieToken : null;
}

/**
 * Menghasilkan identifier revokasi yang stabil untuk sesi (menggunakan jti, fallback hash token).
 */
export function getSessionRevocationId(
  token: string,
  payload?: SessionPayload | null
): string {
  if (payload?.jti && typeof payload.jti === "string" && payload.jti.length >= 8) {
    return payload.jti;
  }
  return `tok_${crypto.createHash("sha256").update(token).digest("hex").slice(0, 32)}`;
}

/**
 * Creates a signed session token with unique jti and role-based expiration.
 * Format: [Base64Url-encoded payload].[HMAC-SHA256 signature]
 */
export function signSession(
  payload: Omit<SessionPayload, "exp" | "jti" | "iat"> & {
    exp?: number;
    jti?: string;
    iat?: number;
  },
  durationMs?: number
): string {
  const now = Date.now();
  const effectiveDuration = durationMs ?? getSessionDurationMs(payload.role);
  const fullPayload: SessionPayload = {
    userId: payload.userId,
    ownerId: payload.ownerId ?? null,
    role: payload.role,
    email: payload.email,
    jti: payload.jti ?? crypto.randomUUID(),
    iat: payload.iat ?? now,
    exp: payload.exp ?? now + effectiveDuration,
  };

  const payloadStr = JSON.stringify(fullPayload);
  const dataB64 = Buffer.from(payloadStr, "utf8").toString("base64url");
  const signature = signHmac(dataB64, env.SESSION_SECRET);

  return `${dataB64}.${signature}`;
}

/**
 * Verifies and decodes a signed session token.
 * Returns null if token is tampered, malformed, or expired.
 */
export function verifySession(token: string): SessionPayload | null {
  try {
    if (!token || typeof token !== "string") {
      return null;
    }

    const parts = token.split(".");
    if (parts.length !== 2) {
      return null;
    }

    const [dataB64, signature] = parts;
    const isValidSig = verifyHmacSignature(dataB64, signature, env.SESSION_SECRET);
    if (!isValidSig) {
      return null;
    }

    const payloadStr = Buffer.from(dataB64, "base64url").toString("utf8");
    const payload = JSON.parse(payloadStr) as SessionPayload;

    if (!payload.userId || !payload.role || !payload.exp) {
      return null;
    }

    if (Date.now() > payload.exp) {
      return null; // Expired
    }

    return payload;
  } catch {
    return null;
  }
}

/**
 * Standard cookie configuration for the session token (supports role or custom ms).
 */
export function getSessionCookieOptions(
  durationOrRole: number | "owner" | "admin" = OWNER_SESSION_DURATION_MS
) {
  const durationMs =
    typeof durationOrRole === "number"
      ? durationOrRole
      : getSessionDurationMs(durationOrRole);

  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: Math.floor(durationMs / 1000),
  };
}

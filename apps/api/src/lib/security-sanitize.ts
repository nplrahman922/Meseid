import crypto from "node:crypto";
import net from "node:net";
import { env } from "../config/env";

const BLOCKED_EXACT_HOSTS = new Set([
  "localhost",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata",
  "postgres",
  "redis",
  "api",
  "bot",
  "web",
]);

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // Link-local / Cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT / Tailscale
  if (a >= 224) return true; // Multicast / Reserved
  return false;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const lower = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (lower === "::" || lower === "::1") return true;
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // ULA fc00::/7
  if (lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb")) {
    return true; // Link-local fe80::/10
  }
  const mappedV4 = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mappedV4) {
    return isPrivateOrReservedIpv4(mappedV4[1]);
  }
  return false;
}

/**
 * Validasi timing-safe untuk header `x-internal-secret` (komunikasi internal bot <-> api).
 */
export function verifyInternalSecret(
  provided: string | undefined,
  expected: string = env.INTERNAL_API_SECRET
): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Validasi anti-SSRF untuk Base URL provider AI.
 * - Wajib HTTPS di produksi (HTTP hanya diizinkan non-production).
 * - Menolak kredensial tertanam di URL serta IP/hostname privat, loopback, metadata cloud, dan service Docker internal.
 */
export function validateProviderBaseUrl(
  rawUrl: string,
  options?: { isProduction?: boolean }
): string {
  const trimmed = (rawUrl || "").trim().replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Base URL tidak valid. Gunakan URL lengkap seperti https://openrouter.ai/api/v1");
  }

  const isProd = options?.isProduction ?? env.NODE_ENV === "production";
  if (parsed.protocol !== "https:" && (isProd || parsed.protocol !== "http:")) {
    throw new Error(
      isProd
        ? "Base URL provider AI di produksi wajib menggunakan HTTPS."
        : "Base URL harus diawali http:// atau https:// yang valid."
    );
  }

  if (parsed.username || parsed.password) {
    throw new Error("Base URL tidak boleh menyertakan username atau password.");
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!hostname) {
    throw new Error("Hostname pada Base URL tidak valid.");
  }

  if (
    BLOCKED_EXACT_HOSTS.has(hostname) ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".ts.net")
  ) {
    throw new Error("Base URL tidak boleh mengarah ke host internal atau jaringan privat.");
  }

  const ipVersion = net.isIP(hostname);
  if (ipVersion === 4 && isPrivateOrReservedIpv4(hostname)) {
    throw new Error("Base URL tidak boleh mengarah ke alamat IP privat, loopback, atau link-local.");
  }
  if (ipVersion === 6 && isPrivateOrReservedIpv6(hostname)) {
    throw new Error("Base URL tidak boleh mengarah ke alamat IPv6 privat atau loopback.");
  }
  if (ipVersion === 0 && !hostname.includes(".")) {
    throw new Error("Hostname Base URL harus berupa domain publik yang valid.");
  }

  return trimmed;
}

/**
 * Menyensor pola API key, bearer token, dan kredensial sensitif sebelum dicatat ke log/DB.
 */
export function redactSecrets(input: string): string {
  if (!input || typeof input !== "string") return "";
  return input
    .replace(/\b(Bearer\s+)[A-Za-z0-9._\-+/=]{8,}/gi, "$1[REDACTED]")
    .replace(/\b(sk-(?:proj-|or-v1-|live-|test-)?[A-Za-z0-9_\-]{12,})\b/g, "[REDACTED_KEY]")
    .replace(/\b(gsk_[A-Za-z0-9_\-]{12,})\b/g, "[REDACTED_KEY]")
    .replace(/\b(hf_[A-Za-z0-9_\-]{12,})\b/g, "[REDACTED_KEY]")
    .replace(/\b(AIza[0-9A-Za-z_\-]{20,})\b/g, "[REDACTED_KEY]")
    .replace(/\b(ya29\.[0-9A-Za-z_\-.]{16,})\b/g, "[REDACTED_TOKEN]")
    .replace(/([?&](?:key|api_key|apikey|token|access_token|secret)=)[^&\s"'<>]+/gi, "$1[REDACTED]")
    .replace(/((?:x-internal-secret|authorization)\s*[:=]\s*)[^\s,;'"}\]]+/gi, "$1[REDACTED]");
}

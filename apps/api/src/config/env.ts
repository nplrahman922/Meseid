/**
 * Environment configuration with typed defaults.
 * Provides safe fallbacks for development and test environments
 * so automated test suites run seamlessly without external credentials.
 */

export interface EnvConfig {
  DATABASE_URL: string;
  APP_DATABASE_URL: string;
  SESSION_SECRET: string;
  ENCRYPTION_KEY: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  GOOGLE_REDIRECT_URI: string;
  GOOGLE_PICKER_API_KEY: string;
  GOOGLE_APP_ID: string;
  FRONTEND_URL: string;
  ADMIN_EMAILS: string[];
  NODE_ENV: string;
  PORT: number;
  AI_DEFAULT_MODEL_FREE: string;
  AI_FALLBACK_MODELS_FREE: string[];
  AI_GATEWAY_URL: string;
  INTERNAL_API_SECRET: string;
  BOT_INTERNAL_URL: string;
  MIDTRANS_SERVER_KEY: string;
  MIDTRANS_CLIENT_KEY: string;
  MIDTRANS_SIGNATURE_KEY: string;
  MIDTRANS_IS_PRODUCTION: boolean;
  FX_BUFFER_PCT: number;
  FX_ROUNDING_STEP_IDR: number;
}

import path from "node:path";
import fs from "node:fs";

// Load .env if running from apps/api subfolder
const candidatePaths = [
  path.resolve(import.meta.dir, "../../../../.env"),
  path.resolve(import.meta.dir, "../../.env")
];

for (const envPath of candidatePaths) {
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, "utf-8");
    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx > 0) {
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim();
        if (process.env[key] === undefined) {
          process.env[key] = val;
        }
      }
    }
    break;
  }
}

const rawDbUrl =
  process.env.DATABASE_URL ||
  "postgresql://meseid:ganti-dengan-password-kuat@127.0.0.1:5432/meseid";
const rawAppDbUrl =
  process.env.APP_DATABASE_URL ||
  "postgresql://meseid_app:meseid_app_secret_pass_123@127.0.0.1:5432/meseid";

const rawAdminEmails =
  process.env.ADMIN_EMAILS ||
  process.env.ADMIN_EMAIL ||
  "admin@meseid.id";

export const env: EnvConfig = {
  DATABASE_URL: rawDbUrl.replace("@localhost:", "@127.0.0.1:"),
  APP_DATABASE_URL: rawAppDbUrl.replace("@localhost:", "@127.0.0.1:"),
  SESSION_SECRET:
    process.env.SESSION_SECRET ||
    "meseid_super_secret_session_key_32_bytes_minimum_dev_test!",
  ENCRYPTION_KEY:
    process.env.ENCRYPTION_KEY ||
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  GOOGLE_CLIENT_ID:
    process.env.GOOGLE_CLIENT_ID || "mock-google-client-id.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET:
    process.env.GOOGLE_CLIENT_SECRET || "mock-google-client-secret",
  GOOGLE_REDIRECT_URI:
    process.env.GOOGLE_REDIRECT_URI || "http://localhost:8080/api/auth/google/callback",
  GOOGLE_PICKER_API_KEY: (process.env.GOOGLE_PICKER_API_KEY || "").trim(),
  GOOGLE_APP_ID: (process.env.GOOGLE_APP_ID || "").trim(),
  FRONTEND_URL: process.env.FRONTEND_URL || process.env.APP_URL || "http://localhost:5173",
  ADMIN_EMAILS: rawAdminEmails
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
  NODE_ENV: process.env.NODE_ENV || "development",
  PORT: Number(process.env.PORT || process.env.API_PORT || 3000),
  AI_DEFAULT_MODEL_FREE: process.env.AI_DEFAULT_MODEL_FREE || "",
  AI_FALLBACK_MODELS_FREE: process.env.AI_FALLBACK_MODELS_FREE
    ? process.env.AI_FALLBACK_MODELS_FREE.split(",").map((m) => m.trim()).filter(Boolean)
    : [],
  AI_GATEWAY_URL: (process.env.AI_GATEWAY_URL || "https://ai-gateway.vercel.sh/v1").replace(/\/+$/, ""),
  INTERNAL_API_SECRET: process.env.INTERNAL_API_SECRET || "meseid_internal_secret_change_in_production_key_32c",
  BOT_INTERNAL_URL: process.env.BOT_INTERNAL_URL || "http://127.0.0.1:3001",
  MIDTRANS_SERVER_KEY: (process.env.MIDTRANS_SERVER_KEY || "").trim(),
  MIDTRANS_CLIENT_KEY: (process.env.MIDTRANS_CLIENT_KEY || "").trim(),
  MIDTRANS_SIGNATURE_KEY: (process.env.MIDTRANS_SIGNATURE_KEY || "").trim(),
  MIDTRANS_IS_PRODUCTION: process.env.MIDTRANS_IS_PRODUCTION === "true" || process.env.MIDTRANS_IS_PRODUCTION === "1",
  FX_BUFFER_PCT: (() => {
    const raw = process.env.FX_BUFFER_PCT?.trim();
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  })(),
  FX_ROUNDING_STEP_IDR: Math.max(100, Number(process.env.FX_ROUNDING_STEP_IDR || 500)),
};

// Fail-closed di produksi jika secret kritikal masih kosong atau memakai fallback development
if (env.NODE_ENV === "production" && process.env.ALLOW_DEV_SECRETS !== "true") {
  const insecureChecks: Array<[string, string, string]> = [
    ["SESSION_SECRET", env.SESSION_SECRET, "meseid_super_secret_session_key_32_bytes_minimum_dev_test!"],
    ["ENCRYPTION_KEY", env.ENCRYPTION_KEY, "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"],
    ["INTERNAL_API_SECRET", env.INTERNAL_API_SECRET, "meseid_internal_secret_change_in_production_key_32c"],
  ];
  for (const [name, value, devDefault] of insecureChecks) {
    if (!value || value === devDefault || value.length < 32) {
      throw new Error(
        `[Meseid Security] Variabel ${name} di produksi tidak boleh kosong, < 32 karakter, atau memakai nilai default development.`
      );
    }
  }
}

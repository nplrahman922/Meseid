import { withSystemContext } from "../../../db/client";
import { getOwnerSubscriptionTierAction } from "../../owner/personalisasi/presets/actions/get-owner-subscription-tier.action";
import { PRO_COPILOT_ERROR_MESSAGE } from "../../copilot/copilot.types";
import {
  ALL_MCP_DOMAINS,
  type AuthenticatedMcpTokenContext,
  type McpAllowedDomain,
} from "../mcp-server.types";
import { hashMcpToken } from "./create-mcp-token.action";

export class McpAuthError extends Error {
  constructor(
    public readonly httpStatus: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
  }
}

const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT_PER_MIN = 60;
const tokenRateBuckets = new Map<string, number[]>();

export function checkMcpTokenRateLimit(tokenId: string, now = Date.now()): void {
  const bucket = tokenRateBuckets.get(tokenId) || [];
  const fresh = bucket.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (fresh.length >= RATE_LIMIT_PER_MIN) {
    tokenRateBuckets.set(tokenId, fresh);
    throw new McpAuthError(
      429,
      "MCP_RATE_LIMITED",
      "Batas kecepatan akses MCP tercapai (maks 60 permintaan/menit per token). Coba lagi sebentar."
    );
  }
  fresh.push(now);
  tokenRateBuckets.set(tokenId, fresh);
}

export function resetMcpRateLimitsForTests(): void {
  tokenRateBuckets.clear();
}

/**
 * Memverifikasi Bearer token `msd_mcp_...`, memastikan akun aktif & Paket Pro aktif,
 * serta menerapkan rate limit per token.
 */
export async function authenticateMcpBearerToken(
  authHeader: string | undefined | null
): Promise<AuthenticatedMcpTokenContext> {
  const raw = String(authHeader || "").trim();
  const match = raw.match(/^Bearer\s+(msd_mcp_[A-Za-z0-9_]+)$/i);
  if (!match) {
    throw new McpAuthError(
      401,
      "MCP_UNAUTHORIZED",
      "Header Authorization Bearer token MCP (msd_mcp_...) tidak ditemukan atau tidak valid."
    );
  }

  const plainToken = match[1].trim();
  const tokenHash = hashMcpToken(plainToken);

  const resolved = await withSystemContext(async (tx) => {
    const [row] = await tx<any[]>`
      SELECT
        t.id AS token_id,
        t.name AS token_name,
        t.owner_id,
        t.user_id,
        t.execution_mode,
        t.allow_sensitive_actions,
        t.allowed_domains,
        t.is_active,
        t.expires_at,
        o.business_name,
        o.business_type,
        o.timezone,
        o.status AS owner_status
      FROM owner_mcp_tokens t
      JOIN owners o ON o.id = t.owner_id
      WHERE t.token_hash = ${tokenHash}
      LIMIT 1;
    `;

    if (!row || !row.is_active) {
      throw new McpAuthError(401, "MCP_INVALID_TOKEN", "Token MCP tidak valid atau sudah dicabut.");
    }

    if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
      throw new McpAuthError(401, "MCP_TOKEN_EXPIRED", "Token MCP sudah kedaluwarsa. Buat token baru di Mesi Studio.");
    }

    if (row.owner_status === "suspended") {
      throw new McpAuthError(403, "ACCOUNT_SUSPENDED", "Akun bisnis sedang ditangguhkan.");
    }

    const sub = await getOwnerSubscriptionTierAction(tx, String(row.owner_id));
    if (!sub.is_pro) {
      throw new McpAuthError(403, "PRO_REQUIRED", PRO_COPILOT_ERROR_MESSAGE);
    }

    await tx`
      UPDATE owner_mcp_tokens
      SET last_used_at = now()
      WHERE id = ${row.token_id}::uuid;
    `;

    const validSet = new Set<string>(ALL_MCP_DOMAINS);
    const allowedDomains = (
      Array.isArray(row.allowed_domains)
        ? row.allowed_domains.filter((d: unknown) => validSet.has(String(d)))
        : ALL_MCP_DOMAINS
    ) as McpAllowedDomain[];

    return {
      tokenId: String(row.token_id),
      tokenName: String(row.token_name),
      executionMode: row.execution_mode === "review_first" ? "review_first" : "direct_with_undo",
      allowSensitiveActions: Boolean(row.allow_sensitive_actions),
      allowedDomains: allowedDomains.length > 0 ? allowedDomains : [...ALL_MCP_DOMAINS],
      owner: {
        id: String(row.owner_id),
        userId: String(row.user_id),
        businessName: String(row.business_name || "Bisnis Saya"),
        businessType: String(row.business_type || "lainnya"),
        timezone: String(row.timezone || "Asia/Jakarta"),
        status: String(row.owner_status || "active"),
      },
    } satisfies AuthenticatedMcpTokenContext;
  });

  checkMcpTokenRateLimit(resolved.tokenId);
  return resolved;
}

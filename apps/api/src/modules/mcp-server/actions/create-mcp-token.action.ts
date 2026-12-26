import crypto from "node:crypto";
import type { Tx } from "../../../db/client";
import {
  ALL_MCP_DOMAINS,
  type CreatedMcpTokenResult,
  type McpAllowedDomain,
  type McpExecutionMode,
  type OwnerMcpTokenSummary,
} from "../mcp-server.types";

export interface CreateMcpTokenInput {
  ownerId: string;
  userId: string;
  name: string;
  executionMode?: McpExecutionMode;
  allowSensitiveActions?: boolean;
  allowedDomains?: string[];
  expiresInDays?: number | null;
}

export function hashMcpToken(plainToken: string): string {
  return crypto.createHash("sha256").update(plainToken, "utf-8").digest("hex");
}

function sanitizeDomains(domains?: string[]): McpAllowedDomain[] {
  if (!Array.isArray(domains) || domains.length === 0) return [...ALL_MCP_DOMAINS];
  const validSet = new Set<string>(ALL_MCP_DOMAINS);
  const filtered = Array.from(new Set(domains.filter((d) => validSet.has(d)))) as McpAllowedDomain[];
  return filtered.length > 0 ? filtered : [...ALL_MCP_DOMAINS];
}

export function mapMcpTokenRow(r: any): OwnerMcpTokenSummary {
  return {
    id: String(r.id),
    name: String(r.name),
    tokenPrefix: String(r.token_prefix),
    executionMode: r.execution_mode === "review_first" ? "review_first" : "direct_with_undo",
    allowSensitiveActions: Boolean(r.allow_sensitive_actions),
    allowedDomains: sanitizeDomains(Array.isArray(r.allowed_domains) ? r.allowed_domains : []),
    isActive: Boolean(r.is_active),
    lastUsedAt: r.last_used_at ? new Date(r.last_used_at).toISOString() : null,
    expiresAt: r.expires_at ? new Date(r.expires_at).toISOString() : null,
    createdAt: new Date(r.created_at).toISOString(),
  };
}

/**
 * Membuat Personal MCP API Token baru untuk owner Pro (hanya menampilkan token asli 1 kali).
 */
export async function createMcpTokenAction(
  tx: Tx,
  input: CreateMcpTokenInput
): Promise<CreatedMcpTokenResult> {
  const cleanName = input.name.trim().slice(0, 64);
  if (cleanName.length < 2) {
    throw new Error("Nama token MCP minimal 2 karakter.");
  }

  const [countRow] = await tx<{ cnt: string | number }[]>`
    SELECT COUNT(*)::int AS cnt
    FROM owner_mcp_tokens
    WHERE owner_id = ${input.ownerId}::uuid AND is_active = true;
  `;
  if (Number(countRow?.cnt || 0) >= 10) {
    throw new Error("Batas maksimal 10 token MCP aktif per akun telah tercapai. Cabut token lama terlebih dahulu.");
  }

  const prefixBytes = crypto.randomBytes(4).toString("hex");
  const secretBytes = crypto.randomBytes(24).toString("hex");
  const tokenPrefix = `msd_mcp_${prefixBytes}`;
  const plainToken = `${tokenPrefix}_${secretBytes}`;
  const tokenHash = hashMcpToken(plainToken);

  const executionMode: McpExecutionMode =
    input.executionMode === "review_first" ? "review_first" : "direct_with_undo";
  const allowSensitive = Boolean(input.allowSensitiveActions);
  const allowedDomains = sanitizeDomains(input.allowedDomains);

  const expiresAt =
    typeof input.expiresInDays === "number" && input.expiresInDays > 0
      ? new Date(Date.now() + Math.min(365, input.expiresInDays) * 86_400_000).toISOString()
      : null;

  const [row] = await tx<any[]>`
    INSERT INTO owner_mcp_tokens (
      owner_id, user_id, name, token_prefix, token_hash,
      execution_mode, allow_sensitive_actions, allowed_domains, expires_at
    )
    VALUES (
      ${input.ownerId}::uuid,
      ${input.userId}::uuid,
      ${cleanName},
      ${tokenPrefix},
      ${tokenHash},
      ${executionMode},
      ${allowSensitive},
      ${allowedDomains}::text[],
      ${expiresAt}::timestamptz
    )
    RETURNING id, name, token_prefix, execution_mode, allow_sensitive_actions,
              allowed_domains, is_active, last_used_at, expires_at, created_at;
  `;

  return {
    token: mapMcpTokenRow(row),
    plainToken,
  };
}

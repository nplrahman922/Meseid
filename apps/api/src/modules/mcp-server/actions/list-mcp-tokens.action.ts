import type { Tx } from "../../../db/client";
import type { OwnerMcpTokenSummary } from "../mcp-server.types";
import { mapMcpTokenRow } from "./create-mcp-token.action";

/**
 * Mengambil seluruh token MCP milik owner (tanpa pernah mengembalikan hash/secret).
 */
export async function listMcpTokensAction(
  tx: Tx,
  ownerId: string
): Promise<OwnerMcpTokenSummary[]> {
  const rows = await tx<any[]>`
    SELECT id, name, token_prefix, execution_mode, allow_sensitive_actions,
           allowed_domains, is_active, last_used_at, expires_at, created_at
    FROM owner_mcp_tokens
    WHERE owner_id = ${ownerId}::uuid AND is_active = true
    ORDER BY created_at DESC;
  `;
  return rows.map(mapMcpTokenRow);
}

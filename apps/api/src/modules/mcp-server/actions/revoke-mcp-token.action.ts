import type { Tx } from "../../../db/client";

/**
 * Mencabut (revoke) satu Personal MCP Token milik owner agar langsung tidak berlaku.
 */
export async function revokeMcpTokenAction(
  tx: Tx,
  ownerId: string,
  tokenId: string
): Promise<boolean> {
  const rows = await tx<{ id: string }[]>`
    UPDATE owner_mcp_tokens
    SET is_active = false, updated_at = now()
    WHERE id = ${tokenId}::uuid
      AND owner_id = ${ownerId}::uuid
      AND is_active = true
    RETURNING id;
  `;
  return rows.length > 0;
}

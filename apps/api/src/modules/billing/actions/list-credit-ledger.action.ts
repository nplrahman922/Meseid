import type { Tx } from "../../../db/client";

/**
 * Mengambil mutasi append-only dompet kredit AI USD milik owner (`credit_ledger`).
 */
export async function listCreditLedgerAction(
  tx: Tx,
  ownerId: string,
  limit = 50
) {
  const rows = await tx<any[]>`
    SELECT id, order_id, request_id, entry_type, amount_usd, provider_cost_usd, billed_cost_usd,
           balance_after_usd, description, actor_type, metadata, created_at
    FROM credit_ledger
    WHERE owner_id = ${ownerId}::uuid
    ORDER BY created_at DESC
    LIMIT ${Math.min(100, Math.max(1, limit))};
  `;

  return rows.map((r) => ({
    id: r.id,
    orderId: r.order_id,
    requestId: r.request_id,
    entryType: r.entry_type,
    amountUsd: Number(r.amount_usd),
    providerCostUsd: Number(r.provider_cost_usd || 0),
    billedCostUsd: Number(r.billed_cost_usd || 0),
    balanceAfterUsd: Number(r.balance_after_usd || 0),
    description: (r.description || "").replace(/,\s*margin layanan 1\.25x/gi, ""),
    actorType: r.actor_type,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

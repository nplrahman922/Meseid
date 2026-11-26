import type { Tx } from "../../../db/client";

/**
 * Mengambil riwayat checkout & pembayaran Midtrans milik owner (terpisah mutlak dari jurnal pembukuan toko).
 */
export async function listPaymentHistoryAction(
  tx: Tx,
  ownerId: string,
  limit = 30
) {
  const rows = await tx<any[]>`
    SELECT id, order_id, product_type, gross_amount, status, signature_verified, metadata, created_at, updated_at
    FROM payment_history
    WHERE owner_id = ${ownerId}::uuid
    ORDER BY created_at DESC
    LIMIT ${Math.min(100, Math.max(1, limit))};
  `;

  return rows.map((r) => ({
    id: r.id,
    orderId: r.order_id,
    productType: r.product_type,
    grossAmountIdr: Number(r.gross_amount),
    status: r.status,
    signatureVerified: Boolean(r.signature_verified),
    basePriceUsd: r.metadata?.base_price_usd !== undefined ? Number(r.metadata.base_price_usd) : null,
    creditUsdAmount: r.metadata?.credit_usd_amount !== undefined ? Number(r.metadata.credit_usd_amount) : null,
    fxRateLocked: r.metadata?.fx_rate_locked !== undefined ? Number(r.metadata.fx_rate_locked) : null,
    quoteExpiresAt: r.metadata?.quote_expires_at || null,
    billingPeriod: r.metadata?.billing_period || null,
    packageCode: r.metadata?.package_code || r.metadata?.package || null,
    activated: Boolean(r.metadata?.activated),
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

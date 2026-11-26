import type { Tx } from "../../../db/client";

export type AdminPaymentStatusFilter =
  | "all"
  | "pending"
  | "paid"
  | "expire"
  | "cancel"
  | "deny";

export interface AdminListPaymentsQuery {
  status?: string;
  productType?: string;
  search?: string;
  page?: string | number;
  limit?: string | number;
}

export async function adminListPaymentsAction(tx: Tx, raw: AdminListPaymentsQuery = {}) {
  const status: AdminPaymentStatusFilter =
    raw.status === "pending" ||
    raw.status === "paid" ||
    raw.status === "expire" ||
    raw.status === "cancel" ||
    raw.status === "deny"
      ? raw.status
      : "all";

  const productType =
    raw.productType === "subscription" || raw.productType === "topup" ? raw.productType : "all";
  const search = (raw.search || "").trim();
  const searchPattern = search ? `%${search}%` : "";
  const page = Math.max(1, Number(raw.page || 1) || 1);
  const limit = Math.max(1, Math.min(100, Number(raw.limit || 20) || 20));
  const offset = (page - 1) * limit;

  const [summaryRow] = await tx<any[]>`
    SELECT
      count(*)::int AS total_orders,
      count(*) FILTER (WHERE status IN ('settlement', 'capture'))::int AS paid_orders,
      count(*) FILTER (WHERE status = 'pending')::int AS pending_orders,
      count(*) FILTER (WHERE status IN ('expire', 'cancel', 'deny'))::int AS failed_orders,
      COALESCE(SUM(gross_amount) FILTER (WHERE status IN ('settlement', 'capture')), 0)::numeric(18,2)::text AS total_paid_idr
    FROM payment_history;
  `;

  const [countRow] = await tx<{ cnt: number }[]>`
    SELECT count(*)::int AS cnt
    FROM payment_history ph
    LEFT JOIN owners o ON o.id = ph.owner_id
    LEFT JOIN users u ON u.id = o.user_id
    WHERE (
        ${status === "all"}
        OR (${status === "paid"} AND ph.status IN ('settlement', 'capture'))
        OR (${status !== "all" && status !== "paid"} AND ph.status = ${status})
      )
      AND (${productType === "all"} OR ph.product_type = ${productType})
      AND (
        ${search === ""}
        OR ph.order_id ILIKE ${searchPattern}
        OR COALESCE(o.business_name, '') ILIKE ${searchPattern}
        OR COALESCE(u.email, '') ILIKE ${searchPattern}
      );
  `;

  const rows = await tx<any[]>`
    SELECT
      ph.id,
      ph.owner_id,
      ph.order_id,
      ph.product_type,
      ph.gross_amount::numeric(18,2)::text AS gross_amount,
      ph.status,
      ph.signature_verified,
      ph.metadata,
      ph.created_at,
      ph.updated_at,
      o.business_name,
      u.email
    FROM payment_history ph
    LEFT JOIN owners o ON o.id = ph.owner_id
    LEFT JOIN users u ON u.id = o.user_id
    WHERE (
        ${status === "all"}
        OR (${status === "paid"} AND ph.status IN ('settlement', 'capture'))
        OR (${status !== "all" && status !== "paid"} AND ph.status = ${status})
      )
      AND (${productType === "all"} OR ph.product_type = ${productType})
      AND (
        ${search === ""}
        OR ph.order_id ILIKE ${searchPattern}
        OR COALESCE(o.business_name, '') ILIKE ${searchPattern}
        OR COALESCE(u.email, '') ILIKE ${searchPattern}
      )
    ORDER BY ph.created_at DESC
    LIMIT ${limit} OFFSET ${offset};
  `;

  const total = Number(countRow?.cnt || 0);
  return {
    items: rows.map((r) => {
      const meta = typeof r.metadata === "object" && r.metadata !== null ? r.metadata : {};
      return {
        id: String(r.id),
        ownerId: r.owner_id ? String(r.owner_id) : null,
        businessName: r.business_name ? String(r.business_name) : "—",
        email: r.email ? String(r.email) : "—",
        orderId: String(r.order_id),
        productType: String(r.product_type),
        grossAmountIdr: Number(r.gross_amount || 0),
        basePriceUsd: meta.base_price_usd !== undefined ? Number(meta.base_price_usd) : null,
        pricingMode: meta.pricing_mode || "auto_fx",
        paymentType: meta.payment_type || null,
        status: String(r.status),
        signatureVerified: Boolean(r.signature_verified),
        createdAt: new Date(r.created_at).toISOString(),
        updatedAt: new Date(r.updated_at).toISOString(),
      };
    }),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    summary: {
      totalOrders: Number(summaryRow?.total_orders || 0),
      paidOrders: Number(summaryRow?.paid_orders || 0),
      pendingOrders: Number(summaryRow?.pending_orders || 0),
      failedOrders: Number(summaryRow?.failed_orders || 0),
      totalPaidIdr: Number(summaryRow?.total_paid_idr || 0),
    },
  };
}

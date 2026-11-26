import crypto from "node:crypto";
import { env } from "../../../config/env";
import type { Tx } from "../../../db/client";
import { computeLockedIdrAmount, getEffectiveFxRateAction } from "../../fx";
import { MidtransAdapter } from "../adapters/midtrans.adapter";
import { BillingError, type CheckoutInput, type CreateCheckoutResult } from "../billing.types";
import { syncWalletSnapshotAction } from "./sync-wallet.helper";

const QUOTE_TTL_MINUTES = 30;

/**
 * Membuat transaksi checkout Midtrans Snap dengan Checkout Quote Lock 30 menit:
 * - Menolak top-up bagi user Free (403 PRO_REQUIRED).
 * - Menggugurkan order pending lama sebelum membuat order baru (Celah #6).
 * - Membatasi paket $3.00 ke QRIS/E-Wallet (Celah #5).
 */
export async function createMidtransCheckoutAction(
  tx: Tx,
  owner: { id: string; userId: string; email: string; businessName: string },
  input: CheckoutInput,
  deps?: {
    createSnapFn?: typeof MidtransAdapter.createSnapTransaction;
    serverKey?: string;
    isProduction?: boolean;
  }
): Promise<CreateCheckoutResult> {
  const wallet = await syncWalletSnapshotAction(tx, owner.id);
  const fx = await getEffectiveFxRateAction(tx);

  let basePriceUsd = 0;
  let creditUsdAmount = 0;
  let manualPriceIdr: number | null = null;
  let allowedPaymentChannels: string[] | null = null;
  let itemId = "";
  let itemName = "";
  let orderMeta: Record<string, any> = {};

  if (input.productType === "topup") {
    if (!wallet.isPro) {
      throw new BillingError(
        403,
        "PRO_REQUIRED",
        "Pembelian top-up kredit AI hanya tersedia untuk akun Paket Pro aktif. Silakan upgrade ke Paket Pro terlebih dahulu."
      );
    }

    const pkgCode = (input.packageCode || "").trim();
    const [pkg] = await tx<any[]>`
      SELECT name, display_name, base_price_usd, credit_usd_amount, manual_price_idr, duration_days, allowed_payment_channels
      FROM topup_packages
      WHERE name = ${pkgCode} AND is_active = true
      LIMIT 1;
    `;
    if (!pkg) {
      throw new BillingError(400, "INVALID_PACKAGE", `Paket top-up '${pkgCode}' tidak ditemukan atau nonaktif.`);
    }

    basePriceUsd = Number(pkg.base_price_usd);
    creditUsdAmount = Number(pkg.credit_usd_amount);
    manualPriceIdr = pkg.manual_price_idr !== null && Number(pkg.manual_price_idr) > 0 ? Number(pkg.manual_price_idr) : null;
    allowedPaymentChannels = pkg.allowed_payment_channels || null;
    itemId = pkg.name;
    itemName = pkg.display_name;
    orderMeta = {
      package_code: pkg.name,
      credit_usd_amount: creditUsdAmount,
      duration_days: Number(pkg.duration_days || 90),
    };
  } else {
    const period = input.billingPeriod === "yearly" ? "yearly" : "monthly";
    const [priceRow] = await tx<any[]>`
      SELECT pp.base_price_usd, pp.monthly_credit_usd, pp.manual_price_idr, pp.duration_days, p.display_name
      FROM plan_prices pp
      JOIN plans p ON p.id = pp.plan_id
      WHERE p.name = 'pro' AND pp.billing_period = ${period}
      LIMIT 1;
    `;
    if (!priceRow) {
      throw new BillingError(400, "PLAN_NOT_CONFIGURED", "Konfigurasi harga Paket Pro tidak ditemukan.");
    }

    basePriceUsd = Number(priceRow.base_price_usd);
    creditUsdAmount = Number(priceRow.monthly_credit_usd || 2);
    manualPriceIdr = priceRow.manual_price_idr !== null && Number(priceRow.manual_price_idr) > 0 ? Number(priceRow.manual_price_idr) : null;
    itemId = `pro_${period}`;
    itemName = period === "yearly" ? "Meseid Pro Tahunan" : "Meseid Pro Bulanan";
    orderMeta = {
      plan: "pro",
      billing_period: period,
      duration_days: Number(priceRow.duration_days),
      monthly_credit_usd: creditUsdAmount,
    };
  }

  const lockedAmountIdr =
    manualPriceIdr !== null
      ? Math.round(manualPriceIdr)
      : computeLockedIdrAmount(basePriceUsd, fx.appliedRateIdr, fx.roundingStepIdr);
  const now = new Date();
  const quoteExpiresAt = new Date(now.getTime() + QUOTE_TTL_MINUTES * 60 * 1000).toISOString();
  const shortHex = crypto.randomBytes(4).toString("hex").toUpperCase();
  const prefix = input.productType === "topup" ? "TOP" : "PRO";
  const orderId = `MSD-${prefix}-${Date.now()}-${shortHex}`;

  // Anti double-checkout: batalkan quote pending lama milik owner yang belum dibayar
  await tx`
    UPDATE payment_history
    SET status = 'expire',
        metadata = metadata || ${tx.json({ superseded_by: orderId, superseded_at: now.toISOString() })},
        updated_at = now()
    WHERE owner_id = ${owner.id}::uuid
      AND status = 'pending';
  `;

  const metadata = {
    ...orderMeta,
    base_price_usd: basePriceUsd,
    fx_rate_locked: fx.appliedRateIdr,
    raw_fx_rate: fx.rawRateIdr,
    fx_buffer_pct: fx.fxBufferPct,
    locked_amount_idr: lockedAmountIdr,
    fx_locked_at: now.toISOString(),
    quote_expires_at: quoteExpiresAt,
    allowed_payment_channels: allowedPaymentChannels,
  };

  await tx`
    INSERT INTO payment_history (
      owner_id, order_id, product_type, gross_amount, status, signature_verified, metadata
    ) VALUES (
      ${owner.id}::uuid, ${orderId}, ${input.productType}, ${lockedAmountIdr}, 'pending', false, ${tx.json(metadata)}
    );
  `;

  const snapCaller = deps?.createSnapFn || MidtransAdapter.createSnapTransaction;
  try {
    const snap = await snapCaller(
      {
        orderId,
        grossAmountIdr: lockedAmountIdr,
        itemId,
        itemName,
        customerEmail: owner.email,
        customerName: owner.businessName || "Pemilik Usaha",
        enabledPayments: allowedPaymentChannels,
        expiryMinutes: QUOTE_TTL_MINUTES,
      },
      {
        serverKey: deps?.serverKey,
        isProduction: deps?.isProduction,
      }
    );

    await tx`
      UPDATE payment_history
      SET metadata = metadata || jsonb_build_object('snap_token_issued', true),
          updated_at = now()
      WHERE order_id = ${orderId};
    `;

    return {
      orderId,
      productType: input.productType,
      basePriceUsd,
      creditUsdAmount,
      lockedAmountIdr,
      fxRateLocked: fx.appliedRateIdr,
      fxBufferPct: fx.fxBufferPct,
      quoteExpiresAt,
      allowedPaymentChannels,
      snapToken: snap.token,
      redirectUrl: snap.redirect_url,
      midtransClientKey: env.MIDTRANS_CLIENT_KEY,
      midtransIsProduction: env.MIDTRANS_IS_PRODUCTION,
    };
  } catch (err) {
    // Jika Snap gagal / key belum dikonfigurasi, tandai order cancel agar tidak menggantung
    await tx`
      UPDATE payment_history
      SET status = 'cancel', updated_at = now()
      WHERE order_id = ${orderId};
    `;
    throw err;
  }
}

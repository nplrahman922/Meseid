import { env } from "../../../config/env";
import type { Tx } from "../../../db/client";
import { getEffectiveFxRateAction } from "../../fx";
import { MidtransAdapter } from "../adapters/midtrans.adapter";
import { syncWalletSnapshotAction } from "./sync-wallet.helper";

/**
 * Mengambil ringkasan lengkap paket aktif, saldo kredit USD (Free/Pro/Frozen),
 * status promo Free unlimited, serta kurs FX Oracle terkini.
 */
export async function getBillingSummaryAction(tx: Tx, ownerId: string) {
  const wallet = await syncWalletSnapshotAction(tx, ownerId);
  const fx = await getEffectiveFxRateAction(tx);

  const [sub] = await tx<{
    plan_name: string;
    display_name: string;
    status: string;
    current_period_start: Date | null;
    current_period_end: Date | null;
  }[]>`
    SELECT p.name AS plan_name, p.display_name, s.status, s.current_period_start, s.current_period_end
    FROM subscriptions s
    JOIN plans p ON p.id = s.plan_id
    WHERE s.owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  return {
    subscription: {
      planName: sub?.plan_name || "gratis",
      displayName: sub?.display_name || "Paket Gratis",
      status: sub?.status || "active",
      isPro: wallet.isPro,
      isProExpired: wallet.isProExpired,
      currentPeriodStart: sub?.current_period_start ? new Date(sub.current_period_start).toISOString() : null,
      currentPeriodEnd: wallet.currentPeriodEnd,
    },
    wallet,
    fx,
    midtrans: {
      configured: MidtransAdapter.isConfigured(),
      clientKey: env.MIDTRANS_CLIENT_KEY,
      isProduction: env.MIDTRANS_IS_PRODUCTION,
    },
  };
}

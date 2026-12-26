import type { Tx } from "../db/client";
import { getOwnerSubscriptionTierAction } from "../modules/owner/personalisasi/presets/actions/get-owner-subscription-tier.action";

export const PRO_FINANCE_DOCUMENTS_ERROR_MESSAGE =
  "Fitur Keuangan, Pembukuan, Dokumen Bisnis, dan Ekspor Laporan tersedia khusus untuk Paket Pro. Silakan upgrade paket Anda di menu Langganan.";

export interface ProGuardContext {
  owner?: { id: string } | null;
  runOwnerTx?: (<T>(fn: (tx: Tx) => Promise<T>) => Promise<T>) | null;
  set: { status?: number | string };
}

/**
 * Guard reusable untuk memastikan tenant memiliki langganan Paket Pro aktif.
 * Mengembalikan payload 403 PRO_REQUIRED jika bukan akun Pro, atau undefined jika diizinkan.
 */
export async function enforceProSubscriptionGuard(
  ctx: ProGuardContext,
  customMessage = PRO_FINANCE_DOCUMENTS_ERROR_MESSAGE
) {
  if (!ctx.owner || !ctx.runOwnerTx) {
    return;
  }

  const sub = await ctx.runOwnerTx((tx) =>
    getOwnerSubscriptionTierAction(tx, ctx.owner!.id)
  );

  if (!sub.is_pro) {
    ctx.set.status = 403;
    return {
      success: false,
      error: "PRO_REQUIRED",
      code: "PRO_REQUIRED",
      message: customMessage,
      timestamp: new Date().toISOString(),
    };
  }
}

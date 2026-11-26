import type { Tx } from "../../../db/client";
import { BillingError } from "../billing.types";
import { syncWalletSnapshotAction } from "./sync-wallet.helper";

export interface AdminSetProModeInput {
  ownerId: string;
  isUnlimited: boolean;
  reason?: string;
  adminEmail?: string;
}

/**
 * Mengaktifkan atau menonaktifkan mode Pro Unlimited (VIP tanpa batas/pemotongan kredit)
 * untuk owner tertentu melalui Admin API, siap dihubungkan ke Panel Admin.
 */
export async function adminSetProModeAction(tx: Tx, input: AdminSetProModeInput) {
  const ownerId = input.ownerId?.trim();
  if (!ownerId) {
    throw new BillingError(400, "INVALID_OWNER", "ownerId wajib diisi.");
  }

  const isUnlimited = Boolean(input.isUnlimited);

  try {
    await tx`
      SELECT fn_admin_set_pro_unlimited(
        ${ownerId}::uuid,
        ${isUnlimited}::boolean,
        ${input.reason?.trim() || null},
        ${input.adminEmail || null}
      );
    `;
  } catch (err: any) {
    const msg = String(err?.message || "");
    if (msg.includes("OWNER_NOT_FOUND")) {
      throw new BillingError(404, "OWNER_NOT_FOUND", "Akun bisnis owner tidak ditemukan.");
    }
    if (msg.includes("PRO_PLAN_NOT_FOUND")) {
      throw new BillingError(500, "PRO_PLAN_NOT_FOUND", "Paket Pro belum tersedia di database.");
    }
    throw new BillingError(400, "SET_PRO_MODE_FAILED", msg || "Gagal mengubah mode Pro akun.");
  }

  const wallet = await syncWalletSnapshotAction(tx, ownerId);

  return {
    ownerId,
    proMode: isUnlimited ? ("unlimited" as const) : ("saldo" as const),
    proIsUnlimited: wallet.proIsUnlimited,
    wallet,
  };
}

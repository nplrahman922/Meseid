import type { Tx } from "../../../db/client";
import { BillingError } from "../billing.types";

export interface AdminGrantCreditInput {
  ownerId: string;
  amountUsd: number;
  expiresDays?: number;
  reason?: string;
  adminEmail?: string;
}

/**
 * Fondasi backend Admin (Fase 2 Admin UI) untuk menambah kredit USD manual ke owner tertentu.
 * Memulihkan akun Pro bersaldo $0.00 secara otomatis begitu saldo > $0.00.
 */
export async function adminGrantCreditAction(tx: Tx, input: AdminGrantCreditInput) {
  const amt = Number(input.amountUsd);
  if (!Number.isFinite(amt) || amt <= 0 || amt > 1000) {
    throw new BillingError(400, "INVALID_AMOUNT", "Nominal grant kredit USD harus di antara $0.000001 dan $1000.");
  }

  const expiresDays = input.expiresDays ?? 90;
  const reason = input.reason?.trim() || "Penambahan kredit manual oleh Admin";

  const [row] = await tx<{ fn_admin_adjust_credit_usd: any }[]>`
    SELECT fn_admin_adjust_credit_usd(
      ${input.ownerId}::uuid,
      ${amt}::numeric,
      ${expiresDays}::integer,
      ${reason},
      ${input.adminEmail || null}
    );
  `;
  return row?.fn_admin_adjust_credit_usd;
}

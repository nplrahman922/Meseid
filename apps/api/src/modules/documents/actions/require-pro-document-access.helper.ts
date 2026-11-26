import type { Tx } from "../../../db/client";
import { getOwnerSubscriptionTierAction } from "../../owner/personalisasi/presets/actions/get-owner-subscription-tier.action";

export class DocumentProRequiredError extends Error {
  readonly statusCode = 403;
  readonly code = "PRO_REQUIRED";

  constructor(
    message = "Fitur Dokumen Bisnis, Workspace Google Sheets, dan Ekspor PDF/Excel resmi tersedia khusus untuk Paket Pro. Silakan upgrade paket Anda di menu Langganan."
  ) {
    super(message);
    this.name = "DocumentProRequiredError";
  }
}

/**
 * Memastikan tenant memiliki langganan Paket Pro aktif untuk operasi ekspor,
 * sinkronisasi Google Sheets Workspace, dan generator dokumen bisnis.
 * Tetap mengizinkan akun Pro meski saldo kredit USD sedang $0.00.
 */
export async function requireProDocumentAccess(tx: Tx, ownerId: string): Promise<void> {
  const sub = await getOwnerSubscriptionTierAction(tx, ownerId);
  if (!sub.is_pro) {
    throw new DocumentProRequiredError();
  }
}

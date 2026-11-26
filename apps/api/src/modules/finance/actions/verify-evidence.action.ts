import type { Tx } from "../../../db/client";
import { enqueueDriveTransactionSync } from "../sync/journal-drive-sync.worker";
import type { VerifyEvidenceInput } from "../keuangan.types";

/**
 * Memverifikasi atau memperbarui status audit bukti transaksi (`transaction_evidences`: `matched` | `mismatch` | `verified_by_owner`).
 */
export async function verifyEvidenceAction(
  tx: Tx,
  ownerId: string,
  evidenceId: string,
  input: VerifyEvidenceInput
) {
  const [existing] = await tx<{ id: string; journal_id: string }[]>`
    SELECT id::text AS id, journal_id::text AS journal_id
    FROM transaction_evidences
    WHERE id = ${evidenceId}::uuid AND owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  if (!existing) {
    throw new Error("Bukti transaksi tidak ditemukan atau bukan milik usaha ini.");
  }

  const [updated] = await tx<any[]>`
    UPDATE transaction_evidences
    SET verification_status = ${input.verificationStatus},
        receipt_amount = COALESCE(${input.receiptAmount ?? null}::numeric, receipt_amount),
        merchant_name = COALESCE(${input.merchantName ?? null}, merchant_name),
        receipt_no = COALESCE(${input.receiptNo ?? null}, receipt_no),
        receipt_date = COALESCE(${input.receiptDate ?? null}::date, receipt_date),
        notes = COALESCE(${input.notes ?? null}, notes),
        updated_at = now()
    WHERE id = ${evidenceId}::uuid AND owner_id = ${ownerId}::uuid
    RETURNING
      id::text AS id,
      journal_id::text AS journal_id,
      evidence_type,
      merchant_name,
      receipt_no,
      to_char(receipt_date, 'YYYY-MM-DD') AS receipt_date,
      receipt_amount::float8 AS receipt_amount,
      ocr_confidence::float8 AS ocr_confidence,
      verification_status,
      notes;
  `;

  const [journalSum] = await tx<{ journal_amount: number }[]>`
    SELECT COALESCE(SUM(debit), 0)::float8 AS journal_amount
    FROM jurnal_baris
    WHERE journal_id = ${existing.journal_id}::uuid;
  `;

  const journalAmount = journalSum?.journal_amount ?? 0;
  const receiptAmount = updated.receipt_amount ?? 0;
  const amountVariance = Number((journalAmount - receiptAmount).toFixed(2));

  enqueueDriveTransactionSync(ownerId, updated.receipt_date || undefined);
  return {
    ...updated,
    journal_amount: journalAmount,
    amount_variance: amountVariance,
  };
}

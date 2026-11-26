import type { Tx } from "../../../db/client";
import { enqueueDriveTransactionSync } from "../sync/journal-drive-sync.worker";

/**
 * Jalur 1 — Update atribut non-jurnal (`due_date`) langsung pada `buku_pembantu`
 * tanpa menyentuh jurnal asli yang dilindungi Immutability Trigger 005.
 */
export async function updateSubledgerDueDateAction(
  tx: Tx,
  ownerId: string,
  subledgerId: string,
  dueDate: string | null
) {
  const [updated] = await tx<any[]>`
    UPDATE buku_pembantu
    SET due_date = ${dueDate}::date,
        updated_at = now()
    WHERE id = ${subledgerId}::uuid
      AND owner_id = ${ownerId}::uuid
      AND status <> 'voided'
    RETURNING id::text AS id, amount::float8 AS amount, settled_amount::float8 AS settled_amount,
              (amount - settled_amount)::float8 AS outstanding_amount, status,
              to_char(due_date, 'YYYY-MM-DD') AS due_date;
  `;

  if (!updated) {
    throw new Error("Entri subledger tidak ditemukan atau sudah di-void.");
  }

  enqueueDriveTransactionSync(ownerId, updated.due_date || undefined);
  return { mode: "updated_due_date", subledger: updated };
}

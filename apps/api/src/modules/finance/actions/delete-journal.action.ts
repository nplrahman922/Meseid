import type { Tx } from "../../../db/client";
import { enqueueDriveTransactionSync } from "../sync/journal-drive-sync.worker";
import { markOutdatedReportArchives } from "../sync/ripple-dirty-queue.worker";

/**
 * Pembatalan transaksi (Default Reversal) lewat `fn_reverse_journal` yang menjaga jejak audit abadi
 * & otomatis mem-void `buku_pembantu` terkait (ditolak bila sudah ada cicilan).
 */
export async function deleteJournalAction(
  tx: Tx,
  ownerId: string,
  targetJournalId: string,
  reason?: string
) {
  const [orig] = await tx<{ id: string; journal_number: string; kind: string; tx_date: string }[]>`
    SELECT id::text AS id, journal_number, kind, to_char(tx_date, 'YYYY-MM-DD') AS tx_date
    FROM jurnal_umum
    WHERE id = ${targetJournalId}::uuid AND owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  if (!orig) {
    throw new Error("Jurnal tidak ditemukan atau bukan milik usaha ini.");
  }

  const [rev] = await tx<{ reversal_id: string }[]>`
    SELECT fn_reverse_journal(
      ${ownerId}::uuid,
      ${targetJournalId}::uuid,
      ${reason?.trim() || "Pembatalan transaksi oleh Owner"}
    )::text AS reversal_id;
  `;

  const [revHeader] = await tx<{ journal_number: string }[]>`
    SELECT journal_number FROM jurnal_umum WHERE id = ${rev.reversal_id}::uuid;
  `;

  const voidedSubledgers = await tx<{ id: string }[]>`
    SELECT bp.id::text AS id
    FROM buku_pembantu bp
    JOIN jurnal_baris jb ON jb.id = bp.journal_line_id
    WHERE jb.journal_id = ${targetJournalId}::uuid AND bp.status = 'voided';
  `;

  await markOutdatedReportArchives(tx, ownerId, orig.tx_date);
  enqueueDriveTransactionSync(ownerId, orig.tx_date);

  return {
    targetJournalId,
    targetJournalNumber: orig.journal_number,
    reversalJournalId: rev.reversal_id,
    reversalJournalNumber: revHeader?.journal_number || null,
    voidedSubledgerIds: voidedSubledgers.map((s) => s.id),
  };
}

import { appSql, type Tx } from "../../../db/client";
import { resolveAndValidateJournalLines } from "../helpers/resolve-journal-lines.helper";
import { enqueueDriveTransactionSync } from "../sync/journal-drive-sync.worker";
import { markOutdatedReportArchives } from "../sync/ripple-dirty-queue.worker";
import type { UpdateJournalInput } from "../keuangan.types";

/**
 * Jalur 2 — Edit Nominal/Akun/Tanggal Transaksi secara atomik sesuai Immutability Trigger 005:
 * Cek guard cicilan (`settled_amount > 0`), jalankan `fn_reverse_journal`, lalu `fn_post_journal`,
 * serta tautkan ulang `fixed_assets.purchase_journal_id` & `acquisition_cost` jika terkait aset.
 */
export async function updateJournalAction(
  tx: Tx,
  ownerId: string,
  targetJournalId: string,
  input: UpdateJournalInput
) {
  const [orig] = await tx<any[]>`
    SELECT id::text AS id, journal_number, to_char(tx_date, 'YYYY-MM-DD') AS tx_date,
           description, source, kind, channel
    FROM jurnal_umum
    WHERE id = ${targetJournalId}::uuid AND owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  if (!orig) {
    throw new Error("Jurnal tidak ditemukan atau tidak dimiliki oleh usaha ini.");
  }
  if (orig.kind === "reversal") {
    throw new Error("Jurnal pembalik (reversal) tidak dapat diedit ulang.");
  }

  const [alreadyRev] = await tx<{ id: string }[]>`
    SELECT id::text AS id FROM jurnal_umum WHERE reverses_journal_id = ${targetJournalId}::uuid LIMIT 1;
  `;
  if (alreadyRev) {
    throw new Error("Jurnal ini sudah dibalik sebelumnya.");
  }

  // Guard Cicilan (007): tolak fail-closed sebelum mutasi apapun
  const settledRows = await tx<{ settled_amount: number }[]>`
    SELECT bp.settled_amount::float8 AS settled_amount
    FROM buku_pembantu bp
    JOIN jurnal_baris jb ON jb.id = bp.journal_line_id
    WHERE jb.journal_id = ${targetJournalId}::uuid
      AND bp.settled_amount > 0;
  `;
  if (settledRows.length > 0) {
    throw new Error(
      "Utang/piutang pada jurnal ini sudah memiliki cicilan/pelunasan (settled_amount > 0). Balikkan jurnal pelunasan terlebih dahulu."
    );
  }

  const { sqlLines, totalAmount } = await resolveAndValidateJournalLines(
    tx,
    ownerId,
    input.lines
  );

  const reason = input.reason?.trim() || "Koreksi nominal/akun transaksi (Jalur 2)";
  const [revRes] = await tx<{ reversal_id: string }[]>`
    SELECT fn_reverse_journal(${ownerId}::uuid, ${targetJournalId}::uuid, ${reason})::text AS reversal_id;
  `;

  const nextHeader = {
    tx_date: input.txDate || orig.tx_date,
    description: input.description?.trim() || orig.description,
    source: input.source || orig.source || "manual",
    source_ref: orig.journal_number || targetJournalId,
    kind: "normal",
    channel: input.channel || orig.channel || "dashboard",
  };

  const [postRes] = await tx<{ journal_id: string }[]>`
    SELECT fn_post_journal(
      ${ownerId}::uuid,
      ${appSql.json(nextHeader as any)},
      ${appSql.json(sqlLines as any)}
    )::text AS journal_id;
  `;

  const newJournalId = postRes.journal_id;

  // Jika jurnal ini adalah perolehan Aset Tetap, perbarui pointer & nilai perolehan di fixed_assets
  const updatedAssets = await tx<{ id: string; asset_code: string }[]>`
    UPDATE fixed_assets
    SET purchase_journal_id = ${newJournalId}::uuid,
        acquisition_cost = ${totalAmount},
        updated_at = now()
    WHERE owner_id = ${ownerId}::uuid
      AND purchase_journal_id = ${targetJournalId}::uuid
      AND residual_value <= ${totalAmount}
    RETURNING id::text AS id, asset_code;
  `;

  const [linkedAssetCheck] = await tx<{ id: string }[]>`
    SELECT id::text AS id FROM fixed_assets
    WHERE owner_id = ${ownerId}::uuid AND purchase_journal_id = ${targetJournalId}::uuid
    LIMIT 1;
  `;
  if (linkedAssetCheck) {
    throw new Error(
      "Harga perolehan baru lebih kecil dari nilai residu aset tetap terkait. Sesuaikan nilai residu terlebih dahulu."
    );
  }

  const [replacementHeader] = await tx<any[]>`
    SELECT id::text AS id, journal_number, to_char(tx_date, 'YYYY-MM-DD') AS tx_date, description
    FROM jurnal_umum
    WHERE id = ${newJournalId}::uuid;
  `;

  await markOutdatedReportArchives(tx, ownerId, replacementHeader?.tx_date);
  enqueueDriveTransactionSync(ownerId, replacementHeader?.tx_date);

  return {
    reversedJournalId: targetJournalId,
    reversalJournalId: revRes.reversal_id,
    replacementJournal: {
      ...replacementHeader,
      total_amount: totalAmount,
    },
    reboundAssets: updatedAssets,
  };
}

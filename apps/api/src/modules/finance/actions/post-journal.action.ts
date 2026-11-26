import { appSql, type Tx } from "../../../db/client";
import { resolveAndValidateJournalLines } from "../helpers/resolve-journal-lines.helper";
import { enqueueDriveTransactionSync } from "../sync/journal-drive-sync.worker";
import { markOutdatedReportArchives } from "../sync/ripple-dirty-queue.worker";
import type { PostJournalInput } from "../keuangan.types";

/**
 * Memposting jurnal baru lewat `fn_post_journal` (Debit == Kredit) serta opsional evidence OCR.
 */
export async function postJournalAction(
  tx: Tx,
  ownerId: string,
  input: PostJournalInput
) {
  if (!input.description?.trim()) {
    throw new Error("Deskripsi transaksi wajib diisi.");
  }

  const { sqlLines, totalAmount } = await resolveAndValidateJournalLines(
    tx,
    ownerId,
    input.lines
  );

  const headerPayload = {
    tx_date: input.txDate || null,
    description: input.description.trim(),
    source: input.source || "manual",
    source_ref: input.sourceRef || null,
    kind: "normal",
    channel: input.channel || "dashboard",
  };

  const [posted] = await tx<{ journal_id: string }[]>`
    SELECT fn_post_journal(
      ${ownerId}::uuid,
      ${appSql.json(headerPayload as any)},
      ${appSql.json(sqlLines as any)}
    )::text AS journal_id;
  `;

  const journalId = posted.journal_id;
  let evidenceRecord: any = null;

  if (input.evidence) {
    const ev = input.evidence;
    const autoMismatch =
      typeof ev.receiptAmount === "number" &&
      Math.abs(ev.receiptAmount - totalAmount) >= 0.01;
    const status = ev.verificationStatus || (autoMismatch ? "mismatch" : "matched");

    const [insertedEv] = await tx<any[]>`
      INSERT INTO transaction_evidences (
        owner_id, journal_id, document_id, evidence_type, channel,
        merchant_name, receipt_no, receipt_date, receipt_amount,
        ocr_confidence, verification_status, notes
      )
      VALUES (
        ${ownerId}::uuid,
        ${journalId}::uuid,
        ${ev.documentId || null}::uuid,
        ${ev.evidenceType},
        ${ev.channel || input.channel || "dashboard"},
        ${ev.merchantName || null},
        ${ev.receiptNo || null},
        ${ev.receiptDate || null}::date,
        ${ev.receiptAmount ?? null},
        ${ev.ocrConfidence ?? null},
        ${status},
        ${ev.notes || null}
      )
      RETURNING id::text AS id, verification_status, receipt_amount::float8 AS receipt_amount;
    `;
    evidenceRecord = insertedEv;
  }

  const [header] = await tx<any[]>`
    SELECT id::text AS id, journal_number, to_char(tx_date, 'YYYY-MM-DD') AS tx_date,
           description, source, kind, channel
    FROM jurnal_umum
    WHERE id = ${journalId}::uuid;
  `;

  await markOutdatedReportArchives(tx, ownerId, header?.tx_date);
  enqueueDriveTransactionSync(ownerId, header?.tx_date);

  const subledgers = await tx<any[]>`
    SELECT bp.id::text AS id, bp.party_id::text AS party_id, bp.amount::float8 AS amount,
           bp.settled_amount::float8 AS settled_amount, bp.status,
           to_char(bp.due_date, 'YYYY-MM-DD') AS due_date
    FROM buku_pembantu bp
    JOIN jurnal_baris jb ON jb.id = bp.journal_line_id
    WHERE jb.journal_id = ${journalId}::uuid;
  `;

  return {
    ...header,
    total_amount: totalAmount,
    subledgers,
    evidence: evidenceRecord,
  };
}

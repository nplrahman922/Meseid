import { appSql, type Tx } from "../../../db/client";
import { enqueueDriveTransactionSync } from "../sync/journal-drive-sync.worker";
import { markOutdatedReportArchives } from "../sync/ripple-dirty-queue.worker";
import type { SettleSubledgerInput } from "../keuangan.types";

/**
 * Mencatat cicilan atau pelunasan penuh (`partially_paid` -> `paid`) atas `buku_pembantu`
 * sekaligus memposting jurnal kas keluar/masuk lewat `fn_post_journal`.
 */
export async function settleSubledgerAction(
  tx: Tx,
  ownerId: string,
  input: SettleSubledgerInput
) {
  const settleAmount = Number(input.amount || 0);
  if (!Number.isFinite(settleAmount) || settleAmount <= 0) {
    throw new Error("Nominal pembayaran cicilan/pelunasan wajib lebih besar dari 0.");
  }

  const [sub] = await tx<any[]>`
    SELECT
      bp.id::text AS id,
      bp.status,
      bp.amount::float8 AS amount,
      bp.settled_amount::float8 AS settled_amount,
      p.id::text AS party_id,
      p.name AS party_name,
      p.type AS party_type,
      jb.account_id::text AS subledger_account_id,
      a.type AS account_type,
      ju.journal_number
    FROM buku_pembantu bp
    JOIN parties p ON p.id = bp.party_id
    JOIN jurnal_baris jb ON jb.id = bp.journal_line_id
    JOIN jurnal_umum ju ON ju.id = jb.journal_id
    JOIN accounts a ON a.id = jb.account_id
    WHERE bp.id = ${input.subledgerId}::uuid
      AND bp.owner_id = ${ownerId}::uuid
    FOR UPDATE OF bp;
  `;

  if (!sub) {
    throw new Error("Entri subledger utang/piutang tidak ditemukan.");
  }
  if (sub.status === "voided" || sub.status === "paid") {
    throw new Error(`Subledger berstatus '${sub.status}' tidak dapat dilunasi lagi.`);
  }

  const outstanding = Number((sub.amount - sub.settled_amount).toFixed(2));
  if (settleAmount > outstanding + 0.001) {
    throw new Error(
      `Nominal bayar (${settleAmount}) melebihi sisa tagihan (${outstanding}).`
    );
  }

  let cashAccountId = input.cashAccountId?.trim() || null;
  if (!cashAccountId) {
    const targetCode = input.cashAccountCode?.trim() || "1101";
    const [cashAcc] = await tx<{ id: string }[]>`
      SELECT id::text AS id FROM accounts
      WHERE owner_id = ${ownerId}::uuid
        AND (code = ${targetCode} OR is_cash = true)
        AND active = true
      ORDER BY (code = ${targetCode}) DESC, code ASC
      LIMIT 1;
    `;
    cashAccountId = cashAcc?.id ?? null;
  }
  if (!cashAccountId) {
    throw new Error("Akun kas/bank untuk pelunasan tidak ditemukan.");
  }

  const isPayable = sub.party_type === "supplier" || sub.account_type === "liability";
  const memoText =
    input.notes?.trim() ||
    `${isPayable ? "Pembayaran utang" : "Penerimaan piutang"} ${sub.party_name} (${sub.journal_number || sub.id.slice(0, 8)})`;

  // Jangan kirim party_id agar fn_post_journal tidak membuat baris buku_pembantu baru
  const lines = isPayable
    ? [
        { account_id: sub.subledger_account_id, debit: settleAmount, credit: 0, memo: memoText },
        { account_id: cashAccountId, debit: 0, credit: settleAmount, memo: memoText },
      ]
    : [
        { account_id: cashAccountId, debit: settleAmount, credit: 0, memo: memoText },
        { account_id: sub.subledger_account_id, debit: 0, credit: settleAmount, memo: memoText },
      ];

  const header = {
    tx_date: input.txDate || null,
    description: memoText,
    source: "manual",
    source_ref: sub.journal_number || sub.id,
    kind: "normal",
    channel: input.channel || "dashboard",
  };

  const [posted] = await tx<{ journal_id: string }[]>`
    SELECT fn_post_journal(
      ${ownerId}::uuid,
      ${appSql.json(header as any)},
      ${appSql.json(lines as any)}
    )::text AS journal_id;
  `;

  const nextSettled = Number(Math.min(sub.amount, sub.settled_amount + settleAmount).toFixed(2));
  const nextStatus = Math.abs(nextSettled - sub.amount) < 0.01 ? "paid" : "partially_paid";

  const [updated] = await tx<any[]>`
    UPDATE buku_pembantu
    SET settled_amount = ${nextSettled},
        status = ${nextStatus},
        updated_at = now()
    WHERE id = ${sub.id}::uuid AND owner_id = ${ownerId}::uuid
    RETURNING id::text AS id, amount::float8 AS amount, settled_amount::float8 AS settled_amount,
              (amount - settled_amount)::float8 AS outstanding_amount, status,
              to_char(due_date, 'YYYY-MM-DD') AS due_date;
  `;

  const [jRow] = await tx<{ journal_number: string }[]>`
    SELECT journal_number FROM jurnal_umum WHERE id = ${posted.journal_id}::uuid;
  `;

  await markOutdatedReportArchives(tx, ownerId, input.txDate || undefined);
  enqueueDriveTransactionSync(ownerId, input.txDate || undefined);

  return {
    mode: "settled",
    subledger: updated,
    settlementJournalId: posted.journal_id,
    settlementJournalNumber: jRow?.journal_number || null,
  };
}

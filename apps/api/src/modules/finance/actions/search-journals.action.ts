import type { Tx } from "../../../db/client";
import { buildDisambiguationList } from "../helpers/finance-disambiguation.helper";

export interface SearchJournalsFilter {
  q?: string;
  from?: string;
  to?: string;
  kind?: "normal" | "reversal";
  accountCode?: string;
  limit?: number;
  offset?: number;
}

/**
 * Mencari & membaca entri jurnal beserta baris akun, subledger, bukti, & daftar disambiguasi bernomor.
 */
export async function searchJournalsAction(
  tx: Tx,
  ownerId: string,
  filter: SearchJournalsFilter = {}
) {
  const limit = Math.min(Math.max(filter.limit ?? 25, 1), 100);
  const offset = Math.max(filter.offset ?? 0, 0);
  const pattern = filter.q?.trim() ? `%${filter.q.trim()}%` : null;

  const headers = await tx<any[]>`
    SELECT
      ju.id::text AS id,
      ju.journal_number,
      to_char(ju.tx_date, 'YYYY-MM-DD') AS tx_date,
      ju.description,
      ju.source,
      ju.source_ref,
      ju.kind,
      ju.channel,
      ju.reverses_journal_id::text AS reverses_journal_id,
      COALESCE((SELECT SUM(jb2.debit) FROM jurnal_baris jb2 WHERE jb2.journal_id = ju.id), 0)::float8 AS total_amount,
      EXISTS (SELECT 1 FROM jurnal_umum rev WHERE rev.reverses_journal_id = ju.id) AS is_reversed,
      te.id::text AS evidence_id,
      COALESCE(te.verification_status, 'missing_receipt') AS evidence_status,
      ju.created_at
    FROM jurnal_umum ju
    LEFT JOIN LATERAL (
      SELECT id, verification_status
      FROM transaction_evidences
      WHERE journal_id = ju.id
      ORDER BY created_at DESC
      LIMIT 1
    ) te ON true
    WHERE ju.owner_id = ${ownerId}::uuid
      AND (${filter.from ?? null}::date IS NULL OR ju.tx_date >= ${filter.from ?? null}::date)
      AND (${filter.to ?? null}::date IS NULL OR ju.tx_date <= ${filter.to ?? null}::date)
      AND (${filter.kind ?? null}::text IS NULL OR ju.kind = ${filter.kind ?? null})
      AND (
        ${filter.accountCode ?? null}::text IS NULL
        OR EXISTS (
          SELECT 1
          FROM jurnal_baris jbf
          JOIN accounts af ON af.id = jbf.account_id
          WHERE jbf.journal_id = ju.id AND af.code = ${filter.accountCode ?? null}
        )
      )
      AND (
        ${pattern}::text IS NULL
        OR ju.journal_number ILIKE ${pattern}
        OR ju.description ILIKE ${pattern}
        OR EXISTS (
          SELECT 1
          FROM jurnal_baris jbp
          JOIN buku_pembantu bp ON bp.journal_line_id = jbp.id
          JOIN parties p ON p.id = bp.party_id
          WHERE jbp.journal_id = ju.id AND p.name ILIKE ${pattern}
        )
      )
    ORDER BY ju.tx_date DESC, ju.created_at DESC
    LIMIT ${limit} OFFSET ${offset};
  `;

  if (headers.length === 0) {
    return { items: [], disambiguation: buildDisambiguationList([]) };
  }

  const journalIds = headers.map((h) => h.id);
  const lines = await tx<any[]>`
    SELECT
      jb.id::text AS id,
      jb.journal_id::text AS journal_id,
      jb.account_id::text AS account_id,
      a.code AS account_code,
      a.name AS account_name,
      a.is_cash,
      jb.debit::float8 AS debit,
      jb.credit::float8 AS credit,
      jb.memo,
      bp.id::text AS subledger_id,
      p.id::text AS party_id,
      p.name AS party_name,
      p.type AS party_type,
      bp.status AS subledger_status,
      bp.settled_amount::float8 AS settled_amount
    FROM jurnal_baris jb
    JOIN accounts a ON a.id = jb.account_id
    LEFT JOIN buku_pembantu bp ON bp.journal_line_id = jb.id
    LEFT JOIN parties p ON p.id = bp.party_id
    WHERE jb.journal_id = ANY(${journalIds}::uuid[])
    ORDER BY jb.debit DESC, a.code ASC;
  `;

  const linesByJournal = new Map<string, any[]>();
  for (const ln of lines) {
    const arr = linesByJournal.get(ln.journal_id) || [];
    arr.push(ln);
    linesByJournal.set(ln.journal_id, arr);
  }

  const items = headers.map((h) => {
    const jLines = linesByJournal.get(h.id) || [];
    const subStatus = jLines.find((l) => l.subledger_status)?.subledger_status;
    return {
      ...h,
      effective_status: h.is_reversed ? "reversed" : subStatus || "posted",
      lines: jLines,
    };
  });

  const disambiguation = filter.q?.trim()
    ? buildDisambiguationList(
        items.map((item) => ({
          entityType: "journal",
          entityId: item.id,
          refCode: item.journal_number || item.id.slice(0, 8),
          txDate: item.tx_date,
          label: item.description,
          amount: item.total_amount,
          status: item.effective_status,
        }))
      )
    : buildDisambiguationList([]);

  return { items, disambiguation };
}

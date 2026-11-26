import type { Tx } from "../../../db/client";
import { buildDisambiguationList } from "../helpers/finance-disambiguation.helper";

export interface ListSubledgerFilter {
  partyType?: "customer" | "supplier";
  status?: string;
  q?: string;
}

/**
 * Mengambil daftar Utang/Piutang (`buku_pembantu` + `subledger_aging`) beserta kandidat disambiguasi bernomor.
 */
export async function listSubledgerAction(
  tx: Tx,
  ownerId: string,
  filter: ListSubledgerFilter = {}
) {
  const pattern = filter.q?.trim() ? `%${filter.q.trim()}%` : null;

  const rows = await tx<any[]>`
    SELECT
      bp.id::text AS subledger_id,
      p.id::text AS party_id,
      p.name AS party_name,
      p.type AS party_type,
      CASE WHEN p.type = 'supplier' THEN 'payable' ELSE 'receivable' END AS direction,
      ju.id::text AS journal_id,
      ju.journal_number,
      to_char(ju.tx_date, 'YYYY-MM-DD') AS tx_date,
      ju.description,
      a.id::text AS account_id,
      a.code AS account_code,
      a.name AS account_name,
      to_char(bp.due_date, 'YYYY-MM-DD') AS due_date,
      bp.amount::float8 AS amount,
      bp.settled_amount::float8 AS settled_amount,
      (bp.amount - bp.settled_amount)::float8 AS outstanding_amount,
      bp.status,
      CASE
        WHEN bp.due_date IS NULL OR bp.due_date >= CURRENT_DATE THEN 'current'
        WHEN CURRENT_DATE - bp.due_date BETWEEN 1 AND 30 THEN '1-30 days'
        WHEN CURRENT_DATE - bp.due_date BETWEEN 31 AND 60 THEN '31-60 days'
        ELSE '60+ days'
      END AS aging_bucket
    FROM buku_pembantu bp
    JOIN parties p ON p.id = bp.party_id
    JOIN jurnal_baris jb ON jb.id = bp.journal_line_id
    JOIN jurnal_umum ju ON ju.id = jb.journal_id
    JOIN accounts a ON a.id = jb.account_id
    WHERE bp.owner_id = ${ownerId}::uuid
      AND (${filter.partyType ?? null}::text IS NULL OR p.type = ${filter.partyType ?? null})
      AND (${filter.status ?? null}::text IS NULL OR bp.status = ${filter.status ?? null})
      AND (
        ${pattern}::text IS NULL
        OR p.name ILIKE ${pattern}
        OR ju.journal_number ILIKE ${pattern}
        OR ju.description ILIKE ${pattern}
      )
    ORDER BY bp.due_date ASC NULLS LAST, ju.tx_date DESC;
  `;

  const disambiguation = filter.q?.trim()
    ? buildDisambiguationList(
        rows.map((r) => ({
          entityType: "subledger",
          entityId: r.subledger_id,
          refCode: r.journal_number || r.subledger_id.slice(0, 8),
          txDate: r.tx_date,
          label: `${r.party_name} — ${r.description}`,
          amount: r.outstanding_amount,
          status: r.status,
        }))
      )
    : buildDisambiguationList([]);

  return { items: rows, disambiguation };
}

import type { Tx } from "../../../db/client";

export interface ListDocumentsFilter {
  kind?: "laporan" | "struk" | "lainnya" | "invoice" | "quotation" | "receipt" | "inbound";
  syncStatus?: "current" | "outdated";
  from?: string;
  to?: string;
  q?: string;
  limit?: number;
}

/**
 * Mengambil daftar arsip dokumen milik Owner (`documents` + riwayat `document_versions`) terfilter RLS.
 */
export async function listDocumentsAction(
  tx: Tx,
  ownerId: string,
  filter: ListDocumentsFilter = {}
) {
  const limit = Math.min(Math.max(filter.limit ?? 30, 1), 100);
  const pattern = filter.q?.trim() ? `%${filter.q.trim()}%` : null;

  const docs = await tx<any[]>`
    SELECT
      d.id::text AS id,
      d.kind,
      d.title,
      d.drive_file_id,
      d.mime,
      to_char(d.period_start, 'YYYY-MM-DD') AS period_start,
      to_char(d.period_end, 'YYYY-MM-DD') AS period_end,
      d.period_granularity,
      d.report_scope,
      d.template_key,
      d.snapshot_json,
      d.sync_status,
      d.created_at,
      d.updated_at
    FROM documents d
    WHERE d.owner_id = ${ownerId}::uuid
      AND (${filter.kind ?? null}::text IS NULL OR d.kind = ${filter.kind ?? null})
      AND (${filter.syncStatus ?? null}::text IS NULL OR d.sync_status = ${filter.syncStatus ?? null})
      AND (${filter.from ?? null}::date IS NULL OR d.period_end >= ${filter.from ?? null}::date)
      AND (${filter.to ?? null}::date IS NULL OR d.period_start <= ${filter.to ?? null}::date)
      AND (${pattern}::text IS NULL OR d.title ILIKE ${pattern})
    ORDER BY d.updated_at DESC, d.created_at DESC
    LIMIT ${limit};
  `;

  if (docs.length === 0) return [];

  const docIds = docs.map((d) => d.id);
  const versions = await tx<any[]>`
    SELECT
      id::text AS id,
      document_id::text AS document_id,
      version_no,
      drive_revision_id,
      checksum,
      file_name,
      mime,
      byte_size,
      snapshot_json,
      diff_summary,
      change_note,
      created_at
    FROM document_versions
    WHERE document_id = ANY(${docIds}::uuid[])
    ORDER BY version_no DESC;
  `;

  const byDoc = new Map<string, any[]>();
  for (const v of versions) {
    const arr = byDoc.get(v.document_id) || [];
    arr.push(v);
    byDoc.set(v.document_id, arr);
  }

  return docs.map((d) => {
    const vList = byDoc.get(d.id) || [];
    const latest = vList[0] || null;
    return {
      ...d,
      latest_version_no: latest?.version_no ?? 1,
      versions: vList,
    };
  });
}

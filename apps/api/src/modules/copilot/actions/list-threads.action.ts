import type { Tx } from "../../../db/client";
import type { CopilotThreadSummary } from "../copilot.types";

/**
 * Mengambil daftar riwayat thread Copilot milik owner (urut terbaru).
 */
export async function listCopilotThreadsAction(
  tx: Tx,
  ownerId: string,
  search?: string
): Promise<CopilotThreadSummary[]> {
  const q = search?.trim();
  const rows = q
    ? await tx<any[]>`
        SELECT id, title, active_tab_hint, last_domains, created_at, updated_at
        FROM copilot_threads
        WHERE owner_id = ${ownerId}::uuid
          AND title ILIKE ${`%${q}%`}
        ORDER BY updated_at DESC
        LIMIT 50;
      `
    : await tx<any[]>`
        SELECT id, title, active_tab_hint, last_domains, created_at, updated_at
        FROM copilot_threads
        WHERE owner_id = ${ownerId}::uuid
        ORDER BY updated_at DESC
        LIMIT 50;
      `;

  return rows.map((row) => ({
    id: String(row.id),
    title: String(row.title),
    activeTabHint: row.active_tab_hint ? String(row.active_tab_hint) : null,
    lastDomains: Array.isArray(row.last_domains) ? row.last_domains.map(String) : [],
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }));
}

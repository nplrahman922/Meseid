import type { Tx } from "../../../db/client";
import type { CopilotThreadSummary } from "../copilot.types";

/**
 * Membuat thread obrolan Copilot baru terikat pada owner_id & user_id yang sedang login.
 */
export async function createCopilotThreadAction(
  tx: Tx,
  ownerId: string,
  userId: string,
  options?: { title?: string; activeTabHint?: string | null }
): Promise<CopilotThreadSummary> {
  const cleanTitle = (options?.title || "Obrolan Baru").trim().slice(0, 120) || "Obrolan Baru";
  const tabHint = options?.activeTabHint ? String(options.activeTabHint).trim().slice(0, 64) : null;

  const [row] = await tx<any[]>`
    INSERT INTO copilot_threads (owner_id, user_id, title, active_tab_hint)
    VALUES (${ownerId}::uuid, ${userId}::uuid, ${cleanTitle}, ${tabHint})
    RETURNING id, title, active_tab_hint, last_domains, created_at, updated_at;
  `;

  return {
    id: String(row.id),
    title: String(row.title),
    activeTabHint: row.active_tab_hint ? String(row.active_tab_hint) : null,
    lastDomains: Array.isArray(row.last_domains) ? row.last_domains.map(String) : [],
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

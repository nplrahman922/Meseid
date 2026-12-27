import type { Tx } from "../../../../db/client";
import {
  mapFollowupLeadRow,
  type FollowupLeadStatus,
  type ProactiveFollowupLeadRecord,
} from "../followup.types";

export interface ListFollowupLeadsFilter {
  status?: FollowupLeadStatus | "all";
  search?: string;
  limit?: number;
}

export async function listFollowupLeadsAction(
  tx: Tx,
  ownerId: string,
  filter?: ListFollowupLeadsFilter
): Promise<ProactiveFollowupLeadRecord[]> {
  const limit = Math.min(100, Math.max(1, Number(filter?.limit ?? 50)));
  const status = filter?.status && filter.status !== "all" ? filter.status : null;
  const searchPattern = filter?.search?.trim() ? `%${filter.search.trim()}%` : null;

  const rows = await tx<any[]>`
    SELECT *
    FROM proactive_followup_leads
    WHERE owner_id = ${ownerId}::uuid
      AND (${status}::text IS NULL OR status = ${status})
      AND (
        ${searchPattern}::text IS NULL
        OR short_code ILIKE ${searchPattern}
        OR COALESCE(customer_name, '') ILIKE ${searchPattern}
        OR COALESCE(customer_phone_masked, '') ILIKE ${searchPattern}
        OR ai_summary ILIKE ${searchPattern}
      )
    ORDER BY
      CASE status
        WHEN 'pending_approval' THEN 1
        WHEN 'scheduled' THEN 2
        WHEN 'sending' THEN 3
        WHEN 'sent' THEN 4
        ELSE 5
      END,
      COALESCE(scheduled_send_at, created_at) ASC
    LIMIT ${limit};
  `;

  return rows.map(mapFollowupLeadRow);
}

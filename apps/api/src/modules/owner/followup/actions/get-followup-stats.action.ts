import type { Tx } from "../../../../db/client";
import type { ProactiveFollowupStats } from "../followup.types";
import { getFollowupConfigAction } from "./get-followup-config.action";

export async function getFollowupStatsAction(
  tx: Tx,
  ownerId: string
): Promise<ProactiveFollowupStats> {
  const config = await getFollowupConfigAction(tx, ownerId);

  const [agg] = await tx<any[]>`
    SELECT
      COUNT(*) FILTER (WHERE status = 'pending_approval')::int AS pending_approval,
      COUNT(*) FILTER (WHERE status IN ('scheduled', 'sending'))::int AS scheduled,
      COUNT(*) FILTER (
        WHERE status IN ('sent', 'converted')
          AND sent_at >= date_trunc('month', now())
      )::int AS sent_this_month,
      COUNT(*) FILTER (
        WHERE status IN ('sent', 'converted')
          AND sent_at >= date_trunc('day', now())
      )::int AS sent_today,
      COUNT(*) FILTER (WHERE status = 'converted')::int AS converted_count,
      COUNT(*) FILTER (WHERE status IN ('sent', 'converted', 'cancelled_replied'))::int AS total_engaged
    FROM proactive_followup_leads
    WHERE owner_id = ${ownerId}::uuid;
  `;

  const convertedCount = Number(agg?.converted_count ?? 0);
  const totalEngaged = Number(agg?.total_engaged ?? 0);
  const conversionRatePct =
    totalEngaged > 0 ? Math.round((convertedCount / totalEngaged) * 100) : 0;

  return {
    pendingApproval: Number(agg?.pending_approval ?? 0),
    scheduled: Number(agg?.scheduled ?? 0),
    sentThisMonth: Number(agg?.sent_this_month ?? 0),
    sentToday: Number(agg?.sent_today ?? 0),
    dailySendLimit: config.daily_send_limit,
    convertedCount,
    conversionRatePct,
  };
}

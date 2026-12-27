import type { Tx } from "../../../../db/client";
import { publishOwnerRealtimeEvent } from "../../../realtime";
import {
  mapFollowupLeadRow,
  type FollowupDecisionSource,
  type ProactiveFollowupLeadRecord,
} from "../followup.types";
import { recordFollowupEventAction } from "./record-followup-event.action";

export async function dismissFollowupLeadAction(
  tx: Tx,
  ownerId: string,
  leadId: string,
  decisionSource: FollowupDecisionSource,
  reason?: string | null
): Promise<ProactiveFollowupLeadRecord> {
  const [updated] = await tx<any[]>`
    UPDATE proactive_followup_leads
    SET status = 'dismissed',
        scheduled_send_at = NULL,
        owner_decision_source = ${decisionSource},
        error_message = NULL,
        updated_at = now()
    WHERE id = ${leadId}::uuid
      AND owner_id = ${ownerId}::uuid
    RETURNING *;
  `;

  if (!updated) {
    throw new Error("Data prospek follow-up tidak ditemukan.");
  }

  await recordFollowupEventAction(tx, {
    ownerId,
    leadId,
    eventType: "dismissed",
    actorSource: decisionSource,
    detail: reason ? { reason } : {},
  });

  publishOwnerRealtimeEvent(ownerId, ["followup", "beranda"], "followup_dismissed", {
    immediate: true,
  });

  return mapFollowupLeadRow(updated);
}

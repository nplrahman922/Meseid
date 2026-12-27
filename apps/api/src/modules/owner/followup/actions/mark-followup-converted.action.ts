import type { Tx } from "../../../../db/client";
import { publishOwnerRealtimeEvent } from "../../../realtime";
import {
  mapFollowupLeadRow,
  type FollowupDecisionSource,
  type ProactiveFollowupLeadRecord,
} from "../followup.types";
import { recordFollowupEventAction } from "./record-followup-event.action";

export async function markFollowupConvertedAction(
  tx: Tx,
  ownerId: string,
  leadId: string,
  decisionSource: FollowupDecisionSource
): Promise<ProactiveFollowupLeadRecord> {
  const [updated] = await tx<any[]>`
    UPDATE proactive_followup_leads
    SET status = 'converted',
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
    eventType: "converted",
    actorSource: decisionSource,
  });

  publishOwnerRealtimeEvent(ownerId, ["followup", "beranda"], "followup_converted", {
    immediate: true,
  });

  return mapFollowupLeadRow(updated);
}

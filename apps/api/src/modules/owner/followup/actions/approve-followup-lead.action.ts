import type { Tx } from "../../../../db/client";
import { publishOwnerRealtimeEvent } from "../../../realtime";
import { computeFollowupScheduledAt } from "../followup-schedule.helper";
import {
  mapFollowupLeadRow,
  type FollowupDecisionSource,
  type FollowupInterval,
  type ProactiveFollowupLeadRecord,
} from "../followup.types";
import { getFollowupConfigAction } from "./get-followup-config.action";
import { recordFollowupEventAction } from "./record-followup-event.action";

export interface ApproveFollowupLeadInput {
  leadId: string;
  interval: FollowupInterval;
  draftMessage?: string | null;
  decisionSource: FollowupDecisionSource;
}

export async function approveFollowupLeadAction(
  tx: Tx,
  ownerId: string,
  input: ApproveFollowupLeadInput
): Promise<ProactiveFollowupLeadRecord> {
  const [existing] = await tx<any[]>`
    SELECT *
    FROM proactive_followup_leads
    WHERE id = ${input.leadId}::uuid
      AND owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  if (!existing) {
    throw new Error("Data prospek follow-up tidak ditemukan.");
  }

  if (
    existing.status !== "pending_approval" &&
    existing.status !== "scheduled" &&
    existing.status !== "sent" &&
    existing.status !== "failed"
  ) {
    throw new Error(
      `Prospek ${existing.short_code} berstatus '${existing.status}' sehingga tidak dapat dijadwalkan ulang.`
    );
  }

  const [ownerMeta] = await tx<{ timezone: string; business_hours: unknown }[]>`
    SELECT o.timezone, bc.business_hours
    FROM owners o
    LEFT JOIN bot_configs bc ON bc.owner_id = o.id
    WHERE o.id = ${ownerId}::uuid
    LIMIT 1;
  `;

  const config = await getFollowupConfigAction(tx, ownerId);
  const scheduledSendAt = computeFollowupScheduledAt({
    interval: input.interval,
    timeZone: ownerMeta?.timezone || "Asia/Jakarta",
    businessHours: ownerMeta?.business_hours,
    respectOperatingHours: config.respect_operating_hours,
  });

  const cleanDraft = input.draftMessage?.trim();
  const finalMsg = cleanDraft && cleanDraft.length > 0 ? cleanDraft : String(existing.draft_message);
  const isRescheduleAfterSent = existing.status === "sent";
  const nextRound = isRescheduleAfterSent ? Number(existing.followup_round ?? 1) + 1 : Number(existing.followup_round ?? 1);

  const [updated] = await tx<any[]>`
    UPDATE proactive_followup_leads
    SET status = 'scheduled',
        selected_interval = ${input.interval},
        final_message = ${finalMsg},
        draft_message = ${finalMsg},
        scheduled_send_at = ${scheduledSendAt.toISOString()}::timestamptz,
        followup_round = ${nextRound},
        owner_decision_source = ${input.decisionSource},
        error_message = NULL,
        updated_at = now()
    WHERE id = ${input.leadId}::uuid
      AND owner_id = ${ownerId}::uuid
    RETURNING *;
  `;

  if (cleanDraft && cleanDraft !== String(existing.draft_message)) {
    await recordFollowupEventAction(tx, {
      ownerId,
      leadId: input.leadId,
      eventType: "draft_edited",
      actorSource: input.decisionSource,
      detail: { length: cleanDraft.length },
    });
  }

  await recordFollowupEventAction(tx, {
    ownerId,
    leadId: input.leadId,
    eventType: "approved",
    actorSource: input.decisionSource,
    detail: {
      interval: input.interval,
      scheduledSendAt: scheduledSendAt.toISOString(),
      round: nextRound,
    },
  });

  publishOwnerRealtimeEvent(ownerId, ["followup", "beranda"], "followup_approved", {
    immediate: true,
  });

  return mapFollowupLeadRow(updated);
}

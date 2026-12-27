import type { Tx } from "../../../../db/client";

export type FollowupEventType =
  | "detected"
  | "owner_notified"
  | "approved"
  | "draft_edited"
  | "sent"
  | "cancelled_replied"
  | "converted"
  | "dismissed"
  | "failed";

export async function recordFollowupEventAction(
  tx: Tx,
  params: {
    ownerId: string;
    leadId: string;
    eventType: FollowupEventType;
    actorSource: string;
    detail?: Record<string, any>;
  }
): Promise<void> {
  await tx`
    INSERT INTO proactive_followup_events (
      owner_id, lead_id, event_type, actor_source, detail_json
    )
    VALUES (
      ${params.ownerId}::uuid,
      ${params.leadId}::uuid,
      ${params.eventType},
      ${params.actorSource},
      ${JSON.stringify(params.detail || {})}::jsonb
    );
  `;
}

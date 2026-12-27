import { withSystemContext } from "../../../../db/client";
import { publishOwnerRealtimeEvent } from "../../../realtime";
import { recordFollowupEventAction } from "./record-followup-event.action";

/**
 * Otomatis membatalkan antrean follow-up yang masih menunggu (`pending_approval` atau `scheduled`)
 * apabila pelanggan ternyata sudah membalas duluan agar bot tidak mengirim pengingat yang basi.
 */
export async function cancelPendingFollowupsOnCustomerReplyAction(params: {
  ownerId: string;
  channel: "whatsapp" | "telegram";
  customerSenderId: string;
}): Promise<number> {
  try {
    return await withSystemContext(async (tx) => {
      const cancelled = await tx<{ id: string }[]>`
        UPDATE proactive_followup_leads
        SET status = 'cancelled_replied',
            scheduled_send_at = NULL,
            updated_at = now()
        WHERE owner_id = ${params.ownerId}::uuid
          AND channel = ${params.channel}
          AND customer_sender_id = ${params.customerSenderId}
          AND status IN ('pending_approval', 'scheduled')
        RETURNING id;
      `;

      for (const row of cancelled) {
        await recordFollowupEventAction(tx, {
          ownerId: params.ownerId,
          leadId: String(row.id),
          eventType: "cancelled_replied",
          actorSource: "customer_reply",
        });
      }

      if (cancelled.length > 0) {
        publishOwnerRealtimeEvent(
          params.ownerId,
          ["followup", "beranda"],
          "followup_cancelled_replied"
        );
      }

      return cancelled.length;
    });
  } catch {
    return 0;
  }
}

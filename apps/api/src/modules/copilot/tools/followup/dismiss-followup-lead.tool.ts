import { dismissFollowupLeadAction } from "../../../owner/followup/actions/dismiss-followup-lead.action";
import type { CopilotToolDefinition } from "../tool.types";

export const dismissFollowupLeadTool: CopilotToolDefinition = {
  name: "followup_dismiss_lead",
  tier: "write",
  targetDomain: "followup",
  traceLabel: "Menyiapkan pengabaian prospek follow-up",
  description:
    "Menolak atau mengabaikan prospek follow-up tertentu berdasarkan UUID atau kode singkat (mis. FU-104A) agar tidak dikirim pesan pengingat.",
  parameters: {
    type: "object",
    required: ["leadRef"],
    properties: {
      leadRef: { type: "string", description: "UUID prospek atau kode singkat seperti FU-104A." },
      reason: { type: "string", description: "Alasan singkat (opsional)." },
    },
  },
  async stageMutation(ctx, args) {
    const ref = String(args.leadRef || "").trim();
    const isUuid = /^[0-9a-f-]{36}$/i.test(ref);
    const [lead] = isUuid
      ? await ctx.tx<any[]>`
          SELECT * FROM proactive_followup_leads
          WHERE owner_id = ${ctx.ownerId}::uuid AND id = ${ref}::uuid LIMIT 1;
        `
      : await ctx.tx<any[]>`
          SELECT * FROM proactive_followup_leads
          WHERE owner_id = ${ctx.ownerId}::uuid AND UPPER(short_code) = ${ref.replace(/^#/, "").toUpperCase()} LIMIT 1;
        `;

    if (!lead) throw new Error(`Prospek '${ref}' tidak ditemukan.`);

    return {
      targetDomain: "followup",
      operationKind: "update",
      summaryTitle: `Abaikan Prospek ${lead.customer_name || lead.short_code}`,
      diffPreview: {
        domainLabel: "Prospek & Follow-Up",
        operationLabel: "Abaikan Prospek",
        changes: [
          {
            fieldLabel: "Status Prospek",
            before: String(lead.status),
            after: "dismissed (Diabaikan)",
          },
        ],
      },
      sanitizedArgs: {
        leadId: String(lead.id),
        reason: typeof args.reason === "string" ? args.reason.trim() : null,
      },
      beforeSnapshot: {
        leadId: String(lead.id),
        status: lead.status,
        scheduledSendAt: lead.scheduled_send_at,
      },
    };
  },
  async applyMutation(ctx, args) {
    const updated = await dismissFollowupLeadAction(
      ctx.tx,
      ctx.ownerId,
      String(args.leadId),
      "studio",
      args.reason
    );
    return {
      afterSnapshot: { leadId: updated.id, status: updated.status },
      detailMessage: `Prospek ${updated.shortCode} telah diabaikan.`,
    };
  },
  async revertMutation(ctx, beforeSnapshot) {
    if (beforeSnapshot?.leadId) {
      await ctx.tx`
        UPDATE proactive_followup_leads
        SET status = ${beforeSnapshot.status || "pending_approval"},
            scheduled_send_at = ${beforeSnapshot.scheduledSendAt ?? null},
            updated_at = now()
        WHERE id = ${beforeSnapshot.leadId}::uuid
          AND owner_id = ${ctx.ownerId}::uuid;
      `;
    }
    return { detailMessage: "Status prospek dikembalikan seperti semula." };
  },
};

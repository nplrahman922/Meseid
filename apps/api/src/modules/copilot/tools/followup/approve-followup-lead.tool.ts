import { approveFollowupLeadAction } from "../../../owner/followup/actions/approve-followup-lead.action";
import {
  FOLLOWUP_INTERVAL_LABELS,
  type FollowupInterval,
} from "../../../owner/followup/followup.types";
import type { CopilotToolDefinition } from "../tool.types";

export const approveFollowupLeadTool: CopilotToolDefinition = {
  name: "followup_approve_lead",
  tier: "write",
  targetDomain: "followup",
  traceLabel: "Menyiapkan persetujuan jadwal follow-up prospek",
  description:
    "Menyetujui dan menjadwalkan pengiriman pesan follow-up ke prospek tertentu berdasarkan leadId atau shortCode (mis. FU-104A) dengan pilihan jadwal manual: 3_days, 1_week, 1_month, atau now.",
  parameters: {
    type: "object",
    required: ["leadRef", "interval"],
    properties: {
      leadRef: {
        type: "string",
        description: "UUID prospek atau kode singkat seperti FU-104A.",
      },
      interval: {
        type: "string",
        enum: ["3_days", "1_week", "1_month", "now"],
        description: "Pilihan jadwal kirim follow-up.",
      },
      draftMessage: {
        type: "string",
        description: "Opsional: teks pesan follow-up baru jika ingin mengedit draf AI.",
      },
    },
  },
  async stageMutation(ctx, args) {
    const ref = String(args.leadRef || "").trim();
    const interval = String(args.interval || "3_days") as FollowupInterval;
    if (!ref) throw new Error("ID atau kode prospek wajib diisi.");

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

    const nextDraft =
      typeof args.draftMessage === "string" && args.draftMessage.trim()
        ? args.draftMessage.trim()
        : String(lead.draft_message);

    return {
      targetDomain: "followup",
      operationKind: "update",
      summaryTitle: `Jadwalkan Follow-Up ${lead.customer_name || lead.short_code} (${FOLLOWUP_INTERVAL_LABELS[interval]})`,
      diffPreview: {
        domainLabel: "Prospek & Follow-Up",
        operationLabel: "Setujui Pengiriman Proaktif",
        riskLevel: "sensitive",
        riskNotice:
          "Pengiriman Pesan Proaktif Pelanggan: Pastikan isi draf dan pilihan jeda jadwal sudah sesuai sebelum mengirim ke pelanggan.",
        changes: [
          {
            fieldLabel: "Prospek",
            after: `${lead.customer_name || "Pelanggan"} (${lead.short_code})`,
          },
          {
            fieldLabel: "Jadwal Follow-Up",
            before: lead.selected_interval
              ? FOLLOWUP_INTERVAL_LABELS[lead.selected_interval as FollowupInterval]
              : "Menunggu izin",
            after: FOLLOWUP_INTERVAL_LABELS[interval],
          },
          {
            fieldLabel: "Isi Pesan",
            before: nextDraft !== lead.draft_message ? String(lead.draft_message) : null,
            after: nextDraft,
          },
        ],
      },
      sanitizedArgs: {
        leadId: String(lead.id),
        interval,
        draftMessage: nextDraft,
      },
      beforeSnapshot: {
        leadId: String(lead.id),
        status: lead.status,
        selectedInterval: lead.selected_interval,
        draftMessage: lead.draft_message,
        scheduledSendAt: lead.scheduled_send_at,
      },
    };
  },
  async applyMutation(ctx, args) {
    const updated = await approveFollowupLeadAction(ctx.tx, ctx.ownerId, {
      leadId: String(args.leadId),
      interval: args.interval as FollowupInterval,
      draftMessage: args.draftMessage,
      decisionSource: "studio",
    });
    return {
      afterSnapshot: { leadId: updated.id, status: updated.status },
      detailMessage: `Prospek ${updated.shortCode} berhasil dijadwalkan (${FOLLOWUP_INTERVAL_LABELS[args.interval as FollowupInterval]}).`,
    };
  },
  async revertMutation(ctx, beforeSnapshot) {
    if (beforeSnapshot?.leadId) {
      await ctx.tx`
        UPDATE proactive_followup_leads
        SET status = ${beforeSnapshot.status || "pending_approval"},
            selected_interval = ${beforeSnapshot.selectedInterval ?? null},
            draft_message = ${beforeSnapshot.draftMessage || ""},
            scheduled_send_at = ${beforeSnapshot.scheduledSendAt ?? null},
            updated_at = now()
        WHERE id = ${beforeSnapshot.leadId}::uuid
          AND owner_id = ${ctx.ownerId}::uuid;
      `;
    }
    return { detailMessage: "Persetujuan jadwal follow-up berhasil diurungkan." };
  },
};

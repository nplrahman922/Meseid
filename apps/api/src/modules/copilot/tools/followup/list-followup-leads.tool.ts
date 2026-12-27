import { listFollowupLeadsAction } from "../../../owner/followup/actions/list-followup-leads.action";
import { getFollowupStatsAction } from "../../../owner/followup/actions/get-followup-stats.action";
import type { FollowupLeadStatus } from "../../../owner/followup/followup.types";
import type { CopilotToolDefinition } from "../tool.types";

export const listFollowupLeadsTool: CopilotToolDefinition = {
  name: "followup_list_leads",
  tier: "read",
  targetDomain: "followup",
  traceLabel: "Membaca daftar prospek & antrean follow-up",
  description:
    "Melihat daftar prospek pelanggan potensial yang berhenti di tengah jalan beserta statusnya (pending_approval, scheduled, sent, converted, dismissed) dan statistik KPI.",
  parameters: {
    type: "object",
    properties: {
      status: {
        type: "string",
        enum: [
          "all",
          "pending_approval",
          "scheduled",
          "sent",
          "cancelled_replied",
          "dismissed",
          "converted",
          "failed",
        ],
        description: "Filter status prospek (default: all).",
      },
      search: {
        type: "string",
        description: "Kata kunci pencarian nama, kode prospek (#FU-...), atau ringkasan.",
      },
      limit: {
        type: "number",
        description: "Maksimal jumlah prospek yang ditampilkan (default 20).",
      },
    },
  },
  async executeRead(ctx, args) {
    const status = (args.status as FollowupLeadStatus | "all") || "all";
    const search = typeof args.search === "string" ? args.search : undefined;
    const limit = typeof args.limit === "number" ? args.limit : 20;

    const [stats, leads] = await Promise.all([
      getFollowupStatsAction(ctx.tx, ctx.ownerId),
      listFollowupLeadsAction(ctx.tx, ctx.ownerId, { status, search, limit }),
    ]);

    return {
      summary: `Ditemukan ${leads.length} prospek (Menunggu izin: ${stats.pendingApproval}, Terjadwal: ${stats.scheduled}, Deal: ${stats.convertedCount}).`,
      data: { stats, leads },
    };
  },
};

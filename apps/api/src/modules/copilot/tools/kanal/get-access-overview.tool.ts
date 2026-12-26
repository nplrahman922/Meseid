import { getPersonalisasi } from "../../../owner/personalisasi/actions/get-personalisasi.action";
import { getKanalStatusAction } from "../../../owner/kanal/actions/get-kanal-status.action";
import { listAccessRulesAction } from "../../../owner/kanal/actions/list-access-rules.action";
import type { CopilotToolDefinition } from "../tool.types";

export const getKanalAccessOverviewTool: CopilotToolDefinition = {
  name: "kanal_get_access_overview",
  tier: "read",
  targetDomain: "kanal",
  traceLabel: "Membaca status kanal & aturan akses kontak/grup",
  description:
    "Membaca status koneksi WhatsApp & Telegram, mode akses global (open/whitelist), status auto-reply global, serta daftar aturan akses kontak/grup (nomor diblokir, nomor dengan hak akses Asisten/Admin internal, dan grup aktif).",
  parameters: {
    type: "object",
    properties: {
      channel: {
        type: "string",
        enum: ["whatsapp", "telegram"],
        description: "Opsional: filter berdasarkan kanal tertentu.",
      },
      status: {
        type: "string",
        enum: ["active", "disabled", "blocked"],
        description: "Opsional: filter berdasarkan status (misal 'blocked' untuk melihat nomor terblokir).",
      },
      search: {
        type: "string",
        description: "Opsional: cari berdasarkan nama kontak, label, atau nomor HP.",
      },
    },
    additionalProperties: false,
  },
  async executeRead(ctx, args) {
    const [kanalStatus, botConfig, accessRes] = await Promise.all([
      getKanalStatusAction(ctx.tx, ctx.ownerId),
      getPersonalisasi(ctx.tx, ctx.ownerId),
      listAccessRulesAction(ctx.tx, ctx.ownerId, {
        channel:
          args.channel === "whatsapp" || args.channel === "telegram" ? args.channel : undefined,
        status:
          args.status === "active" || args.status === "disabled" || args.status === "blocked"
            ? args.status
            : undefined,
        search: typeof args.search === "string" && args.search.trim() ? args.search.trim() : undefined,
      }),
    ]);

    const autoReplyEnabled = botConfig?.auto_reply_enabled ?? true;

    return {
      summary: `WA ${kanalStatus.whatsapp.status}, Telegram ${kanalStatus.telegram.status}, akses global ${accessRes.global_access_mode}, auto-reply ${autoReplyEnabled ? "AKTIF" : "NONAKTIF"}, ${accessRes.summary.blocked_count} diblokir dari ${accessRes.summary.total} aturan.`,
      data: {
        channels: {
          whatsapp: {
            status: kanalStatus.whatsapp.status,
            phoneNumber: kanalStatus.whatsapp.phoneNumber,
          },
          telegram: {
            status: kanalStatus.telegram.status,
            botUsername: kanalStatus.telegram.botUsername,
          },
        },
        globalAccessMode: accessRes.global_access_mode,
        autoReplyEnabled,
        summary: accessRes.summary,
        rules: accessRes.rules.slice(0, 40).map((r) => ({
          channel: r.channel,
          targetType: r.target_type,
          targetId: r.target_id,
          targetName: r.target_name,
          customLabel: r.custom_label,
          status: r.status,
          personaMode: r.persona_mode,
          triggerMode: r.trigger_mode,
          isOwnerProtected: Boolean(r.is_owner),
        })),
      },
    };
  },
};

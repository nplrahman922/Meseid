import { getPersonalisasi } from "../../../owner/personalisasi/actions/get-personalisasi.action";
import type { CopilotToolDefinition } from "../tool.types";

export const getPersonaTool: CopilotToolDefinition = {
  name: "persona_get_config",
  tier: "read",
  targetDomain: "persona",
  traceLabel: "Membaca konfigurasi Persona Bot saat ini",
  description:
    "Membaca konfigurasi Persona Bot milik owner saat ini (nama bot pelanggan/asisten, gaya bicara, aturan khusus, bahasa, dan multi-bubble).",
  parameters: {
    type: "object",
    properties: {},
    additionalProperties: false,
  },
  async executeRead(ctx) {
    const cfg = await getPersonalisasi(ctx.tx, ctx.ownerId);
    if (!cfg) {
      return {
        summary: "Konfigurasi persona belum diinisialisasi (menggunakan bawaan)",
        data: { initialized: false },
      };
    }
    return {
      summary: "Membaca konfigurasi Persona Bot saat ini",
      data: {
        adminBotName: cfg.admin_bot_name,
        adminLanguage: cfg.admin_language,
        adminSpeakingStyles: cfg.admin_speaking_styles,
        adminCustomRules: cfg.admin_custom_rules,
        assistantBotName: cfg.assistant_bot_name,
        assistantLanguage: cfg.assistant_language,
        assistantSpeakingStyles: cfg.assistant_speaking_styles,
        assistantCustomRules: cfg.assistant_custom_rules,
        multiBubbleReplyEnabled: cfg.multi_bubble_reply_enabled,
        autoReplyEnabled: cfg.auto_reply_enabled,
      },
    };
  },
};

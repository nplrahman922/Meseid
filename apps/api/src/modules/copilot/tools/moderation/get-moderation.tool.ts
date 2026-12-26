import { getPersonalisasi } from "../../../owner/personalisasi/actions/get-personalisasi.action";
import { listModerationStrikesAction } from "../../../owner/kanal/actions/list-moderation-strikes.action";
import { listModerationLogsAction } from "../../../owner/kanal/actions/list-moderation-logs.action";
import type { CopilotToolDefinition } from "../tool.types";

export const getModerationTool: CopilotToolDefinition = {
  name: "moderation_get_config",
  tier: "read",
  targetDomain: "kanal",
  traceLabel: "Membaca konfigurasi Moderasi & Anti-Kata Kasar",
  description:
    "Membaca status fitur blocking kata kasar/moderasi grup (aktif/nonaktif, mode smart_ai atau strict, instruksi moderasi, daftar kata terlarang), daftar pelanggar (strike aktif), dan log pelanggaran terbaru.",
  parameters: {
    type: "object",
    properties: {
      includeLogsLimit: {
        type: "number",
        description: "Opsional: jumlah log pelanggaran terbaru yang ingin dilihat (default 10, maks 25).",
      },
    },
    additionalProperties: false,
  },
  async executeRead(ctx, args) {
    const logsLimit = Math.min(25, Math.max(1, Number(args.includeLogsLimit) || 10));
    const [config, strikeRes, recentLogs] = await Promise.all([
      getPersonalisasi(ctx.tx, ctx.ownerId),
      listModerationStrikesAction(ctx.tx, ctx.ownerId),
      listModerationLogsAction(ctx.tx, ctx.ownerId, { limit: String(logsLimit) }),
    ]);

    const enabled = config?.group_moderation_enabled ?? true;
    const mode = config?.group_moderation_mode || "smart_ai";
    const bannedWords = Array.isArray(config?.banned_words) ? config.banned_words : [];

    return {
      summary: `Moderasi kata kasar ${enabled ? "AKTIF" : "NONAKTIF"} (mode ${mode}), ${bannedWords.length} kata terlarang, ${strikeRes.summary.total_offenders} pelanggar aktif.`,
      data: {
        groupModerationEnabled: enabled,
        groupModerationMode: mode,
        groupModerationInstructions: config?.group_moderation_instructions || null,
        bannedWords,
        strikesSummary: strikeRes.summary,
        activeStrikes: strikeRes.strikes.slice(0, 20).map((s) => ({
          id: s.id,
          channel: s.channel,
          chatTitle: s.chat_title || s.chat_id,
          senderId: s.sender_id,
          senderName: s.sender_name || s.sender_id,
          warningCount: s.warning_count,
          lastCategory: s.last_category,
          lastMatchedWord: s.last_matched_word,
          lastViolationAt: s.last_violation_at,
        })),
        recentLogs: recentLogs.map((l) => ({
          channel: l.channel,
          chatTitle: l.chat_title || l.chat_id,
          senderName: l.sender_name || l.sender_id,
          category: l.category,
          matchedWord: l.matched_word,
          strikeNumber: l.strike_number,
          createdAt: l.created_at,
        })),
      },
    };
  },
};

import { listModerationStrikesAction } from "../../../owner/kanal/actions/list-moderation-strikes.action";
import { resetModerationStrikeAction } from "../../../owner/kanal/actions/reset-moderation-strike.action";
import type { CopilotToolDefinition } from "../tool.types";

export const resetModerationStrikeTool: CopilotToolDefinition = {
  name: "moderation_reset_strike",
  tier: "write",
  targetDomain: "kanal",
  traceLabel: "Menyiapkan reset strike pelanggar",
  description:
    "Mereset catatan strike aktif pelanggaran kata kasar milik satu pengirim (berdasarkan strikeId atau senderId) tanpa menghapus log historis.",
  parameters: {
    type: "object",
    properties: {
      strikeId: {
        type: "string",
        description: "UUID strike dari hasil moderation_get_config.",
      },
      senderId: {
        type: "string",
        description: "Opsional: nomor/ID pengirim jika strikeId belum diketahui.",
      },
    },
    additionalProperties: false,
  },
  async stageMutation(ctx, args) {
    const { strikes } = await listModerationStrikesAction(ctx.tx, ctx.ownerId);
    const wantedId = String(args.strikeId || "").trim();
    const wantedSender = String(args.senderId || "").trim().replace(/[^0-9a-zA-Z@._-]/g, "");

    const target = strikes.find(
      (s) =>
        (wantedId && s.id === wantedId) ||
        (wantedSender && s.sender_id.includes(wantedSender))
    );

    if (!target) {
      throw new Error(
        "Catatan strike aktif tidak ditemukan. Panggil moderation_get_config terlebih dahulu untuk melihat daftar strike."
      );
    }

    return {
      targetDomain: "kanal",
      operationKind: "delete",
      summaryTitle: `Reset Strike: ${target.sender_name || target.sender_id}`,
      diffPreview: {
        domainLabel: "Moderasi & Kata Kasar",
        operationLabel: "Reset Strike Aktif",
        riskLevel: "standard",
        changes: [
          {
            fieldLabel: "Pengirim",
            after: `${target.sender_name || target.sender_id} (${target.channel})`,
          },
          {
            fieldLabel: "Jumlah Peringatan (Strike)",
            before: `${target.warning_count} strike`,
            after: "0 strike (direset)",
          },
        ],
      },
      sanitizedArgs: { strikeId: target.id },
      beforeSnapshot: {
        channel: target.channel,
        chat_id: target.chat_id,
        chat_title: target.chat_title,
        sender_id: target.sender_id,
        sender_name: target.sender_name,
        warning_count: target.warning_count,
        last_category: target.last_category,
        last_matched_word: target.last_matched_word,
        last_violation_at: target.last_violation_at,
      },
    };
  },
  async applyMutation(ctx, args) {
    const deleted = await resetModerationStrikeAction(ctx.tx, ctx.ownerId, String(args.strikeId));
    if (!deleted) {
      throw new Error("Strike sudah tidak ada atau gagal direset.");
    }
    return {
      afterSnapshot: { resetSenderId: deleted.sender_id },
      detailMessage: `Strike aktif untuk ${deleted.sender_id} berhasil direset.`,
    };
  },
  async revertMutation(ctx, before) {
    if (!before) {
      throw new Error("Snapshot strike sebelumnya tidak tersedia untuk Undo.");
    }
    await ctx.tx`
      INSERT INTO moderation_sender_strikes (
        owner_id, channel, chat_id, chat_title, sender_id, sender_name,
        warning_count, last_category, last_matched_word, last_violation_at
      )
      VALUES (
        ${ctx.ownerId}::uuid,
        ${before.channel},
        ${before.chat_id},
        ${before.chat_title || null},
        ${before.sender_id},
        ${before.sender_name || null},
        ${Number(before.warning_count) || 1},
        ${before.last_category || null},
        ${before.last_matched_word || null},
        ${before.last_violation_at || new Date().toISOString()}
      )
      ON CONFLICT (owner_id, channel, chat_id, sender_id) DO UPDATE
      SET warning_count = EXCLUDED.warning_count,
          updated_at = now();
    `;
    return { detailMessage: `Strike untuk ${before.sender_id} berhasil dikembalikan.` };
  },
};

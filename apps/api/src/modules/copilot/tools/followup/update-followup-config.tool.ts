import { getFollowupConfigAction } from "../../../owner/followup/actions/get-followup-config.action";
import { updateFollowupConfigAction } from "../../../owner/followup/actions/update-followup-config.action";
import type { CopilotDiffChangeItem } from "../../copilot.types";
import type { CopilotToolDefinition } from "../tool.types";

export const updateFollowupConfigTool: CopilotToolDefinition = {
  name: "followup_update_config",
  tier: "write",
  targetDomain: "followup",
  traceLabel: "Menyiapkan perubahan pengaturan AI Follow-Up",
  description:
    "Mengaktifkan/menonaktifkan deteksi otomatis AI Proactive Follow-Up, mengubah jeda jam diam, batas harian anti-spam (maks 30), atau kanal notifikasi owner.",
  parameters: {
    type: "object",
    properties: {
      enabled: { type: "boolean" },
      inactivity_hours: { type: "number", description: "Jeda jam diam sebelum terdeteksi (2-72)." },
      min_potential_score: { type: "number", description: "Skor minimum prospek potensial (40-95)." },
      daily_send_limit: { type: "number", description: "Batas harian anti-spam (1-30)." },
      notify_channel: {
        type: "string",
        enum: ["auto", "whatsapp", "telegram", "dashboard_only"],
      },
      respect_operating_hours: { type: "boolean" },
    },
  },
  async stageMutation(ctx, args) {
    const before = await getFollowupConfigAction(ctx.tx, ctx.ownerId);
    const patch: Record<string, any> = {};
    const changes: CopilotDiffChangeItem[] = [];

    if (typeof args.enabled === "boolean" && args.enabled !== before.enabled) {
      patch.enabled = args.enabled;
      changes.push({
        fieldLabel: "Deteksi Otomatis Prospek",
        before: before.enabled ? "Aktif" : "Nonaktif",
        after: args.enabled ? "Aktif" : "Nonaktif",
      });
    }
    if (typeof args.inactivity_hours === "number" && args.inactivity_hours !== before.inactivity_hours) {
      patch.inactivity_hours = args.inactivity_hours;
      changes.push({
        fieldLabel: "Jeda Diam Pelanggan",
        before: `${before.inactivity_hours} jam`,
        after: `${args.inactivity_hours} jam`,
      });
    }
    if (typeof args.min_potential_score === "number" && args.min_potential_score !== before.min_potential_score) {
      patch.min_potential_score = args.min_potential_score;
      changes.push({
        fieldLabel: "Skor Potensi Minimum",
        before: `${before.min_potential_score}%`,
        after: `${args.min_potential_score}%`,
      });
    }
    if (typeof args.daily_send_limit === "number" && args.daily_send_limit !== before.daily_send_limit) {
      patch.daily_send_limit = args.daily_send_limit;
      changes.push({
        fieldLabel: "Batas Harian Anti-Spam",
        before: `${before.daily_send_limit} pesan/hari`,
        after: `${args.daily_send_limit} pesan/hari`,
      });
    }
    if (typeof args.notify_channel === "string" && args.notify_channel !== before.notify_channel) {
      patch.notify_channel = args.notify_channel;
      changes.push({
        fieldLabel: "Kanal Notifikasi Owner",
        before: before.notify_channel,
        after: args.notify_channel,
      });
    }
    if (
      typeof args.respect_operating_hours === "boolean" &&
      args.respect_operating_hours !== before.respect_operating_hours
    ) {
      patch.respect_operating_hours = args.respect_operating_hours;
      changes.push({
        fieldLabel: "Patuhi Jam Operasional",
        before: before.respect_operating_hours ? "Ya" : "Tidak",
        after: args.respect_operating_hours ? "Ya" : "Tidak",
      });
    }

    if (changes.length === 0) {
      throw new Error("Tidak ada perubahan pengaturan AI Proactive Follow-Up yang terdeteksi.");
    }

    return {
      targetDomain: "followup",
      operationKind: "update",
      summaryTitle: "Perbarui Pengaturan AI Follow-Up",
      diffPreview: {
        domainLabel: "Prospek & Follow-Up",
        operationLabel: "Ubah Konfigurasi",
        changes,
      },
      sanitizedArgs: patch,
      beforeSnapshot: { config: before },
    };
  },
  async applyMutation(ctx, args) {
    const next = await updateFollowupConfigAction(ctx.tx, ctx.ownerId, args);
    return {
      afterSnapshot: { config: next },
      detailMessage: "Pengaturan AI Proactive Follow-Up berhasil diperbarui.",
    };
  },
  async revertMutation(ctx, beforeSnapshot) {
    if (beforeSnapshot?.config) {
      await updateFollowupConfigAction(ctx.tx, ctx.ownerId, beforeSnapshot.config);
    }
    return { detailMessage: "Pengaturan AI Proactive Follow-Up dikembalikan ke kondisi semula." };
  },
};

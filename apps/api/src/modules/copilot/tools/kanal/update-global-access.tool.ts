import { getPersonalisasi } from "../../../owner/personalisasi/actions/get-personalisasi.action";
import { updatePersonalisasi } from "../../../owner/personalisasi/actions/update-personalisasi.action";
import { toggleGlobalAccessAction } from "../../../owner/kanal/actions/toggle-global-access.action";
import type { CopilotDiffChangeItem } from "../../copilot.types";
import type { CopilotToolDefinition } from "../tool.types";

export const updateGlobalAccessTool: CopilotToolDefinition = {
  name: "kanal_update_global_access",
  tier: "write",
  targetDomain: "kanal",
  traceLabel: "Menyiapkan perubahan akses global bot",
  description:
    "Mengubah mode akses global pelanggan ('open' untuk semua orang atau 'whitelist' hanya kontak terdaftar) dan/atau menyalakan/mematikan auto-reply global bot.",
  parameters: {
    type: "object",
    properties: {
      globalAccessMode: {
        type: "string",
        enum: ["open", "whitelist"],
        description: "'open' = semua pelanggan bisa dilayani; 'whitelist' = hanya kontak/grup terdaftar.",
      },
      autoReplyEnabled: {
        type: "boolean",
        description: "true untuk menyalakan balasan otomatis bot global, false untuk menjeda sementara.",
      },
    },
    additionalProperties: false,
  },
  async stageMutation(ctx, args) {
    const current = await getPersonalisasi(ctx.tx, ctx.ownerId);
    const prevMode: "open" | "whitelist" = current?.customer_access_mode || "open";
    const prevAutoReply = current?.auto_reply_enabled ?? true;

    const nextMode: "open" | "whitelist" =
      args.globalAccessMode === "open" || args.globalAccessMode === "whitelist"
        ? args.globalAccessMode
        : prevMode;
    const nextAutoReply =
      typeof args.autoReplyEnabled === "boolean" ? args.autoReplyEnabled : prevAutoReply;

    const changes: CopilotDiffChangeItem[] = [];
    if (nextMode !== prevMode) {
      changes.push({
        fieldLabel: "Mode Akses Global Pelanggan",
        before: prevMode === "open" ? "Terbuka (Semua Pelanggan)" : "Whitelist (Hanya Terdaftar)",
        after: nextMode === "open" ? "Terbuka (Semua Pelanggan)" : "Whitelist (Hanya Terdaftar)",
      });
    }
    if (nextAutoReply !== prevAutoReply) {
      changes.push({
        fieldLabel: "Balasan Otomatis Global (Auto-Reply)",
        before: prevAutoReply ? "Aktif" : "Nonaktif (Dijeda)",
        after: nextAutoReply ? "Aktif" : "Nonaktif (Dijeda)",
      });
    }

    if (changes.length === 0) {
      throw new Error("Tidak ada perubahan akses global atau auto-reply yang terdeteksi.");
    }

    const isSensitive = nextMode === "whitelist" || !nextAutoReply;

    return {
      targetDomain: "kanal",
      operationKind: "update",
      summaryTitle: "Perbarui Akses Global & Auto-Reply Bot",
      diffPreview: {
        domainLabel: "Kanal & Akses Global",
        operationLabel: "Ubah Pengaturan Global",
        riskLevel: isSensitive ? "sensitive" : "standard",
        riskNotice: isSensitive
          ? "Perubahan Akses Sensitif: Pengaturan ini memengaruhi respons bot ke seluruh pelanggan yang menghubungi kanal bisnis Anda."
          : undefined,
        changes,
      },
      sanitizedArgs: {
        customer_access_mode: nextMode,
        auto_reply_enabled: nextAutoReply,
      },
      beforeSnapshot: {
        customer_access_mode: prevMode,
        auto_reply_enabled: prevAutoReply,
      },
    };
  },
  async applyMutation(ctx, args) {
    await toggleGlobalAccessAction(ctx.tx, ctx.ownerId, args.customer_access_mode);
    const updated = await updatePersonalisasi(ctx.tx, ctx.ownerId, {
      customer_access_mode: args.customer_access_mode,
      auto_reply_enabled: args.auto_reply_enabled,
    });
    return {
      afterSnapshot: {
        customer_access_mode: updated.customer_access_mode,
        auto_reply_enabled: updated.auto_reply_enabled,
      },
      detailMessage: "Pengaturan akses global & auto-reply bot berhasil diperbarui.",
    };
  },
  async revertMutation(ctx, before) {
    if (!before) {
      throw new Error("Snapshot pengaturan akses global tidak tersedia untuk Undo.");
    }
    await updatePersonalisasi(ctx.tx, ctx.ownerId, {
      customer_access_mode: before.customer_access_mode,
      auto_reply_enabled: before.auto_reply_enabled,
    });
    return { detailMessage: "Pengaturan akses global & auto-reply dikembalikan ke semula." };
  },
};

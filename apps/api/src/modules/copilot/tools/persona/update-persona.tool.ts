import { getPersonalisasi } from "../../../owner/personalisasi/actions/get-personalisasi.action";
import { updatePersonalisasi } from "../../../owner/personalisasi/actions/update-personalisasi.action";
import { compilePersonaPrompt } from "../../../owner/personalisasi/compiler/persona-compiler";
import type { CopilotDiffChangeItem } from "../../copilot.types";
import type { CopilotToolDefinition } from "../tool.types";

function cleanStringArray(val: unknown): string[] | undefined {
  if (!Array.isArray(val)) return undefined;
  return val.map((v) => String(v || "").trim()).filter(Boolean).slice(0, 12);
}

export const updatePersonaTool: CopilotToolDefinition = {
  name: "persona_update_config",
  tier: "write",
  targetDomain: "persona",
  traceLabel: "Menyiapkan perubahan Persona Bot",
  description:
    "Mengusulkan perubahan konfigurasi Persona Bot (nama bot, gaya bicara, aturan khusus, bahasa, atau multi-bubble). Hanya kirim field yang ingin diubah.",
  parameters: {
    type: "object",
    properties: {
      adminBotName: { type: "string", description: "Nama bot untuk pelanggan (Admin Toko)" },
      adminSpeakingStyles: {
        type: "array",
        items: { type: "string" },
        description: "Daftar gaya bicara bot pelanggan, misal ['Santai', 'Ramah', 'Pakai sapaan Kak']",
      },
      adminCustomRules: {
        type: "array",
        items: { type: "string" },
        description: "Daftar aturan khusus untuk bot pelanggan",
      },
      adminLanguage: { type: "string", description: "Kode bahasa bot pelanggan (auto, id, en, dll)" },
      assistantBotName: { type: "string", description: "Nama asisten internal owner" },
      assistantSpeakingStyles: {
        type: "array",
        items: { type: "string" },
        description: "Daftar gaya bicara asisten internal owner",
      },
      assistantCustomRules: {
        type: "array",
        items: { type: "string" },
        description: "Daftar aturan khusus asisten internal owner",
      },
      multiBubbleReplyEnabled: {
        type: "boolean",
        description: "Aktifkan balasan multi-bubble natural untuk pelanggan",
      },
    },
    additionalProperties: false,
  },
  async stageMutation(ctx, args) {
    const current = await getPersonalisasi(ctx.tx, ctx.ownerId);
    const prevAdminName = current?.admin_bot_name || "Admin Toko";
    const prevAssistantName = current?.assistant_bot_name || "Asisten Bisnis";
    const prevAdminStyles = current?.admin_speaking_styles || ["Ramah", "Sopan", "Informatif"];
    const prevAdminRules = current?.admin_custom_rules || [];
    const prevAssistantStyles = current?.assistant_speaking_styles || ["Solutif", "Sigap", "Informatif"];
    const prevAssistantRules = current?.assistant_custom_rules || [];
    const prevAdminLang = current?.admin_language || "auto";
    const prevMultiBubble = current?.multi_bubble_reply_enabled ?? true;

    const nextAdminName =
      typeof args.adminBotName === "string" && args.adminBotName.trim()
        ? args.adminBotName.trim()
        : prevAdminName;
    const nextAssistantName =
      typeof args.assistantBotName === "string" && args.assistantBotName.trim()
        ? args.assistantBotName.trim()
        : prevAssistantName;
    const nextAdminStyles = cleanStringArray(args.adminSpeakingStyles) ?? prevAdminStyles;
    const nextAdminRules = cleanStringArray(args.adminCustomRules) ?? prevAdminRules;
    const nextAssistantStyles = cleanStringArray(args.assistantSpeakingStyles) ?? prevAssistantStyles;
    const nextAssistantRules = cleanStringArray(args.assistantCustomRules) ?? prevAssistantRules;
    const nextAdminLang =
      typeof args.adminLanguage === "string" && args.adminLanguage.trim()
        ? args.adminLanguage.trim()
        : prevAdminLang;
    const nextMultiBubble =
      typeof args.multiBubbleReplyEnabled === "boolean"
        ? args.multiBubbleReplyEnabled
        : prevMultiBubble;

    const changes: CopilotDiffChangeItem[] = [];
    if (nextAdminName !== prevAdminName) {
      changes.push({ fieldLabel: "Nama Bot Pelanggan", before: prevAdminName, after: nextAdminName });
    }
    if (nextAdminStyles.join(", ") !== prevAdminStyles.join(", ")) {
      changes.push({
        fieldLabel: "Gaya Bicara Bot Pelanggan",
        before: prevAdminStyles.join(", "),
        after: nextAdminStyles.join(", "),
      });
    }
    if (nextAdminRules.join("; ") !== prevAdminRules.join("; ")) {
      changes.push({
        fieldLabel: "Aturan Khusus Pelanggan",
        before: prevAdminRules.join("; ") || "(Kosong)",
        after: nextAdminRules.join("; ") || "(Kosong)",
      });
    }
    if (nextAdminLang !== prevAdminLang) {
      changes.push({ fieldLabel: "Bahasa Bot Pelanggan", before: prevAdminLang, after: nextAdminLang });
    }
    if (nextAssistantName !== prevAssistantName) {
      changes.push({
        fieldLabel: "Nama Asisten Internal",
        before: prevAssistantName,
        after: nextAssistantName,
      });
    }
    if (nextAssistantStyles.join(", ") !== prevAssistantStyles.join(", ")) {
      changes.push({
        fieldLabel: "Gaya Bicara Asisten Internal",
        before: prevAssistantStyles.join(", "),
        after: nextAssistantStyles.join(", "),
      });
    }
    if (nextAssistantRules.join("; ") !== prevAssistantRules.join("; ")) {
      changes.push({
        fieldLabel: "Aturan Khusus Asisten",
        before: prevAssistantRules.join("; ") || "(Kosong)",
        after: nextAssistantRules.join("; ") || "(Kosong)",
      });
    }
    if (nextMultiBubble !== prevMultiBubble) {
      changes.push({
        fieldLabel: "Balasan Multi-Bubble",
        before: prevMultiBubble ? "Aktif" : "Nonaktif",
        after: nextMultiBubble ? "Aktif" : "Nonaktif",
      });
    }

    if (changes.length === 0) {
      throw new Error("Tidak ada perubahan konfigurasi Persona Bot yang terdeteksi.");
    }

    const compiled = compilePersonaPrompt({
      businessName: ctx.businessName,
      businessType: ctx.businessType,
      speakingStyles: nextAdminStyles,
      customRules: nextAdminRules,
      assistantSpeakingStyles: nextAssistantStyles,
      assistantCustomRules: nextAssistantRules,
    });

    return {
      targetDomain: "persona",
      operationKind: "update",
      summaryTitle: "Perbarui Konfigurasi Persona Bot",
      diffPreview: {
        domainLabel: "Persona Bot",
        operationLabel: "Ubah Konfigurasi",
        changes,
      },
      sanitizedArgs: {
        admin_bot_name: nextAdminName,
        admin_language: nextAdminLang,
        admin_persona_prompt: compiled.adminPersonaPrompt,
        assistant_bot_name: nextAssistantName,
        assistant_persona_prompt: compiled.assistantPersonaPrompt,
        multi_bubble_reply_enabled: nextMultiBubble,
      },
      beforeSnapshot: {
        admin_bot_name: prevAdminName,
        admin_language: prevAdminLang,
        admin_persona_prompt: current?.admin_persona_prompt ?? null,
        assistant_bot_name: prevAssistantName,
        assistant_persona_prompt: current?.assistant_persona_prompt ?? null,
        multi_bubble_reply_enabled: prevMultiBubble,
      },
    };
  },
  async applyMutation(ctx, args) {
    const updated = await updatePersonalisasi(ctx.tx, ctx.ownerId, args);
    return {
      afterSnapshot: {
        admin_bot_name: updated.admin_bot_name,
        admin_language: updated.admin_language,
        admin_persona_prompt: updated.admin_persona_prompt,
        assistant_bot_name: updated.assistant_bot_name,
        assistant_persona_prompt: updated.assistant_persona_prompt,
        multi_bubble_reply_enabled: updated.multi_bubble_reply_enabled,
      },
      detailMessage: "Konfigurasi Persona Bot berhasil diperbarui.",
    };
  },
  async revertMutation(ctx, before) {
    if (!before) {
      throw new Error("Snapshot Persona Bot sebelumnya tidak tersedia untuk Undo.");
    }
    await updatePersonalisasi(ctx.tx, ctx.ownerId, before);
    return {
      detailMessage: "Konfigurasi Persona Bot dikembalikan ke versi sebelumnya.",
    };
  },
};

import { listAccessRulesAction } from "../../../owner/kanal/actions/list-access-rules.action";
import { updateGroupWelcomeAction } from "../../../owner/kanal/actions/update-group-welcome.action";
import { MAX_WELCOME_TEMPLATE_LENGTH } from "../../../owner/kanal/helpers/welcome-template.renderer";
import type { CopilotDiffChangeItem } from "../../copilot.types";
import type { CopilotToolDefinition } from "../tool.types";

export const updateGroupWelcomeTool: CopilotToolDefinition = {
  name: "kanal_update_group_welcome",
  tier: "write",
  targetDomain: "kanal",
  traceLabel: "Menyiapkan perubahan sapaan member baru grup",
  description:
    "Mengaktifkan/menonaktifkan dan mengatur template sapaan otomatis member baru untuk grup WhatsApp atau Telegram tertentu. Mendukung variabel {mention}, {nama}, {grup}, {bisnis}, {jam_buka} dan opsi Variasi AI Natural (Pro).",
  parameters: {
    type: "object",
    required: ["channel", "groupId", "welcomeEnabled"],
    properties: {
      channel: { type: "string", enum: ["whatsapp", "telegram"] },
      groupId: {
        type: "string",
        description: "ID grup target (target_id di daftar aturan akses, contoh: 120363...@g.us atau -100...).",
      },
      welcomeEnabled: {
        type: "boolean",
        description: "true untuk mengaktifkan sapaan member baru, false untuk menonaktifkan.",
      },
      welcomeTemplate: {
        type: "string",
        description:
          "Teks template sapaan (opsional, maks 1500 karakter). Gunakan {mention}, {nama}, {grup}, {bisnis}, {jam_buka}. Kosongkan untuk memakai template bawaan.",
      },
      welcomeMentionMember: {
        type: "boolean",
        description: "Apakah bot otomatis @mention member baru (default true).",
      },
      welcomeDelaySeconds: {
        type: "number",
        description: "Jeda kirim natural dalam detik (0-30, default 3).",
      },
      welcomeAiEnhance: {
        type: "boolean",
        description: "Khusus Paket Pro: izinkan AI memparafrase tipis template agar lebih natural.",
      },
    },
    additionalProperties: false,
  },
  async stageMutation(ctx, args) {
    const channel: "whatsapp" | "telegram" =
      args.channel === "telegram" ? "telegram" : "whatsapp";
    const groupId = String(args.groupId || "").trim();
    if (!groupId) {
      throw new Error("ID grup target wajib diisi.");
    }

    const { rules } = await listAccessRulesAction(ctx.tx, ctx.ownerId, {
      channel,
      target_type: "group",
    });
    const existing = rules.find(
      (r) => r.target_id === groupId || r.id === groupId
    );
    if (!existing) {
      throw new Error(
        `Grup '${groupId}' pada kanal ${channel} belum ditemukan di daftar grup. Sinkronkan grup terlebih dahulu.`
      );
    }

    const nextEnabled = Boolean(args.welcomeEnabled);
    const nextTemplate =
      args.welcomeTemplate !== undefined
        ? String(args.welcomeTemplate || "").trim().slice(0, MAX_WELCOME_TEMPLATE_LENGTH) || null
        : existing.welcome_template;
    const nextMention =
      args.welcomeMentionMember !== undefined
        ? Boolean(args.welcomeMentionMember)
        : existing.welcome_mention_member;
    const nextDelay =
      args.welcomeDelaySeconds !== undefined && Number.isFinite(Number(args.welcomeDelaySeconds))
        ? Math.max(0, Math.min(30, Math.round(Number(args.welcomeDelaySeconds))))
        : existing.welcome_delay_seconds;
    const nextAiEnhance =
      args.welcomeAiEnhance !== undefined
        ? Boolean(args.welcomeAiEnhance)
        : existing.welcome_ai_enhance;

    const changes: CopilotDiffChangeItem[] = [
      {
        fieldLabel: `Grup (${channel.toUpperCase()})`,
        after: `${existing.target_name} (${existing.target_id})`,
      },
      {
        fieldLabel: "Status Sapaan Member Baru",
        before: existing.welcome_enabled ? "Aktif" : "Nonaktif",
        after: nextEnabled ? "Aktif" : "Nonaktif",
      },
    ];

    if (nextTemplate !== existing.welcome_template) {
      changes.push({
        fieldLabel: "Template Sapaan",
        before: existing.welcome_template || "(Template Default Meseid)",
        after: nextTemplate || "(Template Default Meseid)",
      });
    }
    if (nextMention !== existing.welcome_mention_member) {
      changes.push({
        fieldLabel: "Auto @Mention Member",
        before: existing.welcome_mention_member ? "Ya" : "Tidak",
        after: nextMention ? "Ya" : "Tidak",
      });
    }
    if (nextDelay !== existing.welcome_delay_seconds) {
      changes.push({
        fieldLabel: "Jeda Kirim Natural",
        before: `${existing.welcome_delay_seconds} detik`,
        after: `${nextDelay} detik`,
      });
    }
    if (nextAiEnhance !== existing.welcome_ai_enhance) {
      changes.push({
        fieldLabel: "Variasi AI Natural (Pro)",
        before: existing.welcome_ai_enhance ? "Aktif" : "Nonaktif",
        after: nextAiEnhance ? "Aktif" : "Nonaktif",
      });
    }

    return {
      targetDomain: "kanal",
      operationKind: "update",
      summaryTitle: nextEnabled
        ? `Atur Sapaan Grup: ${existing.target_name}`
        : `Nonaktifkan Sapaan Grup: ${existing.target_name}`,
      diffPreview: {
        domainLabel: "Kanal & Grup",
        operationLabel: "Sapaan Member Baru Grup",
        riskLevel: "standard",
        changes,
      },
      sanitizedArgs: {
        ruleId: existing.id,
        welcome_enabled: nextEnabled,
        welcome_template: nextTemplate,
        welcome_mention_member: nextMention,
        welcome_delay_seconds: nextDelay,
        welcome_ai_enhance: nextAiEnhance,
      },
      beforeSnapshot: {
        ruleId: existing.id,
        welcome_enabled: existing.welcome_enabled,
        welcome_template: existing.welcome_template,
        welcome_mention_member: existing.welcome_mention_member,
        welcome_delay_seconds: existing.welcome_delay_seconds,
        welcome_ai_enhance: existing.welcome_ai_enhance,
      },
    };
  },
  async applyMutation(ctx, args) {
    const saved = await updateGroupWelcomeAction(ctx.tx, ctx.ownerId, args.ruleId, {
      welcome_enabled: args.welcome_enabled,
      welcome_template: args.welcome_template,
      welcome_mention_member: args.welcome_mention_member,
      welcome_delay_seconds: args.welcome_delay_seconds,
      welcome_ai_enhance: args.welcome_ai_enhance,
    });
    return {
      afterSnapshot: {
        id: saved.id,
        welcome_enabled: saved.welcome_enabled,
        welcome_template: saved.welcome_template,
        welcome_ai_enhance: saved.welcome_ai_enhance,
      },
      detailMessage: `Sapaan member baru untuk grup "${saved.target_name}" berhasil diperbarui.`,
    };
  },
  async revertMutation(ctx, before) {
    if (!before?.ruleId) {
      throw new Error("Snapshot sapaan grup sebelumnya tidak tersedia untuk Undo.");
    }
    const restored = await updateGroupWelcomeAction(ctx.tx, ctx.ownerId, before.ruleId, {
      welcome_enabled: Boolean(before.welcome_enabled),
      welcome_template: before.welcome_template ?? null,
      welcome_mention_member: Boolean(before.welcome_mention_member),
      welcome_delay_seconds: Number(before.welcome_delay_seconds ?? 3),
      welcome_ai_enhance: Boolean(before.welcome_ai_enhance),
    });
    return {
      detailMessage: `Sapaan grup "${restored.target_name}" dikembalikan ke konfigurasi sebelumnya.`,
    };
  },
};

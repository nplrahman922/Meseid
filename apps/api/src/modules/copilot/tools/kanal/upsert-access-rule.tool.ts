import { listAccessRulesAction } from "../../../owner/kanal/actions/list-access-rules.action";
import { upsertAccessRuleAction } from "../../../owner/kanal/actions/upsert-access-rule.action";
import type { CopilotDiffChangeItem } from "../../copilot.types";
import type { CopilotToolDefinition } from "../tool.types";

function normalizeTargetId(
  channel: "whatsapp" | "telegram",
  targetType: "number" | "group",
  raw: string
): string {
  const trimmed = raw.trim();
  if (channel === "whatsapp" && targetType === "number") {
    const digits = trimmed.replace(/[^0-9]/g, "");
    if (!digits) return trimmed;
    return digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  }
  return trimmed;
}

const STATUS_LABELS: Record<string, string> = {
  active: "Aktif (Bot merespons)",
  disabled: "Nonaktif (Bot diam untuk kontak ini)",
  blocked: "Diblokir (Akses ditolak penuh)",
};

const PERSONA_LABELS: Record<string, string> = {
  admin: "Mode Pelanggan (Dilayani CS Bot)",
  assistant: "Hak Akses Asisten Internal / Admin Owner",
};

export const upsertKanalAccessRuleTool: CopilotToolDefinition = {
  name: "kanal_upsert_access_rule",
  tier: "write",
  targetDomain: "kanal",
  traceLabel: "Menyiapkan perubahan aturan akses nomor/grup",
  description:
    "Memblokir, membuka blokir, atau menonaktifkan 1 nomor WA/Telegram/grup; atau memberikan/mencabut hak akses Asisten Internal (Admin Owner) ke nomor tertentu. Catatan: personaMode='assistant' = hak akses admin/asisten internal, personaMode='admin' = pelanggan biasa.",
  parameters: {
    type: "object",
    required: ["channel", "targetType", "targetId"],
    properties: {
      channel: { type: "string", enum: ["whatsapp", "telegram"] },
      targetType: { type: "string", enum: ["number", "group"] },
      targetId: {
        type: "string",
        description: "Nomor WA (contoh 081234567890 atau 6281234567890), ID Telegram, atau ID grup.",
      },
      targetName: { type: "string", description: "Opsional: nama kontak atau grup." },
      customLabel: { type: "string", description: "Opsional: label catatan (misal 'Staff Admin', 'Spammer')." },
      status: {
        type: "string",
        enum: ["active", "disabled", "blocked"],
        description: "Status akses: 'blocked' untuk blokir, 'active' untuk aktif/buka blokir, 'disabled' untuk diam.",
      },
      personaMode: {
        type: "string",
        enum: ["assistant", "admin"],
        description: "'assistant' = beri hak akses Asisten Internal/Admin Owner; 'admin' = perlakukan sebagai pelanggan biasa.",
      },
      triggerMode: {
        type: "string",
        enum: ["mention_or_reply", "always"],
        description: "Khusus grup: 'mention_or_reply' atau 'always'.",
      },
    },
    additionalProperties: false,
  },
  async stageMutation(ctx, args) {
    const channel: "whatsapp" | "telegram" =
      args.channel === "telegram" ? "telegram" : "whatsapp";
    const targetType: "number" | "group" =
      args.targetType === "group" ? "group" : "number";
    const targetId = normalizeTargetId(channel, targetType, String(args.targetId || ""));

    if (!targetId || targetId.length < 4) {
      throw new Error("Nomor atau ID target tidak valid.");
    }

    const { rules } = await listAccessRulesAction(ctx.tx, ctx.ownerId, { channel });
    const existing = rules.find((r) => r.target_id === targetId);

    // Proteksi dini: dilarang memblokir kontak utama owner
    const [ownerRow] = await ctx.tx<{ phone: string | null }[]>`
      SELECT phone FROM owners WHERE id = ${ctx.ownerId}::uuid LIMIT 1;
    `;
    const normOwner = normalizeTargetId("whatsapp", "number", ownerRow?.phone || "");
    const isOwnerPrimary =
      Boolean(existing?.is_owner) ||
      (channel === "whatsapp" && targetType === "number" && Boolean(normOwner) && normOwner === targetId);

    if (isOwnerPrimary && args.status === "blocked") {
      throw new Error("Kontak utama pemilik bisnis dilindungi dan tidak dapat diblokir.");
    }

    const nextStatus =
      args.status === "active" || args.status === "disabled" || args.status === "blocked"
        ? args.status
        : existing?.status || "active";
    const nextPersona =
      args.personaMode === "assistant" || args.personaMode === "admin"
        ? args.personaMode
        : existing?.persona_mode || "admin";
    const nextTrigger =
      args.triggerMode === "mention_or_reply" || args.triggerMode === "always"
        ? args.triggerMode
        : existing?.trigger_mode || "mention_or_reply";
    const nextName =
      typeof args.targetName === "string" && args.targetName.trim()
        ? args.targetName.trim()
        : existing?.target_name || targetId;
    const nextLabel =
      typeof args.customLabel === "string"
        ? args.customLabel.trim() || null
        : existing?.custom_label || null;

    const changes: CopilotDiffChangeItem[] = [
      {
        fieldLabel: `Target (${channel.toUpperCase()} · ${targetType === "group" ? "Grup" : "Nomor"})`,
        after: nextName !== targetId ? `${nextName} (${targetId})` : targetId,
      },
    ];

    if (!existing || nextStatus !== existing.status) {
      changes.push({
        fieldLabel: "Status Akses",
        before: existing ? STATUS_LABELS[existing.status] || existing.status : "Belum ada aturan",
        after: STATUS_LABELS[nextStatus] || nextStatus,
      });
    }
    if (!existing || nextPersona !== existing.persona_mode) {
      changes.push({
        fieldLabel: "Peran / Hak Akses Bot",
        before: existing ? PERSONA_LABELS[existing.persona_mode] || existing.persona_mode : "Default (Pelanggan)",
        after: PERSONA_LABELS[nextPersona] || nextPersona,
      });
    }
    if (targetType === "group" && (!existing || nextTrigger !== existing.trigger_mode)) {
      changes.push({
        fieldLabel: "Pemicu Balasan Grup",
        before: existing?.trigger_mode || "mention_or_reply",
        after: nextTrigger,
      });
    }
    if (nextLabel !== (existing?.custom_label || null)) {
      changes.push({
        fieldLabel: "Label Kontak",
        before: existing?.custom_label || "(Kosong)",
        after: nextLabel || "(Kosong)",
      });
    }

    const isGrantingAssistant =
      nextPersona === "assistant" && existing?.persona_mode !== "assistant";

    return {
      targetDomain: "kanal",
      operationKind: existing ? "update" : "create",
      summaryTitle:
        nextStatus === "blocked"
          ? `Blokir ${channel.toUpperCase()}: ${targetId}`
          : isGrantingAssistant
            ? `Beri Hak Akses Asisten: ${targetId}`
            : `Perbarui Akses: ${targetId}`,
      diffPreview: {
        domainLabel: "Kanal & Akses",
        operationLabel:
          nextStatus === "blocked"
            ? "Blokir Kontak"
            : isGrantingAssistant
              ? "Berikan Hak Akses Admin/Asisten"
              : "Ubah Aturan Akses",
        riskLevel: isGrantingAssistant ? "sensitive" : "standard",
        riskNotice: isGrantingAssistant
          ? "Perubahan Akses Sensitif: Nomor/grup ini akan mendapatkan hak akses Asisten Internal (dapat melihat info internal & memberi perintah bisnis ke bot). Pastikan nomor tujuan sudah benar."
          : undefined,
        changes,
      },
      sanitizedArgs: {
        channel,
        target_type: targetType,
        target_id: targetId,
        target_name: nextName,
        custom_label: nextLabel ?? undefined,
        status: nextStatus,
        persona_mode: nextPersona,
        trigger_mode: nextTrigger,
      },
      beforeSnapshot: existing
        ? {
            existed: true,
            channel: existing.channel,
            target_type: existing.target_type,
            target_id: existing.target_id,
            target_name: existing.target_name,
            custom_label: existing.custom_label,
            status: existing.status,
            persona_mode: existing.persona_mode,
            trigger_mode: existing.trigger_mode,
          }
        : {
            existed: false,
            channel,
            target_id: targetId,
          },
    };
  },
  async applyMutation(ctx, args) {
    const saved = await upsertAccessRuleAction(ctx.tx, ctx.ownerId, args as any);
    return {
      afterSnapshot: {
        id: saved.id,
        channel: saved.channel,
        target_id: saved.target_id,
        status: saved.status,
        persona_mode: saved.persona_mode,
      },
      detailMessage: `Aturan akses untuk ${saved.target_id} berhasil disimpan.`,
    };
  },
  async revertMutation(ctx, before) {
    if (!before) {
      throw new Error("Snapshot aturan akses sebelumnya tidak tersedia untuk Undo.");
    }
    if (before.existed) {
      await upsertAccessRuleAction(ctx.tx, ctx.ownerId, {
        channel: before.channel,
        target_type: before.target_type,
        target_id: before.target_id,
        target_name: before.target_name,
        custom_label: before.custom_label ?? "",
        status: before.status,
        persona_mode: before.persona_mode,
        trigger_mode: before.trigger_mode,
      });
      return { detailMessage: `Aturan akses ${before.target_id} dikembalikan ke status sebelumnya.` };
    }
    await ctx.tx`
      DELETE FROM channel_access_rules
      WHERE owner_id = ${ctx.ownerId}::uuid
        AND channel = ${before.channel}
        AND target_id = ${before.target_id};
    `;
    return { detailMessage: `Aturan akses baru untuk ${before.target_id} dibatalkan dan dihapus.` };
  },
};

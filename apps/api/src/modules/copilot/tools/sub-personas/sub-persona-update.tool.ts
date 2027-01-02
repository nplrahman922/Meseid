import { listSubPersonasAction } from "../../../owner/personalisasi/sub-personas/actions/list-sub-personas.action";
import { updateSubPersonaAction } from "../../../owner/personalisasi/sub-personas/actions/update-sub-persona.action";
import type { CopilotDiffChangeItem } from "../../copilot.types";
import type { CopilotToolDefinition } from "../tool.types";

export const subPersonaUpdateTool: CopilotToolDefinition = {
  name: "sub_persona_update",
  tier: "write",
  targetDomain: "persona",
  traceLabel: "Menyiapkan perubahan Sub-Persona",
  description:
    "Mengusulkan perubahan profil, gaya bicara, aturan, mode KB (inherit_plus_custom/custom_only), atau saklar override pada Sub-Persona yang sudah ada.",
  parameters: {
    type: "object",
    properties: {
      subPersonaId: { type: "string", description: "UUID sub-persona target" },
      name: { type: "string" },
      botNameOverride: { type: "string" },
      speakingStyles: { type: "array", items: { type: "string" } },
      customRules: { type: "array", items: { type: "string" } },
      kbInheritanceMode: { type: "string", enum: ["inherit_plus_custom", "custom_only"] },
      overrideOperatingHours: { type: "boolean" },
      overrideFinanceMcp: { type: "boolean" },
      overrideFollowup: { type: "boolean" },
      overrideModeration: { type: "boolean" },
      scopeMode: { type: "string", enum: ["inherit", "business_only", "flexible_general"] },
      isActive: { type: "boolean" },
    },
    required: ["subPersonaId"],
    additionalProperties: false,
  },
  async stageMutation(ctx, args) {
    const id = String(args.subPersonaId || "").trim();
    const list = await listSubPersonasAction(ctx.tx, ctx.ownerId);
    const existing = list.find((s) => s.id === id);
    if (!existing) throw new Error("Sub-persona tidak ditemukan.");
    if (existing.parent_persona === "admin" && args.overrideFinanceMcp === true) {
      throw new Error("Sub-persona di bawah Induk Admin Toko tidak boleh mengaktifkan akses Keuangan MCP.");
    }

    const patch: Record<string, any> = {};
    const changes: CopilotDiffChangeItem[] = [];
    if (typeof args.name === "string" && args.name.trim() && args.name.trim() !== existing.name) {
      patch.name = args.name.trim();
      changes.push({ fieldLabel: "Nama Cabang", before: existing.name, after: patch.name });
    }
    if (typeof args.botNameOverride === "string") {
      patch.bot_name_override = args.botNameOverride.trim() || null;
      changes.push({ fieldLabel: "Nama Bot", before: existing.bot_name_override || "(Ikuti Induk)", after: patch.bot_name_override || "(Ikuti Induk)" });
    }
    if (Array.isArray(args.speakingStyles)) {
      patch.speaking_styles = args.speakingStyles.map((s: any) => String(s).trim()).filter(Boolean);
      changes.push({ fieldLabel: "Gaya Bicara", before: existing.speaking_styles.join(", ") || "(Ikuti Induk)", after: patch.speaking_styles.join(", ") });
    }
    if (Array.isArray(args.customRules)) {
      patch.custom_rules = args.customRules.map((r: any) => String(r).trim()).filter(Boolean);
      changes.push({ fieldLabel: "Aturan Khusus", before: existing.custom_rules.join("; ") || "(Kosong)", after: patch.custom_rules.join("; ") || "(Kosong)" });
    }
    if (args.kbInheritanceMode === "inherit_plus_custom" || args.kbInheritanceMode === "custom_only") {
      patch.kb_inheritance_mode = args.kbInheritanceMode;
      changes.push({ fieldLabel: "Mode KB", before: existing.kb_inheritance_mode, after: patch.kb_inheritance_mode });
    }
    if (typeof args.overrideOperatingHours === "boolean") {
      patch.override_operating_hours = args.overrideOperatingHours;
      changes.push({ fieldLabel: "Jam Operasional", before: String(existing.override_operating_hours ?? "inherit"), after: String(patch.override_operating_hours) });
    }
    if (typeof args.overrideFinanceMcp === "boolean" && existing.parent_persona === "assistant") {
      patch.override_finance_mcp = args.overrideFinanceMcp;
      changes.push({ fieldLabel: "Akses Keuangan MCP", before: String(Boolean(existing.override_finance_mcp)), after: String(patch.override_finance_mcp) });
    }
    if (typeof args.overrideFollowup === "boolean") {
      patch.override_followup = args.overrideFollowup;
      changes.push({ fieldLabel: "Proactive Follow-Up", before: String(existing.override_followup ?? "inherit"), after: String(patch.override_followup) });
    }
    if (typeof args.overrideModeration === "boolean") {
      patch.override_moderation = args.overrideModeration;
      changes.push({ fieldLabel: "Moderasi", before: String(existing.override_moderation ?? "inherit"), after: String(patch.override_moderation) });
    }
    if (args.scopeMode === "inherit" || args.scopeMode === "business_only" || args.scopeMode === "flexible_general") {
      patch.scope_mode = args.scopeMode;
      changes.push({ fieldLabel: "Cakupan Topik", before: existing.scope_mode, after: patch.scope_mode });
    }
    if (typeof args.isActive === "boolean") {
      patch.is_active = args.isActive;
      changes.push({ fieldLabel: "Status Aktif", before: String(existing.is_active), after: String(patch.is_active) });
    }
    if (changes.length === 0) throw new Error("Tidak ada perubahan pada sub-persona.");

    return {
      targetDomain: "persona",
      operationKind: "update",
      summaryTitle: `Ubah Sub-Persona "${existing.name}"`,
      diffPreview: {
        domainLabel: "Peta Pohon Persona",
        operationLabel: "Ubah Cabang Sub-Persona",
        riskLevel: patch.override_finance_mcp === true ? "sensitive" : "standard",
        changes,
      },
      sanitizedArgs: { id, patch },
      beforeSnapshot: { id, patch: {
        name: existing.name,
        bot_name_override: existing.bot_name_override,
        speaking_styles: existing.speaking_styles,
        custom_rules: existing.custom_rules,
        kb_inheritance_mode: existing.kb_inheritance_mode,
        override_operating_hours: existing.override_operating_hours,
        override_finance_mcp: existing.override_finance_mcp,
        override_followup: existing.override_followup,
        override_moderation: existing.override_moderation,
        scope_mode: existing.scope_mode,
        is_active: existing.is_active,
      } },
    };
  },
  async applyMutation(ctx, args) {
    const updated = await updateSubPersonaAction(ctx.tx, ctx.ownerId, args.id, args.patch);
    return {
      afterSnapshot: updated ? { id: updated.id, name: updated.name } : null,
      detailMessage: `Sub-persona "${updated?.name || ""}" berhasil diperbarui.`,
    };
  },
  async revertMutation(ctx, before) {
    if (!before?.id) throw new Error("Snapshot sub-persona sebelumnya tidak tersedia.");
    await updateSubPersonaAction(ctx.tx, ctx.ownerId, before.id, before.patch);
    return { detailMessage: "Pengaturan sub-persona dikembalikan ke versi sebelumnya." };
  },
};

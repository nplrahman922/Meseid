import { createSubPersonaAction } from "../../../owner/personalisasi/sub-personas/actions/create-sub-persona.action";
import { deleteSubPersonaAction } from "../../../owner/personalisasi/sub-personas/actions/delete-sub-persona.action";
import type { CopilotToolDefinition } from "../tool.types";

export const subPersonaCreateTool: CopilotToolDefinition = {
  name: "sub_persona_create",
  tier: "write",
  targetDomain: "persona",
  traceLabel: "Menyiapkan cabang Sub-Persona baru",
  description:
    "Mengusulkan pembuatan Sub-Persona baru di bawah Induk Owner ('assistant') atau Induk Admin Toko ('admin') pada Pohon Faktor.",
  parameters: {
    type: "object",
    properties: {
      parentPersona: { type: "string", enum: ["assistant", "admin"] },
      name: { type: "string", description: "Nama cabang sub-persona, misal 'Grup Komunitas' atau 'Reseller VIP'" },
      description: { type: "string" },
      botNameOverride: { type: "string" },
      speakingStyles: { type: "array", items: { type: "string" } },
      customRules: { type: "array", items: { type: "string" } },
      languageOverride: { type: "string" },
      kbInheritanceMode: { type: "string", enum: ["inherit_plus_custom", "custom_only"] },
      overrideOperatingHours: { type: "boolean" },
      overrideFinanceMcp: { type: "boolean" },
      overrideFollowup: { type: "boolean" },
      overrideModeration: { type: "boolean" },
      scopeMode: { type: "string", enum: ["inherit", "business_only", "flexible_general"] },
    },
    required: ["parentPersona", "name"],
    additionalProperties: false,
  },
  async stageMutation(_ctx, args) {
    const parentPersona = args.parentPersona === "assistant" ? "assistant" : "admin";
    const name = String(args.name || "").trim();
    if (!name) throw new Error("Nama sub-persona wajib diisi.");
    if (parentPersona === "admin" && args.overrideFinanceMcp === true) {
      throw new Error("Sub-persona di bawah Induk Admin Toko tidak boleh mengaktifkan akses Keuangan MCP.");
    }

    const kbMode = args.kbInheritanceMode === "custom_only" ? "custom_only" : "inherit_plus_custom";
    const sanitizedArgs = {
      parent_persona: parentPersona,
      name,
      description: typeof args.description === "string" ? args.description.trim() || null : null,
      bot_name_override: typeof args.botNameOverride === "string" ? args.botNameOverride.trim() || null : null,
      speaking_styles: Array.isArray(args.speakingStyles)
        ? args.speakingStyles.map((s: any) => String(s).trim()).filter(Boolean)
        : [],
      custom_rules: Array.isArray(args.customRules)
        ? args.customRules.map((r: any) => String(r).trim()).filter(Boolean)
        : [],
      language_override: typeof args.languageOverride === "string" ? args.languageOverride.trim() || null : null,
      kb_inheritance_mode: kbMode,
      override_operating_hours: typeof args.overrideOperatingHours === "boolean" ? args.overrideOperatingHours : null,
      override_finance_mcp: parentPersona === "assistant" ? args.overrideFinanceMcp === true : false,
      override_followup: typeof args.overrideFollowup === "boolean" ? args.overrideFollowup : null,
      override_moderation: typeof args.overrideModeration === "boolean" ? args.overrideModeration : null,
      scope_mode:
        args.scopeMode === "business_only" || args.scopeMode === "flexible_general"
          ? args.scopeMode
          : "inherit",
    };

    return {
      targetDomain: "persona",
      operationKind: "create",
      summaryTitle: `Buat Sub-Persona "${name}"`,
      diffPreview: {
        domainLabel: "Peta Pohon Persona",
        operationLabel: "Tambah Cabang Sub-Persona",
        riskLevel: sanitizedArgs.override_finance_mcp ? "sensitive" : "standard",
        changes: [
          { fieldLabel: "Induk", before: "-", after: parentPersona === "assistant" ? "Owner (Asisten)" : "Admin Toko" },
          { fieldLabel: "Nama Cabang", before: "-", after: name },
          { fieldLabel: "Mode KB", before: "-", after: kbMode === "custom_only" ? "Mandiri" : "Gabung Induk" },
        ],
      },
      sanitizedArgs,
      beforeSnapshot: null,
    };
  },
  async applyMutation(ctx, args) {
    const created = await createSubPersonaAction(ctx.tx, ctx.ownerId, args as any);
    return {
      afterSnapshot: { id: created.id, name: created.name, parent_persona: created.parent_persona },
      detailMessage: `Sub-persona "${created.name}" berhasil dibuat.`,
    };
  },
  async revertMutation(ctx, _before, after) {
    if (!after?.id) throw new Error("ID sub-persona hasil pembuatan tidak ditemukan untuk Undo.");
    await deleteSubPersonaAction(ctx.tx, ctx.ownerId, String(after.id));
    return { detailMessage: `Pembuatan sub-persona "${after.name || ""}" berhasil dibatalkan.` };
  },
};

import { assignTargetsToSubPersonaAction } from "../../../owner/personalisasi/sub-personas/actions/assign-targets-to-sub-persona.action";
import { getPersonaFactorTreeAction } from "../../../owner/personalisasi/sub-personas/actions/get-persona-factor-tree.action";
import type { CopilotToolDefinition } from "../tool.types";

export const subPersonaAssignTargetsTool: CopilotToolDefinition = {
  name: "sub_persona_assign_targets",
  tier: "write",
  targetDomain: "persona",
  traceLabel: "Menyiapkan penugasan nomor/grup ke Sub-Persona",
  description:
    "Mengusulkan penugasan, pelepasan, atau penggantian daftar kontak/grup (accessRuleIds) pada satu cabang Sub-Persona.",
  parameters: {
    type: "object",
    properties: {
      subPersonaId: { type: "string", description: "UUID sub-persona target" },
      accessRuleIds: {
        type: "array",
        items: { type: "string" },
        description: "Daftar UUID channel_access_rules (nomor/grup)",
      },
      mode: { type: "string", enum: ["assign", "unassign", "replace"] },
    },
    required: ["subPersonaId", "accessRuleIds"],
    additionalProperties: false,
  },
  async stageMutation(ctx, args) {
    const id = String(args.subPersonaId || "").trim();
    const ruleIds = Array.isArray(args.accessRuleIds)
      ? args.accessRuleIds.map((v: any) => String(v).trim()).filter(Boolean)
      : [];
    const mode =
      args.mode === "unassign" || args.mode === "replace" ? args.mode : "assign";

    const tree = await getPersonaFactorTreeAction(ctx.tx, ctx.ownerId);
    const sub =
      tree.roots.assistant.sub_personas.find((s) => s.id === id) ||
      tree.roots.admin.sub_personas.find((s) => s.id === id);
    if (!sub) throw new Error("Sub-persona tidak ditemukan.");

    const prevIds = sub.targets.map((t) => t.id);
    return {
      targetDomain: "persona",
      operationKind: "update",
      summaryTitle: `Atur Anggota Sub-Persona "${sub.name}"`,
      diffPreview: {
        domainLabel: "Peta Pohon Persona",
        operationLabel: `Penugasan Kontak/Grup (${mode})`,
        riskLevel: sub.parent_persona === "assistant" ? "sensitive" : "standard",
        changes: [
          {
            fieldLabel: "Cabang Target",
            before: `${prevIds.length} nomor/grup`,
            after: `${mode}: ${ruleIds.length} nomor/grup`,
          },
        ],
      },
      sanitizedArgs: { id, access_rule_ids: ruleIds, mode },
      beforeSnapshot: { id, prev_rule_ids: prevIds },
    };
  },
  async applyMutation(ctx, args) {
    const res = await assignTargetsToSubPersonaAction(ctx.tx, ctx.ownerId, args.id, {
      access_rule_ids: args.access_rule_ids,
      mode: args.mode,
    });
    return {
      afterSnapshot: res,
      detailMessage: `Penugasan anggota sub-persona selesai (${res?.updated_count ?? 0} target diperbarui).`,
    };
  },
  async revertMutation(ctx, before) {
    if (!before?.id) throw new Error("Snapshot anggota sebelumnya tidak tersedia.");
    await assignTargetsToSubPersonaAction(ctx.tx, ctx.ownerId, before.id, {
      access_rule_ids: before.prev_rule_ids || [],
      mode: "replace",
    });
    return { detailMessage: "Daftar anggota sub-persona dikembalikan seperti semula." };
  },
};

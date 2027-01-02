import { listSubPersonasAction } from "../../../owner/personalisasi/sub-personas/actions/list-sub-personas.action";
import { syncSubPersonaKbAction } from "../../../owner/personalisasi/sub-personas/actions/sync-sub-persona-kb.action";
import type { CopilotToolDefinition } from "../tool.types";

export const subPersonaSyncKbTool: CopilotToolDefinition = {
  name: "sub_persona_sync_kb",
  tier: "write",
  targetDomain: "persona",
  traceLabel: "Menyiapkan tautan KB & Live Sheet pada Sub-Persona",
  description:
    "Mengusulkan penyelarasan daftar entri Knowledge Base (kbIds) dan Live Spreadsheet (sheetSourceIds) yang terhubung ke satu cabang Sub-Persona.",
  parameters: {
    type: "object",
    properties: {
      subPersonaId: { type: "string", description: "UUID sub-persona target" },
      kbIds: { type: "array", items: { type: "string" } },
      sheetSourceIds: { type: "array", items: { type: "string" } },
    },
    required: ["subPersonaId"],
    additionalProperties: false,
  },
  async stageMutation(ctx, args) {
    const id = String(args.subPersonaId || "").trim();
    const list = await listSubPersonasAction(ctx.tx, ctx.ownerId);
    const sub = list.find((s) => s.id === id);
    if (!sub) throw new Error("Sub-persona tidak ditemukan.");

    const nextKbIds = Array.isArray(args.kbIds)
      ? args.kbIds.map((v: any) => String(v).trim()).filter(Boolean)
      : undefined;
    const nextSheetIds = Array.isArray(args.sheetSourceIds)
      ? args.sheetSourceIds.map((v: any) => String(v).trim()).filter(Boolean)
      : undefined;

    if (nextKbIds === undefined && nextSheetIds === undefined) {
      throw new Error("Sertakan minimal kbIds atau sheetSourceIds untuk diperbarui.");
    }

    return {
      targetDomain: "persona",
      operationKind: "update",
      summaryTitle: `Sinkronkan KB Sub-Persona "${sub.name}"`,
      diffPreview: {
        domainLabel: "Peta Pohon Persona",
        operationLabel: "Tautan KB & Live Sheet",
        changes: [
          {
            fieldLabel: "KB Teks Terhubung",
            before: `${sub.kb_ids.length} entri`,
            after: `${(nextKbIds ?? sub.kb_ids).length} entri`,
          },
          {
            fieldLabel: "Live Sheet Terhubung",
            before: `${sub.sheet_source_ids.length} sumber`,
            after: `${(nextSheetIds ?? sub.sheet_source_ids).length} sumber`,
          },
        ],
      },
      sanitizedArgs: { id, kb_ids: nextKbIds, sheet_source_ids: nextSheetIds },
      beforeSnapshot: { id, kb_ids: sub.kb_ids, sheet_source_ids: sub.sheet_source_ids },
    };
  },
  async applyMutation(ctx, args) {
    const res = await syncSubPersonaKbAction(ctx.tx, ctx.ownerId, args.id, {
      kb_ids: args.kb_ids,
      sheet_source_ids: args.sheet_source_ids,
    });
    return {
      afterSnapshot: res,
      detailMessage: "Tautan KB & Live Sheet sub-persona berhasil diperbarui.",
    };
  },
  async revertMutation(ctx, before) {
    if (!before?.id) throw new Error("Snapshot tautan KB sebelumnya tidak tersedia.");
    await syncSubPersonaKbAction(ctx.tx, ctx.ownerId, before.id, {
      kb_ids: before.kb_ids,
      sheet_source_ids: before.sheet_source_ids,
    });
    return { detailMessage: "Tautan KB & Live Sheet sub-persona dikembalikan ke versi sebelumnya." };
  },
};

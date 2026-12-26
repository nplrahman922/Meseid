import { listKnowledgeBase } from "../../../owner/kb/actions/list-kb.action";
import { deleteKnowledgeBase } from "../../../owner/kb/actions/delete-kb.action";
import { createKnowledgeBase } from "../../../owner/kb/actions/create-kb.action";
import type { CopilotToolDefinition } from "../tool.types";

export const deleteKbTool: CopilotToolDefinition = {
  name: "kb_delete_entry",
  tier: "write",
  targetDomain: "kb",
  traceLabel: "Menyiapkan penghapusan 1 entri Knowledge Base",
  description:
    "Mengusulkan penghapusan 1 entri Knowledge Base berdasarkan entryId (memerlukan konfirmasi owner).",
  parameters: {
    type: "object",
    properties: {
      entryId: { type: "string", description: "UUID entri KB yang akan dihapus" },
      reason: { type: "string", description: "Alasan singkat penghapusan" },
    },
    required: ["entryId"],
    additionalProperties: false,
  },
  async stageMutation(ctx, args) {
    const entryId = String(args.entryId || "").trim();
    const list = await listKnowledgeBase(ctx.tx, ctx.ownerId);
    const existing = list.find((item) => item.id === entryId);
    if (!existing) {
      throw new Error("Entri Knowledge Base tidak ditemukan pada akun Anda.");
    }

    return {
      targetDomain: "kb",
      operationKind: "delete",
      summaryTitle: `Hapus Entri KB: ${existing.title}`,
      diffPreview: {
        domainLabel: "Knowledge Base",
        operationLabel: "Hapus Entri",
        changes: [
          { fieldLabel: "Judul Dihapus", before: existing.title, after: "(Dihapus)" },
          { fieldLabel: "Isi Sebelumnya", before: existing.content.slice(0, 240) },
        ],
      },
      sanitizedArgs: { entryId, reason: String(args.reason || "Permintaan owner") },
      beforeSnapshot: {
        id: existing.id,
        title: existing.title,
        content: existing.content,
        category: existing.category,
        isInternal: existing.is_internal,
        sendAsSeparateBubble: existing.send_as_separate_bubble,
      },
    };
  },
  async applyMutation(ctx, args) {
    const deleted = await deleteKnowledgeBase(ctx.tx, ctx.ownerId, String(args.entryId));
    if (!deleted) {
      throw new Error("Entri Knowledge Base sudah tidak ditemukan.");
    }
    return {
      afterSnapshot: { deletedId: String(args.entryId) },
      detailMessage: "Entri Knowledge Base berhasil dihapus.",
    };
  },
  async revertMutation(ctx, before) {
    if (!before?.title || !before?.content) {
      throw new Error("Snapshot entri KB tidak tersedia untuk pemulihan.");
    }
    await createKnowledgeBase(ctx.tx, ctx.ownerId, {
      title: String(before.title),
      content: String(before.content),
      category: String(before.category || "faq"),
      is_internal: Boolean(before.isInternal ?? false),
      send_as_separate_bubble: Boolean(before.sendAsSeparateBubble ?? false),
    });
    return {
      detailMessage: `Entri Knowledge Base "${before.title}" berhasil dipulihkan kembali.`,
    };
  },
};

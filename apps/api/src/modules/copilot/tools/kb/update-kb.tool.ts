import { listKnowledgeBase } from "../../../owner/kb/actions/list-kb.action";
import { updateKnowledgeBase } from "../../../owner/kb/actions/update-kb.action";
import type { CopilotToolDefinition } from "../tool.types";
import type { CopilotDiffChangeItem } from "../../copilot.types";

export const updateKbTool: CopilotToolDefinition = {
  name: "kb_update_entry",
  tier: "write",
  targetDomain: "kb",
  traceLabel: "Menyiapkan pembaruan entri Knowledge Base",
  description:
    "Mengusulkan perubahan judul, kategori, atau isi pada 1 entri Knowledge Base yang sudah ada berdasarkan entryId.",
  parameters: {
    type: "object",
    properties: {
      entryId: { type: "string", description: "UUID entri KB yang akan diubah (dari kb_list_entries)" },
      title: { type: "string", description: "Judul baru (opsional)" },
      content: { type: "string", description: "Isi baru (opsional)" },
      category: { type: "string", description: "Kategori baru (opsional)" },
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

    const nextTitle = typeof args.title === "string" && args.title.trim() ? args.title.trim() : existing.title;
    const nextContent =
      typeof args.content === "string" && args.content.trim() ? args.content.trim() : existing.content;
    const nextCategory =
      typeof args.category === "string" && args.category.trim()
        ? args.category.trim()
        : existing.category;

    const changes: CopilotDiffChangeItem[] = [];
    if (nextTitle !== existing.title) {
      changes.push({ fieldLabel: "Judul Entri", before: existing.title, after: nextTitle });
    }
    if (nextCategory !== existing.category) {
      changes.push({ fieldLabel: "Kategori", before: existing.category, after: nextCategory });
    }
    if (nextContent !== existing.content) {
      changes.push({ fieldLabel: "Isi Pengetahuan", before: existing.content, after: nextContent });
    }
    if (changes.length === 0) {
      throw new Error("Tidak ada perubahan nilai pada entri Knowledge Base.");
    }

    return {
      targetDomain: "kb",
      operationKind: "update",
      summaryTitle: `Ubah Entri KB: ${existing.title}`,
      diffPreview: {
        domainLabel: "Knowledge Base",
        operationLabel: "Ubah Entri",
        changes,
      },
      sanitizedArgs: {
        entryId,
        title: nextTitle,
        content: nextContent,
        category: nextCategory,
      },
      beforeSnapshot: {
        id: existing.id,
        title: existing.title,
        content: existing.content,
        category: existing.category,
        isInternal: existing.is_internal,
      },
    };
  },
  async applyMutation(ctx, args) {
    const updated = await updateKnowledgeBase(ctx.tx, ctx.ownerId, String(args.entryId), {
      title: String(args.title),
      content: String(args.content),
      category: String(args.category),
    });
    if (!updated) {
      throw new Error("Entri Knowledge Base tidak ditemukan saat menerapkan perubahan.");
    }
    return {
      afterSnapshot: {
        id: updated.id,
        title: updated.title,
        content: updated.content,
        category: updated.category,
      },
      detailMessage: `Entri Knowledge Base "${updated.title}" berhasil diperbarui.`,
    };
  },
  async revertMutation(ctx, before) {
    if (!before?.id) {
      throw new Error("Snapshot awal entri KB tidak tersedia untuk Undo.");
    }
    await updateKnowledgeBase(ctx.tx, ctx.ownerId, String(before.id), {
      title: String(before.title),
      content: String(before.content),
      category: String(before.category),
    });
    return {
      detailMessage: `Entri Knowledge Base "${before.title}" dikembalikan ke versi sebelumnya.`,
    };
  },
};

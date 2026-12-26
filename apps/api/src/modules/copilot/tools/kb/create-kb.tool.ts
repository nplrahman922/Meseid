import { createKnowledgeBase } from "../../../owner/kb/actions/create-kb.action";
import { deleteKnowledgeBase } from "../../../owner/kb/actions/delete-kb.action";
import { resolveUnansweredQuestionAction } from "../../../owner/kb/actions/resolve-unanswered-question.action";
import type { CopilotToolDefinition } from "../tool.types";

export const createKbTool: CopilotToolDefinition = {
  name: "kb_create_entry",
  tier: "write",
  targetDomain: "kb",
  traceLabel: "Menyiapkan penambahan entri Knowledge Base",
  description:
    "Mengusulkan pembuatan 1 entri Knowledge Base baru untuk bisnis owner. Opsional dapat menandai unansweredQuestionId sebagai terselesaikan.",
  parameters: {
    type: "object",
    properties: {
      title: { type: "string", description: "Judul entri KB yang jelas dan singkat" },
      content: { type: "string", description: "Isi lengkap pengetahuan yang akan dibaca bot" },
      category: {
        type: "string",
        description: "Kategori seperti faq, produk, promo, layanan, lokasi (default faq)",
      },
      isInternal: {
        type: "boolean",
        description: "True jika hanya untuk asisten internal owner, false untuk bot pelanggan",
      },
      resolveUnansweredId: {
        type: "string",
        description: "UUID pertanyaan belum terjawab yang otomatis ditandai selesai (opsional)",
      },
    },
    required: ["title", "content"],
    additionalProperties: false,
  },
  async stageMutation(_ctx, args) {
    const title = String(args.title || "").trim();
    const content = String(args.content || "").trim();
    const category = String(args.category || "faq").trim() || "faq";
    const isInternal = Boolean(args.isInternal ?? false);
    const resolveUnansweredId =
      typeof args.resolveUnansweredId === "string" && args.resolveUnansweredId.trim()
        ? args.resolveUnansweredId.trim()
        : null;

    if (!title || !content) {
      throw new Error("Judul dan isi Knowledge Base wajib diisi.");
    }

    return {
      targetDomain: "kb",
      operationKind: "create",
      summaryTitle: `Tambah Entri KB: ${title}`,
      diffPreview: {
        domainLabel: "Knowledge Base",
        operationLabel: "Tambah Entri",
        changes: [
          { fieldLabel: "Judul Entri", after: title },
          { fieldLabel: "Kategori", after: category },
          { fieldLabel: "Isi Pengetahuan", after: content },
        ],
      },
      sanitizedArgs: { title, content, category, isInternal, resolveUnansweredId },
      beforeSnapshot: null,
    };
  },
  async applyMutation(ctx, args) {
    const created = await createKnowledgeBase(ctx.tx, ctx.ownerId, {
      title: String(args.title),
      content: String(args.content),
      category: String(args.category || "faq"),
      is_internal: Boolean(args.isInternal ?? false),
    });

    if (args.resolveUnansweredId) {
      await resolveUnansweredQuestionAction(
        ctx.tx,
        ctx.ownerId,
        String(args.resolveUnansweredId),
        created.id
      ).catch(() => null);
    }

    return {
      afterSnapshot: {
        id: created.id,
        title: created.title,
        content: created.content,
        category: created.category,
        isInternal: created.is_internal,
        resolveUnansweredId: args.resolveUnansweredId || null,
      },
      detailMessage: `Entri Knowledge Base "${created.title}" berhasil ditambahkan.`,
    };
  },
  async revertMutation(ctx, _before, after) {
    const createdId = after?.id ? String(after.id) : "";
    if (!createdId) {
      throw new Error("Snapshot ID entri KB baru tidak ditemukan untuk Undo.");
    }
    await deleteKnowledgeBase(ctx.tx, ctx.ownerId, createdId);
    if (after?.resolveUnansweredId) {
      await ctx.tx`
        UPDATE unanswered_questions
        SET resolved = false, resolved_by_kb_id = NULL, updated_at = now()
        WHERE owner_id = ${ctx.ownerId}::uuid AND id = ${String(after.resolveUnansweredId)}::uuid;
      `.catch(() => null);
    }
    return {
      detailMessage: `Penambahan entri KB "${after?.title || createdId}" berhasil diurungkan.`,
    };
  },
};

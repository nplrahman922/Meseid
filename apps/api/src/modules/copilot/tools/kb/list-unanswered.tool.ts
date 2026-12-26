import { listUnansweredQuestionsAction } from "../../../owner/kb/actions/list-unanswered-questions.action";
import type { CopilotToolDefinition } from "../tool.types";

export const listUnansweredKbTool: CopilotToolDefinition = {
  name: "kb_list_unanswered",
  tier: "read",
  targetDomain: "kb",
  traceLabel: "Membaca pertanyaan pelanggan yang belum terjawab",
  description:
    "Mengambil daftar pertanyaan pelanggan yang belum bisa dijawab bot agar owner dapat menambahkannya ke Knowledge Base.",
  parameters: {
    type: "object",
    properties: {
      resolved: {
        type: "boolean",
        description: "Default false (hanya pertanyaan yang belum terjawab)",
      },
      limit: {
        type: "number",
        description: "Maksimal jumlah pertanyaan yang dikembalikan (default 15, maks 25)",
      },
    },
    additionalProperties: false,
  },
  async executeRead(ctx, args) {
    const rows = await listUnansweredQuestionsAction(ctx.tx, ctx.ownerId, {
      resolved: typeof args.resolved === "boolean" ? args.resolved : false,
    });
    const maxItems = Math.min(25, Math.max(1, Number(args.limit) || 15));
    const items = rows.slice(0, maxItems).map((q) => ({
      id: q.id,
      question: q.question_text,
      timesAsked: q.times_asked,
      channel: q.channel || "whatsapp",
      resolved: q.resolved,
    }));
    return {
      summary: `Ditemukan ${rows.length} pertanyaan belum terjawab`,
      data: { total: rows.length, items },
    };
  },
};

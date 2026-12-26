import { listKnowledgeBase } from "../../../owner/kb/actions/list-kb.action";
import type { CopilotToolDefinition } from "../tool.types";

export const listKbTool: CopilotToolDefinition = {
  name: "kb_list_entries",
  tier: "read",
  targetDomain: "kb",
  traceLabel: "Membaca daftar Knowledge Base (milik Anda)",
  description:
    "Membaca daftar entri Knowledge Base milik owner saat ini. Dapat difilter dengan kata kunci pencarian atau kategori.",
  parameters: {
    type: "object",
    properties: {
      search: {
        type: "string",
        description: "Kata kunci opsional untuk menyaring judul atau isi KB",
      },
      category: {
        type: "string",
        description: "Kategori opsional seperti faq, produk, promo, lokasi, layanan",
      },
      limit: {
        type: "number",
        description: "Jumlah maksimal entri yang dikembalikan (default 20, maks 25)",
      },
    },
    additionalProperties: false,
  },
  async executeRead(ctx, args) {
    const all = await listKnowledgeBase(ctx.tx, ctx.ownerId, {
      category: typeof args.category === "string" ? args.category : undefined,
    });
    const keyword = typeof args.search === "string" ? args.search.trim().toLowerCase() : "";
    const filtered = keyword
      ? all.filter(
          (item) =>
            item.title.toLowerCase().includes(keyword) ||
            item.content.toLowerCase().includes(keyword) ||
            item.category.toLowerCase().includes(keyword)
        )
      : all;
    const maxItems = Math.min(25, Math.max(1, Number(args.limit) || 20));
    const items = filtered.slice(0, maxItems).map((item) => ({
      id: item.id,
      title: item.title,
      category: item.category,
      content: item.content.slice(0, 400),
      isInternal: item.is_internal,
    }));
    return {
      summary: `Membaca ${items.length} dari ${all.length} entri Knowledge Base`,
      data: { total: all.length, matched: filtered.length, items },
    };
  },
};

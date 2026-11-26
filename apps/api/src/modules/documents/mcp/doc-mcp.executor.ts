import { withOwnerContext } from "../../../db/client";
import { localizeBookingReplyText } from "../../chat/pipeline/booking-reply-formatter.util";
import { listDocumentsAction } from "../actions/list-documents.action";
import {
  stageDocCreateConfirmation,
  stageDocMutationConfirmation,
} from "../../finance/mcp/finance-export-doc-stager.helper";
import { resolveFinanceLocalization } from "../../finance/mcp/finance-reply-localizer";
import type { FinanceMcpContext, FinanceMcpExecutionResult } from "../../finance/mcp/finance-mcp.types";

/**
 * Eksekutor 3 Tool MCP Dokumen Umum (`doc_list_or_read`, `doc_create_from_template`, `doc_patch_or_revert`).
 * Mutasi `create`/`patch`/`revert` melewati Konfirmasi 2 Langkah (12 bahasa) + Redis Lock per `document_id`.
 */
export async function executeDocMcpTool(
  ctx: FinanceMcpContext,
  tool: "doc_list_or_read" | "doc_create_from_template" | "doc_patch_or_revert",
  args: Record<string, any>
): Promise<FinanceMcpExecutionResult> {
  if (tool === "doc_list_or_read") {
    const result = await withOwnerContext(ctx.ownerId, ctx.userId, async (tx) => {
      if (args.documentId) {
        const docs = await listDocumentsAction(tx, ctx.ownerId, { limit: 50 });
        const found = docs.find((d: any) => d.id === String(args.documentId));
        return { found: found || null, list: found ? [found] : [] };
      }
      const list = await listDocumentsAction(tx, ctx.ownerId, {
        kind: args.kind,
        q: args.q,
        limit: args.limit ?? 15,
      });
      return { found: null, list };
    });

    const locPlan = resolveFinanceLocalization({
      responseLanguage: ctx.responseLanguage,
      userMessage: ctx.userMessage,
    });

    let baseReply = "";
    if (args.documentId && !result.found) {
      baseReply = "Dokumen dengan ID tersebut tidak ditemukan atau bukan milik Anda.";
    } else if (result.found) {
      const d = result.found;
      const lines = (d.versions || []).slice(0, 5).map(
        (v: any) => `- v${v.version_no}: ${v.file_name || "file"} (${v.change_note || "tersimpan"})`
      );
      baseReply = `Dokumen **${d.title}** (v${d.latest_version_no}, jenis: ${d.kind})\nRiwayat versi:\n${lines.join("\n")}`;
    } else if (result.list.length === 0) {
      baseReply = "Belum ada dokumen yang cocok pada arsip Anda.";
    } else {
      const lines = result.list.map(
        (d: any, idx: number) => `${idx + 1}. **${d.title}** [${d.kind}] v${d.latest_version_no} (${d.sync_status})`
      );
      baseReply = `Daftar arsip dokumen (${result.list.length}):\n${lines.join("\n")}`;
    }

    const localizedReply =
      locPlan.fastLang !== "id" || locPlan.mode === "llm_translate"
        ? await localizeBookingReplyText({
            baseReply,
            fastLang: locPlan.fastLang,
            responseLanguage: ctx.responseLanguage,
            userMessage: ctx.userMessage,
          })
        : baseReply;

    return {
      handled: true,
      executedTool: tool,
      resultData: result.found ?? result.list,
      replyText: localizedReply,
    };
  }

  return withOwnerContext(ctx.ownerId, ctx.userId, async (tx) => {
    if (tool === "doc_create_from_template") {
      return stageDocCreateConfirmation(tx, ctx, args);
    }
    return stageDocMutationConfirmation(tx, ctx, args);
  });
}

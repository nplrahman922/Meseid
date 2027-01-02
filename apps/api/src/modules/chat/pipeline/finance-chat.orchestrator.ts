import { withOwnerContext } from "../../../db/client";
import type { ExtractedChatResponse } from "../../../adapters/ai/types";
import type { InboundMessageInput, OutboundChatAttachment } from "../chat.schema";
import type { ChannelOwnerResolution } from "./owner-resolver";
import {
  FINANCE_MCP_TOOL_DEFINITIONS,
  buildFinanceContractReminder,
  checkFinanceMcpGateWithOwnerTx,
  describePendingFinanceDraft,
  detectFinanceSkillTopics,
  executeFinanceMcpTool,
  findActiveFinancePendingAction,
  isShortFinanceDecisionMessage,
  processFinancePendingReply,
  sanitizeFinanceHallucinationReply,
  type FinanceMcpContext,
} from "../../finance";
import { bridgeOrBlockProLegacyBookkeeping } from "./finance-legacy-bridge.helper";

export function extractMcpToolName(financeMcpRaw: any): string {
  const mcpRaw = Array.isArray(financeMcpRaw) ? financeMcpRaw[0] : financeMcpRaw;
  return String(mcpRaw?.tool || mcpRaw?.function?.name || "");
}

export function formatMcpExecutionErrorReply(financeMcpRaw: any, errMessage?: string): string {
  const toolName = extractMcpToolName(financeMcpRaw);
  const errPrefix = toolName.startsWith("doc_")
    ? "Dokumen belum dapat diproses otomatis"
    : "Transaksi belum dapat dicatat otomatis";
  return `${errPrefix}: ${errMessage || "Data belum lengkap."}`;
}

export interface PreparedFinanceContext {
  injectedFinanceSkills?: string;
  financeTools?: any[];
  earlyBlockReply?: string;
  blockedReason?: string;
}

const STRONG_NON_OWNER_FINANCE_RE =
  /\b(spt|ntpn|pp\s*55|neraca|laba\s*rugi|rasio\s*der|ekspor\s+(?:pdf|excel|xlsx|laporan)|jurnal\s*umum|buku\s*kas)\b/i;

/**
 * Mengoordinasikan 3-Key Auth Gate, Dynamic Skill Injection, OCR/Disambiguasi Pending Actions,
 * eksekutor 7 Tool MCP `finance_*`, & Anti-Halusinasi koordinat sel di pipeline chat.
 */
export class FinanceChatOrchestrator {
  static async prepareContext(params: {
    owner: ChannelOwnerResolution;
    persona: "assistant" | "admin";
    isVerifiedOwnerSender: boolean;
    chatId: string;
    userMessage: string;
    hasPhotoAttachment?: boolean;
    responseLanguage?: string;
    allowFinanceMcp?: boolean;
  }): Promise<PreparedFinanceContext> {
    // Kunci 1: Mode admin atau sub-persona dengan override Finance MCP OFF tidak menerima skill MCP
    if (params.persona !== "assistant" || params.allowFinanceMcp === false) {
      return {};
    }

    const pendingRow = await withOwnerContext(params.owner.owner_id, params.owner.user_id, async (tx) => {
      return findActiveFinancePendingAction(tx, params.owner.owner_id, params.chatId);
    });

    let hasRecentFinanceContext = false;
    let hasRecentDocContext = false;
    if (!pendingRow) {
      await withOwnerContext(params.owner.owner_id, params.owner.user_id, async (tx) => {
        const recent = await tx<{ content: string }[]>`
          SELECT content
          FROM conversation_messages
          WHERE owner_id = ${params.owner.owner_id}::uuid
            AND persona = 'assistant'
          ORDER BY seq DESC
          LIMIT 4;
        `;
        hasRecentDocContext = recent.some((r) =>
          /\b(?:kwitansi|kuitansi|invoice|faktur|penawaran|quotation|receipt|dokumen|recipient\.name|dokumen belum dapat)\b/i.test(
            r.content || ""
          )
        );
        hasRecentFinanceContext =
          hasRecentDocContext ||
          recent.some((r) =>
            /\b(?:jurnal|neraca|aset|modal|utang|piutang|laporan|pembukuan|transaksi|JU-\d+|AST-\d+|KWT-\d+|INV-\d+)\b/i.test(
              r.content || ""
            )
          );
      });
    }

    const detected = detectFinanceSkillTopics({
      userMessage: params.userMessage,
      hasPhotoAttachment: params.hasPhotoAttachment,
      hasPendingFinanceAction: Boolean(pendingRow) || hasRecentFinanceContext,
      hasRecentDocContext,
    });

    // Kunci 1 & 2 (Opsi 1): Persona Assistant + Paket Pro Aktif -> semua pengirim di ruang/grup Asisten mendapat akses penuh financeTools.
    let extraContext = "";
    const gate = await withOwnerContext(params.owner.owner_id, params.owner.user_id, async (tx) => {
      const { evaluateFinanceMcpGate } = await import("../../finance/mcp/finance-mcp-gate.guard");
      const res = await evaluateFinanceMcpGate(tx, params.owner.owner_id, {
        persona: params.persona,
        isVerifiedOwner: params.isVerifiedOwnerSender,
        responseLanguage: params.responseLanguage,
        userMessage: params.userMessage,
      });
      const shouldLoadLedgerContext = Boolean(
        detected.shouldInject || pendingRow || hasRecentFinanceContext || hasRecentDocContext
      );
      if (res.allowed && shouldLoadLedgerContext) {
        const accs = await tx<{ code: string; name: string; type: string }[]>`
          SELECT code, name, type
          FROM accounts
          WHERE owner_id = ${params.owner.owner_id}::uuid AND active = true
          ORDER BY code ASC;
        `;
        if (accs.length > 0) {
          extraContext +=
            "\n\nDAFTAR AKUN COA USAHA INI (gunakan kode persis berikut):\n" +
            accs.map((a) => `- ${a.code}: ${a.name} (${a.type})`).join("\n");
        }

        const recentJournals = await tx<{ id: string; journal_number: string; tx_date: string; description: string; total_amount: number }[]>`
          SELECT ju.id::text AS id, ju.journal_number, to_char(ju.tx_date, 'YYYY-MM-DD') AS tx_date,
                 ju.description,
                 COALESCE((SELECT SUM(jb.debit) FROM jurnal_baris jb WHERE jb.journal_id = ju.id), 0)::float8 AS total_amount
          FROM jurnal_umum ju
          WHERE ju.owner_id = ${params.owner.owner_id}::uuid
            AND ju.kind = 'normal'
            AND NOT EXISTS (SELECT 1 FROM jurnal_umum rev WHERE rev.reverses_journal_id = ju.id)
          ORDER BY ju.created_at DESC
          LIMIT 8;
        `;
        if (recentJournals.length > 0) {
          extraContext +=
            "\n\nTRANSAKSI TERBARU USAHA INI (gunakan UUID sebagai targetId/journalId saat mengedit atau membatalkan):\n" +
            recentJournals
              .map((j) => `- targetId="${j.id}" | [${j.journal_number}] ${j.tx_date} | ${j.description} | Rp ${Math.round(j.total_amount)}`)
              .join("\n");
        }

        if (pendingRow) {
          const summaryDesc = describePendingFinanceDraft(pendingRow);
          extraContext +=
            `\n\nDRAF TRANSAKSI MENUNGGU KONFIRMASI (${pendingRow.type}): ${summaryDesc}.\n` +
            `- Jika pengirim menyetujui dalam kalimat apa pun (misal "ya tolong hapus itu", "setuju", "oke simpan", "lanjutkan"), WAJIB panggil \`finance_confirm_pending\` dengan {"decision": "confirm"} (JANGAN membuat draf ulang!).\n` +
            `- Jika pengirim membatalkan/menolak, panggil \`finance_confirm_pending\` dengan {"decision": "cancel"}.\n` +
            `- Jika pengirim justru menanyakan laporan/detail aset/jurnal sebelum memutuskan, jawab pertanyaannya memakai \`finance_query_report\`.`;
        }
      }
      return res;
    });

    if (!gate.allowed) {
      if (gate.reason === "PRO_REQUIRED" && (detected.isStrongFinanceIntent || params.hasPhotoAttachment || STRONG_NON_OWNER_FINANCE_RE.test(params.userMessage))) {
        return { earlyBlockReply: gate.denialMessage, blockedReason: gate.reason };
      }
      return {};
    }

    const baseSkills = detected.promptBlock || buildFinanceContractReminder();
    return {
      injectedFinanceSkills: `${baseSkills}${extraContext}`,
      financeTools: [...FINANCE_MCP_TOOL_DEFINITIONS],
    };
  }

  /**
   * Fast-path deterministik untuk balasan singkat ("Ya" / "Batal" / "nomor N") saat
   * draf pending keuangan menjadi draf terbaru di chat, agar langsung dieksekusi tanpa memanggil AI LLM lagi.
   */
  static async tryProcessPendingFastPath(params: {
    owner: ChannelOwnerResolution;
    payload: InboundMessageInput;
    persona: "assistant" | "admin";
    isVerifiedOwnerSender: boolean;
    userMessage: string;
    hasPhotoAttachment?: boolean;
    responseLanguage?: string;
  }) {
    if (params.persona !== "assistant" || params.hasPhotoAttachment) {
      return null;
    }
    if (!isShortFinanceDecisionMessage(params.userMessage)) {
      return null;
    }

    const ctx: FinanceMcpContext = {
      ownerId: params.owner.owner_id,
      userId: params.owner.user_id,
      persona: params.persona,
      isVerifiedOwner: params.isVerifiedOwnerSender,
      channel: params.payload.channel,
      chatId: params.payload.chat_id,
      senderId: params.payload.sender_id,
      senderName: params.payload.sender_name,
      responseLanguage: params.responseLanguage,
      userMessage: params.userMessage,
    };

    return processFinancePendingReply(ctx, params.userMessage, { requireLatestInChat: true });
  }

  static async executeAfterDiscussion(params: {
    owner: ChannelOwnerResolution;
    payload: InboundMessageInput;
    persona: "assistant" | "admin";
    isVerifiedOwnerSender: boolean;
    userMessage: string;
    draftReply: string;
    aiResult: ExtractedChatResponse;
    responseLanguage?: string;
  }): Promise<{
    handledByMcp: boolean;
    replyText: string;
    attachments?: OutboundChatAttachment[];
    blockedByGate?: boolean;
    disableLegacyBookkeeping?: boolean;
  }> {
    const ctx: FinanceMcpContext = {
      ownerId: params.owner.owner_id,
      userId: params.owner.user_id,
      persona: params.persona,
      isVerifiedOwner: params.isVerifiedOwnerSender,
      channel: params.payload.channel,
      chatId: params.payload.chat_id,
      senderId: params.payload.sender_id,
      senderName: params.payload.sender_name,
      responseLanguage: params.responseLanguage,
      userMessage: params.userMessage,
    };

    if (params.aiResult?.finance_mcp) {
      try {
        const mcpOutcome = await executeFinanceMcpTool(ctx, params.aiResult.finance_mcp);
        if (mcpOutcome.handled) {
          return {
            handledByMcp: true,
            replyText: mcpOutcome.replyText,
            attachments: mcpOutcome.attachments,
            blockedByGate: Boolean(mcpOutcome.blockedReason),
          };
        }

        const hasUsefulDraftReply = Boolean(
          params.draftReply?.trim() &&
            !params.draftReply.includes("Memproses perintah pembukuan")
        );
        if (mcpOutcome.blockedReason === "INVALID_CONTRACT") {
          const toolName = extractMcpToolName(params.aiResult?.finance_mcp);
          const fallbackHint = toolName.startsWith("doc_")
            ? "Jika ingin membuat atau memperbarui dokumen, mohon sertakan pihak penerima serta rincian item dan nominalnya ya."
            : "Jika gambar atau pesan ini ingin dicatat ke pembukuan, mohon sertakan nominal transaksi secara jelas ya.";
          const safeInvalid = hasUsefulDraftReply
            ? sanitizeFinanceHallucinationReply({
                replyText: params.draftReply,
                executedByBackend: false,
                responseLanguage: params.responseLanguage,
                blockFakeSaveClaims: params.aiResult?.intent !== "inquiry",
              })
            : { sanitized: false, replyText: "" };
          return {
            handledByMcp: true,
            disableLegacyBookkeeping: true,
            replyText:
              hasUsefulDraftReply && !safeInvalid.sanitized
                ? safeInvalid.replyText
                : safeInvalid.sanitized
                  ? safeInvalid.replyText
                  : `${mcpOutcome.replyText} ${fallbackHint}`,
          };
        }
      } catch (mcpErr: any) {
        return {
          handledByMcp: true,
          disableLegacyBookkeeping: true,
          replyText: formatMcpExecutionErrorReply(params.aiResult?.finance_mcp, mcpErr?.message),
        };
      }
    }

    if (params.persona === "assistant" && isShortFinanceDecisionMessage(params.userMessage)) {
      const pendingOutcome = await processFinancePendingReply(ctx, params.userMessage);
      if (pendingOutcome?.handled) {
        return {
          handledByMcp: true,
          replyText: pendingOutcome.replyText,
          attachments: pendingOutcome.attachments,
          blockedByGate: Boolean(pendingOutcome.blockedReason),
        };
      }
    }

    const bridged = await bridgeOrBlockProLegacyBookkeeping({
      ctx,
      userMessage: params.userMessage,
      aiResult: params.aiResult,
    });
    if (bridged.handledByMcp && bridged.replyText) {
      return {
        handledByMcp: true,
        disableLegacyBookkeeping: true,
        replyText: bridged.replyText,
        attachments: bridged.attachments,
        blockedByGate: bridged.blockedByGate,
      };
    }

    const hasValidLegacyTransactions = Boolean(
      params.aiResult?.schema_valid &&
        ((Array.isArray(params.aiResult?.transactions) && params.aiResult.transactions.length > 0) ||
          params.aiResult?.transaction)
    );
    const willPersistLegacy =
      params.persona === "assistant" &&
      !bridged.disableLegacyBookkeeping &&
      hasValidLegacyTransactions;

    const sanitized = sanitizeFinanceHallucinationReply({
      replyText: params.draftReply,
      executedByBackend: false,
      responseLanguage: params.responseLanguage,
      persona: params.persona,
      isVerifiedOwner: params.isVerifiedOwnerSender,
      blockFakeSaveClaims: !willPersistLegacy && params.aiResult?.intent !== "inquiry",
    });

    return {
      handledByMcp: false,
      disableLegacyBookkeeping: bridged.disableLegacyBookkeeping,
      replyText: sanitized.replyText,
    };
  }
}

import { withSystemContext } from "../../../db/client";
import { createModuleLogger } from "../../../logs";
import type { InboundMessageInput } from "../chat.schema";
import {
  HybridModerationEvaluator,
  type PendingHybridModeration,
} from "../moderation/hybrid-moderation.evaluator";
import { InspectContentAction } from "../moderation/inspect-content.action";
import { LexiconCacheLoader } from "../moderation/lexicon-cache.loader";
import type { ModerationCategory } from "../moderation/moderation.types";
import { isGroupTarget } from "./group-thread.util";
import { passesGroupTriggerGate } from "./group-trigger-evaluator";

const gateLogger = createModuleLogger("chat-access-gate");

export interface AccessGateResult {
  allowed: boolean;
  reason?: string;
  groupPersona?: "assistant" | "admin";
  effectivePersona?: "assistant" | "admin";
  isVerifiedOwner?: boolean;
  isModerationViolation?: boolean;
  moderationCategory?: ModerationCategory;
  moderationWarningReply?: string;
  moderationMatchedWord?: string;
  moderationDecisionSource?: "hard_block" | "ai_verified";
  moderationAiReason?: string;
}

export class AccessGate {
  /**
   * Memvalidasi apakah pesan diizinkan diproses oleh bot Meseid:
   * 1. Blokir (Blacklist): Nomor / Akun yang diblokir diabaikan seketika.
   * 2. Mode Whitelist: Jika customer_access_mode === 'whitelist', hanya kontak aktif yang diizinkan.
   * 3. Grup Whitelist & Trigger Gate: Grup harus aktif, dan mematuhi aturan pemicu (mention/reply).
   * 4. Auto-Discovery: Mencatat kontak & grup baru ke channel_access_rules.
   */
  static async evaluate(
    payload: InboundMessageInput,
    ownerId: string
  ): Promise<AccessGateResult> {
    const isGroup = isGroupTarget({
      chatType: payload.chat_type,
      chatId: payload.chat_id,
    });
    const targetId = isGroup ? payload.chat_id : payload.sender_id;
    const targetType = isGroup ? "group" : "number";
    const ruleDisplayName = isGroup
      ? payload.chat_title?.trim() || payload.chat_id
      : payload.sender_name || payload.sender_id;

    try {
      type GateTxOutcome = AccessGateResult | { pendingModeration: PendingHybridModeration };

      const txOutcome: GateTxOutcome = await withSystemContext(async (tx) => {
        // Ambil data pemilik toko & konfigurasi bot untuk identifikasi owner & moderasi multi-kanal
        const [ownerRow] = await tx<{
          phone: string | null;
          business_name: string | null;
          business_type: string | null;
        }[]>`
          SELECT phone, business_name, business_type FROM owners WHERE id = ${ownerId}::uuid LIMIT 1;
        `;
        const [botConfig] = await tx<{
          customer_access_mode: "open" | "whitelist";
          allowed_contacts?: any;
          banned_words?: any;
          group_moderation_enabled?: boolean;
          group_moderation_mode?: "smart_ai" | "strict";
          group_moderation_instructions?: string | null;
        }[]>`
          SELECT customer_access_mode, allowed_contacts, banned_words, group_moderation_enabled,
                 group_moderation_mode, group_moderation_instructions
          FROM bot_configs
          WHERE owner_id = ${ownerId}::uuid
          LIMIT 1;
        `;
        const cleanSender = payload.sender_id.replace(/[^0-9]/g, "");
        const cleanOwner = (ownerRow?.phone || "").replace(/[^0-9]/g, "");
        const normSender = cleanSender.startsWith("0") ? "62" + cleanSender.slice(1) : cleanSender;
        const normOwner = cleanOwner.startsWith("0") ? "62" + cleanOwner.slice(1) : cleanOwner;
        const isOwnerPhone = Boolean(payload.channel === "whatsapp" && normSender && normOwner && normSender === normOwner);

        const allowedContacts: string[] = Array.isArray(botConfig?.allowed_contacts)
          ? botConfig.allowed_contacts.map(String)
          : [];

        const isAllowedContact = allowedContacts.some((c) => {
          if (c === payload.sender_id) return true;
          const cleanC = c.replace(/[^0-9]/g, "");
          const normC = cleanC.startsWith("0") ? "62" + cleanC.slice(1) : cleanC;
          return Boolean(normC && normSender && normC === normSender);
        });

        const isVerifiedOwner = Boolean(isOwnerPhone || isAllowedContact || payload.is_from_me);

        // 1. Ambil aturan akses spesifik untuk target ini
        const [existingRule] = await tx<
          {
            id: string;
            status: "active" | "disabled" | "blocked";
            persona_mode: "assistant" | "admin";
            trigger_mode: "mention_or_reply" | "always";
          }[]
        >`
          SELECT id, status, persona_mode, trigger_mode
          FROM channel_access_rules
          WHERE owner_id = ${ownerId}::uuid
            AND channel = ${payload.channel}
            AND target_id = ${targetId}
          LIMIT 1;
        `;

        // A. Cek Blacklist (Nomor / Grup Diblokir; hanya akun privat owner yang terlindungi)
        if (existingRule && existingRule.status === "blocked" && (isGroup || !isVerifiedOwner)) {
          gateLogger.info(
            `Pesan dari ${targetType} '${targetId}' diabaikan karena status DIBLOKIR`,
            { channel: payload.channel, targetId }
          );
          return { allowed: false, reason: "blocked_contact" };
        }

        // B. Cek Konfigurasi Mode Global Owner ('open' vs 'whitelist')
        const globalMode = botConfig?.customer_access_mode || "open";

        // C. Penanganan Khusus Pesan Grup
        if (isGroup) {
          if (!existingRule) {
            // Auto-discovery grup baru: simpan dengan status 'disabled' (menunggu persetujuan owner di dashboard)
            await tx`
              INSERT INTO channel_access_rules (
                owner_id, channel, target_type, target_id, target_name, custom_label, status, persona_mode, trigger_mode, last_interaction_at
              )
              VALUES (
                ${ownerId}::uuid, ${payload.channel}, 'group', ${targetId}, ${ruleDisplayName}, 'Grup Usaha/Komunitas', 'disabled', 'admin', 'mention_or_reply', now()
              )
              ON CONFLICT (owner_id, channel, target_id) DO UPDATE
              SET last_interaction_at = now();
            `;

            gateLogger.info(`Grup baru terdeteksi: '${ruleDisplayName}' (${targetId}) - Menunggu aktivasi owner`);
            return { allowed: false, reason: "new_group_discovered_pending_approval" };
          }

          if (existingRule.status !== "active") {
            return { allowed: false, reason: "inactive_group" };
          }

          const refreshedTitle = payload.chat_title?.trim() || null;
          await tx`
            UPDATE channel_access_rules
            SET last_interaction_at = now(),
                target_name = COALESCE(${refreshedTitle}, target_name)
            WHERE id = ${existingRule.id}::uuid;
          `;

          const persona = existingRule.persona_mode || "admin";
          const passesTrigger = passesGroupTriggerGate(payload, existingRule.trigger_mode);
          const fallbackAllowedResult: AccessGateResult = passesTrigger
            ? {
                allowed: true,
                groupPersona: persona,
                effectivePersona: persona,
                isVerifiedOwner,
              }
            : { allowed: false, reason: "group_message_not_mention_or_reply" };

          // C.1 Moderasi Otomatis Konten Grup (SARA, Kasar, Spam, Kata Terlarang Owner)
          // Catatan: Berlaku untuk semua anggota grup termasuk Owner sesuai kebijakan bisnis;
          // jika group_moderation_enabled === false, seluruh pemeriksaan grup di-bypass.
          if (botConfig?.group_moderation_enabled !== false && payload.text) {
            const customBannedWords: string[] = Array.isArray(botConfig?.banned_words)
              ? botConfig.banned_words.map(String)
              : [];
            const activeLexicons = await LexiconCacheLoader.getActiveLexicons(tx);

            const moderation = InspectContentAction.execute({
              text: payload.text,
              senderName: payload.sender_name || payload.sender_id,
              isGroup: true,
              customBannedWords,
              lexicons: activeLexicons,
              moderationEnabled: true,
            });

            if (moderation.isViolation && moderation.warningReply && moderation.matchedWord && moderation.category) {
              const shouldVerifyWithAi =
                Boolean(moderation.requiresAiVerification) &&
                botConfig?.group_moderation_mode !== "strict";

              if (shouldVerifyWithAi) {
                return {
                  pendingModeration: {
                    text: payload.text,
                    quotedText: payload.quoted_text,
                    matchedWord: moderation.matchedWord,
                    category: moderation.category,
                    warningReply: moderation.warningReply,
                    senderName: payload.sender_name || payload.sender_id,
                    isGroup: true,
                    targetId,
                    channel: payload.channel,
                    businessName: ownerRow?.business_name || undefined,
                    businessType: ownerRow?.business_type || undefined,
                    customModerationInstructions: botConfig?.group_moderation_instructions,
                    customBannedWords,
                    fallbackAllowedResult,
                    groupPersona: persona,
                    effectivePersona: persona,
                    isVerifiedOwner,
                  },
                };
              }

              gateLogger.info(
                `Pelanggaran moderasi grup terdeteksi [${moderation.category}]: '${moderation.matchedWord}' oleh '${payload.sender_name || payload.sender_id}' di '${targetId}'`,
                { channel: payload.channel, targetId, category: moderation.category }
              );

              return {
                allowed: true,
                isModerationViolation: true,
                moderationCategory: moderation.category,
                moderationWarningReply: moderation.warningReply,
                moderationMatchedWord: moderation.matchedWord,
                moderationDecisionSource: "hard_block",
                groupPersona: persona,
                effectivePersona: persona,
                isVerifiedOwner,
              };
            }
          }

          return fallbackAllowedResult;
        }

        // D. Penanganan Kontak Personal (Mode Whitelist vs Open)
        const defaultPersona = isVerifiedOwner ? "assistant" : "admin";
        const defaultLabel = isVerifiedOwner ? "Owner / Pemilik" : "Pelanggan";

        if (globalMode === "whitelist") {
          if (!existingRule || existingRule.status !== "active") {
            // Auto-record kontak jika belum ada
            if (!existingRule) {
              await tx`
                INSERT INTO channel_access_rules (
                  owner_id, channel, target_type, target_id, target_name, custom_label, status, persona_mode, last_interaction_at
                )
                VALUES (
                  ${ownerId}::uuid, ${payload.channel}, 'number', ${targetId}, ${ruleDisplayName}, ${defaultLabel}, 'disabled', ${defaultPersona}, now()
                )
                ON CONFLICT (owner_id, channel, target_id) DO NOTHING;
              `;
            }
            return { allowed: false, reason: "whitelist_only" };
          }
        } else {
          // Mode 'open': Jika belum terdaftar, otomatis catat sebagai active
          if (!existingRule) {
            await tx`
              INSERT INTO channel_access_rules (
                owner_id, channel, target_type, target_id, target_name, custom_label, status, persona_mode, last_interaction_at
              )
              VALUES (
                ${ownerId}::uuid, ${payload.channel}, 'number', ${targetId}, ${ruleDisplayName}, ${defaultLabel}, 'active', ${defaultPersona}, now()
              )
              ON CONFLICT (owner_id, channel, target_id) DO UPDATE
              SET last_interaction_at = now();
            `;
          } else {
            await tx`
              UPDATE channel_access_rules
              SET last_interaction_at = now()
              WHERE id = ${existingRule.id}::uuid;
            `;
          }
        }

        // D.1 Moderasi Pesan Personal Pelanggan (Non-Owner)
        const personalAllowedResult: AccessGateResult = {
          allowed: true,
          effectivePersona: existingRule?.persona_mode || defaultPersona,
          isVerifiedOwner,
        };

        if (!isVerifiedOwner && payload.text) {
          const customBannedWords: string[] = Array.isArray(botConfig?.banned_words)
            ? botConfig.banned_words.map(String)
            : [];
          const activeLexicons = await LexiconCacheLoader.getActiveLexicons(tx);

          const personalModeration = InspectContentAction.execute({
            text: payload.text,
            senderName: payload.sender_name || ruleDisplayName,
            isGroup: false,
            customBannedWords,
            lexicons: activeLexicons,
            moderationEnabled: true,
          });

          if (
            personalModeration.isViolation &&
            personalModeration.warningReply &&
            personalModeration.matchedWord &&
            personalModeration.category
          ) {
            const shouldVerifyWithAi =
              Boolean(personalModeration.requiresAiVerification) &&
              botConfig?.group_moderation_mode !== "strict";

            if (shouldVerifyWithAi) {
              return {
                pendingModeration: {
                  text: payload.text,
                  quotedText: payload.quoted_text,
                  matchedWord: personalModeration.matchedWord,
                  category: personalModeration.category,
                  warningReply: personalModeration.warningReply,
                  senderName: payload.sender_name || ruleDisplayName,
                  isGroup: false,
                  targetId,
                  channel: payload.channel,
                  businessName: ownerRow?.business_name || undefined,
                  businessType: ownerRow?.business_type || undefined,
                  customModerationInstructions: botConfig?.group_moderation_instructions,
                  customBannedWords,
                  fallbackAllowedResult: personalAllowedResult,
                  effectivePersona: defaultPersona,
                  isVerifiedOwner,
                },
              };
            }

            return {
              allowed: true,
              isModerationViolation: true,
              moderationCategory: personalModeration.category,
              moderationWarningReply: personalModeration.warningReply,
              moderationMatchedWord: personalModeration.matchedWord,
              moderationDecisionSource: "hard_block",
              effectivePersona: defaultPersona,
              isVerifiedOwner,
            };
          }
        }

        return personalAllowedResult;
      });

      if ("pendingModeration" in txOutcome) {
        return await HybridModerationEvaluator.resolvePending(txOutcome.pendingModeration);
      }

      return txOutcome;
    } catch (err: any) {
      gateLogger.error("Gagal mengevaluasi access gate, akses ditolak (fail-closed)", err, {
        channel: payload.channel,
        targetId,
        ownerId,
      });
      return { allowed: false, reason: "access_gate_error" };
    }
  }
}

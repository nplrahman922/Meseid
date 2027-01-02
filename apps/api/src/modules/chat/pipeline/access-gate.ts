import { withSystemContext } from "../../../db/client";
import { createModuleLogger } from "../../../logs";
import type { InboundMessageInput } from "../chat.schema";
import type { ModerationAiCaller } from "../moderation/ai-context-verifier";
import { evaluateTextModerationAction } from "../moderation/evaluate-text-moderation.action";
import {
  HybridModerationEvaluator,
  type PendingHybridModeration,
} from "../moderation/hybrid-moderation.evaluator";
import { LexiconCacheLoader } from "../moderation/lexicon-cache.loader";
import {
  moderateInboundAudioAction,
  type AudioTranscribeFn,
  type PendingAudioModeration,
} from "../moderation/moderate-inbound-audio.action";
import type { ModerationCategory } from "../moderation/moderation.types";
import { isGroupTarget } from "./group-thread.util";
import { passesGroupTriggerGate } from "./group-trigger-evaluator";
import { PresetResolver } from "./preset-resolver";
import { loadAccessGateSubPersonaOverrides } from "./access-gate-sub-persona.helper";

const gateLogger = createModuleLogger("chat-access-gate");

export interface AccessGateResult {
  allowed: boolean;
  reason?: string;
  groupPersona?: "assistant" | "admin";
  effectivePersona?: "assistant" | "admin";
  subPersonaId?: string | null; bypassOperatingHours?: boolean;
  isVerifiedOwner?: boolean;
  isModerationViolation?: boolean;
  moderationCategory?: ModerationCategory;
  moderationWarningReply?: string;
  moderationMatchedWord?: string;
  moderationDecisionSource?: "hard_block" | "ai_verified";
  moderationAiReason?: string;
  moderatedText?: string;
  preTranscribedAudioText?: string;
}

export interface AccessGateEvaluateOptions {
  supportsAudio?: boolean;
  transcribeFn?: AudioTranscribeFn;
  aiCaller?: ModerationAiCaller;
}

export class AccessGate {
  /** Evaluates blacklist, whitelist, group trigger gate, moderation, and auto-discovery. */
  static async evaluate(
    payload: InboundMessageInput,
    ownerId: string,
    options?: AccessGateEvaluateOptions
  ): Promise<AccessGateResult> {
    const isGroup = isGroupTarget({ chatType: payload.chat_type, chatId: payload.chat_id });
    const targetId = isGroup ? payload.chat_id : payload.sender_id;
    const targetType = isGroup ? "group" : "number";
    const ruleDisplayName = isGroup ? payload.chat_title?.trim() || payload.chat_id : payload.sender_name || payload.sender_id;

    try {
      type GateTxOutcome =
        | AccessGateResult
        | { pendingModeration: PendingHybridModeration }
        | { pendingAudioModeration: PendingAudioModeration };

      const audioAtt = payload.attachments?.find(
        (a) => Boolean(a.data_base64) && (a.file_type === "audio" || a.mime_type?.startsWith("audio/"))
      );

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
          gateLogger.info(`Pesan dari ${targetType} '${targetId}' diabaikan (DIBLOKIR)`, { channel: payload.channel, targetId });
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
            const refreshedTitle = payload.chat_title?.trim() || null;
            await tx`
              UPDATE channel_access_rules
              SET last_interaction_at = now(),
                  target_name = COALESCE(${refreshedTitle}, target_name),
                  updated_at = now()
              WHERE id = ${existingRule.id}::uuid;
            `;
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
          const subOv = await loadAccessGateSubPersonaOverrides(tx, ownerId, payload.channel, targetId);
          const groupModEnabled = subOv.overrideModeration !== null ? subOv.overrideModeration : botConfig?.group_moderation_enabled !== false;
          const fallbackAllowedResult: AccessGateResult = passesTrigger
            ? {
                allowed: true,
                groupPersona: persona,
                effectivePersona: persona,
                subPersonaId: subOv.subPersonaId, bypassOperatingHours: subOv.bypassOperatingHours,
                isVerifiedOwner,
              }
            : { allowed: false, reason: "group_message_not_mention_or_reply" };

          // C.1 Moderasi Otomatis Konten Grup (SARA, Kasar, Spam, Kata Terlarang Owner)
          if (groupModEnabled && payload.text) {
            const textOutcome = await evaluateTextModerationAction({
              tx,
              text: payload.text,
              payload,
              isGroup: true,
              targetId,
              ruleDisplayName,
              ownerRow,
              botConfig,
              fallbackAllowedResult,
              groupPersona: persona,
              effectivePersona: persona,
              isVerifiedOwner,
            });
            if (textOutcome) {
              if ("isModerationViolation" in textOutcome && textOutcome.isModerationViolation) {
                gateLogger.info(
                  `Pelanggaran moderasi grup terdeteksi [${textOutcome.moderationCategory}]: '${textOutcome.moderationMatchedWord}' oleh '${payload.sender_name || payload.sender_id}' di '${targetId}'`,
                  { channel: payload.channel, targetId, category: textOutcome.moderationCategory }
                );
              }
              return textOutcome;
            }
          }

          if (groupModEnabled && audioAtt?.data_base64) {
            const customBannedWords: string[] = Array.isArray(botConfig?.banned_words)
              ? botConfig.banned_words.map(String)
              : [];
            const activeLexicons = await LexiconCacheLoader.getActiveLexicons(tx);
            return {
              pendingAudioModeration: {
                audioBase64: audioAtt.data_base64,
                mimeType: audioAtt.mime_type,
                payload,
                isGroup: true,
                targetId,
                ruleDisplayName,
                customBannedWords,
                activeLexicons,
                moderationMode: botConfig?.group_moderation_mode === "strict" ? "strict" : "smart_ai",
                customModerationInstructions: botConfig?.group_moderation_instructions,
                businessName: ownerRow?.business_name || undefined,
                businessType: ownerRow?.business_type || undefined,
                fallbackAllowedResult,
                groupPersona: persona,
                effectivePersona: persona,
                isVerifiedOwner,
              },
            };
          }

          return fallbackAllowedResult;
        }

        // D. Penanganan Kontak Personal (Mode Whitelist vs Open)
        const defaultPersona = isVerifiedOwner ? "assistant" : "admin";
        const defaultLabel = isVerifiedOwner ? "Owner / Pemilik" : "Pelanggan";

        if (isVerifiedOwner) {
          // Pemilik bisnis terverifikasi selalu diizinkan (tidak pernah terkunci mode whitelist)
          await tx`
            INSERT INTO channel_access_rules (
              owner_id, channel, target_type, target_id, target_name, custom_label, status, persona_mode, last_interaction_at
            )
            VALUES (
              ${ownerId}::uuid, ${payload.channel}, 'number', ${targetId}, ${ruleDisplayName}, 'Owner / Pemilik', 'active', 'assistant', now()
            )
            ON CONFLICT (owner_id, channel, target_id) DO UPDATE
            SET status = 'active', persona_mode = 'assistant', last_interaction_at = now(), updated_at = now();
          `;
        } else if (globalMode === "whitelist") {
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
        const subOvPersonal = await loadAccessGateSubPersonaOverrides(tx, ownerId, payload.channel, targetId);
        const personalModEnabled = subOvPersonal.overrideModeration !== false;
        const personalAllowedResult: AccessGateResult = {
          allowed: true,
          effectivePersona: existingRule?.persona_mode || defaultPersona,
          subPersonaId: subOvPersonal.subPersonaId, bypassOperatingHours: subOvPersonal.bypassOperatingHours,
          isVerifiedOwner,
        };

        if (!isVerifiedOwner && personalModEnabled && payload.text) {
          const textOutcome = await evaluateTextModerationAction({
            tx,
            text: payload.text,
            payload,
            isGroup: false,
            targetId,
            ruleDisplayName,
            ownerRow,
            botConfig,
            fallbackAllowedResult: personalAllowedResult,
            effectivePersona: existingRule?.persona_mode || defaultPersona,
            isVerifiedOwner,
          });
          if (textOutcome) return textOutcome;
        }

        if (!isVerifiedOwner && personalModEnabled && audioAtt?.data_base64) {
          const customBannedWords: string[] = Array.isArray(botConfig?.banned_words)
            ? botConfig.banned_words.map(String)
            : [];
          const activeLexicons = await LexiconCacheLoader.getActiveLexicons(tx);
          return {
            pendingAudioModeration: {
              audioBase64: audioAtt.data_base64,
              mimeType: audioAtt.mime_type,
              payload,
              isGroup: false,
              targetId,
              ruleDisplayName,
              customBannedWords,
              activeLexicons,
              moderationMode: botConfig?.group_moderation_mode === "strict" ? "strict" : "smart_ai",
              customModerationInstructions: botConfig?.group_moderation_instructions,
              businessName: ownerRow?.business_name || undefined,
              businessType: ownerRow?.business_type || undefined,
              fallbackAllowedResult: personalAllowedResult,
              effectivePersona: existingRule?.persona_mode || defaultPersona,
              isVerifiedOwner,
            },
          };
        }

        return personalAllowedResult;
      });

      if ("pendingModeration" in txOutcome) {
        return await HybridModerationEvaluator.resolvePending(txOutcome.pendingModeration, options?.aiCaller);
      }

      if ("pendingAudioModeration" in txOutcome) {
        const audioPending = txOutcome.pendingAudioModeration;
        const supportsAudio =
          options?.supportsAudio ??
          (await PresetResolver.resolveRuntimePreset(ownerId, audioPending.effectivePersona || "admin"))
            .supports_audio;
        if (!supportsAudio) {
          return audioPending.fallbackAllowedResult;
        }
        return await moderateInboundAudioAction(audioPending, {
          transcribeFn: options?.transcribeFn,
          aiCaller: options?.aiCaller,
        });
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

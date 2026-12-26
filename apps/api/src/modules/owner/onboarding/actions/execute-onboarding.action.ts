import { Tx } from "../../../../db/client";
import { encryptBytes } from "../../../../lib/crypto";
import { compilePersonaPrompt } from "../../personalisasi/personalisasi.model";
import { batchInsertKnowledgeBase } from "../../kb/kb.model";
import { SubmitOnboardingInput } from "../onboarding.types";
import { normalizeOwnerTimezone } from "../../../chat/pipeline/schedule-timezone.util";
import { normalizeTelegramBotTokenInput } from "../../../bot/helpers/telegram-token-input.helper";
import { releaseStaleChannelConnectionAction } from "../../../bot/actions/release-stale-channel-connection.action";

/**
 * Operasi Transaksi Eksekusi Onboarding lengkap:
 * Menyimpan profil bisnis, bot_configs persona, koneksi bot, dan clean sync knowledge base.
 */
export async function executeOnboardingTransaction(
  tx: Tx,
  ownerId: string,
  input: SubmitOnboardingInput
): Promise<{
  ownerId: string;
  businessName: string;
  businessType: string;
  onboardingCompleted: boolean;
  kbCount: number;
}> {
  const normalizedTimezone = input.timezone?.trim()
    ? normalizeOwnerTimezone(input.timezone.trim())
    : null;

  // 1. Update owner identity
  const [updatedOwner] = await tx`
    UPDATE owners
    SET business_name = ${input.businessName.trim()},
        owner_name = ${input.userName?.trim() || null},
        business_type = ${input.businessType},
        custom_business_type = ${input.customCategory?.trim() || null},
        business_description = ${input.businessDescription?.trim() || null},
        phone = ${input.ownerPhone?.trim() || null},
        timezone = COALESCE(${normalizedTimezone}, timezone),
        onboarding_completed = true,
        onboarding_offer_pending = false,
        updated_at = now()
    WHERE id = ${ownerId}::uuid
    RETURNING id, business_name, business_type;
  `;

  // 2. Upsert connected bots if any (1 kanal aktif per owner + anti-duplikasi & enkripsi token Telegram)
  if (input.connectedBots && input.connectedBots.length > 0) {
    for (const bot of input.connectedBots) {
      if (!bot.externalAccountId) continue;
      const rawAccountId = bot.externalAccountId.trim();
      if (!rawAccountId) continue;

      if (bot.channel === "whatsapp") {
        const resolvedSessionRef =
          bot.sessionRef && bot.sessionRef !== "default"
            ? bot.sessionRef
            : `owner_${ownerId.replace(/-/g, "_")}`;

        // Jika nomor bot WA asli hasil scan QR sudah terdaftar aktif untuk owner ini,
        // JANGAN sisipkan baris duplikat memakai ownerPhone (nomor pribadi owner).
        const existingOwnerWa = await tx<{ id: string }[]>`
          SELECT id FROM channel_connections
          WHERE owner_id = ${ownerId}::uuid
            AND channel = 'whatsapp'
            AND status = 'connected'
          ORDER BY updated_at DESC
          LIMIT 1;
        `;

        if (existingOwnerWa.length > 0) {
          await tx`
            UPDATE channel_connections
            SET session_ref = COALESCE(session_ref, ${resolvedSessionRef}),
                updated_at = now()
            WHERE id = ${existingOwnerWa[0].id}::uuid;
          `;
          await tx`
            DELETE FROM channel_connections
            WHERE owner_id = ${ownerId}::uuid
              AND channel = 'whatsapp'
              AND id != ${existingOwnerWa[0].id}::uuid;
          `;
          continue;
        }

        const cleanWaId = rawAccountId.replace(/[^0-9]/g, "") || rawAccountId;
        const conflictWa = await tx<{ owner_id: string }[]>`
          SELECT owner_id FROM channel_connections
          WHERE channel = 'whatsapp'
            AND status = 'connected'
            AND external_account_id = ${cleanWaId}
          LIMIT 1;
        `;
        if (conflictWa.length > 0 && conflictWa[0].owner_id !== ownerId) {
          throw new Error(
            "Nomor WhatsApp ini sudah terdaftar aktif pada akun bisnis lain. Silakan putuskan koneksi dari akun sebelumnya terlebih dahulu."
          );
        }

        await tx`
          DELETE FROM channel_connections
          WHERE owner_id = ${ownerId}::uuid
            AND channel = 'whatsapp'
            AND external_account_id != ${cleanWaId};
        `;

        await releaseStaleChannelConnectionAction({
          channel: "whatsapp",
          externalAccountId: cleanWaId,
          currentOwnerId: ownerId,
        });

        await tx`
          INSERT INTO channel_connections (owner_id, channel, external_account_id, status, session_ref)
          VALUES (${ownerId}::uuid, 'whatsapp', ${cleanWaId}, 'connected', ${resolvedSessionRef})
          ON CONFLICT (channel, external_account_id) DO UPDATE
          SET status = 'connected',
              session_ref = COALESCE(${resolvedSessionRef}, channel_connections.session_ref),
              updated_at = now();
        `;
        continue;
      }

      // Telegram: selalu simpan botId numerik di external_account_id & enkripsi token di credentials_enc
      const normalizedTg = normalizeTelegramBotTokenInput(rawAccountId);
      const cleanTgId = normalizedTg.botIdPrefix || rawAccountId;
      const encryptedTgToken = normalizedTg.token ? encryptBytes(normalizedTg.token) : null;
      const resolvedTgSessionRef =
        bot.sessionRef || (normalizedTg.botIdPrefix ? `session_tg_${normalizedTg.botIdPrefix}` : null);

      const conflictTg = await tx<{ owner_id: string }[]>`
        SELECT owner_id FROM channel_connections
        WHERE channel = 'telegram'
          AND status = 'connected'
          AND (
            external_account_id = ${cleanTgId}
            OR external_account_id LIKE ${cleanTgId + ":%"}
          )
        LIMIT 1;
      `;
      if (conflictTg.length > 0 && conflictTg[0].owner_id !== ownerId) {
        throw new Error(
          "Bot Telegram ini sudah terdaftar aktif pada akun bisnis lain. Silakan putuskan koneksi dari akun sebelumnya terlebih dahulu."
        );
      }

      await tx`
        DELETE FROM channel_connections
        WHERE owner_id = ${ownerId}::uuid
          AND channel = 'telegram'
          AND external_account_id != ${cleanTgId};
      `;

      await releaseStaleChannelConnectionAction({
        channel: "telegram",
        externalAccountId: cleanTgId,
        currentOwnerId: ownerId,
      });

      await tx`
        INSERT INTO channel_connections (
          owner_id,
          channel,
          external_account_id,
          status,
          session_ref,
          credentials_enc
        )
        VALUES (
          ${ownerId}::uuid,
          'telegram',
          ${cleanTgId},
          'connected',
          ${resolvedTgSessionRef},
          ${encryptedTgToken}
        )
        ON CONFLICT (channel, external_account_id) DO UPDATE
        SET status = 'connected',
            session_ref = COALESCE(${resolvedTgSessionRef}, channel_connections.session_ref),
            credentials_enc = COALESCE(${encryptedTgToken}, channel_connections.credentials_enc),
            updated_at = now();
      `;
    }
  }

  // 3. Compile and update bot configurations
  if (input.personalization) {
    const p = input.personalization;
    let adminPrompt = p.adminPersonaPrompt;
    let assistantPrompt = p.assistantPersonaPrompt;

    if (!adminPrompt || !assistantPrompt) {
      const compiled = compilePersonaPrompt({
        businessName: input.businessName,
        businessType: input.businessType,
        customCategory: input.customCategory,
        businessDescription: input.businessDescription,
        speakingStyles: p.speakingStyles,
        customRules: p.customRules,
        assistantSpeakingStyles: p.assistantSpeakingStyles,
        assistantCustomRules: p.assistantCustomRules,
      });
      if (!adminPrompt) adminPrompt = compiled.adminPersonaPrompt;
      if (!assistantPrompt) assistantPrompt = compiled.assistantPersonaPrompt;
    }

    const adminBotName = p.botName?.trim() || "Admin Toko";
    const assistantBotName = p.assistantBotName?.trim() || "Asisten Bisnis";
    const adminLanguage = p.storeLanguage?.trim() || "auto";
    const assistantLanguage = p.assistantLanguage?.trim() || "auto";

    await tx`
      INSERT INTO bot_configs (
        owner_id,
        admin_bot_name,
        assistant_bot_name,
        admin_persona_prompt,
        assistant_persona_prompt,
        admin_language,
        assistant_language,
        auto_reply_enabled
      )
      VALUES (
        ${ownerId}::uuid,
        ${adminBotName},
        ${assistantBotName},
        ${adminPrompt},
        ${assistantPrompt},
        ${adminLanguage},
        ${assistantLanguage},
        true
      )
      ON CONFLICT (owner_id) DO UPDATE
      SET admin_bot_name = ${adminBotName},
          assistant_bot_name = ${assistantBotName},
          admin_persona_prompt = ${adminPrompt},
          assistant_persona_prompt = ${assistantPrompt},
          admin_language = ${adminLanguage},
          assistant_language = ${assistantLanguage},
          auto_reply_enabled = true,
          updated_at = now();
    `;
  }

  // 4. Clean Sync Knowledge Base (Anti-Menumpuk)
  let kbCount = 0;
  if (Array.isArray(input.knowledgeBase)) {
    await tx`DELETE FROM knowledge_base WHERE owner_id = ${ownerId}::uuid;`;

    const validKbItems = input.knowledgeBase.filter(
      (item) => item.title && item.title.trim().length > 0 && item.content && item.content.trim().length > 0
    );
    if (validKbItems.length > 0) {
      const inserted = await batchInsertKnowledgeBase(tx, ownerId, validKbItems);
      kbCount = inserted.length;
    }
  }

  return {
    ownerId: updatedOwner.id,
    businessName: updatedOwner.business_name,
    businessType: updatedOwner.business_type,
    onboardingCompleted: true,
    kbCount,
  };
}

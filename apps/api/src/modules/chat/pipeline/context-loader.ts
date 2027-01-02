import { withOwnerContext } from "../../../db/client";
import { formatIndoDateRange } from "./schedule-format.util";
import { normalizeOwnerTimezone } from "./schedule-timezone.util";
import { resolveOwnerSalutation } from "./owner-salutation.resolver";
import { normalizeReminderConfig } from "../../owner/jadwal/actions/get-reminder-settings.action";
import { normalizeCustomerBookingConfig } from "../../owner/jadwal/actions/get-booking-settings.action";
import { formatReminderSummaryLine } from "./schedule-reply-template.util";
import { formatBusinessHoursForPrompt } from "./business-hours-context.formatter";
import { findScopedPendingScheduleAction } from "./schedule-draft-scope.helper";
import { findScopedCustomerBookingDraft } from "./booking-draft-scope.helper";
import { KbSheetContextLoader } from "./kb-sheet-context.loader";
import { loadSubPersonaById, resolveEffectivePersonaConfig } from "./effective-persona.resolver";
import { loadScopedKbSheetSources, loadScopedKnowledgeBaseRows } from "./kb-scope-query.helper";
import type { KbSheetSourceRecord } from "../../owner/kb/sheets/kb-sheet.types";
import type { ChannelOwnerResolution } from "./owner-resolver";

export interface LoadedChatContext {
  botName?: string;
  customPersonaPrompt?: string;
  knowledgeBaseContext?: string;
  responseLanguage?: string;
  ownerSalutation?: string;
  defaultReminderLabel?: string;
  hasKbMedia?: boolean;
  multiBubbleReplyEnabled?: boolean;
  financeMcpEnabled?: boolean;
  scopeMode?: "business_only" | "flexible_general";
  subPersonaId?: string | null;
  subPersonaName?: string | null;
}

export class ContextLoader {
  /**
   * Mengambil nama bot, persona prompt, preferensi bahasa, basis pengetahuan, serta ringkasan jadwal 14 hari ke depan.
   * Multi-tenant RLS compliance: query dijalankan di dalam withOwnerContext.
   */
  static async loadChatContext(
    owner: ChannelOwnerResolution,
    isOwner: boolean,
    options?: {
      channel?: "whatsapp" | "telegram" | "web";
      isGroup?: boolean;
      chatId?: string;
      senderId?: string;
      userMessage?: string;
      subPersonaId?: string | null;
    }
  ): Promise<LoadedChatContext> {
    const isGroup = Boolean(options?.isGroup);
    const channel = options?.channel || "whatsapp";
    const chatId = options?.chatId?.trim();
    const senderId = options?.senderId?.trim();
    let botName: string | undefined;
    let customPersonaPrompt: string | undefined;
    let knowledgeBaseContext: string | undefined;
    let responseLanguage: string | undefined;
    let ownerSalutation: string | undefined;
    let defaultReminderLabel: string | undefined;
    let hasKbMedia = false;
    let multiBubbleReplyEnabled = true;
    let financeMcpEnabled = isOwner;
    let scopeMode: "business_only" | "flexible_general" = isOwner ? "flexible_general" : "business_only";
    let resolvedSubPersonaId: string | null = null;
    let resolvedSubPersonaName: string | null = null;
    let activeSheetSources: KbSheetSourceRecord[] = [];
    const kbParts: string[] = [];

    const tz = normalizeOwnerTimezone(owner.owner_timezone);

    await withOwnerContext(owner.owner_id, owner.user_id, async (tx) => {
      const [botConfig] = await tx<{
        assistant_bot_name: string | null;
        admin_bot_name: string | null;
        admin_persona_prompt: string | null;
        assistant_persona_prompt: string | null;
        admin_language: string | null;
        assistant_language: string | null;
        schedule_reminder_config: any;
        customer_booking_config: any;
        business_hours: any;
        multi_bubble_reply_enabled?: boolean | null;
        group_moderation_enabled?: boolean | null;
      }[]>`
        SELECT assistant_bot_name, admin_bot_name, admin_persona_prompt, assistant_persona_prompt,
               admin_language, assistant_language, schedule_reminder_config, customer_booking_config,
               business_hours, multi_bubble_reply_enabled, group_moderation_enabled
        FROM bot_configs
        WHERE owner_id = ${owner.owner_id}::uuid
        LIMIT 1;
      `;

      const bookingCfg = normalizeCustomerBookingConfig(
        botConfig?.customer_booking_config ?? owner.customer_booking_config
      );

      const subPersona = await loadSubPersonaById(tx, owner.owner_id, options?.subPersonaId);
      const effectivePersona = resolveEffectivePersonaConfig({
        persona: isOwner ? "assistant" : "admin",
        rootConfig: botConfig
          ? { ...botConfig, booking_enabled: bookingCfg.enabled }
          : { booking_enabled: bookingCfg.enabled },
        subPersona,
      });

      botName = effectivePersona.botName;
      customPersonaPrompt = effectivePersona.customPersonaPrompt;
      responseLanguage = effectivePersona.responseLanguage;
      multiBubbleReplyEnabled = effectivePersona.multiBubbleReplyEnabled;
      financeMcpEnabled = effectivePersona.financeMcpEnabled;
      scopeMode = effectivePersona.scopeMode;
      resolvedSubPersonaId = effectivePersona.subPersonaId;
      resolvedSubPersonaName = effectivePersona.subPersonaName;

      if (botConfig) {
        ownerSalutation = resolveOwnerSalutation({
          assistantPersonaPrompt: botConfig.assistant_persona_prompt,
          ownerName: owner.owner_name,
        });
        const remCfg = normalizeReminderConfig(botConfig.schedule_reminder_config);
        defaultReminderLabel = formatReminderSummaryLine({
          leadMinutes: remCfg.enabled ? remCfg.lead_minutes : [],
          notifyOnStart: remCfg.enabled && remCfg.notify_on_start,
          isCustomOverride: false,
        });
      } else {
        ownerSalutation = resolveOwnerSalutation({
          assistantPersonaPrompt: owner.assistant_persona_prompt,
          ownerName: owner.owner_name,
        });
        defaultReminderLabel = "10 menit sebelumnya (Default) + tepat jam mulai";
      }

      const kbRows = await loadScopedKnowledgeBaseRows(
        tx,
        owner.owner_id,
        isOwner,
        effectivePersona.subPersonaId,
        effectivePersona.kbInheritanceMode
      );

      let kbMediaRows: Array<{ kb_id: string; file_name: string; alt_description: string | null }> = [];
      if (kbRows.length > 0) {
        const regRows = await tx<{ exists: string | null }[]>`
          SELECT to_regclass('public.knowledge_base_media')::text AS exists;
        `;
        if (Array.isArray(regRows) && regRows[0]?.exists) {
          kbMediaRows = await tx<{ kb_id: string; file_name: string; alt_description: string | null }[]>`
            SELECT kb_id, file_name, alt_description
            FROM knowledge_base_media
            WHERE owner_id = ${owner.owner_id}::uuid
            ORDER BY sort_order ASC, created_at ASC;
          `;
        }
      }
      const mediaByKbId = new Map<string, Array<{ file_name: string; alt_description: string | null }>>();
      if (Array.isArray(kbMediaRows)) {
        for (const m of kbMediaRows) {
          const list = mediaByKbId.get(m.kb_id) || [];
          list.push(m);
          mediaByKbId.set(m.kb_id, list);
        }
      }

      activeSheetSources = await loadScopedKbSheetSources(
        tx,
        owner.owner_id,
        isOwner,
        effectivePersona.subPersonaId,
        effectivePersona.kbInheritanceMode
      );

      const isIsolatedCustomOnly =
        Boolean(effectivePersona.subPersonaId) &&
        effectivePersona.kbInheritanceMode === "custom_only";
      const effectiveBookingEnabled = effectivePersona.bookingEnabled;
      const includeSchedules =
        (!isIsolatedCustomOnly && isOwner) || (!isGroup && effectiveBookingEnabled);
      const upcomingSchedules = !includeSchedules
        ? []
        : await tx<{ title: string; start_at: Date; end_at: Date; origin_chat_id: string | null }[]>`
            SELECT title, start_at, end_at, origin_chat_id
            FROM schedules
            WHERE owner_id = ${owner.owner_id}::uuid
              AND status = 'confirmed'
              AND end_at >= now()
              AND start_at <= now() + interval '14 days'
            ORDER BY start_at ASC
            LIMIT 15;
          `;

      const pendingAction = isOwner
        ? await findScopedPendingScheduleAction(tx, owner.owner_id, {
            isGroup,
            chatId,
            senderId,
          })
        : !isGroup && effectiveBookingEnabled && senderId
        ? await findScopedCustomerBookingDraft(tx, owner.owner_id, {
            channel,
            isGroup: false,
            chatId,
            senderId,
          })
        : null;
      const pendingDrafts = pendingAction ? [pendingAction] : [];

      // Mode Mandiri non-bisnis (custom_only + jam ops OFF) hemat token: lewati blok jam operasional & booking toko
      const includeBusinessOperationalMeta =
        !isIsolatedCustomOnly || effectivePersona.operatingHoursEnabled || effectiveBookingEnabled;
      if (includeBusinessOperationalMeta) {
        kbParts.push(formatBusinessHoursForPrompt(botConfig?.business_hours, tz));
      }
      if (!isOwner && includeBusinessOperationalMeta) {
        kbParts.push(
          effectiveBookingEnabled
            ? "STATUS FITUR BOOKING JADWAL TAMU: AKTIF (Pelanggan dapat mengajukan janji temu dengan menyertakan layanan, hari/tanggal, dan jam yang jelas)."
            : "STATUS FITUR BOOKING JADWAL TAMU: NONAKTIF (Jangan catat jadwal atau menjanjikan konfirmasi booking jadwal tamu via chat)."
        );
        if (effectiveBookingEnabled && pendingDrafts.length > 0) {
          const d = pendingDrafts[0]!;
          const p = typeof d.payload === "string" ? JSON.parse(d.payload) : d.payload;
          const pRange =
            p?.start_at && p?.end_at
              ? formatIndoDateRange(new Date(p.start_at).toISOString(), new Date(p.end_at).toISOString(), tz)
              : "";
          kbParts.push(
            `DRAF BOOKING PELANGGAN MENUNGGU KONFIRMASI: "${p?.service_name || "Konsultasi"}" (${pRange}). Jika pelanggan menjawab setuju ("ya"/"yes"/"oke") sistem akan mengajukan ke owner; jika "batal" sistem akan membatalkan; jika mengubah waktu set schedule.action = "create" dengan waktu baru.`
          );
        }
      }
      if (isOwner && pendingDrafts.length > 0) {
        const d = pendingDrafts[0]!;
        const p = typeof d.payload === "string" ? JSON.parse(d.payload) : d.payload;
        if (Array.isArray(p?.items) && p.items.length > 1) {
          const batchSummary = p.items
            .map((it: any, idx: number) => {
              const r =
                it?.start_at && it?.end_at
                  ? formatIndoDateRange(new Date(it.start_at).toISOString(), new Date(it.end_at).toISOString(), tz)
                  : "";
              return `${idx + 1}. "${it?.title || "Agenda"}" (${r})`;
            })
            .join("; ");
          kbParts.push(
            `DRAF MULTI-JADWAL MENUNGGU KONFIRMASI (${p.items.length} agenda): ${batchSummary}. Jika Owner menyetujui ("ya", "yes", "oke", "simpan semua") set schedule.action = "confirm_pending"; jika membatalkan set schedule.action = "cancel_pending".`
          );
        } else {
          const pRange =
            p?.start_at && p?.end_at
              ? formatIndoDateRange(new Date(p.start_at).toISOString(), new Date(p.end_at).toISOString(), tz)
              : "";
          kbParts.push(
            `DRAF JADWAL MENUNGGU KONFIRMASI (${d.type}): "${p?.title || "Agenda"}" (${pRange}; start_at=${p?.start_at || ""}, end_at=${p?.end_at || ""}). Jika Owner menyetujui ("ya", "yes", "oke", "はい", "好") set schedule.action = "confirm_pending"; jika membatalkan set schedule.action = "cancel_pending"; jika mengubah jam/durasi draf (misal "ubah jadi 2 jam" atau "selesai jam 4") set schedule.action = "create" dengan tetap mempertahankan title & start_at draf ini (kecuali jam mulai ikut diubah) lalu hitung end_at barunya.`
          );
        }
      }
      if (kbRows.length > 0) {
        kbParts.push(
          kbRows
            .map((kb) => {
              const bubbleTag =
                !isOwner && !isGroup && multiBubbleReplyEnabled && kb.send_as_separate_bubble
                  ? " [BUBBLE_TERPISAH]"
                  : "";
              const mediaList = kb.id ? mediaByKbId.get(kb.id) : undefined;
              if (mediaList && mediaList.length > 0 && kb.id) {
                hasKbMedia = true;
                const mediaDesc = mediaList
                  .map((m) => (m.alt_description ? `${m.file_name} (${m.alt_description})` : m.file_name))
                  .join(", ");
                return `• [${kb.category.toUpperCase()}] ${kb.title}${bubbleTag} [KB_MEDIA_ID: ${kb.id} | Foto: ${mediaList.length} file (${mediaDesc})]: ${kb.content}`;
              }
              return `• [${kb.category.toUpperCase()}] ${kb.title}${bubbleTag}: ${kb.content}`;
            })
            .join("\n")
        );
      }

      if (includeSchedules) {
        if (upcomingSchedules.length > 0) {
          const lines = upcomingSchedules.map((s) => {
            const range = formatIndoDateRange(
              new Date(s.start_at).toISOString(),
              new Date(s.end_at).toISOString(),
              tz
            );
            const canShowTitle =
              isOwner && (!isGroup || (Boolean(chatId) && s.origin_chat_id === chatId));
            return canShowTitle ? `• ${s.title} (${range})` : `• [TERISI] (${range})`;
          });
          kbParts.push(`JADWAL TERKONFIRMASI 14 HARI KE DEPAN (${tz}):\n${lines.join("\n")}`);
        } else {
          kbParts.push(`JADWAL TERKONFIRMASI 14 HARI KE DEPAN (${tz}): Belum ada agenda terkonfirmasi.`);
        }
      }

      if (kbParts.length > 0) {
        knowledgeBaseContext = kbParts.join("\n\n");
      }
    });

    // Lazy-refresh & format Live Spreadsheet KB sepenuhnya DI LUAR transaksi PostgreSQL
    if (activeSheetSources.length > 0) {
      const sheetBlocks = await KbSheetContextLoader.buildPromptBlocks(activeSheetSources, {
        timezone: tz,
        userMessage: options?.userMessage,
      });
      if (sheetBlocks.length > 0) {
        kbParts.push(...sheetBlocks);
        knowledgeBaseContext = kbParts.join("\n\n");
      }
    }

    return {
      botName,
      customPersonaPrompt,
      knowledgeBaseContext,
      responseLanguage,
      ownerSalutation,
      defaultReminderLabel,
      hasKbMedia,
      multiBubbleReplyEnabled,
      financeMcpEnabled,
      scopeMode,
      subPersonaId: resolvedSubPersonaId,
      subPersonaName: resolvedSubPersonaName,
    };
  }
}

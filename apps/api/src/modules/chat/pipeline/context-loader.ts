import { withOwnerContext } from "../../../db/client";
import { formatIndoDateRange } from "./schedule-format.util";
import { normalizeOwnerTimezone } from "./schedule-timezone.util";
import { resolveOwnerSalutation } from "./owner-salutation.resolver";
import { normalizeReminderConfig } from "../../owner/jadwal/actions/get-reminder-settings.action";
import { normalizeCustomerBookingConfig } from "../../owner/jadwal/actions/get-booking-settings.action";
import { formatReminderSummaryLine } from "./schedule-reply-template.util";
import { formatBusinessHoursForPrompt } from "./business-hours-context.formatter";
import type { ChannelOwnerResolution } from "./owner-resolver";

export interface LoadedChatContext {
  botName?: string;
  customPersonaPrompt?: string;
  knowledgeBaseContext?: string;
  responseLanguage?: string;
  ownerSalutation?: string;
  defaultReminderLabel?: string;
}

export class ContextLoader {
  /**
   * Mengambil nama bot, persona prompt, preferensi bahasa, basis pengetahuan, serta ringkasan jadwal 14 hari ke depan.
   * Multi-tenant RLS compliance: query dijalankan di dalam withOwnerContext.
   */
  static async loadChatContext(
    owner: ChannelOwnerResolution,
    isOwner: boolean,
    options?: { isGroup?: boolean }
  ): Promise<LoadedChatContext> {
    const isGroup = Boolean(options?.isGroup);
    let botName: string | undefined;
    let customPersonaPrompt: string | undefined;
    let knowledgeBaseContext: string | undefined;
    let responseLanguage: string | undefined;
    let ownerSalutation: string | undefined;
    let defaultReminderLabel: string | undefined;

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
      }[]>`
        SELECT assistant_bot_name, admin_bot_name, admin_persona_prompt, assistant_persona_prompt,
               admin_language, assistant_language, schedule_reminder_config, customer_booking_config,
               business_hours
        FROM bot_configs
        WHERE owner_id = ${owner.owner_id}::uuid
        LIMIT 1;
      `;

      const bookingCfg = normalizeCustomerBookingConfig(
        botConfig?.customer_booking_config ?? owner.customer_booking_config
      );

      if (botConfig) {
        botName = isOwner
          ? botConfig.assistant_bot_name || "Asisten Bisnis"
          : botConfig.admin_bot_name || "Admin Toko";
        customPersonaPrompt = isOwner
          ? botConfig.assistant_persona_prompt || undefined
          : botConfig.admin_persona_prompt || undefined;
        responseLanguage = isOwner
          ? botConfig.assistant_language || "auto"
          : botConfig.admin_language || "auto";
        ownerSalutation = resolveOwnerSalutation({
          assistantPersonaPrompt: botConfig.assistant_persona_prompt,
          ownerName: owner.owner_name,
        });
        if (!isGroup) {
          const remCfg = normalizeReminderConfig(botConfig.schedule_reminder_config);
          defaultReminderLabel = formatReminderSummaryLine({
            leadMinutes: remCfg.enabled ? remCfg.lead_minutes : [],
            notifyOnStart: remCfg.enabled && remCfg.notify_on_start,
            isCustomOverride: false,
          });
        }
      } else {
        ownerSalutation = resolveOwnerSalutation({
          assistantPersonaPrompt: owner.assistant_persona_prompt,
          ownerName: owner.owner_name,
        });
        if (!isGroup) {
          defaultReminderLabel = "10 menit sebelumnya (Default) + tepat jam mulai";
        }
      }

      const kbRows = await tx<{ category: string; title: string; content: string }[]>`
        SELECT category, title, content
        FROM knowledge_base
        WHERE owner_id = ${owner.owner_id}::uuid
          AND (${isOwner ? tx`true` : tx`is_internal = false`})
        ORDER BY created_at ASC;
      `;

      const includeSchedules = !isGroup && (isOwner || bookingCfg.enabled);
      const upcomingSchedules = !includeSchedules
        ? []
        : await tx<{ title: string; start_at: Date; end_at: Date }[]>`
            SELECT title, start_at, end_at
            FROM schedules
            WHERE owner_id = ${owner.owner_id}::uuid
              AND status = 'confirmed'
              AND end_at >= now()
              AND start_at <= now() + interval '14 days'
            ORDER BY start_at ASC
            LIMIT 15;
          `;

      const pendingDrafts =
        !isGroup && isOwner
          ? await tx<{ type: string; payload: any }[]>`
              SELECT type, payload
              FROM pending_actions
              WHERE owner_id = ${owner.owner_id}::uuid
                AND status = 'pending'
                AND type IN ('create_schedule', 'delete_schedule')
                AND expires_at > now()
              ORDER BY created_at DESC
              LIMIT 1;
            `
          : [];

      const kbParts: string[] = [];
      kbParts.push(formatBusinessHoursForPrompt(botConfig?.business_hours, tz));
      if (!isOwner) {
        kbParts.push(
          bookingCfg.enabled
            ? "STATUS FITUR BOOKING JADWAL TAMU: AKTIF (Pelanggan dapat mengajukan janji temu dengan menyertakan layanan, hari/tanggal, dan jam yang jelas)."
            : "STATUS FITUR BOOKING JADWAL TAMU: NONAKTIF (Jangan catat jadwal atau menjanjikan konfirmasi booking jadwal tamu via chat)."
        );
      }
      if (isOwner && pendingDrafts.length > 0) {
        const d = pendingDrafts[0]!;
        const p = typeof d.payload === "string" ? JSON.parse(d.payload) : d.payload;
        const pRange =
          p?.start_at && p?.end_at
            ? formatIndoDateRange(new Date(p.start_at).toISOString(), new Date(p.end_at).toISOString(), tz)
            : "";
        kbParts.push(
          `DRAF JADWAL MENUNGGU KONFIRMASI (${d.type}): "${p?.title || "Agenda"}" (${pRange}). Jika Owner menyetujui ("ya", "yes", "oke", "はい", "好") set schedule.action = "confirm_pending"; jika membatalkan set schedule.action = "cancel_pending".`
        );
      }
      if (kbRows.length > 0) {
        kbParts.push(
          kbRows.map((kb) => `• [${kb.category.toUpperCase()}] ${kb.title}: ${kb.content}`).join("\n")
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
            return isOwner ? `• ${s.title} (${range})` : `• [TERISI] ${range}`;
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

    return {
      botName,
      customPersonaPrompt,
      knowledgeBaseContext,
      responseLanguage,
      ownerSalutation,
      defaultReminderLabel,
    };
  }
}

import { withOwnerContext } from "../../../db/client";
import { getGoogleStatusAction } from "../../owner/jadwal/actions/get-google-status.action";
import { checkScheduleAvailabilityAction } from "../../owner/jadwal/actions/check-schedule-availability.action";
import { getReminderSettingsAction } from "../../owner/jadwal/actions/get-reminder-settings.action";
import { ScheduleTimeParser } from "./schedule-time.parser";
import { ScheduleReminderParser } from "./schedule-reminder.parser";
import { resolveOwnerSalutation } from "./owner-salutation.resolver";
import { replaceScopedPendingScheduleAction, type ScheduleDraftScope } from "./schedule-draft-scope.helper";
import {
  buildBatchDraftScheduleReply,
  buildGoogleCalendarMissingReply,
  formatReminderSummaryLine,
} from "./schedule-reply-template.util";
import type { AiScheduleItem } from "../../../adapters/ai/types";
import type { ChannelOwnerResolution } from "./owner-resolver";

export interface BatchScheduleCandidate {
  title: string;
  start_at: string;
  end_at: string;
  description?: string;
  reminder_minutes_override: number[] | null;
  notify_on_start_override: boolean | null;
}

const MAX_BATCH_SCHEDULES = 15;

function toValidCandidate(item: AiScheduleItem): { title: string; startAt: string; endAt: string; notes?: string; reminderMinutes?: number[] | null } | null {
  if (item.action !== "create" || !item.start_at) return null;
  const startDate = new Date(item.start_at);
  if (Number.isNaN(startDate.getTime())) return null;

  const parsedEnd = item.end_at ? new Date(item.end_at) : null;
  const endDate =
    parsedEnd && !Number.isNaN(parsedEnd.getTime()) && parsedEnd > startDate
      ? parsedEnd
      : new Date(startDate.getTime() + 60 * 60_000);

  const title = (item.title || "").trim() || "Agenda Usaha";
  return {
    title,
    startAt: startDate.toISOString(),
    endAt: endDate.toISOString(),
    notes: item.notes?.trim() || undefined,
    reminderMinutes: Array.isArray(item.reminder_minutes) ? item.reminder_minutes : null,
  };
}

const METADATA_BULLET_LINE_RE =
  /^(?:acara|judul|agenda|waktu|jam|tanggal|hari|durasi|pengingat|reminder|catatan|notes?|lokasi|tempat|status|keterangan)\s*[:\-–—]/i;

function extractMultiLinesFromText(
  sourceText: string,
  timeZone: string,
  referenceDate: Date
): Array<{ title: string; startAt: string; endAt: string }> {
  const lines = sourceText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^(?:\d+[.)]|[-*•])\s+/.test(l));

  const out: Array<{ title: string; startAt: string; endAt: string }> = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const cleanLine = line
      .replace(/^(?:\d+[.)]|[-*•])\s+/, "")
      .replace(/[*_`]/g, "")
      .trim();
    if (!cleanLine || METADATA_BULLET_LINE_RE.test(cleanLine)) continue;
    const parsed = ScheduleTimeParser.parseDateTimeRange(cleanLine, referenceDate, timeZone);
    if (!parsed) continue;

    const title = parsed.extractedTitle?.trim() || "Agenda Usaha";
    if (!title || /^[\s()&.,:;\-–—]+$/.test(title)) continue;
    const key = `${title.toLowerCase()}|${parsed.startAt}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ title, startAt: parsed.startAt, endAt: parsed.endAt });
    if (out.length >= MAX_BATCH_SCHEDULES) break;
  }

  return out;
}

/**
 * Mengekstrak kandidat multi-jadwal (>= 2 item) dari array JSON `schedules` hasil LLM,
 * atau fallback dari daftar poin prosa AI / daftar bernomor pengguna.
 */
export function extractBatchScheduleCandidates(params: {
  aiSchedule?: AiScheduleItem | null;
  aiSchedules?: AiScheduleItem[] | null;
  aiReply: string;
  userMessage: string;
  timeZone: string;
  referenceDate?: Date;
}): Array<{ title: string; startAt: string; endAt: string; notes?: string; reminderMinutes?: number[] | null }> {
  const { aiSchedule, aiSchedules, aiReply, userMessage, timeZone, referenceDate = new Date() } = params;

  if (Array.isArray(aiSchedules) && aiSchedules.length >= 2) {
    const seen = new Set<string>();
    const valid: Array<{ title: string; startAt: string; endAt: string; notes?: string; reminderMinutes?: number[] | null }> = [];
    for (const item of aiSchedules) {
      const normalized = toValidCandidate(item);
      if (!normalized) continue;
      const key = `${normalized.title.toLowerCase()}|${normalized.startAt}`;
      if (seen.has(key)) continue;
      seen.add(key);
      valid.push(normalized);
      if (valid.length >= MAX_BATCH_SCHEDULES) break;
    }
    if (valid.length >= 2) return valid;
  }

  const fromUser = extractMultiLinesFromText(userMessage, timeZone, referenceDate);
  if (fromUser.length >= 2) return fromUser;

  // Jika LLM sudah mengekstrak 1 agenda create tunggal secara eksplisit dan pesan user bukan daftar majemuk,
  // jangan biarkan bullet metadata di aiReply salah diparsing sebagai batch multi-jadwal.
  if (aiSchedule?.action === "create" && aiSchedule.start_at) {
    return [];
  }

  const fromReply = extractMultiLinesFromText(aiReply, timeZone, referenceDate);
  if (fromReply.length >= 2) return fromReply;

  return [];
}

/**
 * Menyiapkan draf pending_actions untuk beberapa jadwal sekaligus (batch / majemuk)
 * dengan pengecekan Google Calendar & deteksi bentrok per item.
 */
export async function stageOwnerBatchScheduleDraft(params: {
  owner: ChannelOwnerResolution;
  candidates: Array<{ title: string; startAt: string; endAt: string; notes?: string; reminderMinutes?: number[] | null }>;
  userMessage: string;
  draftScope?: ScheduleDraftScope;
}): Promise<{ handled: boolean; replyText: string }> {
  const { owner, candidates, userMessage, draftScope } = params;
  const tz = owner.owner_timezone || "Asia/Jakarta";
  const salutation =
    draftScope?.isGroup && !draftScope.isVerifiedOwnerSender && draftScope.senderName?.trim()
      ? draftScope.senderName.trim()
      : resolveOwnerSalutation({
          assistantPersonaPrompt: owner.assistant_persona_prompt,
          ownerName: owner.owner_name,
          senderName: draftScope?.senderName,
        });

  return await withOwnerContext(owner.owner_id, owner.user_id, async (tx) => {
    const googleStatus = await getGoogleStatusAction(tx, owner.owner_id);
    if (!googleStatus.connected || !googleStatus.hasCalendarScope) {
      return {
        handled: true,
        replyText: buildGoogleCalendarMissingReply(salutation),
      };
    }

    const viewerGroupChatId =
      draftScope?.isGroup && draftScope.chatId?.trim() ? draftScope.chatId.trim() : null;
    const remFromText = ScheduleReminderParser.parseFromCreateText(userMessage);

    const validItems: BatchScheduleCandidate[] = [];
    const conflicts: Array<{ title: string; conflictTitle: string }> = [];

    for (const c of candidates.slice(0, MAX_BATCH_SCHEDULES)) {
      const avail = await checkScheduleAvailabilityAction(
        tx,
        owner.owner_id,
        c.startAt,
        c.endAt,
        viewerGroupChatId ? { viewerGroupChatId } : undefined
      );
      if (!avail.available) {
        conflicts.push({ title: c.title, conflictTitle: avail.conflictTitle || "agenda lain" });
        continue;
      }

      const itemLeads = Array.isArray(c.reminderMinutes) && c.reminderMinutes.length > 0 ? c.reminderMinutes : null;
      const isCustom = (remFromText.hasExplicitReminder && !remFromText.isResetToDefault) || itemLeads !== null;
      const overrideLeads =
        remFromText.hasExplicitReminder && !remFromText.isResetToDefault
          ? remFromText.leadMinutes ?? []
          : itemLeads;

      validItems.push({
        title: c.title,
        start_at: c.startAt,
        end_at: c.endAt,
        description: c.notes,
        reminder_minutes_override: isCustom ? overrideLeads : null,
        notify_on_start_override: null,
      });
    }

    if (validItems.length === 0) {
      const conflictLines = conflicts
        .map((c, idx) => `${idx + 1}. ${c.title} (bentrok dengan *${c.conflictTitle}*)`)
        .join("\n");
      return {
        handled: true,
        replyText:
          `⚠️ *Semua Slot Jadwal Bentrok*\n\nMohon maaf ${salutation}, semua agenda yang diajukan bertabrakan dengan jadwal yang sudah ada:\n${conflictLines}\n\nSilakan sesuaikan jam atau harinya ya.`,
      };
    }

    await replaceScopedPendingScheduleAction(tx, {
      ownerId: owner.owner_id,
      type: "create_schedule",
      payload: {
        is_batch: true,
        items: validItems,
        title: `${validItems.length} Agenda (${validItems[0].title}${validItems.length > 1 ? ", dst." : ""})`,
        start_at: validItems[0].start_at,
        end_at: validItems[0].end_at,
        source: "chat",
      },
      scope: draftScope,
    });

    const settings = await getReminderSettingsAction(tx, owner.owner_id);
    const firstOverride = validItems[0].reminder_minutes_override;
    const reminderSummary = formatReminderSummaryLine({
      leadMinutes: firstOverride !== null ? firstOverride : settings.lead_minutes,
      notifyOnStart: settings.notify_on_start,
      isCustomOverride: firstOverride !== null,
      startAtIso: validItems[0].start_at,
    });

    return {
      handled: true,
      replyText: buildBatchDraftScheduleReply({
        salutation,
        items: validItems.map((i) => ({ title: i.title, startAt: i.start_at, endAt: i.end_at })),
        timeZone: tz,
        reminderSummary,
        conflicts,
      }),
    };
  });
}

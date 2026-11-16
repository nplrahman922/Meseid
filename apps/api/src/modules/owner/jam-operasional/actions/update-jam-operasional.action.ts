import { Tx } from "../../../../db/client";
import {
  UpdateJamOperasionalInput,
  JamOperasionalResponse,
  BusinessHoursData,
  DEFAULT_WEEKLY_SCHEDULE,
} from "../jam-operasional.types";
import { getJamOperasional } from "./get-jam-operasional.action";
import { normalizeTimeTo24h } from "../../../chat/pipeline/operating-hours-time.util";

function normalizeOrThrowTime(value: unknown, fallback: string, label: string): string {
  const raw = String(value ?? "").trim();
  if (!raw) return fallback;
  const normalized = normalizeTimeTo24h(raw);
  if (!normalized) {
    throw new Error(`Format jam tidak valid pada ${label}: "${raw}". Gunakan format 24 jam HH:mm (00:00-23:59).`);
  }
  return normalized;
}

/**
 * Memvalidasi dan menyimpan konfigurasi jam operasional serta balasan otomatis ke bot_configs.
 * Mendukung upsert jika bot_configs belum diinisialisasi.
 */
export async function updateJamOperasional(
  tx: Tx,
  ownerId: string,
  input: UpdateJamOperasionalInput
): Promise<JamOperasionalResponse> {
  const weekly = Array.isArray(input.business_hours?.weekly)
    ? input.business_hours.weekly.map((d, idx) => {
        const dayName = String(d.dayName || DEFAULT_WEEKLY_SCHEDULE[idx]?.dayName || `Hari ${idx + 1}`);
        return {
          id: String(d.id || DEFAULT_WEEKLY_SCHEDULE[idx]?.id || `day_${idx}`),
          dayName,
          isOpen: Boolean(d.isOpen),
          openTime: normalizeOrThrowTime(d.openTime, "08:00", `jam buka ${dayName}`),
          closeTime: normalizeOrThrowTime(d.closeTime, "20:00", `jam tutup ${dayName}`),
        };
      })
    : DEFAULT_WEEKLY_SCHEDULE;

  const exceptions = Array.isArray(input.business_hours?.exceptions)
    ? input.business_hours.exceptions.map((e, idx) => {
        const isClosedAllDay = Boolean(e.isClosedAllDay ?? true);
        const dateLabel = String(e.dateLabel || e.date || `pengecualian #${idx + 1}`).trim();
        return {
          id: String(e.id || `exc_${Date.now()}_${idx}`),
          date: String(e.date || "").trim(),
          dateLabel,
          reason: String(e.reason || "Libur khusus").trim(),
          isClosedAllDay,
          openTime: !isClosedAllDay && e.openTime ? normalizeOrThrowTime(e.openTime, "08:00", `jam buka ${dateLabel}`) : null,
          closeTime: !isClosedAllDay && e.closeTime ? normalizeOrThrowTime(e.closeTime, "20:00", `jam tutup ${dateLabel}`) : null,
        };
      })
    : [];

  const outOfHours = {
    isEnabled: Boolean(input.business_hours?.outOfHours?.isEnabled ?? true),
    message: String(input.business_hours?.outOfHours?.message || "").trim(),
  };

  const cleanBusinessHours: BusinessHoursData = {
    is24Hours: Boolean(input.business_hours?.is24Hours),
    weekly,
    exceptions,
    outOfHours,
  };

  const businessHoursJson = JSON.stringify(cleanBusinessHours);
  const autoReply = input.auto_reply_enabled !== undefined ? input.auto_reply_enabled : null;

  await tx`
    INSERT INTO bot_configs (
      owner_id,
      assistant_bot_name,
      admin_bot_name,
      auto_reply_enabled,
      business_hours
    )
    VALUES (
      ${ownerId}::uuid,
      'Asisten Bisnis',
      'Admin Toko',
      COALESCE(${autoReply}, true),
      ${businessHoursJson}::jsonb
    )
    ON CONFLICT (owner_id) DO UPDATE
    SET
      business_hours = ${businessHoursJson}::jsonb,
      auto_reply_enabled = COALESCE(${autoReply}, bot_configs.auto_reply_enabled),
      updated_at = now();
  `;

  const updated = await getJamOperasional(tx, ownerId);
  if (!updated) {
    throw new Error("Gagal mengambil data jam operasional setelah pembaruan");
  }

  return updated;
}

import { formatIndoDateRange } from "./schedule-format.util";

export function formatLeadDurationLabel(leadMinutes: number): string {
  if (leadMinutes <= 0) return "tepat jam mulai";
  if (leadMinutes % 1440 === 0) {
    const days = leadMinutes / 1440;
    return `${days} hari sebelumnya`;
  }
  if (leadMinutes % 60 === 0 && leadMinutes >= 60) {
    const hours = leadMinutes / 60;
    return `${hours} jam sebelumnya`;
  }
  return `${leadMinutes} menit sebelumnya`;
}

export function formatReminderSummaryLine(params: {
  leadMinutes: number[];
  notifyOnStart: boolean;
  isCustomOverride?: boolean;
  startAtIso?: string;
  now?: Date;
}): string {
  const { leadMinutes, notifyOnStart, isCustomOverride, startAtIso, now = new Date() } = params;
  const tag = isCustomOverride ? "(Custom)" : "(Default)";

  let activeLeads = [...leadMinutes].filter((m) => m > 0).sort((a, b) => b - a);
  let skippedTight: number[] = [];

  if (startAtIso) {
    const startMs = new Date(startAtIso).getTime();
    const nowMs = now.getTime();
    skippedTight = activeLeads.filter((m) => startMs - m * 60_000 <= nowMs);
    activeLeads = activeLeads.filter((m) => startMs - m * 60_000 > nowMs);
  }

  const parts: string[] = [];
  if (activeLeads.length > 0) {
    parts.push(`${activeLeads.map(formatLeadDurationLabel).join(", ")} ${tag}`);
  }
  if (notifyOnStart) {
    parts.push("tepat jam mulai");
  }

  if (parts.length === 0 && skippedTight.length === 0) {
    return `Nonaktif ${tag}`;
  }

  let text = parts.join(" + ");
  if (skippedTight.length > 0) {
    const skippedStr = skippedTight.map((m) => `${m} menit`).join(", ");
    text = text
      ? `${text} (pra-acara ${skippedStr} dilewati karena waktu mepet)`
      : `Pra-acara ${skippedStr} dilewati karena waktu mepet`;
  }
  return text;
}

export function buildDraftScheduleReply(params: {
  salutation: string;
  title: string;
  startAt: string;
  endAt: string;
  timeZone: string;
  reminderSummary: string;
  isUpdatedDraft?: boolean;
}): string {
  const rangeStr = formatIndoDateRange(params.startAt, params.endAt, params.timeZone);
  const header = params.isUpdatedDraft
    ? "📅 *Draf Jadwal & Pengingat Diperbarui*"
    : "📅 *Konfirmasi Draf Jadwal*";

  return (
    `${header}\n\n` +
    `Halo ${params.salutation}, berikut draf agenda Anda:\n` +
    `• Acara: ${params.title}\n` +
    `• Waktu: ${rangeStr}\n` +
    `• Pengingat: ${params.reminderSummary}\n\n` +
    `Apakah ${params.salutation} ingin saya simpan ke Google Calendar?\n` +
    `👉 Ketik *Ya* untuk konfirmasi, *Batal* untuk membatalkan, atau *Ubah pengingat <X> menit* sebelum menyimpan.`
  );
}

export function buildConfirmedScheduleReply(params: {
  salutation: string;
  title: string;
  startAt: string;
  endAt: string;
  timeZone: string;
  reminderSummary: string;
  googleSynced: boolean;
}): string {
  const rangeStr = formatIndoDateRange(params.startAt, params.endAt, params.timeZone);
  const syncNote = params.googleSynced
    ? "\n\nAgenda resmi telah tersimpan di kalender usaha dan Google Calendar Anda. (Pengingat dapat diubah kapan saja lewat menu *Jadwal* di dashboard web atau ketik *\"ubah pengingat <judul> jadi 20 menit\"*). 👍"
    : "\n\nAgenda tersimpan di kalender usaha Anda. (Catatan: Google Calendar menolak sinkronisasi karena izin belum lengkap. Silakan hubungkan ulang Google Calendar di dashboard web). 👍";

  return (
    `✅ *Jadwal Berhasil Dikonfirmasi & Disimpan!*\n\n` +
    `Siap ${params.salutation}, agenda sudah resmi dicatat:\n` +
    `• Acara: ${params.title}\n` +
    `• Waktu: ${rangeStr}\n` +
    `• Pengingat: ${params.reminderSummary}${syncNote}`
  );
}

export function buildGoogleCalendarMissingReply(salutation: string): string {
  return `⚠️ *Google Calendar Belum Aktif*\n\nHalo ${salutation}! Tolong aktifkan Google Calendar dulu melalui menu *Jadwal* atau *Kanal* di dashboard web agar sistem dapat menyinkronkan agenda Anda ya. 🙏`;
}

export function buildDeleteConfirmReply(params: {
  salutation: string;
  title: string;
  startAt: string;
  endAt: string;
  timeZone: string;
}): string {
  const rangeStr = formatIndoDateRange(params.startAt, params.endAt, params.timeZone);
  return `🗑️ *Konfirmasi Hapus Jadwal*\n\nApakah ${params.salutation} yakin ingin membatalkan/menghapus agenda berikut?\n• Acara: ${params.title}\n• Waktu: ${rangeStr}\n\n👉 Ketik *Ya* untuk menghapus atau *Batal* untuk mempertahankan.`;
}

export function buildBatchDeleteConfirmReply(params: {
  salutation: string;
  items: Array<{ title: string; startAt: string; endAt: string }>;
  timeZone: string;
}): string {
  const listText = params.items
    .map((item, idx) => {
      const rangeStr = formatIndoDateRange(item.startAt, item.endAt, params.timeZone);
      return `${idx + 1}. *${item.title}*\n   • Waktu: ${rangeStr}`;
    })
    .join("\n");

  return (
    `🗑️ *Konfirmasi Hapus ${params.items.length} Jadwal Sekaligus*\n\n` +
    `Apakah ${params.salutation} yakin ingin membatalkan/menghapus seluruh agenda berikut?\n\n` +
    `${listText}\n\n` +
    `👉 Ketik *Ya* untuk menghapus semuanya atau *Batal* untuk mempertahankan.`
  );
}

export function buildBatchDeletedScheduleReply(params: {
  salutation: string;
  deleted: Array<{ title: string }>;
  failed?: Array<{ title: string; reason: string }>;
}): string {
  const deletedLines = params.deleted.map((d, idx) => `${idx + 1}. ${d.title}`).join("\n");
  const failedSection =
    params.failed && params.failed.length > 0
      ? `\n\n⚠️ *Sebagian gagal dihapus:*\n${params.failed.map((f) => `• ${f.title}: ${f.reason}`).join("\n")}`
      : "";

  return (
    `✅ *${params.deleted.length} Jadwal Berhasil Dihapus!*\n\n` +
    `Baik ${params.salutation}, seluruh agenda berikut telah dibatalkan dari Google Calendar dan kalender usaha Anda:\n\n` +
    `${deletedLines}${failedSection}`
  );
}

export function buildBatchReminderUpdatedReply(params: {
  salutation: string;
  items: Array<{ title: string; startAt: string; endAt: string; reminderSummary: string }>;
  timeZone: string;
}): string {
  const lines = params.items
    .map((item, idx) => {
      const rangeStr = formatIndoDateRange(item.startAt, item.endAt, params.timeZone);
      return `${idx + 1}. *${item.title}*\n   • Waktu: ${rangeStr}\n   • Pengingat Baru: ${item.reminderSummary}`;
    })
    .join("\n");

  return (
    `🔔 *Pengingat ${params.items.length} Jadwal Diperbarui!*\n\n` +
    `Siap ${params.salutation}, pengingat seluruh agenda berikut telah disesuaikan:\n\n` +
    `${lines}`
  );
}

export function buildBatchDraftScheduleReply(params: {
  salutation: string;
  items: Array<{ title: string; startAt: string; endAt: string }>;
  timeZone: string;
  reminderSummary: string;
  conflicts?: Array<{ title: string; conflictTitle: string }>;
}): string {
  const listText = params.items
    .map((item, idx) => {
      const rangeStr = formatIndoDateRange(item.startAt, item.endAt, params.timeZone);
      return `${idx + 1}. *${item.title}*\n   • Waktu: ${rangeStr}`;
    })
    .join("\n");

  const conflictSection =
    params.conflicts && params.conflicts.length > 0
      ? `\n\n⚠️ *Dilewati karena bentrok:*\n${params.conflicts
          .map((c) => `• ${c.title} (bentrok dengan ${c.conflictTitle})`)
          .join("\n")}`
      : "";

  return (
    `📅 *Konfirmasi Draf ${params.items.length} Jadwal Sekaligus*\n\n` +
    `Halo ${params.salutation}, berikut rincian ${params.items.length} agenda yang siap disimpan:\n\n` +
    `${listText}\n\n` +
    `• Pengingat: ${params.reminderSummary}${conflictSection}\n\n` +
    `Apakah ${params.salutation} ingin saya simpan semuanya ke Google Calendar?\n` +
    `👉 Ketik *Ya* untuk simpan semua, atau *Batal* untuk membatalkan.`
  );
}

export function buildBatchConfirmedScheduleReply(params: {
  salutation: string;
  saved: Array<{ title: string; startAt: string; endAt: string; googleSynced: boolean }>;
  failed?: Array<{ title: string; reason: string }>;
  timeZone: string;
  reminderSummary: string;
}): string {
  const syncedCount = params.saved.filter((s) => s.googleSynced).length;
  const savedLines = params.saved
    .map((item, idx) => {
      const rangeStr = formatIndoDateRange(item.startAt, item.endAt, params.timeZone);
      return `${idx + 1}. *${item.title}*\n   • Waktu: ${rangeStr}`;
    })
    .join("\n");

  const failedSection =
    params.failed && params.failed.length > 0
      ? `\n\n⚠️ *Sebagian gagal disimpan:*\n${params.failed.map((f) => `• ${f.title}: ${f.reason}`).join("\n")}`
      : "";

  const syncNote =
    syncedCount === params.saved.length
      ? `\n\nSeluruh ${syncedCount} agenda resmi tersimpan di kalender usaha dan Google Calendar Anda. 👍`
      : `\n\n${params.saved.length} agenda tersimpan di kalender usaha (${syncedCount}/${params.saved.length} tersinkron ke Google Calendar). 👍`;

  return (
    `✅ *${params.saved.length} Jadwal Berhasil Dikonfirmasi & Disimpan!*\n\n` +
    `Siap ${params.salutation}, seluruh agenda berikut sudah dicatat:\n\n` +
    `${savedLines}\n\n` +
    `• Pengingat: ${params.reminderSummary}${failedSection}${syncNote}`
  );
}

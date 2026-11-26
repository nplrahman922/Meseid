import type { Tx } from "../../../../db/client";
import type { BerandaActivityItem } from "../beranda.types";

function formatIdr(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString("id-ID")}`;
}

/**
 * Mengumpulkan 6 aktivitas terbaru lintas modul (Keuangan, Chat, Jadwal/Booking, Dokumen, Moderasi).
 */
export async function fetchBerandaRecentActivities(
  tx: Tx,
  ownerId: string,
  limit = 6
): Promise<BerandaActivityItem[]> {
  const [journals, chats, bookings, docs, moderations] = await Promise.all([
    tx<{ id: string; description: string; channel: string | null; amount: number; created_at: Date }[]>`
      SELECT
        j.id,
        j.description,
        j.channel,
        COALESCE((SELECT SUM(jb.debit) FROM jurnal_baris jb WHERE jb.journal_id = j.id), 0)::float8 AS amount,
        j.created_at
      FROM jurnal_umum j
      WHERE j.owner_id = ${ownerId}::uuid
        AND j.kind = 'normal'
      ORDER BY j.created_at DESC
      LIMIT 4;
    `,
    tx<{ id: string; summary: string; channel: string; external_sender_id: string; intent: string | null; created_at: Date }[]>`
      SELECT id, summary, channel, external_sender_id, intent, created_at
      FROM chat_logs
      WHERE owner_id = ${ownerId}::uuid
        AND COALESCE(intent, '') <> 'moderation_violation'
      ORDER BY created_at DESC
      LIMIT 4;
    `,
    tx<{ id: string; customer_name: string; service_name: string; status: string; created_at: Date }[]>`
      SELECT id, customer_name, service_name, status, created_at
      FROM bookings
      WHERE owner_id = ${ownerId}::uuid
      ORDER BY created_at DESC
      LIMIT 3;
    `,
    tx<{ id: string; title: string; kind: string; created_at: Date }[]>`
      SELECT id, title, kind, created_at
      FROM documents
      WHERE owner_id = ${ownerId}::uuid
      ORDER BY created_at DESC
      LIMIT 3;
    `,
    tx<{ id: string; sender_name: string | null; category: string; strike_number: number; channel: string; created_at: Date }[]>`
      SELECT id, sender_name, category, strike_number, channel, created_at
      FROM moderation_violation_logs
      WHERE owner_id = ${ownerId}::uuid
      ORDER BY created_at DESC
      LIMIT 3;
    `,
  ]);

  const combined: Array<BerandaActivityItem & { sortMs: number }> = [];

  for (const j of journals) {
    combined.push({
      id: `j-${j.id}`,
      category: "keuangan",
      title: j.description || "Pencatatan transaksi",
      detail: j.amount > 0 ? formatIdr(j.amount) : "Jurnal",
      timestamp: new Date(j.created_at).toISOString(),
      channelOrSource: j.channel === "whatsapp" ? "WhatsApp" : j.channel === "telegram" ? "Telegram" : "Dashboard",
      targetTab: "keuangan",
      sortMs: new Date(j.created_at).getTime(),
    });
  }

  for (const c of chats) {
    combined.push({
      id: `c-${c.id}`,
      category: "chat",
      title: c.summary || `Pesan dari ${c.external_sender_id}`,
      detail: c.external_sender_id,
      timestamp: new Date(c.created_at).toISOString(),
      channelOrSource: c.channel === "telegram" ? "Telegram" : "WhatsApp",
      targetTab: "kanal",
      sortMs: new Date(c.created_at).getTime(),
    });
  }

  for (const b of bookings) {
    combined.push({
      id: `b-${b.id}`,
      category: "jadwal",
      title: `Booking: ${b.service_name} (${b.customer_name})`,
      detail: b.status === "pending" ? "Menunggu persetujuan" : b.status === "approved" ? "Disetujui" : b.status,
      timestamp: new Date(b.created_at).toISOString(),
      channelOrSource: "Reservasi",
      targetTab: "jadwal",
      sortMs: new Date(b.created_at).getTime(),
    });
  }

  for (const d of docs) {
    combined.push({
      id: `d-${d.id}`,
      category: "dokumen",
      title: d.title || "Dokumen tersimpan",
      detail: d.kind || "Dokumen",
      timestamp: new Date(d.created_at).toISOString(),
      channelOrSource: "Dokumen",
      targetTab: "dokumen",
      sortMs: new Date(d.created_at).getTime(),
    });
  }

  for (const m of moderations) {
    combined.push({
      id: `m-${m.id}`,
      category: "moderasi",
      title: `Moderasi menahan ${m.category} (${m.sender_name || "Pengguna"})`,
      detail: `Strike #${m.strike_number}`,
      timestamp: new Date(m.created_at).toISOString(),
      channelOrSource: m.channel === "telegram" ? "Telegram" : "WhatsApp",
      targetTab: "kanal",
      sortMs: new Date(m.created_at).getTime(),
    });
  }

  combined.sort((a, b) => b.sortMs - a.sortMs);
  return combined.slice(0, limit).map(({ sortMs: _s, ...item }) => item);
}

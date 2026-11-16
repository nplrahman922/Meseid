import { Tx } from "../../../../db/client";
import { env } from "../../../../config/env";
import { createModuleLogger } from "../../../../logs";
import { formatIndoDateRange } from "../../../chat/pipeline/schedule-format.util";
import { normalizeOwnerTimezone } from "../../../chat/pipeline/schedule-timezone.util";
import { checkScheduleAvailabilityAction } from "./check-schedule-availability.action";
import type { BookingRecord, ProposeBookingTimeInput } from "../jadwal.types";

const proposeLogger = createModuleLogger("propose-booking-time");

/**
 * Mengirim usulan waktu alternatif ke pelanggan via kanal aktif (WhatsApp/Telegram)
 * dan mengubah status booking menjadi 'negotiating'.
 */
export async function proposeBookingTimeAction(
  tx: Tx,
  ownerId: string,
  bookingId: string,
  input: ProposeBookingTimeInput
): Promise<BookingRecord> {
  const startDate = new Date(input.proposedStartAt);
  const endDate = new Date(input.proposedEndAt);

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
    throw new Error("Rentang waktu usulan tidak valid.");
  }

  const bookingRows = await tx<BookingRecord[]>`
    SELECT id, owner_id, customer_name, customer_phone, service_name,
           requested_start_at, requested_end_at, status, schedule_id, notes,
           created_at, updated_at
    FROM bookings
    WHERE id = ${bookingId} AND owner_id = ${ownerId}
    LIMIT 1;
  `;

  const booking = bookingRows[0];
  if (!booking) {
    throw new Error("Data booking tidak ditemukan.");
  }
  if (!booking.customer_phone || booking.customer_phone === "-") {
    throw new Error("Kontak pelanggan tidak valid untuk dikirim pesan.");
  }

  const avail = await checkScheduleAvailabilityAction(
    tx,
    ownerId,
    startDate.toISOString(),
    endDate.toISOString()
  );
  if (!avail.available) {
    throw new Error(
      `Waktu usulan bertabrakan dengan ${avail.conflictTitle || "agenda yang sudah ada"}.`
    );
  }

  const ownerRows = await tx<{ timezone: string | null; business_name: string }[]>`
    SELECT timezone, business_name FROM owners WHERE id = ${ownerId} LIMIT 1;
  `;
  const ownerTz = normalizeOwnerTimezone(ownerRows[0]?.timezone);
  const businessName = ownerRows[0]?.business_name || "Toko Kami";

  const recentConv = await tx<{ channel: "whatsapp" | "telegram" }[]>`
    SELECT channel
    FROM conversation_messages
    WHERE owner_id = ${ownerId} AND sender_id = ${booking.customer_phone}
    ORDER BY seq DESC
    LIMIT 1;
  `;

  const channels = await tx<{
    channel: "whatsapp" | "telegram";
    external_account_id: string;
    session_ref: string | null;
  }[]>`
    SELECT channel, external_account_id, session_ref
    FROM channel_connections
    WHERE owner_id = ${ownerId} AND status = 'connected';
  `;

  if (channels.length === 0) {
    throw new Error("Tidak ada kanal WhatsApp/Telegram aktif untuk mengirim usulan waktu ke pelanggan.");
  }

  const preferredChannel = recentConv[0]?.channel;
  const conn =
    (preferredChannel && channels.find((c) => c.channel === preferredChannel)) ||
    channels.find((c) => c.channel === "whatsapp") ||
    channels[0]!;

  const proposedRangeStr = formatIndoDateRange(
    startDate.toISOString(),
    endDate.toISOString(),
    ownerTz
  );
  const noteLine = input.note?.trim() ? `\nCatatan: ${input.note.trim()}` : "";
  const outboundText =
    `Halo kak ${booking.customer_name}! Terkait permintaan *${booking.service_name}* di ${businessName}, ` +
    `kami mengusulkan waktu alternatif berikut:\n\n` +
    `🗓️ *${proposedRangeStr}*${noteLine}\n\n` +
    `Apakah waktu tersebut sesuai untuk kakak? Silakan balas pesan ini jika setuju ya 🙏`;

  const bodyPayload =
    conn.channel === "telegram"
      ? {
          channel: "telegram",
          bot_id: conn.external_account_id,
          recipient_id: booking.customer_phone,
          message: outboundText,
        }
      : {
          channel: "whatsapp",
          session_id: conn.session_ref?.trim() || `owner_${ownerId}`,
          recipient_id: booking.customer_phone,
          message: outboundText,
        };

  let res: Response;
  try {
    res = await fetch(`${env.BOT_INTERNAL_URL}/send`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": env.INTERNAL_API_SECRET,
      },
      body: JSON.stringify(bodyPayload),
    });
  } catch (err: any) {
    proposeLogger.error("Gagal menghubungi Bot Gateway untuk usul waktu booking", err);
    throw new Error(`Gagal menghubungi Bot Gateway: ${err.message}`);
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal mengirim pesan ke pelanggan via ${conn.channel}: ${errText}`);
  }

  const proposalNote = `[Usulan Waktu Owner: ${proposedRangeStr}]${input.note?.trim() ? ` ${input.note.trim()}` : ""}`;
  const updatedNotes = booking.notes ? `${booking.notes}\n${proposalNote}` : proposalNote;

  const updated = await tx<BookingRecord[]>`
    UPDATE bookings
    SET status = 'negotiating',
        notes = ${updatedNotes},
        updated_at = now()
    WHERE id = ${bookingId} AND owner_id = ${ownerId}
    RETURNING *;
  `;

  return updated[0]!;
}

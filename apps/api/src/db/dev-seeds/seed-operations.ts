import type { Tx } from "../client";
import { SEED_IDS } from "./seed-ids";

export async function seedDemoOperations(tx: Tx): Promise<void> {
  // Knowledge Base Owner A
  await tx`
    INSERT INTO knowledge_base (owner_id, category, title, content)
    VALUES
      (${SEED_IDS.OWNER_A_ID}, 'faq', 'Jam Buka Operasional', 'Warkop Nusantara buka setiap hari Senin - Minggu pukul 08:00 - 22:00 WIB.'),
      (${SEED_IDS.OWNER_A_ID}, 'produk', 'Menu Kopi Andalan', 'Kopi Tubruk Robusta Rp 10.000, Kopi Susu Gula Aren Rp 18.000, Manual Brew V60 Rp 22.000.'),
      (${SEED_IDS.OWNER_A_ID}, 'produk', 'Menu Makanan & Camilan', 'Pisang Goreng Keju Rp 15.000, Roti Bakar Coklat Rp 14.000, Indomie Rebus Telur Rp 12.000.'),
      (${SEED_IDS.OWNER_A_ID}, 'kebijakan', 'Kebijakan Reservasi Meja', 'Reservasi area VIP minimal 4 orang, deposit 50% melalui transfer bank maksimal H-1.'),
      (${SEED_IDS.OWNER_A_ID}, 'faq', 'Metode Pembayaran Tersedia', 'Kami menerima pembayaran Tunai, QRIS (GoPay, OVO, ShopeePay, BCA), dan Transfer Bank.'),
      (${SEED_IDS.OWNER_A_ID}, 'operasional', 'Layanan Katering & Event', 'Menyediakan coffee booth dan snack box untuk kebutuhan rapat atau acara kantor.'),
      (${SEED_IDS.OWNER_A_ID}, 'operasional', 'Fasilitas WiFi & Stopkontak', 'Tersedia koneksi WiFi berkecepatan 50 Mbps dan colokan listrik di setiap meja untuk WFC.'),
      (${SEED_IDS.OWNER_A_ID}, 'operasional', 'Lokasi & Petunjuk Arah', 'Jl. Tebet Raya No. 45, Jakarta Selatan. 300 meter dari Stasiun KRL Tebet.'),
      (${SEED_IDS.OWNER_A_ID}, 'produk', 'Biji Kopi Kemasan (Beans)', 'Tersedia Roasted Beans Robusta Dampit 250g Rp 45.000 dan Arabika Gayo 200g Rp 65.000.'),
      (${SEED_IDS.OWNER_A_ID}, 'faq', 'Kontak WhatsApp & Telepon', 'Hubungi WhatsApp resmi kami di 0812-3456-7890 untuk konfirmasi pesanan cepat.');
  `;

  // Schedule & Bookings Owner A
  const [schedA] = await tx<{ id: string }[]>`
    INSERT INTO schedules (owner_id, google_event_id, title, start_at, end_at, status, source)
    VALUES (
      ${SEED_IDS.OWNER_A_ID}, 'g-cal-event-warkop-001', 'Reservasi Meja VIP Area Belakang',
      now() + interval '2 days', now() + interval '2 days 3 hours', 'confirmed', 'booking'
    )
    RETURNING id;
  `;

  await tx`
    INSERT INTO bookings (
      owner_id, schedule_id, customer_name, customer_phone, service_name,
      requested_start_at, requested_end_at, status, notes
    )
    VALUES
      (${SEED_IDS.OWNER_A_ID}, ${schedA.id}, 'Doni Pratama', '6281299990001', 'Meja VIP 4 Orang',
       now() + interval '2 days', now() + interval '2 days 3 hours', 'approved', 'Acara ulang tahun'),
      (${SEED_IDS.OWNER_A_ID}, ${schedA.id}, 'Rina Astuti', '6281299990002', 'Meja VIP 6 Orang',
       now() + interval '3 days', now() + interval '3 days 2 hours', 'approved', 'Diskusi komunitas kopi');
  `;

  // 7 Days of Token Usage Owner A
  const features: ("chat" | "ocr" | "report")[] = ["chat", "ocr", "report"];
  for (let day = 6; day >= 0; day--) {
    const dayDate = new Date(Date.now() - day * 86400000);
    const feature = features[day % features.length];
    const model = day % 2 === 0 ? "nvidia/nemotron-3.5-lightning-free" : "gpt-4o-mini";
    await tx`
      INSERT INTO token_usage_logs (
        owner_id, request_id, model, feature, input_tokens, output_tokens, status, created_at
      )
      VALUES (
        ${SEED_IDS.OWNER_A_ID}, ${`seed-req-warkop-day-${day}`}, ${model}, ${feature},
        ${1000 + day * 150}, ${400 + day * 80}, 'ok', ${dayDate}
      );
    `;
  }

  // Knowledge Base Owner B
  await tx`
    INSERT INTO knowledge_base (owner_id, category, title, content)
    VALUES
      (${SEED_IDS.OWNER_B_ID}, 'produk', 'Harga Beras Ramos 5kg', 'Beras Ramos Super 5kg harga Rp 72.000 per sak ready stock.'),
      (${SEED_IDS.OWNER_B_ID}, 'produk', 'Minyak Goreng 2L', 'Minyak Goreng Sania 2 Liter Rp 34.000 per pouch.');
  `;
}

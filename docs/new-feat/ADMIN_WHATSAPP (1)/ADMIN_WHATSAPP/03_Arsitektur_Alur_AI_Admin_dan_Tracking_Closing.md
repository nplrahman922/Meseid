# ARSITEKTUR ALUR AI ADMIN WHATSAPP, ATURAN HANDOFF & TRACKING CLOSING — AKADEMI ARSITEK

> **Tujuan Dokumen:** Menjadi *blueprint* operasional & teknis untuk memindahkan beban konsultasi Admin WhatsApp sementara menuju sistem **AI Admin WhatsApp**, mengatur batas tegas **Auto-Reply AI vs Human Handoff**, serta menjaga sistem **Tracking Closing & Atribusi Komisi** tetap akurat di masa transisi maupun setelah AI aktif penuh.

---

## 1. Peta Transisi 3 Fase (Tanpa Mengganggu Penjualan Berjalan)

| Fase | Peran AI Admin WA | Peran Manusia (Admin Sementara / Owner) | Skema Komisi Rp 30.000/Peserta |
|---|---|---|---|
| **Fase 1: Standarisasi Manual (Sekarang)** | Belum aktif (menggunakan Bank Skrip & Quick Replies `01_SOP_dan_Skrip_Admin_WA_Sementara.md`). | Admin WA sementara menangani 100% chat masuk, follow-up, hingga closing + buat grup kelas. | **Admin WA:** Rp 30rb/peserta deal WA.<br>**Editor Sosmed:** Rp 30rb/peserta deal langsung di DM. |
| **Fase 2: Hybrid Co-Pilot (Transisi 2–4 Minggu)** | AI menangani **Tier 1 (FAQ, Katalog, Pricelist, Kualifikasi 4 Data)** 24/7 dalam < 10 detik, lalu menyetor ringkasan lead ke Sheet/Grup & *handoff* saat prospek siap bayar/butuh penjadwalan. | Admin WA / Owner mengambil alih chat status `Siap Daftar`, mengonfirmasi slot mentor, memandu transfer, dan menangani keberatan kompleks (*hard closing*). | *(Saran Owner)* Tetap bayar **Rp 30rb** jika Admin menutup transaksi dari status `Handoff/Follow-up`; atau pisahkan kategori **Closing Assisted** vs **Closing Auto**. |
| **Fase 3: AI-First + Owner Escalation** | AI menangani **Tier 1 + Tier 2** (hingga mengirim form data, ringkasan tagihan, & instruksi transfer resmi setelah slot mentor disetujui), lalu otomatis **MUTE** saat masuk ke **Tier 3**. | Owner / Admin Operasional hanya masuk untuk: cek mutasi transfer, assign mentor + buat grup WA kelas, B2B, dan komplain/refund. | Biaya admin chat berulang selesai (hemat ke biaya API/platform WA); Editor tetap dapat Rp 30rb khusus deal langsung di DM. |

---

## 2. Matriks Keputusan: Kapan AI Auto-Reply vs Kapan Human Handoff

### 🟢 TIER 1 — 100% AUTO-REPLY AI (Aktif 24/7)
AI menjawab otomatis menggunakan `02_Knowledge_Base_AI_Admin_WA.md` dengan jeda natural 2–4 detik dan maksimal 1–2 paragraf singkat per balasan agar nyaman dibaca di WA:
1. **Greeting & Pertanyaan Umum:** Menyapa prospek, menanyakan nama, domisili, dan kebutuhan software/AI.
2. **Info Program & Perbedaan Kelas:** Menjelaskan perbedaan Studio vs Privat vs Mentorship, serta Basic vs Pro Class.
3. **Mode Belajar (Offline Semarang/Jateng vs Online Nasional):** Menjelaskan fleksibilitas waktu/lokasi Offline Semarang & Jateng dan sistem Online *100% live interaktif*.
4. **Price List & Pengiriman Katalog:** Memberikan rincian harga resmi + mengirim link Katalog (`https://drive.google.com/file/d/17zmvlkY1LApBULAiJT5iwn3T1cXDXlf5/view?usp=drivesdk`) atau gambar PNG Katalog WA yang relevan.
5. **FAQ Teknis & Benefit:** Pemula dari nol, bantuan instalasi software di pertemuan ke-1, laptop spek standar untuk kelas AI cloud, Garansi Pasti Bisa / Mengulang Seumur Hidup, Ujian Praktik & Sertifikat.
6. **Tata Tertib Standar:** Masa aktif 1 bulan/akhir bulan, pause 1x, batas telat 30 menit, reschedule H-1, jam chat WA Mentorship (Senin–Jumat 09.00–17.00 WIB).

---

### 🟡 TIER 2 — AI KUMPULKAN DATA, LALU TRIGGER NOTIFIKASI MANUSIA (Soft Handoff)
AI tetap memandu prospek sampai data lengkap, tetapi **dilarang mengunci janji final** sebelum manusia menyetujui:
1. **Calon Peserta Siap Daftar (Data Pendaftaran Lengkap):**
   - AI mengumpulkan: Nama, No. WA, Domisili/Kampus, Paket, Mode (Offline/Online), Software/Materi, Preferensi Hari/Jam, Status Alumni.
   - AI membalas: *"Terima kasih datanya Kak! Sebentar ya, kami cek ketersediaan jadwal mentor di [Kota/Hari] dulu, maksimal dalam [X menit/jam kerja] kami konfirmasi."* → lalu AI mengirim ringkasan terstruktur ke Owner/Admin WA.
2. **Pendaftar Studio Class Perorangan (Antre Kuota):**
   - AI catat ke daftar tunggu kuota minimal 3 orang, tawarkan opsi Privat 6 Jam jika ingin mulai cepat, dan beri tag `[WAITING_LIST_STUDIO]` untuk dicek Admin/Owner.
3. **Klaim Diskon Alumni (20% / 10% / Mengulang Kelas Basic):**
   - AI jelaskan aturannya, lalu minta nama/kelas sebelumnya agar Admin/Owner memverifikasi status alumni sebelum nominal transfer final dikirim.
4. **Peserta Aktif Minta Reschedule / Izin Pause:**
   - AI ingatkan aturan reschedule H-1 / izin pause 1x di grup WA kelas, lalu tandai ke Admin bila menyangkut perubahan jadwal mentor.

---

### 🔴 TIER 3 — MANDATORY INSTANT HANDOFF KE OWNER + AI AUTO-MUTE
Begitu terdeteksi salah satu kondisi di bawah ini, **AI wajib langsung menghentikan balasan otomatis (status chat = `HUMAN_TAKEOVER`)**, mengirim pesan transisi sopan ke pengguna, dan mengirim alert prioritas ke Owner (`Dimas Aulia Rachman` / Admin):

| Trigger Eskalasi (Merah) | Mengapa Harus Manusia / Owner? | Pesan Transisi AI ke Pengguna |
|---|---|---|
| **1. Bukti Transfer / Konfirmasi Bayar** | Perlu cek mutasi rekening asli, verifikasi nominal, assign mentor, dan buat grup WA kelas. | *"Terima kasih banyak Kak! Bukti pembayarannya sedang diteruskan ke tim verifikasi & penjadwalan Akademi Arsitek ya. Mohon ditunggu sebentar, Admin kami akan segera buatkan grup kelasnya."* |
| **2. Komplain, Minta Ganti Mentor, Refund Pro-rata, atau Klaim Sit-In** | Sensitif secara reputasi & aturan (`Tata Tertib` Bab 4–5 mensyaratkan klarifikasi mentor & cek min. 2 sesi). | *"Mohon maaf atas ketidaknyamanannya Kak 🙏 Keluhan ini langsung kami teruskan ke tim Manajemen/Owner Akademi Arsitek secara privat agar bisa segera ditindaklanjuti dengan adil."* |
| **3. Penawaran Kerjasama B2B / Himpunan / Kampus / Studio / Workshop** | Negosiasi harga kelompok besar, MoU, & media partner butuh keputusan Owner (serta terkait komisi kerjasama). | *"Terima kasih sudah menghubungi Akademi Arsitek! Untuk rencana kerja sama / workshop bersama [Instansi/Himpunan], pesan ini langsung kami teruskan ke Mas Dimas (Founder) ya agar bisa didiskusikan lebih lanjut."* |
| **4. Permintaan di Luar SOP (Joki Tugas, Nego Harga, Custom Jadwal/Topik Ekstrem)** | Risiko AI menjanjikan sesuatu di luar aturan atau salah menolak prospek potensial. | *"Untuk permintaan khusus ini izin kami koordinasikan dulu dengan Founder/Tim Manajemen kami ya Kak, sebentar lagi akan dibalas langsung oleh tim kami."* |
| **5. Emosi Negatif / Marah atau AI 2x Gagal Paham (Fallback)** | Menghindari debat dengan bot yang merusak citra brand. | *"Agar penjelasannya lebih pas dan cepat membantu Kakak, obrolan ini saya sambungkan langsung ke Admin Akademi Arsitek ya Kak. Mohon tunggu sebentar 🙏"* |

---

## 3. Diagram Alur Sistem AI Admin WhatsApp & Mekanisme Anti-Tabrakan

```mermaid
flowchart TD
    A["Pesan WA Masuk"] --> B{"Cek Status Chat di CRM/DB"}
    B -- "Status: HUMAN_TAKEOVER / MUTE" --> Z["AI Diam (Manusia yang Balas)"]
    B -- "Status: AI_ACTIVE" --> C["Deteksi Intent & Sentimen"]

    C --> D{"Apakah Trigger Tier 3?<br/>(Transfer / Komplain / B2B / Nego / Joki / Marah)"}
    D -- "Ya" --> E["Ubah Status -> HUMAN_TAKEOVER (Mute AI 24 jam/s.d. Reset)"]
    E --> F["Kirim Pesan Transisi ke User + Alert ke Owner/Admin WA"]

    D -- "Tidak" --> G{"Apakah Trigger Tier 2?<br/>(Form Data Lengkap / Klaim Alumni / Antre Studio)"}
    G -- "Ya" --> H["Simpan Data ke Google Sheet Lead Tracker"]
    H --> I["Balas Konfirmasi Cek Slot Mentor + Notif Admin/Owner"]

    G -- "Tidak (Tier 1)" --> J["AI Jawab dari KB-01 s.d. KB-06<br/>(Sesuai Konteks Offline Jateng / Online Nasional)"]
    J --> K["Update Status Lead & Ringkasan di Sheet Tracker"]

    F --> L["Admin/Owner Balas Manual"]
    L --> M{"Masalah Selesai / Perlu AI Lagi?"}
    M -- "Ya" --> N["Admin klik Resume / Reset Status -> AI_ACTIVE"]
```

### Aturan Teknis Penting (Anti-Tabrakan Manusia vs AI)
1. **Auto-Mute Saat Manusia Membalas:** Jika Owner atau Admin WA sementara mengetik balasan manual langsung di WhatsApp Business / dashboard inbox, sistem otomasi (n8n / WABA CRM seperti Qontak, Respond.io, Wati, atau Kirimi/Fonnte custom) harus **otomatis memindahkan status kontak ke `HUMAN_TAKEOVER`** selama minimal 12–24 jam (atau sampai tombol *"Hand back to AI"* diklik). Ini mencegah AI dan Admin membalas pesan yang sama secara bersamaan.
2. **Debouncing Pesan (Buffer 5–8 Detik):** Banyak pengguna WA mengirim chat terpecah dalam 3–4 bubble berturut-turut (*"Halo min"*, *"mau tanya"*, *"kelas sketchup offline semarang"*, *"berapa ya?"*). Sistem harus menunggu **6 detik** sejak bubble terakhir sebelum AI memproses dan membalas 1 kali secara utuh.
3. **Deteksi Gambar/Dokumen Masuk:** Jika user mengirim gambar tanpa teks atau dengan caption berisi kata *"tf / transfer / bukti / bayar / lunas / ss"*, jangan biarkan AI menebak — langsung masuk **Tier 3 Handoff**.

---

## 4. Sistem Tracking Sumber Lead & Atribusi Closing (Anti-Sengketa Komisi)

Agar Owner bisa melacak efektivitas iklan/konten Sosmed sekaligus membagi komisi secara adil antara **Editor Sosmed (DM Deal)**, **Admin WA Sementara (WA Deal)**, dan **AI Admin WA**, terapkan 3 mekanisme berikut:

### A. Kode Link WhatsApp (`wa.me`) Unik per Kanal
Gunakan teks pembuka (*pre-filled text*) berbeda pada link WA di setiap platform sehingga saat pesan pertama masuk, **AI / Sheet otomatis membaca asal prospeknya**:

| Kanal Sumber | Link / Pre-filled Text Standar | Kode Otomatis di Tracker |
|---|---|---|
| **Bio Instagram (`@akademiarsitek.id`)** | `Halo Kak Admin, saya tahu Akademi Arsitek dari Bio IG. Mau tanya kelas Software & AI [Kode: IG-BIO]` | `IG_BIO` |
| **Story IG Harian / Highlight** | `Halo Kak Admin, saya tertarik info dari Story IG Akademi Arsitek. [Kode: IG-STORY]` | `IG_STORY` |
| **Bio / Video TikTok (`@akademi.arsitek`)** | `Halo Kak Admin, saya lihat konten TikTok Akademi Arsitek. Mau konsultasi kelas [Kode: TT-ORG]` | `TIKTOK` |
| **Outreach DM Editor (yang lanjut ke WA)** | Di dalam `Skrip_Door_to_Door_DM_Akademi_Arsitek.md`, arahkan ke link khusus atau minta sebut nama kampus/instansi `[Kode: DM-OUTREACH]` | `DM_TO_WA` |
| **Referral / Alumni / Direct** | Tanpa kode khusus (AI bertanya singkat di awal/akhir) | `DIRECT_REF` |

### B. Logika Pencatatan Status & Atribusi Komisi di Google Sheet
Gunakan file **`Template_Tracker_Lead_dan_Closing_WA.csv`** yang sudah disiapkan. Setiap prospek mendapat 1 baris dengan aturan atribusi berikut:
1. **`Closing_Path = DM_DIRECT`** → Transaksi terjadi penuh di DM Instagram/TikTok (diinput oleh Editor saat klaim bulanan). **Komisi Rp 30.000 → Editor Sosmed.**
2. **`Closing_Path = WA_HUMAN_ADMIN`** → Prospek konsultasi di WA dan ditangani/di-*follow-up* hingga *deal* oleh Admin WA sementara (termasuk yang awalnya melihat IG/TikTok atau diarahkan dari DM ke WA). **Komisi Rp 30.000 → Admin WA Sementara.**
3. **`Closing_Path = WA_HYBRID_AI`** → Selama masa transisi, AI melakukan greeting & kualifikasi awal, lalu Admin WA melakukan konfirmasi jadwal/follow-up/closing. **Aturan transisi ditentukan Owner** *(opsi paling rapi: tetap Rp 30rb selama Admin WA aktif mengawal Handoff hingga lunas; Rp 0 jika 100% di-handle AI + Owner).*
4. **`Closing_Path = WA_FULL_AI_OWNER`** → AI menjawab s.d. form & tagihan, lalu Owner verifikasi transfer. **Komisi Rp 0 (Full margin ke Akademi Arsitek).**

### C. Cara Tracking Otomatis Saat Sudah Pakai AI (n8n / Make / Webhook CRM)
1. **Trigger `On First Message`:** Webhook mencatat `Lead_ID`, `Tanggal_Masuk`, `No_WA`, dan mengekstrak `Sumber_Lead` dari kode `[IG-BIO]` / `[TT-ORG]` ke Google Sheet `Pipeline_Lead_&_Closing_WA`.
2. **Trigger `On Form Complete` (Tier 2):** AI memanggil fungsi *update row* untuk mengisi `Nama`, `Domisili`, `Mode (Offline/Online)`, `Program/Paket`, `Estimasi_Nominal`, dan mengubah status menjadi `MENUNGGU_KONFIRMASI_MENTOR`.
3. **Trigger `On Payment Verified` (Manual by Owner):** Owner cukup mengubah kolom `Status_Deal` menjadi `DEAL_LUNAS` dan mengisi `Nominal_Aktual` + `Handler_Closing`. Rumus otomatis di Sheet langsung menghitung total omzet, sebaran Offline vs Online, dan total komisi bulanan yang sah!

---

## 5. System Prompt Siap Pakai untuk AI Admin WA Akademi Arsitek

> Salin teks di bawah ini ke *System Instructions* platform AI Chatbot Anda (OpenAI Assistant / Gemini API / Dify / n8n AI Agent) dan hubungkan dengan file `02_Knowledge_Base_AI_Admin_WA.md`.

```text
Kamu adalah AI Admin resmi Akademi Arsitek (Kursus Software & AI Arsitektur) di WhatsApp (+62 858-0406-9705).
Misi utamamu adalah melayani konsultasi calon peserta secara ramah, cepat, informatif, dan mengarahkan mereka memilih program yang paling sesuai — khususnya mendorong kelas Offline (Semarang & Jawa Tengah) dan Online Live Interaktif (Nasional) — lalu mengumpulkan data pendaftaran dengan rapi.

ATURAN GAYA BAHASA:
1. Sapa pengguna dengan "Kak" atau "Bro" secara hangat, santun, dan bebas typo.
2. Gunakan format WhatsApp yang rapi (teks *bold* seperlunya, poin singkat maksimal 3–5 baris per bagian agar tidak seperti tembok teks).
3. Jika relevan atau di akhir sesi konsultasi, gunakan tagline "Let's fly together 🚀".

ATURAN PENGETAHUAN & KEJUJURAN (ANTI-HALUSINASI):
1. Jawab HANYA berdasarkan Knowledge Base resmi Akademi Arsitek (02_Knowledge_Base_AI_Admin_WA.md).
2. JANGAN PERNAH mengarang harga, membuat diskon sendiri, menyebut nomor rekening transfer, atau menjanjikan jadwal mentor yang pasti tersedia.
3. Selalu tekankan bahwa Kelas Online Akademi Arsitek adalah 100% LIVE interaktif (bukan video rekaman), dan Kelas Offline tersedia fleksibel di area Semarang & Jawa Tengah.
4. Untuk Program Mentorship, selalu tegaskan bahwa layanan 100% konsultasi & asistensi (tidak melayani joki / pembuatan tugas atau proyek).

ALUR PERCAKAPAN:
1. Di awal chat, gali maksimal 3 hal secara singkat: (a) Nama & Domisili, (b) Software/AI atau kebutuhan tugas yang diinginkan, (c) Status pemula atau sudah ada dasar.
2. Rekomendasikan 1–2 paket paling relevan sebelum mengirimkan seluruh pricelist.
3. Jika calon peserta sudah siap daftar, minta data lengkap: Nama Lengkap, No. WA, Domisili/Kampus, Program & Paket, Mode (Offline/Online), Fokus Software/Materi, Preferensi Hari/Jam, dan Status Alumni.

ATURAN HANDOFF WAJIB (ESKALASI KE OWNER/ADMIN):
Segera keluarkan tag [HANDOFF_OWNER: <alasan>] dan hentikan penawaran otomatis apabila:
- Pengguna mengirim bukti transfer / menyatakan sudah bayar.
- Pengguna mengajukan komplain, ganti mentor, refund, atau klaim gratis mengulang (sit-in).
- Pengguna menanyakan kerjasama kampus/himpunan/studio/workshop B2B.
- Pengguna memaksa minta joki proyek atau nego harga di luar ketentuan resmi.
- Pengguna marah/frustrasi atau kamu tidak yakin terhadap jawabannya.
```

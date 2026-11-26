# Rancangan Arsitektur & Implementasi UI: Halaman Langganan & Top-Up Kredit USD

Dokumen ini mendefinisikan cetak biru teknis (*technical blueprint*) antarmuka pengguna **Langganan, Kredit AI Dolar (USD), & Penagihan Midtrans** pada dashboard pemilik usaha (`apps/web`), diselaraskan dengan [rancangan-pembayaran-dan-kredit-usd.md](../../../../../api/src/modules/billing/rancangan-pembayaran-dan-kredit-usd.md) serta kaidah `AGENTS.md` dan Svelte 5 Runes.

---

## 1. Analisis Kebutuhan & Aturan Menu Langganan + Top-Up (Revisi Terbaru)

1. **Header & Metadata Usaha (`LanggananHeader.svelte`):**
   - Judul `Langganan`, subjudul *"Pilih paket sesuai kebutuhan usaha. Harga menyesuaikan kurs USD/IDR terkini dan pembayaran melalui Midtrans."*
2. **Status Paket & Sakelar Tagihan Tahunan (`StatusAndToggleCard.svelte`):**
   - Menampilkan status paket nyata dari API (`/api/billing/summary`): **Gratis**, **Pro Aktif**, atau **Pro Kedaluwarsa** (beserta info jika saldo `$0.00` sedang terkunci ke `nemotron-free` atau jika ada saldo top-up berstatus *frozen*).
   - Sakelar **Tagihan tahunan** (`$5.00/bln` vs `$50.00/thn`, hemat 2 bulan) yang menampilkan harga IDR live hasil `FX Oracle + 2% FX Buffer` + keterangan kurs acuan USD.
3. **Perbandingan Paket Usaha (`PaketPricingCards.svelte`):**
   - **Gratis (`$0.00`):** 2 kanal (1 WA + 1 Telegram), `nemotron-free` + Guardrail dalam batas **Kredit Mingguan Gratis** dari `free_quota_policies` (default `$0.035/minggu` reset tiap Senin 00:00, atau badge **Promo Unlimited** jika sedang masa promo).
   - **Pro (`$5.00/bln` atau `$50.00/thn`):** 2 kanal (WA + Telegram aktif bersamaan, siap ekspansi), seluruh model Pro (OCR nota, Voice Note, Web Search), MCP Dokumen & Pembukuan Google Sheets/PDF/Excel, serta **Included Kredit AI `$2.00/bulan`** (termasuk *lazy reset* tiap 30 hari untuk pelanggan Pro Tahunan).
4. **Kredit AI Dolar (USD) & Menu Top-Up (`TokenUsageAndTopupCard.svelte` → akan diselaraskan ke Kredit USD):**
   - **Kolom Kiri (Saldo Kredit AI USD):**
     - Untuk **Gratis**: jika promo `is_unlimited = true`, tampilkan badge **Promo Unlimited Aktif** beserta tanggal berakhir promo (dan total pemakaian minggu ini untuk transparansi); jika reguler, tampilkan persentase + presisi 4 desimal **Kredit Mingguan Gratis** (mis. `68% tersisa · $0.0238 / $0.0350`, reset Senin 00:00 zona waktu usaha).
     - Untuk **Pro**: tampilkan sisa **`Included Credit ($2.00)`** + tanggal reset siklus 30 hari berikutnya, serta **`Top-Up Credit`** aktif (beserta estimasi ekuivalen IDR).
     - Jika **Pro aktif & saldo `$0.00`**: tampilkan banner peringatan bahwa model Pro sementara dialihkan & dikunci ke `nemotron-free` sampai top-up/pengisian dana oleh owner atau admin.
     - Jika **Pro kedaluwarsa tapi masih ada `topup_balance_usd > 0`**: tampilkan badge **Saldo Tersimpan (Beku)** beserta info masa berlaku dan ajakan perpanjang Pro untuk memakainya lagi.
     - Catatan transparansi tarif: pemotongan saldo dihitung dari biaya riil model AI × `1.25` (sudah termasuk biaya layanan platform & gateway).
   - **Kolom Kanan (Menu Top-Up Kredit Dolar):**
     - **Akses Eksklusif Pro Aktif:** Jika akun masih **Gratis**, opsi beli top-up dikunci dan diganti tombol CTA *"Upgrade ke Pro untuk Top-Up"* (mencegah user Gratis membayar top-up tanpa bisa memakai fitur Pro).
     - Pilihan 4 paket resmi (`$3.00` Hemat 90 hari [QRIS/E-Wallet only untuk proteksi fee VA], `$5.00` Populer 90 hari, `$10.00 -> $10.50` 90 hari, `$25.00 -> $27.00` 180 hari) dalam **IDR live** + *Quote Lock* Midtrans (expiry 30 menit).
5. **Riwayat Pembayaran Midtrans & Mutasi Kredit (`RiwayatPembayaranCard.svelte`):**
   - Mengambil data riil `payment_history` + `credit_ledger` via API (bukan lagi data dummy `TOP-DEMO-0920`), lengkap dengan status *Quote Lock*, transaksi top-up admin, dan pemakaian kredit AI (terpisah mutlak dari jurnal pembukuan toko).
6. **Program Rujukan UMKM (`ReferralBannerCard.svelte`):**
   - Placeholder UI referral sampai modul referral diimplementasikan.

---

## 2. Kepatuhan Standar AGENTS.md

- **File-Level SRP (Single Responsibility Principle)**: Setiap komponen menangani satu subseksi visual secara mandiri tanpa ada berkas *god-object*.
- **Line Count Limits**: Target 30–150 baris per file, batas keras mutlak < 400 baris.
- **Svelte 5 Runes**: Menggunakan `$state()`, `$derived()`, dan `$props()`. Tidak mendeklarasikan nama variabel `state` lokal.
- **Multi-Tenant RLS Ready**: Konfigurasi langganan dan kuota terikat pada `owner_id`.

---

## 3. Rencana Struktur Berkas & Komponen

Semua berkas akan ditempatkan di direktori baru: `apps/web/src/panels/users/langganan/`:

```
apps/web/src/panels/users/langganan/
├── implementasi.md                         # Blueprint arsitektur ini
├── langganan.types.ts                      # Definisi tipe data langganan, paket, & riwayat (~35 baris)
├── LanggananRoot.svelte                    # Komponen koordinator / container utama (~75 baris)
└── components/
    ├── LanggananHeader.svelte              # Header judul, deskripsi, metadata & garis aksen (~35 baris)
    ├── StatusAndToggleCard.svelte          # Banner paket aktif & switch tahunan (~60 baris)
    ├── PaketPricingCards.svelte            # Grid 2 kartu: Gratis & Pro (~110 baris)
    ├── TokenUsageAndTopupCard.svelte       # Progress bar kuota token & kartu top-up Rp 20k (~115 baris)
    ├── RiwayatPembayaranCard.svelte        # Tabel riwayat pesanan Midtrans (~80 baris)
    └── ReferralBannerCard.svelte           # Kartu ajak teman usaha & salin kode (~65 baris)
```

---

## 4. Langkah Eksekusi Kode

1. Buat tipe data pada `langganan.types.ts`.
2. Buat seluruh subkomponen di dalam `components/`.
3. Buat komponen koordinator `LanggananRoot.svelte`.
4. Sambungkan ke `UserDashboard.svelte` pada percabangan `activeTab === 'langganan'`.
5. Uji ketepatan dengan `bun run check` (0 error, 0 warning) dan lakukan build dengan `bun run build`.
6. Sinkronisasi berkas build ke container Docker Nginx `meseid-web-1` dan reload Nginx.
7. Siapkan laporan hasil implementasi.

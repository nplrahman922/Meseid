# Rancangan Template PDF Laporan Keuangan Resmi (Standar Korporat / SAK EMKM)

Dokumen ini menetapkan standar desain, struktur tabel ala Excel (*grid tabular*), aturan tipografi hitam-putih legal/formal, serta pemetaan query PostgreSQL untuk **4 skala periode laporan keuangan** (**Harian, Mingguan, Bulanan, Tahunan**) di modul `apps/api/src/modules/documents/`.

---

## 1. Prinsip Desain Laporan Keuangan Resmi (Legal & Monokrom)

Sesuai standar penyajian laporan keuangan perusahaan umum dan **SAK EMKM**:

1. **100% Monokrom (Hitam, Putih, & Skala Abu-Abu Netral):**
   - **Dilarang menggunakan warna brand/dekoratif** (tidak ada hijau Meseid, kartu KPI berwarna, badge status chat, atau teks merah/hijau) pada PDF laporan keuangan resmi untuk umum, bank, pajak, atau arsip legal.
   - Teks murni `#000000`, teks sekunder `#333333`, shading header/total abu-abu sangat tipis (`#EFEFEF` / `#F5F5F5`), dan garis grid penuh (*Excel print gridlines*) berwarna `#BFBFBF` dengan garis penutup tebal `#000000`.
2. **Format Tabel Excel (*Full Grid Tabular*):**
   - Seluruh laporan berbentuk **tabel akuntansi terstruktur** bergaris kotak penuh (`vLineWidth` & `hLineWidth`), mudah dibaca, diaudit, dan dicetak hitam-putih.
   - Baris total menggunakan ketebalan garis akuntansi standar: garis atas tipis/sedang (`0.75 pt`) dan garis bawah tebal (`1.5 pt`) / gaya *double-rule*.
3. **Konvensi Penulisan & Angka Standar Perusahaan:**
   - **Header Rata Tengah Resmi:** Nama Perusahaan/Usaha (Kapital), Alamat/Kontak, Judul Laporan (Kapital), Periode Laporan, dan satuan mata uang: *"Disajikan dalam Rupiah (Rp), kecuali dinyatakan lain."*
   - **Angka Negatif / Pengurang / Rugi / Kas Keluar:** Wajib ditulis dalam tanda kurung, misalnya `(125.000)`, bukan tanda minus berwarna.
   - **Zero-to-Dash (`-`) atau `0` Konsisten:** Angka nol di sel mutasi harian/matriks ditampilkan sebagai `-` agar mata langsung fokus pada sel bernilai, sedangkan di Neraca/Laba Rugi resmi ditampilkan `-` atau `0`.
   - **Blok Pengesahan Resmi:** Tersedia kolom tempat/tanggal cetak serta area tanda tangan formal (*Disusun oleh / Akuntansi* dan *Disetujui oleh / Pemilik Usaha*).

---

## 2. Arsitektur 4 Skala Periode Laporan (`period_granularity`)

Karena usaha membutuhkan laporan dengan rentang waktu berbeda, generator PDF tidak hanya memakai satu layout statis, melainkan memilih **mode kolom matriks** sesuai `period_granularity`:

| Granularitas | Orientasi Kertas | Struktur Kolom Tabel Utama (Format Excel) | Sumber Data PostgreSQL |
|---|---|---|---|
| **1. Harian** (`daily`) | A4 Portrait | Tabel Rinci Transaksi Kas & Jurnal per Hari (`No \| Waktu/Ref \| Kode Akun \| Nama Akun \| Keterangan \| Debit \| Kredit \| Saldo`) + Ringkasan Awal/Akhir Hari | `jurnal_umum` + `jurnal_baris` + `buku_kas` (`tx_date = p_date`) |
| **2. Mingguan** (`weekly`) | A4 Portrait / Landscape | Matriks 7 Hari (`Kode \| Nama Akun \| Sen \| Sel \| Rab \| Kam \| Jum \| Sab \| Min \| Total Minggu`) untuk Laba Rugi & Arus Kas Mingguan | `jurnal_umum` + `jurnal_baris` (`GROUP BY account_id, EXTRACT(ISODOW FROM tx_date)`) |
| **3. Bulanan** (`monthly`) | A4 Portrait | Format Laporan Keuangan Korporat Komparatif (`Kode \| Pos / Keterangan \| Bulan Berjalan \| Bulan Sebelumnya \| Selisih (Rp) \| %`) untuk Laba Rugi & Neraca | `fn_income_statement` + `fn_balance_sheet` (2 periode: bulan berjalan vs bulan lalu) |
| **4. Tahunan** (`annual`) | A4 **Landscape** (untuk matriks 12 bulan) + Portrait (untuk Neraca Tahunan) | Matriks 12 Bulan (`Kode \| Nama Akun \| Jan \| Feb \| Mar \| Apr \| Mei \| Jun \| Jul \| Agu \| Sep \| Okt \| Nov \| Des \| Total Tahun`) | `jurnal_umum` + `jurnal_baris` (`GROUP BY account_id, DATE_TRUNC('month', tx_date)`) + `fn_balance_sheet(p_owner_id, p_year_end)` |

---

## 3. Rincian Struktur Tiap Template PDF

### A. Laporan Keuangan Harian (`daily`) — A4 Portrait
Digunakan untuk tutup kasir (*closing harian*) dan rekap mutasi 1 tanggal (`p_date`).
- **Kop Tengah Resmi:** Nama Usaha, Judul `LAPORAN TRANSAKSI & KAS HARIAN`, `Tanggal: <DD MMMM YYYY>`, `Disajikan dalam Rupiah (Rp)`.
- **Tabel I — Ringkasan Posisi Kas Harian:** Saldo Awal Hari, Total Penerimaan Kas, Total Pengeluaran Kas, Saldo Akhir Kas.
- **Tabel II — Rincian Jurnal & Transaksi Harian:** `No | No. Jurnal | Kode | Nama Akun | Uraian Transaksi | Debit (Rp) | Kredit (Rp)`.
- **Blok Pengesahan:** Tanda tangan Petugas/Kasir & Pemilik Usaha.

### B. Laporan Keuangan Mingguan (`weekly`) — A4 Portrait
Digunakan untuk melihat ritme penjualan dan belanja harian selama 1 minggu (`Senin` s.d. `Minggu`).
- **Kop Tengah Resmi:** `LAPORAN LABA RUGI & KAS MINGGUAN (MATRIKS HARIAN)`, rentang `Periode: Senin, 12 Okt – Minggu, 18 Okt 2026`.
- **Tabel Matriks 7 Hari + Total:**
  - Kolom: `Kode | Nama Akun | Sen | Sel | Rab | Kam | Jum | Sab | Min | Total`.
  - Baris: Seksi **Pendapatan (`4xxx`)**, **Subtotal Pendapatan**, Seksi **Beban Pokok & Operasional (`5xxx`–`6xxx`)**, **Subtotal Beban**, dan **Laba (Rugi) Bersih Harian/Mingguan**.
  - Baris Tambahan Bawah (*Summary Kas*): `Arus Kas Masuk`, `Arus Kas Keluar`, dan `Surplus/(Defisit) Kas`.

### C. Laporan Keuangan Bulanan Komparatif (`monthly`) — A4 Portrait
Standar resmi perusahaan untuk rapat bulanan, lampiran pengajuan kredit/KUR bank, atau pembukuan rutin:
1. **Halaman Laba Rugi Bulanan Komparatif:**
   - Kolom: `Kode | Keterangan Akun | Bulan Ini (Okt 2026) | Bulan Lalu (Sep 2026) | Selisih (Rp) | Perubahan (%)`.
   - Dihitung dengan memanggil `fn_income_statement` untuk bulan target (`p_from`..`p_to`) dan bulan sebelumnya.
2. **Halaman Laporan Posisi Keuangan (Neraca) Komparatif:**
   - Kolom: `Kode | Pos Aset / Kewajiban & Ekuitas | Per 31 Okt 2026 | Per 30 Sep 2026 | Selisih (Rp)`.
   - Dihitung dari `fn_balance_sheet` per akhir bulan berjalan dan akhir bulan lalu, ditambah baris **`Laba (Rugi) Periode Berjalan`** pada bagian Ekuitas agar `Total Aset == Total Kewajiban + Ekuitas` selalu seimbang.

### D. Laporan Keuangan Tahunan (`annual`) — A4 Landscape (Matriks 12 Bulan) & Portrait (Neraca Tahunan)
Standar resmi tutup buku tahunan (*Fiscal Year*):
- **Tabel Matriks 12 Bulan (A4 Landscape):**
  - Kolom: `Kode | Nama Akun | Jan | Feb | Mar | Apr | Mei | Jun | Jul | Agu | Sep | Okt | Nov | Des | Total FY`.
  - Menampilkan tren pendapatan, HPP, beban gaji/sewa/listrik, dan laba bersih setiap bulan dalam satu lembar utuh ala Excel Landscape.
- **Neraca Tahunan & Lampiran Utang/Piutang (`buku_pembantu` + `subledger_aging`):**
  - Disajikan dalam format tabel grid penuh hitam-putih lengkap dengan kolom umur piutang/utang (`Belum Jatuh Tempo`, `1–30 Hari`, `31–60 Hari`, `> 60 Hari`) serta **Neraca Saldo** (`neraca_saldo`).

---

## 4. Kontrak Parameter Generator PDF (Chat & Dashboard)

Untuk menjaga arsitektur *Template & Schema-Driven* (`prinsip-implementasi-dokumen-chat.md`), AI / user hanya memilih parameter berikut saat membuat atau memperbarui PDF dari chat maupun dashboard:

| Parameter | Tipe Data | Pilihan / Contoh |
|---|---|---|
| `report_scope` | enum | `'laba_rugi' \| 'neraca' \| 'buku_kas' \| 'utang_piutang' \| 'paket_lengkap'` |
| `period_granularity` | enum | `'daily' \| 'weekly' \| 'monthly' \| 'annual'` |
| `period_start` | `YYYY-MM-DD` | `'2026-10-01'` |
| `period_end` | `YYYY-MM-DD` | `'2026-10-31'` |
| `compare_previous_period` | boolean | `true` (tampilkan kolom komparasi periode lalu pada bulanan/tahunan) |
| `include_zero_accounts` | boolean | `false` / `true` |
| `paper_orientation` | enum | `'auto' \| 'portrait' \| 'landscape'` (`auto` memakai Landscape untuk matriks 12 bulan) |
| `prepared_by` | string | `'Bagian Keuangan'` |
| `approved_by` | string | `'Ibu Rina (Pemilik Usaha)'` |
| `city_name` | string | `'Jakarta'` (untuk tempat & tanggal tanda tangan) |
| `owner_note` | string \| null | Catatan kaki akuntansi / penjelasan singkat bila ada |

> **Integritas Angka:** Seluruh angka nominal pada PDF wajib ditarik langsung dari PostgreSQL (`jurnal_umum`, `jurnal_baris`, `fn_income_statement`, `fn_balance_sheet`, `buku_kas`, `neraca_saldo`, `subledger_aging`) di dalam konteks `withOwnerContext(ownerId, userId, tx)`.

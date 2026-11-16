# Rancangan Template Excel (`.xlsx`) & Google Sheets Laporan Keuangan Meseid

Dokumen ini merupakan cetak biru resmi untuk ekspor **Spreadsheet Laporan Keuangan (Excel `.xlsx` & Google Sheets)** pada Meseid. Seluruh tab, kolom, rumus, dan penamaan data diselaraskan **1:1 dengan skema database PostgreSQL** (`004_finance_accounts.sql`, `005_finance_journal.sql`, `007_finance_functions.sql`, `008_finance_reports.sql`, serta migrasi pelengkap `038`–`040`) dan dipisahkan tegas dari format PDF resmi bertanda tangan ([rancangan-template-pdf-keuangan.md](./rancangan-template-pdf-keuangan.md)).

---

## 1. Prinsip Format & Standar Kertas Kerja Spreadsheet (Excel & Google Sheets)

1. **Kompatibel 100% di Microsoft Excel & Google Sheets:**
   - Memakai rumus standar lintas platform (`SUM`, `SUMIF`, `AVERAGE`, `IF`, `ROUND`, `ABS`, `MAX`, `MIN`, `COUNTIF`, `COUNTA`).
   - **Tanpa *Merged Cells* di seluruh area tabel & judul:** Menjamin tabel aman untuk fitur *Sort*, *Filter*, *AutoFilter*, *PivotTable*, dan sinkronisasi **Google Sheets API v4** (*Header-Mapped Rows*).
   - Tanggal memakai format ISO (`YYYY-MM-DD`), nominal memakai format `#,##0;(#,##0);"-"`, rasio memakai `0.00"x";(0.00"x");"-"`, dan persentase memakai `0.0%;(0.0%);"-"`.
2. **Pemisahan Tegas Excel/Sheets (*Working Paper*) vs PDF (*Official Signed Document*):**
   - File Excel / Google Sheets berfungsi sebagai **kertas kerja akuntansi (*working sheet*)** untuk pemeriksaan rumus, sortir, filter, analisis, dan rekonsiliasi data.
   - **Tanpa blok tanda tangan maupun kop surat resmi** di dalam sheet; pengesahan/tanda tangan hanya dipasang pada format **PDF** atau surat resmi.
3. **Keselarasan Database Lengkap (`004`–`040`):**
   - `fn_balance_sheet` (`039`) sudah menyertakan baris sintetis **`Laba (Rugi) Periode Berjalan`** agar Neraca selalu seimbang.
   - `fn_trial_balance` (`039`) menggantikan keterbatasan view `neraca_saldo` agar mendukung filter tanggal periode (`p_from`..`p_to`).
   - `jurnal_umum` (`038`) sudah dilengkapi `journal_number` berurutan (`JU-YYYYMM-XXXX`) dan `channel` (`whatsapp | telegram | dashboard`).
   - Tersedia tabel baru `fixed_assets` (`038`), `transaction_evidences` (`038`), serta kolom NPWP & skema pajak di `owners` (`038`).

---

## 2. Struktur 15 Tab (*Worksheet*) Terstandarisasi Database & Use Case

| Urutan & Nama Tab | Use Case Diagram | Sumber Database PostgreSQL | Rumus Spreadsheet Utama |
|---|---|---|---|
| **1. `Buku_Kas`** | Menulis Buku Kas | View `buku_kas` | `Saldo Gabungan = Saldo Sebelumnya + Masuk - Keluar`, `SUM()` |
| **2. `Matriks_Mingguan`** | Rekap Laba Rugi & Kas Mingguan | `jurnal_umum`, `jurnal_baris` | `SUM()` horizontal & vertikal 7 hari, `Laba = Pendapatan - Beban` |
| **3. `Pendapatan_Bulanan`** | Menulis Laporan Pendapatan Bulanan | `fn_monthly_revenue_breakdown` (`040`) | `SUM()`, `COUNTA()`, `COUNTIF()`, `SUMIF()` per kode akun |
| **4. `Bulanan_Komparatif`** | Menulis Laporan Laba Rugi & Neraca | `fn_income_statement`, `fn_balance_sheet` (`039`) | `Selisih`, `% Naik/(Turun)`, link `Laba Berjalan`, cek `SEIMBANG` |
| **5. `Analisis_DER`** | Menulis Laporan Debt To Equity Ratio | `fn_financial_ratios` (`040`) | Link dari Neraca/Laba Rugi, `DER = Utang / Ekuitas`, klasifikasi `SEHAT`/`WASPADA`/`BERISIKO` |
| **6. `Tahunan_12_Bulan`** | Rekap Tahunan 12 Bulan | `jurnal_umum`, `jurnal_baris` | `Total FY = SUM(Jan:Des)`, `Rata-rata = AVERAGE(Jan:Des)` |
| **7. `Buku_Besar`** | Menulis Buku Besar Jurnal Umum | View `buku_besar` | `IF(Saldo Normal="Debit"; ...)` berjalan dinamis |
| **8. `Buku_Utang`** | Menulis Buku Utang Usaha | `buku_pembantu` + `parties` (`supplier`) | `Saldo Utang = Saldo Sebelumnya + Tambah - Bayar`, `SUM()` |
| **9. `Buku_Piutang`** | Menulis Buku Piutang Usaha | `buku_pembantu` + `parties` (`customer`) | `Saldo Piutang = Saldo Sebelumnya + Tambah - Lunas`, `SUM()` |
| **10. `Utang_Piutang`** | Aging Schedule Gabungan | View `subledger_aging` | `Sisa = Tagihan Awal - Sudah Dibayar`, `SUM()` per bucket umur |
| **11. `Buku_Aset_Tetap`** | Menulis Buku Aset Tetap | `fixed_assets` (`038`) + `fn_fixed_assets_schedule` (`039`) | `Penyusutan/Bln = ROUND((Harga - Residu)/Umur; 2)`, `Nilai Buku = Harga - Akumulasi` |
| **12. `Manajemen_Bukti`** | Menulis Manajemen Bukti Transaksi | `transaction_evidences` (`038`) + `manajemen_bukti_transaksi` (`039`) | `Selisih = Nominal Jurnal - Struk OCR`, `COUNTIF(missing_receipt)` |
| **13. `Helper_SPT_Tahunan`** | Template Helper SPT Tahunan Pajak | `owners` (`038`) + `fn_spt_annual_summary` (`040`) | Link omzet 12 bulan, batas bebas Rp 500 jt PP 55/2022 (`MAX(0; MIN(...))`), PPh `0,5%`, Harta & Utang |
| **14. `Neraca_Saldo`** | Menulis Neraca Saldo | `fn_trial_balance` (`039`) | `SUM(Debit)`, `SUM(Kredit)`, cek `SEIMBANG` |
| **15. `Data_Jurnal`** | Menulis Jurnal Umum (Sumber Mentah) | `jurnal_umum` + `jurnal_baris` (`038`) | `SUM(Debit)`, `SUM(Kredit)`, cek `SEIMBANG`, AutoFilter lengkap `channel`, `source`, `kind`, `memo` |

---

## 3. Pemetaan Integrasi Google Sheets API v4 & Named Ranges

1. **Header-Mapped Rows:** Seluruh tab transaksional (`Buku_Kas`, `Pendapatan_Bulanan`, `Buku_Besar`, `Buku_Utang`, `Buku_Piutang`, `Manajemen_Bukti`, `Data_Jurnal`) meletakkan header kolom pada **baris ke-5** tanpa sel tergabung sehingga siap untuk `spreadsheets.values.append` dan pembacaan otomatis oleh AI.
2. **Named Ranges Terdaftar (Untuk Query Cepat AI & Chat):**
   - `LABA_BERSIH_OKT` (`Bulanan_Komparatif!C17`)
   - `TOTAL_ASET_OKT` (`Bulanan_Komparatif!C25`)
   - `STATUS_NERACA_OKT` (`Bulanan_Komparatif!C34`)
   - `RASIO_DER_OKT` (`Analisis_DER!C13`)
   - `LABA_BERSIH_FY26` (`Tahunan_12_Bulan!O17`)
   - `NILAI_BUKU_ASET_TETAP` (`Buku_Aset_Tetap!N10`)
   - `TOTAL_OMZET_SPT_2026` (`Helper_SPT_Tahunan!C18`)
   - `ESTIMASI_PPH_SPT_2026` (`Helper_SPT_Tahunan!G18`)

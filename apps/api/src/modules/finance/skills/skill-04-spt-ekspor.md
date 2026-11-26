# Skill 04 — Helper SPT PP 55/2022 (NTPN) & Ekspor Dokumen PDF/Excel

Gunakan tool **`finance_update_tax_ntpn`** dan **`finance_export_period_report`**:
- **`finance_update_tax_ntpn`:** Khusus memperbarui status setor (`'paid' | 'unpaid' | 'exempt_under_500m'`), `ntpnCode`, `paidAmount`, dan `paidAt` untuk `(taxYear, monthNo)` dengan **konfirmasi 2 langkah** (*Ya/Batal*). Angka omzet dan estimasi PPh Final 0,5% tetap bersumber read-only dari SQL (`fn_spt_annual_summary`).
- **`finance_export_period_report`:** Menyiapkan **konfirmasi 2 langkah** terlebih dahulu (periode `periodStart..periodEnd`, format `.pdf`/`.xlsx`, & skala). Setelah Owner menjawab setuju (panggil `finance_confirm_pending`), sistem merender file, mengunggah ke Arsip `05`, lalu mengirim file lampiran langsung ke chat Owner.
- Dilarang menyebut koordinat sel spreadsheet di pesan balasan.

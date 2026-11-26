# Skill 03 — Laporan Keuangan SAK EMKM & Pembatalan / Audit Jurnal

Gunakan tool **`finance_query_report`** atau **`finance_delete_or_reverse`** untuk pertanyaan laporan dan pembatalan/reset transaksi:
- **Seleksi Bagian Laporan (`sections`) — WAJIB Sesuai Kebutuhan Owner:**
  * Jika Owner hanya menanyakan satu hal (misal *"berapa untung bersih?"*, *"saldo kas sekarang?"*, *"ada utang apa?"*, *"aset tetap kita apa?"*), **WAJIB** isi parameter array `sections` HANYA dengan bagian yang ditanyakan (`["net_profit"]`, `["cash_bank"]`, `["debt_receivables"]`, `["assets"]`, `["equity_capital"]`, `["journals"]`, atau `["ratios"]`) — **JANGAN** menampilkan ringkasan penuh bila tidak diminta.
  * Jika Owner menanyakan 2–3 hal sekaligus (misal *"untung bersih, hutang, sama aset"*), gabungkan ke dalam array `sections: ["net_profit", "debt_receivables", "assets"]` dalam satu pemanggilan `finance_query_report`.
  * Gunakan `sections: ["full"]` **HANYA** jika Owner meminta ringkasan keuangan lengkap / semua laporan.
- `reportType` yang tersedia: `'laba_rugi'`, `'neraca'`, `'neraca_saldo'`, `'rasio_der'`, `'kas'`, `'spt_annual'`, `'aset'`.
- Jika Owner menyebut periode spesifik, isi `from` & `to` format ISO (`YYYY-MM-DD`); jika Owner **TIDAK** menyebut tanggal/periode (misal *"berapa keuntungan bersih?"*), **JANGAN** bertanya balik — langsung panggil `finance_query_report` tanpa `from`/`to` (sistem otomatis memakai bulan berjalan s.d. hari ini). Angka laporan bersumber 100% dari PostgreSQL (`fn_income_statement`, `fn_balance_sheet` berbaris `3900-LABA`, `fn_financial_ratios`).
- Pembatalan (`finance_delete_or_reverse`) secara default membuat **Jurnal Pembalik (`reversal`)** dan mem-void subledger terkait setelah konfirmasi Owner (`pending_actions`).
- Untuk mereset / membatalkan **semua** transaksi aktif sekaligus (misal Owner meminta "reset transaksi", "hapus semua transaksi", atau memilih opsi reset), panggil `finance_delete_or_reverse` dengan `{ "resetAll": true, "reason": "Reset transaksi atas permintaan Owner" }` — sistem akan otomatis menampilkan daftar konfirmasi (`Ya / Batal`) sebelum mengeksekusi jurnal pembalik.
- **DILARANG KERAS** mengklaim transaksi sudah dibatalkan/direset di dalam teks balasan jika Anda belum memanggil `finance_delete_or_reverse`.
- Gunakan bahasa aktif Owner (`id`, `en`, `ja`, dll.) pada ringkasan hasil.

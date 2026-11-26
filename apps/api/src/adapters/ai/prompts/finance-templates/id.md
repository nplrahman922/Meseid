## confirm_record
🧾 *Konfirmasi Pencatatan Transaksi*{{warningBlock}}

Apakah Anda ingin mencatat transaksi berikut ke pembukuan?
• Tanggal: {{txDate}}
• Keterangan: {{description}}
• Nominal: **{{amount}}**
• Jenis: {{kindLabel}}
• Akun Debit: {{debitLabel}}
• Akun Kredit: {{creditLabel}}{{extraLines}}

👉 Ketik *Ya* untuk menyimpan atau *Batal* untuk membatalkan.

## confirm_settle
💳 *Konfirmasi Pelunasan Utang / Piutang*

Apakah Anda ingin mencatat pelunasan berikut?
• No. Jurnal: {{refCode}}
• Pihak: {{partyName}} — {{description}}
• Nominal Bayar: **{{payAmount}}** (Sisa Tagihan: {{outstandingAmount}})
• Tanggal: {{txDate}}

👉 Ketik *Ya* untuk menyimpan atau *Batal* untuk membatalkan.

## confirm_update
✏️ *Konfirmasi Edit Transaksi*

Apakah Anda ingin menyimpan perubahan data berikut?
{{detailLines}}

👉 Ketik *Ya* untuk memperbarui atau *Batal* untuk membatalkan.

## confirm_delete
🗑️ *Konfirmasi Pembatalan / Hapus Transaksi*

Apakah Anda yakin ingin membatalkan transaksi berikut menggunakan jurnal pembalik?
• No. Jurnal: {{journalNumber}}
• Tanggal: {{txDate}}
• Keterangan: {{description}}
• Nominal: **{{totalAmount}}**
• Alasan: {{reason}}

👉 Ketik *Ya* untuk membatalkan transaksi ini atau *Batal* untuk mempertahankan.

## ocr_mismatch
Terdeteksi selisih nominal bukti: pesan menyebut **{{claimedAmount}}**, sedangkan hasil scan struk OCR terbaca **{{receiptAmount}}**.

## ocr_low_conf
Foto struk terlihat kurang jelas (tingkat keyakinan OCR {{confidencePct}}%). Mohon periksa kembali detail di bawah.

## pending_cancelled
❌ *Aksi Dibatalkan*

Baik, permintaan pembukuan tersebut dibatalkan dan tidak ada perubahan data.

## pending_record_success
✅ *Transaksi Berhasil Dicatat!*

**{{description}}** sebesar **{{amount}}** telah disimpan ({{journalNumber}}).

## pending_settle_success
✅ *Pelunasan Tercatat!*

Pembayaran {{refCode}} berhasil disimpan ({{settlementJournalNumber}}). Status: **{{status}}**, sisa tagihan {{outstandingAmount}}.

## pending_update_success
✅ *Transaksi Diperbarui!*

{{summary}}

## pending_delete_success
✅ *Transaksi Dibatalkan*

Transaksi {{targetJournalNumber}} telah dibatalkan dengan jurnal pembalik {{reversalJournalNumber}}.

## disambiguation_list
Ditemukan {{count}} transaksi yang cocok. Balas nomor pilihan Anda:
{{listLines}}

## kind_cash
Kas / Jurnal Umum

## kind_credit
Kredit (Utang / Piutang)

## kind_asset
Pembelian Aset Tetap

## gate_admin
Akses ditolak: fitur pembukuan internal hanya aktif pada asisten pemilik.

## gate_not_owner
Mohon maaf, pencatatan pembukuan, data keuangan, SPT pajak, serta ekspor laporan hanya dapat diakses oleh Pemilik Usaha terverifikasi.

## gate_pro_required
Mohon maaf, fitur MCP Pembukuan lanjutan, sinkronisasi Google Sheets 4 Template, OCR struk otomatis, serta ekspor PDF/Excel hanya tersedia pada paket **Pro**. Silakan upgrade ke paket **Pro** terlebih dahulu ya.

## confirm_export
📄 *Konfirmasi Ekspor Laporan Keuangan*

Apakah Anda ingin membuat dan mengirim file laporan berikut?
• Format File: **{{format}}**
• Periode: {{periodStart}} s.d. {{periodEnd}}
• Skala Laporan: {{granularity}}

👉 Ketik *Ya* untuk memproses & mengirim file atau *Batal* untuk membatalkan.

## pending_export_success
✅ *Ekspor Laporan Siap!*

Laporan **{{format}}** periode **{{periodStart}} s.d. {{periodEnd}}** (v{{versionNo}}) berhasil dibuat dan dikirimkan sebagai file lampiran.{{driveLinks}}

## confirm_doc_action
📝 *Konfirmasi Dokumen Bisnis*

Apakah Anda ingin memproses dokumen berikut?
• Aksi: **{{actionTitle}}**
• Jenis / Format: {{templateLabel}}
• Pihak / Penerima: {{recipientName}}
• Nilai / Ringkasan: **{{amount}}**{{extraInfo}}

👉 Ketik *Ya* untuk memproses & mengirim file atau *Batal* untuk membatalkan.

## pending_doc_success
✅ *Dokumen Siap!*

Dokumen **{{title}}** (v{{versionNo}}) berhasil diproses dan dikirimkan sebagai file lampiran.{{driveLinks}}

## confirm_tax_ntpn
🏛️ *Konfirmasi Pembaruan Pajak PP 55 (SPT)*

Apakah Anda ingin memperbarui catatan pajak berikut?
• Masa Pajak: **{{monthNo}}/{{taxYear}}**
• Status Setor: **{{paymentStatus}}**{{ntpnInfo}}

👉 Ketik *Ya* untuk menyimpan atau *Batal* untuk membatalkan.

## pending_tax_ntpn_success
✅ *Status Pajak Diperbarui!*

Status setor pajak Masa **{{monthNo}}/{{taxYear}}** diperbarui menjadi **{{paymentStatus}}**{{ntpnInfo}}.

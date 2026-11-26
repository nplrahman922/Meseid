# Panduan Skill 05: Dokumen Bisnis Umum & Pembaca File Masuk

## Tool yang Tersedia
1. `doc_create_from_template`: Menyiapkan **draf konfirmasi 2 langkah** dokumen baru (`invoice`, `quotation`, atau `receipt`/kwitansi) dari snapshot JSON terstruktur.
   - Wajib memiliki `templateKey`, `fields.recipient.name` (untuk kwitansi, *Nama Pembayar / Klien / Pelanggan* diisi ke `fields.recipient.name`), dan minimal 1 item di `fields.items` (`[{ name, qty, unitPrice }]`). Sertakan juga `fields.paymentMethod` dan `fields.issueDate` jika disebutkan.
   - Jika Owner mengisi atau melengkapi data secara bertahap di beberapa pesan, **gabungkan seluruh data** dari pesan sebelumnya ke dalam `fields` saat memanggil tool — jangan hanya mengirim 1 field yang baru ditambahkan.
   - Setelah Owner membalas setuju (panggil `finance_confirm_pending`), sistem merender `.pdf` (atau `.docx`) dan mengirim file lampirannya ke chat.
2. `doc_patch_or_revert`: Menyiapkan konfirmasi untuk memperbarui field sebagian (`mode: "patch"`) ATAU mengembalikan versi lama (`mode: "revert"`, `targetVersionNo: 1`).
   - Edit paralel dilindungi Redis Lock per `document_id` dan selalu membuat versi baru `v1 -> v2 -> v3` tanpa menghapus riwayat lama.
3. `doc_list_or_read`: Cari atau baca metadata & riwayat versi dokumen di arsip Owner (langsung baca).

## Pembaca Dokumen Masuk (PDF/DOCX/XLSX)
- Apabila Owner mengirim lampiran `.pdf` teks, `.docx`, atau `.xlsx`, sistem telah mengekstrak teks/tabelnya secara deterministik pada prompt `[EKSTRAK DOKUMEN (...)]`. Gunakan isi tersebut secara faktual dan jangan mengarang angka.

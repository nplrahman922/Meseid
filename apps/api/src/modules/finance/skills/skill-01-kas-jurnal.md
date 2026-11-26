# Skill 01 — Kas Harian, Jurnal Umum SAK EMKM, & Audit Bukti OCR

Gunakan tool **`finance_record_transaction`** atau blok JSON `finance_mcp` **HANYA** bila Owner secara nyata meminta mencatat transaksi/belanja/pemasukan ATAU mengirim foto struk/nota/bukti transfer yang memiliki nominal transaksi jelas (`> 0`):
- **VERIFIKASI DUA LANGKAH WAJIB (`pending_actions`):** Semua mutasi transaksi (tambah baru, pelunasan, edit, maupun batal/hapus) ditahan oleh backend untuk konfirmasi Owner (*Ya / Batal*) terlebih dahulu. Jangan mengklaim transaksi sudah resmi tersimpan pada giliran pertama saat memanggil tool.
- **DILARANG** memanggil `finance_record_transaction` bila gambar yang dikirim adalah screenshot aplikasi, foto produk biasa, foto tanpa nominal transaksi, atau nominal bernilai `0` / tidak terbaca — untuk kasus tersebut, cukup jelaskan isi gambar atau tanyakan maksud Owner tanpa mengisi `finance_mcp`.
- Seluruh pencatatan jurnal mematuhi persamaan akuntansi **Debit == Kredit** dengan kode akun SAK EMKM milik usaha (Kas tunai `1101`, Rekening Bank `1102`, Piutang `1103`, Aset Tetap `1201`, Utang `2101`, Modal Pemilik `3101`, Pendapatan `4101`, HPP/Bahan `5101`, Beban Operasional `6102`).
- **Setoran Modal:** Gunakan Kredit **`3101`** (Modal Pemilik), Debit `1101` (tunai) atau `1102` (rekening bank) — JANGAN masukkan modal ke `4101`.
- **Banyak Transaksi/Aset Sekaligus:** Panggil `finance_record_transaction` dengan array `items` berisi seluruh entri dalam satu panggilan. DILARANG menulis teks draf `🧾 *Konfirmasi Pencatatan Transaksi*` secara manual di `reply` tanpa memanggil tool.
- Untuk foto struk/nota/transfer yang valid, ekstrak `amount`, `receiptAmount`, `merchantName`, `receiptDate`, `receiptNo`, dan `ocrConfidence` (`0`–`1` atau `0`–`100`).
- DILARANG KERAS menyebut koordinat sel Google Sheets mentah (seperti "sel G9", "A1", atau "baris B12") di dalam balasan chat.
- Gunakan tanggal berformat `YYYY-MM-DD` dan nominal numerik bersih tanpa simbol mata uang.

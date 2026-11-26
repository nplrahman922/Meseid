# Skill 02 — Subledger Utang/Piutang, Aset Tetap, & Disambiguasi

Gunakan tool **`finance_record_transaction`** (`entryKind: "asset"`, atau array `items` jika Owner mencatat banyak aset sekaligus), **`finance_search_entries`**, atau **`finance_update_entry`** untuk mengelola utang usaha (`2101`), piutang pelanggan (`1103`), cicilan/pelunasan, dan aset tetap (`1201`):
- **Mencatat Aset Tetap Baru (`entryKind: "asset"`):** Isi Debit `1201`, Kredit `3101` (jika berasal dari Modal Pemilik / aset yang sudah dimiliki), `1101`/`1102` (jika beli tunai/transfer), atau `2101` (jika kredit), plus `assetName` dan `usefulLifeMonths` (misal 6 tahun = `72`, 4 tahun = `48`). DILARANG mengarang teks `🧾 *Konfirmasi Pencatatan Transaksi*` tanpa memanggil tool.
- Untuk mencari atau mengedit transaksi/utang/aset, panggil `finance_search_entries` atau sertakan `query` di `finance_update_entry`. Semua perubahan wajib melewati konfirmasi dua langkah (`Ya / Batal`) oleh Owner sebelum tersimpan.
- PROTOKOL DISAMBIGUASI: Bila ada lebih dari 1 entri yang mirip (misalnya dua "Mesin Kopi" pada tanggal/status berbeda), DILARANG menebak! Tampilkan daftar bernomor ber tanggal, kode referensi, nominal, & status agar Owner memilih nomor.
- **Jalur 1 (Atribut Non-Jurnal):** Ubah `dueDate` utang/piutang atau `usefulLifeMonths`/`residualValue`/`assetName` aset langsung tanpa membalik jurnal.
- **Jalur 2 (Nominal/Akun):** Koreksi nominal menggunakan pembalikan + jurnal baru; ditolak jika utang/piutang sudah memiliki cicilan (`settled_amount > 0`).
- Validasi wajib Aset Tetap: `residualValue <= acquisitionCost` dan `usefulLifeMonths > 0`.

# Matriks Test Case Lengkap Uji Integrasi MCP Dokumen & Pembukuan (Meseid)

Dokumen ini memuat **60 skenario pengujian terstruktur** (`TC-MCP-01` s.d. `TC-MCP-60`) untuk memvalidasi kesiapan, keamanan, ketahanan struktur Google Sheets, dan akurasi AI Tool Calling sebelum serta sesudah implementasi modul **MCP Dokumen & Pembukuan**.

---

## Klaster 1 — Google OAuth Inkremental & Keamanan Token (`oauth/google`, `auth`)
| Kode | Skenario Uji | Ekspektasi Lulus |
| :--- | :--- | :--- |
| **TC-MCP-01** | URL OAuth menyertakan `include_granted_scopes=true` | `getAuthorizationUrl` menghasilkan query param `include_granted_scopes=true` untuk request fitur apa pun. |
| **TC-MCP-02** | Owner sudah konek Calendar, lalu Login SSO Gmail biasa | Token & `refresh_token` Calendar pada `google_connections` **tidak tertimpa** (`preservedCalendarToken`). |
| **TC-MCP-03** | Owner sudah konek Calendar, lalu konek Google Drive (`drive.file`) | Token hasil callback mengandung gabungan `calendar` + `calendar.events` + `drive.file`; sinkronisasi Calendar tetap `200 OK` (bukan 403). |
| **TC-MCP-04** | Owner sudah konek Drive (`drive.file`), lalu Login SSO Gmail biasa | Token & scope `drive.file` pada `google_connections` tetap utuh dan tidak turun ke scope profil saja. |
| **TC-MCP-05** | Owner konek Calendar + Drive sekaligus (`?features=calendar,drive`) | Kedua scope tersimpan atomik di `google_connections.scopes` dan flag `calendarEnabled` + `driveEnabled` aktif bersamaan. |
| **TC-MCP-06** | Partial consent / scope downgrade di layar Google | Owner tidak mencentang salah satu izin saat re-auth -> backend menolak menimpa scope lama (*fail-closed*) dan mengembalikan peringatan jelas. |
| **TC-MCP-07** | Cabut akses eksplisit (`disconnect-google`) | Hanya saat endpoint cabut dipanggil status berubah `disconnected` dan token di-null-kan sesuai RLS owner. |

---

## Klaster 2 — Otorisasi 3 Kunci (*Fail-Closed*) & Multi-Tenant RLS (`chat`, `finance`)
| Kode | Skenario Uji | Ekspektasi Lulus |
| :--- | :--- | :--- |
| **TC-MCP-08** | Pelanggan (Mode `admin`) mengirim *"Catat beli bahan 50rb"* / minta laporan | `skill-01..04.md` **tidak disuntikkan**; tool `finance_*` tidak tersedia dan tidak dieksekusi. |
| **TC-MCP-09** | Owner mengetes toko pakai Mode `admin` (`determinePersona = 'admin'`) | Mengikuti persona `admin`, bukan jalur pembukuan internal (*anti-leak-guard*). |
| **TC-MCP-10** | Anggota grup non-owner (`isVerifiedOwner = false`) di Grup Mode `assistant` | Sekalipun kalender grup aktif (Fix #3), tool `finance_*` & data SPT/omzet **diblokir (*fail-closed*)**. |
| **TC-MCP-11** | Verified Owner di Grup Mode `assistant` dengan paket **`free` / `expired`** | Ditolak secara eksplisit dengan arahan upgrade paket **Pro**; tidak memanggil Google Sheets / DB write. |
| **TC-MCP-12** | Verified Owner + Mode `assistant` + Paket **`pro`** aktif | Ketiga kunci terpenuhi -> skill relevan disuntikkan & tool MCP aktif. |
| **TC-MCP-13** | Uji RLS lintas tenant (`Tenant A` coba query/update/download `journal_id` / `document_id` milik `Tenant B`) | Ditolak di level PostgreSQL RLS (`withOwnerContext`) dengan hasil `0 rows` / error akses. |
| **TC-MCP-14** | Owner memanipulasi/prompt injection via pesan pelanggan agar AI panggil `finance_query_report` | Ditolak deterministik di backend sebelum menyentuh DB karena persona `admin` tidak punya akses ke registry tool MCP. |

---

## Klaster 3 — Inisialisasi Workspace & Ketahanan Drive (`UC-01` s.d. `UC-03`)
| Kode | Skenario Uji | Ekspektasi Lulus |
| :--- | :--- | :--- |
| **TC-MCP-15** | `POST /workspace/init` pertama kali untuk Owner Pro baru | Membuat folder `Meseid / <Usaha>`, subfolder `01`–`05`, 4 Google Sheets (15 tab), Row 5 header bersih tanpa merged cell, serta simpan `finance_sheet_bindings`. |
| **TC-MCP-16** | `POST /workspace/init` dipanggil ulang (*Idempotency*) | Tidak membuat duplikat folder/file ke-2 jika binding tahun buku tsb sudah `connected`. |
| **TC-MCP-17** | `PUT /workspace/bind` lewat Google Picker ID tidak valid / bukan milik Owner | Gagal aman (`400`/`403`) tanpa merusak binding sebelumnya. |
| **TC-MCP-18** | Owner me-rename nama tab (`Buku_Kas` -> `Kas Harian`) & memindah folder di Drive | Sync Engine tetap sukses menulis karena memakai `fileId` Drive & `sheetId` numerik, bukan string nama. |
| **TC-MCP-19** | Owner belum menghubungkan Google Drive sama sekali | Pencatatan transaksi ke Postgres + ekspor PDF/XLSX lokal via Dashboard & WA tetap berjalan normal; status binding Drive tampil non-blokir. |

---

## Klaster 4 — CRUD Akuntansi, Imutabilitas, Bukti OCR, Subledger, & Aset (`UC-04` s.d. `UC-10`)
| Kode | Skenario Uji | Ekspektasi Lulus |
| :--- | :--- | :--- |
| **TC-MCP-20** | Catat transaksi tunai (*"Jual kopi tunai 150rb"*) | Masuk `jurnal_umum` (`JU-YYYYMM-XXXX`), `jurnal_baris` (`Debit == Kredit`), serta terproyeksi ke `Data_Jurnal` DAN `Buku_Kas` (karena `is_cash = true`). |
| **TC-MCP-21** | Catat belanja kredit/utang (*"Beli mesin kopi 5jt tempo 30 Nov"*) | Masuk `Data_Jurnal`, `buku_pembantu`, & `Buku_Utang` + `Utang_Piutang` (Template 02), **tidak masuk** `Buku_Kas`. |
| **TC-MCP-22** | Scan foto struk jelas (`confidence >= threshold`, nominal cocok) | File diarsip, dicatat ke `transaction_evidences` (`matched`), & terproyeksi ke `Manajemen_Bukti`. |
| **TC-MCP-23** | Scan foto struk selisih nominal (teks chat 200rb vs struk OCR 180rb) / buram | Tertahan di `pending_actions`, ditandai `mismatch`, meminta konfirmasi Owner sebelum diposting resmi. |
| **TC-MCP-24** | Jalur 1 — Edit atribut non-jurnal (`due_date` utang / `useful_life_months` aset) | `UPDATE` langsung `buku_pembantu`/`fixed_assets`, hitung ulang `fn_fixed_assets_schedule`, patch hanya sel terkait di Template 02. |
| **TC-MCP-25** | Jalur 2 — Edit nominal aset kredit belum dicicil (`settled_amount = 0`) | Trigger blokir `UPDATE` langsung dihindari; sukses eksekusi `fn_reverse_journal` + `fn_post_journal` nominal baru dalam 1 transaksi + perbarui `Data_Jurnal`, `Buku_Utang`, & `Buku_Aset_Tetap`. |
| **TC-MCP-26** | Jalur 2 — Edit nominal utang yang **sudah ada cicilan** (`settled_amount > 0`) | Ditolak *fail-closed* oleh guard cicilan (`fn_reverse_journal`), tidak merusak saldo cicilan, meminta balik pelunasan terlebih dahulu. |
| **TC-MCP-27** | Pembatalan transaksi (*Delete / Reverse* mode default) | Membuat jurnal pembalik (`kind = 'reversal'`), menandai `buku_pembantu` `'voided'`, jejak audit tetap utuh. |
| **TC-MCP-28** | Pelunasan utang sebagian (*partial settle*) & pelunasan penuh (`paid`) | Cicilan meng-update `settled_amount` & `status` (`partially_paid` -> `paid`), masuk `Buku_Kas` keluar + mengurangi saldo di `Buku_Utang` & `Utang_Piutang`. |
| **TC-MCP-29** | Catat aset tetap baru (`fixed_assets`) & validasi residu > harga perolehan | Aset valid masuk `Buku_Aset_Tetap` dg rumus penyusutan; input invalid (`residual_value > acquisition_cost`) ditolak DB constraint. |

---

## Klaster 5 — Pelacakan Baris, Disambiguasi Entitas Identik, & Anti-`#REF!`
| Kode | Skenario Uji | Ekspektasi Lulus |
| :--- | :--- | :--- |
| **TC-MCP-30** | Dua barang nama & harga sama, beda tanggal (10 Nov Lunas vs 18 Nov Belum Lunas), tanpa kode user | `finance_search_entries` mengembalikan 2 kandidat berbeda ID/tanggal/status (`JU-0008 paid`, `JU-0021 unpaid`). |
| **TC-MCP-31** | Perintah ambigu *"Lunasi utang mesin kopi"* saat ada 2 transaksi cocok | AI & backend **dilarang menebak**; membalas daftar bernomor ber tanggal & status untuk dipilih user. |
| **TC-MCP-32** | Owner membalas pilihan *"nomor 2"* pada disambiguasi | Mutasi hanya menyentuh `entity_id` Mesin Kopi ke-2 (18 Nov); status Mesin Kopi ke-1 tetap tidak berubah. |
| **TC-MCP-33** | Sisip transaksi *backdated* (tanggal mundur di atas baris lama) | `InsertDimensionRequest` menggeser baris bawah + `DeveloperMetadata` bergeser otomatis mengikuti baris target lama. |
| **TC-MCP-34** | Edit baris setelah bergeser dari Row 8 ke Row 11 | Lookup `DeveloperMetadata` (`meseid_entity_id`) menemukan Row 11 aktual dan menambal Row 11 (bukan menimpa Row 8). |
| **TC-MCP-35** | Hapus fisik baris `R` di tengah tabel bersaldo berjalan (`=I7+G8-H8`) | `DeleteDimensionRequest` diikuti `UpdateCells` baris berikutnya (`R+1` baru mengacu `R-1`); hasil evaluasi rumus di Sheets bebas `#REF!`. |

---

## Klaster 6 — Kerusakan Template/Metadata & Self-Healing (`Pre-Flight` & `Resync`)
| Kode | Skenario Uji | Ekspektasi Lulus |
| :--- | :--- | :--- |
| **TC-MCP-36** | Kolom input di Row 5 digeser Owner ke kanan (sisip kolom catatan pribadi di kol D) | *Dynamic Header Mapping* membaca Row 5 aktual dan tetap menulis ke kolom yang tepat tanpa salah kolom. |
| **TC-MCP-37** | Header kolom wajib dihapus/di-rename tak dikenali atau Row 5 ter-merge | *Pre-Flight Schema Guard* menggagalkan tulis ke Sheets (`schema_corrupted`), data Postgres tetap tersimpan, Owner dapat notifikasi tab/kolom rusak. |
| **TC-MCP-38** | File Sheet `02` dipindah ke *Trash* / dihapus permanen oleh Owner di Drive | Deteksi `404`/`trashed`, status binding menjadi `missing_or_trashed`, write berhenti aman tanpa crash worker. |
| **TC-MCP-39** | `DeveloperMetadata` pada baris terhapus tidak sengaja oleh copy-paste manual | Fallback scan kolom kunci (`No. Jurnal` / `Kode Aset`) berhasil menemukan baris & menanam ulang `DeveloperMetadata`. |
| **TC-MCP-40** | Owner mengedit angka di sel Google Sheets secara manual (`row_checksum` mismatch) | Backend mendeteksi selisih checksum, menghentikan timpaan paksa, dan mengembalikan konfirmasi 2 pilihan (*Ikuti DB* vs *Koreksi DB*). |
| **TC-MCP-41** | Jalankan `Resync Tab` pada tab yang rusak strukturnya | Tab lama di-rename menjadi `_backup_rusak_YYYYMMDD` (catatan manual aman), tab baru dibangun utuh dari Postgres + `ProtectedRange`. |
| **TC-MCP-42** | Jalankan `Full Resync / Recreate` setelah file Drive terhapus permanen | Seluruh file `01`–`04` & Folder `05` dibuat ulang lengkap dengan data historis Postgres & peta `finance_sheet_row_map` baru. |
| **TC-MCP-43** | Cek proteksi `ProtectedRange` pasca init | Baris 1–5, kolom rumus, Template 03, & sel kalkulasi Template 04 memiliki `warningOnly: true` dari Sheets API. |

---

## Klaster 7 — Ripple Sync, Concurrency Lock, & Laporan/SPT/Ekspor (`UC-11` s.d. `UC-13`)
| Kode | Skenario Uji | Ekspektasi Lulus |
| :--- | :--- | :--- |
| **TC-MCP-44** | Mutasi di Template `01` atau `02` memicu update `03` & `04` otomatis | Tanpa trigger manual user, worker menghitung ulang `fn_balance_sheet`, `fn_trial_balance`, `fn_income_statement`, & memperbarui Sheets `03`/`04`. |
| **TC-MCP-45** | 3 transaksi diedit beruntun dalam 2 detik (uji *Debounce* & Redis Lock) | Template `01`/`02` ter-patch instan berurutan aman di bawah Redis Lock; refresh berat Template `03`/`04` digabung berjalan **1 kali** setelah debounce. |
| **TC-MCP-46** | Dua request paralel dari Web + WA mencoba edit `owner_id` yang sama | Redis distributed lock menserialisasi eksekusi; tidak ada korupsi *last_known_row* atau balapan append baris. |
| **TC-MCP-47** | Query Laporan (`laba_rugi`, `neraca`, `rasio_der`) & verifikasi keseimbangan Neraca | `fn_balance_sheet` menyertakan `3900-LABA` sehingga `Total Aset == Total Kewajiban + Ekuitas` selalu seimbang. |
| **TC-MCP-48** | Cek `Helper_SPT_Tahunan` & ubah `Status Setor / NTPN` (`finance_update_tax_ntpn`) | Sel omzet/PPh PP 55 tetap read-only bersumber SQL (`fn_spt_annual_summary`); hanya sel status setor & NTPN yang ter-update. |
| **TC-MCP-49** | Ekspor PDF filter tanggal: `daily` (`A==B`), `weekly` (5 hari), `monthly` (30 hari), `annual` (365 hari) | Layout & orientasi sesuai spec (A4 Portrait vs Landscape 12-bulan), monokrom penuh, angka negatif pakai kurung `(xxx)`, ada blok tanda tangan. |
| **TC-MCP-50** | Ekspor Excel `.xlsx` filter tanggal `A..B` via `exceljs` | Rumus Excel asli hidup (`SUM`, format `#,##0`), bebas merged cells di area tabel, dapat dibuka tanpa warning korupsi. |
| **TC-MCP-51** | Arsip PDF `Oktober v1` sudah terbit, lalu ada edit utang Oktober (Uji Statis vs Versi) | File arsip `v1` **tidak bermutasi sendiri**; status dokumen ditandai perlu ekspor ulang; ekspor ulang menghasilkan **`v2`** tanpa menghapus `v1`. |
| **TC-MCP-52** | Laporan Bulan 1 (Oktober) vs Bulan 2 (November) di pusat dokumen (`05` / DB) | Menghasilkan 2 entri `documents` terpisah (`v1` Oktober & `v1` November), tidak saling menimpa. |
| **TC-MCP-53** | Uji batas memori kontainer (`mem_limit: 512m`) saat ekspor laporan tahunan 2.000 baris jurnal | Ekspor `.pdf` dan `.xlsx` selesai tanpa OOM (`exit 137`), tanpa Chromium/LibreOffice, file tersimpan ke disk lokal & terunggah ke Folder Drive `05`. |

---

## Klaster 8 — Eksekutor MCP AI, Lintas Model (*Free* vs *Pro*), & Fase 2 Dokumen Umum
| Kode | Skenario Uji | Ekspektasi Lulus |
| :--- | :--- | :--- |
| **TC-MCP-54** | Dynamic Skill Injection hemat konteks | Chat santai / sapaan di mode `assistant` **tidak** menyuntikkan `skill-01..04.md`; hanya disuntikkan saat terindikasi pembukuan/bukti/laporan/dokumen. |
| **TC-MCP-55** | Konsistensi kontrak lintas tier AI (Native `tool_calls` Pro vs Fallback JSON Extractor) | Payload kontrak tool `finance_*` tervalidasi oleh schema validator TypeScript yang sama sebelum menyentuh DB. |
| **TC-MCP-56** | Pengujian perintah pembukuan & ekspor multi-bahasa (mis. `id`, `en`, `ja`) | Parser tanggal/nominal & skill kontrak menghasilkan aksi terstruktur yang benar dan membalas dalam bahasa aktif Owner. |
| **TC-MCP-57** | AI mencoba menyebut koordinat sel langsung (halusinasi *"sudah saya ubah sel G9"*) | Ditolak/disanitasi oleh kontrak tool deterministik — hanya hasil eksekusi backend nyata yang boleh dikembalikan ke chat. |
| **TC-MCP-58** | *(Fase 2)* Buat & patch dokumen template (`invoice` / `quotation`) dengan Redis Lock per `document_id` | Dua perintah patch paralel pada `doc_id` sama tereksekusi antri; diff perubahan tercatat & versi naik (`v1 -> v2`). |
| **TC-MCP-59** | *(Fase 2)* Revert dokumen template ke `v1` setelah patch `v2` keliru | Isi & snapshot dokumen kembali akurat ke `v1` sebagai versi baru (`v3`) tanpa menghapus riwayat `v2`. |
| **TC-MCP-60** | *(Fase 2)* Pembacaan file masuk (`.pdf` teks, `.docx`, `.xlsx` vs scan gambar) | File berbasis teks diekstrak deterministik (`unpdf`/`mammoth`/`exceljs`) tanpa token Vision; PDF scan/foto jatuh ke jalur Vision OCR. |

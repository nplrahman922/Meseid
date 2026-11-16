# Rencana & Implementasi Perbaikan Zona Waktu Dinamis (`jadwal-edit.md`)

Dokumen ini mencatat analisis akar masalah, rancangan perbaikan, perubahan kode, hasil pengujian server, dan deployment untuk mendukung **zona waktu dinamis per owner** (`WIB`, `WITA`, `WIT`, serta zona waktu IANA global seperti `America/New_York`) pada sistem AI & penjadwalan Meseid.

---

## 1. Ringkasan Akar Masalah (Studi Kasus: `nplrahman992@gmail.com`)

Saat akun `nplrahman992@gmail.com` (`owner_id: ce24e317-125f-46b5-9b19-2ebcd3b4827d`, Meseid ID) beroperasi dari wilayah **WITA** (`Asia/Makassar`), AI dan modul jadwal sempat menampilkan/menghasilkan waktu **WIB** (`Asia/Jakarta`) karena 3 lapisan bug berikut:

1. **Nilai Database `owners.timezone` Masih Default (`Asia/Jakarta`):**
   - `provisionNewOwner()` di `apps/api/src/modules/auth/auth.model.ts` mengisi `owners.timezone = 'Asia/Jakarta'` secara default saat registrasi.
   - Endpoint `PUT /api/owner/profile` sebenarnya sudah menerima field `timezone`, tetapi halaman **Pengaturan → Profil Usaha** (`PengaturanRoot.svelte` & `ProfilUsahaCard.svelte`) masih menggunakan state dummy/toast dan belum terhubung ke API `/api/owner/profile`.
   - Proses onboarding (`POST /api/owner/onboarding`) juga belum menyimpan zona waktu dari perangkat/pilihan pengguna.
2. **`PromptEngine` & Partials LLM Mengunci `Asia/Jakarta` / `WIB (+07:00)`:**
   - `BusinessContext` (`apps/api/src/adapters/ai/types.ts`) belum memiliki `timezone?: string`, dan `DiscussionOrchestrator` belum meneruskan `owner_timezone` ke AI adapter.
   - `PromptEngine.compileSystemPrompt` (`apps/api/src/adapters/ai/prompts/prompt-engine.ts`) memformat `nowWib` menggunakan `timeZone: 'Asia/Jakarta'`.
   - `temporal-wib.md` dan `strict-json-format.md` menginstruksikan LLM untuk selalu membaca waktu sistem sebagai `WIB` dan menggunakan offset `+07:00`.
3. **Konversi Modal Frontend & Banner Operasional:**
   - `AddScheduleModal.svelte` dan `ProposeTimeModal.svelte` mengonversi input tanggal + jam memakai `new Date(...).toISOString()` (mengikuti jam lokal browser/OS, bukan `ownerTimezone`).
   - `JamOperasionalHeader.svelte` menuliskan teks statis `(WIB)` setelah `{timezone}`.

---

## 2. Arsitektur Solusi yang Diterapkan

### A. Backend (`apps/api`)
1. **Dynamic Timezone di AI Prompt Pipeline:**
   - Menambahkan `timezone?: string` ke `BusinessContext` (`apps/api/src/adapters/ai/types.ts`).
   - Memperbarui `DiscussionOrchestrator` (`apps/api/src/modules/chat/pipeline/discussion-orchestrator.ts`) agar menerima `owner_timezone?: string | null` dan meneruskannya ke `BusinessContext` pada seluruh panggilan generator/orchestrator.
   - Memperbarui `PromptTemplateVariables` (`apps/api/src/adapters/ai/prompts/prompt.types.ts`) dan `PromptEngine.compileSystemPrompt` (`apps/api/src/adapters/ai/prompts/prompt-engine.ts`) agar memakai helper zona waktu (`normalizeOwnerTimezone`, `getTimezoneAbbr`, `getTimezoneOffsetMinutes`) untuk membentuk label zona waktu owner (mis. `WITA`, `+08:00`, `Asia/Makassar`), lalu menginjeksi variabel ke `temporal-wib.md` dan `strict-json-format.md`.
2. **Onboarding Support (`apps/api/src/modules/owner/onboarding`):**
   - Menambahkan `timezone?: string` pada `SubmitOnboardingInput`, validasi IANA di `submit-onboarding.controller.ts`, dan pembaruan kolom `owners.timezone` di `execute-onboarding.action.ts`.
3. **Migrasi Data Akun Terkait:**
   - Memperbarui `owners.timezone = 'Asia/Makassar'` untuk akun `nplrahman992@gmail.com` (`owner_id = ce24e317-125f-46b5-9b19-2ebcd3b4827d`) di PostgreSQL.

### B. Frontend (`apps/web`)
1. **Koneksi Nyata Pengaturan Profil Usaha:**
   - Membuat helper `apps/web/src/panels/users/pengaturan/pengaturan-api.service.ts` (`fetchOwnerProfile`, `updateOwnerProfile`) yang memanggil `GET/PUT /api/owner/profile`.
   - Memperbarui `ProfilUsahaCard.svelte` dengan dropdown zona waktu standar Indonesia (`WIB / Asia/Jakarta`, `WITA / Asia/Makassar`, `WIT / Asia/Jayapura`) + zona internasional (`America/New_York`, `UTC`, dll) + opsi custom IANA + tombol **"Deteksi Otomatis Perangkat"**.
   - Memperbarui `PengaturanRoot.svelte` agar memuat data asli dari server saat mount, menyimpan perubahan profil/zona waktu ke backend, dan menyegarkan `checkAuth()`.
2. **Konversi Waktu Berbasis `ownerTimezone` di Modal Penjadwalan:**
   - Menambahkan helper `zonedInputToIso(dateStr, timeStr, timeZone)` dan `formatIsoToZonedParts(isoStr, timeZone)` di `apps/web/src/panels/users/jadwal/jadwal-timezone.util.ts` (serta diekspor ulang dari `jadwal-api.service.ts` agar tetap mematuhi batas < 400 baris `AGENTS.md`) agar input `YYYY-MM-DD` dan `HH:mm` dikonversi ke ISO-8601 tepat sesuai zona waktu owner.
   - Memperbarui `AddScheduleModal.svelte`, `ProposeTimeModal.svelte`, dan `JadwalRoot.svelte` untuk meneruskan `ownerTimezone`.
3. **Banner Jam Operasional & Saran Sinkronisasi Dashboard:**
   - Memperbarui `JamOperasionalHeader.svelte` agar menampilkan kode zona waktu dinamis menggunakan `getTimezoneCode(timezone)` dari `$lib/dateTime`.
   - Menambahkan banner saran satu-klik di `UserDashboard.svelte` ketika zona waktu DB masih default `'Asia/Jakarta'` tetapi browser mendeteksi zona IANA lain (mis. `'Asia/Makassar'`).
4. **Onboarding Browser Timezone Detection:**
   - Mengirimkan `Intl.DateTimeFormat().resolvedOptions().timeZone` dari alur onboarding frontend ke `POST /api/owner/onboarding`.

---

## 3. Verifikasi & Pengujian Server
- Backend Bun Test (`apps/api/tests/`): `timezone_dynamic_prompt.test.ts`, `dynamic_prompt_engine.test.ts`, `schedule_integration.test.ts`, `google_calendar_fixes.test.ts`, `jam_operasional_integration.test.ts`.
- Frontend Vitest & Type Check (`apps/web`): `jadwal.ui.test.ts`, `pengaturan.ui.test.ts`, `moderation.ui.test.ts`, serta `bunx svelte-check` (wajib 0 errors).
- Verifikasi Live API & DB di server: akun `nplrahman992@gmail.com` terkonfigurasi `Asia/Makassar` dan container `api` + `web` aktif & sehat.

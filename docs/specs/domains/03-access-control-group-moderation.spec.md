# Spesifikasi Domain 03: Hak Akses Kontak, Grup WhatsApp & Moderasi Anti-SARA

> **Dokumen:** `docs/specs/domains/03-access-control-group-moderation.spec.md`  
> **Cakupan Requirement:** `FR-05` (AccessGate, Auto-Discovery & Re-Invite Grup, Moderasi Teks & Voice Note)  
> **Aktor:** `ACT-02` (Owner Free), `ACT-03` (Owner Pro), `ACT-04` (Pelanggan Umum), `ACT-05` (Anggota Grup)

---

## 1. Ringkasan Domain & Aturan Bisnis Mutlak (*Invariants*)

Domain ini mengatur siapa saja yang boleh dilayani bot (mode Terbuka vs Whitelist vs Blacklist), penemuan otomatis grup WhatsApp termasuk skenario *re-invite* grup lama, profiling perilaku kontak, serta sistem moderasi grup 2-tahap (Strict vs Smart AI) untuk teks maupun Voice Note.

**Invariants:**
- Identitas Owner (WhatsApp maupun Telegram) berstatus **Terlindungi** dan dilarang dihapus atau dimasukkan ke blacklist.
- Grup WhatsApp baru atau hasil *re-invite* otomatis masuk `channel_access_rules` dengan status awal `disabled` (*opt-in* aktivasi oleh Owner) dan tidak menimpa konfigurasi grup yang sudah aktif.
- Saat grup berstatus `disabled` atau pesan di grup tidak memenuhi `trigger_mode` (`mention_or_reply`) dan bukan pelanggaran moderasi, bot wajib diam total (tanpa `readMessages` maupun indikator `composing`).
- Resolusi `@lid` Baileys v7 wajib diterjemahkan ke nomor telepon/JID yang tepat agar mention, pengenalan Owner, dan *re-invite* grup tetap akurat.

---

## 2. Kebutuhan Fungsional (`FR-05`) — Format EARS

| ID | Pernyataan Kebutuhan (EARS) | Prioritas |
| :--- | :--- | :---: |
| `FR-05.1` | `IF` permintaan mencoba menghapus atau mem-blacklist target nomor/ID milik Owner (WhatsApp atau Telegram), `THEN THE SYSTEM SHALL` menolak mutasi tersebut dan mempertahankan status Owner tetap aktif & terlindungi. | `P1` |
| `FR-05.2` | `WHILE` `customer_access_mode = 'whitelist'`, `THE SYSTEM SHALL` hanya membalas kontak pribadi yang terdaftar berstatus `active` di `channel_access_rules` (selain Owner) dan mengabaikan kontak tidak terdaftar. | `P1` |
| `FR-05.3` | `WHEN` sebuah kontak berstatus `blocked` (Blacklist) mengirim pesan, `THE SYSTEM SHALL` mengabaikan pesan tersebut meskipun `customer_access_mode = 'open'`. | `P2` |
| `FR-05.4` | `WHEN` bot WhatsApp terhubung, diundang ke grup baru, diundang ulang (*re-invite*) ke grup lama (`groups.upsert` / `group-participants.update` termasuk LID Baileys v7), atau Owner menekan sinkronisasi (`POST /api/owner/kanal/sync-whatsapp-groups`), `THE SYSTEM SHALL` menyinkronkan seluruh grup `@g.us` melalui `POST /api/internal/whatsapp/sync-groups` ke daftar **Grup Usaha** secara *idempotent* dengan status awal `disabled`. | `P0` |
| `FR-05.5` | `WHILE` grup berstatus `disabled`, `THE SYSTEM SHALL` mengabaikan seluruh pesan dan mention di grup tersebut sampai Owner mengaktifkannya dan menetapkan peran (`admin` atau `assistant`) melalui `PUT /api/owner/kanal/access-rules`. | `P2` |
| `FR-05.6` | `WHEN` moderasi grup aktif dalam mode `strict` dan anggota mengirim teks atau **Voice Note** (pada model `supports_audio = true`) yang melanggar kata terlarang / leksikon anti-SARA (termasuk normalisasi *leetspeak*/unicode), `THE SYSTEM SHALL` mencatat log di `moderation_violation_logs`, menambah hitungan strike di `moderation_sender_strikes`, dan mengirim peringatan dengan mention `@user`. | `P0` |
| `FR-05.7` | `WHEN` moderasi grup aktif dalam mode `smart_ai` dengan `group_moderation_instructions` kustom, `THE SYSTEM SHALL` memverifikasi kata ambigu melalui `AiContextVerifier` tahap kedua sehingga konteks yang diizinkan (mis. konteks petshop) lolos tanpa strike, sementara makian tetap ditindak. | `P2` |
| `FR-05.8` | `WHEN` Owner memicu analisis profil perilaku kontak (`POST /api/owner/kanal/analyze-behavior`), `THE SYSTEM SHALL` mengevaluasi riwayat percakapan kontak dengan mengunci akun Free/kehabisan kredit ke model gratis (`nvidia/nemotron-3.5-lightning-free`) dan menyimpan ringkasan pada aturan akses terkait. | `P2` |

---

## 3. Kontrak Antarmuka

- **HTTP Endpoints (`apps/api`):**
  - `GET /api/owner/kanal/access-rules`, `PUT /api/owner/kanal/access-rules`, `PUT /api/owner/kanal/global-access`
  - `POST /api/owner/kanal/sync-whatsapp-groups`, `POST /api/internal/whatsapp/sync-groups`
  - `POST /api/owner/kanal/analyze-behavior`
  - `GET /api/owner/kanal/moderation/strikes`, `DELETE /api/owner/kanal/moderation/strikes/:id`, `GET /api/owner/kanal/moderation/logs`
- **Bot Gateway (`apps/bot`):**
  - `GET /whatsapp/groups/:sessionId`
  - Event Baileys: `groups.upsert`, `group-participants.update`, `GroupDiscoveryHandler.fetchParticipatingGroups`
- **Database (`PostgreSQL`):**
  - Tabel: `channel_access_rules`, `moderation_lexicons`, `moderation_sender_strikes`, `moderation_violation_logs`, `bot_configs`
- **UI Panel (`apps/web`):**
  - [`apps/web/src/panels/users/kanal/`](../../../apps/web/src/panels/users/kanal/)

---

## 4. Transisi Status & Kasus Batas
- Grup: `Discovered (disabled, admin, mention_or_reply) -> Owner Aktifkan (active, admin|assistant) -> Nonaktifkan (disabled)`.
- Voice Note Moderasi: jika `supportsAudio = false`, transkripsi dan moderasi audio dilewati secara aman tanpa error; jika audio sudah ditranskripsikan pada tahap moderasi (`preTranscribedAudioText`), `MediaPreprocessor` wajib memakai ulang hasil transkripsi tanpa memanggil API transkripsi dua kali.

---

## 5. Pemetaan Verifikasi
- **Whitebox Unit & Integration:**
  - [`owner_protection_multichannel.unit.test.ts`](../../../apps/api/tests/unit/bot/owner_protection_multichannel.unit.test.ts), [`sync_whatsapp_groups_internal.unit.test.ts`](../../../apps/api/tests/unit/bot/sync_whatsapp_groups_internal.unit.test.ts)
  - [`channel_access_behavior_profiling.unit.test.ts`](../../../apps/api/tests/unit/owner/channel_access_behavior_profiling.unit.test.ts), [`personalisasi_moderation.unit.test.ts`](../../../apps/api/tests/unit/owner/personalisasi_moderation.unit.test.ts)
  - [`moderation_engine.unit.test.ts`](../../../apps/api/tests/unit/chat/moderation_engine.unit.test.ts), [`moderation_ai_verifier.unit.test.ts`](../../../apps/api/tests/unit/chat/moderation_ai_verifier.unit.test.ts), [`moderation_hardening.unit.test.ts`](../../../apps/api/tests/unit/chat/moderation_hardening.unit.test.ts), [`moderation_tracking.unit.test.ts`](../../../apps/api/tests/unit/chat/moderation_tracking.unit.test.ts), [`group_audio_and_logs_guard.unit.test.ts`](../../../apps/api/tests/unit/chat/group_audio_and_logs_guard.unit.test.ts)
  - [`whatsapp_group_sync.integration.test.ts`](../../../apps/api/tests/integration/bot/whatsapp_group_sync.integration.test.ts), [`group_moderation_pipeline.integration.test.ts`](../../../apps/api/tests/integration/chat/group_moderation_pipeline.integration.test.ts), [`group_pipeline_e2e.integration.test.ts`](../../../apps/api/tests/integration/chat/group_pipeline_e2e.integration.test.ts)
  - Bot & Web: [`group_discovery.test.ts`](../../../apps/bot/tests/whatsapp/group_discovery.test.ts), [`group_gateway.test.ts`](../../../apps/bot/tests/common/group_gateway.test.ts), [`mention_lid_resolution.test.ts`](../../../apps/bot/tests/whatsapp/mention_lid_resolution.test.ts), [`moderation.ui.test.ts`](../../../apps/web/src/panels/users/kanal/moderation.ui.test.ts)
- **Blackbox Scenarios:** `BB-05.1`, `BB-05.2`, `BB-05.3`, `BB-05.4`, `BB-05.5`, `BB-05.6`, `BB-05.7`

# Arsitektur Sistem & Antarmuka Eksternal — Meseid

> **Dokumen:** `docs/specs/01-system-architecture.md`  
> **Referensi Skema DB:** [database.md](../database.md) (51 tabel, 9 view, 41 routine) | [erd.md](../erd.md)

---

## 1. Diagram Arsitektur Komponen

```mermaid
flowchart LR
    subgraph Clients["Klien & Kanal Pengguna"]
        WEB_USER["Browser Owner / Admin"]
        WA_APP["WhatsApp (Owner, Pelanggan, Grup)"]
        TG_APP["Telegram (Owner, Pelanggan, Grup)"]
    end

    subgraph Platform["Platform Produksi Meseid (Docker Compose)"]
        WEB["apps/web\nSvelteKit 5 + Tailwind\n(11 Panel User + 7 Panel Admin)"]
        API["apps/api\nBun + ElysiaJS\n(150 REST Endpoints + Workers)"]
        BOT["apps/bot\nNode 22 + Hono + Baileys + Grammy\n(11 Gateway Endpoints)"]
        PG[("PostgreSQL 16\n51 Tabel + RLS 3-Role")]
        REDIS[("Redis\nAuth WA, Locks, Cache FX")]
    end

    subgraph External["Layanan Eksternal"]
        GOAUTH["Google OAuth 2.0\n(SSO, Calendar, Drive, Sheets)"]
        AI_GW["Multi-Provider AI Gateway\n(Vercel AI Gateway / OpenRouter / dll)"]
        MIDTRANS["Midtrans Payment Gateway\n(Snap Checkout & Webhook)"]
        FX_API["Public FX Oracles\n(open.er-api, frankfurter, jsdelivr)"]
    end

    WEB_USER -->|HTTPS + Cookie JWT| WEB
    WEB -->|/api/*| API
    WA_APP <-->|Baileys WebSocket| BOT
    TG_APP <-->|Bot API Polling/Webhook| BOT
    BOT <-->|/api/chat/inbound & /api/internal/*\n(x-internal-secret)| API
    API -->|meseid_owner/admin/system_ctx| PG
    API <--> REDIS
    BOT <-->|wa:session:owner_*| REDIS
    API <--> GOAUTH
    API <--> AI_GW
    API <--> MIDTRANS
    API --> FX_API
```

---

## 2. Pemetaan Layanan Internal (`apps/*`)

| Layanan | Runtime & Framework | Tanggung Jawab Utama | Titik Masuk Utama |
| :--- | :--- | :--- | :--- |
| **`apps/web`** | SvelteKit 5, TypeScript, Vite, Tailwind CSS | Dashboard Owner (10 tab + `/overview`), Dashboard Admin (7 kanal di `/dashboard-admin`), landing & login `/join-us`. | [`apps/web/src/routes/`](../../apps/web/src/routes/) |
| **`apps/api`** | Bun, ElysiaJS, Postgres.js | Autentikasi OAuth & sesi, 150 endpoint REST (`/api/auth`, `/api/owner`, `/api/admin`, `/api/bot`, `/api/chat`, `/api/billing`, `/api/internal`), Chat Pipeline & AI Adapter, Finance MCP, Schedule Reminder Worker, FX Scheduler. | [`apps/api/src/routes/index.ts`](../../apps/api/src/routes/index.ts) |
| **`apps/bot`** | Node 22, Hono, Baileys v7, Grammy | Manajemen lifecycle sesi multi-tenant WhatsApp (`owner_<uuid>`) & Telegram, Redis Auth State, *ChatPacer* anti-ban (15–20 dtk), auto-discovery grup WA, pengiriman outbound teks/gambar/dokumen, serta auto-restore saat startup. | [`apps/bot/src/index.ts`](../../apps/bot/src/index.ts) |

---

## 3. Alur Pemrosesan Pesan Inbound (*Chat Pipeline*)

```mermaid
flowchart TD
    IN["Pesan Masuk WA / Telegram"] --> PACER["ChatPacer (apps/bot)\nDebounce 15-20 dtk, pisah DM vs Grup"]
    PACER -->|POST /api/chat/inbound| REC["1. InboundRecorder\nIdempotensi hash + external_message_id"]
    REC --> OWN["2. OwnerResolver\nResolusi tenant, cek status suspended,\nidentifikasi Owner vs Pelanggan"]
    OWN --> GATE["3. AccessGate & Moderasi\nCek mode open/whitelist/blacklist,\ngrup aktif, moderasi teks/VN Strict vs Smart AI"]
    GATE --> PRE["4. PresetResolver & Allowance\nPilih preset Dual Persona (Pure DB)\n+ validasi kredit USD / kuota harian"]
    PRE --> MEDIA["5. MediaPreprocessor & MemoryWindowReader\nTranskripsi audio, konteks foto/KB,\nringkas memori (model = preset aktif) di luar TX"]
    MEDIA --> ORCH["6. DiscussionOrchestrator\nGenerator AI -> Guardrail -> Refine (maks 2 putaran)\n+ Eksekusi MCP Keuangan / Dokumen / Jadwal"]
    ORCH --> OUT["7. Formatter & Persistensi\nCatat usage USD, simpan riwayat,\nkirim balasan + lampiran via Bot Gateway"]
```

---

## 4. Matriks Antarmuka Eksternal

| Integrasi Eksternal | Arah | Protokol & Autentikasi | Modul Implementasi |
| :--- | :---: | :--- | :--- |
| **Google OAuth 2.0 (SSO)** | 2-Arah | HTTPS OAuth 2.0 Authorization Code + CSRF state cookie | [`apps/api/src/routes/auth.ts`](../../apps/api/src/routes/auth.ts) |
| **Google Calendar API** | 2-Arah | HTTPS REST + OAuth token terenkripsi (`google_connections`) | [`apps/api/src/modules/owner/jadwal/`](../../apps/api/src/modules/owner/jadwal/) |
| **Google Drive & Sheets API** | 2-Arah | HTTPS REST + OAuth inkremental (*Never Downgrade Scopes*) | [`apps/api/src/modules/finance/`](../../apps/api/src/modules/finance/) |
| **Multi-Provider AI Gateway** | Outbound | HTTPS OpenAI-compatible + Bearer API key dari tabel `ai_providers` | [`apps/api/src/adapters/ai/`](../../apps/api/src/adapters/ai/) |
| **Midtrans Snap & Webhook** | 2-Arah | HTTPS Basic Auth (Server Key) + verifikasi SHA-512 signature webhook | [`apps/api/src/modules/billing/`](../../apps/api/src/modules/billing/) |
| **Public FX Oracles** | Outbound | HTTPS GET (4 penyedia berjenjang: `open.er-api`, `frankfurter`, 2× `fawazahmed0`) | [`apps/api/src/modules/fx/`](../../apps/api/src/modules/fx/) |
| **Bot Gateway Internal Bridge** | 2-Arah | HTTP internal Docker network + header `x-internal-secret` (timing-safe) | [`apps/api/src/routes/internal.ts`](../../apps/api/src/routes/internal.ts), [`apps/bot/src/index.ts`](../../apps/bot/src/index.ts) |

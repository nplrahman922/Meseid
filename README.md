<div align="center">

<img src="apps/web/static/favicon.svg" alt="Meseid Logo" width="96" />

# Meseid

**AI Business Assistant on WhatsApp and Telegram for MSMEs (UMKM).**
_Just text it. We'll do the books._

**English** | [Bahasa Indonesia](README.id.md)

![Version](https://img.shields.io/badge/version-v2.4.0-1DD205)
![Runtime](https://img.shields.io/badge/runtime-Bun%20%7C%20Node.js%2022-black)
![Backend](https://img.shields.io/badge/backend-Elysia.js%20%7C%20Hono-0E6B2B)
![Frontend](https://img.shields.io/badge/frontend-SvelteKit%205%20%2B%20Tailwind%204-orange)
![Database](https://img.shields.io/badge/database-PostgreSQL%2016%20%2B%20RLS-blue)
![Cache](https://img.shields.io/badge/cache-Redis%207-DC382D)
![Docker](https://img.shields.io/badge/deploy-Docker%20Compose-2496ED)
![License](https://img.shields.io/badge/license-AGPL--3.0-purple)

</div>

---

## Table of Contents

- [About the Project](#about-the-project)
- [Key Features](#key-features)
- [Architecture and Data Flow](#architecture-and-data-flow)
- [Tech Stack](#tech-stack)
- [Repository Structure](#repository-structure)
- [Quick Start with Docker Compose](#quick-start-with-docker-compose)
- [Manual Local Development](#manual-local-development)
- [Environment Configuration](#environment-configuration)
- [Testing, CI/CD, and Release Workflow](#testing-cicd-and-release-workflow)
- [Security and Privacy](#security-and-privacy)
- [Author and License](#author-and-license)

---

## About the Project

**Meseid** is a multi-tenant AI business assistant platform built for MSMEs (UMKM) that operates directly inside **WhatsApp** and **Telegram**—so business owners and customers never need to install another app. Owners can send text, voice notes, receipts, or documents to record double-entry accounting transactions, generate financial statements, manage schedules, and automate 24/7 customer service grounded in their business Knowledge Base.

### User Roles

| Role             | Description                                                                                                              | Interface                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| **Owner**        | MSME business owner managing transactions, reports, schedules, Knowledge Base, bot personas, channels, and follow-ups.   | WhatsApp / Telegram (Assistant mode) & Owner Web App |
| **Customer**     | End-customer chatting with the business. Strictly grounded in public Knowledge Base & live sheets; zero internal access. | WhatsApp / Telegram (Store Admin mode)               |
| **System Admin** | Monitors platform health, AI providers/models, token usage, billing plans, error logs, and account status (metadata).    | Admin Web Console                                    |

---

## Key Features

### 1. Dual-Persona AI Engine & Secondary Guardrail Judge
- **Owner Assistant (`assistant`)**: Private operational co-pilot for bookkeeping, financial analysis, receipt OCR, document reading, and scheduling.
- **Store Admin (`admin`)**: 24/7 customer service grounded strictly in the tenant's public Knowledge Base, operating hours, and custom persona rules.
- **Critique & Refine Loop**: Every customer-facing reply is audited by a Secondary Guardrail Judge with multi-turn conversation awareness to prevent hallucinations and internal data leaks.

### 2. Knowledge Base, Live Google Sheets, Media & Multi-Bubble Natural Reply
- **Static Knowledge Base & Media**: Supports dynamic categories, public vs. internal visibility, and up to 3 image attachments per entry (catalogs, pricelists, QRIS payment codes) with anti-spam cooldowns.
- **Multi-Bubble Natural Reply (1–3 Bubbles)**: Admin mode can split long responses or templates into 1–3 natural sequential chat bubbles with typing indicators (`typing`/`composing`). Includes both a global Persona Bot toggle and a per-entry **Separate Bubble** toggle (`send_as_separate_bubble`) so forms and templates are easy for customers to copy-paste.
- **Live Spreadsheet Knowledge Base (Google Sheets)**: Connects live Google Sheets via Google Picker (`drive.file`), create-in-Drive (+ CSV import), or public read-only CSV links with **Column Allowlist** privacy, configurable header rows, keyword pre-filtering, and lazy refresh.
- **Unanswered Questions Queue**: Automatically logs questions the bot could not answer so owners can convert them into Knowledge Base entries in one click.

### 3. Safe 5-Layer Multi-Format File Reader (`v2.4.0`)
- Safely ingests **PDF, DOCX, XLSX, CSV, TXT, and images** across WhatsApp, Telegram, and Mesi Copilot.
- Protected by a 5-layer pipeline: extension/MIME/magic-byte verification, strict byte and page/row limits, sandboxed text extraction, prompt-injection sanitization, and tenant isolation.

### 4. Double-Entry Accounting & Versioned Financial Documents
- Deterministic accounting engine: general journal (`jurnal_umum`), general ledger (`buku_besar`), cash book (`buku_kas`), subledgers (`buku_pembantu`), trial balance (`neraca_saldo`), fixed assets (`buku_aset_tetap`), and UMKM PP 55 tax tracking.
- **All financial figures are computed deterministically in code—never hallucinated by AI.**
- Two-step owner confirmation for mutating actions, receipt OCR, versioned document history, export to PDF/DOCX/XLSX, and Google Drive / Google Sheets sync.

### 5. Scheduling, Group Moderation, Welcome Messages & Proactive Follow-Up
- **Google Calendar Scheduling**: Create/edit/cancel schedules, conflict detection, automated reminders, and optional customer booking with owner approval.
- **Group Moderation & Welcome Messages (`v2.3.0`)**: Smart AI or strict lexicon moderation with strike tracking, plus customizable WhatsApp/Telegram group welcome messages with member batching, cooldowns, and optional Pro AI variation.
- **Proactive Follow-Up Engine**: KB-aware evaluator that identifies stalled or high-intent leads and drafts approval-first follow-up messages.

### 6. Mesi Studio Copilot, MCP Server & Dashboard v2
- **Mesi Studio & Meseid MCP Server**: Built-in web copilot plus an MCP server exposing Knowledge Base, persona, moderation, access rules, operating hours, AI model selection, and follow-up tools.
- **Owner Dashboard & Admin Console v2 (`v2.1.0`–`v2.2.2`)**: Dashboard-scoped 3-mode theme (Light / Warm Obsidian Night / System), real-time SSE updates, multi-provider AI key management (encrypted AES-256-GCM in PostgreSQL), and Midtrans billing (Free & Pro tiers + top-up credits).

---

## Architecture and Data Flow

Meseid uses a **Modular Monolith API + Thin Bot Gateway** architecture across **5 isolated Docker containers**:

| Container    | Stack                                       | Responsibility                                                                        |
| ------------ | ------------------------------------------- | ------------------------------------------------------------------------------------- |
| **web**      | SvelteKit 5 (Static SPA) + Nginx Alpine     | Landing page, Owner Dashboard, Admin Console, Mesi Studio & reverse proxy for `/api/` |
| **api**      | Bun 1 + Elysia.js                           | Business logic, AI pipeline, accounting, documents, scheduling, MCP server & REST API |
| **bot**      | Node.js 22 Slim + Hono + Baileys + grammY   | Thin WhatsApp & Telegram gateway: debounce pacing, typing indicators, media transport |
| **postgres** | PostgreSQL 16 Alpine                        | Multi-tenant relational store enforced by Row-Level Security (`meseid_app` role)      |
| **redis**    | Redis 7 Alpine                              | WhatsApp session sync, rate/cooldown caches, debounce buffers & distributed locks     |

```text
WhatsApp (Baileys) ──┐
                     ├──> [ bot ] ──(internal Docker network)──> [ api ] ──> [ postgres (RLS) ]
Telegram (grammY)  ──┘       │                                      │   └──> [ redis ]
                             └──────────────> [ redis ]             ├──> Multi-Provider AI (LLM / OCR)
                                                                    ├──> Google Workspace (Drive / Sheets / Calendar)
[ web ] (Nginx + SvelteKit 5 SPA) ──(/api/*)──────────────────────> └──> Midtrans Payment Gateway
```

### Core Engineering Principles
- **Thin Bot Gateway**: All authorization, idempotency, quotas, AI orchestration, and accounting live exclusively in `api`. WhatsApp/Telegram sessions are strictly bound to `owner_<owner_id>` (fail-closed; fallback `"default"` sessions are strictly forbidden).
- **Non-Blocking DB Transactions**: PostgreSQL transactions never stay open during external HTTP, Google Workspace, or LLM API calls.
- **File-Level SRP (`AGENTS.md`)**: Backend actions and controllers follow a strict *1 file = 1 operation* pattern with a hard limit of **400 lines per file** across `apps/api`, `apps/bot`, and `apps/web`.

---

## Tech Stack

| Layer                  | Technology                                                        |
| ---------------------- | ----------------------------------------------------------------- |
| **API Runtime & Web**  | [Bun](https://bun.sh) (v1+), [Elysia.js](https://elysiajs.com)    |
| **Bot Runtime & HTTP** | [Node.js](https://nodejs.org) 22 Slim, [Hono](https://hono.dev)   |
| **Messaging Channels** | [Baileys](https://github.com/WhiskeySockets/Baileys) v7, [grammY](https://grammy.dev) |
| **Frontend & Styling** | [SvelteKit](https://kit.svelte.dev) 5, Svelte 5, Tailwind CSS v4  |
| **Reverse Proxy**      | [Nginx](https://nginx.org) Alpine                                 |
| **Database & Cache**   | [PostgreSQL](https://www.postgresql.org) 16 (RLS), [Redis](https://redis.io) 7 |
| **Document Parsing**   | `unpdf`, `pdf-lib`, `mammoth`, `exceljs`                          |
| **Integrations**       | Google OAuth 2.0, Drive, Sheets, Picker, Calendar, Midtrans       |
| **Testing**            | `bun test`, `vitest`, `tsx --test` (`node:test`)                  |

---

## Repository Structure

```text
meseid/
├── .github/workflows/        # CI Verification, Deploy Production, 1-Click Rollback
├── apps/
│   ├── api/                  # Bun + Elysia modular monolith API
│   │   ├── src/
│   │   │   ├── adapters/     # Multi-provider AI, Google Workspace, Midtrans
│   │   │   ├── config/       # Typed environment configuration
│   │   │   ├── db/schema/    # Base SQL schema, RLS policies, triggers & incremental migrations
│   │   │   ├── modules/      # admin, auth, billing, bot, chat, copilot, documents, finance, fx, mcp-server, owner, realtime
│   │   │   └── routes/       # Elysia route definitions & schemas
│   │   └── tests/            # Unit & integration test suites
│   ├── bot/                  # Thin Node.js WhatsApp & Telegram gateway
│   │   ├── src/
│   │   │   ├── common/       # Chat pacer, multi-bubble helper, image optimizer
│   │   │   ├── telegram/     # grammY router, controllers, multi-bubble sender
│   │   │   └── whatsapp/     # Baileys sessions, Redis auth, events, multi-bubble dispatcher
│   │   └── tests/            # Bot unit tests
│   └── web/                  # SvelteKit 5 SPA (Landing, Owner Dashboard, Admin Console, Studio)
├── db/init/                  # Optional one-time PostgreSQL init scripts
├── docs/                     # SRS, domain specs, traceability matrix & proposals
├── AGENTS.md                 # Architecture, UI, and Git PR workflow rules
├── VERSION                   # Current SemVer release tag (v2.4.0)
├── docker-compose.yml        # 5-service production/local Docker stack
└── .env.example              # Environment variable template
```

---

## Quick Start with Docker Compose

### Prerequisites
- [Docker Engine](https://docs.docker.com/get-docker/) (v20+) and [Docker Compose](https://docs.docker.com/compose/) (v2+)

### Steps
1. Copy the environment template and fill in required secrets:
   ```bash
   cp .env.example .env
   ```
2. Build and start all 5 containers in the background:
   ```bash
   docker compose up -d --build
   ```
3. Verify container health:
   ```bash
   docker compose ps
   ```
4. Check endpoints:
   ```bash
   # Web UI (default WEB_PORT=80, or 8080 if set in .env)
   curl -i http://localhost/

   # API health via Nginx reverse proxy
   curl -i http://localhost/api/health

   # Direct API health (localhost only)
   curl -i http://127.0.0.1:3000/health
   ```

### Services & Default Ports

| Service      | Base Image                | Host / Internal Port                 | Memory Limit | Healthcheck              |
| ------------ | ------------------------- | ------------------------------------ | ------------ | ------------------------ |
| **web**      | Nginx Alpine              | `${WEB_PORT:-80}:80`                 | 64 MB        | Reverse proxy `/api/*`   |
| **api**      | Bun 1                     | `127.0.0.1:3000:3000`                | 512 MB       | `GET /health`            |
| **bot**      | Node.js 22 Slim           | `127.0.0.1:3001:3001` (internal API) | 512 MB       | `GET /health`            |
| **postgres** | PostgreSQL 16 Alpine      | `127.0.0.1:5432:5432`                | 512 MB       | `pg_isready`             |
| **redis**    | Redis 7 Alpine            | `127.0.0.1:6379:6379`                | 256 MB       | `redis-cli ping`         |

> **Warning:** Never run `docker compose down -v` on a server with live data—the `-v` flag permanently deletes PostgreSQL, Redis, and WhatsApp session volumes.

---

## Manual Local Development

Run PostgreSQL and Redis via Docker, then start each app locally:

```bash
# 1. Start infrastructure
docker compose up -d postgres redis

# 2. API (Bun)
cd apps/api
bun install
bun run db:migrate
bun run dev

# 3. Bot (Node.js 22+)
cd apps/bot
npm install
npm run dev

# 4. Web (SvelteKit 5)
cd apps/web
bun install
bun run dev
```

---

## Environment Configuration

Refer to [.env.example](.env.example) for the full template. Key groups:

- **Core & Database**: `NODE_ENV`, `ADMIN_EMAILS`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`, `APP_DB_PASSWORD`, `APP_DATABASE_URL`, `REDIS_PASSWORD`, `REDIS_URL`.
- **Security**: `SESSION_SECRET`, `ENCRYPTION_KEY` (64-char hex for AES-256-GCM), `INTERNAL_API_SECRET`.
- **Google Workspace**: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, plus optional `GOOGLE_PICKER_API_KEY` & `GOOGLE_APP_ID` for Live Spreadsheet Google Picker.
- **Billing (Midtrans)**: `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, `MIDTRANS_SIGNATURE_KEY`, `MIDTRANS_IS_PRODUCTION`.
- **Telegram & WhatsApp**: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_MODE` (`polling` or `webhook`), `TELEGRAM_WEBHOOK_URL`, `TELEGRAM_WEBHOOK_SECRET`, `WA_SESSION_PATH`.

> **AI Provider Keys**: OpenRouter, Gemini Direct, Groq, Qwen, Vercel AI Gateway keys and Free/Pro model presets are managed directly in **Admin Console → Provider & Model AI** (encrypted with AES-256-GCM in PostgreSQL) and do not need to be placed in `.env`.

---

## Testing, CI/CD, and Release Workflow

### Running Tests Locally

```bash
# API unit tests (Bun)
cd apps/api && bun test tests/unit/

# Web unit tests & production build (Vitest + Vite)
cd apps/web && bun run test && bun run build

# Bot unit tests & TypeScript build (Node.js)
cd apps/bot && npm test && npm run build
```

### Pull Request & Production Pipelines
All changes follow a strict **PR-only workflow into `main`** (direct pushes to `main` are prohibited; see [AGENTS.md](AGENTS.md)):
1. **CI Verification (`.github/workflows/ci.yml`)**: Runs `API Unit Tests`, `Web Tests & Production Build`, and `Bot Tests & TypeScript Build` on every PR.
2. **Deploy Production (`.github/workflows/deploy-prod.yml`)**: Triggered on merge to `main`; creates a PostgreSQL backup, deploys updated services, and verifies `/api/health`.
3. **1-Click Rollback (`.github/workflows/rollback-prod.yml`)**: Restores any tagged SemVer release (`VERSION`) quickly if needed.

---

## Security and Privacy

- **Multi-Tenant Row-Level Security (RLS)**: Runtime queries execute under the restricted `meseid_app` role (`NOINHERIT`, `NOSUPERUSER`, `NOBYPASSRLS`) with strict `owner_id` isolation.
- **Encrypted Credentials**: OAuth tokens, AI provider keys, and sensitive credentials are encrypted at rest with AES-256-GCM.
- **Strict Role Separation**: System Admins view operational metadata only—never customer chat content or private financial records; customers cannot access internal data or accounting tools.
- **Data Privacy Compliance (UU PDP No. 27/2022)**: Full owner data export (portability) and account erasure endpoints are built into the platform.

---

## Author and License

Created and maintained by [**Enbee**](https://github.com/nplrahman922).

Licensed under the **GNU Affero General Public License v3.0** — see [LICENSE](LICENSE) for details.

<div align="center">

© 2026 Meseid. All rights reserved.

</div>

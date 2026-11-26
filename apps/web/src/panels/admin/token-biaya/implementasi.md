# Blueprint Kanal Admin 3: Token & Biaya (`token-biaya`)

Pusat analitik konsumsi token AI, biaya aktual platform (USD & IDR), perbandingan beban model gratis vs berbayar, serta deteksi anomali pemakaian atau latensi model.

*(Catatan: Pengaturan kredensial multi-platform API AI dan pengelolaan katalog model/parameter token dipisahkan ke kanal khusus [Provider & Model AI](../provider-model-ai/implementasi.md) agar fokus analisis biaya tetap bersih dan file tidak melebihi batas baris `AGENTS.md`).*

---

## 1. Fitur Frontend (`apps/web/src/panels/admin/token-biaya/`)

### Struktur Berkas
```text
apps/web/src/panels/admin/token-biaya/
├── implementasi.md
├── token-biaya.types.ts
├── token-biaya-api.service.ts
├── TokenBiayaRoot.svelte
└── components/
    ├── TokenSummaryHeader.svelte       # Filter periode (7 hari, 30 hari, bulan ini) + info kurs FX Oracle USD/IDR aktif
    ├── TokenCostStatsGrid.svelte       # 4 KPI: Total Token, Estimasi Biaya AI (USD/IDR), Kredit Terpotong (Wallet), Rata-rata Latensi
    ├── DailyCostTrendChart.svelte      # Grafik batang/area harian: Biaya AI Gateway vs Pemotongan Kredit Pelanggan
    ├── ModelUsageBreakdownTable.svelte # Breakdown dari v_admin_token_usage per model & fitur (chat / ocr / report)
    └── TopTenantsUsageTable.svelte     # Peringkat tenant pemakai token & biaya tertinggi (deteksi lonjakan paket Free / Unlimited)
```

### Fitur & Interaksi UI
1. **Filter Periode & Konversi Live USD → IDR (`TokenSummaryHeader.svelte`):**
   - Memilih rentang waktu `Hari Ini`, `7 Hari Terakhir`, `30 Hari Terakhir`, atau rentang kustom; seluruh angka biaya menampilkan USD (4–6 desimal) dan ekuivalen Rupiah berdasarkan kurs FX Oracle terkini.
2. **Analisis Margin & Beban Gratis vs Pro (`TokenCostStatsGrid.svelte` & `DailyCostTrendChart.svelte`):**
   - Membandingkan estimasi biaya riil dari `token_usage_logs` terhadap total pemotongan kredit di `credit_ledger` (`usage_debit`), sehingga Admin langsung melihat berapa subsidi yang keluar untuk tier Gratis / Promo Unlimited vs pendapatan kredit Pro.
3. **Performa & Error Rate per Model (`ModelUsageBreakdownTable.svelte`):**
   - Menampilkan total call, input/output token, biaya USD, rata-rata latensi (`avg_latency_ms`), dan persentase status `error`/`timeout` per model AI (misal memantau efektivitas `nemotron-free` vs `gpt-4o-mini` Guardrail vs `gemini-2.5-flash`).
4. **Top Pemakai per Tenant (`TopTenantsUsageTable.svelte`):**
   - Membantu Admin mendeteksi penyalahgunaan/spam bot pada akun Free atau beban ekstrem akun Pro Unlimited (hanya nama bisnis + angka agregat token, tanpa isi prompt).

---

## 2. Fitur Backend (`apps/api/src/modules/admin/`)

### Fondasi DB yang Sudah Ada
- View `v_admin_token_usage` ([016_admin_views.sql](../../../../../apps/api/src/db/migrations/016_admin_views.sql#L27-L41)) dan kolom selektif pada `token_usage_logs` (`model`, `feature`, `input_tokens`, `output_tokens`, `total_tokens`, `cost_estimate`, `latency_ms`, `status`, `created_at`).

### Struktur Berkas Backend
```text
apps/api/src/modules/admin/
├── actions/
│   ├── get-admin-token-summary.action.ts      # Ringkasan KPI periode, tren harian biaya AI vs debit credit_ledger
│   ├── list-admin-model-telemetry.action.ts   # Agregasi per model & feature termasuk error/timeout rate
│   └── list-admin-top-token-owners.action.ts  # Top N owner berdasarkan total_tokens / cost_estimate pada periode terpilih
└── controllers/
    └── get-admin-token-analytics.controller.ts # Controller GET /api/admin/telemetry/tokens
```

### Kontrak API
- `GET /api/admin/telemetry/tokens?days=30`
- Tidak mengembalikan `request_id` yang mengandung teks pesan atau data isi chat.

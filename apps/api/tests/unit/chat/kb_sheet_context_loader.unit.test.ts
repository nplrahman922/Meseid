import { describe, it, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  KbSheetContextLoader,
  isSheetSnapshotStale,
} from "../../../src/modules/chat/pipeline/kb-sheet-context.loader";
import type { KbSheetSourceRecord } from "../../../src/modules/owner/kb/sheets/kb-sheet.types";

function buildMockSource(overrides: Partial<KbSheetSourceRecord> = {}): KbSheetSourceRecord {
  return {
    id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
    owner_id: "11111111-2222-3333-4444-555555555555",
    category: "Data Langsung",
    title: "Ketersediaan Mentor",
    source_mode: "public_url",
    spreadsheet_id: "1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs",
    spreadsheet_url: "https://docs.google.com/spreadsheets/d/1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs/edit",
    sheet_name: "Sheet1",
    sheet_gid: null,
    header_row_index: 1,
    available_columns: ["Domisili_Kota", "Software", "Status", "No_WA_Mentor"],
    selected_columns: ["Domisili_Kota", "Software", "Status"],
    is_internal: false,
    is_active: true,
    ai_instructions: "Jika status ON_REQUEST, tawarkan kelas Online terlebih dahulu.",
    sync_ttl_seconds: 180,
    row_count: 1,
    snapshot_rows: [{ Domisili_Kota: "Semarang", Software: "SketchUp", Status: "READY" }],
    snapshot_text: "1. Domisili_Kota: Semarang | Software: SketchUp | Status: READY",
    sync_status: "synced",
    last_synced_at: new Date().toISOString(),
    last_sync_error: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

describe("Live Spreadsheet KB: Context Loader, Lazy Refresh, Singleflight & Schema Security", () => {
  it("memverifikasi skema DB kb_sheet_sources memiliki RLS, trigger immutability, dan filter is_internal di ContextLoader", () => {
    const tenancySql = readFileSync(
      resolve(__dirname, "../../../src/db/schema/02_tables/01_tenancy.sql"),
      "utf-8"
    );
    expect(tenancySql).toContain("CREATE TABLE IF NOT EXISTS kb_sheet_sources");

    const triggersSql = readFileSync(
      resolve(__dirname, "../../../src/db/schema/05_triggers/all_triggers.sql"),
      "utf-8"
    );
    expect(triggersSql).toContain("'kb_sheet_sources'::regclass");

    const rlsSql = readFileSync(
      resolve(__dirname, "../../../src/db/schema/06_security/01_tenancy_and_finance_rls.sql"),
      "utf-8"
    );
    expect(rlsSql).toContain("'kb_sheet_sources'::regclass");
    expect(rlsSql).toContain("system_ctx_kb_sheet_sources");

    const incrementalMigrationSql = readFileSync(
      resolve(__dirname, "../../../src/db/schema/migrations/001_kb_sheet_sources.sql"),
      "utf-8"
    );
    expect(incrementalMigrationSql).toContain("CREATE TABLE IF NOT EXISTS kb_sheet_sources");
    expect(incrementalMigrationSql).toContain("CALL util_create_owner_policy('kb_sheet_sources'::regclass)");

    const contextLoaderSrc =
      readFileSync(
        resolve(__dirname, "../../../src/modules/chat/pipeline/context-loader.ts"),
        "utf-8"
      ) +
      "\n" +
      readFileSync(
        resolve(__dirname, "../../../src/modules/chat/pipeline/kb-scope-query.helper.ts"),
        "utf-8"
      );
    expect(contextLoaderSrc).toContain("FROM kb_sheet_sources");
    expect(contextLoaderSrc).toContain("is_internal = false");
  });

  it("memakai snapshot cache langsung (0 fetch eksternal) bila umur data masih di bawah TTL", async () => {
    const now = Date.now();
    const freshSource = buildMockSource({
      last_synced_at: new Date(now - 30_000).toISOString(),
      sync_ttl_seconds: 180,
    });
    expect(isSheetSnapshotStale(freshSource, now)).toBe(false);

    let fetchCalls = 0;
    const blocks = await KbSheetContextLoader.buildPromptBlocks(
      [freshSource],
      { timezone: "Asia/Jakarta", userMessage: "ada kelas sketchup semarang?" },
      {
        nowMs: () => now,
        fetchMatrix: async () => {
          fetchCalls++;
          throw new Error("Tidak boleh memanggil fetch jika cache masih segar");
        },
      }
    );

    expect(fetchCalls).toBe(0);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toContain("Ketersediaan Mentor");
    expect(blocks[0]).toContain("Semarang");
    expect(blocks[0]).toContain("Aturan Baca Data: Jika status ON_REQUEST");
  });

  it("melakukan lazy-refresh dengan singleflight lock (5 panggilan serentak = 1 fetch eksternal)", async () => {
    const now = Date.now();
    const staleSource = buildMockSource({
      id: "bbbbbbbb-1111-2222-3333-444444444444",
      last_synced_at: new Date(now - 600_000).toISOString(),
      sync_ttl_seconds: 180,
    });
    expect(isSheetSnapshotStale(staleSource, now)).toBe(true);

    let fetchCalls = 0;
    let dbUpdates = 0;
    const deps = {
      nowMs: () => now,
      runSystemTx: async (fn: any) =>
        fn(async () => {
          dbUpdates++;
          return [];
        }),
      fetchMatrix: async () => {
        fetchCalls++;
        await new Promise((r) => setTimeout(r, 30));
        return {
          spreadsheetTitle: "Ketersediaan Mentor",
          availableSheets: [{ title: "Sheet1", gid: null }],
          activeSheetName: "Sheet1",
          activeSheetGid: null,
          rawRows: [
            ["Domisili_Kota", "Software", "Status", "No_WA_Mentor"],
            ["Semarang", "SketchUp", "FULL", "089999999999"],
            ["Yogyakarta", "Revit", "READY", "087777777777"],
          ],
        };
      },
    };

    const results = await Promise.all([
      KbSheetContextLoader.buildPromptBlocks([staleSource], { timezone: "Asia/Jakarta" }, deps),
      KbSheetContextLoader.buildPromptBlocks([staleSource], { timezone: "Asia/Jakarta" }, deps),
      KbSheetContextLoader.buildPromptBlocks([staleSource], { timezone: "Asia/Jakarta" }, deps),
      KbSheetContextLoader.buildPromptBlocks([staleSource], { timezone: "Asia/Jakarta" }, deps),
      KbSheetContextLoader.buildPromptBlocks([staleSource], { timezone: "Asia/Jakarta" }, deps),
    ]);

    expect(fetchCalls).toBe(1);
    expect(dbUpdates).toBe(1);
    expect(results[0]![0]).toContain("Status: FULL");
    expect(results[0]![0]).toContain("Yogyakarta");
    // Kolom sensitif tetap dibuang saat lazy refresh
    expect(results[0]![0]).not.toContain("089999999999");
  });

  it("melakukan graceful fallback ke snapshot terakhir saat Google API error/timeout", async () => {
    const now = Date.now();
    const staleSource = buildMockSource({
      id: "cccccccc-1111-2222-3333-444444444444",
      last_synced_at: new Date(now - 600_000).toISOString(),
    });

    let errorRecorded = false;
    const blocks = await KbSheetContextLoader.buildPromptBlocks(
      [staleSource],
      { timezone: "Asia/Jakarta" },
      {
        nowMs: () => now,
        runSystemTx: async (fn: any) =>
          fn(async (strings: TemplateStringsArray) => {
            if (strings.join("").includes("sync_status = 'error'")) {
              errorRecorded = true;
            }
            return [];
          }),
        fetchMatrix: async () => {
          throw new Error("Google Sheets timeout");
        },
      }
    );

    expect(errorRecorded).toBe(true);
    expect(blocks).toHaveLength(1);
    // Tetap mengembalikan snapshot lama yang valid agar chat tidak mati
    expect(blocks[0]).toContain("Domisili_Kota: Semarang");
    expect(blocks[0]).toContain("Status: READY");
  });

  it("tetap membaca snapshot_rows & selected_columns dengan benar meskipun driver DB mengembalikan string JSON", async () => {
    const now = Date.now();
    const stringifiedSource = buildMockSource({
      last_synced_at: new Date(now - 10_000).toISOString(),
      selected_columns: JSON.stringify(["Domisili_Kota", "Software", "Status"]) as any,
      snapshot_rows: JSON.stringify([
        { Domisili_Kota: "Semarang", Software: "AutoCAD, SketchUp", Status: "Jumat - Minggu" },
      ]) as any,
    });

    const blocks = await KbSheetContextLoader.buildPromptBlocks(
      [stringifiedSource],
      { timezone: "Asia/Jakarta", userMessage: "mentor semarang?" },
      { nowMs: () => now }
    );

    expect(blocks[0]).toContain("Total: 1 baris");
    expect(blocks[0]).toContain("Domisili_Kota: Semarang");
    expect(blocks[0]).not.toContain("Belum ada baris data valid");
  });
});

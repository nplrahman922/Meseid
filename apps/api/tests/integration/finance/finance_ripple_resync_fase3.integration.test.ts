import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { adminSql, withOwnerContext } from "../../../src/db/client";
import { getAllTabBlueprints } from "../../../src/modules/finance/sheets/finance-blueprints.registry";
import {
  enqueueFinanceRippleSync,
  executeWorkspaceResyncAction,
  flushFinanceReportRipple,
  markOutdatedReportArchives,
  withFinanceSyncLock,
} from "../../../src/modules/finance";
import {
  assertSafeTestDatabase,
  cleanupTestOwnerFixture,
  createTestOwnerFixture,
  type TestOwnerFixture,
} from "../../helpers/test-db-guard";

describe("Fase 3B — Debounce Ripple Sync, Redis Lock, Trashed Guard & Self-Healing Resync", () => {
  let tenant: TestOwnerFixture;

  beforeAll(async () => {
    await assertSafeTestDatabase();
    tenant = await createTestOwnerFixture("mcp3b", `mcp3b-${Date.now()}@test.local`, "kuliner");
    await adminSql`
      INSERT INTO google_connections (owner_id, status, scopes, refresh_token_enc, access_token_enc)
      VALUES (${tenant.ownerId}::uuid, 'connected', ARRAY['openid', 'https://www.googleapis.com/auth/drive.file'], 'r', 'a');
    `;
    await adminSql`
      INSERT INTO finance_sheet_bindings (
        owner_id, fiscal_year, drive_root_folder_id,
        sheet_01_id, sheet_02_id, sheet_03_id, sheet_04_id, export_folder_id, binding_status
      )
      VALUES (
        ${tenant.ownerId}::uuid, 2026, 'drv-root-3b',
        'ss-01-3b', 'ss-02-3b', 'ss-03-3b', 'ss-04-3b', 'fld-05-3b', 'connected'
      );
    `;
  });

  afterAll(async () => {
    if (!tenant) return;
    await adminSql`DELETE FROM documents WHERE owner_id = ${tenant.ownerId}::uuid;`;
    await adminSql`DELETE FROM finance_sheet_row_map WHERE owner_id = ${tenant.ownerId}::uuid;`;
    await adminSql`DELETE FROM finance_sheet_bindings WHERE owner_id = ${tenant.ownerId}::uuid;`;
    await adminSql`DELETE FROM google_connections WHERE owner_id = ${tenant.ownerId}::uuid;`;
    await cleanupTestOwnerFixture(tenant);
  });

  it("TC-MCP-38, 44, 45, 46: Outdated archive marking, 3-edit debounce coalescing, Redis Lock & Trashed guard", async () => {
    await adminSql`
      INSERT INTO documents (owner_id, kind, title, drive_file_id, mime, period_start, period_end, sync_status)
      VALUES (${tenant.ownerId}::uuid, 'laporan', 'Laporan Okt', 'drv-pdf-3b', 'application/pdf', '2026-10-01', '2026-10-31', 'current');
    `;

    const marked = await withOwnerContext(tenant.ownerId, tenant.userId, (tx) =>
      markOutdatedReportArchives(tx, tenant.ownerId, "2026-10-15")
    );
    expect(marked).toBe(1);

    const allTabs = getAllTabBlueprints();
    let flushCalls = 0;
    const writtenRanges: string[] = [];

    const mockDeps = {
      resolveAuth: async () => ({ ok: true, data: { accessToken: "tok", driveRootFolderId: "drv-root-3b" } }),
      getFileMeta: async (_t: string, id: string) => ({
        ok: true,
        data: { id, name: id, mimeType: "application/vnd.google-apps.spreadsheet", trashed: false },
      }),
      getSpreadsheetMeta: async (_t: string, id: string) => ({
        ok: true,
        data: {
          spreadsheetId: id,
          title: id,
          sheets: id === "ss-04-3b"
            ? [{ sheetId: 401, title: "Helper_SPT_Tahunan", mergesCount: 0 }]
            : [
                { sheetId: 301, title: "Buku_Besar", mergesCount: 0 },
                { sheetId: 302, title: "Neraca_Saldo", mergesCount: 0 },
                { sheetId: 305, title: "Bulanan_Komparatif", mergesCount: 0 },
                { sheetId: 307, title: "Analisis_DER", mergesCount: 0 },
              ],
        },
      }),
      getValues: async (_t: string, _id: string, range: string) => {
        const tab = allTabs.find((t) => range.includes(`'${t.title}'`));
        return { ok: true, data: [tab ? tab.columns.map((c) => c.header) : []] };
      },
      loadReportRows: async () => {
        flushCalls++;
        return {
          bukuBesar: [],
          neracaSaldo: [["1101", "Kas", "asset", 0, 100000, 0, 100000]],
          bulananKomparatif: [],
          analisisDer: [["Tahun 2026", 0, 0, 0, "sehat"]],
          helperSpt: [[1, "Januari", 0, 0, 0, 0.5, 0, "exempt_under_500m", ""]],
        };
      },
      batchUpdateValues: async (_t: string, _id: string, data: any[]) => {
        data.forEach((d) => writtenRanges.push(d.range));
        return { ok: true, data: { totalUpdatedCells: data.length } };
      },
    };

    // 3 mutasi dalam 30ms -> hanya 1 kali flush
    enqueueFinanceRippleSync(tenant.ownerId, { fiscalYear: 2026, debounceMs: 70, deps: mockDeps as any });
    enqueueFinanceRippleSync(tenant.ownerId, { fiscalYear: 2026, debounceMs: 70, deps: mockDeps as any });
    const res = await enqueueFinanceRippleSync(tenant.ownerId, { fiscalYear: 2026, debounceMs: 70, deps: mockDeps as any });
    expect(res.status).toBe("synced");
    expect(flushCalls).toBe(1);
    expect(writtenRanges.some((r) => r.includes("'Neraca_Saldo'!A6"))).toBe(true);
    expect(writtenRanges.some((r) => r.includes("'Helper_SPT_Tahunan'!A6"))).toBe(true);

    // TC-MCP-46: Redis Distributed Lock
    const order: string[] = [];
    await Promise.all([
      withFinanceSyncLock(tenant.ownerId, async () => {
        order.push("start-A");
        await new Promise((r) => setTimeout(r, 35));
        order.push("end-A");
      }),
      withFinanceSyncLock(tenant.ownerId, async () => {
        order.push("start-B");
        await new Promise((r) => setTimeout(r, 10));
        order.push("end-B");
      }),
    ]);
    expect(order).toEqual(["start-A", "end-A", "start-B", "end-B"]);

    // TC-MCP-38: Simulasi Template 03 di-Trash -> binding_status = missing_or_trashed tanpa crash
    const trashedFlush = await flushFinanceReportRipple(tenant.ownerId, tenant.userId, 2026, {
      ...mockDeps,
      getFileMeta: async (_t, id) =>
        id === "ss-03-3b"
          ? { ok: false, errorCode: "NOT_FOUND_OR_TRASHED", errorMessage: "Trashed" }
          : { ok: true, data: { id, name: id, mimeType: "application/vnd.google-apps.spreadsheet", trashed: false } },
    } as any);
    expect(trashedFlush.status).toBe("error");
  });

  it("TC-MCP-41 & TC-MCP-42: Self-Healing Resync Tab (_backup_rusak) dan Full Recreate dari PostgreSQL", async () => {
    const sentReqs: any[] = [];
    const tabResync = await withOwnerContext(tenant.ownerId, tenant.userId, (tx) =>
      executeWorkspaceResyncAction(
        tx,
        tenant.ownerId,
        { fiscalYear: 2026, scope: "tab", tabTitle: "Buku_Kas" },
        {
          resolveAuth: async () => ({ ok: true, data: { accessToken: "tok", driveRootFolderId: "drv-root-3b" } }),
          getSpreadsheetMeta: async (_t, id) => ({
            ok: true,
            data: { spreadsheetId: id, title: "01", sheets: [{ sheetId: 101, title: "Buku_Kas", mergesCount: 0 }] },
          }),
          batchUpdateSheet: async (_t, _id, reqs) => {
            sentReqs.push(...reqs);
            return { ok: true, data: {} };
          },
        }
      )
    );
    expect(tabResync.mode).toBe("tab");
    expect(tabResync.backupTabTitle).toMatch(/^Buku_Kas_backup_rusak_\d{8}$/);
    expect(sentReqs.some((r) => r.updateSheetProperties?.properties?.title === tabResync.backupTabTitle)).toBe(true);
    expect(sentReqs.some((r) => r.addSheet?.properties?.title === "Buku_Kas")).toBe(true);
    expect(sentReqs.some((r) => r.addBanding && r.addBanding.bandedRange?.range?.endRowIndex === 500)).toBe(true);
    expect(sentReqs.some((r) => r.updateBorders)).toBe(true);

    // Pastikan inspectTabHeaderRow melewati tab *_backup_rusak_* dan memilih tab aktif yang baru
    const { inspectTabHeaderRow } = await import("../../../src/modules/finance/tracking/dynamic-header-mapper");
    const bukuKasBp = getAllTabBlueprints().find((t) => t.title === "Buku_Kas")!;
    const mapped = await inspectTabHeaderRow(
      "tok",
      "ss-01-3b",
      bukuKasBp,
      [
        { sheetId: 101, title: tabResync.backupTabTitle!, mergesCount: 1 },
        { sheetId: 5101, title: "Buku_Kas", mergesCount: 0 },
      ],
      async () => ({ ok: true, data: [bukuKasBp.columns.map((c) => c.header)] })
    );
    expect(mapped.ok).toBe(true);
    expect(mapped.sheetId).toBe(5101);
    expect(mapped.actualTabTitle).toBe("Buku_Kas");

    let recreatedCount = 0;
    const fullResync = await withOwnerContext(tenant.ownerId, tenant.userId, (tx) =>
      executeWorkspaceResyncAction(
        tx,
        tenant.ownerId,
        { fiscalYear: 2026, scope: "full" },
        {
          resolveAuth: async () => ({ ok: true, data: { accessToken: "tok", driveRootFolderId: "drv-root-3b" } }),
          getFileMeta: async (_t, id) => ({
            ok: true,
            data: { id, name: id, mimeType: "application/vnd.google-apps.spreadsheet", trashed: false },
          }),
          getSpreadsheetMeta: async (_t, id) => ({
            ok: true,
            data: { spreadsheetId: id, title: id, sheets: [] },
          }),
          initWorkspaceDeps: {
            resolveAuth: async () => ({ ok: true, data: { accessToken: "tok", driveRootFolderId: "drv-root-3b" } }),
            ensureFolder: async (_t, name) => ({ ok: true, data: { id: `new-fld-${name.slice(0, 3)}`, name } }),
            createSpreadsheet: async () => {
              recreatedCount++;
              return {
                ok: true,
                data: { spreadsheetId: `recreated-0${recreatedCount}`, spreadsheetUrl: "https://sheets", sheets: [] },
              };
            },
            moveFile: async (_t, id) => ({ ok: true, data: { id, parents: [] } }),
          },
          rippleDeps: { useInProcessLockOnly: true, loadReportRows: async () => ({ bukuBesar: [], neracaSaldo: [], bulananKomparatif: [], analisisDer: [], helperSpt: [] }) },
        }
      )
    );
    expect(fullResync.mode).toBe("full");
    expect(fullResync.bindingStatus).toBe("connected");
    expect(recreatedCount).toBe(4);
  });
});

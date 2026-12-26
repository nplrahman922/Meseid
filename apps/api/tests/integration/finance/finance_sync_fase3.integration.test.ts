import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import crypto from "node:crypto";
import { adminSql, withOwnerContext } from "../../../src/db/client";
import {
  TEMPLATE_01_TABS,
  TEMPLATE_02_TABS,
} from "../../../src/modules/finance/sheets/blueprint-01-02.tabs";
import {
  bukuKasFormulaBuilder,
  deleteTrackedSheetRowAntiRef,
  resolveTrackedSheetRow,
  writeTrackedTabRow,
} from "../../../src/modules/finance";
import {
  assertSafeTestDatabase,
  cleanupTestOwnerFixture,
  createTestOwnerFixture,
  type TestOwnerFixture,
} from "../../helpers/test-db-guard";

describe("Fase 3 — Row Tracking, Ripple Sync, Redis Lock, Anti-#REF! & Self-Healing", () => {
  let tenant: TestOwnerFixture;
  const entity1 = crypto.randomUUID();
  const entity2 = crypto.randomUUID();
  const entityBackdated = crypto.randomUUID();

  beforeAll(async () => {
    await assertSafeTestDatabase();
    tenant = await createTestOwnerFixture("mcp3", `mcp3-${Date.now()}@test.local`, "kuliner");
    await adminSql`
      INSERT INTO google_connections (
        owner_id, status, scopes, refresh_token_enc, access_token_enc
      )
      VALUES (
        ${tenant.ownerId}::uuid,
        'connected',
        ARRAY['openid', 'https://www.googleapis.com/auth/drive.file'],
        'enc-r',
        'enc-a'
      );
    `;
    await adminSql`
      INSERT INTO finance_sheet_bindings (
        owner_id, fiscal_year, drive_root_folder_id,
        sheet_01_id, sheet_02_id, sheet_03_id, sheet_04_id, export_folder_id, binding_status
      )
      VALUES (
        ${tenant.ownerId}::uuid, 2026, 'drv-root-3',
        'ss-01-3', 'ss-02-3', 'ss-03-3', 'ss-04-3', 'fld-05-3', 'connected'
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

  it("TC-MCP-33, 34, 35, 39, 40: Backdated insert, shift metadata, checksum guard, fallback scan, & delete anti-#REF!", async () => {
    const bukuKasTab = TEMPLATE_01_TABS[0]; // sheetId: 101
    // Simulasi grid baris Google Sheets (Row 5 header + baris data >= 6)
    const rowsGrid: string[][] = [
      ["Banner"],
      ["Sub"],
      [],
      [],
      bukuKasTab.columns.map((c) => c.header), // Row 5
    ];
    const devMetaByEntity = new Map<string, { sheetId: number; startIndex: number }>();
    const batchCalls: any[] = [];
    const valueUpdates: Array<{ range: string; values: any[][] }> = [];

    const mockDeps = {
      searchMetadata: async (_t: string, _id: string, entId: string) => {
        const hit = devMetaByEntity.get(entId);
        return {
          ok: true,
          data: hit
            ? [{ metadataId: 1, metadataKey: "meseid_entity_id", metadataValue: entId, sheetId: hit.sheetId, startIndex: hit.startIndex, endIndex: hit.startIndex + 1 }]
            : [],
        };
      },
      getSpreadsheetMeta: async (_t: string, id: string) => ({
        ok: true,
        data: {
          spreadsheetId: id,
          title: "01 - Kas",
          sheets: [{ sheetId: 101, title: "Buku_Kas_Custom", mergesCount: 0 }],
        },
      }),
      getValues: async (_t: string, _id: string, range: string) => {
        if (range.includes("!A5:Z5")) return { ok: true, data: [rowsGrid[4]] };
        if (range.includes("!B6:B500")) return { ok: true, data: rowsGrid.slice(5).map((r) => [r[1] || ""]) };
        if (range.includes("!A6:A500")) return { ok: true, data: rowsGrid.slice(5).map((r) => [r[0] || ""]) };
        const rowMatch = range.match(/![A-Z]+(\d+)/);
        if (rowMatch) {
          const rNum = Number(rowMatch[1]);
          if (range.includes(":")) {
            return { ok: true, data: rowsGrid[rNum - 1] ? [rowsGrid[rNum - 1]] : [] };
          }
          return { ok: true, data: [[rowsGrid[rNum - 1]?.[0] || ""]] };
        }
        return { ok: true, data: [] };
      },
      batchUpdateValues: async (_t: string, _id: string, data: Array<{ range: string; values: any[][] }>) => {
        for (const item of data) {
          valueUpdates.push(item);
          const m = item.range.match(/!([A-Z]+)(\d+)$/);
          if (m) {
            const colIdx = m[1].charCodeAt(0) - 65;
            const rowIdx = Number(m[2]) - 1;
            while (rowsGrid.length <= rowIdx) rowsGrid.push([]);
            rowsGrid[rowIdx][colIdx] = String(item.values[0][0] ?? "");
          }
        }
        return { ok: true, data: { totalUpdatedCells: data.length } };
      },
      batchUpdateSheet: async (_t: string, _id: string, requests: any[]) => {
        batchCalls.push(...requests);
        for (const req of requests) {
          if (req.insertDimension) {
            const idx = req.insertDimension.range.startIndex;
            rowsGrid.splice(idx, 0, []);
            for (const [eid, pos] of devMetaByEntity.entries()) {
              if (pos.startIndex >= idx) pos.startIndex += 1;
            }
          } else if (req.deleteDimension) {
            const idx = req.deleteDimension.range.startIndex;
            rowsGrid.splice(idx, 1);
            for (const [eid, pos] of devMetaByEntity.entries()) {
              if (pos.startIndex === idx) devMetaByEntity.delete(eid);
              else if (pos.startIndex > idx) pos.startIndex -= 1;
            }
          } else if (req.createDeveloperMetadata) {
            const dm = req.createDeveloperMetadata.developerMetadata;
            devMetaByEntity.set(dm.metadataValue, {
              sheetId: dm.location.dimensionRange.sheetId,
              startIndex: dm.location.dimensionRange.startIndex,
            });
          }
        }
        return { ok: true, data: {} };
      },
    };

    // Patch searchRowDeveloperMetadata lewat resolveTrackedSheetRow / test manual fallback juga:
    // 1. Tulis entri tanggal 2026-11-10 -> masuk Row 6
    const w1 = await withOwnerContext(tenant.ownerId, tenant.userId, (tx) =>
      writeTrackedTabRow(
        tx,
        "tok",
        {
          ownerId: tenant.ownerId,
          spreadsheetId: "ss-01-3",
          tabSpec: bukuKasTab,
          entityType: "cash_entry",
          entityId: entity1,
          refCode: "JU-202611-0002",
          txDate: "2026-11-10",
          valuesByKey: {
            ref_code: "JU-202611-0002",
            tx_date: "2026-11-10",
            account_code: "1101",
            account_name: "Kas Utama",
            description: "Jual kopi",
            cash_in: 150000,
            cash_out: 0,
            channel: "dashboard",
          },
          formulaBuilder: bukuKasFormulaBuilder,
        },
        mockDeps as any
      )
    );
    expect(w1.status).toBe("written");
    expect(w1.rowNumber).toBe(6);
    expect(rowsGrid[5][7]).toBe("=F6-G6");

    // 2. TC-MCP-33: Sisip transaksi backdated (2026-11-05 < 2026-11-10) -> InsertDimension di Row 6, menggeser entity1 ke Row 7
    const wBack = await withOwnerContext(tenant.ownerId, tenant.userId, (tx) =>
      writeTrackedTabRow(
        tx,
        "tok",
        {
          ownerId: tenant.ownerId,
          spreadsheetId: "ss-01-3",
          tabSpec: bukuKasTab,
          entityType: "cash_entry",
          entityId: entityBackdated,
          refCode: "JU-202611-0001",
          txDate: "2026-11-05",
          valuesByKey: {
            ref_code: "JU-202611-0001",
            tx_date: "2026-11-05",
            account_code: "1101",
            account_name: "Kas Utama",
            description: "Modal awal",
            cash_in: 500000,
            cash_out: 0,
            channel: "dashboard",
          },
          formulaBuilder: bukuKasFormulaBuilder,
        },
        mockDeps as any
      )
    );
    expect(wBack.rowNumber).toBe(6);
    expect(batchCalls.some((r) => Boolean(r.insertDimension))).toBe(true);

    const [shiftedMap] = await withOwnerContext(tenant.ownerId, tenant.userId, (tx) =>
      tx`SELECT last_known_row FROM finance_sheet_row_map WHERE entity_id = ${entity1}::uuid;`
    );
    expect(shiftedMap.last_known_row).toBe(7);
    expect(devMetaByEntity.get(entity1)?.startIndex).toBe(6); // Row 7 (0-based 6)

    // 3. TC-MCP-39: Hapus DeveloperMetadata entity1 secara manual -> fallback scan No. Jurnal menemukan Row 7 & menanam ulang metadata
    devMetaByEntity.delete(entity1);
    const recovered = await withOwnerContext(tenant.ownerId, tenant.userId, (tx) =>
      resolveTrackedSheetRow(
        tx,
        "tok",
        {
          ownerId: tenant.ownerId,
          entityType: "cash_entry",
          entityId: entity1,
          refCode: "JU-202611-0002",
          spreadsheetId: "ss-01-3",
          sheetId: 101,
          actualTabTitle: "Buku_Kas_Custom",
          refColumnIndex: 0,
        },
        {
          searchMetadata: async () => ({ ok: true, data: [] }),
          getValues: mockDeps.getValues as any,
          batchUpdate: mockDeps.batchUpdateSheet as any,
        }
      )
    );
    expect(recovered.rowNumber).toBe(7);
    expect(recovered.source).toBe("fallback_ref_scan");
    expect(recovered.replantedMetadata).toBe(true);
    expect(devMetaByEntity.get(entity1)?.startIndex).toBe(6);

    // 4. TC-MCP-40: Edit sel manual oleh Owner memicu checksum_conflict sebelum menimpa
    rowsGrid[6][5] = "999999"; // Nominal di Sheets diubah manual oleh Owner
    const conflictRes = await withOwnerContext(tenant.ownerId, tenant.userId, (tx) =>
      writeTrackedTabRow(
        tx,
        "tok",
        {
          ownerId: tenant.ownerId,
          spreadsheetId: "ss-01-3",
          tabSpec: bukuKasTab,
          entityType: "cash_entry",
          entityId: entity1,
          refCode: "JU-202611-0002",
          valuesByKey: {
            ref_code: "JU-202611-0002",
            tx_date: "2026-11-10",
            account_code: "1101",
            account_name: "Kas Utama",
            description: "Jual kopi edit DB",
            cash_in: 175000,
            cash_out: 0,
            channel: "dashboard",
          },
        },
        mockDeps as any
      )
    );
    expect(conflictRes.status).toBe("checksum_conflict");

    // 5. TC-MCP-35: Hapus fisik Row 6 (entityBackdated) -> Row 7 (entity1) naik menjadi Row 6 & rumus saldo diperbaiki (=F6-G6)
    const delRes = await withOwnerContext(tenant.ownerId, tenant.userId, (tx) =>
      deleteTrackedSheetRowAntiRef(
        tx,
        "tok",
        {
          ownerId: tenant.ownerId,
          spreadsheetId: "ss-01-3",
          tabSpec: bukuKasTab,
          entityType: "cash_entry",
          entityId: entityBackdated,
          refCode: "JU-202611-0001",
          formulaBuilder: bukuKasFormulaBuilder,
        },
        mockDeps as any
      )
    );
    expect(delRes.deletedRow).toBe(6);
    expect(delRes.fixedFormulaRow).toBe(6);
    expect(rowsGrid[5][7]).toBe("=F6-G6");
  });

  it("TC-MCP-36 & TC-MCP-37: Dynamic header toleran geser kolom & fail-closed saat merge / kolom wajib hilang", async () => {
    const utangTab = TEMPLATE_02_TABS[0]; // Buku_Utang
    // Owner menyisipkan 1 kolom "Catatan Pribadi" di kolom A -> seluruh header bergeser 1 kolom ke kanan
    const shiftedHeaders = ["Catatan Pribadi", ...utangTab.columns.map((c) => c.header)];
    const writtenRanges: string[] = [];

    const shiftedRes = await withOwnerContext(tenant.ownerId, tenant.userId, (tx) =>
      writeTrackedTabRow(
        tx,
        "tok",
        {
          ownerId: tenant.ownerId,
          spreadsheetId: "ss-02-3",
          tabSpec: utangTab,
          entityType: "payable",
          entityId: entity2,
          refCode: "JU-202611-0009",
          valuesByKey: {
            ref_code: "JU-202611-0009",
            tx_date: "2026-11-12",
            party_name: "PT Kopi",
            due_date: "2026-11-30",
            amount: 5000000,
            settled_amount: 0,
            status: "unpaid",
          },
        },
        {
          getSpreadsheetMeta: async (_t, id) => ({
            ok: true,
            data: { spreadsheetId: id, title: "02", sheets: [{ sheetId: 201, title: "Buku_Utang", mergesCount: 0 }] },
          }),
          searchMetadata: async () => ({ ok: true, data: [] }),
          getValues: async (_t, _id, range) =>
            range.includes("!A5:Z5") ? { ok: true, data: [shiftedHeaders] } : { ok: true, data: [] },
          batchUpdateValues: async (_t, _id, data) => {
            data.forEach((d) => writtenRanges.push(d.range));
            return { ok: true, data: { totalUpdatedCells: data.length } };
          },
          batchUpdateSheet: async () => ({ ok: true, data: {} }),
        } as any
      )
    );
    expect(shiftedRes.status).toBe("written");
    // No. Jurnal harus tertulis di kolom B6 (bukan A6 karena kolom Catatan Pribadi ada di A!)
    expect(writtenRanges.some((r) => r.endsWith("!B6"))).toBe(true);

    // TC-MCP-37: Jika header ter-merge -> fail-closed schema_corrupted tanpa menulis apapun
    const mergedFail = await withOwnerContext(tenant.ownerId, tenant.userId, (tx) =>
      writeTrackedTabRow(
        tx,
        "tok",
        {
          ownerId: tenant.ownerId,
          spreadsheetId: "ss-02-3",
          tabSpec: utangTab,
          entityType: "payable",
          entityId: crypto.randomUUID(),
          valuesByKey: {},
        },
        {
          searchMetadata: async () => ({ ok: true, data: [] }),
          getSpreadsheetMeta: async (_t, id) => ({
            ok: true,
            data: { spreadsheetId: id, title: "02", sheets: [{ sheetId: 201, title: "Buku_Utang", mergesCount: 2 }] },
          }),
        } as any
      )
    );
    expect(mergedFail.status).toBe("schema_corrupted");
  });
});

import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { app } from "../../../src";
import { adminSql, withOwnerContext } from "../../../src/db/client";
import { signSession } from "../../../src/lib/session";
import {
  buildNamedRangeRequests,
  buildProtectedRangeRequests,
  buildTabStylingRequests,
} from "../../../src/adapters/google-workspace";
import {
  FINANCE_WORKBOOK_BLUEPRINTS,
  getAllTabBlueprints,
} from "../../../src/modules/finance/sheets/finance-blueprints.registry";
import { toSheetInitSpec } from "../../../src/modules/finance/sheets/finance-sheets.types";
import {
  bindWorkspaceAction,
  getWorkspaceStatusAction,
  initWorkspaceAction,
  resyncWorkspaceAction,
} from "../../../src/modules/documents";
import {
  assertSafeTestDatabase,
  cleanupTestOwnerFixture,
  createTestOwnerFixture,
  type TestOwnerFixture,
} from "../../helpers/test-db-guard";

describe("Fase 1 — Google Workspace Adapter, Blueprints 01-05 & Pre-Flight Sync", () => {
  let tenantA: TestOwnerFixture;
  let tenantB: TestOwnerFixture;
  let tokenA: string;

  beforeAll(async () => {
    await assertSafeTestDatabase();
    tenantA = await createTestOwnerFixture("mcp1-a");
    tenantB = await createTestOwnerFixture("mcp1-b");
    tokenA = signSession({ userId: tenantA.userId, email: tenantA.email, role: "owner" });

    await adminSql`
      INSERT INTO google_connections (
        owner_id, status, scopes, refresh_token_enc, access_token_enc
      )
      VALUES (
        ${tenantA.ownerId}::uuid,
        'connected',
        ARRAY['openid', 'https://www.googleapis.com/auth/calendar', 'https://www.googleapis.com/auth/drive.file'],
        'enc-refresh',
        'enc-access'
      );
    `;
  });

  afterAll(async () => {
    for (const t of [tenantA, tenantB]) {
      if (!t) continue;
      await adminSql`DELETE FROM finance_sheet_bindings WHERE owner_id = ${t.ownerId}::uuid;`;
      await adminSql`DELETE FROM google_connections WHERE owner_id = ${t.ownerId}::uuid;`;
      await cleanupTestOwnerFixture(t);
    }
  });

  it("TC-MCP-43: Blueprint 01-04 memproduksi 15 tab tanpa merge, header Row 5, 8 Named Ranges & warningOnly protection", () => {
    const allTabs = getAllTabBlueprints();
    expect(FINANCE_WORKBOOK_BLUEPRINTS.length).toBe(4);
    expect(allTabs.length).toBe(15);

    const sheetIds = new Set<number>();
    const namedRangeNames: string[] = [];

    for (const tab of allTabs) {
      expect(sheetIds.has(tab.sheetId)).toBe(false);
      sheetIds.add(tab.sheetId);

      const spec = toSheetInitSpec(tab, "Toko Maju", 2026);
      expect(spec.frozenRows).toBe(5);
      expect(spec.headerRowValues.length).toBeGreaterThanOrEqual(4);

      const reqs = buildProtectedRangeRequests(spec.protectedRanges);
      expect(reqs.length).toBeGreaterThanOrEqual(1);
      expect(reqs[0].addProtectedRange.protectedRange.range.endRowIndex).toBe(5);
      expect(reqs[0].addProtectedRange.protectedRange.warningOnly).toBe(true);

      if (tab.slot === "03") {
        expect(tab.readOnlyTab).toBe(true);
        expect(reqs.length).toBe(2);
      }

      if (spec.namedRanges?.length) {
        const nrReqs = buildNamedRangeRequests(spec.namedRanges);
        nrReqs.forEach((r) => namedRangeNames.push(r.addNamedRange.namedRange.name));
      }
    }

    expect(namedRangeNames).toEqual([
      "NILAI_BUKU_ASET_TETAP",
      "LABA_BERSIH_OKT",
      "TOTAL_ASET_OKT",
      "STATUS_NERACA_OKT",
      "LABA_BERSIH_FY26",
      "RASIO_DER_OKT",
      "TOTAL_OMZET_SPT_2026",
      "ESTIMASI_PPH_SPT_2026",
    ]);
  });

  it("TC-MCP-15 & TC-MCP-16: initWorkspaceAction membuat 01-05 + 4 Spreadsheet & idempoten pada panggilan kedua", async () => {
    let folderCalls = 0;
    let sheetCalls = 0;
    const movedTargets: string[] = [];

    const mockDeps = {
      resolveAuth: async () => ({
        ok: true,
        data: { accessToken: "mock-token", scopes: ["https://www.googleapis.com/auth/drive.file"], accountEmail: null },
      }),
      ensureFolder: async (_tok: string, name: string, _parent: string | null) => {
        folderCalls++;
        return { ok: true, data: { id: `fld-${folderCalls}-${name.slice(0, 4)}`, name } };
      },
      getMetadata: async (_tok: string, id: string) => ({
        ok: true,
        data: { id, name: "Existing Sheet", mimeType: "application/vnd.google-apps.spreadsheet", trashed: false },
      }),
      createSpreadsheet: async (_tok: string, params: any) => {
        sheetCalls++;
        return {
          ok: true,
          data: {
            spreadsheetId: `ss-0${sheetCalls}`,
            spreadsheetUrl: `https://docs.google.com/spreadsheets/d/ss-0${sheetCalls}`,
            sheets: params.tabs.map((t: any) => ({ sheetId: t.sheetId, title: t.title })),
          },
        };
      },
      moveFile: async (_tok: string, fileId: string, folderId: string) => {
        movedTargets.push(`${fileId}->${folderId}`);
        return { ok: true, data: { id: fileId, parents: [folderId] } };
      },
    };

    const first = await withOwnerContext(tenantA.ownerId, tenantA.userId, (tx) =>
      initWorkspaceAction(tx, tenantA.ownerId, { fiscalYear: 2026 }, mockDeps as any)
    );

    expect(first.created).toBe(true);
    expect(first.reusedExisting).toBe(false);
    expect(first.binding.sheet_01_id).toBe("ss-01");
    expect(first.binding.sheet_04_id).toBe("ss-04");
    expect(sheetCalls).toBe(4);
    expect(folderCalls).toBe(7); // Meseid + <Usaha> + 05 + 01..04
    expect(movedTargets.length).toBe(4);

    // Panggilan kedua harus idempoten tanpa memanggil createSpreadsheet lagi
    const second = await withOwnerContext(tenantA.ownerId, tenantA.userId, (tx) =>
      initWorkspaceAction(tx, tenantA.ownerId, { fiscalYear: 2026 }, mockDeps as any)
    );
    expect(second.created).toBe(false);
    expect(second.reusedExisting).toBe(true);
    expect(sheetCalls).toBe(4);
  });

  it("TC-MCP-17: bindWorkspaceAction fail-closed pada MIME salah / trashed dan sukses untuk file valid", async () => {
    await expect(
      withOwnerContext(tenantA.ownerId, tenantA.userId, (tx) =>
        bindWorkspaceAction(
          tx,
          tenantA.ownerId,
          { fiscalYear: 2026, sheet01Id: "wrong-mime" },
          {
            resolveAuth: async () => ({
              ok: true,
              data: { accessToken: "mock-token", scopes: ["https://www.googleapis.com/auth/drive.file"], accountEmail: null },
            }),
            getMetadata: async () => ({
              ok: true,
              data: { id: "wrong-mime", name: "Bukan Sheet", mimeType: "application/pdf", trashed: false },
            }),
          } as any
        )
      )
    ).rejects.toThrow("bukan file Google Sheets");

    const updated = await withOwnerContext(tenantA.ownerId, tenantA.userId, (tx) =>
      bindWorkspaceAction(
        tx,
        tenantA.ownerId,
        { fiscalYear: 2026, sheet01Id: "custom-sheet-01", driveRootFolderId: "custom-root" },
        {
          resolveAuth: async () => ({
            ok: true,
            data: { accessToken: "mock-token", scopes: ["https://www.googleapis.com/auth/drive.file"], accountEmail: null },
          }),
          getMetadata: async (_tok: string, id: string) => ({
            ok: true,
            data: {
              id,
              name: id,
              mimeType: id.includes("root")
                ? "application/vnd.google-apps.folder"
                : "application/vnd.google-apps.spreadsheet",
              trashed: false,
            },
          }),
        } as any
      )
    );
    expect(updated.sheet_01_id).toBe("custom-sheet-01");
    expect(updated.drive_root_folder_id).toBe("custom-root");
  });

  it("TC-MCP-18: resyncWorkspaceAction bertahan saat tab di-rename (lookup sheetId) & deteksi Row 5 korup / file terhapus", async () => {
    const allTabs = getAllTabBlueprints();
    const renamedTitleBySheetId = new Map<number, string>();
    allTabs.forEach((t) =>
      renamedTitleBySheetId.set(t.sheetId, t.sheetId === 101 ? "Buku_Kas_Renamed" : t.title)
    );

    const healthyRes = await withOwnerContext(tenantA.ownerId, tenantA.userId, (tx) =>
      resyncWorkspaceAction(
        tx,
        tenantA.ownerId,
        { fiscalYear: 2026 },
        {
          resolveAuth: async () => ({
            ok: true,
            data: { accessToken: "tok", scopes: ["https://www.googleapis.com/auth/drive.file"], accountEmail: null },
          }),
          getFileMeta: async (_tok: string, id: string) => ({
            ok: true,
            data: { id, name: id, mimeType: "application/vnd.google-apps.spreadsheet", trashed: false },
          }),
          getSpreadsheetMeta: async (_tok: string, id: string) => {
            const idx = id.endsWith("01") ? 0 : id.endsWith("02") ? 1 : id.endsWith("03") ? 2 : 3;
            return {
              ok: true,
              data: {
                spreadsheetId: id,
                title: id,
                sheets: FINANCE_WORKBOOK_BLUEPRINTS[idx].tabs.map((t) => ({
                  sheetId: t.sheetId,
                  title: renamedTitleBySheetId.get(t.sheetId) || t.title,
                  mergesCount: 0,
                })),
              },
            };
          },
          getValues: async (_tok: string, _id: string, range: string) => {
            const matchedTab = allTabs.find(
              (t) => range.includes(`'${renamedTitleBySheetId.get(t.sheetId)}'`)
            );
            return { ok: true, data: [matchedTab ? matchedTab.columns.map((c) => c.header) : []] };
          },
        } as any
      )
    );
    expect(healthyRes.bindingStatus).toBe("connected");
    expect(healthyRes.checkedSheets).toBe(4);
    expect(healthyRes.issues.length).toBe(0);

    // Simulasi kolom wajib Row 5 hilang -> schema_corrupted
    const corruptedRes = await withOwnerContext(tenantA.ownerId, tenantA.userId, (tx) =>
      resyncWorkspaceAction(
        tx,
        tenantA.ownerId,
        { fiscalYear: 2026 },
        {
          resolveAuth: async () => ({
            ok: true,
            data: { accessToken: "tok", scopes: ["https://www.googleapis.com/auth/drive.file"], accountEmail: null },
          }),
          getFileMeta: async (_tok: string, id: string) => ({
            ok: true,
            data: { id, name: id, mimeType: "application/vnd.google-apps.spreadsheet", trashed: false },
          }),
          getSpreadsheetMeta: async (_tok: string, id: string) => {
            const idx = id.endsWith("01") ? 0 : id.endsWith("02") ? 1 : id.endsWith("03") ? 2 : 3;
            return {
              ok: true,
              data: {
                spreadsheetId: id,
                title: id,
                sheets: FINANCE_WORKBOOK_BLUEPRINTS[idx].tabs.map((t) => ({
                  sheetId: t.sheetId,
                  title: t.title,
                  mergesCount: 0,
                })),
              },
            };
          },
          getValues: async (_tok: string, _id: string, range: string) => {
            if (range.includes("'Buku_Kas'!")) {
              return { ok: true, data: [["No. Jurnal", "Tanggal"]] }; // Kolom Kas Masuk (Rp) hilang
            }
            const tab = allTabs.find((t) => range.includes(`'${t.title}'`));
            return { ok: true, data: [tab ? tab.columns.map((c) => c.header) : []] };
          },
        } as any
      )
    );
    expect(corruptedRes.bindingStatus).toBe("schema_corrupted");
    expect(corruptedRes.issues.some((i) => i.includes("Kas Masuk (Rp)"))).toBe(true);

    // Simulasi Template 02 berada di Trash / terhapus -> missing_or_trashed
    const trashedRes = await withOwnerContext(tenantA.ownerId, tenantA.userId, (tx) =>
      resyncWorkspaceAction(
        tx,
        tenantA.ownerId,
        { fiscalYear: 2026 },
        {
          resolveAuth: async () => ({
            ok: true,
            data: { accessToken: "tok", scopes: ["https://www.googleapis.com/auth/drive.file"], accountEmail: null },
          }),
          getFileMeta: async (_tok: string, id: string) =>
            id === "ss-02"
              ? { ok: false, errorCode: "NOT_FOUND_OR_TRASHED", errorMessage: "File berada di Trash" }
              : { ok: true, data: { id, name: id, mimeType: "application/vnd.google-apps.spreadsheet", trashed: false } },
          getSpreadsheetMeta: async (_tok: string, id: string) => {
            const idx = id.endsWith("01") ? 0 : id.endsWith("02") ? 1 : id.endsWith("03") ? 2 : 3;
            return {
              ok: true,
              data: {
                spreadsheetId: id,
                title: id,
                sheets: FINANCE_WORKBOOK_BLUEPRINTS[idx].tabs.map((t) => ({
                  sheetId: t.sheetId,
                  title: t.title,
                  mergesCount: 0,
                })),
              },
            };
          },
          getValues: async (_tok: string, _id: string, range: string) => {
            const tab = allTabs.find((t) => range.includes(`'${t.title}'`));
            return { ok: true, data: [tab ? tab.columns.map((c) => c.header) : []] };
          },
        } as any
      )
    );
    expect(trashedRes.bindingStatus).toBe("missing_or_trashed");
    expect(trashedRes.issues.some((i) => i.includes("Template 02"))).toBe(true);
  });

  it("TC-MCP-19 & HTTP Auth: Status workspace lokal siap tanpa Drive & rute owner dilindungi auth", async () => {
    const statusB = await withOwnerContext(tenantB.ownerId, tenantB.userId, (tx) =>
      getWorkspaceStatusAction(tx, tenantB.ownerId, 2026)
    );
    expect(statusB.googleConnected).toBe(false);
    expect(statusB.hasDriveScope).toBe(false);
    expect(statusB.localBackupReady).toBe(true);

    const unauthRes = await app.handle(
      new Request("http://localhost/api/owner/dokumen/workspace/status")
    );
    expect(unauthRes.status).toBe(401);

    const authRes = await app.handle(
      new Request("http://localhost/api/owner/dokumen/workspace/status?fiscalYear=2026", {
        headers: { Authorization: `Bearer ${tokenA}` },
      })
    );
    expect(authRes.status).toBe(200);
    const json = (await authRes.json()) as any;
    expect(json.data.hasDriveScope).toBe(true);
    expect(json.data.hasCalendarScope).toBe(true);
    expect(json.data.localBackupReady).toBe(true);
    expect(json.data.binding?.sheet_01_id).toBe("custom-sheet-01");
  });

  it("TC-STYLE-01: buildTabStylingRequests menghasilkan tema netral slate (non-hijau), zebra banding, garis tebal, & 0 mergeCells", () => {
    const bukuKas = FINANCE_WORKBOOK_BLUEPRINTS[0].tabs[0];
    const reqs = buildTabStylingRequests({
      sheetId: bukuKas.sheetId,
      headerRowValues: bukuKas.columns.map((c) => c.header),
    });

    const mergeReq = reqs.find((r) => r.mergeCells);
    expect(mergeReq).toBeUndefined();

    const bandingReq = reqs.find((r) => r.addBanding);
    expect(bandingReq).toBeDefined();
    expect(bandingReq.addBanding.bandedRange.range.startRowIndex).toBe(4);
    expect(bandingReq.addBanding.bandedRange.range.endRowIndex).toBe(500);
    // Pastikan headerColor netral slate (#334155), bukan hijau
    const hdrColor = bandingReq.addBanding.bandedRange.rowProperties.headerColor;
    expect(hdrColor.green).toBeLessThan(0.3);
    expect(hdrColor.blue).toBeGreaterThan(hdrColor.green);

    const bordersReq = reqs.find((r) => r.updateBorders);
    expect(bordersReq?.updateBorders.top.style).toBe("SOLID_MEDIUM");
    expect(bordersReq?.updateBorders.innerHorizontal.style).toBe("SOLID");
    expect(reqs.some((r) => r.repeatCell?.cell?.userEnteredFormat?.numberFormat?.pattern === '#,##0;(#,##0);"-"')).toBe(true);
    expect(reqs.some((r) => r.repeatCell?.cell?.userEnteredFormat?.numberFormat?.pattern === "yyyy-mm-dd")).toBe(true);
  });
});

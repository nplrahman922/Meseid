import { describe, it, expect } from "bun:test";
import {
  createKbSheetAction,
  deleteKbSheetAction,
  getKbSheetPickerConfigAction,
  inspectKbSheetAction,
  syncKbSheetAction,
  updateKbSheetAction,
} from "../../../src/modules/owner/kb/sheets";

describe("Live Spreadsheet KB: Actions, Quota Enforcement & Picker Config", () => {
  const ownerId = "11111111-2222-3333-4444-555555555555";
  const validSheetUrl =
    "https://docs.google.com/spreadsheets/d/1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs/edit#gid=0";

  it("getKbSheetPickerConfigAction bersifat fail-closed saat Drive belum terhubung atau env kosong", async () => {
    const noScope = await getKbSheetPickerConfigAction({} as any, ownerId, {
      pickerApiKey: "AIzaTestKey",
      googleAppId: "123456789",
      resolveAuth: async () => ({
        ok: false,
        errorCode: "NOT_CONNECTED",
        errorMessage: "Belum terhubung",
      }),
    });
    expect(noScope.hasDriveScope).toBe(false);
    expect(noScope.accessToken).toBeNull();

    const ready = await getKbSheetPickerConfigAction({} as any, ownerId, {
      pickerApiKey: "AIzaTestKey",
      googleAppId: "123456789",
      resolveAuth: async () => ({
        ok: true,
        data: { accessToken: "ya29.mock-token", driveRootFolderId: null },
      }),
    });
    expect(ready.pickerEnabled).toBe(true);
    expect(ready.hasDriveScope).toBe(true);
    expect(ready.accessToken).toBe("ya29.mock-token");
  });

  it("inspectKbSheetAction mendukung headerRowIndex dan mengembalikan maksimal 5 baris preview", async () => {
    const res = await inspectKbSheetAction(
      async (fn) => fn({} as any),
      ownerId,
      { sourceMode: "public_url", spreadsheetUrlOrId: validSheetUrl, headerRowIndex: 2 },
      {
        fetchMatrix: async () => ({
          spreadsheetTitle: "Stok Harian",
          availableSheets: [{ title: "Stok", gid: "0" }],
          activeSheetName: "Stok",
          activeSheetGid: "0",
          rawRows: [
            ["JUDUL TOKO"],
            ["Produk", "Harga", "Stok"],
            ["A", "10000", "5"],
            ["B", "20000", "3"],
            ["C", "30000", "2"],
            ["D", "40000", "1"],
            ["E", "50000", "0"],
            ["F", "60000", "9"],
          ],
        }),
      }
    );

    expect(res.headers).toEqual(["Produk", "Harga", "Stok"]);
    expect(res.previewRows).toHaveLength(5);
    expect(res.totalValidRows).toBe(6);
  });

  it("createKbSheetAction menolak pembuatan jika kuota paket Free (2 sumber) sudah penuh", async () => {
    const mockTx: any = async (strings: TemplateStringsArray) => {
      const q = strings.join("?");
      if (q.includes("COUNT(*)")) return [{ total: "2" }];
      if (q.includes("FROM subscriptions")) return [];
      return [];
    };

    let fetchTriggered = false;
    await expect(
      createKbSheetAction(
        async (fn) => fn(mockTx),
        ownerId,
        {
          title: "Sheet Ketiga",
          sourceMode: "public_url",
          spreadsheetUrlOrId: validSheetUrl,
          selectedColumns: ["Produk"],
        },
        {
          fetchMatrix: async () => {
            fetchTriggered = true;
            throw new Error("Tidak boleh fetch saat kuota sudah penuh");
          },
        }
      )
    ).rejects.toThrow("Batas maksimal Live Spreadsheet tercapai");

    expect(fetchTriggered).toBe(false);
  });

  it("siklus penuh create -> update -> sync (dengan fallback error) -> delete berjalan bersih", async () => {
    const store = new Map<string, any>();
    const mockTx: any = async (strings: TemplateStringsArray, ...values: any[]) => {
      const q = strings.join("?");
      if (q.includes("COUNT(*)")) return [{ total: String(store.size) }];
      if (q.includes("FROM subscriptions")) return [];
      if (q.includes("INSERT INTO kb_sheet_sources")) {
        const rec = {
          id: "dddddddd-1111-2222-3333-444444444444",
          owner_id: values[0],
          category: values[1],
          title: values[2],
          source_mode: values[3],
          spreadsheet_id: values[4],
          spreadsheet_url: values[5],
          sheet_name: values[6],
          sheet_gid: values[7],
          header_row_index: values[8],
          available_columns: JSON.parse(values[9]),
          selected_columns: JSON.parse(values[10]),
          is_internal: values[11],
          is_active: values[12],
          ai_instructions: values[13],
          sync_ttl_seconds: values[14],
          row_count: values[15],
          snapshot_rows: JSON.parse(values[16]),
          snapshot_text: values[17],
          sync_status: "synced",
          last_synced_at: new Date().toISOString(),
          last_sync_error: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        store.set(rec.id, rec);
        return [rec];
      }
      if (q.includes("SELECT") && q.includes("FROM kb_sheet_sources")) {
        const rec = store.get(values[0]);
        return rec && rec.owner_id === values[1] ? [rec] : [];
      }
      if (q.includes("UPDATE kb_sheet_sources") && q.includes("sync_status = 'error'")) {
        const rec = store.get(values[1]);
        rec.sync_status = "error";
        rec.last_sync_error = values[0];
        return [rec];
      }
      if (q.includes("UPDATE kb_sheet_sources") && q.includes("SET category =")) {
        const rec = store.get(values[values.length - 2]);
        rec.title = values[1];
        rec.is_active = values[8];
        return [rec];
      }
      if (q.includes("DELETE FROM kb_sheet_sources")) {
        const ok = store.delete(values[0]);
        return ok ? [{ id: values[0] }] : [];
      }
      return [];
    };

    const created = await createKbSheetAction(
      async (fn) => fn(mockTx),
      ownerId,
      {
        title: "Database Mentor",
        sourceMode: "public_url",
        spreadsheetUrlOrId: validSheetUrl,
        selectedColumns: ["Kota", "Status"],
      },
      {
        fetchMatrix: async () => ({
          spreadsheetTitle: "Database Mentor",
          availableSheets: [{ title: "Sheet1", gid: "0" }],
          activeSheetName: "Sheet1",
          activeSheetGid: "0",
          rawRows: [
            ["Kota", "No_WA", "Status"],
            ["Semarang", "08123456", "READY"],
          ],
        }),
      }
    );
    expect(created.row_count).toBe(1);
    expect(created.selected_columns).toEqual(["Kota", "Status"]);
    expect(JSON.stringify(created.preview_rows)).not.toContain("08123456");

    const updated = await updateKbSheetAction(async (fn) => fn(mockTx), ownerId, created.id, {
      title: "Mentor Semarang",
      isActive: false,
    });
    expect(updated?.title).toBe("Mentor Semarang");
    expect(updated?.is_active).toBe(false);

    const failedSync = await syncKbSheetAction(async (fn) => fn(mockTx), ownerId, created.id, {
      fetchMatrix: async () => {
        throw new Error("Akses ditolak");
      },
    });
    expect(failedSync?.synced).toBe(false);
    expect(failedSync?.item.sync_status).toBe("error");
    // Snapshot lama tetap aman
    expect(failedSync?.item.row_count).toBe(1);

    const deleted = await deleteKbSheetAction(mockTx, ownerId, created.id);
    expect(deleted).toBe(true);
  });
});

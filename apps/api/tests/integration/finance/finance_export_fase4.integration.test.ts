import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import { PDFDocument } from "pdf-lib";
import { app } from "../../../src";
import { adminSql, appSql, withOwnerContext } from "../../../src/db/client";
import { signSession } from "../../../src/lib/session";
import {
  exportFinanceDocumentAction,
  renderFinancePdfReport,
  renderFinanceXlsxReport,
} from "../../../src/modules/documents";
import { loadFinanceExportSnapshot } from "../../../src/modules/documents/renderers/finance-export-data.loader";
import { formatAccountingRp } from "../../../src/modules/documents/renderers/pdf-layout.helper";
import {
  assertSafeTestDatabase,
  cleanupTestOwnerFixture,
  createTestOwnerFixture,
  type TestOwnerFixture,
} from "../../helpers/test-db-guard";

async function apiReq(urlPath: string, token: string, method = "GET", body?: any) {
  return app.handle(
    new Request(`http://localhost${urlPath}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
  );
}

describe("Fase 4 — Ekspor PDF (4 Skala), Excel (15 Tab), Pusat Arsip & Versi v1/v2", () => {
  let tenantA: TestOwnerFixture;
  let tenantB: TestOwnerFixture;
  let tokenA: string;
  let tokenB: string;
  let tmpStorageRoot: string;
  const origRoot = process.env.DOCUMENT_STORAGE_ROOT;

  beforeAll(async () => {
    await assertSafeTestDatabase();
    tmpStorageRoot = await fs.mkdtemp(path.join(os.tmpdir(), "meseid-doc-test-"));
    process.env.DOCUMENT_STORAGE_ROOT = tmpStorageRoot;

    const runId = Date.now();
    tenantA = await createTestOwnerFixture("mcp4-a", `mcp4a-${runId}@test.local`, "kuliner");
    tenantB = await createTestOwnerFixture("mcp4-b", `mcp4b-${runId}@test.local`, "toko");
    tokenA = signSession({ userId: tenantA.userId, email: tenantA.email, role: "owner" });
    tokenB = signSession({ userId: tenantB.userId, email: tenantB.email, role: "owner" });

    // Berikan paket Pro kepada tenantA; tenantB tetap akun Free untuk menguji gating HTTP Dokumen
    await adminSql`
      INSERT INTO subscriptions (owner_id, plan_id, status, current_period_end)
      SELECT ${tenantA.ownerId}::uuid, id, 'active', now() + interval '30 days'
      FROM plans WHERE name = 'pro'
      ON CONFLICT (owner_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, status = 'active', current_period_end = EXCLUDED.current_period_end;
    `;

    // Seed transaksi Oktober & November + aset untuk data ekspor realistis
    await apiReq("/api/owner/keuangan/journals", tokenA, "POST", {
      txDate: "2026-10-15",
      description: "Penjualan Kopi Spesial Oktober",
      lines: [
        { accountCode: "1101", debit: 1500000, credit: 0 },
        { accountCode: "4101", debit: 0, credit: 1500000 },
      ],
    });
    await apiReq("/api/owner/keuangan/journals", tokenA, "POST", {
      txDate: "2026-11-05",
      description: "Penjualan Kopi November",
      lines: [
        { accountCode: "1101", debit: 2000000, credit: 0 },
        { accountCode: "4101", debit: 0, credit: 2000000 },
      ],
    });
    await apiReq("/api/owner/keuangan/assets", tokenA, "POST", {
      assetName: "Mesin Grinder",
      acquisitionDate: "2026-10-01",
      acquisitionCost: 6000000,
      residualValue: 1200000,
      usefulLifeMonths: 48,
    });
  });

  afterAll(async () => {
    if (origRoot === undefined) delete process.env.DOCUMENT_STORAGE_ROOT;
    else process.env.DOCUMENT_STORAGE_ROOT = origRoot;

    for (const t of [tenantA, tenantB]) {
      if (!t) continue;
      await adminSql`DELETE FROM document_versions WHERE document_id IN (SELECT id FROM documents WHERE owner_id = ${t.ownerId}::uuid);`;
      await adminSql`DELETE FROM documents WHERE owner_id = ${t.ownerId}::uuid;`;
      await adminSql`DELETE FROM finance_sheet_bindings WHERE owner_id = ${t.ownerId}::uuid;`;
      await adminSql`DELETE FROM google_connections WHERE owner_id = ${t.ownerId}::uuid;`;
      await adminSql`DELETE FROM fixed_assets WHERE owner_id = ${t.ownerId}::uuid;`;
      await adminSql`DELETE FROM jurnal_umum WHERE owner_id = ${t.ownerId}::uuid;`;
      await cleanupTestOwnerFixture(t);
    }
    if (tmpStorageRoot) {
      await fs.rm(tmpStorageRoot, { recursive: true, force: true });
    }
  });

  it("TC-MCP-49: Render PDF 4 granularitas (daily, weekly, monthly, annual landscape+portrait) & format kurung", async () => {
    expect(formatAccountingRp(-125000)).toBe("(125.000)");
    expect(formatAccountingRp(0)).toBe("-");

    const daily = await (await apiReq("/api/owner/dokumen/export-finance", tokenA, "POST", {
      periodStart: "2026-10-15",
      periodEnd: "2026-10-15",
      format: "pdf",
    })).json() as any;
    expect(daily.data.granularity).toBe("daily");

    const weekly = await (await apiReq("/api/owner/dokumen/export-finance", tokenA, "POST", {
      periodStart: "2026-10-12",
      periodEnd: "2026-10-16",
      format: "pdf",
    })).json() as any;
    expect(weekly.data.granularity).toBe("weekly");

    const annual = await (await apiReq("/api/owner/dokumen/export-finance", tokenA, "POST", {
      periodStart: "2026-01-01",
      periodEnd: "2026-12-31",
      format: "pdf",
    })).json() as any;
    expect(annual.data.granularity).toBe("annual");

    const dlAnnual = await apiReq(`/api/owner/dokumen/${annual.data.documentId}/download`, tokenA);
    expect(dlAnnual.status).toBe(200);
    const pdfBytes = new Uint8Array(await dlAnnual.arrayBuffer());
    const loadedPdf = await PDFDocument.load(pdfBytes);
    expect(loadedPdf.getPageCount()).toBeGreaterThanOrEqual(2);
    // Halaman 1 tahunan wajib A4 Landscape (width > height), halaman 2 Portrait (height > width)
    const p1Size = loadedPdf.getPage(0).getSize();
    const p2Size = loadedPdf.getPage(1).getSize();
    expect(p1Size.width).toBeGreaterThan(p1Size.height);
    expect(p2Size.height).toBeGreaterThan(p2Size.width);
  });

  it("TC-MCP-50: Ekspor Excel 15 tab bebas merged cells, header Row 5, & rumus hidup", async () => {
    const res = await apiReq("/api/owner/dokumen/export-finance", tokenA, "POST", {
      periodStart: "2026-10-01",
      periodEnd: "2026-10-31",
      format: "xlsx",
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as any;

    const dl = await apiReq(`/api/owner/dokumen/${json.data.documentId}/download`, tokenA);
    expect(dl.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await dl.arrayBuffer()));

    expect(wb.worksheets.length).toBe(15);
    for (const ws of wb.worksheets) {
      expect(ws.hasMerges).toBe(false);
      expect(ws.getRow(5).getCell(1).value).toBeTruthy();
    }
    const kasWs = wb.getWorksheet("Buku_Kas")!;
    expect((kasWs.getRow(6).getCell(8).value as any)?.formula).toBeTruthy();
  });

  it("TC-MCP-51, 52, 53, & 13: Arsip statis v1 -> outdated -> v2, pemisahan bulan Okt vs Nov, Drive Folder 05, & RLS", async () => {
    const octExport1 = await (await apiReq("/api/owner/dokumen/export-finance", tokenA, "POST", {
      periodStart: "2026-10-01",
      periodEnd: "2026-10-31",
      format: "pdf",
    })).json() as any;
    expect(octExport1.data.versionNo).toBe(1);

    // Ekspor bulan November menjadi dokumen TERPISAH v1 (TC-MCP-52)
    const novExport1 = await (await apiReq("/api/owner/dokumen/export-finance", tokenA, "POST", {
      periodStart: "2026-11-01",
      periodEnd: "2026-11-30",
      format: "pdf",
    })).json() as any;
    expect(novExport1.data.versionNo).toBe(1);
    expect(novExport1.data.documentId).not.toBe(octExport1.data.documentId);

    // Mutasi transaksi baru di bulan Oktober -> menandai Oktober 'outdated', November tetap 'current'
    await apiReq("/api/owner/keuangan/journals", tokenA, "POST", {
      txDate: "2026-10-20",
      description: "Penjualan Tambahan Oktober",
      lines: [
        { accountCode: "1101", debit: 500000, credit: 0 },
        { accountCode: "4101", debit: 0, credit: 500000 },
      ],
    });

    const listAfterMut = await (await apiReq("/api/owner/dokumen?kind=laporan", tokenA)).json() as any;
    const octDoc = listAfterMut.data.find((d: any) => d.id === octExport1.data.documentId);
    const novDoc = listAfterMut.data.find((d: any) => d.id === novExport1.data.documentId);
    expect(octDoc.sync_status).toBe("outdated");
    expect(novDoc.sync_status).toBe("current");

    // Ekspor ulang Oktober -> menghasilkan v2 sambil menyimpan v1 secara utuh
    await adminSql`
      INSERT INTO google_connections (owner_id, status, scopes, refresh_token_enc, access_token_enc)
      VALUES (${tenantA.ownerId}::uuid, 'connected', ARRAY['https://www.googleapis.com/auth/drive.file'], 'r', 'a');
    `;
    await adminSql`
      INSERT INTO finance_sheet_bindings (owner_id, fiscal_year, export_folder_id, binding_status)
      VALUES (${tenantA.ownerId}::uuid, 2026, 'fld-05-okt', 'connected');
    `;

    let uploadedToFolder = "";
    const octExport2 = await withOwnerContext(tenantA.ownerId, tenantA.userId, (tx) =>
      exportFinanceDocumentAction(
        tx,
        tenantA.ownerId,
        { periodStart: "2026-10-01", periodEnd: "2026-10-31", format: "pdf" },
        {
          driveUploadDeps: {
            resolveAuth: async () => ({ ok: true, data: { accessToken: "tok", driveRootFolderId: "root" } }),
            uploadBinary: async (_tok, params) => {
              uploadedToFolder = params.parentFolderId;
              return { ok: true, data: { id: "drv-okt-v2", name: params.name, mimeType: params.mimeType, webViewLink: "https://drive/v2" } };
            },
          },
        }
      )
    );
    expect(octExport2.versionNo).toBe(2);
    expect(octExport2.driveUploaded).toBe(true);
    expect(uploadedToFolder).toBe("fld-05-okt");
    expect(octExport2.checksum).not.toBe(octExport1.data.checksum);

    // Unduh v1 & v2 keduanya masih tersedia dan berbeda isi
    const dlV1 = await apiReq(`/api/owner/dokumen/${octExport1.data.documentId}/download?version=1`, tokenA);
    const dlV2 = await apiReq(`/api/owner/dokumen/${octExport1.data.documentId}/download?version=2`, tokenA);
    expect(dlV1.status).toBe(200);
    expect(dlV2.status).toBe(200);
    expect(dlV1.headers.get("X-Document-Version")).toBe("1");
    expect(dlV2.headers.get("X-Document-Version")).toBe("2");

    // RLS: Tenant B ditolak mengunduh arsip Tenant A (404)
    const crossDl = await apiReq(`/api/owner/dokumen/${octExport1.data.documentId}/download`, tokenB);
    expect(crossDl.status).toBe(404);
  });

  it("TC-MCP-53: Benchmark 2.000 baris jurnal (.pdf & .xlsx) aman di bawah batas memori 512m", async () => {
    const baseSnap = await withOwnerContext(tenantA.ownerId, tenantA.userId, (tx) =>
      loadFinanceExportSnapshot(tx, tenantA.ownerId, "2026-01-01", "2026-12-31")
    );

    const bigJournals = Array.from({ length: 2000 }, (_, i) => ({
      journal_number: `JU-202610-${String(i + 1).padStart(4, "0")}`,
      tx_date: `2026-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 28) + 1).padStart(2, "0")}`,
      account_code: i % 2 === 0 ? "1101" : "4101",
      account_name: i % 2 === 0 ? "Kas Utama" : "Pendapatan Usaha",
      description: `Transaksi Massal Ke-${i + 1}`,
      memo: null,
      debit: i % 2 === 0 ? 50000 : 0,
      credit: i % 2 === 0 ? 0 : 50000,
      channel: "dashboard",
      source: "manual",
      kind: "normal",
    }));

    const bigSnap = {
      ...baseSnap,
      journalLines: bigJournals,
      cashBookRows: bigJournals.slice(0, 1000).map((j, idx) => ({
        tx_date: j.tx_date,
        journal_number: j.journal_number,
        cash_account_code: "1101",
        cash_account_name: "Kas Utama",
        description: j.description,
        cash_in: 50000,
        cash_out: 0,
        cash_balance: (idx + 1) * 50000,
      })),
    };

    const xlsxBytes = await renderFinanceXlsxReport(bigSnap);
    expect(xlsxBytes.byteLength).toBeGreaterThan(5000);

    const pdfDaily = await renderFinancePdfReport(bigSnap, {
      periodStart: "2026-10-01",
      periodEnd: "2026-10-01",
      format: "pdf",
      granularity: "daily",
    });
    expect(pdfDaily.bytes.byteLength).toBeGreaterThan(5000);

    const rssMb = process.memoryUsage().rss / (1024 * 1024);
    expect(rssMb).toBeLessThan(480);
  });

  it("TC-EXP-CLARITY-01: Periode pembanding bulan penuh & struktur Neraca/Laba Rugi/Arus Kas Bulanan", async () => {
    const snapNov = await withOwnerContext(tenantA.ownerId, tenantA.userId, (tx) =>
      loadFinanceExportSnapshot(tx, tenantA.ownerId, "2026-11-01", "2026-11-30")
    );
    expect(snapNov.prevPeriodStart).toBe("2026-10-01");
    expect(snapNov.prevPeriodEnd).toBe("2026-10-31");

    const pdfMonthly = await renderFinancePdfReport(snapNov, {
      periodStart: "2026-11-01",
      periodEnd: "2026-11-30",
      format: "pdf",
      granularity: "monthly",
    });
    const { extractText } = await import("unpdf");
    const parsed = await extractText(pdfMonthly.bytes);
    const fullText = Array.isArray(parsed.text) ? parsed.text.join("\n") : parsed.text;
    expect(fullText).toContain("PENDAPATAN");
    expect(fullText).toContain("BEBAN OPERASIONAL");
    expect(fullText).toContain("RINGKASAN ARUS KAS PERIODE INI");
    expect(fullText).toContain("ASET");
    expect(fullText).toContain("KEWAJIBAN / UTANG");
    expect(fullText).toContain("EKUITAS / MODAL");
    expect(fullText).toContain("3900-LABA");
    expect(fullText).toContain("Halaman 1 dari");
  });

  it("TC-DOC-PRO-GATE-01: Akun Free mendapat 403 PRO_REQUIRED pada aksi tulis Dokumen, namun tetap bisa GET status & daftar arsip", async () => {
    const statusFreeRes = await apiReq("/api/owner/dokumen/workspace/status", tokenB);
    expect(statusFreeRes.status).toBe(200);
    const statusFreeBody: any = await statusFreeRes.json();
    expect(statusFreeBody.data?.isPro).toBe(false);

    const statusProRes = await apiReq("/api/owner/dokumen/workspace/status", tokenA);
    expect(statusProRes.status).toBe(200);
    const statusProBody: any = await statusProRes.json();
    expect(statusProBody.data?.isPro).toBe(true);

    const listFreeRes = await apiReq("/api/owner/dokumen", tokenB);
    expect(listFreeRes.status).toBe(200);

    const exportFreeRes = await apiReq("/api/owner/dokumen/export-finance", tokenB, "POST", {
      periodStart: "2026-10-01",
      periodEnd: "2026-10-31",
      format: "pdf",
      granularity: "daily",
    });
    expect(exportFreeRes.status).toBe(403);
    const exportFreeBody: any = await exportFreeRes.json();
    expect(exportFreeBody.error).toBe("PRO_REQUIRED");

    const tplFreeRes = await apiReq("/api/owner/dokumen/templates", tokenB, "POST", {
      templateKey: "invoice",
      outputFormat: "pdf",
      fields: { recipient: { name: "Test" }, items: [{ name: "Jasa", qty: 1, unitPrice: 10000 }] },
    });
    expect(tplFreeRes.status).toBe(403);
    const tplFreeBody: any = await tplFreeRes.json();
    expect(tplFreeBody.error).toBe("PRO_REQUIRED");

    const initFreeRes = await apiReq("/api/owner/dokumen/workspace/init", tokenB, "POST", {
      fiscalYear: 2026,
    });
    expect(initFreeRes.status).toBe(403);
    const initFreeBody: any = await initFreeRes.json();
    expect(initFreeBody.error).toBe("PRO_REQUIRED");
  });
});

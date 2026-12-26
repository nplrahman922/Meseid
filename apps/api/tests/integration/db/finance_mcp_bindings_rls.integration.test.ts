import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { adminSql, withOwnerContext } from "../../../src/db/client";
import {
  assertSafeTestDatabase,
  cleanupTestOwnerFixture,
  createTestOwnerFixture,
  type TestOwnerFixture,
} from "../../helpers/test-db-guard";

describe("Fase 0 — Migration 042 Schema & Multi-Tenant RLS Verification (Isolated Test DB)", () => {
  let tenantA: TestOwnerFixture;
  let tenantB: TestOwnerFixture;

  beforeAll(async () => {
    await assertSafeTestDatabase();
    tenantA = await createTestOwnerFixture("mcp0-a");
    tenantB = await createTestOwnerFixture("mcp0-b");
  });

  afterAll(async () => {
    if (tenantA) {
      await adminSql`DELETE FROM finance_sheet_row_map WHERE owner_id = ${tenantA.ownerId}::uuid;`;
      await adminSql`DELETE FROM finance_sheet_bindings WHERE owner_id = ${tenantA.ownerId}::uuid;`;
      await adminSql`DELETE FROM documents WHERE owner_id = ${tenantA.ownerId}::uuid;`;
      await cleanupTestOwnerFixture(tenantA);
    }
    if (tenantB) {
      await adminSql`DELETE FROM finance_sheet_row_map WHERE owner_id = ${tenantB.ownerId}::uuid;`;
      await adminSql`DELETE FROM finance_sheet_bindings WHERE owner_id = ${tenantB.ownerId}::uuid;`;
      await adminSql`DELETE FROM documents WHERE owner_id = ${tenantB.ownerId}::uuid;`;
      await cleanupTestOwnerFixture(tenantB);
    }
  });

  it("finance_sheet_bindings, finance_sheet_row_map, dan documents.sync_status mematuhi RLS lintas tenant & CHECK constraint", async () => {
    // 1. Tenant A membuat binding tahun buku 2026 & dokumen laporan
    await withOwnerContext(tenantA.ownerId, tenantA.userId, async (tx) => {
      await tx`
        INSERT INTO finance_sheet_bindings (
          owner_id, fiscal_year, drive_root_folder_id, sheet_01_id, binding_status
        )
        VALUES (
          ${tenantA.ownerId}::uuid, 2026, 'drv-root-a', 'sheet-01-a', 'connected'
        );
      `;

      await tx`
        INSERT INTO finance_sheet_row_map (
          owner_id, entity_type, entity_id, ref_code, spreadsheet_id, sheet_id, sheet_name, last_known_row, row_checksum
        )
        VALUES (
          ${tenantA.ownerId}::uuid, 'asset', gen_random_uuid(), 'AST-001', 'sheet-02-a', 101, 'Buku_Aset_Tetap', 6, 'sha256-abc'
        );
      `;

      await tx`
        INSERT INTO documents (
          owner_id, kind, title, drive_file_id, mime, period_start, period_end, sync_status
        )
        VALUES (
          ${tenantA.ownerId}::uuid, 'laporan', 'Laporan Keuangan Okt 2026', 'drv-pdf-1', 'application/pdf', '2026-10-01', '2026-10-31', 'outdated'
        );
      `;
    });

    // 2. Tenant B tidak boleh melihat baris milik Tenant A (RLS isolation)
    await withOwnerContext(tenantB.ownerId, tenantB.userId, async (tx) => {
      const bindingsB = await tx`SELECT id FROM finance_sheet_bindings;`;
      const rowMapsB = await tx`SELECT id FROM finance_sheet_row_map;`;
      const docsB = await tx`SELECT id FROM documents;`;

      expect(bindingsB.length).toBe(0);
      expect(rowMapsB.length).toBe(0);
      expect(docsB.length).toBe(0);
    });

    // Tenant B dilarang menyisipkan row dengan owner_id milik Tenant A (transaksi tersendiri karena PG abort saat 42501)
    await expect(
      withOwnerContext(tenantB.ownerId, tenantB.userId, async (tx) => {
        await tx`
          INSERT INTO finance_sheet_bindings (owner_id, fiscal_year, binding_status)
          VALUES (${tenantA.ownerId}::uuid, 2027, 'connected');
        `;
      })
    ).rejects.toThrow();

    // 3. Constraint validasi: binding_status invalid & last_known_row < 1 wajib ditolak
    await expect(
      withOwnerContext(tenantA.ownerId, tenantA.userId, async (tx) => {
        await tx`
          INSERT INTO finance_sheet_bindings (owner_id, fiscal_year, binding_status)
          VALUES (${tenantA.ownerId}::uuid, 2028, 'invalid_status');
        `;
      })
    ).rejects.toThrow();

    await expect(
      withOwnerContext(tenantA.ownerId, tenantA.userId, async (tx) => {
        await tx`
          INSERT INTO finance_sheet_row_map (
            owner_id, entity_type, entity_id, spreadsheet_id, sheet_id, sheet_name, last_known_row, row_checksum
          )
          VALUES (
            ${tenantA.ownerId}::uuid, 'payable', gen_random_uuid(), 's2', 1, 'Buku_Utang', 0, 'hash'
          );
        `;
      })
    ).rejects.toThrow();
  });
});

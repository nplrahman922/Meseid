import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { app } from "../../../src";
import { adminSql, withOwnerContext } from "../../../src/db/client";
import { signSession } from "../../../src/lib/session";
import {
  assertSafeTestDatabase,
  cleanupTestOwnerFixture,
  createTestOwnerFixture,
  type TestOwnerFixture,
} from "../../helpers/test-db-guard";

async function apiJson(path: string, token: string, method = "GET", body?: any) {
  const res = await app.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
  );
  const json = (await res.json()) as any;
  return { status: res.status, json };
}

describe("Fase 2 — CRUD Keuangan SAK EMKM, Subledger, Aset Tetap, Laporan, & RLS", () => {
  let tenantA: TestOwnerFixture;
  let tenantB: TestOwnerFixture;
  let tokenA: string;
  let tokenB: string;

  beforeAll(async () => {
    await assertSafeTestDatabase();
    const runId = Date.now();
    tenantA = await createTestOwnerFixture("mcp2-a", `kopi-a-${runId}@test.local`, "kuliner");
    tenantB = await createTestOwnerFixture("mcp2-b", `kopi-b-${runId}@test.local`, "toko");
    tokenA = signSession({ userId: tenantA.userId, email: tenantA.email, role: "owner" });
    tokenB = signSession({ userId: tenantB.userId, email: tenantB.email, role: "owner" });

    // Keuangan adalah fitur eksklusif Paket Pro: aktifkan Pro untuk tenantA dan tenantB
    for (const t of [tenantA, tenantB]) {
      await adminSql`
        INSERT INTO subscriptions (owner_id, plan_id, status, current_period_end)
        SELECT ${t.ownerId}::uuid, id, 'active', now() + interval '30 days'
        FROM plans WHERE name = 'pro'
        ON CONFLICT (owner_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, status = 'active', current_period_end = EXCLUDED.current_period_end;
      `;
    }
  });

  afterAll(async () => {
    for (const t of [tenantA, tenantB]) {
      if (!t) continue;
      await adminSql`DELETE FROM finance_tax_payments WHERE owner_id = ${t.ownerId}::uuid;`;
      await adminSql`DELETE FROM transaction_evidences WHERE owner_id = ${t.ownerId}::uuid;`;
      await adminSql`DELETE FROM fixed_assets WHERE owner_id = ${t.ownerId}::uuid;`;
      await adminSql`DELETE FROM buku_pembantu WHERE owner_id = ${t.ownerId}::uuid;`;
      await adminSql`DELETE FROM jurnal_umum WHERE owner_id = ${t.ownerId}::uuid;`;
      await adminSql`DELETE FROM parties WHERE owner_id = ${t.ownerId}::uuid;`;
      await cleanupTestOwnerFixture(t);
    }
  });

  it("TC-MCP-20, 22, 23: Transaksi tunai ke Buku Kas & deteksi/verifikasi mismatch OCR bukti", async () => {
    const accRes = await apiJson("/api/owner/keuangan/accounts", tokenA);
    expect(accRes.status).toBe(200);
    expect(accRes.json.data.some((a: any) => a.code === "1101" && a.is_cash)).toBe(true);

    const postRes = await apiJson("/api/owner/keuangan/journals", tokenA, "POST", {
      txDate: "2026-10-10",
      description: "Jual kopi tunai harian",
      source: "ocr",
      channel: "whatsapp",
      lines: [
        { accountCode: "1101", debit: 200000, credit: 0, memo: "Kas masuk" },
        { accountCode: "4101", debit: 0, credit: 200000, memo: "Penjualan kopi" },
      ],
      evidence: {
        evidenceType: "receipt_photo",
        merchantName: "Pelanggan Tunai",
        receiptAmount: 180000, // selisih Rp 20.000 -> auto mismatch
        ocrConfidence: 88.5,
      },
    });
    expect(postRes.status).toBe(200);
    expect(postRes.json.data.journal_number).toMatch(/^JU-202610-\d{4}$/);
    expect(postRes.json.data.evidence.verification_status).toBe("mismatch");

    // Verifikasi muncul di buku_kas
    const kasRows = await withOwnerContext(tenantA.ownerId, tenantA.userId, (tx) =>
      tx`SELECT journal_id::text, cash_in::float8 AS cash_in FROM buku_kas WHERE journal_id = ${postRes.json.data.id}::uuid;`
    );
    expect(kasRows.length).toBe(1);
    expect(kasRows[0].cash_in).toBe(200000);

    // Owner memverifikasi selisih bukti
    const verifyRes = await apiJson(
      `/api/owner/keuangan/evidences/${postRes.json.data.evidence.id}/verify`,
      tokenA,
      "PATCH",
      { verificationStatus: "verified_by_owner", receiptAmount: 200000, notes: "Sesuai setelah dicek manual" }
    );
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.json.data.verification_status).toBe("verified_by_owner");
    expect(verifyRes.json.data.amount_variance).toBe(0);
  });

  it("TC-MCP-21, 24, 25, 29: Aset tetap kredit, Jalur 1 update atribut, Jalur 2 edit nominal belum dicicil, & validasi residu", async () => {
    // TC-MCP-29: Residu > harga perolehan wajib ditolak
    const badAsset = await apiJson("/api/owner/keuangan/assets", tokenA, "POST", {
      assetName: "Mesin Gagal",
      acquisitionCost: 1000000,
      residualValue: 1500000,
      usefulLifeMonths: 24,
    });
    expect(badAsset.status).toBe(400);

    // Catat pembelian Mesin Kopi secara kredit (tidak masuk buku_kas)
    const creditJournal = await apiJson("/api/owner/keuangan/journals", tokenA, "POST", {
      txDate: "2026-10-12",
      description: "Beli Mesin Kopi Espresso",
      lines: [
        { accountCode: "1201", debit: 10000000, credit: 0, memo: "Aset mesin kopi" },
        { accountCode: "2101", debit: 0, credit: 10000000, partyName: "PT Supplier Mesin", partyType: "supplier", dueDate: "2026-11-30" },
      ],
    });
    expect(creditJournal.status).toBe(200);
    expect(creditJournal.json.data.subledgers.length).toBe(1);
    const subId = creditJournal.json.data.subledgers[0].id;

    const kasCredit = await withOwnerContext(tenantA.ownerId, tenantA.userId, (tx) =>
      tx`SELECT line_id FROM buku_kas WHERE journal_id = ${creditJournal.json.data.id}::uuid;`
    );
    expect(kasCredit.length).toBe(0);

    const createdAsset = await apiJson("/api/owner/keuangan/assets", tokenA, "POST", {
      assetName: "Mesin Kopi Espresso",
      category: "Peralatan Kafe",
      accountCode: "1201",
      acquisitionDate: "2026-10-12",
      acquisitionCost: 10000000,
      residualValue: 1000000,
      usefulLifeMonths: 48,
      purchaseJournalId: creditJournal.json.data.id,
    });
    expect(createdAsset.status).toBe(200);
    const assetId = createdAsset.json.data.asset.asset_id;

    // TC-MCP-24 (Jalur 1): Ubah dueDate utang & usefulLifeMonths aset (60 bln) langsung tanpa reversal
    const dueUpdate = await apiJson("/api/owner/keuangan/subledger/settle", tokenA, "POST", {
      subledgerId: subId,
      dueDate: "2026-12-15",
    });
    expect(dueUpdate.status).toBe(200);
    expect(dueUpdate.json.data.subledger.due_date).toBe("2026-12-15");

    const attrUpdate = await apiJson("/api/owner/keuangan/assets", tokenA, "POST", {
      assetId,
      usefulLifeMonths: 60,
    });
    expect(attrUpdate.status).toBe(200);
    expect(attrUpdate.json.data.asset.useful_life_months).toBe(60);
    expect(attrUpdate.json.data.asset.monthly_depreciation).toBe(150000); // (10jt - 1jt) / 60

    // TC-MCP-25 (Jalur 2): Koreksi nominal kredit dari 10jt -> 9jt sebelum ada cicilan
    const revUpdate = await apiJson(
      `/api/owner/keuangan/journals/${creditJournal.json.data.id}`,
      tokenA,
      "PUT",
      {
        txDate: "2026-10-12",
        description: "Koreksi Beli Mesin Kopi Espresso",
        reason: "Diskon supplier 1jt",
        lines: [
          { accountCode: "1201", debit: 9000000, credit: 0 },
          { accountCode: "2101", debit: 0, credit: 9000000, partyName: "PT Supplier Mesin", partyType: "supplier", dueDate: "2026-12-15" },
        ],
      }
    );
    expect(revUpdate.status).toBe(200);
    expect(revUpdate.json.data.replacementJournal.total_amount).toBe(9000000);

    const assetsList = await apiJson("/api/owner/keuangan/assets?q=Espresso", tokenA);
    expect(assetsList.json.data.items[0].acquisition_cost).toBe(9000000);
    expect(assetsList.json.data.items[0].purchase_journal_id).toBe(revUpdate.json.data.replacementJournal.id);
  });

  it("TC-MCP-26, 27, 28, 30: Pelunasan parsial/penuh, guard cicilan, pembatalan reversal, & disambiguasi bernomor", async () => {
    const subRes = await apiJson("/api/owner/keuangan/subledger?status=unpaid", tokenA);
    expect(subRes.status).toBe(200);
    const activeSub = subRes.json.data.items.find((s: any) => s.amount === 9000000);
    expect(activeSub).toBeDefined();

    // Cicil sebagian Rp 4.000.000
    const partial = await apiJson("/api/owner/keuangan/subledger/settle", tokenA, "POST", {
      subledgerId: activeSub.subledger_id,
      amount: 4000000,
      txDate: "2026-10-20",
    });
    expect(partial.status).toBe(200);
    expect(partial.json.data.subledger.status).toBe("partially_paid");
    expect(partial.json.data.subledger.settled_amount).toBe(4000000);

    // TC-MCP-26: Edit/Reverse jurnal yang sudah dicicil wajib ditolak (409)
    const blockedEdit = await apiJson(`/api/owner/keuangan/journals/${activeSub.journal_id}`, tokenA, "PUT", {
      lines: [
        { accountCode: "1201", debit: 8000000, credit: 0 },
        { accountCode: "2101", debit: 0, credit: 8000000 },
      ],
    });
    expect(blockedEdit.status).toBe(409);

    const blockedDelete = await apiJson(`/api/owner/keuangan/journals/${activeSub.journal_id}`, tokenA, "DELETE");
    expect(blockedDelete.status).toBe(409);

    // Pelunasan penuh sisa Rp 5.000.000
    const full = await apiJson("/api/owner/keuangan/subledger/settle", tokenA, "POST", {
      subledgerId: activeSub.subledger_id,
      amount: 5000000,
      txDate: "2026-10-25",
    });
    expect(full.status).toBe(200);
    expect(full.json.data.subledger.status).toBe("paid");
    expect(full.json.data.subledger.outstanding_amount).toBe(0);

    // TC-MCP-27: Buat jurnal utang lain lalu batalkan (reversal) & uji trigger imutabilitas DB
    const extraDebt = await apiJson("/api/owner/keuangan/journals", tokenA, "POST", {
      txDate: "2026-10-26",
      description: "Beli Mesin Kopi Kedua",
      lines: [
        { accountCode: "1201", debit: 5000000, credit: 0 },
        { accountCode: "2101", debit: 0, credit: 5000000, partyName: "PT Supplier B", partyType: "supplier" },
      ],
    });
    const revDel = await apiJson(`/api/owner/keuangan/journals/${extraDebt.json.data.id}?reason=Salah+input`, tokenA, "DELETE");
    expect(revDel.status).toBe(200);
    expect(revDel.json.data.voidedSubledgerIds.length).toBe(1);

    // Lapisan least-privilege (009) & trigger imutabilitas (005) menolak UPDATE langsung
    await expect(
      withOwnerContext(tenantA.ownerId, tenantA.userId, (tx) =>
        tx`UPDATE jurnal_umum SET description = 'Tampered' WHERE id = ${extraDebt.json.data.id}::uuid;`
      )
    ).rejects.toThrow(/permission denied|immutable/i);

    // TC-MCP-30: Pencarian "Mesin Kopi" mengembalikan kandidat > 1 dengan daftar bernomor
    const searchRes = await apiJson("/api/owner/keuangan/journals?q=Mesin+Kopi", tokenA);
    expect(searchRes.status).toBe(200);
    expect(searchRes.json.data.disambiguation.requiresSelection).toBe(true);
    expect(searchRes.json.data.disambiguation.options.length).toBeGreaterThanOrEqual(2);
  });

  it("TC-MCP-47, 48, 13: Neraca seimbang (3900-LABA), SPT NTPN read-only SQL, & isolasi RLS lintas tenant", async () => {
    const repRes = await apiJson("/api/owner/keuangan/reports?from=2026-10-01&to=2026-10-31", tokenA);
    expect(repRes.status).toBe(200);
    expect(repRes.json.data.balanceSheet.isBalanced).toBe(true);
    expect(repRes.json.data.balanceSheet.totalAssets).toBe(repRes.json.data.balanceSheet.liabilitiesAndEquity);

    const taxBefore = await apiJson("/api/owner/keuangan/tax-summary?taxYear=2026", tokenA);
    expect(taxBefore.status).toBe(200);
    const octBefore = taxBefore.json.data.months.find((m: any) => m.month_no === 10);
    expect(octBefore.gross_revenue).toBe(200000);

    // Update hanya NTPN & status setor; SQL omzet tidak boleh berubah
    const badNtpn = await apiJson("/api/owner/keuangan/tax-ntpn", tokenA, "PATCH", {
      taxYear: 2026,
      monthNo: 10,
      paymentStatus: "paid",
    });
    expect(badNtpn.status).toBe(400);

    const okNtpn = await apiJson("/api/owner/keuangan/tax-ntpn", tokenA, "PATCH", {
      taxYear: 2026,
      monthNo: 10,
      paymentStatus: "paid",
      ntpnCode: "1234567890ABCDEF",
      paidAmount: 1000,
    });
    expect(okNtpn.status).toBe(200);
    expect(okNtpn.json.data.ntpn_code).toBe("1234567890ABCDEF");
    expect(okNtpn.json.data.gross_revenue).toBe(200000);

    // TC-MCP-13: Tenant B tidak dapat melihat atau menghapus jurnal Tenant A
    const jListA = await apiJson("/api/owner/keuangan/journals", tokenA);
    const targetIdA = jListA.json.data.items[0].id;

    const listB = await apiJson("/api/owner/keuangan/journals", tokenB);
    expect(listB.json.data.items.length).toBe(0);

    const crossDelete = await apiJson(`/api/owner/keuangan/journals/${targetIdA}`, tokenB, "DELETE");
    expect(crossDelete.status).toBe(404);
  });
});

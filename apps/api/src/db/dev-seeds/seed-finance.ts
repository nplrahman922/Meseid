import type { Tx } from "../client";
import { SEED_IDS } from "./seed-ids";

export async function seedDemoFinance(tx: Tx): Promise<void> {
  await tx`
    INSERT INTO parties (id, owner_id, name, type, phone, notes)
    VALUES
      (${SEED_IDS.OWNER_A_SUPPLIER_1}, ${SEED_IDS.OWNER_A_ID}, 'CV Kopi Gayo', 'supplier', '628111222333', 'Supplier biji kopi Arabika Gayo'),
      (${SEED_IDS.OWNER_A_CUSTOMER_1}, ${SEED_IDS.OWNER_A_ID}, 'PT Maju Bersama', 'customer', '628222333444', 'Pelanggan katering event kantor'),
      (${SEED_IDS.OWNER_A_SUPPLIER_2}, ${SEED_IDS.OWNER_A_ID}, 'UD Susu Segar Jaya', 'supplier', '628333444555', 'Supplier susu kental manis');
  `;

  const accountsA = await tx<{ id: string; code: string }[]>`
    SELECT id, code FROM accounts WHERE owner_id = ${SEED_IDS.OWNER_A_ID};
  `;
  const accA = new Map(accountsA.map((a) => [a.code, a.id]));

  const kasId = accA.get("1101")!;
  const bankId = accA.get("1102")!;
  const piutangId = accA.get("1103")!;
  const utangId = accA.get("2101")!;
  const modalId = accA.get("3101")!;
  const revId = accA.get("4101")!;
  const hppId = accA.get("5101")!;
  const gajiId = accA.get("6101")!;
  const sewaId = accA.get("6102")!;
  const listrikId = accA.get("6103")!;
  const promoId = accA.get("6104") || hppId;

  const journalsA = [
    { h: { tx_date: "2026-10-01", description: "Setoran modal awal usaha", source: "manual" }, l: [{ account_id: kasId, debit: 10000000, credit: 0 }, { account_id: modalId, debit: 0, credit: 10000000 }] },
    { h: { tx_date: "2026-10-01", description: "Pembukaan rekening operasional Bank Mandiri", source: "manual" }, l: [{ account_id: bankId, debit: 5000000, credit: 0 }, { account_id: kasId, debit: 0, credit: 5000000 }] },
    { h: { tx_date: "2026-10-02", description: "Pembelian biji kopi Robusta tunai", source: "manual" }, l: [{ account_id: hppId, debit: 450000, credit: 0 }, { account_id: kasId, debit: 0, credit: 450000 }] },
    { h: { tx_date: "2026-10-03", description: "Pembelian bahan baku kopi kredit dari CV Kopi Gayo", source: "ocr" }, l: [{ account_id: hppId, debit: 1500000, credit: 0 }, { account_id: utangId, debit: 0, credit: 1500000, party_id: SEED_IDS.OWNER_A_SUPPLIER_1, due_date: "2026-11-03" }] },
    { h: { tx_date: "2026-10-03", description: "Pendapatan penjualan tunai warkop", source: "text" }, l: [{ account_id: kasId, debit: 850000, credit: 0 }, { account_id: revId, debit: 0, credit: 850000 }] },
    { h: { tx_date: "2026-10-04", description: "Pembelian persediaan susu kental manis kredit", source: "ocr" }, l: [{ account_id: hppId, debit: 750000, credit: 0 }, { account_id: utangId, debit: 0, credit: 750000, party_id: SEED_IDS.OWNER_A_SUPPLIER_2, due_date: "2026-10-25" }] },
    { h: { tx_date: "2026-10-05", description: "Penjualan paket kopi event kantor PT Maju Bersama", source: "text" }, l: [{ account_id: piutangId, debit: 2500000, credit: 0, party_id: SEED_IDS.OWNER_A_CUSTOMER_1, due_date: "2026-10-20" }, { account_id: revId, debit: 0, credit: 2500000 }] },
    { h: { tx_date: "2026-10-05", description: "Pendapatan penjualan tunai harian", source: "manual" }, l: [{ account_id: kasId, debit: 1200000, credit: 0 }, { account_id: revId, debit: 0, credit: 1200000 }] },
    { h: { tx_date: "2026-10-06", description: "Pembayaran tagihan listrik dan air", source: "manual" }, l: [{ account_id: listrikId, debit: 380000, credit: 0 }, { account_id: kasId, debit: 0, credit: 380000 }] },
    { h: { tx_date: "2026-10-07", description: "Pembayaran cicilan utang dagang ke CV Kopi Gayo", source: "manual" }, l: [{ account_id: utangId, debit: 500000, credit: 0 }, { account_id: kasId, debit: 0, credit: 500000 }] },
    { h: { tx_date: "2026-10-08", description: "Penerimaan transfer pembayaran termin 1 PT Maju Bersama", source: "manual" }, l: [{ account_id: bankId, debit: 1500000, credit: 0 }, { account_id: piutangId, debit: 0, credit: 1500000 }] },
    { h: { tx_date: "2026-10-09", description: "Penjualan menu kopi dan camilan weekend", source: "text" }, l: [{ account_id: kasId, debit: 2150000, credit: 0 }, { account_id: revId, debit: 0, credit: 2150000 }] },
    { h: { tx_date: "2026-10-10", description: "Pembelian cup sablon dan sedotan take-away", source: "manual" }, l: [{ account_id: hppId, debit: 320000, credit: 0 }, { account_id: kasId, debit: 0, credit: 320000 }] },
    { h: { tx_date: "2026-10-11", description: "Pengadaan biji kopi Arabika Gayo kredit", source: "ocr" }, l: [{ account_id: hppId, debit: 1800000, credit: 0 }, { account_id: utangId, debit: 0, credit: 1800000, party_id: SEED_IDS.OWNER_A_SUPPLIER_1, due_date: "2026-11-15" }] },
    { h: { tx_date: "2026-10-12", description: "Biaya promosi media sosial dan endorse lokal", source: "manual" }, l: [{ account_id: promoId, debit: 250000, credit: 0 }, { account_id: kasId, debit: 0, credit: 250000 }] },
    { h: { tx_date: "2026-10-13", description: "Penyediaan coffee booth training PT Maju Bersama", source: "text" }, l: [{ account_id: piutangId, debit: 1800000, credit: 0, party_id: SEED_IDS.OWNER_A_CUSTOMER_1, due_date: "2026-10-28" }, { account_id: revId, debit: 0, credit: 1800000 }] },
    { h: { tx_date: "2026-10-14", description: "Pelunasan tagihan susu kental manis UD Susu Segar Jaya", source: "manual" }, l: [{ account_id: utangId, debit: 750000, credit: 0 }, { account_id: kasId, debit: 0, credit: 750000 }] },
    { h: { tx_date: "2026-10-15", description: "Pembayaran sewa tempat usaha bulan Oktober", source: "manual" }, l: [{ account_id: sewaId, debit: 2000000, credit: 0 }, { account_id: bankId, debit: 0, credit: 2000000 }] },
    { h: { tx_date: "2026-10-15", description: "Pembayaran gaji barista dan staf warkop", source: "manual" }, l: [{ account_id: gajiId, debit: 2500000, credit: 0 }, { account_id: bankId, debit: 0, credit: 2500000 }] },
    { h: { tx_date: "2026-10-16", description: "Pendapatan harian tunai penutup periode", source: "text" }, l: [{ account_id: kasId, debit: 1450000, credit: 0 }, { account_id: revId, debit: 0, credit: 1450000 }] },
  ];

  for (const j of journalsA) {
    await tx`SELECT fn_post_journal(${SEED_IDS.OWNER_A_ID}::uuid, ${tx.json(j.h)}, ${tx.json(j.l)});`;
  }

  // Owner B Journals
  const accountsB = await tx<{ id: string; code: string }[]>`
    SELECT id, code FROM accounts WHERE owner_id = ${SEED_IDS.OWNER_B_ID};
  `;
  const accB = new Map(accountsB.map((a) => [a.code, a.id]));

  await tx`
    SELECT fn_post_journal(
      ${SEED_IDS.OWNER_B_ID}::uuid,
      ${tx.json({ tx_date: "2026-10-10", description: "Setoran modal toko kelontong", source: "manual" })},
      ${tx.json([
        { account_id: accB.get("1101")!, debit: 3000000, credit: 0 },
        { account_id: accB.get("3101")!, debit: 0, credit: 3000000 },
      ])}
    );
  `;
  await tx`
    SELECT fn_post_journal(
      ${SEED_IDS.OWNER_B_ID}::uuid,
      ${tx.json({ tx_date: "2026-10-11", description: "Penjualan sembako beras dan minyak", source: "text" })},
      ${tx.json([
        { account_id: accB.get("1101")!, debit: 450000, credit: 0 },
        { account_id: accB.get("4101")!, debit: 0, credit: 450000 },
      ])}
    );
  `;
}

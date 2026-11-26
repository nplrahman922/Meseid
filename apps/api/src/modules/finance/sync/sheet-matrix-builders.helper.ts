import type { Tx } from "../../../db/client";

const MONTH_LABELS_ID = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/**
 * Menyusun data tab `Matriks_Mingguan`, `Pendapatan_Bulanan`, dan `Tahunan_12_Bulan`
 * pada Template 03 (`Laporan Keuangan`) dari PostgreSQL.
 */
export async function buildSheet03MatrixTabs(
  tx: Tx,
  ownerId: string,
  fiscalYear: number
): Promise<{
  matriksMingguan: any[][];
  pendapatanBulanan: any[][];
  tahunan12Bulan: any[][];
}> {
  const fromDate = `${fiscalYear}-01-01`;
  const toDate = `${fiscalYear}-12-31`;

  // 1. Matriks Mingguan (Senin-Minggu pekan berjalan per akun aktif)
  const weeklyRows = await tx<any[]>`
    SELECT a.code AS account_code, a.name AS account_name,
           EXTRACT(ISODOW FROM ju.tx_date)::int AS dow,
           SUM(
             CASE
               WHEN a.normal_balance = 'debit' THEN (jb.debit - jb.credit)
               ELSE (jb.credit - jb.debit)
             END
           )::float8 AS net_amt
    FROM jurnal_baris jb
    JOIN jurnal_umum ju ON ju.id = jb.journal_id
    JOIN accounts a ON a.id = jb.account_id
    WHERE ju.owner_id = ${ownerId}::uuid
      AND ju.tx_date >= date_trunc('week', current_date)::date
      AND ju.tx_date < (date_trunc('week', current_date) + interval '7 days')::date
    GROUP BY a.code, a.name, EXTRACT(ISODOW FROM ju.tx_date)::int
    ORDER BY a.code ASC;
  `;

  const weeklyMap = new Map<string, { code: string; name: string; days: number[] }>();
  for (const w of weeklyRows) {
    let entry = weeklyMap.get(w.account_code);
    if (!entry) {
      entry = { code: w.account_code, name: w.account_name, days: [0, 0, 0, 0, 0, 0, 0] };
      weeklyMap.set(w.account_code, entry);
    }
    const idx = Math.max(0, Math.min(6, Number(w.dow) - 1));
    entry.days[idx] += Number(w.net_amt || 0);
  }
  const matriksMingguan = Array.from(weeklyMap.values()).map((e, i) => {
    const r = 6 + i;
    return [e.code, e.name, ...e.days, `=SUM(C${r}:I${r})`];
  });

  // 2. Pendapatan Bulanan (agregasi per Bulan + Kode Akun Pendapatan)
  const revRaw = await tx<any[]>`
    SELECT EXTRACT(MONTH FROM tx_date)::int AS month_no,
           account_code, account_name,
           COUNT(*)::int AS tx_count,
           SUM(revenue_amount)::float8 AS total_rev
    FROM fn_monthly_revenue_breakdown(${ownerId}::uuid, ${fromDate}::date, ${toDate}::date)
    GROUP BY EXTRACT(MONTH FROM tx_date)::int, account_code, account_name
    HAVING SUM(revenue_amount) <> 0
    ORDER BY month_no ASC, account_code ASC;
  `;
  const pendapatanBulanan = revRaw.map((r) => [
    MONTH_LABELS_ID[Number(r.month_no) - 1] || `Bulan ${r.month_no}`,
    r.account_code,
    r.account_name,
    r.tx_count,
    r.total_rev,
  ]);

  // 3. Tahunan 12 Bulan (Jan-Des per akun pada tahun buku)
  const annualRows = await tx<any[]>`
    SELECT a.code AS account_code, a.name AS account_name,
           EXTRACT(MONTH FROM ju.tx_date)::int AS m_no,
           SUM(
             CASE
               WHEN a.normal_balance = 'debit' THEN (jb.debit - jb.credit)
               ELSE (jb.credit - jb.debit)
             END
           )::float8 AS net_amt
    FROM jurnal_baris jb
    JOIN jurnal_umum ju ON ju.id = jb.journal_id
    JOIN accounts a ON a.id = jb.account_id
    WHERE ju.owner_id = ${ownerId}::uuid
      AND EXTRACT(YEAR FROM ju.tx_date) = ${fiscalYear}
    GROUP BY a.code, a.name, EXTRACT(MONTH FROM ju.tx_date)::int
    ORDER BY a.code ASC;
  `;
  const annualMap = new Map<string, { code: string; name: string; months: number[] }>();
  for (const a of annualRows) {
    let entry = annualMap.get(a.account_code);
    if (!entry) {
      entry = { code: a.account_code, name: a.account_name, months: Array(12).fill(0) };
      annualMap.set(a.account_code, entry);
    }
    const idx = Math.max(0, Math.min(11, Number(a.m_no) - 1));
    entry.months[idx] += Number(a.net_amt || 0);
  }
  const tahunan12Bulan = Array.from(annualMap.values()).map((e, i) => {
    const r = 6 + i;
    return [e.code, e.name, ...e.months, `=SUM(C${r}:N${r})`];
  });

  return { matriksMingguan, pendapatanBulanan, tahunan12Bulan };
}

/**
 * Menyusun baris tab `Utang_Piutang` (Aging Schedule Gabungan Utang & Piutang) untuk Template 02.
 */
export function buildUtangPiutangAgingRows(subs: any[]): any[][] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return subs
    .filter((s) => s.status !== "voided")
    .map((s, idx) => {
      const row = 6 + idx;
      const dueStr = String(s.due_date || "").trim();
      let bucket = "Tanpa Jatuh Tempo";
      if (s.status === "paid") {
        bucket = "Lunas";
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(dueStr)) {
        const due = new Date(`${dueStr}T00:00:00`);
        const diffDays = Math.floor((today.getTime() - due.getTime()) / 86400000);
        if (diffDays <= 0) bucket = "Belum Jatuh Tempo";
        else if (diffDays <= 30) bucket = "1-30 Hari";
        else if (diffDays <= 60) bucket = "31-60 Hari";
        else bucket = "> 60 Hari";
      }
      return [
        s.direction === "payable" ? "Utang Usaha" : "Piutang Usaha",
        s.journal_number,
        s.party_name,
        dueStr,
        Number(s.amount || 0),
        Number(s.settled_amount || 0),
        `=E${row}-F${row}`,
        bucket,
      ];
    });
}

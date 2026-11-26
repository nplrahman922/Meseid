import type { Tx } from "../../../db/client";

/**
 * Mengambil ringkasan SPT Tahunan UMKM (PP 55/2022 0,5% & threshold 500jt) dari `fn_spt_annual_summary`
 * digabungkan dengan catatan Status Setor & NTPN dari `finance_tax_payments`.
 */
export async function getTaxSummaryAction(
  tx: Tx,
  ownerId: string,
  taxYear: number = new Date().getFullYear()
) {
  const [ownerProfile] = await tx<any[]>`
    SELECT business_name, npwp, taxpayer_type
    FROM owners
    WHERE id = ${ownerId}::uuid
    LIMIT 1;
  `;

  const months = await tx<any[]>`
    SELECT
      s.month_no,
      to_char(s.month_start, 'YYYY-MM-DD') AS month_start,
      s.gross_revenue::float8 AS gross_revenue,
      s.cumulative_gross_revenue::float8 AS cumulative_gross_revenue,
      s.taxpayer_type,
      s.taxable_revenue::float8 AS taxable_revenue,
      s.tax_rate::float8 AS tax_rate,
      s.estimated_pph_final::float8 AS estimated_pph_final,
      COALESCE(
        p.payment_status,
        CASE WHEN s.taxpayer_type = 'umkm_pp55_final' AND s.cumulative_gross_revenue <= 500000000 THEN 'exempt_under_500m' ELSE 'unpaid' END
      ) AS payment_status,
      p.ntpn_code,
      p.paid_amount::float8 AS paid_amount,
      to_char(p.paid_at, 'YYYY-MM-DD') AS paid_at,
      p.notes
    FROM fn_spt_annual_summary(${ownerId}::uuid, ${taxYear}::integer) s
    LEFT JOIN finance_tax_payments p
      ON p.owner_id = ${ownerId}::uuid
     AND p.tax_year = ${taxYear}::integer
     AND p.month_no = s.month_no
    ORDER BY s.month_no ASC;
  `;

  const totalGrossRevenue = Number(
    months.reduce((sum, m) => sum + Number(m.gross_revenue), 0).toFixed(2)
  );
  const totalTaxableRevenue = Number(
    months.reduce((sum, m) => sum + Number(m.taxable_revenue), 0).toFixed(2)
  );
  const totalEstimatedPph = Number(
    months.reduce((sum, m) => sum + Number(m.estimated_pph_final), 0).toFixed(2)
  );
  const totalPaidPph = Number(
    months.reduce((sum, m) => sum + Number(m.paid_amount || 0), 0).toFixed(2)
  );

  return {
    taxYear,
    taxProfile: {
      businessName: ownerProfile?.business_name || "Usaha Saya",
      npwp: ownerProfile?.npwp || null,
      taxpayerType: ownerProfile?.taxpayer_type || "umkm_pp55_final",
    },
    totals: {
      totalGrossRevenue,
      totalTaxableRevenue,
      totalEstimatedPph,
      totalPaidPph,
    },
    months,
  };
}

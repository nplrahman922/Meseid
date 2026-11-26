import type { Tx } from "../../../db/client";
import { enqueueDriveTransactionSync } from "../sync/journal-drive-sync.worker";
import type { UpdateTaxNtpnInput } from "../keuangan.types";

/**
 * Memperbarui hanya Status Setor, kode NTPN, nominal setor, & catatan masa pajak (`Helper_SPT_Tahunan`)
 * tanpa pernah mengubah angka omzet maupun estimasi PPh yang dihitung read-only oleh `fn_spt_annual_summary`.
 */
export async function updateTaxNtpnAction(
  tx: Tx,
  ownerId: string,
  input: UpdateTaxNtpnInput
) {
  if (!Number.isInteger(input.taxYear) || input.taxYear < 2020 || input.taxYear > 2100) {
    throw new Error("Tahun pajak harus berada di antara 2020 dan 2100.");
  }
  if (!Number.isInteger(input.monthNo) || input.monthNo < 1 || input.monthNo > 12) {
    throw new Error("Bulan masa pajak harus berada di antara 1 dan 12.");
  }
  if (input.paymentStatus === "paid" && !input.ntpnCode?.trim()) {
    throw new Error("Nomor NTPN / e-Billing wajib diisi ketika status pajak ditandai sudah setor (paid).");
  }

  const [saved] = await tx<any[]>`
    INSERT INTO finance_tax_payments (
      owner_id, tax_year, month_no, payment_status, ntpn_code, paid_amount, paid_at, notes
    )
    VALUES (
      ${ownerId}::uuid,
      ${input.taxYear}::integer,
      ${input.monthNo}::integer,
      ${input.paymentStatus},
      ${input.ntpnCode?.trim() || null},
      ${input.paidAmount ?? null}::numeric,
      ${input.paidAt ?? null}::date,
      ${input.notes?.trim() || null}
    )
    ON CONFLICT (owner_id, tax_year, month_no) DO UPDATE
    SET payment_status = EXCLUDED.payment_status,
        ntpn_code = EXCLUDED.ntpn_code,
        paid_amount = COALESCE(EXCLUDED.paid_amount, finance_tax_payments.paid_amount),
        paid_at = COALESCE(EXCLUDED.paid_at, finance_tax_payments.paid_at),
        notes = COALESCE(EXCLUDED.notes, finance_tax_payments.notes),
        updated_at = now()
    RETURNING
      id::text AS id,
      tax_year,
      month_no,
      payment_status,
      ntpn_code,
      paid_amount::float8 AS paid_amount,
      to_char(paid_at, 'YYYY-MM-DD') AS paid_at,
      notes;
  `;

  const [sqlCalc] = await tx<any[]>`
    SELECT gross_revenue::float8 AS gross_revenue,
           taxable_revenue::float8 AS taxable_revenue,
           estimated_pph_final::float8 AS estimated_pph_final
    FROM fn_spt_annual_summary(${ownerId}::uuid, ${input.taxYear}::integer)
    WHERE month_no = ${input.monthNo}::integer;
  `;

  enqueueDriveTransactionSync(ownerId, `${input.taxYear}-01-01`);
  return {
    ...saved,
    gross_revenue: sqlCalc?.gross_revenue ?? 0,
    taxable_revenue: sqlCalc?.taxable_revenue ?? 0,
    estimated_pph_final: sqlCalc?.estimated_pph_final ?? 0,
  };
}

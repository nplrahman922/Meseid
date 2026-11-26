import { appSql, type Tx } from "../../../db/client";

export const ALL_FINANCE_PENDING_TYPES = [
  "finance_ocr_confirm",
  "finance_confirm_record",
  "finance_confirm_record_batch",
  "finance_confirm_settle",
  "finance_confirm_update",
  "finance_confirm_reverse",
  "finance_confirm_reverse_bulk",
  "finance_confirm_export",
  "finance_confirm_doc_action",
  "finance_confirm_tax_ntpn",
  "finance_disambiguation",
] as const;

export type FinancePendingType = (typeof ALL_FINANCE_PENDING_TYPES)[number];

/**
 * Menggantikan draf pending keuangan sebelumnya di chat yang sama agar konfirmasi "Ya"/"Batal"
 * selalu mengacu pada draf terbaru milik Owner (selaras dengan pola pending jadwal).
 */
export async function replacePendingFinanceAction(
  tx: Tx,
  params: {
    ownerId: string;
    chatId: string;
    senderId?: string;
    type: FinancePendingType;
    payload: Record<string, any>;
  }
): Promise<string> {
  const { ownerId, chatId, senderId, type, payload } = params;

  await tx`
    UPDATE pending_actions
    SET status = 'expired', updated_at = now()
    WHERE owner_id = ${ownerId}::uuid
      AND status = 'pending'
      AND type = ANY(${appSql.array([...ALL_FINANCE_PENDING_TYPES])}::text[])
      AND payload->>'chatId' = ${chatId};
  `;

  const storedPayload = {
    ...payload,
    chatId,
    senderId: senderId || payload.senderId || "",
  };

  const [row] = await tx<{ id: string }[]>`
    INSERT INTO pending_actions (owner_id, type, payload, status)
    VALUES (${ownerId}::uuid, ${type}, ${appSql.json(storedPayload as any)}, 'pending')
    RETURNING id::text AS id;
  `;

  return row.id;
}

/**
 * Memastikan pending action terbaru pada ruang chat tersebut memang milik domain keuangan
 * (bukan create_schedule/delete_schedule yang lebih baru).
 */
export async function isLatestPendingFinanceInChat(
  tx: Tx,
  ownerId: string,
  chatId: string
): Promise<boolean> {
  const [latest] = await tx<{ type: string }[]>`
    SELECT type
    FROM pending_actions
    WHERE owner_id = ${ownerId}::uuid
      AND status = 'pending'
      AND expires_at > now()
      AND (
        payload->>'chatId' = ${chatId}
        OR payload->>'origin_chat_id' = ${chatId}
      )
    ORDER BY created_at DESC
    LIMIT 1;
  `;

  if (!latest) return false;
  return (ALL_FINANCE_PENDING_TYPES as readonly string[]).includes(latest.type);
}

/**
 * Meringkas isi draf pending menjadi satu baris konteks agar LLM dapat memahami konfirmasi lisan secara alami.
 */
export function describePendingFinanceDraft(pendingRow: { type: string; payload: any }): string {
  const p = typeof pendingRow.payload === "string" ? JSON.parse(pendingRow.payload) : pendingRow.payload || {};
  switch (pendingRow.type) {
    case "finance_confirm_reverse":
      return `Pembatalan jurnal ${p.refCode || p.journalId || ""} (${p.description || "transaksi"} — Rp ${Math.round(Number(p.amount || 0))})`;
    case "finance_confirm_reverse_bulk":
      return `Reset massal ${Array.isArray(p.journalIds) ? p.journalIds.length : 0} jurnal aktif`;
    case "finance_confirm_record_batch":
      return `Pencatatan ${Array.isArray(p.items) ? p.items.length : 0} transaksi/aset batch`;
    case "finance_confirm_record":
    case "finance_ocr_confirm":
      return `Pencatatan transaksi "${p.journalInput?.description || ""}"`;
    case "finance_confirm_update":
      return `Perubahan entri ${p.refCode || p.targetId || ""}`;
    case "finance_confirm_settle":
      return `Pelunasan ${p.refCode || ""} sebesar Rp ${Math.round(Number(p.settleInput?.amount || 0))}`;
    case "finance_confirm_export":
      return `Ekspor laporan ${String(p.exportInput?.format || "pdf").toUpperCase()} (${p.exportInput?.periodStart} s.d. ${p.exportInput?.periodEnd})`;
    case "finance_confirm_doc_action":
      return `Dokumen bisnis (${p.op || "create"}): ${p.summaryLabel || p.templateKey || ""}`;
    case "finance_confirm_tax_ntpn":
      return `Pembaruan pajak PP 55 Masa ${p.taxInput?.monthNo}/${p.taxInput?.taxYear}`;
    case "finance_disambiguation":
      return `Pilihan nomor untuk ${p.operation || "transaksi"}`;
    default:
      return pendingRow.type;
  }
}

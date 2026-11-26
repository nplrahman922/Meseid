import type { Tx } from "../../../db/client";
import type { JournalLineInput } from "../keuangan.types";

export interface ResolvedSqlJournalLine {
  account_id: string;
  debit: number;
  credit: number;
  memo: string | null;
  party_id: string | null;
  due_date: string | null;
}

/**
 * Memvalidasi keseimbangan Debit == Kredit & resolusi accountCode / partyName milik Owner secara deterministik.
 */
export async function resolveAndValidateJournalLines(
  tx: Tx,
  ownerId: string,
  lines: JournalLineInput[]
): Promise<{ sqlLines: ResolvedSqlJournalLine[]; totalAmount: number }> {
  if (!Array.isArray(lines) || lines.length < 2) {
    throw new Error("Jurnal wajib memiliki minimal 2 baris (Debit dan Kredit).");
  }

  let totalDebit = 0;
  let totalCredit = 0;
  const sqlLines: ResolvedSqlJournalLine[] = [];

  for (const raw of lines) {
    const debit = Number(raw.debit || 0);
    const credit = Number(raw.credit || 0);
    if (debit < 0 || credit < 0) {
      throw new Error("Nilai debit maupun kredit tidak boleh negatif.");
    }
    const validSide = (debit > 0 && credit === 0) || (credit > 0 && debit === 0);
    if (!validSide) {
      throw new Error("Setiap baris jurnal hanya boleh mengisi Debit atau Kredit > 0.");
    }

    let accountId = raw.accountId?.trim() || null;
    if (!accountId && raw.accountCode?.trim()) {
      const [acc] = await tx<{ id: string }[]>`
        SELECT id::text AS id FROM accounts
        WHERE owner_id = ${ownerId}::uuid AND code = ${raw.accountCode.trim()} AND active = true
        LIMIT 1;
      `;
      accountId = acc?.id ?? null;
    }
    if (!accountId) {
      throw new Error(`Akun '${raw.accountCode || raw.accountId || ""}' tidak ditemukan atau nonaktif.`);
    }

    let partyId = raw.partyId?.trim() || null;
    if (!partyId && raw.partyName?.trim()) {
      const pType = raw.partyType === "customer" ? "customer" : "supplier";
      const [existingParty] = await tx<{ id: string }[]>`
        SELECT id::text AS id FROM parties
        WHERE owner_id = ${ownerId}::uuid
          AND type = ${pType}
          AND lower(name) = lower(${raw.partyName.trim()})
        LIMIT 1;
      `;
      if (existingParty) {
        partyId = existingParty.id;
      } else {
        const [createdParty] = await tx<{ id: string }[]>`
          INSERT INTO parties (owner_id, type, name)
          VALUES (${ownerId}::uuid, ${pType}, ${raw.partyName.trim()})
          RETURNING id::text AS id;
        `;
        partyId = createdParty.id;
      }
    }

    totalDebit += debit;
    totalCredit += credit;
    sqlLines.push({
      account_id: accountId,
      debit: Number(debit.toFixed(2)),
      credit: Number(credit.toFixed(2)),
      memo: raw.memo?.trim() || null,
      party_id: partyId,
      due_date: raw.dueDate?.trim() || null,
    });
  }

  if (Math.abs(totalDebit - totalCredit) >= 0.005 || totalDebit <= 0) {
    throw new Error(
      `Jurnal tidak seimbang: Total Debit (${totalDebit.toFixed(2)}) != Total Kredit (${totalCredit.toFixed(2)}).`
    );
  }

  return { sqlLines, totalAmount: Number(totalDebit.toFixed(2)) };
}

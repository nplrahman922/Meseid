import type { Tx } from "../../../db/client";

export interface ListAccountsFilter {
  type?: "asset" | "liability" | "equity" | "revenue" | "expense";
  isCash?: boolean;
  activeOnly?: boolean;
  q?: string;
}

export interface FinanceAccountRecord {
  id: string;
  code: string;
  name: string;
  type: string;
  normal_balance: string;
  is_cash: boolean;
  active: boolean;
}

/**
 * Mengambil Bagan Akun (Chart of Accounts SAK EMKM) milik Owner terfilter RLS.
 */
export async function listAccountsAction(
  tx: Tx,
  ownerId: string,
  filter: ListAccountsFilter = {}
): Promise<FinanceAccountRecord[]> {
  const activeOnly = filter.activeOnly ?? true;
  const searchPattern = filter.q?.trim() ? `%${filter.q.trim()}%` : null;

  return await tx<FinanceAccountRecord[]>`
    SELECT id::text AS id, code, name, type, normal_balance, is_cash, active
    FROM accounts
    WHERE owner_id = ${ownerId}::uuid
      AND (${!activeOnly} OR active = true)
      AND (${filter.type ?? null}::text IS NULL OR type = ${filter.type ?? null})
      AND (${filter.isCash ?? null}::boolean IS NULL OR is_cash = ${filter.isCash ?? null})
      AND (
        ${searchPattern}::text IS NULL
        OR code ILIKE ${searchPattern}
        OR name ILIKE ${searchPattern}
      )
    ORDER BY code ASC;
  `;
}

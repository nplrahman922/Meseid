import type { Tx } from "../../../db/client";

function inferTargetAccountType(code: string, side: "debit" | "credit"): string {
  if (code.startsWith("6") || code.startsWith("5")) return "expense";
  if (code.startsWith("4")) return "revenue";
  if (code.startsWith("2")) return "liability";
  if (code.startsWith("3")) return "equity";
  if (code.startsWith("1")) return "asset";
  return side === "debit" ? "expense" : "asset";
}

/**
 * Resolves a requested COA account code for the tenant, falling back deterministically
 * to the closest active COA account in the same class across business_type templates.
 */
export async function resolveMcpAccountCode(
  tx: Tx,
  ownerId: string,
  requestedCode: string,
  side: "debit" | "credit"
): Promise<string> {
  const code = String(requestedCode || "").trim();
  const [exact] = await tx<{ code: string }[]>`
    SELECT code FROM accounts
    WHERE owner_id = ${ownerId}::uuid AND code = ${code} AND active = true
    LIMIT 1;
  `;
  if (exact) return exact.code;

  const targetType = inferTargetAccountType(code, side);
  const preferNonCashAsset = code.startsWith("12") || code === "1104";
  const preferredCode = code.startsWith("6")
    ? "6102"
    : code.startsWith("5")
      ? "5101"
      : code.startsWith("4")
        ? "4101"
        : code.startsWith("2")
          ? "2101"
          : code.startsWith("3")
            ? "3101"
            : preferNonCashAsset
              ? code === "1201"
                ? "1201"
                : "1104"
              : "1101";

  const fallbacks = await tx<{ code: string }[]>`
    SELECT code FROM accounts
    WHERE owner_id = ${ownerId}::uuid
      AND type = ${targetType}
      AND active = true
      AND (${preferNonCashAsset} = false OR (is_cash = false AND code NOT LIKE '129%'))
    ORDER BY
      CASE WHEN code = ${preferredCode} THEN 0 ELSE 1 END,
      CASE WHEN code IN ('6102', '5101', '4101', '1101', '2101', '3101') THEN 0 ELSE 1 END,
      code ASC
    LIMIT 1;
  `;
  if (fallbacks[0]?.code) return fallbacks[0].code;

  const [anySameType] = await tx<{ code: string }[]>`
    SELECT code FROM accounts
    WHERE owner_id = ${ownerId}::uuid
      AND type = ${targetType}
      AND active = true
    ORDER BY
      CASE WHEN code IN ('6102', '5101', '4101', '1101', '2101', '3101') THEN 0 ELSE 1 END,
      code ASC
    LIMIT 1;
  `;
  return anySameType?.code || code;
}

/** Lazily imports and invokes fixed-asset creation for capital expenditure entries. */
export async function createAssetActionHelper(
  tx: Tx,
  ownerId: string,
  args: any,
  purchaseJournalId: string,
  amount: number
) {
  const { createAssetAction } = await import("../actions/create-asset.action");
  return createAssetAction(tx, ownerId, {
    assetName: String(args.assetName || args.description),
    acquisitionDate: args.acquisitionDate ?? args.txDate,
    acquisitionCost: amount,
    residualValue: Number(args.residualValue ?? 0),
    usefulLifeMonths: Number(args.usefulLifeMonths ?? 48),
    purchaseJournalId,
  });
}

import type { Tx } from "../../../db/client";
import { hasCalendarScopeList } from "../../auth/actions/verify-calendar-scope.helper";
import { hasDriveFileScopeList } from "../../auth/actions/verify-drive-scope.helper";
import { getOwnerSubscriptionTierAction } from "../../owner/personalisasi/presets/actions/get-owner-subscription-tier.action";
import type { FinanceSheetBindingRecord, WorkspaceStatusPayload } from "../dokumen.types";

/**
 * Mengambil status OAuth Google Drive/Calendar serta binding template pembukuan `01`-`05` milik Owner.
 * Pembukuan & ekspor lokal PostgreSQL tetap siap (`localBackupReady: true`) walau Drive belum terhubung.
 */
export async function getWorkspaceStatusAction(
  tx: Tx,
  ownerId: string,
  fiscalYear: number = new Date().getFullYear()
): Promise<WorkspaceStatusPayload> {
  const [ownerRow] = await tx<{ business_name: string; account_email: string | null }[]>`
    SELECT o.business_name, u.email::text AS account_email
    FROM owners o
    LEFT JOIN users u ON u.id = o.user_id
    WHERE o.id = ${ownerId}::uuid
    LIMIT 1;
  `;

  const [conn] = await tx<{
    status: string;
    scopes: string[];
    has_token: boolean;
  }[]>`
    SELECT
      status,
      scopes,
      (refresh_token_enc IS NOT NULL OR access_token_enc IS NOT NULL) AS has_token
    FROM google_connections
    WHERE owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  const scopes = Array.isArray(conn?.scopes) ? conn.scopes : [];
  const googleConnected = conn?.status === "connected" && Boolean(conn?.has_token);
  const hasDriveScope = googleConnected && hasDriveFileScopeList(scopes);
  const hasCalendarScope = googleConnected && hasCalendarScopeList(scopes);

  const [binding] = await tx<FinanceSheetBindingRecord[]>`
    SELECT id, owner_id, fiscal_year, drive_root_folder_id,
           sheet_01_id, sheet_02_id, sheet_03_id, sheet_04_id, export_folder_id,
           binding_status, last_error, last_synced_at
    FROM finance_sheet_bindings
    WHERE owner_id = ${ownerId}::uuid
      AND fiscal_year = ${fiscalYear}
    LIMIT 1;
  `;

  const sub = await getOwnerSubscriptionTierAction(tx, ownerId);

  return {
    fiscalYear,
    businessName: ownerRow?.business_name || "Usaha Saya",
    isPro: sub.is_pro,
    googleConnected,
    hasDriveScope,
    hasCalendarScope,
    accountEmail: ownerRow?.account_email ?? null,
    binding: binding ?? null,
    localBackupReady: true,
  };
}

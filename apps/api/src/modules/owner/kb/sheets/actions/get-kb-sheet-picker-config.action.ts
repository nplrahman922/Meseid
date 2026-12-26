import type { Tx } from "../../../../../db/client";
import { env } from "../../../../../config/env";
import { resolveOwnerWorkspaceAuth } from "../../../../../adapters/google-workspace";
import type { KbSheetPickerConfigResult } from "../kb-sheet.types";

export interface GetKbSheetPickerConfigDeps {
  resolveAuth?: typeof resolveOwnerWorkspaceAuth;
  pickerApiKey?: string;
  googleAppId?: string;
  googleClientId?: string;
}

function deriveGoogleAppIdFromClientId(clientId: string): string {
  const match = (clientId || "").trim().match(/^(\d{6,20})-/);
  return match ? match[1]! : "";
}

/**
 * Menyiapkan konfigurasi & access token sementara untuk Google Picker SDK di frontend.
 * Fail-closed: jika Google Drive belum terhubung atau env Picker belum dikonfigurasi,
 * mengembalikan flag `pickerEnabled: false` tanpa melempar error server.
 */
export async function getKbSheetPickerConfigAction(
  tx: Tx,
  ownerId: string,
  deps: GetKbSheetPickerConfigDeps = {}
): Promise<KbSheetPickerConfigResult> {
  const resolveAuth = deps.resolveAuth ?? resolveOwnerWorkspaceAuth;
  const apiKey = (deps.pickerApiKey ?? env.GOOGLE_PICKER_API_KEY ?? "").trim();
  const appId =
    (deps.googleAppId ?? env.GOOGLE_APP_ID ?? "").trim() ||
    deriveGoogleAppIdFromClientId(deps.googleClientId ?? env.GOOGLE_CLIENT_ID ?? "");

  const auth = await resolveAuth(tx, ownerId);
  if (!auth.ok || !auth.data) {
    return {
      pickerEnabled: Boolean(apiKey && appId),
      hasDriveScope: false,
      apiKey: apiKey || null,
      appId: appId || null,
      accessToken: null,
    };
  }

  return {
    pickerEnabled: Boolean(apiKey && appId),
    hasDriveScope: true,
    apiKey: apiKey || null,
    appId: appId || null,
    accessToken: apiKey && appId ? auth.data.accessToken : null,
  };
}

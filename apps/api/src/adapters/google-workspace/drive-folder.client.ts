import { classifyWorkspaceHttpError } from "./workspace-auth.helper";
import type {
  DriveFileMetadata,
  GoogleWorkspaceApiResult,
} from "./google-workspace.types";

const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3";
const DRIVE_FOLDER_MIME = "application/vnd.google-apps.folder";

function escapeDriveQueryLiteral(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

/**
 * Mengambil metadata file/folder Google Drive dan mendeteksi bila hilang atau berada di Trash.
 */
export async function getDriveFileMetadata(
  accessToken: string,
  fileId: string
): Promise<GoogleWorkspaceApiResult<DriveFileMetadata>> {
  const url = `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,trashed,parents,webViewLink&supportsAllDrives=true`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    const code = classifyWorkspaceHttpError(res.status, errText);
    return { ok: false, errorCode: code, errorMessage: errText, statusCode: res.status };
  }

  const meta = (await res.json()) as DriveFileMetadata;
  if (meta.trashed) {
    return {
      ok: false,
      errorCode: "NOT_FOUND_OR_TRASHED",
      errorMessage: `File/folder '${meta.name}' (${meta.id}) berada di Trash Google Drive.`,
      data: meta,
    };
  }

  return { ok: true, data: meta };
}

/**
 * Memastikan folder bernama `folderName` tersedia (di bawah `parentId` bila diset) secara idempoten.
 * Dalam scope `drive.file`, pencarian hanya melihat folder yang pernah dibuat oleh Meseid.
 */
export async function ensureDriveFolder(
  accessToken: string,
  folderName: string,
  parentId?: string | null
): Promise<GoogleWorkspaceApiResult<DriveFileMetadata>> {
  const escaped = escapeDriveQueryLiteral(folderName.trim());
  const parentClause = parentId
    ? ` and '${escapeDriveQueryLiteral(parentId)}' in parents`
    : " and 'root' in parents";
  const q = `name = '${escaped}' and mimeType = '${DRIVE_FOLDER_MIME}' and trashed = false${parentClause}`;

  const searchUrl = `${DRIVE_API_BASE}/files?q=${encodeURIComponent(q)}&fields=files(id,name,mimeType,trashed,parents,webViewLink)&pageSize=1`;
  const searchRes = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!searchRes.ok) {
    const errText = await searchRes.text();
    return {
      ok: false,
      errorCode: classifyWorkspaceHttpError(searchRes.status, errText),
      errorMessage: errText,
      statusCode: searchRes.status,
    };
  }

  const listJson = (await searchRes.json()) as { files?: DriveFileMetadata[] };
  if (listJson.files && listJson.files.length > 0) {
    return { ok: true, data: listJson.files[0] };
  }

  const body: Record<string, any> = {
    name: folderName.trim(),
    mimeType: DRIVE_FOLDER_MIME,
  };
  if (parentId) {
    body.parents = [parentId];
  }

  const createRes = await fetch(
    `${DRIVE_API_BASE}/files?fields=id,name,mimeType,trashed,parents,webViewLink`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    }
  );

  if (!createRes.ok) {
    const errText = await createRes.text();
    return {
      ok: false,
      errorCode: classifyWorkspaceHttpError(createRes.status, errText),
      errorMessage: errText,
      statusCode: createRes.status,
    };
  }

  return { ok: true, data: (await createRes.json()) as DriveFileMetadata };
}

/**
 * Memindahkan file (mis. Spreadsheet baru hasil Sheets API) ke subfolder tujuan di Google Drive.
 */
export async function moveDriveFileToFolder(
  accessToken: string,
  fileId: string,
  targetFolderId: string
): Promise<GoogleWorkspaceApiResult<DriveFileMetadata>> {
  const metaRes = await getDriveFileMetadata(accessToken, fileId);
  if (!metaRes.ok || !metaRes.data) return metaRes;

  const previousParents = (metaRes.data.parents || []).join(",");
  const qs = new URLSearchParams({
    addParents: targetFolderId,
    fields: "id,name,mimeType,trashed,parents,webViewLink",
  });
  if (previousParents) {
    qs.set("removeParents", previousParents);
  }

  const res = await fetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?${qs.toString()}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    return {
      ok: false,
      errorCode: classifyWorkspaceHttpError(res.status, errText),
      errorMessage: errText,
      statusCode: res.status,
    };
  }

  return { ok: true, data: (await res.json()) as DriveFileMetadata };
}

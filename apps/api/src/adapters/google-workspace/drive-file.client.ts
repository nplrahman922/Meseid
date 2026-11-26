import { classifyWorkspaceHttpError } from "./workspace-auth.helper";
import type { DriveFileMetadata, GoogleWorkspaceApiResult } from "./google-workspace.types";

const DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3/files";

/**
 * Mengunggah file biner (PDF / XLSX / DOCX) ke folder Google Drive milik Owner dengan scope `drive.file`.
 */
export async function uploadDriveBinaryFile(
  accessToken: string,
  params: {
    name: string;
    mimeType: string;
    parentFolderId: string;
    content: Uint8Array | Buffer;
  }
): Promise<GoogleWorkspaceApiResult<DriveFileMetadata>> {
  const boundary = `meseid_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const metadataPart = JSON.stringify({
    name: params.name,
    parents: [params.parentFolderId],
    mimeType: params.mimeType,
  });

  const head = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadataPart}\r\n` +
      `--${boundary}\r\nContent-Type: ${params.mimeType}\r\n\r\n`,
    "utf8"
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`, "utf8");
  const bodyBuffer = Buffer.concat([head, Buffer.from(params.content), tail]);

  const res = await fetch(
    `${DRIVE_UPLOAD_BASE}?uploadType=multipart&fields=id,name,mimeType,trashed,parents,webViewLink`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: bodyBuffer,
    }
  );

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

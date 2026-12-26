import type { Tx } from "../../../../../db/client";
import {
  batchUpdateSheetValues,
  ensureDriveFolder,
  moveDriveFileToFolder,
  resolveOwnerWorkspaceAuth,
  toUserFriendlyWorkspaceError,
} from "../../../../../adapters/google-workspace";
import type { CreateDriveKbSheetInput, CreateDriveKbSheetResult } from "../kb-sheet.types";

const SHEETS_API_BASE = "https://sheets.googleapis.com/v4/spreadsheets";

export interface CreateDriveKbSheetDeps {
  resolveAuth?: typeof resolveOwnerWorkspaceAuth;
  ensureFolder?: typeof ensureDriveFolder;
  moveFile?: typeof moveDriveFileToFolder;
  writeValues?: typeof batchUpdateSheetValues;
  fetchFn?: typeof fetch;
}

/**
 * Membuat Google Spreadsheet baru di folder `Drive Saya / Meseid / <Nama Usaha>` (scope `drive.file`),
 * opsional langsung mengisi header & baris awal (mis. dari file CSV yang diunggah Owner).
 * Seluruh panggilan HTTP Google dijalankan di luar transaksi PostgreSQL.
 */
export async function createDriveKbSheetAction(
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>,
  ownerId: string,
  input: CreateDriveKbSheetInput,
  deps: CreateDriveKbSheetDeps = {}
): Promise<CreateDriveKbSheetResult> {
  const title = (input.title || "").trim();
  if (!title) {
    throw new Error("Judul Spreadsheet baru wajib diisi.");
  }
  const sheetName = (input.sheetName || "Data Utama").trim().slice(0, 80) || "Data Utama";

  const resolveAuth = deps.resolveAuth ?? resolveOwnerWorkspaceAuth;
  const { auth, businessName } = await runOwnerTx(async (tx) => {
    const [ownerRow] = await tx<{ business_name: string }[]>`
      SELECT business_name FROM owners WHERE id = ${ownerId}::uuid LIMIT 1;
    `;
    const authRes = await resolveAuth(tx, ownerId);
    return {
      auth: authRes,
      businessName: ownerRow?.business_name?.trim() || "Usaha Saya",
    };
  });

  if (!auth.ok || !auth.data) {
    throw new Error(
      auth.errorMessage ||
        "Izin Google Drive belum aktif. Silakan hubungkan Google Drive terlebih dahulu."
    );
  }
  const accessToken = auth.data.accessToken;
  const ensureFolder = deps.ensureFolder ?? ensureDriveFolder;
  const moveFile = deps.moveFile ?? moveDriveFileToFolder;
  const writeValues = deps.writeValues ?? batchUpdateSheetValues;
  const fetcher = deps.fetchFn ?? fetch;

  // 1. Pastikan folder Meseid / <Nama Usaha> / Knowledge Base tersedia
  const meseidFolder = await ensureFolder(accessToken, "Meseid", null);
  const tenantFolder =
    meseidFolder.ok && meseidFolder.data
      ? await ensureFolder(accessToken, businessName, meseidFolder.data.id)
      : null;
  const kbFolder =
    tenantFolder?.ok && tenantFolder.data
      ? await ensureFolder(accessToken, "Knowledge Base", tenantFolder.data.id)
      : null;

  // 2. Buat Google Spreadsheet baru
  const createRes = await fetcher(SHEETS_API_BASE, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      properties: { title, timeZone: "Asia/Jakarta" },
      sheets: [
        {
          properties: {
            sheetId: 0,
            title: sheetName,
            gridProperties: { frozenRowCount: 1, rowCount: 1000, columnCount: 26 },
          },
        },
      ],
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(
      toUserFriendlyWorkspaceError(errText, "Gagal membuat Google Spreadsheet baru di Drive Anda.")
    );
  }

  const createdJson = (await createRes.json()) as {
    spreadsheetId?: string;
    spreadsheetUrl?: string;
  };
  const spreadsheetId = createdJson.spreadsheetId;
  if (!spreadsheetId) {
    throw new Error("Google Sheets API tidak mengembalikan ID Spreadsheet baru.");
  }

  // 3. Pindahkan file ke folder Knowledge Base (best-effort)
  if (kbFolder?.ok && kbFolder.data?.id) {
    await moveFile(accessToken, spreadsheetId, kbFolder.data.id).catch(() => {});
  }

  // 4. Isi header + baris awal jika disediakan (mis. dari impor CSV)
  const matrix: Array<Array<string | number | boolean | null>> = [];
  if (Array.isArray(input.headers) && input.headers.length > 0) {
    matrix.push(input.headers.map((h) => String(h ?? "").trim()));
  } else {
    matrix.push(["Nama_Item", "Kategori", "Harga", "Status_Ketersediaan", "Catatan"]);
  }

  if (Array.isArray(input.initialRows) && input.initialRows.length > 0) {
    for (const row of input.initialRows.slice(0, 1000)) {
      if (Array.isArray(row)) {
        matrix.push(row.map((cell) => String(cell ?? "")));
      }
    }
  }

  const escapedTab = `'${sheetName.replace(/'/g, "''")}'`;
  await writeValues(accessToken, spreadsheetId, [
    { range: `${escapedTab}!A1`, values: matrix },
  ]);

  return {
    spreadsheetId,
    title,
    webViewLink:
      createdJson.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheetName,
  };
}

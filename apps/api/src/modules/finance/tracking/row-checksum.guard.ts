import crypto from "node:crypto";

/**
 * Menghitung SHA-256 checksum deterministik dari kolom input suatu baris agar
 * perubahan manual oleh Owner di Google Sheets terdeteksi sebelum penimpaan.
 */
export function computeFinanceRowChecksum(
  values: Array<string | number | boolean | null | undefined>
): string {
  const normalized = values.map((v) => {
    if (v === null || v === undefined) return "";
    if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
    const trimmed = String(v).trim();
    const numericCandidate = trimmed.replace(/[Rp.,\s]/g, "");
    if (/^-?\d+$/.test(trimmed)) return String(Number(trimmed));
    return trimmed;
  });
  return crypto.createHash("sha256").update(JSON.stringify(normalized)).digest("hex");
}

export interface RowChecksumVerificationResult {
  matched: boolean;
  expectedChecksum: string;
  actualChecksum: string;
  snapshotValues: string[];
}

/**
 * Membandingkan `row_checksum` terakhir yang tersimpan di DB dengan nilai sel aktual pada Google Sheets.
 */
export function verifyRowChecksumMatch(
  expectedChecksum: string | null | undefined,
  actualRowCells: string[],
  inputColumnIndices: number[]
): RowChecksumVerificationResult {
  const snapshotValues = inputColumnIndices.map((idx) => actualRowCells[idx] ?? "");
  const actualChecksum = computeFinanceRowChecksum(snapshotValues);
  if (!expectedChecksum) {
    return {
      matched: true,
      expectedChecksum: actualChecksum,
      actualChecksum,
      snapshotValues,
    };
  }
  return {
    matched: expectedChecksum === actualChecksum,
    expectedChecksum,
    actualChecksum,
    snapshotValues,
  };
}

import type { Tx } from "../../../db/client";
import { searchJournalsAction } from "../actions/search-journals.action";

const STOP_WORDS = new Set([
  "transaksi", "jurnal", "catatan", "tadi", "yang", "itu", "ini", "barusan", "kemarin",
  "edit", "ubah", "diubah", "revisi", "koreksi", "perbaiki", "ganti", "sesuaikan",
  "hapus", "batal", "batalkan", "nominal", "harga", "jumlah", "total", "buah", "pcs",
  "jadi", "menjadi", "sebesar", "dong", "tolong", "coba", "bisa", "aja", "kok",
]);

/**
 * Mencari kandidat jurnal aktif (non-reversal & belum dibalik) secara toleran terhadap
 * parafrase chat / Voice Note (mis. "beli buku tujuh buah" -> cocok dengan "Beli buku (7 pcs @ Rp 2.000)").
 */
export async function findActiveJournalCandidates(
  tx: Tx,
  ownerId: string,
  rawQuery?: string
): Promise<any[]> {
  const q = String(rawQuery || "").trim();
  if (q) {
    const exactSearch = await searchJournalsAction(tx, ownerId, { q, kind: "normal", limit: 10 });
    const exactActive = exactSearch.items.filter((j: any) => !j.is_reversed);
    if (exactActive.length > 0) return exactActive;
  }

  const recentRes = await searchJournalsAction(tx, ownerId, { kind: "normal", limit: 15 });
  const recentActive = recentRes.items.filter((j: any) => !j.is_reversed);
  if (recentActive.length === 0) return [];

  const tokens = q
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));

  if (tokens.length === 0) {
    return recentActive.slice(0, 5);
  }

  const scored = recentActive
    .map((j: any) => {
      const hay = `${j.journal_number || ""} ${j.description || ""}`.toLowerCase();
      const hits = tokens.reduce((acc, tok) => (hay.includes(tok) ? acc + 1 : acc), 0);
      return { j, hits };
    })
    .filter((row) => row.hits > 0)
    .sort((a, b) => b.hits - a.hits);

  if (scored.length > 0) {
    const topHits = scored[0]!.hits;
    return scored.filter((s) => s.hits === topHits).map((s) => s.j);
  }

  return [];
}

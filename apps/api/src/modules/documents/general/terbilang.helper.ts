const SATUAN = [
  "",
  "Satu",
  "Dua",
  "Tiga",
  "Empat",
  "Lima",
  "Enam",
  "Tujuh",
  "Delapan",
  "Sembilan",
  "Sepuluh",
  "Sebelas",
];

function terbilangInt(n: number): string {
  if (n < 12) return SATUAN[n] || "";
  if (n < 20) return `${terbilangInt(n - 10)} Belas`;
  if (n < 100) {
    return `${terbilangInt(Math.floor(n / 10))} Puluh ${terbilangInt(n % 10)}`.trim();
  }
  if (n < 200) return `Seratus ${terbilangInt(n - 100)}`.trim();
  if (n < 1000) {
    return `${terbilangInt(Math.floor(n / 100))} Ratus ${terbilangInt(n % 100)}`.trim();
  }
  if (n < 2000) return `Seribu ${terbilangInt(n - 1000)}`.trim();
  if (n < 1_000_000) {
    return `${terbilangInt(Math.floor(n / 1000))} Ribu ${terbilangInt(n % 1000)}`.trim();
  }
  if (n < 1_000_000_000) {
    return `${terbilangInt(Math.floor(n / 1_000_000))} Juta ${terbilangInt(n % 1_000_000)}`.trim();
  }
  if (n < 1_000_000_000_000) {
    return `${terbilangInt(Math.floor(n / 1_000_000_000))} Miliar ${terbilangInt(n % 1_000_000_000)}`.trim();
  }
  return `${terbilangInt(Math.floor(n / 1_000_000_000_000))} Triliun ${terbilangInt(n % 1_000_000_000_000)}`.trim();
}

/**
 * Mengonversi nominal rupiah bulat menjadi teks Terbilang baku Bahasa Indonesia.
 */
export function toTerbilangRupiah(amount: number): string {
  const rounded = Math.round(Number(amount || 0));
  if (!Number.isFinite(rounded) || rounded === 0) return "Nol Rupiah";
  const prefix = rounded < 0 ? "Minus " : "";
  return `${prefix}${terbilangInt(Math.abs(rounded)).replace(/\s+/g, " ").trim()} Rupiah`;
}

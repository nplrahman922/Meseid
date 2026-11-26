import type { DisambiguationOption } from "../keuangan.types";

export interface DisambiguationCandidateInput {
  entityType: "journal" | "subledger" | "asset";
  entityId: string;
  refCode: string;
  txDate: string;
  label: string;
  amount: number;
  status: string;
}

export interface DisambiguationPayload {
  requiresSelection: boolean;
  candidateCount: number;
  options: DisambiguationOption[];
  promptText: string | null;
}

/**
 * Membentuk daftar disambiguasi bernomor ber tanggal, referensi, nominal, & status
 * agar AI maupun UI dilarang menebak ketika > 1 kandidat entitas cocok (TC-MCP-30 & TC-MCP-31).
 */
export function buildDisambiguationList(
  candidates: DisambiguationCandidateInput[]
): DisambiguationPayload {
  const options: DisambiguationOption[] = candidates.map((item, idx) => ({
    number: idx + 1,
    entityType: item.entityType,
    entityId: item.entityId,
    refCode: item.refCode,
    txDate: item.txDate,
    label: item.label,
    amount: Number(item.amount),
    status: item.status,
  }));

  if (options.length <= 1) {
    return {
      requiresSelection: false,
      candidateCount: options.length,
      options,
      promptText: null,
    };
  }

  const lines = options.map((opt) => {
    const formattedAmount = new Intl.NumberFormat("id-ID").format(opt.amount);
    return `${opt.number}. [${opt.refCode}] ${opt.txDate} — ${opt.label} (Rp ${formattedAmount}) — Status: ${opt.status}`;
  });

  return {
    requiresSelection: true,
    candidateCount: options.length,
    options,
    promptText:
      "Ditemukan lebih dari satu entri yang cocok. Pilih nomor yang dimaksud:\n" +
      lines.join("\n"),
  };
}

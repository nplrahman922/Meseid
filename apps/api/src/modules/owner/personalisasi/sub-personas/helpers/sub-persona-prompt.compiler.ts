import type { KbInheritanceMode, ParentPersona } from "../sub-persona.types";

export interface SubPersonaCompileInput {
  name: string;
  parentPersona: ParentPersona;
  description?: string | null;
  speakingStyles?: string[];
  customRules?: string[];
  kbInheritanceMode?: KbInheritanceMode;
}

/**
 * Menyusun prompt cabang sub-persona secara terstruktur dari field JSON (bukan regex).
 */
export function compileSubPersonaPrompt(input: SubPersonaCompileInput): string {
  const parts: string[] = [];
  const cleanName = input.name.trim();
  const roleLabel = input.parentPersona === "assistant" ? "Asisten Pemilik" : "Admin Toko";
  parts.push(`KONTEKS CABANG SUB-PERSONA "${cleanName}" (Induk: ${roleLabel}).`);

  if (input.description?.trim()) {
    parts.push(`Deskripsi Peran Cabang: ${input.description.trim()}.`);
  }

  const styles = (input.speakingStyles || []).map((s) => s.trim()).filter(Boolean);
  if (styles.length > 0) {
    parts.push(`Gaya Bicara: ${styles.join(", ")}.`);
  }

  const rules = (input.customRules || []).map((r) => r.trim()).filter(Boolean);
  if (rules.length > 0) {
    parts.push(`Aturan Khusus: ${rules.join("; ")}.`);
  }

  if (input.kbInheritanceMode === "custom_only") {
    parts.push(
      "Mode Mandiri: Fokus hanya pada konteks dan basis pengetahuan khusus cabang ini; jangan membawa katalog atau promosi umum toko di luar konteks cabang."
    );
  }

  return parts.join(" ").trim();
}

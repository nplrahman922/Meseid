export type GlobalLexiconCategory = "sara" | "profanity" | "spam";

export interface ModerationLexiconRecord {
  id: string;
  term: string;
  category: GlobalLexiconCategory;
  is_active: boolean;
  requires_ai_check: boolean;
  source: "seed" | "admin";
  notes: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface UpsertModerationLexiconInput {
  term: string;
  category: GlobalLexiconCategory;
  is_active?: boolean;
  requires_ai_check?: boolean;
  notes?: string;
}

export const VALID_GLOBAL_LEXICON_CATEGORIES = new Set<GlobalLexiconCategory>([
  "sara",
  "profanity",
  "spam",
]);

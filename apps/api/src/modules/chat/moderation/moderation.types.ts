import type { ModerationLexiconBundle } from "./lexicons";

export type ModerationCategory = "sara" | "profanity" | "spam" | "custom";

export interface ModerationMatch {
  isViolation: boolean;
  category?: ModerationCategory;
  matchedWord?: string;
  normalizedText?: string;
}

export interface ModerationInspectionInput {
  text: string;
  senderName?: string;
  channel?: "whatsapp" | "telegram";
  isGroup?: boolean;
  customBannedWords?: string[];
  lexicons?: ModerationLexiconBundle;
  moderationEnabled?: boolean;
}

export interface ModerationInspectionResult {
  isViolation: boolean;
  category?: ModerationCategory;
  matchedWord?: string;
  warningReply?: string;
  requiresAiVerification?: boolean;
}

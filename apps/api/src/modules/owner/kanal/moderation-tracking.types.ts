export type ModerationDecisionSource = "hard_block" | "ai_verified";

export interface ModerationSenderStrikeRecord {
  id: string;
  owner_id: string;
  channel: "whatsapp" | "telegram";
  chat_id: string;
  chat_title: string | null;
  sender_id: string;
  sender_name: string | null;
  warning_count: number;
  last_category: string | null;
  last_matched_word: string | null;
  last_violation_at: Date;
  created_at: Date;
  updated_at: Date;
}

export interface ModerationViolationLogRecord {
  id: string;
  owner_id: string;
  channel: "whatsapp" | "telegram";
  chat_id: string;
  chat_title: string | null;
  sender_id: string;
  sender_name: string | null;
  category: string;
  matched_word: string | null;
  message_text: string | null;
  decision_source: ModerationDecisionSource;
  ai_reason: string | null;
  strike_number: number;
  created_at: Date;
}

export interface ListModerationStrikesFilter {
  channel?: "whatsapp" | "telegram";
  chat_id?: string;
  min_warnings?: string;
}

export interface ListModerationLogsFilter {
  channel?: "whatsapp" | "telegram";
  chat_id?: string;
  sender_id?: string;
  category?: string;
  limit?: string;
}

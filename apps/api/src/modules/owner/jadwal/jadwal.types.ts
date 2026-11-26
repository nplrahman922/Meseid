export type ScheduleStatus = "confirmed" | "cancelled" | "tentative";
export type ScheduleSource = "chat" | "booking" | "dashboard";
export type ReminderPreferredChannel = "auto" | "whatsapp" | "telegram" | "both";
export type ReminderStatus = "pending" | "sending" | "sent" | "failed" | "cancelled";

export type CustomerBookingPreferredChannel = "auto" | "whatsapp" | "telegram" | "both";

export interface CustomerBookingConfig {
  enabled: boolean;
  notify_owner: boolean;
  notify_channel: CustomerBookingPreferredChannel;
  notify_customer_on_decision: boolean;
  custom_recipient: string | null;
}

export interface BookingSettingsPayload extends CustomerBookingConfig {
  channels: {
    whatsappConnected: boolean;
    ownerPhone: string | null;
    telegramConnected: boolean;
    telegramRecipient: string | null;
  };
}

export interface ScheduleReminderConfig {
  enabled: boolean;
  lead_minutes: number[];
  notify_on_start: boolean;
  preferred_channel: ReminderPreferredChannel;
  custom_recipient: string | null;
}

export interface ReminderSettingsPayload extends ScheduleReminderConfig {
  channels: {
    whatsappConnected: boolean;
    ownerPhone: string | null;
    telegramConnected: boolean;
    telegramRecipient: string | null;
  };
}

export interface UpdateScheduleReminderInput {
  reminder_minutes_override: number[] | null;
  notify_on_start_override?: boolean | null;
}

export interface ScheduleRecord {
  id: string;
  owner_id: string;
  google_event_id: string | null;
  title: string;
  start_at: Date | string;
  end_at: Date | string;
  status: ScheduleStatus;
  source: ScheduleSource;
  reminder_minutes_override?: number[] | null;
  notify_on_start_override?: boolean | null;
  origin_channel?: "whatsapp" | "telegram" | "web" | null;
  origin_chat_id?: string | null;
  origin_chat_type?: "group" | "private" | null;
  created_by_sender_id?: string | null;
  created_by_name?: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface CreateScheduleInput {
  title: string;
  start_at: string; // ISO 8601
  end_at: string; // ISO 8601
  source?: ScheduleSource;
  description?: string;
  reminder_minutes_override?: number[] | null;
  notify_on_start_override?: boolean | null;
  origin_channel?: "whatsapp" | "telegram" | "web" | null;
  origin_chat_id?: string | null;
  origin_chat_type?: "group" | "private" | null;
  created_by_sender_id?: string | null;
  created_by_name?: string | null;
}

export type BookingStatus = "pending" | "approved" | "rejected" | "cancelled" | "negotiating";

export interface BookingRecord {
  id: string;
  owner_id: string;
  customer_name: string;
  customer_phone: string;
  service_name: string;
  requested_start_at: Date | string;
  requested_end_at: Date | string;
  status: BookingStatus;
  schedule_id: string | null;
  notes: string | null;
  has_collision?: boolean;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface RespondBookingInput {
  bookingId: string;
  action: "approve" | "reject";
  notes?: string;
}

export interface ProposeBookingTimeInput {
  proposedStartAt: string;
  proposedEndAt: string;
  note?: string;
}

export interface GoogleCalendarStatusPayload {
  connected: boolean;
  calendarId: string;
  accountEmail?: string | null;
  timezone?: string;
  scopes: string[];
  hasCalendarScope: boolean;
  lastSyncedAt: string | null;
}

export interface GoogleCalendarSyncResult {
  syncedCount: number;
  createdCount: number;
  updatedCount: number;
  cancelledCount: number;
  conflictsSkipped: number;
  message: string;
}

export interface AvailableSlotSuggestion {
  startAt: string;
  endAt: string;
  label: string;
}

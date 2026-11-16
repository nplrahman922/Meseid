export interface GoogleCalendarDateTime {
  dateTime?: string; // ISO 8601 string
  date?: string; // YYYY-MM-DD (all-day events)
  timeZone?: string;
}

export interface GoogleCalendarEventInput {
  summary: string;
  description?: string;
  start: GoogleCalendarDateTime;
  end: GoogleCalendarDateTime;
}

export interface GoogleCalendarEvent {
  id: string;
  summary: string;
  description?: string;
  start: GoogleCalendarDateTime;
  end: GoogleCalendarDateTime;
  status?: string;
  htmlLink?: string;
}

export interface GoogleFreeBusySlot {
  start: string;
  end: string;
}

export interface GoogleCalendarListItem {
  id: string;
  summary: string;
  primary?: boolean;
  accessRole?: string;
  timeZone?: string;
}

export interface GoogleCalendarApiResult<T> {
  ok: boolean;
  data?: T;
  errorCode?: "NOT_CONNECTED" | "NO_SCOPE" | "TOKEN_INVALID" | "API_ERROR";
  errorMessage?: string;
  statusCode?: number;
}

export interface GoogleCalendarStatusInfo {
  connected: boolean;
  calendarId: string;
  accountEmail?: string | null;
  scopes: string[];
  hasCalendarScope: boolean;
  lastSyncedAt: string | null;
}

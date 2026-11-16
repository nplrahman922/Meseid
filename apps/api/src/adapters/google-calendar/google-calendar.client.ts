import { Tx } from "../../db/client";
import { createModuleLogger } from "../../logs";
import {
  classifyGoogleCalendarHttpError,
  stripStaleCalendarScopes,
} from "../../modules/auth/actions/verify-calendar-scope.helper";
import {
  resolveOwnerCalendarAuth,
  revokeOwnerGoogleConnection,
} from "./google-calendar-auth.helper";
import type {
  GoogleCalendarApiResult,
  GoogleCalendarEvent,
  GoogleCalendarEventInput,
  GoogleCalendarListItem,
  GoogleFreeBusySlot,
} from "./google-calendar.types";

const calLogger = createModuleLogger("google-calendar-client");
const CALENDAR_API_BASE = "https://www.googleapis.com/calendar/v3";

export class GoogleCalendarClient {
  private static async handleHttpFailure<T>(
    tx: Tx,
    ownerId: string,
    statusCode: number,
    errText: string,
    fallbackData?: T
  ): Promise<GoogleCalendarApiResult<T>> {
    const errorCode = classifyGoogleCalendarHttpError(statusCode, errText);
    if (errorCode === "NO_SCOPE") {
      await stripStaleCalendarScopes(ownerId, tx).catch(() => {});
    }
    return { ok: false, errorCode, errorMessage: errText, statusCode, data: fallbackData };
  }

  static async getValidAccessToken(tx: Tx, ownerId: string): Promise<string | null> {
    const auth = await resolveOwnerCalendarAuth(tx, ownerId);
    return auth.ok ? auth.data!.accessToken : null;
  }

  static async createCalendarEventDetailed(
    tx: Tx,
    ownerId: string,
    event: GoogleCalendarEventInput
  ): Promise<GoogleCalendarApiResult<GoogleCalendarEvent>> {
    const auth = await resolveOwnerCalendarAuth(tx, ownerId);
    if (!auth.ok || !auth.data) return { ...auth, data: undefined };

    const encodedCal = encodeURIComponent(auth.data.calendarId);
    try {
      const res = await fetch(`${CALENDAR_API_BASE}/calendars/${encodedCal}/events`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${auth.data.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(event),
      });

      if (!res.ok) {
        const errText = await res.text();
        calLogger.error(`Gagal membuat event di Google Calendar: ${errText}`);
        return await this.handleHttpFailure(tx, ownerId, res.status, errText);
      }

      return { ok: true, data: (await res.json()) as GoogleCalendarEvent };
    } catch (err: any) {
      calLogger.error(`Exception saat createCalendarEvent: ${err.message}`, err);
      return { ok: false, errorCode: "API_ERROR", errorMessage: err.message };
    }
  }

  static async deleteCalendarEventDetailed(
    tx: Tx,
    ownerId: string,
    googleEventId: string
  ): Promise<GoogleCalendarApiResult<boolean>> {
    const auth = await resolveOwnerCalendarAuth(tx, ownerId);
    if (!auth.ok || !auth.data) return { ...auth, data: false };

    const encodedCal = encodeURIComponent(auth.data.calendarId);
    try {
      const res = await fetch(
        `${CALENDAR_API_BASE}/calendars/${encodedCal}/events/${encodeURIComponent(googleEventId)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${auth.data.accessToken}` },
        }
      );

      if (res.status === 204 || res.status === 404 || res.status === 410) {
        return { ok: true, data: true };
      }
      const errText = await res.text();
      return await this.handleHttpFailure(tx, ownerId, res.status, errText, false);
    } catch (err: any) {
      calLogger.error(`Exception saat deleteCalendarEvent: ${err.message}`, err);
      return { ok: false, errorCode: "API_ERROR", errorMessage: err.message, data: false };
    }
  }

  static async deleteCalendarEvent(tx: Tx, ownerId: string, googleEventId: string): Promise<boolean> {
    const res = await this.deleteCalendarEventDetailed(tx, ownerId, googleEventId);
    return Boolean(res.ok && res.data);
  }

  static async listCalendarEventsDetailed(
    tx: Tx,
    ownerId: string,
    timeMin: string,
    timeMax: string
  ): Promise<GoogleCalendarApiResult<GoogleCalendarEvent[]>> {
    const auth = await resolveOwnerCalendarAuth(tx, ownerId);
    if (!auth.ok || !auth.data) return { ...auth, data: undefined };

    const encodedCal = encodeURIComponent(auth.data.calendarId);
    try {
      const params = new URLSearchParams({
        timeMin,
        timeMax,
        singleEvents: "true",
        orderBy: "startTime",
        maxResults: "250",
      });

      const res = await fetch(`${CALENDAR_API_BASE}/calendars/${encodedCal}/events?${params.toString()}`, {
        headers: { Authorization: `Bearer ${auth.data.accessToken}` },
      });

      if (!res.ok) {
        const errText = await res.text();
        calLogger.error(`Google Calendar list events HTTP ${res.status}: ${errText}`);
        return await this.handleHttpFailure(tx, ownerId, res.status, errText);
      }
      const data = (await res.json()) as { items?: GoogleCalendarEvent[] };
      return { ok: true, data: data.items || [] };
    } catch (err: any) {
      calLogger.error(`Exception saat listCalendarEvents: ${err.message}`, err);
      return { ok: false, errorCode: "API_ERROR", errorMessage: err.message };
    }
  }

  static async listCalendarEvents(
    tx: Tx,
    ownerId: string,
    timeMin: string,
    timeMax: string
  ): Promise<GoogleCalendarEvent[]> {
    const res = await this.listCalendarEventsDetailed(tx, ownerId, timeMin, timeMax);
    return res.ok ? res.data ?? [] : [];
  }

  static async queryFreeBusyDetailed(
    tx: Tx,
    ownerId: string,
    timeMin: string,
    timeMax: string
  ): Promise<GoogleCalendarApiResult<GoogleFreeBusySlot[]>> {
    const auth = await resolveOwnerCalendarAuth(tx, ownerId);
    if (!auth.ok || !auth.data) return { ...auth, data: undefined };

    const calId = auth.data.calendarId;
    try {
      const res = await fetch(`${CALENDAR_API_BASE}/freeBusy`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${auth.data.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          timeMin,
          timeMax,
          items: [{ id: calId }],
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        return await this.handleHttpFailure(tx, ownerId, res.status, errText);
      }
      const data = (await res.json()) as {
        calendars?: Record<string, { busy?: GoogleFreeBusySlot[] }>;
      };
      return { ok: true, data: data.calendars?.[calId]?.busy || [] };
    } catch (err: any) {
      calLogger.error(`Exception saat queryFreeBusy: ${err.message}`, err);
      return { ok: false, errorCode: "API_ERROR", errorMessage: err.message };
    }
  }

  static async queryFreeBusy(
    tx: Tx,
    ownerId: string,
    timeMin: string,
    timeMax: string
  ): Promise<GoogleFreeBusySlot[]> {
    const res = await this.queryFreeBusyDetailed(tx, ownerId, timeMin, timeMax);
    return res.ok ? res.data ?? [] : [];
  }

  static async listOwnerCalendars(
    tx: Tx,
    ownerId: string
  ): Promise<GoogleCalendarApiResult<GoogleCalendarListItem[]>> {
    const auth = await resolveOwnerCalendarAuth(tx, ownerId);
    if (!auth.ok || !auth.data) return { ...auth, data: undefined };

    try {
      const res = await fetch(`${CALENDAR_API_BASE}/users/me/calendarList`, {
        headers: { Authorization: `Bearer ${auth.data.accessToken}` },
      });
      if (!res.ok) {
        const errText = await res.text();
        return await this.handleHttpFailure(tx, ownerId, res.status, errText);
      }
      const data = (await res.json()) as { items?: GoogleCalendarListItem[] };
      return { ok: true, data: data.items || [] };
    } catch (err: any) {
      return { ok: false, errorCode: "API_ERROR", errorMessage: err.message };
    }
  }

  static async revokeConnection(tx: Tx, ownerId: string): Promise<void> {
    await revokeOwnerGoogleConnection(tx, ownerId);
  }
}

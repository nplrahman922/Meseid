import { Elysia, t } from "elysia";
import {
  getSchedulesController,
  createScheduleController,
  deleteScheduleController,
  listBookingsController,
  respondBookingController,
  proposeBookingTimeController,
  deleteBookingController,
  cleanupBookingsController,
  getGoogleStatusController,
  syncGoogleCalendarController,
  listGoogleCalendarsController,
  selectGoogleCalendarController,
  disconnectGoogleController,
  getReminderSettingsController,
  updateReminderSettingsController,
  updateScheduleReminderController,
  getBookingSettingsController,
  updateBookingSettingsController,
} from "./index";

export const jadwalRoutes = new Elysia({ prefix: "/jadwal" })
  // 1. GET /api/owner/jadwal/schedules
  .get("/schedules", getSchedulesController as any, {
    query: t.Optional(
      t.Object({
        timeMin: t.Optional(t.String()),
        timeMax: t.Optional(t.String()),
      })
    ),
  })

  // 2. POST /api/owner/jadwal/schedules
  .post("/schedules", createScheduleController as any, {
    body: t.Object({
      title: t.String(),
      start_at: t.String(),
      end_at: t.String(),
      source: t.Optional(t.Union([t.Literal("dashboard"), t.Literal("chat"), t.Literal("booking")])),
      description: t.Optional(t.String()),
      reminder_minutes_override: t.Optional(t.Union([t.Array(t.Number()), t.Null()])),
      notify_on_start_override: t.Optional(t.Union([t.Boolean(), t.Null()])),
    }),
  })

  // 3. DELETE /api/owner/jadwal/schedules/:id
  .delete("/schedules/:id", deleteScheduleController as any)

  // 4. GET /api/owner/jadwal/bookings
  .get("/bookings", listBookingsController as any, {
    query: t.Optional(
      t.Object({
        status: t.Optional(
          t.Union([
            t.Literal("pending"),
            t.Literal("approved"),
            t.Literal("rejected"),
            t.Literal("cancelled"),
            t.Literal("negotiating"),
          ])
        ),
      })
    ),
  })

  // 5. POST /api/owner/jadwal/bookings/:id/respond
  .post("/bookings/:id/respond", respondBookingController as any, {
    body: t.Object({
      action: t.Union([t.Literal("approve"), t.Literal("reject")]),
      notes: t.Optional(t.String()),
    }),
  })

  // 6. POST /api/owner/jadwal/bookings/:id/propose-time
  .post("/bookings/:id/propose-time", proposeBookingTimeController as any, {
    body: t.Object({
      proposedStartAt: t.String(),
      proposedEndAt: t.String(),
      note: t.Optional(t.String()),
    }),
  })

  // 6b. DELETE /api/owner/jadwal/bookings/cleanup (bersihkan riwayat selesai/lewat)
  .delete("/bookings/cleanup", cleanupBookingsController as any)

  // 6c. DELETE /api/owner/jadwal/bookings/:id (hapus 1 riwayat antrean selesai/lewat)
  .delete("/bookings/:id", deleteBookingController as any)

  // 7. GET /api/owner/jadwal/google-status
  .get("/google-status", getGoogleStatusController as any)

  // 8. POST /api/owner/jadwal/sync-google
  .post("/sync-google", syncGoogleCalendarController as any)

  // 9. GET /api/owner/jadwal/google-calendars
  .get("/google-calendars", listGoogleCalendarsController as any)

  // 10. PUT /api/owner/jadwal/google-calendar
  .put("/google-calendar", selectGoogleCalendarController as any, {
    body: t.Object({
      calendarId: t.String({ minLength: 1 }),
    }),
  })

  // 11. DELETE /api/owner/jadwal/google-disconnect
  .delete("/google-disconnect", disconnectGoogleController as any)

  // 12. GET /api/owner/jadwal/reminder-settings
  .get("/reminder-settings", getReminderSettingsController as any)

  // 13. PUT /api/owner/jadwal/reminder-settings
  .put("/reminder-settings", updateReminderSettingsController as any, {
    body: t.Object({
      enabled: t.Optional(t.Boolean()),
      lead_minutes: t.Optional(t.Array(t.Number())),
      notify_on_start: t.Optional(t.Boolean()),
      preferred_channel: t.Optional(
        t.Union([
          t.Literal("auto"),
          t.Literal("whatsapp"),
          t.Literal("telegram"),
          t.Literal("both"),
        ])
      ),
      custom_recipient: t.Optional(t.Union([t.String(), t.Null()])),
    }),
  })

  // 14. PUT /api/owner/jadwal/schedules/:id/reminder
  .put("/schedules/:id/reminder", updateScheduleReminderController as any, {
    body: t.Object({
      reminder_minutes_override: t.Union([t.Array(t.Number()), t.Null()]),
      notify_on_start_override: t.Optional(t.Union([t.Boolean(), t.Null()])),
    }),
  })

  // 15. GET /api/owner/jadwal/booking-settings
  .get("/booking-settings", getBookingSettingsController as any)

  // 16. PUT /api/owner/jadwal/booking-settings
  .put("/booking-settings", updateBookingSettingsController as any, {
    body: t.Object({
      enabled: t.Optional(t.Boolean()),
      notify_owner: t.Optional(t.Boolean()),
      notify_channel: t.Optional(
        t.Union([
          t.Literal("auto"),
          t.Literal("whatsapp"),
          t.Literal("telegram"),
          t.Literal("both"),
        ])
      ),
      notify_customer_on_decision: t.Optional(t.Boolean()),
      custom_recipient: t.Optional(t.Union([t.String(), t.Null()])),
    }),
  });

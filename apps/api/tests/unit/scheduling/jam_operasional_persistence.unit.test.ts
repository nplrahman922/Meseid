import { describe, it, expect } from "bun:test";
import { Elysia } from "elysia";
import { updateJamOperasionalBodySchema } from "../../../src/routes/owner.schemas";
import {
  normalizeTimeTo24h,
  isTimeWithinOperatingWindow,
} from "../../../src/modules/chat/pipeline/operating-hours-time.util";
import { formatBusinessHoursForPrompt } from "../../../src/modules/chat/pipeline/business-hours-context.formatter";
import { DEFAULT_WEEKLY_SCHEDULE } from "../../../src/modules/owner/jam-operasional/jam-operasional.types";

describe("Jam Operasional Persistence, Schema, Evaluator & Prompt Context Tests", () => {
  it("1. updateJamOperasionalBodySchema mempertahankan is24Hours: true dan false", async () => {
    const app = new Elysia().put(
      "/jam-operasional",
      ({ body }) => body,
      { body: updateJamOperasionalBodySchema }
    );

    const payloadTrue = {
      business_hours: {
        is24Hours: true,
        weekly: DEFAULT_WEEKLY_SCHEDULE,
        exceptions: [],
        outOfHours: { isEnabled: true, message: "Tutup" },
      },
      auto_reply_enabled: true,
    };

    const resTrue = await app.handle(
      new Request("http://localhost/jam-operasional", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadTrue),
      })
    );
    expect(resTrue.status).toBe(200);
    const jsonTrue = (await resTrue.json()) as any;
    expect(jsonTrue.business_hours.is24Hours).toBe(true);

    const payloadFalse = {
      business_hours: {
        ...payloadTrue.business_hours,
        is24Hours: false,
      },
    };
    const resFalse = await app.handle(
      new Request("http://localhost/jam-operasional", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadFalse),
      })
    );
    expect(resFalse.status).toBe(200);
    const jsonFalse = (await resFalse.json()) as any;
    expect(jsonFalse.business_hours.is24Hours).toBe(false);
  });

  it("2. normalizeTimeTo24h memvalidasi rentang jam 00-23, menit 00-59, serta AM/PM", () => {
    expect(normalizeTimeTo24h("08:00")).toBe("08:00");
    expect(normalizeTimeTo24h("08.00 WIB")).toBe("08:00");
    expect(normalizeTimeTo24h("10:00 AM")).toBe("10:00");
    expect(normalizeTimeTo24h("08:00 PM")).toBe("20:00");
    expect(normalizeTimeTo24h("25:00")).toBe(null);
    expect(normalizeTimeTo24h("10:75")).toBe(null);
    expect(normalizeTimeTo24h("abc")).toBe(null);
  });

  it("3. isTimeWithinOperatingWindow akurat untuk rentang normal dan lintas tengah malam", () => {
    // Rentang normal 08:00 - 10:00
    expect(isTimeWithinOperatingWindow("08:00", "08:00", "10:00")).toBe(true);
    expect(isTimeWithinOperatingWindow("09:30", "08:00", "10:00")).toBe(true);
    expect(isTimeWithinOperatingWindow("10:01", "08:00", "10:00")).toBe(false);
    expect(isTimeWithinOperatingWindow("20:00", "08:00", "10:00")).toBe(false);

    // Rentang lintas tengah malam 20:00 - 10:00
    expect(isTimeWithinOperatingWindow("21:00", "20:00", "10:00")).toBe(true);
    expect(isTimeWithinOperatingWindow("09:00", "20:00", "10:00")).toBe(true);
    expect(isTimeWithinOperatingWindow("12:00", "20:00", "10:00")).toBe(false);
  });

  it("4. formatBusinessHoursForPrompt memformat mode 24 jam dan jadwal khusus 08:00-10:00 dengan jelas", () => {
    const prompt24h = formatBusinessHoursForPrompt(
      { is24Hours: true, weekly: DEFAULT_WEEKLY_SCHEDULE, exceptions: [], outOfHours: { isEnabled: true, message: "" } },
      "Asia/Makassar"
    );
    expect(prompt24h).toContain("BUKA 24 JAM NONSTOP");
    expect(prompt24h).toContain("WITA");

    const promptCustom = formatBusinessHoursForPrompt(
      {
        is24Hours: false,
        weekly: [{ id: "mon", dayName: "Senin", isOpen: true, openTime: "08:00", closeTime: "10:00" }],
        exceptions: [],
        outOfHours: { isEnabled: true, message: "Tutup" },
      },
      "Asia/Makassar"
    );
    expect(promptCustom).toContain("Senin: Buka pukul 08:00 - 10:00 WITA");
    expect(promptCustom).toContain("Prioritas Mutlak Meng-override KB");
  });
});

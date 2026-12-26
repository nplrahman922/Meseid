import { describe, expect, it } from "bun:test";
import { buildBerandaDateWindow } from "../../../src/modules/owner/beranda/helpers/beranda-date-window.helper";
import { getBerandaSummaryAction } from "../../../src/modules/owner/beranda/actions/get-beranda-summary.action";
import { withOwnerContext, withSystemContext } from "../../../src/db/client";

describe("Beranda Summary Endpoint & Aggregation Tests", () => {
  it("1. buildBerandaDateWindow menyusun 7 hari penuh (Sen–Min) sesuai timezone lokal", () => {
    const sampleDate = new Date("2026-11-22T05:50:00Z"); // 13:50 WITA (Minggu)
    const win = buildBerandaDateWindow("Asia/Singapore", sampleDate);

    expect(win.todayDate).toBe("2026-11-22");
    expect(win.monthStart).toBe("2026-11-01");
    expect(win.weekStart).toBe("2026-11-16");
    expect(win.weekEnd).toBe("2026-11-22");
    expect(win.weekDays.length).toBe(7);
    expect(win.weekDays.map((d) => d.dayCode)).toEqual([
      "Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min",
    ]);
    expect(win.monthLabel).toBe("1–22 Nov 2026");
    expect(win.weekLabel).toBe("16–22 Nov 2026");
  });

  it("2. getBerandaSummaryAction mengembalikan metrik riil, 7 hari arus kas, actionQueue & status toko dalam withOwnerContext", async () => {
    const owner = await withSystemContext(async (tx) => {
      const [row] = await tx<{ id: string; user_id: string }[]>`
        SELECT id, user_id FROM owners ORDER BY created_at ASC LIMIT 1;
      `;
      return row;
    });

    if (!owner) throw new Error("Owner seed tidak ditemukan di meseid_test");

    const summary = await withOwnerContext(owner.id, owner.user_id, async (tx) => {
      return await getBerandaSummaryAction(tx, owner.id);
    });

    expect(summary.weeklyFinance.days.length).toBe(7);
    expect(typeof summary.metrics.transactionsCount).toBe("number");
    expect(typeof summary.metrics.cashBalance).toBe("number");
    expect(typeof summary.metrics.messagesTodayCount).toBe("number");
    expect(typeof summary.storeStatus.isOpen).toBe("boolean");
    expect(typeof summary.actionQueue.pendingBookingsCount).toBe("number");
    expect(typeof summary.actionQueue.unresolvedKbCount).toBe("number");
    expect(Array.isArray(summary.recentActivities)).toBe(true);
  });
});

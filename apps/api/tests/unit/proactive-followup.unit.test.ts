import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  computeAntiSpamJitterMs,
  computeFollowupScheduledAt,
  isTimestampWithinBusinessHours,
} from "../../src/modules/owner/followup/followup-schedule.helper";
import {
  HARD_MAX_DAILY_SEND_LIMIT,
  maskCustomerPhone,
  normalizeProactiveFollowupConfig,
} from "../../src/modules/owner/followup/followup.types";
import { parseOwnerFollowupFastDecision } from "../../src/modules/chat/pipeline/followup-owner-fastpath.helper";
import { buildOwnerFollowupApprovalText } from "../../src/modules/owner/followup/workers/notify-owner-pending-leads.job";
import { rankAndFormatKbForFollowup } from "../../src/modules/owner/followup/ai/followup-kb-context.builder";
import { listCopilotTools } from "../../src/modules/copilot/tools/tool.registry";

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

describe("AI Proactive Follow-Up Module", () => {
  it("normalizes and clamps anti-spam config safely", () => {
    const cfg = normalizeProactiveFollowupConfig({
      enabled: true,
      inactivity_hours: 1,
      min_potential_score: 120,
      daily_send_limit: 999,
      notify_channel: "whatsapp",
      respect_operating_hours: true,
      use_kb_context: false,
      custom_lead_criteria: "  Hanya anggap potensial jika tanya nasi kotak minimal 10 porsi.  ",
    });

    expect(cfg.enabled).toBe(true);
    expect(cfg.inactivity_hours).toBe(2);
    expect(cfg.min_potential_score).toBe(95);
    expect(cfg.daily_send_limit).toBe(HARD_MAX_DAILY_SEND_LIMIT);
    expect(cfg.notify_channel).toBe("whatsapp");
    expect(cfg.respect_operating_hours).toBe(true);
    expect(cfg.use_kb_context).toBe(false);
    expect(cfg.custom_lead_criteria).toBe(
      "Hanya anggap potensial jika tanya nasi kotak minimal 10 porsi."
    );

    const longCriteria = normalizeProactiveFollowupConfig({
      custom_lead_criteria: "A".repeat(900),
    });
    expect(longCriteria.custom_lead_criteria?.length).toBe(600);
    expect(longCriteria.use_kb_context).toBe(true);
  });

  it("ranks public KB entries by chat relevance across industries and strictly excludes internal notes", () => {
    const entries = [
      {
        category: "rahasia",
        title: "HPP Modal Kulakan",
        content: "Modal ayam mentah Rp 12.000 per potong (internal).",
        is_internal: true,
      },
      {
        category: "faq",
        title: "Alamat Parkir",
        content: "Parkir motor gratis di halaman depan.",
        is_internal: false,
      },
      {
        category: "paket",
        title: "Paket Nasi Kotak Catering",
        content: "Minimal order 20 box, harga mulai Rp 25.000/box sudah termasuk ayam bakar & sambal.",
        is_internal: false,
      },
      {
        category: "menu",
        title: "Sayur Harian Warteg",
        content: "Sayur asem, orek tempe, perkedel tersedia di etalase harian.",
        is_internal: false,
      },
    ];

    const formatted = rankAndFormatKbForFollowup(
      entries,
      "Mbak, kalau pesan nasi kotak catering 30 box buat acara kantor berapa?",
      { maxChars: 2400 }
    );

    expect(formatted).not.toContain("HPP Modal Kulakan");
    expect(formatted).not.toContain("Rp 12.000");
    expect(formatted.split("\n")[0]).toContain("Paket Nasi Kotak Catering");
    expect(formatted.length).toBeLessThanOrEqual(2400);

    const truncated = rankAndFormatKbForFollowup(entries, "nasi kotak", { maxChars: 140 });
    expect(truncated.length).toBeLessThanOrEqual(140);
  });

  it("computes manual intervals (3_days, 1_week, 1_month) and shifts outside operating hours", () => {
    const businessHours = {
      is_24_7: false,
      schedule: [
        { day: "mon", isOpen: true, open: "09:00", close: "17:00" },
        { day: "tue", isOpen: true, open: "09:00", close: "17:00" },
        { day: "wed", isOpen: true, open: "09:00", close: "17:00" },
        { day: "thu", isOpen: true, open: "09:00", close: "17:00" },
        { day: "fri", isOpen: true, open: "09:00", close: "17:00" },
        { day: "sat", isOpen: false, open: "09:00", close: "17:00" },
        { day: "sun", isOpen: false, open: "09:00", close: "17:00" },
      ],
      holidays: [],
    };

    // Monday 2026-12-28 10:00 Asia/Jakarta (03:00 UTC)
    const baseMon = new Date("2026-12-28T03:00:00.000Z");

    const d3 = computeFollowupScheduledAt({
      interval: "3_days",
      now: baseMon,
      timeZone: "Asia/Jakarta",
      businessHours,
      respectOperatingHours: true,
    });
    expect(Math.round((d3.getTime() - baseMon.getTime()) / (24 * 3600_000))).toBe(3);
    expect(isTimestampWithinBusinessHours(d3, "Asia/Jakarta", businessHours)).toBe(true);

    const w1 = computeFollowupScheduledAt({
      interval: "1_week",
      now: baseMon,
      timeZone: "Asia/Jakarta",
      businessHours,
      respectOperatingHours: true,
    });
    expect(Math.round((w1.getTime() - baseMon.getTime()) / (24 * 3600_000))).toBe(7);

    // Late night 23:00 WIB (16:00 UTC) with interval 'now' must shift to next morning >= 09:00 WIB
    const lateNight = new Date("2026-12-28T16:00:00.000Z");
    const shifted = computeFollowupScheduledAt({
      interval: "now",
      now: lateNight,
      timeZone: "Asia/Jakarta",
      businessHours,
      respectOperatingHours: true,
    });
    expect(shifted.getTime()).toBeGreaterThan(lateNight.getTime() + 6 * 3600_000);
    expect(isTimestampWithinBusinessHours(shifted, "Asia/Jakarta", businessHours)).toBe(true);

    const jitter = computeAntiSpamJitterMs(15, 45);
    expect(jitter).toBeGreaterThanOrEqual(15_000);
    expect(jitter).toBeLessThanOrEqual(45_000);
  });

  it("parses WA/Telegram owner fast-path approval decisions accurately", () => {
    expect(parseOwnerFollowupFastDecision("3h")).toEqual({
      shortCode: null,
      action: "approve",
      interval: "3_days",
    });
    expect(parseOwnerFollowupFastDecision("ya 1 minggu")).toEqual({
      shortCode: null,
      action: "approve",
      interval: "1_week",
    });
    expect(parseOwnerFollowupFastDecision("#FU-104A 1b")).toEqual({
      shortCode: "FU-104A",
      action: "approve",
      interval: "1_month",
    });
    expect(parseOwnerFollowupFastDecision("kirim sekarang")).toEqual({
      shortCode: null,
      action: "approve",
      interval: "now",
    });
    expect(parseOwnerFollowupFastDecision("batal")).toEqual({
      shortCode: null,
      action: "dismiss",
    });
    expect(parseOwnerFollowupFastDecision("fu:FU-209B:1_week")).toEqual({
      shortCode: "FU-209B",
      action: "approve",
      interval: "1_week",
    });
    expect(parseOwnerFollowupFastDecision("fu:FU-209B:dismiss")).toEqual({
      shortCode: "FU-209B",
      action: "dismiss",
    });
    expect(parseOwnerFollowupFastDecision("Halo, berapa harga paket catering hari ini?")).toBeNull();
  });

  it("masks customer phone numbers and builds concise owner approval notification", () => {
    expect(maskCustomerPhone("whatsapp", "6281234567890@s.whatsapp.net")).toBe("+62 812-3456-XXXX");
    expect(maskCustomerPhone("telegram", "987654321")).toBe("TG #987***21");

    const text = buildOwnerFollowupApprovalText({
      id: "00000000-0000-0000-0000-000000000001",
      owner_id: "00000000-0000-0000-0000-000000000002",
      short_code: "FU-104A",
      channel: "whatsapp",
      customer_name: "Ibu Sari",
      customer_phone_masked: "+62 812-3456-XXXX",
      last_customer_message_at: new Date(Date.now() - 18 * 3600_000).toISOString(),
      potential_score: 92,
      potential_level: "high",
      ai_summary: "Menanyakan paket catering 50 box namun belum kirim DP.",
      draft_message: "Halo Kak Sari, apakah jadi pesan 50 box untuk Jumat depan?",
      owner_phone: "628111111111",
      proactive_followup_config: {},
    });

    expect(text).toContain("#FU-104A");
    expect(text).toContain("Ibu Sari");
    expect(text).toContain("3h");
    expect(text).toContain("1m");
    expect(text).toContain("1b");
    expect(text).toContain("batal");
  });

  it("registers 5 followup Copilot/MCP tools with zero owner_id parameter", () => {
    const tools = listCopilotTools();
    const followupTools = tools.filter((t) => t.name.startsWith("followup_"));
    expect(followupTools.map((t) => t.name).sort()).toEqual([
      "followup_approve_lead",
      "followup_dismiss_lead",
      "followup_get_config",
      "followup_list_leads",
      "followup_update_config",
    ]);

    for (const tool of followupTools) {
      expect(JSON.stringify(tool.parameters)).not.toContain("owner_id");
    }
  });

  it("keeps all followup backend files under 400 lines (AGENTS.md)", () => {
    const dirs = [
      join(import.meta.dir, "../../src/modules/owner/followup"),
      join(import.meta.dir, "../../src/modules/copilot/tools/followup"),
    ];
    for (const dir of dirs) {
      for (const file of walkFiles(dir)) {
        const lines = readFileSync(file, "utf8").split(/\r?\n/).length;
        expect(lines, `${file} exceeds 400 lines`).toBeLessThanOrEqual(400);
      }
    }
  });
});

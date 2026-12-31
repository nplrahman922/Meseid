import { describe, expect, it } from "bun:test";
import {
  formatOperatingHoursSummary,
  renderGroupWelcomeTemplate,
} from "../../../src/modules/owner/kanal/helpers/welcome-template.renderer";
import { updateGroupWelcomeAction } from "../../../src/modules/owner/kanal/actions/update-group-welcome.action";
import { resolveGroupWelcomeAction } from "../../../src/modules/bot/actions/resolve-group-welcome.action";

describe("Group Welcome Template Renderer", () => {
  it("renders single member with WhatsApp native mention and business metadata", () => {
    const res = renderGroupWelcomeTemplate({
      channel: "whatsapp",
      template: "Halo {mention} ({nama}), selamat datang di {grup} milik {bisnis}! Jam buka: {jam_buka}.",
      mentionMember: true,
      groupName: "Pelanggan Kopi",
      businessName: "Kopi Enbee",
      operatingHoursSummary: "Senin-Sabtu 08:00-20:00",
      members: [{ id: "6281234567890@s.whatsapp.net", name: "Budi" }],
    });

    expect(res.mentionTokens).toEqual(["@6281234567890"]);
    expect(res.message).toContain("@6281234567890");
    expect(res.message).toContain("(Budi)");
    expect(res.message).toContain("Pelanggan Kopi");
    expect(res.message).toContain("Kopi Enbee");
    expect(res.message).toContain("Senin-Sabtu 08:00-20:00");
  });

  it("batches multiple members naturally and auto-prepends mention if omitted from template", () => {
    const res = renderGroupWelcomeTemplate({
      channel: "telegram",
      template: "Selamat bergabung di {grup}!",
      mentionMember: true,
      groupName: "Komunitas Meseid",
      businessName: "Meseid",
      members: [
        { id: "101", name: "Ani", username: "ani_id" },
        { id: "102", name: "Budi", username: "budi_id" },
        { id: "103", name: "Citra", username: "citra_id" },
      ],
    });

    expect(res.mentionTokens).toEqual(["@ani_id", "@budi_id", "@citra_id"]);
    expect(res.message).toBe("@ani_id, @budi_id, dan @citra_id — Selamat bergabung di Komunitas Meseid!");
  });

  it("omits @mention tokens when mentionMember is false and formats 24h hours", () => {
    const res = renderGroupWelcomeTemplate({
      channel: "whatsapp",
      template: "Halo {mention}, selamat datang!",
      mentionMember: false,
      groupName: "Grup Uji",
      businessName: "Toko Uji",
      members: [{ id: "628111@s.whatsapp.net", name: "Dina" }],
    });
    expect(res.mentionTokens).toEqual([]);
    expect(res.message).toBe("Halo Dina, selamat datang!");
    expect(formatOperatingHoursSummary({ is24Hours: true })).toBe("Buka 24 Jam");
  });
});

describe("Group Welcome Actions (Free vs Pro & Fail-Closed Guards)", () => {
  const OWNER_ID = "11111111-1111-4111-8111-111111111111";
  const RULE_ID = "22222222-2222-4222-8222-222222222222";

  it("allows Free tier to enable dynamic template but rejects Pro-only welcome_ai_enhance", async () => {
    const makeTx = (isPro: boolean) =>
      (async (strings: TemplateStringsArray) => {
        const sql = strings.join(" ");
        if (sql.includes("FROM channel_access_rules")) {
          return [
            {
              id: RULE_ID,
              owner_id: OWNER_ID,
              channel: "whatsapp",
              target_type: "group",
              target_id: "12036300001@g.us",
              target_name: "Grup Pelanggan",
              status: "active",
              persona_mode: "admin",
              trigger_mode: "mention_or_reply",
              welcome_enabled: false,
              welcome_template: null,
              welcome_mention_member: true,
              welcome_delay_seconds: 3,
              welcome_ai_enhance: false,
            },
          ];
        }
        if (sql.includes("fn_sync_wallet_lazy_rollover")) {
          return [{ tier: isPro ? "pro" : "gratis", is_pro: isPro }];
        }
        if (sql.includes("UPDATE channel_access_rules")) {
          return [
            {
              id: RULE_ID,
              owner_id: OWNER_ID,
              channel: "whatsapp",
              target_type: "group",
              target_id: "12036300001@g.us",
              target_name: "Grup Pelanggan",
              status: "active",
              persona_mode: "admin",
              trigger_mode: "mention_or_reply",
              welcome_enabled: true,
              welcome_template: "Halo {mention}!",
              welcome_mention_member: true,
              welcome_delay_seconds: 5,
              welcome_ai_enhance: false,
            },
          ];
        }
        return [];
      }) as any;

    // Free tier can save standard template
    const saved = await updateGroupWelcomeAction(makeTx(false), OWNER_ID, RULE_ID, {
      welcome_enabled: true,
      welcome_template: "Halo {mention}!",
      welcome_delay_seconds: 5,
      welcome_ai_enhance: false,
    });
    expect(saved.welcome_enabled).toBe(true);

    // Free tier cannot enable Pro-only AI Natural Variation
    await expect(
      updateGroupWelcomeAction(makeTx(false), OWNER_ID, RULE_ID, {
        welcome_enabled: true,
        welcome_ai_enhance: true,
      })
    ).rejects.toThrow("khusus akun Paket Pro");
  });

  it("refuses to send welcome message when group welcome_enabled is false or session is default", async () => {
    const fakeTx = (async (strings: TemplateStringsArray) => {
      const sql = strings.join(" ");
      if (sql.includes("FROM owners")) return [{ id: OWNER_ID }];
      if (sql.includes("FROM channel_access_rules")) {
        return [
          {
            id: RULE_ID,
            target_name: "Grup Uji",
            status: "active",
            persona_mode: "admin",
            welcome_enabled: false,
            welcome_template: null,
            welcome_mention_member: true,
            welcome_delay_seconds: 3,
            welcome_ai_enhance: false,
          },
        ];
      }
      return [];
    }) as any;

    // Fail-closed on forbidden 'default' session
    const defaultRes = await resolveGroupWelcomeAction(fakeTx, {
      channel: "whatsapp",
      session_id: "default",
      group_id: "12036300001@g.us",
      new_members: [{ id: "62812@s.whatsapp.net", name: "Tes" }],
    });
    expect(defaultRes.should_send).toBe(false);

    // Respects welcome_enabled = false
    const disabledRes = await resolveGroupWelcomeAction(fakeTx, {
      channel: "whatsapp",
      session_id: `owner_${OWNER_ID.replace(/-/g, "_")}`,
      owner_id: OWNER_ID,
      group_id: "12036300001@g.us",
      new_members: [{ id: "62812@s.whatsapp.net", name: "Tes" }],
    });
    expect(disabledRes.should_send).toBe(false);
    expect(disabledRes.reason).toBe("welcome_disabled");
  });
});

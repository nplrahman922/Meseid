import { describe, expect, it } from "bun:test";
import { getPersonalisasi } from "../../../src/modules/owner/personalisasi/actions/get-personalisasi.action";
import { updatePersonalisasi } from "../../../src/modules/owner/personalisasi/actions/update-personalisasi.action";

describe("Owner Personalisasi Moderation Fields", () => {
  it("reads group_moderation_mode and group_moderation_instructions from bot_configs", async () => {
    const mockTx: any = async () => [
      {
        id: "cfg-1",
        owner_id: "11111111-1111-4111-8111-111111111111",
        assistant_bot_name: "Asisten",
        assistant_persona_prompt: null,
        admin_bot_name: "Admin",
        admin_persona_prompt: null,
        persona_prompt: null,
        selected_model_id: null,
        customer_access_mode: "open",
        allowed_contacts: [],
        allowed_groups: [],
        auto_reply_enabled: true,
        business_hours: {},
        banned_words: ["spam"],
        group_moderation_enabled: true,
        group_moderation_mode: "smart_ai",
        group_moderation_instructions: "Izinkan kata anjing untuk konteks petshop",
        created_at: new Date(),
        updated_at: new Date(),
      },
    ];

    const res = await getPersonalisasi(mockTx, "11111111-1111-4111-8111-111111111111");
    expect(res?.group_moderation_mode).toBe("smart_ai");
    expect(res?.group_moderation_instructions).toBe(
      "Izinkan kata anjing untuk konteks petshop"
    );
  });

  it("normalizes empty instructions to null and forwards mode & instructions on update", async () => {
    let capturedSql = "";
    let capturedValues: any[] = [];

    const mockTx: any = async (strings: TemplateStringsArray, ...values: any[]) => {
      capturedSql = strings.join(" ");
      capturedValues = values;
      return [
        {
          id: "cfg-1",
          owner_id: "11111111-1111-4111-8111-111111111111",
          group_moderation_mode: "strict",
          group_moderation_instructions: null,
        },
      ];
    };

    const updatedStrict = await updatePersonalisasi(
      mockTx,
      "11111111-1111-4111-8111-111111111111",
      {
        banned_words: ["kasar"],
        group_moderation_enabled: true,
        group_moderation_mode: "strict",
        group_moderation_instructions: "   ",
      }
    );

    expect(capturedSql).toContain("group_moderation_mode");
    expect(capturedSql).toContain("group_moderation_instructions");
    expect(capturedValues).toContain("strict");
    expect(updatedStrict.group_moderation_mode).toBe("strict");
    expect(updatedStrict.group_moderation_instructions).toBeNull();
  });
});

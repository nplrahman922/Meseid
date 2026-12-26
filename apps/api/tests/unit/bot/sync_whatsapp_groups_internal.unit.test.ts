import { describe, expect, it } from "bun:test";
import { syncWhatsAppGroupsInternalAction } from "../../../src/modules/bot/actions/sync-whatsapp-groups-internal.action";
import { syncWhatsAppGroupsInternalController } from "../../../src/modules/bot/controllers/sync-whatsapp-groups-internal.controller";

describe("Sync WhatsApp Groups Internal Action & Controller (Unit)", () => {
  it("menolak sesi 'default' atau kosong secara fail-closed tanpa menyentuh DB", async () => {
    let queryCalled = false;
    const mockTx: any = async () => {
      queryCalled = true;
      return [];
    };

    const resDefault = await syncWhatsAppGroupsInternalAction(mockTx, {
      session_id: "default",
      groups: [{ id: "120363001@g.us", subject: "Grup Uji" }],
    });
    expect(resDefault).toEqual({
      resolved_owner_id: null,
      synced_count: 0,
      inserted_count: 0,
      updated_count: 0,
    });
    expect(queryCalled).toBe(false);

    const resEmpty = await syncWhatsAppGroupsInternalAction(mockTx, {
      session_id: "   ",
      groups: [],
    });
    expect(resEmpty.resolved_owner_id).toBeNull();
    expect(queryCalled).toBe(false);
  });

  it("menyelesaikan owner_id dari format session_id 'owner_<uuid>' dan mengembalikan hasil sinkronisasi", async () => {
    const ownerUuid = "11111111-2222-4333-8444-555555555555";
    const sessionId = `owner_${ownerUuid.replace(/-/g, "_")}`;
    let step = 0;

    const mockTx: any = async (strings: TemplateStringsArray) => {
      const sqlText = strings.join(" ");
      step++;
      if (sqlText.includes("SELECT id FROM owners")) {
        return [{ id: ownerUuid }];
      }
      if (sqlText.includes("INSERT INTO channel_access_rules")) {
        return [{ is_new: true }];
      }
      return [];
    };

    const res = await syncWhatsAppGroupsInternalAction(mockTx, {
      session_id: sessionId,
      groups: [
        { id: "120363001@g.us", subject: "Grup Tim Internal" },
        { id: "120363002@g.us", subject: "Grup Reseller Lama" },
      ],
    });

    expect(step).toBeGreaterThanOrEqual(2);
    expect(res.resolved_owner_id).toBe(ownerUuid);
    expect(res.synced_count).toBe(2);
    expect(res.inserted_count).toBe(2);
  });

  it("melakukan fallback lookup via channel_connections (session_ref/phone) saat owner_id tidak ada di session_id", async () => {
    const ownerUuid = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
    const mockTx: any = async (strings: TemplateStringsArray) => {
      const sqlText = strings.join(" ");
      if (sqlText.includes("FROM channel_connections")) {
        return [{ owner_id: ownerUuid }];
      }
      if (sqlText.includes("INSERT INTO channel_access_rules")) {
        return [{ is_new: false }];
      }
      return [];
    };

    const res = await syncWhatsAppGroupsInternalAction(mockTx, {
      session_id: "owner_custom_alias",
      phone_number: "+62 813-8526-6775",
      groups: [{ id: "120363009@g.us", subject: "Grup Re-Invite" }],
    });

    expect(res.resolved_owner_id).toBe(ownerUuid);
    expect(res.synced_count).toBe(1);
    expect(res.updated_count).toBe(1);
  });

  it("gagal-tertutup (fail-closed) jika tenant tidak ditemukan di owners maupun channel_connections", async () => {
    const mockTx: any = async () => [];
    const res = await syncWhatsAppGroupsInternalAction(mockTx, {
      session_id: "owner_00000000_0000_4000_8000_000000000099",
      groups: [{ id: "120363999@g.us", subject: "Grup Orphan" }],
    });

    expect(res).toEqual({
      resolved_owner_id: null,
      synced_count: 0,
      inserted_count: 0,
      updated_count: 0,
    });
  });

  it("controller menolak secret internal tidak valid (401) dan payload tanpa session_id/groups (400)", async () => {
    const set401: { status?: number } = {};
    const res401 = await syncWhatsAppGroupsInternalController({
      headers: { "x-internal-secret": "salah-total" },
      body: { session_id: "owner_test", groups: [] },
      set: set401,
    } as any);
    expect(set401.status).toBe(401);
    expect(res401.status).toBe("error");

    const validSecret = process.env.INTERNAL_API_SECRET || "meseid_internal_dev_secret";
    const set400: { status?: number } = {};
    const res400 = await syncWhatsAppGroupsInternalController({
      headers: { "x-internal-secret": validSecret },
      body: { session_id: "", groups: null as any },
      set: set400,
    } as any);
    if (set400.status !== 401) {
      expect(set400.status).toBe(400);
      expect(res400.status).toBe("error");
    }
  });
});

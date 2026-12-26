import { describe, expect, test } from "bun:test";
import { withOwnerContext, withSystemContext } from "../../../src/db/client";
import { SEED_IDS } from "../../../src/db/seed";
import { upsertDiscoveredWhatsAppGroupsAction } from "../../../src/modules/owner/kanal/actions/upsert-discovered-whatsapp-groups.action";
import { syncWhatsAppGroupsInternalAction } from "../../../src/modules/bot/actions/sync-whatsapp-groups-internal.action";
import { syncOwnerWhatsAppGroupsAction } from "../../../src/modules/owner/kanal/actions/sync-whatsapp-groups.action";
import { AccessGate } from "../../../src/modules/chat/pipeline/access-gate";

describe("WhatsApp Group Auto-Discovery & Owner Whitelist Protection", () => {
  const testGroupId = `120363999${Date.now()}@g.us`;

  test("1. upsertDiscoveredWhatsAppGroupsAction menyimpan grup baru sebagai disabled tanpa menimpa status grup aktif", async () => {
    await withOwnerContext(SEED_IDS.OWNER_A_ID, SEED_IDS.USER_A_ID, async (tx) => {
      const first = await upsertDiscoveredWhatsAppGroupsAction(tx, SEED_IDS.OWNER_A_ID, [
        { id: testGroupId, subject: "Grup Lama Sebelum Bot" },
        { id: "6281111@s.whatsapp.net", subject: "Harus Diabaikan" },
      ]);
      expect(first.synced_count).toBe(1);
      expect(first.inserted_count).toBe(1);

      // Owner mengaktifkan grup tersebut di dashboard
      await tx`
        UPDATE channel_access_rules
        SET status = 'active', persona_mode = 'assistant'
        WHERE owner_id = ${SEED_IDS.OWNER_A_ID}::uuid
          AND channel = 'whatsapp'
          AND target_id = ${testGroupId};
      `;

      // Sinkronisasi ulang memperbarui nama grup tanpa mereset status active / persona assistant
      const second = await upsertDiscoveredWhatsAppGroupsAction(tx, SEED_IDS.OWNER_A_ID, [
        { id: testGroupId, subject: "Grup Lama (Renamed)" },
      ]);
      expect(second.inserted_count).toBe(0);
      expect(second.updated_count).toBe(1);

      const [row] = await tx<{ status: string; persona_mode: string; target_name: string }[]>`
        SELECT status, persona_mode, target_name
        FROM channel_access_rules
        WHERE owner_id = ${SEED_IDS.OWNER_A_ID}::uuid
          AND channel = 'whatsapp'
          AND target_id = ${testGroupId}
        LIMIT 1;
      `;
      expect(row.status).toBe("active");
      expect(row.persona_mode).toBe("assistant");
      expect(row.target_name).toBe("Grup Lama (Renamed)");

      // Cleanup
      await tx`
        DELETE FROM channel_access_rules
        WHERE owner_id = ${SEED_IDS.OWNER_A_ID}::uuid
          AND channel = 'whatsapp'
          AND target_id = ${testGroupId};
      `;
    });
  });

  test("2. syncWhatsAppGroupsInternalAction bersifat fail-closed terhadap sesi 'default' atau tenant tak dikenal", async () => {
    const res = await withSystemContext((tx) =>
      syncWhatsAppGroupsInternalAction(tx, {
        session_id: "default",
        groups: [{ id: "120363000001@g.us", subject: "Grup Ilegal" }],
      })
    );
    expect(res.resolved_owner_id).toBeNull();
    expect(res.synced_count).toBe(0);
  });

  test("3. syncOwnerWhatsAppGroupsAction menyinkronkan grup dari Bot Gateway via dependency injection", async () => {
    const injectedGroupId = `120363888${Date.now()}@g.us`;
    await withOwnerContext(SEED_IDS.OWNER_A_ID, SEED_IDS.USER_A_ID, async (tx) => {
      const res = await syncOwnerWhatsAppGroupsAction(tx, SEED_IDS.OWNER_A_ID, async (sessionId) => ({
        sessionId,
        connected: true,
        status: "open",
        groups: [{ id: injectedGroupId, subject: "Grup Re-Invite Sync" }],
      }));
      expect(res.connected).toBe(true);
      expect(res.synced_count).toBe(1);
      expect(res.inserted_count).toBe(1);

      await tx`
        DELETE FROM channel_access_rules
        WHERE owner_id = ${SEED_IDS.OWNER_A_ID}::uuid
          AND channel = 'whatsapp'
          AND target_id = ${injectedGroupId};
      `;
    });
  });

  test("4. Owner terverifikasi tetap diizinkan chat DM meski customer_access_mode = 'whitelist'", async () => {
    const [origConfig] = await withSystemContext((tx) =>
      tx<{ customer_access_mode: string; phone: string | null }[]>`
        SELECT bc.customer_access_mode, o.phone
        FROM bot_configs bc
        JOIN owners o ON o.id = bc.owner_id
        WHERE bc.owner_id = ${SEED_IDS.OWNER_A_ID}::uuid
        LIMIT 1;
      `
    );
    const ownerPhone = (origConfig?.phone || "6281234567890").replace(/[^0-9]/g, "");

    try {
      await withSystemContext(async (tx) => {
        await tx`UPDATE owners SET phone = ${ownerPhone} WHERE id = ${SEED_IDS.OWNER_A_ID}::uuid;`;
        await tx`UPDATE bot_configs SET customer_access_mode = 'whitelist' WHERE owner_id = ${SEED_IDS.OWNER_A_ID}::uuid;`;
        await tx`
          DELETE FROM channel_access_rules
          WHERE owner_id = ${SEED_IDS.OWNER_A_ID}::uuid
            AND channel = 'whatsapp'
            AND target_id = ${ownerPhone};
        `;
      });

      const gate = await AccessGate.evaluate(
        {
          channel: "whatsapp",
          bot_id: "6281522849183",
          external_message_id: `owner_wl_${Date.now()}`,
          sender_id: ownerPhone,
          sender_name: "Owner",
          chat_id: `${ownerPhone}@s.whatsapp.net`,
          chat_type: "private",
          message_type: "text",
          text: "halo cek status omzet hari ini",
          timestamp: Math.floor(Date.now() / 1000),
        },
        SEED_IDS.OWNER_A_ID
      );

      expect(gate.allowed).toBe(true);
      expect(gate.isVerifiedOwner).toBe(true);
      expect(gate.effectivePersona).toBe("assistant");
    } finally {
      await withSystemContext(async (tx) => {
        if (origConfig?.customer_access_mode) {
          await tx`
            UPDATE bot_configs
            SET customer_access_mode = ${origConfig.customer_access_mode}
            WHERE owner_id = ${SEED_IDS.OWNER_A_ID}::uuid;
          `;
        }
      });
    }
  });
});

import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { adminSql, withAdminContext, withOwnerContext } from "../../../src/db/client";
import { getMeOwnerDetails } from "../../../src/modules/auth/auth.model";
import { chatService } from "../../../src/modules/chat/chat.service";
import {
  listAdminAuditLogsController,
  suspendOwnerController,
  unsuspendOwnerController,
} from "../../../src/modules/admin/governance";

const IS_SCRATCH_DB = !/\/meseid(\?.*)?$/.test(process.env.DATABASE_URL || "");

describe("Admin Panel Kanal 7: Penangguhan Akun & Audit Trail", () => {
  it("1. Skema fungsi fn_unsuspend_owner & seluruh berkas backend penangguhan-akun mematuhi AGENTS.md (< 400 baris)", () => {
    const fnPath = path.resolve(
      __dirname,
      "../../../src/db/schema/04_functions/01_tenancy_and_ops.sql"
    );
    expect(fs.existsSync(fnPath)).toBe(true);
    const fnSql = fs.readFileSync(fnPath, "utf8");
    expect(fnSql).toContain("fn_unsuspend_owner");
    expect(fnSql).toContain("meseid_admin_ctx");
    expect(fnSql).toContain("UNSUSPEND_OWNER");

    const checked = [
      "../../../src/modules/admin/governance/governance.types.ts",
      "../../../src/modules/admin/governance/actions/suspend-owner.action.ts",
      "../../../src/modules/admin/governance/actions/unsuspend-owner.action.ts",
      "../../../src/modules/admin/governance/actions/list-admin-audit-logs.action.ts",
      "../../../src/modules/admin/governance/controllers/suspend-owner.controller.ts",
      "../../../src/modules/admin/governance/controllers/unsuspend-owner.controller.ts",
      "../../../src/modules/admin/governance/controllers/list-admin-audit-logs.controller.ts",
      "../../../src/modules/admin/governance/index.ts",
      "../../../src/routes/admin-governance.ts",
      "../../../src/routes/admin.ts",
      "../../../src/modules/chat/chat.service.ts",
      "../../../src/modules/chat/pipeline/owner-resolver.ts",
      "../../../src/modules/auth/auth.model.ts",
    ];
    for (const rel of checked) {
      const full = path.resolve(__dirname, rel);
      expect(fs.existsSync(full)).toBe(true);
      const lines = fs.readFileSync(full, "utf8").split("\n").length;
      expect(lines).toBeLessThanOrEqual(400);
    }
  });

  it("2. Validasi input suspend/unsuspend & listAdminAuditLogsController bekerja di bawah meseid_admin_ctx", async () => {
    const [adminUser] = await adminSql<{ id: string }[]>`
      SELECT id FROM users WHERE role = 'admin' LIMIT 1;
    `;
    const adminId = adminUser?.id || "00000000-0000-0000-0000-000000000001";
    const runAdminTx = <T>(fn: (tx: any) => Promise<T>) => withAdminContext(adminId, fn);

    const shortSet: { status?: number | string } = {};
    await suspendOwnerController({
      runAdminTx,
      params: { ownerId: "00000000-0000-0000-0000-000000000099" },
      body: { reason: "pendek" },
      set: shortSet,
    });
    expect(shortSet.status).toBe(400);

    const invalidSet: { status?: number | string } = {};
    await unsuspendOwnerController({
      runAdminTx,
      params: { ownerId: "not-a-uuid" },
      body: { reason: "Alasan valid pemulihan" },
      set: invalidSet,
    });
    expect(invalidSet.status).toBe(400);

    const auditRes: any = await listAdminAuditLogsController({
      runAdminTx,
      query: { limit: "20", page: "1" },
      set: {},
    });
    expect(auditRes.status).toBe("ok");
    expect(Array.isArray(auditRes.items)).toBe(true);
    expect(Array.isArray(auditRes.availableActions)).toBe(true);
    expect(auditRes.pagination.page).toBe(1);
  });

  it("3. Security boundary: meseid_owner_ctx ditolak memanggil fn_suspend_owner & fn_unsuspend_owner", async () => {
    const [anyOwner] = await adminSql<{ id: string; user_id: string }[]>`
      SELECT id, user_id FROM owners LIMIT 1;
    `;
    if (!anyOwner) return;

    let suspendBlocked = false;
    try {
      await withOwnerContext(anyOwner.id, anyOwner.user_id, async (tx) => {
        await tx`SELECT fn_suspend_owner(${anyOwner.id}::uuid, 'Attempt by owner');`;
      });
    } catch {
      suspendBlocked = true;
    }
    expect(suspendBlocked).toBe(true);

    let unsuspendBlocked = false;
    try {
      await withOwnerContext(anyOwner.id, anyOwner.user_id, async (tx) => {
        await tx`SELECT fn_unsuspend_owner(${anyOwner.id}::uuid, 'Attempt by owner');`;
      });
    } catch {
      unsuspendBlocked = true;
    }
    expect(unsuspendBlocked).toBe(true);
  });

  it("4. End-to-end Suspend -> Blokir Chat & /me -> Unsuspend + Append-Only Audit Trail (Staging DB)", async () => {
    if (!IS_SCRATCH_DB) {
      // Lewati mutasi append-only admin_audit_log saat verifikasi di DB produksi
      const [fnCheck] = await adminSql<{ proname: string }[]>`
        SELECT proname FROM pg_proc WHERE proname = 'fn_unsuspend_owner' LIMIT 1;
      `;
      expect(fnCheck?.proname).toBe("fn_unsuspend_owner");
      return;
    }

    const [adminUser] = await adminSql<{ id: string }[]>`
      SELECT id FROM users WHERE role = 'admin' LIMIT 1;
    `;
    const adminId = adminUser.id;
    const runAdminTx = <T>(fn: (tx: any) => Promise<T>) => withAdminContext(adminId, fn);

    const uniqueSuffix = Date.now().toString();
    const [tmpUser] = await adminSql<{ id: string }[]>`
      INSERT INTO users (email, google_sub, role, status)
      VALUES (${`suspend-test-${uniqueSuffix}@example.test`}, ${`sub-susp-${uniqueSuffix}`}, 'owner', 'active')
      RETURNING id;
    `;
    const [tmpOwner] = await adminSql<{ id: string }[]>`
      INSERT INTO owners (user_id, business_name, business_type, timezone, status)
      VALUES (${tmpUser.id}::uuid, 'Toko Uji Suspend', 'toko', 'Asia/Jakarta', 'active')
      RETURNING id;
    `;
    const fakeWaBotId = `628999${uniqueSuffix.slice(-7)}`;
    await adminSql`
      INSERT INTO channel_connections (owner_id, channel, external_account_id, status, session_ref)
      VALUES (${tmpOwner.id}::uuid, 'whatsapp', ${fakeWaBotId}, 'connected', ${`owner_${tmpOwner.id.replace(/-/g, "_")}`});
    `;

    try {
      // 1. Suspend owner
      const suspendSet: { status?: number | string } = {};
      const suspendRes: any = await suspendOwnerController({
        runAdminTx,
        params: { ownerId: tmpOwner.id },
        body: { reason: "Uji penangguhan akun karena pelanggaran syarat layanan" },
        set: suspendSet,
      });
      expect(suspendSet.status).toBeUndefined();
      expect(suspendRes.status).toBe("ok");
      expect(suspendRes.result.status).toBe("suspended");

      // Pastikan status channel_connections ikut menjadi disconnected
      const [chanRow] = await adminSql<{ status: string }[]>`
        SELECT status FROM channel_connections WHERE owner_id = ${tmpOwner.id}::uuid AND channel = 'whatsapp';
      `;
      expect(chanRow.status).toBe("disconnected");

      // 2. Uji Celah 1: walaupun channel_connections dipaksa 'connected', ChatService wajib menolak 'account_suspended'
      await adminSql`
        UPDATE channel_connections SET status = 'connected' WHERE owner_id = ${tmpOwner.id}::uuid;
      `;
      const chatRes = await chatService.processInboundMessage({
        channel: "whatsapp",
        bot_id: fakeWaBotId,
        sender_id: "6281111111111",
        chat_id: "6281111111111@s.whatsapp.net",
        chat_type: "private",
        external_message_id: `msg-susp-${uniqueSuffix}`,
        text: "Halo tes pesan saat suspended",
        message_type: "text",
        is_from_me: false,
      });
      expect(chatRes.status).toBe("ignored");
      expect(chatRes.reason).toBe("account_suspended");

      // 3. Uji Celah 2: getMeOwnerDetails mengembalikan status suspended & suspended_reason
      const meDetails = await getMeOwnerDetails(tmpUser.id);
      expect(meDetails.owner?.status).toBe("suspended");
      expect(meDetails.owner?.suspended_reason).toContain("pelanggaran syarat layanan");

      // 4. Unsuspend owner
      const unsuspendSet: { status?: number | string } = {};
      const unsuspendRes: any = await unsuspendOwnerController({
        runAdminTx,
        params: { ownerId: tmpOwner.id },
        body: { reason: "Verifikasi banding selesai dan akun dipulihkan" },
        set: unsuspendSet,
      });
      expect(unsuspendSet.status).toBeUndefined();
      expect(unsuspendRes.status).toBe("ok");
      expect(unsuspendRes.result.status).toBe("active");

      const meAfter = await getMeOwnerDetails(tmpUser.id);
      expect(meAfter.owner?.status).toBe("active");
      expect(meAfter.owner?.suspended_reason).toBeNull();

      // 5. Pastikan SUSPEND_OWNER & UNSUSPEND_OWNER tercatat di audit log dan append-only
      const auditRes: any = await listAdminAuditLogsController({
        runAdminTx,
        query: { search: "Toko Uji Suspend", limit: "10" },
        set: {},
      });
      const actions = auditRes.items.map((i: any) => i.action);
      expect(actions).toContain("SUSPEND_OWNER");
      expect(actions).toContain("UNSUSPEND_OWNER");

      const targetAuditId = auditRes.items[0].id;
      let deleteBlocked = false;
      try {
        await withAdminContext(adminId, async (tx) => {
          await tx`DELETE FROM admin_audit_log WHERE id = ${targetAuditId}::uuid;`;
        });
      } catch {
        deleteBlocked = true;
      }
      expect(deleteBlocked).toBe(true);
    } finally {
      await adminSql`DELETE FROM admin_audit_log WHERE target_owner_id = ${tmpOwner.id}::uuid;`;
      await adminSql`DELETE FROM owners WHERE id = ${tmpOwner.id}::uuid;`;
      await adminSql`DELETE FROM users WHERE id = ${tmpUser.id}::uuid;`;
    }
  });
});

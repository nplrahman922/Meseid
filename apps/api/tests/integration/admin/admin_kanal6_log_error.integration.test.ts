import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { adminSql, withAdminContext, withSystemContext } from "../../../src/db/client";
import { redactSensitiveText, sanitizeLogMetadata } from "../../../src/logs/db-log-sink";
import {
  createAdminAlertController,
  internalIngestSystemLogController,
  listAdminAlertsController,
  listAdminChannelsHealthController,
  listAdminSystemLogsController,
  purgeOldLogsController,
  updateAdminAlertStatusController,
} from "../../../src/modules/admin/ops";
import { env } from "../../../src/config/env";

describe("Admin Panel Kanal 6: Log Error & Alert Operasional", () => {
  it("1. Seluruh berkas backend log-error mematuhi AGENTS.md (< 400 baris)", () => {
    const checked = [
      "../../../src/logs/db-log-sink.ts",
      "../../../src/logs/logger.ts",
      "../../../src/modules/admin/ops/ops.types.ts",
      "../../../src/modules/admin/ops/actions/list-and-manage-alerts.action.ts",
      "../../../src/modules/admin/ops/actions/list-and-purge-logs.action.ts",
      "../../../src/modules/admin/ops/actions/channels-health.action.ts",
      "../../../src/modules/admin/ops/actions/get-live-components-health.action.ts",
      "../../../src/modules/admin/ops/controllers/ops-alerts.controller.ts",
      "../../../src/modules/admin/ops/controllers/ops-logs.controller.ts",
      "../../../src/modules/admin/ops/controllers/ops-channels.controller.ts",
      "../../../src/modules/admin/ops/controllers/internal-ingest-log.controller.ts",
      "../../../src/modules/admin/ops/index.ts",
      "../../../src/routes/admin-ops.ts",
      "../../../src/routes/admin.ts",
      "../../../src/routes/internal.ts",
      "../../../src/index.ts",
      "../../../src/modules/fx/fx.scheduler.ts",
      "../../../src/lib/schedule-reminder.scheduler.ts",
    ];
    for (const rel of checked) {
      const full = path.resolve(__dirname, rel);
      expect(fs.existsSync(full)).toBe(true);
      const lines = fs.readFileSync(full, "utf8").split("\n").length;
      expect(lines).toBeLessThanOrEqual(400);
    }
  });

  it("2. db-log-sink meredaksi kredensial API & PII secara ketat (Zero-Knowledge)", () => {
    const raw =
      "Auth failed Bearer eyJhbGciOiJIUzI1NiJ9.abc.def key=sk-or-v1-1234567890abcdef1234567890 gsk_abcdef123456789012345678 AIzaSyD1234567890123456789012345678";
    const redacted = redactSensitiveText(raw);
    expect(redacted).not.toContain("eyJhbGciOiJIUzI1NiJ9");
    expect(redacted).not.toContain("sk-or-v1-1234567890");
    expect(redacted).not.toContain("gsk_abcdef");
    expect(redacted).not.toContain("AIzaSyD1234567890");
    expect(redacted).toContain("[REDACTED]");

    const meta = sanitizeLogMetadata(
      {
        provider: "openrouter",
        status: 429,
        apiKey: "sk-secret-key-9999999999",
        content: "Isi chat pelanggan rahasia",
        prompt: "System prompt internal",
        phone: "6281234567890",
        nested: { token: "supersecret", latencyMs: 320 },
      },
      new Error("Upstream failed with Bearer secretTokenValue123456")
    );
    expect(meta.provider).toBe("openrouter");
    expect(meta.status).toBe(429);
    expect(meta.apiKey).toBeUndefined();
    expect(meta.content).toBeUndefined();
    expect(meta.prompt).toBeUndefined();
    expect(meta.phone).toBeUndefined();
    expect(meta.nested).toBeUndefined();
    expect(meta.errorSummary).not.toContain("secretTokenValue123456");
    expect(meta.errorSummary).toContain("[REDACTED]");
  });

  it("3. Siklus hidup Alert (create -> list -> acknowledged -> resolved) + audit trail di bawah meseid_admin_ctx", async () => {
    const [adminUser] = await adminSql<{ id: string }[]>`
      SELECT id FROM users WHERE role = 'admin' LIMIT 1;
    `;
    const adminId = adminUser?.id || "00000000-0000-0000-0000-000000000001";
    const runAdminTx = <T>(fn: (tx: any) => Promise<T>) => withAdminContext(adminId, fn);

    const createSet: { status?: number | string } = {};
    const createdRes: any = await createAdminAlertController({
      runAdminTx,
      session: { userId: adminId },
      set: createSet,
      body: {
        severity: "high",
        title: "[TEST] Alert Integrasi Log Error",
        description: "Pengujian lifecycle alert operasional Kanal 6.",
      },
    });
    expect(createSet.status).toBe(201);
    expect(createdRes.status).toBe("ok");
    const alertId = createdRes.alert.id as string;
    expect(alertId).toBeTruthy();

    try {
      const listRes: any = await listAdminAlertsController({
        runAdminTx,
        query: { status: "open", severity: "high" },
        set: {},
      });
      expect(listRes.status).toBe("ok");
      expect(listRes.items.some((a: any) => a.id === alertId)).toBe(true);

      const ackRes: any = await updateAdminAlertStatusController({
        runAdminTx,
        session: { userId: adminId },
        params: { id: alertId },
        body: { status: "acknowledged", reason: "Sedang diperiksa" },
        set: {},
      });
      expect(ackRes.alert.status).toBe("acknowledged");

      const resRes: any = await updateAdminAlertStatusController({
        runAdminTx,
        session: { userId: adminId },
        params: { id: alertId },
        body: { status: "resolved", reason: "Selesai diuji" },
        set: {},
      });
      expect(resRes.alert.status).toBe("resolved");
    } finally {
      await adminSql`DELETE FROM alerts WHERE id = ${alertId}::uuid;`;
    }
  });

  it("4. Pembacaan system_logs, v_admin_system_health, channels-health, dan purge sp_purge_old_logs berjalan aman", async () => {
    const [adminUser] = await adminSql<{ id: string }[]>`
      SELECT id FROM users WHERE role = 'admin' LIMIT 1;
    `;
    const adminId = adminUser?.id || "00000000-0000-0000-0000-000000000001";
    const runAdminTx = <T>(fn: (tx: any) => Promise<T>) => withAdminContext(adminId, fn);

    // Sisipkan 1 log via meseid_system_ctx lalu baca via meseid_admin_ctx
    const [inserted] = await withSystemContext(async (tx) => {
      return await tx<{ id: string }[]>`
        INSERT INTO system_logs (level, component, code, message, metadata)
        VALUES ('warn', 'test_ops_probe', 'TEST_PROBE_WARN', 'Probe log ops kanal 6', '{"probe":true}'::jsonb)
        RETURNING id;
      `;
    });

    try {
      const logsRes: any = await listAdminSystemLogsController({
        runAdminTx,
        query: { component: "test_ops_probe", level: "warn" },
        set: {},
      });
      expect(logsRes.status).toBe("ok");
      expect(logsRes.items.some((l: any) => l.id === inserted.id)).toBe(true);
      expect(Array.isArray(logsRes.health24h)).toBe(true);
      expect(Array.isArray(logsRes.liveComponents)).toBe(true);
      expect(logsRes.liveComponents.length).toBeGreaterThanOrEqual(8);
      const compIds = logsRes.liveComponents.map((c: any) => c.id);
      expect(compIds).toContain("postgresql");
      expect(compIds).toContain("redis");
      expect(compIds).toContain("bot-gateway");
      expect(compIds).toContain("ai-gateway");
      expect(compIds).toContain("fx-oracle");
      expect(compIds).toContain("ai-scheduler");
      expect(compIds).toContain("google-sync");
      expect(compIds).toContain("schedule-reminder");

      // Uji endpoint internal bot log intake (401 jika secret salah, 202 jika valid)
      const unauthSet: { status?: number | string } = {};
      await internalIngestSystemLogController({
        headers: { "x-internal-secret": "wrong-secret" },
        body: { level: "warn", component: "bot-whatsapp", message: "test" },
        set: unauthSet,
      });
      expect(unauthSet.status).toBe(401);

      const okSet: { status?: number | string } = {};
      const okRes = await internalIngestSystemLogController({
        headers: { "x-internal-secret": env.INTERNAL_API_SECRET },
        body: { level: "info", component: "bot-gateway", code: "TEST_OK", message: "Bot probe ok" },
        set: okSet,
      });
      expect(okSet.status).toBe(202);
      expect(okRes.accepted).toBe(true);

      const channelsRes: any = await listAdminChannelsHealthController({
        runAdminTx,
        set: {},
      });
      expect(channelsRes.status).toBe("ok");
      expect(Array.isArray(channelsRes.items)).toBe(true);
      expect(typeof channelsRes.summary.totalConnections).toBe("number");

      // Purge retensi 365 hari harus berhasil di luar blok transaksi (tanpa invalid transaction termination)
      const purgeSet: { status?: number | string } = {};
      const purgeRes: any = await purgeOldLogsController({
        runAdminTx,
        session: { userId: adminId },
        body: { retentionDays: 365 },
        set: purgeSet,
      });
      expect(purgeSet.status).toBeUndefined();
      expect(purgeRes.status).toBe("ok");
      expect(purgeRes.retentionDays).toBe(365);
    } finally {
      await adminSql`DELETE FROM system_logs WHERE id = ${inserted.id}::uuid;`;
    }
  });

  it("5. Batas Zero-Knowledge tetap utuh (meseid_admin_ctx dilarang membaca isi chat & OAuth token)", async () => {
    const [adminUser] = await adminSql<{ id: string }[]>`
      SELECT id FROM users WHERE role = 'admin' LIMIT 1;
    `;
    const adminId = adminUser?.id || "00000000-0000-0000-0000-000000000001";

    let chatBlocked = false;
    try {
      await withAdminContext(adminId, async (tx) => {
        await tx`SELECT id FROM conversation_messages LIMIT 1;`;
      });
    } catch {
      chatBlocked = true;
    }
    expect(chatBlocked).toBe(true);

    let tokenBlocked = false;
    try {
      await withAdminContext(adminId, async (tx) => {
        await tx`SELECT access_token_enc FROM google_connections LIMIT 1;`;
      });
    } catch {
      tokenBlocked = true;
    }
    expect(tokenBlocked).toBe(true);
  });
});

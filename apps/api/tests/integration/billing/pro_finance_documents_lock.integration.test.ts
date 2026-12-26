import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { app } from "../../../src";
import { adminSql } from "../../../src/db/client";
import { signSession } from "../../../src/lib/session";
import {
  assertSafeTestDatabase,
  cleanupTestOwnerFixture,
  createTestOwnerFixture,
  type TestOwnerFixture,
} from "../../helpers/test-db-guard";

async function apiReq(urlPath: string, token: string, method = "GET", body?: any) {
  const res = await app.handle(
    new Request(`http://localhost${urlPath}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
  );
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

describe("Pro-Only Lock — Keuangan & Dokumen Paket Terpadu", () => {
  let freeTenant: TestOwnerFixture;
  let proTenant: TestOwnerFixture;
  let freeToken: string;
  let proToken: string;

  beforeAll(async () => {
    await assertSafeTestDatabase();
    const runId = Date.now();
    freeTenant = await createTestOwnerFixture("prolock-free", `prolock-free-${runId}@test.local`, "toko");
    proTenant = await createTestOwnerFixture("prolock-pro", `prolock-pro-${runId}@test.local`, "kuliner");
    freeToken = signSession({ userId: freeTenant.userId, email: freeTenant.email, role: "owner" });
    proToken = signSession({ userId: proTenant.userId, email: proTenant.email, role: "owner" });

    await adminSql`
      INSERT INTO subscriptions (owner_id, plan_id, status, current_period_end)
      SELECT ${proTenant.ownerId}::uuid, id, 'active', now() + interval '30 days'
      FROM plans WHERE name = 'pro'
      ON CONFLICT (owner_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, status = 'active', current_period_end = EXCLUDED.current_period_end;
    `;
  });

  afterAll(async () => {
    for (const t of [freeTenant, proTenant]) {
      if (!t) continue;
      await cleanupTestOwnerFixture(t);
    }
  });

  it("Akun Gratis ditolak (403 PRO_REQUIRED) pada seluruh endpoint Keuangan dan Dokumen", async () => {
    const blockedRequests: Array<[string, string, any?]> = [
      ["GET", "/api/owner/keuangan/accounts"],
      ["GET", "/api/owner/keuangan/journals"],
      ["GET", "/api/owner/keuangan/subledger"],
      ["GET", "/api/owner/keuangan/assets"],
      ["GET", "/api/owner/keuangan/reports"],
      ["GET", "/api/owner/keuangan/tax-summary"],
      ["GET", "/api/owner/dokumen"],
      ["POST", "/api/owner/dokumen/export-finance", {
        periodStart: "2026-11-01",
        periodEnd: "2026-11-30",
        format: "pdf",
      }],
    ];

    for (const [method, urlPath, body] of blockedRequests) {
      const res = await apiReq(urlPath, freeToken, method, body);
      expect(res.status).toBe(403);
      expect(res.json?.code || res.json?.error).toBe("PRO_REQUIRED");
    }
  });

  it("Endpoint read-only workspace/status tetap aman (200, isPro: false) untuk kartu Google di halaman Kanal", async () => {
    const res = await apiReq("/api/owner/dokumen/workspace/status", freeToken);
    expect(res.status).toBe(200);
    expect(res.json?.data?.isPro).toBe(false);
  });

  it("Akun Pro diizinkan mengakses endpoint Keuangan dan Dokumen (200)", async () => {
    const [accRes, repRes, docRes] = await Promise.all([
      apiReq("/api/owner/keuangan/accounts", proToken),
      apiReq("/api/owner/keuangan/reports", proToken),
      apiReq("/api/owner/dokumen", proToken),
    ]);
    expect(accRes.status).toBe(200);
    expect(repRes.status).toBe(200);
    expect(docRes.status).toBe(200);
  });
});

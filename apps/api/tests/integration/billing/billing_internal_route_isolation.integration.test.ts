import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { app } from "../../../src";
import { env } from "../../../src/config/env";
import { adminSql } from "../../../src/db/client";
import {
  assertSafeTestDatabase,
  cleanupTestOwnerFixture,
  createTestOwnerFixture,
  type TestOwnerFixture,
} from "../../helpers/test-db-guard";

describe("Billing Route Hook Isolation (/api/billing vs /api/internal/*)", () => {
  let ownerFixture: TestOwnerFixture;

  beforeAll(async () => {
    await assertSafeTestDatabase();
    ownerFixture = await createTestOwnerFixture("billing-iso");
  });

  afterAll(async () => {
    if (ownerFixture) {
      await cleanupTestOwnerFixture(ownerFixture);
    }
  });

  it("tidak membocorkan requireOwner ke /api/internal/* maupun /api/billing/webhook/midtrans", async () => {
    // 1. Endpoint owner /api/billing/summary tetap mewajibkan autentikasi (401 UNAUTHORIZED tanpa token)
    const unauthSummary = await app.handle(new Request("http://localhost/api/billing/summary"));
    expect(unauthSummary.status).toBe(401);
    const unauthBody: any = await unauthSummary.json();
    expect(unauthBody.error).toBe("UNAUTHORIZED");

    // 2. Webhook Midtrans lolos tanpa Bearer/cookie dan mencapai validasi signature
    const webhookRes = await app.handle(
      new Request("http://localhost/api/billing/webhook/midtrans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: "TEST-NONCE",
          status_code: "200",
          gross_amount: "10000.00",
          signature_key: "invalid-sig",
          transaction_status: "settlement",
        }),
      })
    );
    expect(webhookRes.status).toBe(401);
    const webhookBody: any = await webhookRes.json();
    expect(webhookBody.error).toBe("INVALID_MIDTRANS_SIGNATURE");

    // 3. GET /api/internal/channels/active lolos dengan x-internal-secret (bukan 401 UNAUTHORIZED)
    const channelsRes = await app.handle(
      new Request("http://localhost/api/internal/channels/active", {
        headers: { "x-internal-secret": env.INTERNAL_API_SECRET },
      })
    );
    expect(channelsRes.status).toBe(200);

    // 4. POST /api/internal/channel/check-conflict berhasil memulihkan status disconnected -> connected
    const testPhone = `62899${Date.now().toString().slice(-7)}`;
    const sessionRef = `owner_${ownerFixture.ownerId.replace(/-/g, "_")}`;
    await adminSql`
      INSERT INTO channel_connections (owner_id, channel, external_account_id, session_ref, status)
      VALUES (${ownerFixture.ownerId}::uuid, 'whatsapp', ${testPhone}, ${sessionRef}, 'disconnected');
    `;

    const conflictRes = await app.handle(
      new Request("http://localhost/api/internal/channel/check-conflict", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-internal-secret": env.INTERNAL_API_SECRET,
        },
        body: JSON.stringify({
          channel: "whatsapp",
          external_account_id: testPhone,
          session_id: sessionRef,
          owner_id: ownerFixture.ownerId,
        }),
      })
    );
    expect(conflictRes.status).toBe(200);
    const conflictBody: any = await conflictRes.json();
    expect(conflictBody.status).toBe("ok");
    expect(conflictBody.isConflict).toBe(false);

    const [updatedConn] = await adminSql<{ status: string }[]>`
      SELECT status FROM channel_connections
      WHERE channel = 'whatsapp' AND external_account_id = ${testPhone};
    `;
    expect(updatedConn?.status).toBe("connected");
  });
});

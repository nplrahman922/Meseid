import { afterEach, describe, expect, it } from "bun:test";
import {
  getRealtimeBusStats,
  publishAdminRealtimeEvent,
  publishOwnerRealtimeEvent,
  resetRealtimeBusForTests,
  subscribeRealtimeChannel,
  type RealtimeInvalidationEvent,
} from "../../src/modules/realtime";

const OWNER_A = "11111111-1111-4111-8111-111111111111";
const OWNER_B = "22222222-2222-4222-8222-222222222222";

afterEach(() => {
  resetRealtimeBusForTests();
});

describe("RealtimeEventBus (Multi-Tenant Isolation & Coalescing)", () => {
  it("isolates owner events strictly by owner_id and never leaks to other tenants or admin", () => {
    const receivedA: RealtimeInvalidationEvent[] = [];
    const receivedB: RealtimeInvalidationEvent[] = [];
    const receivedAdmin: RealtimeInvalidationEvent[] = [];

    const unsubA = subscribeRealtimeChannel(`owner:${OWNER_A}`, (e) => receivedA.push(e));
    const unsubB = subscribeRealtimeChannel(`owner:${OWNER_B}`, (e) => receivedB.push(e));
    const unsubAdmin = subscribeRealtimeChannel("admin", (e) => receivedAdmin.push(e));

    expect(unsubA).not.toBeNull();
    expect(unsubB).not.toBeNull();
    expect(unsubAdmin).not.toBeNull();

    publishOwnerRealtimeEvent(OWNER_A, ["keuangan", "beranda"], "test_tx", { immediate: true });

    expect(receivedA.length).toBe(1);
    expect(receivedA[0].domains).toEqual(["keuangan", "beranda"]);
    expect(receivedB.length).toBe(0);
    expect(receivedAdmin.length).toBe(0);

    publishAdminRealtimeEvent(["admin-ops"], "test_alert", { immediate: true });
    expect(receivedAdmin.length).toBe(1);
    expect(receivedAdmin[0].domains).toEqual(["admin-ops"]);
    expect(receivedA.length).toBe(1);
    expect(receivedB.length).toBe(0);

    unsubA?.();
    unsubB?.();
    unsubAdmin?.();
    expect(getRealtimeBusStats().totalConnections).toBe(0);
  });

  it("fails closed when ownerId is empty, invalid, or 'default'", () => {
    const receivedDefault: RealtimeInvalidationEvent[] = [];
    const unsub = subscribeRealtimeChannel("owner:default", (e) => receivedDefault.push(e));

    publishOwnerRealtimeEvent("default", ["kanal"], "forbidden_default", { immediate: true });
    publishOwnerRealtimeEvent("", ["kanal"], "empty_owner", { immediate: true });
    publishOwnerRealtimeEvent(null, ["kanal"], "null_owner", { immediate: true });
    publishOwnerRealtimeEvent("not-a-uuid", ["kanal"], "bad_uuid", { immediate: true });

    expect(receivedDefault.length).toBe(0);
    unsub?.();
  });

  it("coalesces burst publishes within window into a single merged domain event", async () => {
    const received: RealtimeInvalidationEvent[] = [];
    const unsub = subscribeRealtimeChannel(`owner:${OWNER_A}`, (e) => received.push(e));

    publishOwnerRealtimeEvent(OWNER_A, ["keuangan"], "tx_1");
    publishOwnerRealtimeEvent(OWNER_A, ["dokumen", "beranda"], "tx_2");
    publishOwnerRealtimeEvent(OWNER_A, ["keuangan"], "tx_3");

    await new Promise((r) => setTimeout(r, 220));

    expect(received.length).toBe(1);
    expect(received[0].domains.sort()).toEqual(["beranda", "dokumen", "keuangan"]);

    unsub?.();
  });

  it("enforces per-channel connection limit and cleans up properly on unsubscribe", () => {
    const unsubs: Array<() => void> = [];
    for (let i = 0; i < 10; i++) {
      const fn = subscribeRealtimeChannel(`owner:${OWNER_A}`, () => {});
      expect(fn).not.toBeNull();
      if (fn) unsubs.push(fn);
    }

    const eleventh = subscribeRealtimeChannel(`owner:${OWNER_A}`, () => {});
    expect(eleventh).toBeNull();

    unsubs[0]();
    const afterFree = subscribeRealtimeChannel(`owner:${OWNER_A}`, () => {});
    expect(afterFree).not.toBeNull();
    afterFree?.();
    for (let i = 1; i < unsubs.length; i++) unsubs[i]();

    expect(getRealtimeBusStats().totalConnections).toBe(0);
  });
});

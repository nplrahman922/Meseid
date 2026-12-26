import { describe, expect, it, spyOn } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import * as dbClient from "../../../src/db/client";
import { releaseStaleChannelConnectionAction } from "../../../src/modules/bot/actions/release-stale-channel-connection.action";

describe("Release Stale Channel Connection (Anti-42501 & Anti-P0001 Unit Suite)", () => {
  it("hanya menjalankan SELECT pada withSystemContext dan tidak menyentuh DELETE bila tidak ada baris lama", async () => {
    const sysSqlCalls: string[] = [];
    let ownerCtxCalled = false;

    const sysSpy = spyOn(dbClient, "withSystemContext").mockImplementation(async (fn: any) => {
      const fakeSysTx: any = async (strings: TemplateStringsArray) => {
        sysSqlCalls.push(strings.join(" "));
        return [];
      };
      return await fn(fakeSysTx);
    });
    const ownerSpy = spyOn(dbClient, "withOwnerContext").mockImplementation(async () => {
      ownerCtxCalled = true;
      return undefined as any;
    });

    try {
      const deleted = await releaseStaleChannelConnectionAction({
        channel: "telegram",
        externalAccountId: "8123456789",
        currentOwnerId: "11111111-1111-4111-8111-111111111111",
      });

      expect(deleted).toBe(0);
      expect(ownerCtxCalled).toBe(false);
      expect(sysSqlCalls.length).toBe(1);
      expect(sysSqlCalls[0]).toContain("SELECT cc.id, cc.owner_id, o.user_id");
      expect(sysSqlCalls[0]).not.toContain("DELETE FROM");
    } finally {
      sysSpy.mockRestore();
      ownerSpy.mockRestore();
    }
  });

  it("menghapus baris disconnected milik owner lama melalui withOwnerContext pemilik lama (RLS-compliant)", async () => {
    const deletedUnderOwners: Array<{ ownerId: string; userId: string; sql: string }> = [];

    const sysSpy = spyOn(dbClient, "withSystemContext").mockImplementation(async (fn: any) => {
      const fakeSysTx: any = async () => [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          owner_id: "22222222-2222-4222-8222-222222222222",
          user_id: "33333333-3333-4333-8333-333333333333",
        },
      ];
      return await fn(fakeSysTx);
    });

    const ownerSpy = spyOn(dbClient, "withOwnerContext").mockImplementation(
      async (ownerId: string, userId: string, fn: any) => {
        const fakeOwnerTx: any = async (strings: TemplateStringsArray) => {
          deletedUnderOwners.push({ ownerId, userId, sql: strings.join(" ") });
          return [];
        };
        return await fn(fakeOwnerTx);
      }
    );

    try {
      const deleted = await releaseStaleChannelConnectionAction({
        channel: "telegram",
        externalAccountId: "8123456789",
        currentOwnerId: "11111111-1111-4111-8111-111111111111",
      });

      expect(deleted).toBe(1);
      expect(deletedUnderOwners).toHaveLength(1);
      expect(deletedUnderOwners[0].ownerId).toBe("22222222-2222-4222-8222-222222222222");
      expect(deletedUnderOwners[0].userId).toBe("33333333-3333-4333-8333-333333333333");
      expect(deletedUnderOwners[0].sql).toContain("DELETE FROM channel_connections");
    } finally {
      sysSpy.mockRestore();
      ownerSpy.mockRestore();
    }
  });

  it("memastikan bot.controller.ts & execute-onboarding.action.ts tidak lagi memanggil DELETE channel_connections di dalam withSystemContext", () => {
    const botCtrl = fs.readFileSync(
      path.resolve(__dirname, "../../../src/modules/bot/bot.controller.ts"),
      "utf8"
    );
    const onboarding = fs.readFileSync(
      path.resolve(__dirname, "../../../src/modules/owner/onboarding/actions/execute-onboarding.action.ts"),
      "utf8"
    );

    expect(botCtrl).toContain("releaseStaleChannelConnectionAction");
    expect(botCtrl).not.toMatch(/withSystemContext[\s\S]{0,120}DELETE FROM channel_connections/);
    expect(onboarding).toContain("releaseStaleChannelConnectionAction");
    expect(onboarding).not.toMatch(/withSystemContext[\s\S]{0,120}DELETE FROM channel_connections/);
  });
});

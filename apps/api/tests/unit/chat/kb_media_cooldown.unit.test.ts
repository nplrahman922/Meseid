import { beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import {
  clearLocalKbMediaCooldowns,
  filterKbIdsByCooldown,
  isExplicitMediaRequest,
  markKbMediaSent,
} from "../../../src/modules/chat/pipeline/kb-media-cooldown.guard";

describe("KB Media Anti-Spam Cooldown Guard & Prompt Selektif", () => {
  const ownerA = "11111111-1111-4111-8111-111111111111";
  const ownerB = "22222222-2222-4222-8222-222222222222";
  const kbIntroId = "33333333-3333-4333-8333-333333333333";
  const kbPriceId = "44444444-4444-4444-8444-444444444444";

  beforeEach(() => {
    clearLocalKbMediaCooldowns({ disableRedis: true });
  });

  it("1. Mengizinkan kirim pertama kali lalu menahan duplikat dalam jendela cooldown untuk pelanggan yang sama", async () => {
    const t0 = 1_700_000_000_000;

    const first = await filterKbIdsByCooldown({
      ownerId: ownerA,
      channel: "whatsapp",
      chatScope: "6285246192300",
      userMessage: "halo siang kak sebenarnya apa sih itu meseid?",
      requestedKbIds: [kbIntroId],
      nowMs: t0,
    });
    expect(first.allowedKbIds).toEqual([kbIntroId]);
    expect(first.suppressedKbIds).toEqual([]);

    await markKbMediaSent({
      ownerId: ownerA,
      channel: "whatsapp",
      chatScope: "6285246192300",
      kbIds: [kbIntroId],
      ttlSeconds: 3600,
      nowMs: t0,
    });

    // 2 menit kemudian pelanggan tanya hal lain yang memicu kbIntroId lagi -> ditahan
    const second = await filterKbIdsByCooldown({
      ownerId: ownerA,
      channel: "whatsapp",
      chatScope: "6285246192300",
      userMessage: "What exactly is Meseid, or what platform are you offering?",
      requestedKbIds: [kbIntroId, kbPriceId],
      nowMs: t0 + 120_000,
    });
    expect(second.allowedKbIds).toEqual([kbPriceId]);
    expect(second.suppressedKbIds).toEqual([kbIntroId]);
    expect(second.bypassedByExplicitRequest).toBe(false);
  });

  it("2. Mengizinkan kirim ulang jika pelanggan secara eksplisit meminta foto/brosur/poster lagi", async () => {
    const t0 = 1_700_000_000_000;
    await markKbMediaSent({
      ownerId: ownerA,
      channel: "whatsapp",
      chatScope: "6285246192300",
      kbIds: [kbIntroId],
      ttlSeconds: 3600,
      nowMs: t0,
    });

    expect(isExplicitMediaRequest("boleh kirim fotonya lagi kak?")).toBe(true);
    expect(isExplicitMediaRequest("ada brosur atau poster produknya?")).toBe(true);
    expect(isExplicitMediaRequest("Mana kak gada kode qr nya ya?")).toBe(true);
    expect(isExplicitMediaRequest("minta qris pembayarannya dong")).toBe(true);
    expect(isExplicitMediaRequest("harga paketnya berapa ya kak?")).toBe(false);

    const explicit = await filterKbIdsByCooldown({
      ownerId: ownerA,
      channel: "whatsapp",
      chatScope: "6285246192300",
      userMessage: "boleh kirim ulang fotonya kak?",
      requestedKbIds: [kbIntroId],
      nowMs: t0 + 60_000,
    });
    expect(explicit.allowedKbIds).toEqual([kbIntroId]);
    expect(explicit.suppressedKbIds).toEqual([]);
    expect(explicit.bypassedByExplicitRequest).toBe(true);
  });

  it("3. Terisolasi penuh antar pelanggan (chatScope) dan antar tenant (ownerId), serta pulih setelah TTL berakhir", async () => {
    const t0 = 1_700_000_000_000;
    await markKbMediaSent({
      ownerId: ownerA,
      channel: "whatsapp",
      chatScope: "6285246192300",
      kbIds: [kbIntroId],
      ttlSeconds: 3600,
      nowMs: t0,
    });

    // Pelanggan berbeda di tenant yang sama -> tetap diizinkan
    const otherCustomer = await filterKbIdsByCooldown({
      ownerId: ownerA,
      channel: "whatsapp",
      chatScope: "6289999999999",
      userMessage: "apa itu meseid?",
      requestedKbIds: [kbIntroId],
      nowMs: t0 + 10_000,
    });
    expect(otherCustomer.allowedKbIds).toEqual([kbIntroId]);

    // Tenant berbeda -> tetap diizinkan
    const otherTenant = await filterKbIdsByCooldown({
      ownerId: ownerB,
      channel: "whatsapp",
      chatScope: "6285246192300",
      userMessage: "apa itu meseid?",
      requestedKbIds: [kbIntroId],
      nowMs: t0 + 10_000,
    });
    expect(otherTenant.allowedKbIds).toEqual([kbIntroId]);

    // Setelah > 60 menit -> pelanggan yang sama boleh menerima foto lagi
    const afterExpiry = await filterKbIdsByCooldown({
      ownerId: ownerA,
      channel: "whatsapp",
      chatScope: "6285246192300",
      userMessage: "apa itu meseid?",
      requestedKbIds: [kbIntroId],
      nowMs: t0 + 3601_000,
    });
    expect(afterExpiry.allowedKbIds).toEqual([kbIntroId]);
  });

  it("4. Panduan kb-media-guide.md bersifat selektif (bukan WAJIB SETIAP KALI) dan ukuran file <= 400 baris", () => {
    const guidePath = path.resolve(
      __dirname,
      "../../../src/adapters/ai/prompts/partials/kb-media-guide.md"
    );
    const guide = fs.readFileSync(guidePath, "utf8");
    expect(guide).toContain("LAMPIRAN FOTO KNOWLEDGE BASE");
    expect(guide).not.toContain("SETIAP KALI");
    expect(guide).toContain("HANYA JIKA topik utama");

    const guardPath = path.resolve(
      __dirname,
      "../../../src/modules/chat/pipeline/kb-media-cooldown.guard.ts"
    );
    const finalizerPath = path.resolve(
      __dirname,
      "../../../src/modules/chat/pipeline/reply-finalizer.ts"
    );
    expect(fs.readFileSync(guardPath, "utf8").split("\n").length).toBeLessThanOrEqual(400);
    expect(fs.readFileSync(finalizerPath, "utf8").split("\n").length).toBeLessThanOrEqual(400);
  });
});

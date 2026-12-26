import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { adminSql, withOwnerContext } from "../../../src/db/client";
import { verifyTelegramTokenController } from "../../../src/modules/bot/bot.controller";
import {
  formatTelegramVerifyErrorMessage,
  normalizeTelegramBotTokenInput,
} from "../../../src/modules/bot/helpers/telegram-token-input.helper";

describe("Telegram Token Verification Hardening & Conflict Guard", () => {
  it("1. Berkas bot.controller.ts, telegram-token-input.helper.ts & auth.controller.ts mematuhi AGENTS.md (< 400 baris)", () => {
    for (const rel of [
      "../../../src/modules/auth/auth.controller.ts",
      "../../../src/modules/bot/bot.controller.ts",
      "../../../src/modules/bot/helpers/telegram-token-input.helper.ts",
    ]) {
      const lines = fs.readFileSync(path.resolve(__dirname, rel), "utf8").split("\n").length;
      expect(lines).toBeLessThanOrEqual(400);
    }
  });

  it("2. normalizeTelegramBotTokenInput mengekstrak token dari pesan BotFather & menolak username/format invalid", () => {
    const pastedBotFather =
      "Use this token to access the HTTP API:\n7123456789:AAHxyz_1234567890-abcdefGHIJKL\nKeep your token secure!";
    const ok = normalizeTelegramBotTokenInput(pastedBotFather);
    expect(ok.token).toBe("7123456789:AAHxyz_1234567890-abcdefGHIJKL");
    expect(ok.botIdPrefix).toBe("7123456789");

    const usernameErr = normalizeTelegramBotTokenInput("@my_cool_bot");
    expect(usernameErr.token).toBeNull();
    expect(usernameErr.reasonCode).toBe("USERNAME_INSTEAD_OF_TOKEN");

    const badErr = normalizeTelegramBotTokenInput("bukan-token-valid");
    expect(badErr.token).toBeNull();
    expect(badErr.reasonCode).toBe("INVALID_TOKEN_FORMAT");

    expect(formatTelegramVerifyErrorMessage("Unauthorized")).toContain("@BotFather");
  });

  it("3. verifyTelegramTokenController mengembalikan 400 untuk format invalid dan 409 jika bot sudah terikat owner lain", async () => {
    const [existingTg] = await adminSql<{ owner_id: string; external_account_id: string }[]>`
      SELECT owner_id, external_account_id
      FROM channel_connections
      WHERE channel = 'telegram'
      LIMIT 1;
    `;
    const [otherOwner] = await adminSql<{ id: string; user_id: string }[]>`
      SELECT id, user_id FROM owners
      WHERE (${!existingTg} OR id != ${existingTg?.owner_id || "00000000-0000-0000-0000-000000000001"}::uuid)
      LIMIT 1;
    `;

    const badSet: { status?: number | string } = {};
    const badRes: any = await verifyTelegramTokenController({
      body: { token: "@EnB9e_bot" },
      owner: { id: otherOwner?.id || "00000000-0000-0000-0000-000000000002" },
      runOwnerTx: async (fn) =>
        withOwnerContext(
          otherOwner?.id || "00000000-0000-0000-0000-000000000002",
          otherOwner?.user_id || null,
          fn
        ),
      set: badSet,
    });
    expect(badSet.status).toBe(400);
    expect(badRes.error).toBe("INVALID_TELEGRAM_TOKEN");

    if (existingTg && otherOwner) {
      const existingBotId = existingTg.external_account_id.split(":")[0].replace(/[^0-9]/g, "");
      if (existingBotId.length >= 6) {
        const conflictSet: { status?: number | string } = {};
        const conflictRes: any = await verifyTelegramTokenController({
          body: { token: `${existingBotId}:AAFakeSecretTokenValue1234567890` },
          owner: { id: otherOwner.id },
          runOwnerTx: (fn) => withOwnerContext(otherOwner.id, otherOwner.user_id, fn),
          set: conflictSet,
        });
        expect(conflictSet.status).toBe(409);
        expect(conflictRes.error).toBe("CHANNEL_CONFLICT");
      }
    }
  });
});

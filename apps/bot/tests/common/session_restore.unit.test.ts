import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { restoreWhatsAppSessionsFromDb } from '../../src/whatsapp/session/restore-whatsapp-sessions';
import { restoreTelegramBotsFromDb } from '../../src/telegram/session/restore-telegram-bots';

describe('Bot Startup Auto-Restore Sessions (Fail-Closed Multi-Tenant)', () => {
  it('restoreWhatsAppSessionsFromDb mengabaikan sesi non-owner (seperti default) & sesi tanpa kredensial', async () => {
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'meseid-wa-restore-'));
    const validSessionId = 'owner_11111111_2222_4333_8444_555555555555';
    const missingCredsSessionId = 'owner_aaaaaaaa_bbbb_4ccc_8ddd_eeeeeeeeeeee';

    fs.mkdirSync(path.join(tmpBase, `session_${validSessionId}`), { recursive: true });
    fs.writeFileSync(path.join(tmpBase, `session_${validSessionId}`, 'creds.json'), '{}', 'utf8');

    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          data: {
            whatsapp: [
              { ownerId: 'legacy', sessionId: 'default', externalAccountId: '628000' },
              { ownerId: '11111111-2222-4333-8444-555555555555', sessionId: validSessionId, externalAccountId: '628111' },
              { ownerId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', sessionId: missingCredsSessionId, externalAccountId: '628222' },
            ],
            telegram: [],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    const restored: Array<{ sessionId: string; ownerId?: string }> = [];
    try {
      const count = await restoreWhatsAppSessionsFromDb({
        baseSessionPath: tmpBase,
        getOrCreateSession: async (sessionId, ownerId) => {
          restored.push({ sessionId, ownerId });
        },
      });

      assert.equal(count, 1);
      assert.deepEqual(restored, [
        { sessionId: validSessionId, ownerId: '11111111-2222-4333-8444-555555555555' },
      ]);
    } finally {
      globalThis.fetch = prevFetch;
      fs.rmSync(tmpBase, { recursive: true, force: true });
    }
  });

  it('restoreTelegramBotsFromDb hanya mendaftarkan bot yang belum aktif (idempotent)', async () => {
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          data: {
            whatsapp: [],
            telegram: [
              { ownerId: 'o1', botId: 'bot-already-active', token: 'tok-1', sessionRef: 'tg_o1' },
              { ownerId: 'o2', botId: 'bot-new', token: 'tok-2', sessionRef: 'tg_o2' },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    const registered: string[] = [];
    try {
      const count = await restoreTelegramBotsFromDb({
        hasBot: (id) => id === 'bot-already-active',
        registerBot: async (cfg) => {
          registered.push(cfg.botId);
        },
      });

      assert.equal(count, 1);
      assert.deepEqual(registered, ['bot-new']);
    } finally {
      globalThis.fetch = prevFetch;
    }
  });
});

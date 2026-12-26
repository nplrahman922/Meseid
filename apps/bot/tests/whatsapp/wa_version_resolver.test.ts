import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { WaVersionResolver, type WaVersionTuple } from '../../src/whatsapp/session/wa-version.resolver';
import { ConnectionEventHandler } from '../../src/whatsapp/events/connection.handler';
import type { WhatsAppSessionEntry } from '../../src/whatsapp/session/session.types';

describe('WhatsApp Web Version Resolver & 405 Self-Healing', () => {
  it('1. Mengambil versi dari fetchLatestWaWebVersion, meng-cache sesuai TTL, dan single-flight saat paralel', async () => {
    let now = 1_000_000;
    let fetchCalls = 0;

    const resolver = new WaVersionResolver({
      cacheTtlMs: 60_000,
      nowFn: () => now,
    });

    const fetchers = {
      fetchLatestWaWebVersion: async () => {
        fetchCalls++;
        await new Promise((r) => setTimeout(r, 15));
        return { version: [2, 3000, 1056653580] as WaVersionTuple, isLatest: true };
      },
    };

    // Dua panggilan paralel hanya menembak web.whatsapp.com 1 kali (single-flight)
    const [v1, v2] = await Promise.all([resolver.resolve(fetchers), resolver.resolve(fetchers)]);
    assert.deepEqual(v1, [2, 3000, 1056653580]);
    assert.deepEqual(v2, [2, 3000, 1056653580]);
    assert.equal(fetchCalls, 1);

    // Dalam jendela TTL, tetap hit cache tanpa fetch ulang
    now += 30_000;
    const v3 = await resolver.resolve(fetchers);
    assert.deepEqual(v3, [2, 3000, 1056653580]);
    assert.equal(fetchCalls, 1);

    // Setelah TTL lewat, ambil versi baru
    now += 40_000;
    const v4 = await resolver.resolve(fetchers);
    assert.deepEqual(v4, [2, 3000, 1056653580]);
    assert.equal(fetchCalls, 2);
  });

  it('2. Invalidate cache memaksa pengambilan versi baru (simulasi auto-heal setelah error 405)', async () => {
    let currentRemote: WaVersionTuple = [2, 3000, 1043857760];
    let fetchCalls = 0;
    const resolver = new WaVersionResolver({ cacheTtlMs: 6 * 60 * 60 * 1000 });

    const fetchers = {
      fetchLatestWaWebVersion: async () => {
        fetchCalls++;
        return { version: currentRemote, isLatest: true };
      },
    };

    assert.deepEqual(await resolver.resolve(fetchers), [2, 3000, 1043857760]);
    assert.equal(fetchCalls, 1);

    // WhatsApp merilis versi baru dan memutus sesi lama dengan 405 -> cache di-invalidate
    currentRemote = [2, 3000, 1056653580];
    resolver.invalidate('disconnect 405');

    assert.deepEqual(await resolver.resolve(fetchers), [2, 3000, 1056653580]);
    assert.equal(fetchCalls, 2);
  });

  it('3. Fallback aman ke lastKnownGoodVersion atau fetchLatestBaileysVersion saat web.whatsapp.com gagal', async () => {
    let now = 1_000_000;
    let shouldFail = false;
    const resolver = new WaVersionResolver({
      cacheTtlMs: 60_000,
      fallbackTtlMs: 10_000,
      nowFn: () => now,
    });

    const first = await resolver.resolve({
      fetchLatestWaWebVersion: async () => {
        if (shouldFail) throw new Error('ECONNRESET');
        return { version: [2, 3000, 1056653580] as WaVersionTuple, isLatest: true };
      },
      fetchLatestBaileysVersion: async () => ({
        version: [2, 3000, 1043857760] as WaVersionTuple,
        isLatest: true,
      }),
    });
    assert.deepEqual(first, [2, 3000, 1056653580]);

    // Saat TTL habis dan web.whatsapp.com sedang gangguan, pertahankan lastKnownGoodVersion
    now += 70_000;
    shouldFail = true;
    const second = await resolver.resolve({
      fetchLatestWaWebVersion: async () => {
        throw new Error('ECONNRESET');
      },
      fetchLatestBaileysVersion: async () => ({
        version: [2, 3000, 1043857760] as WaVersionTuple,
        isLatest: true,
      }),
    });
    assert.deepEqual(second, [2, 3000, 1056653580]);

    // Pada resolver baru tanpa lastKnownGoodVersion, fallback ke fetchLatestBaileysVersion
    const coldResolver = new WaVersionResolver();
    const third = await coldResolver.resolve({
      fetchLatestWaWebVersion: async () => {
        throw new Error('ENOTFOUND');
      },
      fetchLatestBaileysVersion: async () => ({
        version: [2, 3000, 1043857760] as WaVersionTuple,
        isLatest: true,
      }),
    });
    assert.deepEqual(third, [2, 3000, 1043857760]);
  });

  it('4. ConnectionEventHandler otomatis memicu invalidasi cache versi saat menerima disconnect kode 405', () => {
    const ev = new EventEmitter();
    const entry: WhatsAppSessionEntry = {
      sessionId: 'owner_test_405',
      sock: {
        ev: {
          on: (event: string, handler: any) => ev.on(event, handler),
          off: (event: string, handler: any) => ev.off(event, handler),
          removeAllListeners: (event?: string) => ev.removeAllListeners(event),
        },
        user: {},
        end: () => {},
      } as any,
      config: { sessionId: 'owner_test_405' },
      status: 'connecting',
      storage: 'redis',
      isRegistered: false,
      reconnectAttempts: 0,
      isDestroyed: false,
    };

    let rejectedCode: number | null = null;
    ConnectionEventHandler.attach(entry, { loggedOut: 401, restartRequired: 515 }, {
      onReconnect: async () => {},
      isShuttingDown: () => false,
      onVersionRejected: (code) => {
        rejectedCode = code;
      },
    });

    ev.emit('connection.update', {
      connection: 'close',
      lastDisconnect: { error: { output: { statusCode: 405 } } },
    });

    assert.equal(rejectedCode, 405);
  });
});

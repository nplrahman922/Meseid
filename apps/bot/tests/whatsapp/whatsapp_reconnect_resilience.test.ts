import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import {
  ReconnectCoordinator,
  classifyDisconnectDecision,
  computeReconnectDelayMs,
} from '../../src/whatsapp/session/reconnect-coordinator';
import { SessionWatchdog } from '../../src/whatsapp/session/session-watchdog';
import { ConnectionEventHandler } from '../../src/whatsapp/events/connection.handler';
import { OutboundSender } from '../../src/whatsapp/dispatch/outbound.sender';
import { sessionRegistry } from '../../src/whatsapp/session/session.registry';
import { apiClient } from '../../src/whatsapp/models/api.client';
import type { WhatsAppSessionEntry } from '../../src/whatsapp/session/session.types';

const DISCONNECT_REASONS = {
  loggedOut: 401,
  restartRequired: 515,
  timedOut: 408,
  connectionClosed: 428,
  connectionReplaced: 440,
};

function makeEntry(overrides?: Partial<WhatsAppSessionEntry>): {
  entry: WhatsAppSessionEntry;
  ev: EventEmitter;
} {
  const ev = new EventEmitter();
  const entry: WhatsAppSessionEntry = {
    sessionId: 'owner_test_tenant_123',
    sock: {
      ev: {
        on: (event: string, handler: any) => ev.on(event, handler),
        off: (event: string, handler: any) => ev.off(event, handler),
        removeAllListeners: (event?: string) => ev.removeAllListeners(event),
      },
      user: undefined,
      end: () => {},
    } as any,
    config: { sessionId: 'owner_test_tenant_123' },
    status: 'connecting',
    storage: 'redis',
    isRegistered: false,
    reconnectAttempts: 0,
    isDestroyed: false,
    ...overrides,
  };
  return { entry, ev };
}

describe('WhatsApp Auto-Reconnect Resilience & Server Unlink Detection (TC-REC-01..10)', () => {
  it('TC-REC-01: Sesi isRegistered=true yang masih connecting & phoneNumber=undefined tetap backoff_reconnect saat 408', () => {
    const { entry, ev } = makeEntry({
      status: 'connecting',
      phoneNumber: undefined,
      isRegistered: true,
    });

    ConnectionEventHandler.attach(entry, DISCONNECT_REASONS, {
      onReconnect: async () => {},
      isShuttingDown: () => false,
    });

    ev.emit('connection.update', {
      connection: 'close',
      lastDisconnect: { error: { output: { statusCode: 408 } } },
    });

    assert.equal(entry.status, 'close');
    assert.ok(entry.reconnectTimer !== undefined, 'Harus menjadwalkan timer auto-reconnect');
    assert.equal(entry.reconnectAttempts, 1);
    clearTimeout(entry.reconnectTimer);
  });

  it('TC-REC-02: Sesi belum paired (isRegistered=false, qr_ready) menahan auto-reconnect saat 408', () => {
    const { entry, ev } = makeEntry({
      status: 'qr_ready',
      phoneNumber: undefined,
      isRegistered: false,
    });

    ConnectionEventHandler.attach(entry, DISCONNECT_REASONS, {
      onReconnect: async () => {},
      isShuttingDown: () => false,
    });

    ev.emit('connection.update', {
      connection: 'close',
      lastDisconnect: { error: { output: { statusCode: 408 } } },
    });

    assert.equal(entry.status, 'close');
    assert.equal(entry.reconnectTimer, undefined);
    assert.equal(entry.reconnectAttempts, 0);
  });

  it('TC-REC-03: Kode 515 (restartRequired) tetap memicu immediate_reconnect 500ms meski isRegistered=false', () => {
    const { entry } = makeEntry({ status: 'qr_ready', isRegistered: false });
    const decision = classifyDisconnectDecision(entry, 515, DISCONNECT_REASONS);
    assert.equal(decision.action, 'immediate_reconnect');
    assert.equal(computeReconnectDelayMs('immediate_reconnect', 0), 500);
  });

  it('TC-REC-04: Pemutusan dari HP saat online (401 / 403) menghentikan timer, clearSession, dan notify API', async () => {
    const { entry, ev } = makeEntry({
      status: 'open',
      phoneNumber: '6281385266775',
      isRegistered: true,
    });
    let cleared = false;
    let notified = '';
    entry.clearSession = async () => {
      cleared = true;
    };

    const origNotify = apiClient.notifyWhatsAppLoggedOut;
    apiClient.notifyWhatsAppLoggedOut = async (sId) => {
      notified = sId;
      return true;
    };

    try {
      ConnectionEventHandler.attach(entry, DISCONNECT_REASONS, {
        onReconnect: async () => {},
        isShuttingDown: () => false,
      });

      ev.emit('connection.update', {
        connection: 'close',
        lastDisconnect: { error: { output: { statusCode: 403 } } },
      });

      await new Promise((r) => setTimeout(r, 30));
      assert.equal(entry.status, 'logged_out');
      assert.equal(entry.isRegistered, false);
      assert.equal(entry.reconnectTimer, undefined);
      assert.equal(cleared, true);
      assert.equal(notified, 'owner_test_tenant_123');
    } finally {
      apiClient.notifyWhatsAppLoggedOut = origNotify;
    }
  });

  it('TC-REC-05: Sesi isRegistered=true yg ditolak 401 saat reconnect langsung menjadi logged_out', async () => {
    const { entry, ev } = makeEntry({
      status: 'connecting',
      phoneNumber: undefined,
      isRegistered: true,
    });
    let cleared = false;
    entry.clearSession = async () => {
      cleared = true;
    };
    const origNotify = apiClient.notifyWhatsAppLoggedOut;
    apiClient.notifyWhatsAppLoggedOut = async () => true;

    try {
      ConnectionEventHandler.attach(entry, DISCONNECT_REASONS, {
        onReconnect: async () => {},
        isShuttingDown: () => false,
      });

      ev.emit('connection.update', {
        connection: 'close',
        lastDisconnect: { error: { output: { statusCode: 401 } } },
      });

      await new Promise((r) => setTimeout(r, 30));
      assert.equal(entry.status, 'logged_out');
      assert.equal(entry.isRegistered, false);
      assert.equal(cleared, true);
    } finally {
      apiClient.notifyWhatsAppLoggedOut = origNotify;
    }
  });

  it('TC-REC-06: Event qr baru pada sesi isRegistered=true menandakan unpair WA, notify API tanpa clearSession', async () => {
    const { entry, ev } = makeEntry({
      status: 'connecting',
      phoneNumber: '6281385266775',
      isRegistered: true,
    });
    let cleared = false;
    let notified = '';
    entry.clearSession = async () => {
      cleared = true;
    };
    const origNotify = apiClient.notifyWhatsAppLoggedOut;
    apiClient.notifyWhatsAppLoggedOut = async (sId) => {
      notified = sId;
      return true;
    };

    try {
      ConnectionEventHandler.attach(entry, DISCONNECT_REASONS, {
        onReconnect: async () => {},
        isShuttingDown: () => false,
      });

      ev.emit('connection.update', { qr: 'MOCK_NEW_QR_DATA' });
      await new Promise((r) => setTimeout(r, 30));

      assert.equal(entry.status, 'qr_ready');
      assert.equal(entry.qr, 'MOCK_NEW_QR_DATA');
      assert.equal(entry.isRegistered, false);
      assert.equal(entry.phoneNumber, undefined);
      assert.equal(notified, 'owner_test_tenant_123');
      assert.equal(cleared, false, 'Kunci soket QR baru tidak boleh dihapus agar siap di-scan');
    } finally {
      apiClient.notifyWhatsAppLoggedOut = origNotify;
    }
  });

  it('TC-REC-07: Konflik Meseid berhenti total (halt_conflict) sedangkan stream 440 memakai slow backoff', () => {
    const { entry: conflictEntry } = makeEntry({ status: 'conflict', isRegistered: true });
    assert.equal(classifyDisconnectDecision(conflictEntry, 408, DISCONNECT_REASONS).action, 'halt_conflict');

    const { entry: streamEntry } = makeEntry({ status: 'connecting', isRegistered: true });
    const d440 = classifyDisconnectDecision(streamEntry, 440, DISCONNECT_REASONS);
    assert.equal(d440.action, 'slow_backoff_reconnect');
    assert.ok(computeReconnectDelayMs('slow_backoff_reconnect', 0, () => 0.5) >= 30_000);
  });

  it('TC-REC-08: Perhitungan backoff naik bertahap hingga slow-poll 5 menit dan reset ke 0 saat open', () => {
    const d0 = computeReconnectDelayMs('backoff_reconnect', 0, () => 0.5); // 1.0x
    const d2 = computeReconnectDelayMs('backoff_reconnect', 2, () => 0.5);
    const d11 = computeReconnectDelayMs('backoff_reconnect', 11, () => 0.5);
    assert.equal(d0, 3_000);
    assert.equal(d2, 12_000);
    assert.equal(d11, 300_000);

    const { entry, ev } = makeEntry({ status: 'connecting', isRegistered: true, reconnectAttempts: 5 });
    ConnectionEventHandler.attach(entry, DISCONNECT_REASONS, {
      onReconnect: async () => {},
      isShuttingDown: () => false,
    });
    ev.emit('connection.update', { connection: 'open' });
    assert.equal(entry.status, 'open');
    assert.equal(entry.reconnectAttempts, 0);
  });

  it('TC-REC-09: Single-flight mutex mencegah balapan reconnect dan melepas lock meski throw error', async () => {
    const coord = new ReconnectCoordinator();
    let execCount = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });

    const p1 = coord.executeSingleFlight('s1', async () => {
      execCount++;
      await gate;
    });
    const p2 = coord.executeSingleFlight('s1', async () => {
      execCount++;
    });
    const p3 = coord.executeSingleFlight('s1', async () => {
      execCount++;
    });

    assert.equal(coord.isReconnecting('s1'), true);
    release();
    await Promise.all([p1, p2, p3]);
    assert.equal(execCount, 1);
    assert.equal(coord.isReconnecting('s1'), false);

    let fallbackCalled = false;
    await assert.rejects(() =>
      coord.executeSingleFlight(
        's1',
        async () => {
          throw new Error('Redis timeout');
        },
        () => {
          fallbackCalled = true;
        }
      )
    );
    assert.equal(fallbackCalled, true);
    assert.equal(coord.isReconnecting('s1'), false);
  });

  it('TC-REC-10: Watchdog membangunkan sesi close terdaftar & OutboundSender memicu wakeup non-logged-out', async () => {
    const { entry: z1 } = makeEntry({ sessionId: 'zombie_reg', status: 'close', isRegistered: true });
    const { entry: z2 } = makeEntry({ sessionId: 'logged_out_s', status: 'logged_out', isRegistered: false });
    const { entry: z3 } = makeEntry({ sessionId: 'qr_s', status: 'qr_ready', isRegistered: false });

    const revived: string[] = [];
    const matched = SessionWatchdog.scanEntries([z1, z2, z3], {
      isShuttingDown: () => false,
      isReconnecting: () => false,
      onTriggerReconnect: (e) => revived.push(e.sessionId),
    });
    assert.deepEqual(matched, ['zombie_reg']);
    assert.deepEqual(revived, ['zombie_reg']);

    let wokenSession = '';
    sessionRegistry.set('zombie_reg', z1);
    OutboundSender.registerWakeupHandler((sId) => {
      wokenSession = sId;
    });
    try {
      const sendRes = await OutboundSender.sendMessage({
        session_id: 'zombie_reg',
        recipient_id: '6281385266775',
        message: 'Tes pengingat',
      });
      assert.equal(sendRes.success, false);
      assert.equal(wokenSession, 'zombie_reg');
    } finally {
      sessionRegistry.delete('zombie_reg');
      OutboundSender.registerWakeupHandler(() => {});
    }
  });
});

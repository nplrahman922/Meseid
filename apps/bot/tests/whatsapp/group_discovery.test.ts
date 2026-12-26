import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { GroupDiscoveryHandler } from '../../src/whatsapp/events/group-discovery.handler';
import { apiClient } from '../../src/whatsapp/models/api.client';
import { whatsAppRouter } from '../../src/whatsapp/router';
import { chatController } from '../../src/whatsapp/controllers/chat.controller';
import type { WhatsAppSessionEntry } from '../../src/whatsapp/session/session.types';

describe('WhatsApp Group Auto-Discovery & Owner DM Routing', () => {
  it('fetchParticipatingGroups mengekstrak seluruh grup @g.us dan mengabaikan non-grup', async () => {
    const fakeSock: any = {
      groupFetchAllParticipating: async () => ({
        '120363001@g.us': { id: '120363001@g.us', subject: 'Grup Tim Internal' },
        '120363002@g.us': { id: '120363002@g.us', subject: 'Grup Reseller Lama' },
        '6281234@s.whatsapp.net': { id: '6281234@s.whatsapp.net', subject: 'Bukan Grup' },
      }),
    };

    const groups = await GroupDiscoveryHandler.fetchParticipatingGroups(fakeSock);
    assert.equal(groups.length, 2);
    assert.deepEqual(groups, [
      { id: '120363001@g.us', subject: 'Grup Tim Internal' },
      { id: '120363002@g.us', subject: 'Grup Reseller Lama' },
    ]);
  });

  it('groups.upsert dan group-participants.update (re-invite LID/objek Baileys v7) langsung menyinkronkan grup ke API', async () => {
    const ev = new EventEmitter();
    const syncedPayloads: any[] = [];
    const origSync = apiClient.syncWhatsAppGroups.bind(apiClient);
    (apiClient as any).syncWhatsAppGroups = async (payload: any) => {
      syncedPayloads.push(payload);
      return true;
    };

    try {
      const fakeSock: any = {
        ev,
        user: { id: '6281522849183:12@s.whatsapp.net', lid: '9988776655@lid' },
        groupMetadata: async (jid: string) => ({
          id: jid,
          subject: 'Grup Re-Invite Owner',
          participants: [],
        }),
      };

      const entry: WhatsAppSessionEntry = {
        sessionId: 'owner_11111111_2222_3333_4444_555555555555',
        sock: fakeSock,
        config: {
          sessionId: 'owner_11111111_2222_3333_4444_555555555555',
          ownerId: '11111111-2222-3333-4444-555555555555',
        },
        status: 'open',
        storage: 'redis',
        isRegistered: true,
        phoneNumber: '6281522849183',
        reconnectAttempts: 0,
      };

      GroupDiscoveryHandler.attach(entry);

      // 1. Event groups.upsert (undangan grup baru)
      ev.emit('groups.upsert', [{ id: '120363111@g.us', subject: 'Grup Baru' }]);
      await new Promise((r) => setTimeout(r, 20));

      // 2. Event group-participants.update (re-invite grup lama dengan objek peserta @lid Baileys v7)
      ev.emit('group-participants.update', {
        id: '120363222@g.us',
        action: 'add',
        participants: [{ id: '9988776655@lid' }],
      });
      await new Promise((r) => setTimeout(r, 20));

      assert.equal(syncedPayloads.length, 2);
      assert.equal(syncedPayloads[0].groups[0].id, '120363111@g.us');
      assert.equal(syncedPayloads[0].groups[0].subject, 'Grup Baru');
      assert.equal(syncedPayloads[1].groups[0].id, '120363222@g.us');
      assert.equal(syncedPayloads[1].groups[0].subject, 'Grup Re-Invite Owner');
    } finally {
      (apiClient as any).syncWhatsAppGroups = origSync;
    }
  });

  it('sapaan natural "halo" di DM diteruskan ke chatController (tidak dibajak menu /start)', async () => {
    let forwardedText = '';
    const origHandleText = chatController.handleTextMessage.bind(chatController);
    (chatController as any).handleTextMessage = async (
      _sock: any,
      _msg: any,
      text: string
    ) => {
      forwardedText = text;
    };

    try {
      const fakeSock: any = {
        sendMessage: async () => {
          assert.fail('Sapaan natural "halo" tidak boleh dibajak commandController.handleStart');
        },
      };

      await whatsAppRouter.handleUpsert(
        fakeSock,
        {
          type: 'notify',
          messages: [
            {
              key: {
                fromMe: false,
                remoteJid: '6281385266775@s.whatsapp.net',
                id: 'MSG_HALO_OWNER_01',
              },
              pushName: 'Owner',
              message: { conversation: 'halo' },
            },
          ],
        } as any,
        'owner_test',
        '6281522849183',
        true
      );

      assert.equal(forwardedText, 'halo');
    } finally {
      (chatController as any).handleTextMessage = origHandleText;
    }
  });
});

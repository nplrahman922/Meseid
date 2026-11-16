import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JidPhoneResolver } from '../../src/whatsapp/resolvers/jid-phone.resolver';
import { GroupMetadataCache } from '../../src/whatsapp/resolvers/group-metadata.cache';
import { InboundMentionNormalizer } from '../../src/whatsapp/formatters/inbound-mention.normalizer';
import { OutboundMentionBuilder } from '../../src/whatsapp/formatters/outbound-mention.builder';
import { WhatsAppGroupContextExtractor } from '../../src/whatsapp/formatters/group-context.extractor';
import { chatController } from '../../src/whatsapp/controllers/chat.controller';
import { apiClient } from '../../src/whatsapp/models/api.client';
import type { WASocket, WAMessage } from '../../src/whatsapp/baileys.loader';

describe('WhatsApp LID Resolution & Mention Tagging Suite', () => {
  beforeEach(() => {
    JidPhoneResolver.clearCache();
    GroupMetadataCache.clear();
  });

  it('JidPhoneResolver harus menyelesaikan @lid melalui participantAlt, lidMapping, dan groupMetadata', async () => {
    const mockSock = {
      signalRepository: {
        lidMapping: {
          getPNForLID: async (lid: string) =>
            lid.startsWith('111222333') ? '628123456789:0@s.whatsapp.net' : null,
        },
      },
      groupMetadata: async () => ({
        subject: 'Grup Toko',
        participants: [
          {
            id: '444555666@lid',
            lid: '444555666@lid',
            phoneNumber: '628987654321@s.whatsapp.net',
            notify: 'Siti',
          },
          {
            id: '777888999@lid',
            lid: '777888999@lid',
            notify: 'Anonim Privasi',
          },
        ],
      }),
    } as unknown as WASocket;

    // 1. Dari participantAlt Baileys v7
    const viaAlt = await JidPhoneResolver.resolve(mockSock, '275479923789886@lid', {
      remoteJid: '120363@g.us',
      altJid: '628111222333@s.whatsapp.net',
    });
    assert.equal(viaAlt.senderId, '628111222333');
    assert.equal(viaAlt.phoneJid, '628111222333@s.whatsapp.net');

    // 2. Dari signalRepository.lidMapping
    const viaSignal = await JidPhoneResolver.resolve(mockSock, '111222333@lid', {
      remoteJid: '120363@g.us',
    });
    assert.equal(viaSignal.senderId, '628123456789');
    assert.equal(viaSignal.phoneJid, '628123456789@s.whatsapp.net');

    // 3. Dari groupMetadata.participants[].phoneNumber
    const viaGroupMeta = await JidPhoneResolver.resolve(mockSock, '444555666@lid', {
      remoteJid: '120363@g.us',
    });
    assert.equal(viaGroupMeta.senderId, '628987654321');
    assert.equal(viaGroupMeta.phoneJid, '628987654321@s.whatsapp.net');
    assert.equal(viaGroupMeta.displayName, 'Siti');

    // 4. Fallback aman saat nomor disembunyikan privasi WhatsApp
    const noPn = await JidPhoneResolver.resolve(mockSock, '777888999@lid', {
      remoteJid: '120363@g.us',
    });
    assert.equal(noPn.senderId, '777888999');
    assert.equal(noPn.phoneJid, undefined);
    assert.equal(noPn.displayName, 'Anonim Privasi');
  });

  it('InboundMentionNormalizer harus mengubah @LID bot menjadi @Asisten dan @LID peserta lain ke nomor/nama', async () => {
    const mockSock = {
      user: { id: '6281522849183:0@s.whatsapp.net', lid: '275479923789886:12@lid' },
      groupMetadata: async () => ({
        subject: 'Grup Tim',
        participants: [
          { id: '444555666@lid', phoneNumber: '628999000111@s.whatsapp.net', notify: 'Budi' },
        ],
      }),
    } as unknown as WASocket;

    const normalized = await InboundMentionNormalizer.normalize({
      sock: mockSock,
      text: '@275479923789886 tolong cek pesan @444555666',
      remoteJid: '120363@g.us',
      botPhoneNumber: '6281522849183',
      mentionedJids: ['275479923789886@lid', '444555666@lid'],
    });

    assert.equal(normalized, '@Asisten tolong cek pesan @628999000111');
  });

  it('OutboundMentionBuilder harus men-tag nomor telepon asli, mencegah kebocoran ID bot, dan fallback ke @lid bila PN tersembunyi', () => {
    // 1. Moderasi dengan sender PN hasil resolusi dari @lid
    const modBuilt = OutboundMentionBuilder.build({
      isGroup: true,
      text: '⚠️ Peringatan untuk @Tamu: Jaga etika!',
      sender: {
        rawJid: '999888777@lid',
        senderId: '628111222333',
        phoneNumber: '628111222333',
        phoneJid: '628111222333@s.whatsapp.net',
      },
      botIdentifiers: ['275479923789886', '6281522849183'],
    });
    assert.equal(modBuilt.text, '⚠️ Peringatan untuk @628111222333: Jaga etika!');
    assert.deepEqual(modBuilt.mentions, ['628111222333@s.whatsapp.net']);

    // 2. Membersihkan ID bot jika sempat bocor dari AI + ubah mention peserta LID ke PN
    const aiReplyBuilt = OutboundMentionBuilder.build({
      isGroup: true,
      text: 'Pesan melalui tag @275479923789886 diterima, info diteruskan ke @444555666.',
      sender: {
        rawJid: '111222333@lid',
        senderId: '628111222333',
        phoneNumber: '628111222333',
        phoneJid: '628111222333@s.whatsapp.net',
      },
      botIdentifiers: ['275479923789886', '6281522849183'],
      participants: [
        { id: '444555666@lid', phoneNumber: '628999000111@s.whatsapp.net', displayName: 'Budi' },
      ],
    });
    assert.equal(
      aiReplyBuilt.text,
      'Pesan melalui tag @Asisten diterima, info diteruskan ke @628999000111.'
    );
    assert.ok(aiReplyBuilt.mentions?.includes('628999000111@s.whatsapp.net'));
    assert.ok(aiReplyBuilt.mentions?.includes('628111222333@s.whatsapp.net'));

    // 3. Fallback bila PN tidak tersedia -> tetap pasangkan @lid dengan <lid>@lid
    const lidFallback = OutboundMentionBuilder.build({
      isGroup: true,
      text: '⚠️ Peringatan untuk @Anonim: Harap patuhi aturan.',
      sender: {
        rawJid: '777888999@lid',
        senderId: '777888999',
      },
    });
    assert.equal(lidFallback.text, '⚠️ Peringatan untuk @777888999: Harap patuhi aturan.');
    assert.deepEqual(lidFallback.mentions, ['777888999@lid']);
  });

  it('Alur terintegrasi ChatController + GroupContextExtractor harus mengenali mention LID bot, resolve PN pengirim, dan men-tag nomor asli', async () => {
    const origSend = apiClient.sendInboundMessage;
    const sentMessages: Array<{ payload: any; options: any }> = [];
    let capturedApiPayload: any;

    const mockSock = {
      user: { id: '6281522849183:0@s.whatsapp.net', lid: '275479923789886:1@lid' },
      groupMetadata: async () => ({ subject: 'Grup Owner', participants: [] }),
      readMessages: async () => {},
      sendPresenceUpdate: async () => {},
      sendMessage: async (_jid: string, payload: any, options: any) => {
        sentMessages.push({ payload, options });
      },
    } as unknown as WASocket;

    const lidGroupPhotoMsg: WAMessage = {
      key: {
        id: 'wa-lid-1',
        remoteJid: '120363999@g.us',
        participant: '999111222@lid',
        participantAlt: '628555666777@s.whatsapp.net',
        fromMe: false,
      } as any,
      pushName: 'Owner',
      message: {
        imageMessage: {
          caption: '@275479923789886 cek struk',
          contextInfo: {
            mentionedJid: ['275479923789886@lid'],
          },
        },
      },
    };

    try {
      apiClient.sendInboundMessage = async (p) => {
        capturedApiPayload = p;
        return { status: 'success', reply_text: 'Siap Tuan Muda, struk diterima!' };
      };

      const ctx = await WhatsAppGroupContextExtractor.extract(
        mockSock,
        lidGroupPhotoMsg,
        '6281522849183'
      );
      assert.equal(ctx.isBotMentioned, true);

      await chatController.handlePhotoMessage(
        mockSock,
        lidGroupPhotoMsg,
        '@275479923789886 cek struk',
        'owner_test',
        '6281522849183'
      );

      assert.equal(capturedApiPayload.sender_id, '628555666777');
      assert.equal(capturedApiPayload.text, '@Asisten cek struk');
      assert.equal(capturedApiPayload.is_bot_mentioned, true);
      assert.equal(sentMessages.length, 1);
      assert.deepEqual(sentMessages[0].payload.mentions, ['628555666777@s.whatsapp.net']);
      assert.equal(sentMessages[0].options?.quoted, lidGroupPhotoMsg);
    } finally {
      apiClient.sendInboundMessage = origSend;
    }
  });

  it('mengganti tag peringatan meski pushName pengirim mengandung karakter titik dua (:)', () => {
    const out = OutboundMentionBuilder.build({
      text: '⚠️ Peringatan untuk @Toko: Budi: Mohon untuk menjaga kesopanan dan tidak menggunakan kata-kata kasar/vulgar.',
      isGroup: true,
      sender: {
        rawJid: '123456789@lid',
        phoneJid: '6281122334455@s.whatsapp.net',
        phoneNumber: '6281122334455',
        pushName: 'Toko: Budi',
      },
    });

    assert.equal(
      out.text,
      '⚠️ Peringatan untuk @6281122334455: Mohon untuk menjaga kesopanan dan tidak menggunakan kata-kata kasar/vulgar.'
    );
    assert.deepEqual(out.mentions, ['6281122334455@s.whatsapp.net']);
  });
});

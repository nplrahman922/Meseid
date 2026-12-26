import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ChatPacer } from '../../src/common/chat.pacer';
import { whatsAppRouter } from '../../src/whatsapp/router';
import { commandController as waCommandController } from '../../src/whatsapp/controllers/command.controller';
import { chatController as waChatController } from '../../src/whatsapp/controllers/chat.controller';
import { apiClient as waApiClient } from '../../src/whatsapp/models/api.client';
import { WhatsAppGroupContextExtractor } from '../../src/whatsapp/formatters/group-context.extractor';
import { TelegramGroupContextExtractor } from '../../src/telegram/formatters/group-context.extractor';
import { commandController as tgCommandController } from '../../src/telegram/controllers/command.controller';
import type { WASocket, WAMessage } from '../../src/whatsapp/baileys.loader';

describe('Bot Gateway Group Readiness Suite', () => {
  it('ChatPacer harus memisahkan sesi buffer antara DM dan Grup dari pengirim yang sama', () => {
    const pacer = new ChatPacer({ debounceMs: 5000 });
    const dmKey = pacer.getSessionKey('whatsapp', '628111', '628222', '628222@s.whatsapp.net');
    const grpKey = pacer.getSessionKey('whatsapp', '628111', '628222', '120363999@g.us');

    assert.notEqual(dmKey, grpKey);

    pacer.enqueueMessage({
      channel: 'whatsapp',
      botId: '628111',
      senderId: '628222',
      chatId: '628222@s.whatsapp.net',
      messageId: 'm-dm',
      text: 'Halo DM',
      payload: {},
      sendPresence: async () => {},
      onFlush: async () => {},
    });

    pacer.enqueueMessage({
      channel: 'whatsapp',
      botId: '628111',
      senderId: '628222',
      chatId: '120363999@g.us',
      messageId: 'm-grp',
      text: 'Halo Grup',
      payload: {},
      sendPresence: async () => {},
      onFlush: async () => {},
    });

    const editedGrp = pacer.updateEditedMessage(
      'whatsapp',
      '628111',
      '628222',
      'm-grp',
      'Halo Grup Edited',
      '120363999@g.us'
    );
    const editedWrongChat = pacer.updateEditedMessage(
      'whatsapp',
      '628111',
      '628222',
      'm-grp',
      'Salah Room',
      '628222@s.whatsapp.net'
    );

    assert.equal(editedGrp, true);
    assert.equal(editedWrongChat, false);
    pacer.clearAll();
  });

  it('WhatsAppRouter harus meneruskan "halo" & "/start" di grup (@g.us) ke chatController, bukan commandController', async () => {
    const origStart = waCommandController.handleStart;
    const origHelp = waCommandController.handleHelp;
    const origChatText = waChatController.handleTextMessage;

    let cmdCalls = 0;
    let chatCalls: Array<{ text: string; remoteJid: string | null | undefined }> = [];

    waCommandController.handleStart = async () => {
      cmdCalls++;
    };
    waCommandController.handleHelp = async () => {
      cmdCalls++;
    };
    waChatController.handleTextMessage = async (_sock, msg, text) => {
      chatCalls.push({ text, remoteJid: msg.key.remoteJid });
    };

    try {
      const dummySock = {} as WASocket;
      const groupHello: WAMessage = {
        key: { id: 'wa-g-1', remoteJid: '120363111@g.us', participant: '62812@s.whatsapp.net', fromMe: false },
        message: { conversation: 'halo' },
      };
      const groupHelp: WAMessage = {
        key: { id: 'wa-g-2', remoteJid: '120363111@g.us', participant: '62812@s.whatsapp.net', fromMe: false },
        message: { conversation: '/help' },
      };

      await whatsAppRouter.handleUpsert(dummySock, { type: 'notify', messages: [groupHello, groupHelp] }, 's1', '628999', true);

      assert.equal(cmdCalls, 0);
      assert.equal(chatCalls.length, 2);
      assert.equal(chatCalls[0].text, 'halo');
      assert.equal(chatCalls[1].text, '/help');

      // Pastikan di DM perilaku /start tetap memanggil commandController
      const dmStart: WAMessage = {
        key: { id: 'wa-dm-1', remoteJid: '62812@s.whatsapp.net', fromMe: false },
        message: { conversation: '/start' },
      };
      await whatsAppRouter.handleUpsert(dummySock, { type: 'notify', messages: [dmStart] }, 's1', '628999', true);
      assert.equal(cmdCalls, 1);
    } finally {
      waCommandController.handleStart = origStart;
      waCommandController.handleHelp = origHelp;
      waChatController.handleTextMessage = origChatText;
    }
  });

  it('WhatsApp chatController harus diam (tanpa readMessages/composing) di grup saat API ignored, dan quote+mention saat membalas', async () => {
    const origSend = waApiClient.sendInboundMessage;
    const reads: string[] = [];
    const presences: string[] = [];
    const sent: Array<{ payload: any; options: any }> = [];

    const mockSock = {
      user: { id: '628999:1@s.whatsapp.net' },
      groupMetadata: async () => ({ subject: 'Grup Cabang A' }),
      readMessages: async (keys: any[]) => {
        reads.push(keys[0]?.id);
      },
      sendPresenceUpdate: async (state: string) => {
        presences.push(state);
      },
      sendMessage: async (_jid: string, payload: any, options: any) => {
        sent.push({ payload, options });
      },
    } as unknown as WASocket;

    const groupMsg: WAMessage = {
      key: { id: 'wa-ph-1', remoteJid: '120363222@g.us', participant: '628777@s.whatsapp.net', fromMe: false },
      pushName: 'Karyawan',
      message: { imageMessage: { caption: 'ini foto' } },
    };

    try {
      // Kasus 1: API mengabaikan -> tidak boleh ada readMessages, composing, ataupun sendMessage
      waApiClient.sendInboundMessage = async () => ({ status: 'ignored', reply_text: '' });
      await waChatController.handlePhotoMessage(mockSock, groupMsg, 'ini foto', 's1', '628999');

      assert.equal(reads.length, 0);
      assert.equal(presences.length, 0);
      assert.equal(sent.length, 0);

      // Kasus 2: API membalas -> harus quote pesan & mention participant grup
      let capturedPayload: any;
      waApiClient.sendInboundMessage = async (p) => {
        capturedPayload = p;
        return { status: 'success', reply_text: 'Nota diterima' };
      };
      await waChatController.handlePhotoMessage(mockSock, groupMsg, 'ini foto', 's1', '628999');

      assert.equal(capturedPayload.chat_title, 'Grup Cabang A');
      assert.equal(reads.length, 1);
      assert.ok(presences.includes('composing'));
      assert.equal(sent.length, 1);
      assert.deepEqual(sent[0].payload.mentions, ['628777@s.whatsapp.net']);
      assert.equal(sent[0].options?.quoted, groupMsg);
    } finally {
      waApiClient.sendInboundMessage = origSend;
    }
  });

  it('WhatsAppGroupContextExtractor & TelegramGroupContextExtractor harus membedakan mention bot vs reply ke manusia', async () => {
    const waSock = { user: { id: '628999:0@s.whatsapp.net', lid: '999111@lid' }, groupMetadata: async () => ({ subject: 'Warung WA' }) } as any;
    const waReplyHuman: WAMessage = {
      key: { id: '1', remoteJid: '120363@g.us', participant: '628111@s.whatsapp.net' },
      message: {
        extendedTextMessage: {
          text: '@628555 halo bro',
          contextInfo: {
            mentionedJid: ['628555@s.whatsapp.net'],
            participant: '628444@s.whatsapp.net',
          },
        },
      },
    };
    const waCtxHuman = await WhatsAppGroupContextExtractor.extract(waSock, waReplyHuman, '628999');
    assert.equal(waCtxHuman.chatTitle, 'Warung WA');
    assert.equal(waCtxHuman.isBotMentioned, false);
    assert.equal(waCtxHuman.isReplyToBot, false);

    const waReplyBot: WAMessage = {
      key: { id: '2', remoteJid: '120363@g.us', participant: '628111@s.whatsapp.net' },
      message: {
        extendedTextMessage: {
          text: 'cek harga',
          contextInfo: {
            mentionedJid: ['628999@s.whatsapp.net'],
            participant: '628999@s.whatsapp.net',
          },
        },
      },
    };
    const waCtxBot = await WhatsAppGroupContextExtractor.extract(waSock, waReplyBot, '628999');
    assert.equal(waCtxBot.isBotMentioned, true);
    assert.equal(waCtxBot.isReplyToBot, true);

    const tgHumanReplyCtx: any = {
      chat: { id: -100555, type: 'supergroup', title: 'Supergroup TG' },
      me: { id: 777000, username: 'MeseidShopBot' },
      message: {
        message_id: 10,
        text: 'setuju banget',
        reply_to_message: { from: { id: 123456 }, text: 'kopi enak' },
      },
    };
    const tgHuman = TelegramGroupContextExtractor.extract(tgHumanReplyCtx);
    assert.equal(tgHuman.chatTitle, 'Supergroup TG');
    assert.equal(tgHuman.botUsername, 'MeseidShopBot');
    assert.equal(tgHuman.isBotMentioned, false);
    assert.equal(tgHuman.isReplyToBot, false);

    const tgBotMentionCtx: any = {
      chat: { id: -100555, type: 'supergroup', title: 'Supergroup TG' },
      me: { id: 777000, username: 'MeseidShopBot' },
      message: {
        message_id: 11,
        text: 'Halo @MeseidShopBot stok masih ada?',
        entities: [{ type: 'mention', offset: 5, length: 14 }],
        reply_to_message: { from: { id: 777000 }, text: 'Ada kak' },
      },
    };
    const tgBot = TelegramGroupContextExtractor.extract(tgBotMentionCtx);
    assert.equal(tgBot.isBotMentioned, true);
    assert.equal(tgBot.isReplyToBot, true);
  });

  it('Telegram CommandController harus menolak /otp di grup dan memfilter /start tanpa @username bot di grup', async () => {
    const replies: Array<{ text: string; extra: any }> = [];
    const origFetch = globalThis.fetch;
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return new Response('{}');
    }) as any;

    try {
      const groupCtxBase: any = {
        from: { id: 12345, first_name: 'Budi' },
        me: { id: 777000, first_name: 'MeseidBot', username: 'MeseidShopBot' },
        chat: { id: -100888, type: 'supergroup' },
        reply: async (text: string, extra?: any) => {
          replies.push({ text, extra });
        },
      };

      // 1. /otp di supergroup ditolak tanpa memanggil API
      await tgCommandController.handleOtp({
        ...groupCtxBase,
        message: { message_id: 21, text: '/otp' },
      });
      assert.equal(fetchCalled, false);
      assert.equal(replies.length, 1);
      assert.ok(replies[0].text.includes('chat pribadi (DM)'));
      assert.equal(replies[0].extra?.reply_parameters?.message_id, 21);

      // 2. /start tanpa @username bot di grup harus diabaikan (silent)
      await tgCommandController.handleStart({
        ...groupCtxBase,
        message: { message_id: 22, text: '/start' },
      });
      assert.equal(replies.length, 1);

      // 3. /start@MeseidShopBot di grup diizinkan membalas dengan quote
      await tgCommandController.handleStart({
        ...groupCtxBase,
        message: { message_id: 23, text: '/start@MeseidShopBot' },
      });
      assert.equal(replies.length, 2);
      assert.equal(replies[1].extra?.reply_parameters?.message_id, 23);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('ChatPacer default harus menjaga 15s/20s dan mempertahankan is_bot_mentioned/is_reply_to_bot/quoted_text saat burst', async () => {
    const defaultPacer = new ChatPacer();
    assert.equal(defaultPacer.debounceMs, 15000);
    assert.equal(defaultPacer.maxDebounceMs, 20000);

    const pacer = new ChatPacer({ debounceMs: 50, maxDebounceMs: 100 });
    let flushedText = '';
    let flushedPayload: any = null;

    pacer.enqueueMessage({
      channel: 'whatsapp',
      botId: '628111',
      senderId: '628222',
      chatId: '120363999@g.us',
      messageId: 'm1',
      text: '@Bot',
      payload: {
        is_bot_mentioned: true,
        is_reply_to_bot: false,
        quoted_text: 'Harga paket?',
        is_from_me: false,
      },
      sendPresence: async () => {},
      onFlush: async (text, payload) => {
        flushedText = text;
        flushedPayload = payload;
      },
    });

    pacer.enqueueMessage({
      channel: 'whatsapp',
      botId: '628111',
      senderId: '628222',
      chatId: '120363999@g.us',
      messageId: 'm2',
      text: 'berapa kak?',
      payload: {
        is_bot_mentioned: false,
        is_reply_to_bot: false,
        quoted_text: undefined,
        is_from_me: false,
      },
      sendPresence: async () => {},
      onFlush: async (text, payload) => {
        flushedText = text;
        flushedPayload = payload;
      },
    });

    const key = pacer.getSessionKey('whatsapp', '628111', '628222', '120363999@g.us');
    await pacer.flushSession(key);

    assert.equal(flushedText, '@Bot\nberapa kak?');
    assert.equal(flushedPayload.is_bot_mentioned, true);
    assert.equal(flushedPayload.quoted_text, 'Harga paket?');
    pacer.clearAll();
  });

  it('WhatsAppGroupContextExtractor.buildSendPayload harus mengganti tag nama moderasi dengan @jidUser untuk highlight WA', () => {
    const built = WhatsAppGroupContextExtractor.buildSendPayload(
      true,
      '⚠️ Peringatan untuk @Oknum: Jaga etika!',
      '628777888999:0@s.whatsapp.net'
    );
    assert.equal(built.text, '⚠️ Peringatan untuk @628777888999: Jaga etika!');
    assert.deepEqual(built.mentions, ['628777888999:0@s.whatsapp.net']);
  });
});

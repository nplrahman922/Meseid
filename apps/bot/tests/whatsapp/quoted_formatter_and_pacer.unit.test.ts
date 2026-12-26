import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { QuotedMessageExtractor } from '../../src/whatsapp/formatters/quoted-message.extractor';
import { WhatsAppTextFormatter } from '../../src/whatsapp/formatters/whatsapp-text.formatter';
import { ChatPacer } from '../../src/common/chat.pacer';

describe('WhatsApp Quoted Extractor, Text Formatter & ChatPacer (Unit)', () => {
  it('QuotedMessageExtractor mengekstrak teks kutipan dari conversation, extendedText, dan caption image', () => {
    const convQuote = {
      extendedTextMessage: {
        text: 'Kalau yang ini berapa?',
        contextInfo: {
          quotedMessage: {
            conversation: 'Katalog Layanan: Website Company Profile Rp 500.000',
          },
        },
      },
    };
    assert.equal(
      QuotedMessageExtractor.extractQuotedText(convQuote),
      'Katalog Layanan: Website Company Profile Rp 500.000'
    );

    const extQuote = {
      extendedTextMessage: {
        text: 'Berapa totalnya?',
        contextInfo: {
          quotedMessage: {
            extendedTextMessage: { text: 'Total belanjaan semen 5 sak: Rp 325.000' },
          },
        },
      },
    };
    assert.equal(
      QuotedMessageExtractor.extractQuotedText(extQuote),
      'Total belanjaan semen 5 sak: Rp 325.000'
    );

    const imgQuote = {
      extendedTextMessage: {
        text: 'Catat nota ini ya',
        contextInfo: {
          quotedMessage: {
            imageMessage: { caption: 'Struk belanja Rp 45.000' },
          },
        },
      },
    };
    assert.equal(QuotedMessageExtractor.extractQuotedText(imgQuote), 'Struk belanja Rp 45.000');
  });

  it('WhatsAppTextFormatter mengubah **bold** dan ***bold italic*** sambil melindungi inline code & code block', () => {
    const input = 'Pilih **Paket Pro** atau ***Promo*** dengan rumus `a ** b`.\n```js\nconst x = 2 ** 3;\n```';
    const out = WhatsAppTextFormatter.format(input);

    assert.ok(out.includes('*Paket Pro*'));
    assert.ok(out.includes('*_Promo_*'));
    assert.ok(out.includes('`a ** b`'));
    assert.ok(out.includes('const x = 2 ** 3;'));
  });

  it('ChatPacer mengonfigurasi debounce default 15 detik dengan batas maksimal 20 detik', () => {
    const pacer = new ChatPacer();
    assert.equal(pacer.debounceMs, 15000);
    assert.equal(pacer.maxDebounceMs, 20000);
  });

  it('ChatPacer mengakumulasi pesan beruntun (burst) dalam jendela debounce menjadi satu teks', async () => {
    const pacer = new ChatPacer({ debounceMs: 80, maxDebounceMs: 250 });
    let flushedText = '';

    pacer.enqueueMessage({
      channel: 'whatsapp',
      botId: 'bot-unit-01',
      senderId: 'user-01',
      chatId: 'chat-01',
      messageId: 'm1',
      text: 'Halo kak',
      payload: {},
      sendPresence: async () => {},
      onFlush: async (text) => {
        flushedText = text;
      },
    });

    await new Promise((r) => setTimeout(r, 25));
    pacer.enqueueMessage({
      channel: 'whatsapp',
      botId: 'bot-unit-01',
      senderId: 'user-01',
      chatId: 'chat-01',
      messageId: 'm2',
      text: 'Harga paketnya berapa?',
      payload: {},
      sendPresence: async () => {},
      onFlush: async (text) => {
        flushedText = text;
      },
    });

    await new Promise((r) => setTimeout(r, 140));
    assert.equal(flushedText, 'Halo kak\nHarga paketnya berapa?');
  });
});

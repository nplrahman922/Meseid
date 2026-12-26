import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateInterBubbleDelayMs,
  pickImageBubbleIndex,
  resolveOrderedReplyBubbles,
} from '../src/common/multi-bubble.helper';
import { sendTelegramMultiBubbleResponse } from '../src/telegram/formatters/telegram-multi-bubble.sender';

test('resolveOrderedReplyBubbles membatasi maksimal 3 bubble dan fallback ke replyText', () => {
  assert.deepEqual(resolveOrderedReplyBubbles('Halo Kak', undefined), ['Halo Kak']);
  assert.deepEqual(resolveOrderedReplyBubbles('Fallback', ['  ', 'Bubble 1', 'Bubble 2', 'Bubble 3', 'Bubble 4']), [
    'Bubble 1',
    'Bubble 2',
    'Bubble 3',
  ]);
});

test('pickImageBubbleIndex menempatkan foto di indeks 1 saat >= 2 bubble dan indeks 0 saat 1 bubble', () => {
  assert.equal(pickImageBubbleIndex(['Satu bubble']), 0);
  assert.equal(pickImageBubbleIndex(['Pengantar', 'Template Bayar']), 1);
  assert.equal(pickImageBubbleIndex(['Rekap', 'Template Bayar', 'Penutup']), 1);
});

test('calculateInterBubbleDelayMs berada di rentang 800ms - 1800ms', () => {
  assert.equal(calculateInterBubbleDelayMs('Halo'), 800);
  assert.equal(calculateInterBubbleDelayMs('x'.repeat(1000)), 1800);
});

test('sendTelegramMultiBubbleResponse mengirim Bubble 1 teks, jeda typing, Foto+Bubble 2, lalu Bubble 3 dengan keyboard', async () => {
  const events: string[] = [];
  const mockCtx: any = {
    replyWithChatAction: async (action: string) => {
      events.push(`action:${action}`);
    },
    reply: async (text: string, opts?: any) => {
      events.push(`text:${text}|markup:${Boolean(opts?.reply_markup)}`);
    },
    replyWithPhoto: async (_file: any, opts?: any) => {
      events.push(`photo:${opts?.caption || ''}|markup:${Boolean(opts?.reply_markup)}`);
    },
    replyWithDocument: async () => {
      events.push('doc');
    },
  };

  await sendTelegramMultiBubbleResponse(mockCtx, {
    replyText: 'Rekap lengkap\n\nTemplate bayar\n\nKirim bukti ya',
    replyBubbles: ['Rekap lengkap', 'Template bayar', 'Kirim bukti ya'],
    attachments: [
      {
        kind: 'image',
        file_name: 'qris.jpg',
        mime_type: 'image/jpeg',
        data_base64: Buffer.from('fake-jpg').toString('base64'),
      },
    ],
    keyboard: { inline_keyboard: [[{ text: 'OK', callback_data: 'ok' }]] } as any,
    isGroup: false,
    sleep: async (ms) => {
      events.push(`sleep:${ms}`);
    },
  });

  assert.equal(events[0], 'text:Rekap lengkap|markup:false');
  assert.equal(events[1], 'action:typing');
  assert.ok(events[2]?.startsWith('sleep:'));
  assert.equal(events[3], 'photo:Template bayar|markup:false');
  assert.equal(events[4], 'action:typing');
  assert.ok(events[5]?.startsWith('sleep:'));
  assert.equal(events[6], 'text:Kirim bukti ya|markup:true');
});

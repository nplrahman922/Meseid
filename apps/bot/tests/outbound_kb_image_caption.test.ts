import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sendWhatsAppImagesWithCaption } from '../src/whatsapp/dispatch/outbound-image.dispatcher';
import { sendTelegramImagesWithCaption } from '../src/telegram/formatters/telegram-attachment.sender';

describe('Bot Outbound KB Image + Caption', () => {
  it('WhatsApp mengirim foto native dengan reply_text sebagai caption di bawah foto', async () => {
    const waSent: any[] = [];
    const fakeSock: any = {
      user: { id: '628111:1@s.whatsapp.net' },
      sendMessage: async (jid: string, payload: any) => {
        waSent.push({ jid, payload });
      },
    };
    const fakeMeta: any = {
      remoteJid: '62899@s.whatsapp.net',
      isGroup: false,
      senderIdentity: { phone: '62899' },
      groupCtx: { participants: [] },
    };

    const res = await sendWhatsAppImagesWithCaption({
      sock: fakeSock,
      msg: {} as any,
      imageAttachments: [
        {
          file_name: 'poster-kelas.jpg',
          mime_type: 'image/jpeg',
          data_base64: Buffer.from('fake-image').toString('base64'),
          kind: 'image',
        },
      ],
      replyText: 'Berikut daftar paket harga kelas kak!',
      meta: fakeMeta,
      botPhoneNumber: '628111',
    });

    assert.equal(res.textSentAsCaption, true);
    assert.equal(waSent.length, 1);
    assert.equal(Buffer.isBuffer(waSent[0].payload.image), true);
    assert.match(waSent[0].payload.caption, /paket harga kelas/);
  });

  it('Telegram mengirim replyWithPhoto + caption HTML bila <= 1024 karakter dan fallback bila > 1024', async () => {
    const tgPhotos: any[] = [];
    const fakeCtx: any = {
      replyWithPhoto: async (_file: any, opts: any) => {
        tgPhotos.push(opts);
      },
    };

    const shortRes = await sendTelegramImagesWithCaption(
      fakeCtx,
      [
        {
          file_name: 'poster.jpg',
          mime_type: 'image/jpeg',
          data_base64: Buffer.from('img').toString('base64'),
          kind: 'image',
        },
      ],
      'Paket harga **kelas**'
    );
    assert.equal(shortRes.textSentAsCaption, true);
    assert.equal(tgPhotos[0].caption, 'Paket harga <b>kelas</b>');

    const longRes = await sendTelegramImagesWithCaption(
      fakeCtx,
      [
        {
          file_name: 'poster.jpg',
          mime_type: 'image/jpeg',
          data_base64: Buffer.from('img').toString('base64'),
          kind: 'image',
        },
      ],
      'A'.repeat(1200)
    );
    assert.equal(longRes.textSentAsCaption, false);
  });
});

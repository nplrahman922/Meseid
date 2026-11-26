import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { InboundReplyDispatcher } from '../../src/whatsapp/dispatch/inbound-reply.dispatcher';

describe('WhatsApp Outbound Document Attachments', () => {
  it('mengirim lampiran PDF/XLSX sebagai document Baileys beserta quote saat di grup', async () => {
    const sentCalls: Array<{ jid: string; content: any; opts: any }> = [];
    const fakeSock: any = {
      sendMessage: async (jid: string, content: any, opts?: any) => {
        sentCalls.push({ jid, content, opts });
        return { key: { id: 'sent-doc-1' } };
      },
    };
    const fakeMsg: any = { key: { id: 'in-1', remoteJid: '120363999@g.us' } };
    const fakeMeta: any = {
      remoteJid: '120363999@g.us',
      isGroup: true,
    };

    const sampleBytes = Buffer.from('%PDF-1.4 test');
    await InboundReplyDispatcher.sendDocumentAttachments({
      sock: fakeSock,
      msg: fakeMsg,
      meta: fakeMeta,
      attachments: [
        {
          file_name: 'Laporan_2026-11.pdf',
          mime_type: 'application/pdf',
          data_base64: sampleBytes.toString('base64'),
        },
      ],
    });

    assert.equal(sentCalls.length, 1);
    assert.equal(sentCalls[0]!.jid, '120363999@g.us');
    assert.equal(sentCalls[0]!.content.fileName, 'Laporan_2026-11.pdf');
    assert.equal(sentCalls[0]!.content.mimetype, 'application/pdf');
    assert.ok(Buffer.isBuffer(sentCalls[0]!.content.document));
    assert.equal(sentCalls[0]!.content.document.toString(), '%PDF-1.4 test');
    assert.deepEqual(sentCalls[0]!.opts, { quoted: fakeMsg });
  });
});

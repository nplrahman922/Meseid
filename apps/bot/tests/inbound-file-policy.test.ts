import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOT_MAX_INBOUND_FILE_BYTES,
  evaluateInboundDocumentPreDownload,
} from '../src/common/media/inbound-file.policy';

describe('Bot Gateway Pre-Download File Security Policy (Lapis 1)', () => {
  it('mengizinkan format dokumen aman dan mengklasifikasikan gambar/audio sebagai dokumen', () => {
    for (const name of [
      'laporan.pdf',
      'kontrak.docx',
      'rekap.xlsx',
      'presentasi.pptx',
      'stok.csv',
      'data.tsv',
      'catatan.txt',
      'panduan.md',
      'produk.json',
    ]) {
      const res = evaluateInboundDocumentPreDownload({ fileName: name, fileSizeBytes: 1024 });
      assert.equal(res.action, 'document', `seharusnya izinkan ${name}`);
    }

    assert.equal(
      evaluateInboundDocumentPreDownload({ fileName: 'struk.png', fileSizeBytes: 2048 }).action,
      'image_document'
    );
    assert.equal(
      evaluateInboundDocumentPreDownload({ fileName: 'foto.webp', fileSizeBytes: 2048 }).action,
      'image_document'
    );
    assert.equal(
      evaluateInboundDocumentPreDownload({ fileName: 'rekaman.mp3', fileSizeBytes: 2048 }).action,
      'audio_document'
    );
  });

  it('menolak skrip jahat, executable, SVG, HTML, macro, arsip, ekstensi ganda, dan RLO SEBELUM diunduh', () => {
    const blocked = [
      { fileName: 'virus.exe' },
      { fileName: 'skrip.js' },
      { fileName: 'deploy.sh' },
      { fileName: 'exploit.ps1' },
      { fileName: 'backdoor.php' },
      { fileName: 'vector.svg', mimeType: 'image/svg+xml' },
      { fileName: 'phish.html', mimeType: 'text/html' },
      { fileName: 'macro.xlsm' },
      { fileName: 'archive.zip' },
      { fileName: 'nota.pdf.exe' },
      { fileName: 'payload.bat.txt' },
      { fileName: 'spoof_\u202Efdp.exe' },
      { fileName: '../secret.txt' },
    ];

    for (const item of blocked) {
      const res = evaluateInboundDocumentPreDownload({ ...item, fileSizeBytes: 512 });
      assert.equal(res.action, 'block', `seharusnya blokir ${item.fileName}`);
      assert.equal(res.isSecurityBlock, true, `seharusnya security block: ${item.fileName}`);
    }
  });

  it('menolak file melebihi batas maksimal 10 MB sebelum diunduh', () => {
    const res = evaluateInboundDocumentPreDownload({
      fileName: 'katalog-besar.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: BOT_MAX_INBOUND_FILE_BYTES + 1,
    });
    assert.equal(res.action, 'block');
    assert.equal(res.code, 'FILE_TOO_LARGE');
  });
});

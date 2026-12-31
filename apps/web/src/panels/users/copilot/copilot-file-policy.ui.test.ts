import { describe, expect, it } from 'vitest';
import {
	COPILOT_MAX_FILE_BYTES,
	formatAttachmentBytes,
	validateClientCopilotFile
} from './copilot-file-policy.helper';

describe('Copilot Web Safe File Attachment Policy', () => {
	it('mengizinkan format aman (PDF, DOCX, XLSX, PPTX, CSV, TXT, MD, JSON, PNG/JPG/WEBP)', () => {
		for (const name of [
			'katalog.pdf',
			'sop.docx',
			'stok.xlsx',
			'deck.pptx',
			'produk.csv',
			'catatan.txt',
			'panduan.md',
			'skema.json',
			'struk.png',
			'foto.jpg',
			'banner.webp'
		]) {
			const res = validateClientCopilotFile({ name, size: 2048 });
			expect(res.ok).toBe(true);
		}
	});

	it('menolak skrip berbahaya, executable, SVG, macro, arsip, ekstensi ganda, dan ukuran > 10 MB', () => {
		for (const bad of [
			{ name: 'malware.exe', size: 100 },
			{ name: 'script.js', size: 100 },
			{ name: 'shell.sh', size: 100 },
			{ name: 'icon.svg', type: 'image/svg+xml', size: 100 },
			{ name: 'page.html', type: 'text/html', size: 100 },
			{ name: 'macro.xlsm', size: 100 },
			{ name: 'bundle.zip', size: 100 },
			{ name: 'invoice.pdf.exe', size: 100 },
			{ name: 'script.js.txt', size: 100 },
			{ name: 'spoof_\u202Egpj.pdf', size: 100 },
			{ name: 'kosong.pdf', size: 0 },
			{ name: 'raksasa.pdf', size: COPILOT_MAX_FILE_BYTES + 1 }
		]) {
			const res = validateClientCopilotFile(bad);
			expect(res.ok).toBe(false);
		}
	});

	it('memformat ukuran berkas secara rapi', () => {
		expect(formatAttachmentBytes(512)).toBe('512 B');
		expect(formatAttachmentBytes(4096)).toBe('4 KB');
		expect(formatAttachmentBytes(2.5 * 1024 * 1024)).toBe('2.5 MB');
	});
});

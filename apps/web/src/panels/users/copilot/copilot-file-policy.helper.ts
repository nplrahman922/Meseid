import type { CopilotUploadAttachment } from './copilot.types';

export const COPILOT_MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export const COPILOT_SAFE_FILE_ACCEPT =
	'.pdf,.docx,.xlsx,.pptx,.csv,.tsv,.txt,.md,.json,.png,.jpg,.jpeg,.webp';

const ALLOWED_EXTS = new Set([
	'pdf',
	'docx',
	'xlsx',
	'pptx',
	'csv',
	'tsv',
	'txt',
	'md',
	'json',
	'png',
	'jpg',
	'jpeg',
	'webp'
]);

const HARD_BLOCKED_EXTS = new Set([
	'exe', 'msi', 'com', 'scr', 'bat', 'cmd', 'apk', 'aab', 'ipa',
	'dmg', 'pkg', 'app', 'deb', 'rpm', 'dll', 'so', 'dylib', 'elf',
	'bin', 'sys', 'reg', 'lnk', 'iso', 'img', 'pif', 'gadget',
	'js', 'mjs', 'cjs', 'ts', 'jsx', 'tsx', 'sh', 'bash', 'zsh',
	'ps1', 'psm1', 'psd1', 'vbs', 'vbe', 'wsf', 'wsh', 'hta',
	'py', 'pyc', 'pyw', 'php', 'phtml', 'phar', 'rb', 'pl', 'lua',
	'jar', 'class', 'war', 'ear', 'go', 'rs', 'c', 'cpp', 'cs', 'sql',
	'html', 'htm', 'xhtml', 'svg', 'svgz', 'xml', 'xsl', 'xslt',
	'swf', 'mhtml', 'mht', 'asp', 'aspx', 'jsp',
	'docm', 'xlsm', 'pptm', 'dotm', 'xltm', 'xlsb', 'doc', 'xls', 'ppt', 'rtf',
	'zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'cab'
]);

const BIDI_SPOOF_REGEX = /[\u202A-\u202E\u2066-\u2069]/;

export interface ClientFileValidationResult {
	ok: boolean;
	error?: string;
}

export function validateClientCopilotFile(file: {
	name: string;
	type?: string;
	size: number;
}): ClientFileValidationResult {
	const name = (file.name || '').trim();
	if (!name || name.includes('\0') || BIDI_SPOOF_REGEX.test(name)) {
		return { ok: false, error: 'Nama berkas mengandung karakter yang tidak diizinkan.' };
	}

	const parts = name.toLowerCase().split('.').filter(Boolean);
	const ext = parts.length >= 2 ? parts[parts.length - 1] : '';

	if (ext && HARD_BLOCKED_EXTS.has(ext)) {
		return {
			ok: false,
			error: `Format '.${ext}' diblokir demi keamanan (skrip, executable, SVG, macro, dan arsip tidak diizinkan).`
		};
	}

	if (parts.length >= 3 && HARD_BLOCKED_EXTS.has(parts[parts.length - 2])) {
		return {
			ok: false,
			error: 'Nama berkas dengan pola ekstensi ganda berbahaya ditolak oleh sistem keamanan.'
		};
	}

	if ((file.type || '').toLowerCase().includes('svg')) {
		return {
			ok: false,
			error: 'Gambar SVG diblokir demi keamanan. Gunakan format PNG, JPG, atau WEBP.'
		};
	}

	if (!ext || !ALLOWED_EXTS.has(ext)) {
		return {
			ok: false,
			error:
				'Format berkas belum didukung. Pilih PDF, DOCX, XLSX, PPTX, CSV, TXT, MD, JSON, atau gambar PNG/JPG/WEBP.'
		};
	}

	if (file.size <= 0) {
		return { ok: false, error: 'Berkas kosong (0 byte) tidak dapat dilampirkan.' };
	}

	if (file.size > COPILOT_MAX_FILE_BYTES) {
		return { ok: false, error: 'Ukuran berkas melebihi batas maksimal 10 MB.' };
	}

	return { ok: true };
}

export function formatAttachmentBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function readFileToCopilotAttachment(file: File): Promise<CopilotUploadAttachment> {
	return new Promise((resolve, reject) => {
		const check = validateClientCopilotFile(file);
		if (!check.ok) {
			reject(new Error(check.error || 'Berkas tidak valid.'));
			return;
		}
		const reader = new FileReader();
		reader.onload = () => {
			const raw = typeof reader.result === 'string' ? reader.result : '';
			const commaIdx = raw.indexOf(',');
			const base64 = commaIdx >= 0 ? raw.slice(commaIdx + 1) : raw;
			if (!base64) {
				reject(new Error('Gagal membaca isi berkas.'));
				return;
			}
			resolve({
				fileName: file.name,
				mimeType: file.type || undefined,
				fileSize: file.size,
				dataBase64: base64
			});
		};
		reader.onerror = () => reject(new Error('Gagal membaca berkas dari perangkat Anda.'));
		reader.readAsDataURL(file);
	});
}

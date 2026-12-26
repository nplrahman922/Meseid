import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderCopilotMarkdown } from './copilot-markdown.helper';

const COPILOT_DIR = path.resolve(__dirname);
const ADMIN_COPILOT_CARD = path.resolve(
	__dirname,
	'../../admin/provider-model-ai/components/CopilotPlatformConfigCard.svelte'
);
const USER_DASHBOARD = path.resolve(__dirname, '../UserDashboard.svelte');
const STATIC_MASCOT_DIR = path.resolve(__dirname, '../../../../static/img/copilot');

const EMOJI_OR_RAW_SYMBOL_RE = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF\u2197\u2713\u2715\u2699\u2605]/u;

function collectFiles(dir: string): string[] {
	const out: string[] = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) out.push(...collectFiles(full));
		else if (entry.name.endsWith('.svelte') || entry.name.endsWith('.ts')) out.push(full);
	}
	return out;
}

describe('Copilot UI & AGENTS.md Compliance', () => {
	it('uses inline SVG icons with zero emojis or raw unicode symbols across Copilot UI', () => {
		const files = [...collectFiles(COPILOT_DIR), ADMIN_COPILOT_CARD].filter(
			(f) => !f.endsWith('.test.ts')
		);
		expect(files.length).toBeGreaterThanOrEqual(11);

		for (const file of files) {
			const content = fs.readFileSync(file, 'utf-8');
			expect(EMOJI_OR_RAW_SYMBOL_RE.test(content), `Found forbidden emoji/symbol in ${file}`).toBe(
				false
			);
			const lineCount = content.split(/\r?\n/).length;
			expect(lineCount, `${file} exceeds 400 lines (${lineCount})`).toBeLessThanOrEqual(400);
		}
	});

	it('keeps UserDashboard.svelte under 400 lines', () => {
		const content = fs.readFileSync(USER_DASHBOARD, 'utf-8');
		expect(content.split(/\r?\n/).length).toBeLessThanOrEqual(400);
	});

	it('includes all 5 Mesi-Bot v1 animated GIF assets in static/img/copilot', () => {
		for (const mood of ['idle', 'thinking', 'happy', 'typing', 'sleepy']) {
			const gifPath = path.join(STATIC_MASCOT_DIR, `mesi-${mood}.gif`);
			expect(fs.existsSync(gifPath), `Missing mascot asset: ${gifPath}`).toBe(true);
			expect(fs.statSync(gifPath).size).toBeGreaterThan(10_000);
		}
	});

	it('renders explicit Pro-Only lock guidance and upgrade CTA for Free owners', () => {
		const lockFile = fs.readFileSync(
			path.join(COPILOT_DIR, 'components/CopilotProLockState.svelte'),
			'utf-8'
		);
		expect(lockFile).toContain('Khusus Paket Pro');
		expect(lockFile).toContain('Upgrade ke Paket Pro');
	});
});

describe('renderCopilotMarkdown', () => {
	it('converts bold, inline code, bullet lists, and numbered lists cleanly', () => {
		const input = [
			'Berikut konfigurasi **Persona Bot** saat ini:',
			'',
			'- **Nama Bot:** `CS Meseid`',
			'- **Gaya Bicara:** Ramah dan sopan',
			'',
			'1. Menyapa dengan panggilan Kak',
			'2. Menjawab sesuai Knowledge Base'
		].join('\n');

		const html = renderCopilotMarkdown(input);
		expect(html).not.toContain('**');
		expect(html).toContain('<strong class="font-semibold text-[#111111]">Persona Bot</strong>');
		expect(html).toContain('<code class="px-1.5 py-0.5 rounded');
		expect(html).toContain('<ul class="list-disc');
		expect(html).toContain('<ol class="list-decimal');
	});

	it('escapes raw HTML tags to prevent XSS injection', () => {
		const html = renderCopilotMarkdown('Halo <script>alert(1)</script> & <img src=x onerror=alert(2)>');
		expect(html).not.toContain('<script>');
		expect(html).not.toContain('<img');
		expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
		expect(html).toContain('&lt;img src=x onerror=alert(2)&gt;');
	});
});

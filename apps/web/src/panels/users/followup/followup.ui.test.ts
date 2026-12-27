import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatInactiveDurationId, INTERVAL_LABELS } from './followup.types';

function walkFiles(dir: string): string[] {
	const out: string[] = [];
	for (const entry of readdirSync(dir)) {
		const full = join(dir, entry);
		if (statSync(full).isDirectory()) out.push(...walkFiles(full));
		else out.push(full);
	}
	return out;
}

describe('Prospek & Follow-Up UI Helpers & AGENTS.md Guardrails', () => {
	it('formats inactive durations and interval labels cleanly', () => {
		expect(INTERVAL_LABELS['3_days']).toBe('3 Hari');
		expect(INTERVAL_LABELS['1_week']).toBe('1 Minggu');
		expect(INTERVAL_LABELS['1_month']).toBe('1 Bulan');
		expect(INTERVAL_LABELS.now).toBe('Kirim Sekarang');

		const fiveHoursAgo = new Date(Date.now() - 5 * 3_600_000).toISOString();
		expect(formatInactiveDurationId(fiveHoursAgo)).toBe('Diam 5 jam');

		const threeDaysAgo = new Date(Date.now() - 72 * 3_600_000).toISOString();
		expect(formatInactiveDurationId(threeDaysAgo)).toBe('Diam 3 hari');
	});

	it('keeps every followup UI file under 400 lines with zero emojis or raw symbols', () => {
		const dir = dirname(fileURLToPath(import.meta.url));
		const files = walkFiles(dir).filter((f) => !f.endsWith('.test.ts'));
		expect(files.length).toBeGreaterThanOrEqual(5);

		const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
		const forbiddenRawSymbols = /[↗✕✓★⚙]/;

		for (const file of files) {
			const content = readFileSync(file, 'utf8');
			const lineCount = content.split(/\r?\n/).length;
			expect(lineCount, `${file} exceeds 400 lines`).toBeLessThanOrEqual(400);
			expect(emojiRegex.test(content), `${file} contains emoji`).toBe(false);
			expect(forbiddenRawSymbols.test(content), `${file} contains raw unicode symbol`).toBe(false);
		}
	});
});

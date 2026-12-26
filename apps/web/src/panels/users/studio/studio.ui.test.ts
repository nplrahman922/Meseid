import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
	buildMcpClientConfigSnippet,
	formatAllowedDomainsSummary,
	formatDomainTag
} from './studio-format.helper';

function walkFiles(dir: string): string[] {
	const entries = readdirSync(dir);
	const out: string[] = [];
	for (const entry of entries) {
		const full = join(dir, entry);
		if (statSync(full).isDirectory()) {
			out.push(...walkFiles(full));
		} else {
			out.push(full);
		}
	}
	return out;
}

describe('Mesi Studio Helpers & Architectural Compliance', () => {
	it('builds Claude Code, Antigravity, and Cursor MCP configs cleanly', () => {
		const endpoint = 'https://meseid.enbee.my.id/api/mcp';
		const token = 'msd_mcp_sampletoken123';

		const claude = buildMcpClientConfigSnippet('claude-code', endpoint, token);
		expect(claude).toContain('claude mcp add meseid --transport http');
		expect(claude).toContain(endpoint);
		expect(claude).toContain(`Authorization: Bearer ${token}`);

		const agy = JSON.parse(buildMcpClientConfigSnippet('antigravity', endpoint, token));
		expect(agy.mcpServers.meseid.serverUrl).toBe(endpoint);
		expect(agy.mcpServers.meseid.headers.Authorization).toBe(`Bearer ${token}`);

		const cursor = JSON.parse(buildMcpClientConfigSnippet('cursor', endpoint, token));
		expect(cursor.mcpServers.meseid.url).toBe(endpoint);
		expect(cursor.mcpServers.meseid.headers.Authorization).toBe(`Bearer ${token}`);
	});

	it('formats domain labels and summaries cleanly', () => {
		expect(formatDomainTag('kb')).toBe('KB');
		expect(formatDomainTag('jam-operasional')).toBe('Jam Buka');
		expect(formatAllowedDomainsSummary(['kb', 'persona', 'jam-operasional', 'kanal'])).toBe(
			'Semua operasional'
		);
		expect(formatAllowedDomainsSummary(['kb', 'persona'])).toBe('KB & Persona');
	});

	it('keeps every Studio source file under 400 lines with zero emojis or raw UI symbols', () => {
		const studioDir = dirname(fileURLToPath(import.meta.url));
		const files = walkFiles(studioDir).filter((f) => !f.endsWith('.test.ts'));
		expect(files.length).toBeGreaterThanOrEqual(8);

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

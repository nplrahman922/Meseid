import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const WEB_ROOT = join(__dirname, '../..');
const SRC_ROOT = join(WEB_ROOT, 'src');

function walkFiles(dir: string, exts: string[]): string[] {
	const results: string[] = [];
	for (const entry of readdirSync(dir)) {
		const fullPath = join(dir, entry);
		if (statSync(fullPath).isDirectory()) {
			results.push(...walkFiles(fullPath, exts));
		} else if (exts.some((ext) => entry.endsWith(ext))) {
			results.push(fullPath);
		}
	}
	return results;
}

describe('Dashboard v2 Theme Consistency Guardrail', () => {
	const ownerFiles = walkFiles(join(SRC_ROOT, 'panels/users'), ['.svelte']);
	const adminFiles = walkFiles(join(SRC_ROOT, 'panels/admin'), ['.svelte']);
	const dashboardFiles = [...ownerFiles, ...adminFiles];

	it('uses short hyphen (-) instead of long em-dash in every <title> tag', () => {
		const files = walkFiles(SRC_ROOT, ['.svelte', '.html']);
		const violations: string[] = [];

		for (const filePath of files) {
			const content = readFileSync(filePath, 'utf-8');
			const matches = content.match(/<title>[\s\S]*?<\/title>/gi) ?? [];
			for (const tag of matches) {
				if (tag.includes('\u2014') || tag.includes('\u2013')) {
					violations.push(`${relative(WEB_ROOT, filePath)}: ${tag.trim()}`);
				}
			}
		}

		expect(violations).toEqual([]);
	});

	it('forbids legacy font-intel (monospace) inside Owner and Admin dashboards', () => {
		const violations: string[] = [];
		for (const filePath of dashboardFiles) {
			const content = readFileSync(filePath, 'utf-8');
			if (/\bfont-intel\b/.test(content)) {
				violations.push(relative(WEB_ROOT, filePath));
			}
		}
		expect(violations).toEqual([]);
	});

	it('forbids legacy v1 neon green (#1ED10E / #1DD205) inside Owner and Admin dashboards', () => {
		const violations: string[] = [];
		for (const filePath of dashboardFiles) {
			const content = readFileSync(filePath, 'utf-8');
			if (/#1ED10E|#1DD205/i.test(content)) {
				violations.push(relative(WEB_ROOT, filePath));
			}
		}
		expect(violations).toEqual([]);
	});

	it('forbids stiff pure-black outline border-[#111111] inside Owner and Admin dashboards', () => {
		const violations: string[] = [];
		for (const filePath of dashboardFiles) {
			const content = readFileSync(filePath, 'utf-8');
			if (/border-\[#111111\]/i.test(content)) {
				violations.push(relative(WEB_ROOT, filePath));
			}
		}
		expect(violations).toEqual([]);
	});

	it('keeps v2 botanical favicon and design tokens intact', () => {
		const favicon = readFileSync(join(WEB_ROOT, 'static/favicon.svg'), 'utf-8');
		expect(favicon).toContain('#1D5E37');
		expect(favicon).not.toMatch(/#1DD205|#1ED10E/i);

		const layoutCss = readFileSync(join(SRC_ROOT, 'routes/layout.css'), 'utf-8');
		expect(layoutCss).toContain('--color-v2-owner-frame');
		expect(layoutCss).toContain('--color-v2-owner-card');
		expect(layoutCss).toContain('--color-v2-admin-frame');
		expect(layoutCss).toContain('--color-v2-admin-card');
		expect(layoutCss).toContain('--color-v2-owner-accent');
		expect(layoutCss).toContain('--color-v2-admin-accent');
	});
});

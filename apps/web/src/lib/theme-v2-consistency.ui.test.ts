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

	it('keeps original #1DD205 transparent brand logo, favicon, and Light/Night CSS tokens intact', () => {
		const favicon = readFileSync(join(WEB_ROOT, 'static/favicon.svg'), 'utf-8');
		expect(favicon).toContain('#1DD205');

		const logoSvg = readFileSync(join(WEB_ROOT, 'static/panel/logo_horizontal.svg'), 'utf-8');
		expect(logoSvg).toContain('#1DD205');
		expect(logoSvg).not.toContain('fill="white"');

		const brandComponent = readFileSync(join(SRC_ROOT, 'components/MeseidBrandLogo.svelte'), 'utf-8');
		expect(brandComponent).toContain('#1DD205');
		expect(brandComponent).toContain('fill="currentColor"');

		const layoutCss = readFileSync(join(SRC_ROOT, 'routes/layout.css'), 'utf-8');
		expect(layoutCss).toContain('--color-v2-owner-frame');
		expect(layoutCss).toContain('--color-v2-owner-card');
		expect(layoutCss).toContain('--color-v2-admin-frame');
		expect(layoutCss).toContain('--color-v2-admin-card');
		expect(layoutCss).toContain('--color-v2-owner-accent');
		expect(layoutCss).toContain('--color-v2-admin-accent');
		expect(layoutCss).toContain('--color-v2-night-owner-frame');
		expect(layoutCss).toContain('--color-v2-night-admin-frame');
		expect(layoutCss).toContain('./night-theme.css');
		expect(layoutCss).toContain('./night-theme-tokens.css');

		const nightCss = readFileSync(join(SRC_ROOT, 'routes/night-theme.css'), 'utf-8');
		expect(nightCss).toContain('html.dark[data-theme-scope="dashboard"]');
		expect(nightCss).toContain('.meseid-brand-logo');
		expect(nightCss).toContain('.theme-switcher-track');
		expect(nightCss).toContain('to-white');
		expect(nightCss).not.toMatch(/html\.dark(?!\[data-theme-scope="dashboard"\])/);

		const nightTokensCss = readFileSync(join(SRC_ROOT, 'routes/night-theme-tokens.css'), 'utf-8');
		expect(nightTokensCss).toContain('bg-[#E5E5DF]');
		expect(nightTokensCss).toContain('text-[#374151]');
		expect(nightTokensCss).toContain('bg-neutral-100');
		expect(nightTokensCss).toContain('divide-[#ECECE6]');
		expect(nightTokensCss).toContain('hover:bg-white');
		expect(nightTokensCss).not.toMatch(/html\.dark(?!\[data-theme-scope="dashboard"\])/);

		const appHtml = readFileSync(join(SRC_ROOT, 'app.html'), 'utf-8');
		expect(appHtml).toContain('content="light"');
		expect(appHtml).not.toContain('content="light dark"');
		expect(appHtml).toContain('themeScope');

		const rootLayout = readFileSync(join(SRC_ROOT, 'routes/+layout.svelte'), 'utf-8');
		expect(rootLayout).toContain('afterNavigate');
		expect(rootLayout).toContain('syncThemeForPath');

		const userSidebar = readFileSync(join(SRC_ROOT, 'components/UserSidebar.svelte'), 'utf-8');
		const adminSidebar = readFileSync(join(SRC_ROOT, 'components/AdminSidebar.svelte'), 'utf-8');
		expect(userSidebar).toContain('compact={true}');
		expect(adminSidebar).toContain('compact={true}');

		const studioRoot = readFileSync(join(SRC_ROOT, 'panels/users/studio/MesiStudioRoot.svelte'), 'utf-8');
		expect(studioRoot).toContain('<main data-shell="studio"');

		const suspendedScreen = readFileSync(join(SRC_ROOT, 'panels/users/components/OwnerSuspendedScreen.svelte'), 'utf-8');
		expect(suspendedScreen).toContain('<main data-shell="owner"');

		const mascotAvatar = readFileSync(join(SRC_ROOT, 'panels/users/copilot/components/CopilotMascotAvatar.svelte'), 'utf-8');
		expect(mascotAvatar).toContain('mesi-sleepy.gif?v=3');
	});
});

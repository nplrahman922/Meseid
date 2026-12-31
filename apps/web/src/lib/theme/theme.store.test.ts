import { describe, expect, it } from 'vitest';
import {
	isDashboardThemeRoute,
	parseThemePreference,
	resolveThemePreference
} from './theme.types';

describe('Meseid Theme Preference, Resolution, & Route Scope', () => {
	it('parses valid theme preferences and falls back to system on unknown values', () => {
		expect(parseThemePreference('light')).toBe('light');
		expect(parseThemePreference('dark')).toBe('dark');
		expect(parseThemePreference('system')).toBe('system');
		expect(parseThemePreference('')).toBe('system');
		expect(parseThemePreference(null)).toBe('system');
		expect(parseThemePreference('sepia')).toBe('system');
	});

	it('resolves light and dark explicitly regardless of OS preference', () => {
		expect(resolveThemePreference('light', true)).toBe('light');
		expect(resolveThemePreference('light', false)).toBe('light');
		expect(resolveThemePreference('dark', true)).toBe('dark');
		expect(resolveThemePreference('dark', false)).toBe('dark');
	});

	it('resolves system preference dynamically from OS prefers-color-scheme', () => {
		expect(resolveThemePreference('system', true)).toBe('dark');
		expect(resolveThemePreference('system', false)).toBe('light');
	});

	it('restricts dark mode exclusively to dashboard routes and keeps landing, login, and onboarding static light', () => {
		expect(isDashboardThemeRoute('/dashboard')).toBe(true);
		expect(isDashboardThemeRoute('/dashboard?tab=kanal')).toBe(true);
		expect(isDashboardThemeRoute('/dashboard-admin')).toBe(true);
		expect(isDashboardThemeRoute('/studio')).toBe(true);
		expect(isDashboardThemeRoute('/studio?tab=mcp')).toBe(true);
		expect(isDashboardThemeRoute('/keuangan')).toBe(true);
		expect(isDashboardThemeRoute('/dokumen')).toBe(true);

		expect(isDashboardThemeRoute('/')).toBe(false);
		expect(isDashboardThemeRoute('/#join-us')).toBe(false);
		expect(isDashboardThemeRoute('/join-us')).toBe(false);
		expect(isDashboardThemeRoute('/join-us?redirect=/dashboard')).toBe(false);
		expect(isDashboardThemeRoute('/overview')).toBe(false);
		expect(isDashboardThemeRoute('')).toBe(false);
		expect(isDashboardThemeRoute(null)).toBe(false);
	});
});

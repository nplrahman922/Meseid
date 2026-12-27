import { describe, expect, it } from 'vitest';
import {
	parseThemePreference,
	resolveThemePreference
} from './theme.types';

describe('Meseid Theme Preference & Resolution', () => {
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
});

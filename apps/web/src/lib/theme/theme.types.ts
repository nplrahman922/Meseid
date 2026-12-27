export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'meseid_theme';

export function parseThemePreference(raw: string | null | undefined): ThemePreference {
	if (raw === 'light' || raw === 'dark' || raw === 'system') {
		return raw;
	}
	return 'system';
}

export function resolveThemePreference(
	preference: ThemePreference,
	systemPrefersDark: boolean
): ResolvedTheme {
	if (preference === 'dark') return 'dark';
	if (preference === 'light') return 'light';
	return systemPrefersDark ? 'dark' : 'light';
}

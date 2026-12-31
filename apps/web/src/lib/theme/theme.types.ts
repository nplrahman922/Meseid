export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';
export type ThemeScope = 'dashboard' | 'public';

export const THEME_STORAGE_KEY = 'meseid_theme';

const DASHBOARD_THEME_ROUTE_PATTERN = /^\/(dashboard|dashboard-admin|studio|keuangan|dokumen)(\/|$)/;

export function isDashboardThemeRoute(pathname: string | null | undefined): boolean {
	if (!pathname) return false;
	const cleanPath = pathname.split('?')[0].split('#')[0] || '/';
	return DASHBOARD_THEME_ROUTE_PATTERN.test(cleanPath);
}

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

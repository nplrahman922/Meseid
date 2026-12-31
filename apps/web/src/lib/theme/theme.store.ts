import { writable } from 'svelte/store';
import {
	THEME_STORAGE_KEY,
	isDashboardThemeRoute,
	parseThemePreference,
	resolveThemePreference,
	type ResolvedTheme,
	type ThemePreference
} from './theme.types';

export const themePreference = writable<ThemePreference>('system');
export const resolvedTheme = writable<ResolvedTheme>('light');

function readSystemPrefersDark(): boolean {
	if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
		return false;
	}
	return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function readCurrentPathname(): string {
	if (typeof window === 'undefined' || !window.location) return '/';
	return window.location.pathname || '/';
}

function readStoredPreference(): ThemePreference {
	if (typeof window === 'undefined') return 'system';
	try {
		return parseThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
	} catch {
		return 'system';
	}
}

export function applyThemeToDocument(
	preference: ThemePreference,
	systemPrefersDark: boolean = readSystemPrefersDark(),
	pathname: string = readCurrentPathname()
): ResolvedTheme {
	const isDashboard = isDashboardThemeRoute(pathname);
	const desired = resolveThemePreference(preference, systemPrefersDark);
	const effective: ResolvedTheme = isDashboard ? desired : 'light';
	resolvedTheme.set(effective);

	if (typeof document !== 'undefined') {
		const root = document.documentElement;
		const isDarkActive = effective === 'dark';
		root.classList.toggle('dark', isDarkActive);
		root.dataset.theme = effective;
		root.dataset.themeScope = isDashboard ? 'dashboard' : 'public';
		root.dataset.themePreference = preference;
	}

	return effective;
}

export function syncThemeForPath(pathname: string = readCurrentPathname()): ResolvedTheme {
	const current = readStoredPreference();
	themePreference.set(current);
	return applyThemeToDocument(current, readSystemPrefersDark(), pathname);
}

export function setThemePreference(preference: ThemePreference): ResolvedTheme {
	const normalized = parseThemePreference(preference);
	themePreference.set(normalized);

	if (typeof window !== 'undefined') {
		try {
			window.localStorage.setItem(THEME_STORAGE_KEY, normalized);
		} catch {
			// Ignore storage quota / privacy mode errors
		}
	}

	return applyThemeToDocument(normalized);
}

export function initThemeSync(): () => void {
	const initial = readStoredPreference();
	themePreference.set(initial);
	applyThemeToDocument(initial, readSystemPrefersDark(), readCurrentPathname());

	if (typeof window === 'undefined') {
		return () => {};
	}

	const mediaQuery =
		typeof window.matchMedia === 'function'
			? window.matchMedia('(prefers-color-scheme: dark)')
			: null;

	const handleMediaChange = (event: MediaQueryListEvent) => {
		const current = readStoredPreference();
		if (current === 'system') {
			applyThemeToDocument('system', event.matches, readCurrentPathname());
		}
	};

	const handleStorageChange = (event: StorageEvent) => {
		if (event.key !== THEME_STORAGE_KEY) return;
		const nextPref = parseThemePreference(event.newValue);
		themePreference.set(nextPref);
		applyThemeToDocument(nextPref, readSystemPrefersDark(), readCurrentPathname());
	};

	mediaQuery?.addEventListener('change', handleMediaChange);
	window.addEventListener('storage', handleStorageChange);

	return () => {
		mediaQuery?.removeEventListener('change', handleMediaChange);
		window.removeEventListener('storage', handleStorageChange);
	};
}

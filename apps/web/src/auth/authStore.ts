import { writable } from 'svelte/store';

export interface AuthUser {
	id: string;
	email: string;
	role: 'owner' | 'admin';
	status: string;
}

export interface AuthOwner {
	id: string;
	owner_name?: string | null;
	business_name: string;
	business_type: string;
	timezone: string;
	status: string;
	suspended_reason?: string | null;
	onboarding_completed?: boolean;
	onboarding_offer_pending?: boolean;
}

export interface AuthSubscription {
	plan_name: string;
	display_name: string;
	status: string;
	current_period_end: string | null;
}

export interface AuthState {
	isLoading: boolean;
	isAuthenticated: boolean;
	user: AuthUser | null;
	owner: AuthOwner | null;
	subscription: AuthSubscription | null;
	error: string | null;
}

const initialState: AuthState = {
	isLoading: true,
	isAuthenticated: false,
	user: null,
	owner: null,
	subscription: null,
	error: null
};

export const authState = writable<AuthState>(initialState);

/**
 * Check currently logged in user from backend API (/api/auth/me)
 */
export async function checkAuth(options?: { silent?: boolean }): Promise<AuthState> {
	if (typeof window === 'undefined') {
		return initialState;
	}

	try {
		if (!options?.silent) {
			authState.update((s) => ({ ...s, isLoading: true, error: null }));
		}

		const res = await fetch('/api/auth/me', {
			method: 'GET',
			headers: { Accept: 'application/json' },
			credentials: 'include',
			cache: 'no-store'
		});

		if (res.ok) {
			const data = await res.json();
			const newState: AuthState = {
				isLoading: false,
				isAuthenticated: true,
				user: data.user || null,
				owner: data.owner || null,
				subscription: data.subscription || null,
				error: null
			};
			authState.set(newState);
			return newState;
		} else {
			const newState: AuthState = {
				isLoading: false,
				isAuthenticated: false,
				user: null,
				owner: null,
				subscription: null,
				error: null
			};
			authState.set(newState);
			return newState;
		}
	} catch (err: any) {
		const newState: AuthState = {
			isLoading: false,
			isAuthenticated: false,
			user: null,
			owner: null,
			subscription: null,
			error: err.message || 'Gagal memeriksa sesi'
		};
		authState.set(newState);
		return newState;
	}
}

let inflightSilentAuth: Promise<AuthState> | null = null;
let lastSilentAuthAt = 0;

/**
 * Menyegarkan sesi `/api/auth/me` secara senyap dengan throttling & deduplikasi in-flight
 * agar perubahan paket Pro, status suspended, atau profil usaha langsung terbaca tanpa F5.
 */
export async function syncAuthIfNeeded(options?: { minIntervalMs?: number }): Promise<AuthState | null> {
	if (typeof window === 'undefined') return null;
	const minIntervalMs = options?.minIntervalMs ?? 3000;
	const now = Date.now();
	if (inflightSilentAuth) return inflightSilentAuth;
	if (now - lastSilentAuthAt < minIntervalMs) return null;

	lastSilentAuthAt = now;
	inflightSilentAuth = checkAuth({ silent: true }).finally(() => {
		inflightSilentAuth = null;
	});
	return inflightSilentAuth;
}

/**
 * Initiate Google OAuth Login
 */
export function loginWithGoogle(returnUrl?: string) {
	if (typeof window === 'undefined') return;
	const params = returnUrl ? `?returnUrl=${encodeURIComponent(returnUrl)}` : '';
	window.location.href = `/api/auth/google${params}`;
}

/**
 * Log out from backend and redirect to landing page
 */
export async function logoutUser(redirectTo: string = '/') {
	if (typeof window === 'undefined') return;

	try {
		await fetch('/api/auth/logout', {
			method: 'POST',
			credentials: 'include'
		});
	} catch (err) {
		console.warn('Logout network error:', err);
	} finally {
		authState.set({
			isLoading: false,
			isAuthenticated: false,
			user: null,
			owner: null,
			subscription: null,
			error: null
		});
		window.location.href = redirectTo;
	}
}

/**
 * Route Guard for protected dashboard pages.
 * Redirects unauthenticated visitors to /join-us.
 * Redirects users with mismatched roles to their appropriate dashboard.
 * Returns true if authenticated with correct role, false if redirected.
 */
export async function requireAuth(expectedRole?: 'owner' | 'admin'): Promise<boolean> {
	if (typeof window === 'undefined') return false;

	const state = await checkAuth();

	if (!state.isAuthenticated || !state.user) {
		window.location.replace('/join-us');
		return false;
	}

	if (expectedRole && state.user.role !== expectedRole) {
		if (state.user.role === 'admin') {
			window.location.replace('/dashboard-admin');
		} else {
			window.location.replace('/dashboard');
		}
		return false;
	}

	return true;
}

/**
 * Route helper for /join-us:
 * If user is already authenticated, redirects them to /dashboard or /dashboard-admin.
 */
export async function redirectIfAuthenticated(): Promise<boolean> {
	if (typeof window === 'undefined') return false;

	const state = await checkAuth();
	if (state.isAuthenticated && state.user) {
		if (state.user.role === 'admin') {
			window.location.replace('/dashboard-admin');
		} else {
			window.location.replace('/dashboard');
		}
		return true;
	}
	return false;
}


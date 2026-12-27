import { get, writable } from 'svelte/store';

export type OwnerRealtimeDomain =
	| 'beranda'
	| 'kanal'
	| 'kb'
	| 'persona'
	| 'jam-operasional'
	| 'followup'
	| 'keuangan'
	| 'dokumen'
	| 'jadwal'
	| 'langganan'
	| 'pengaturan'
	| 'auth';

export type AdminRealtimeDomain =
	| 'admin-overview'
	| 'admin-owners'
	| 'admin-tokens'
	| 'admin-ai'
	| 'admin-billing'
	| 'admin-ops'
	| 'admin-governance';

export type RealtimeDomain = OwnerRealtimeDomain | AdminRealtimeDomain;

export type RealtimeConnectionStatus = 'idle' | 'connected' | 'reconnecting';

export const ALL_OWNER_DOMAINS: OwnerRealtimeDomain[] = [
	'beranda',
	'kanal',
	'kb',
	'persona',
	'jam-operasional',
	'followup',
	'keuangan',
	'dokumen',
	'jadwal',
	'langganan',
	'pengaturan',
	'auth'
];

export const ALL_ADMIN_DOMAINS: AdminRealtimeDomain[] = [
	'admin-overview',
	'admin-owners',
	'admin-tokens',
	'admin-ai',
	'admin-billing',
	'admin-ops',
	'admin-governance'
];

type DomainVersionMap = Record<RealtimeDomain, number>;

function createInitialVersions(): DomainVersionMap {
	const map = {} as DomainVersionMap;
	for (const d of [...ALL_OWNER_DOMAINS, ...ALL_ADMIN_DOMAINS]) {
		map[d] = 0;
	}
	return map;
}

export const domainRefreshKeys = writable<DomainVersionMap>(createInitialVersions());
export const realtimeConnectionStatus = writable<RealtimeConnectionStatus>('idle');

const COALESCE_MS = 300;
let pendingDomains = new Set<RealtimeDomain>();
let coalesceTimer: ReturnType<typeof setTimeout> | null = null;

function flushPendingDomains() {
	if (coalesceTimer) {
		clearTimeout(coalesceTimer);
		coalesceTimer = null;
	}
	if (pendingDomains.size === 0) return;

	const batch = Array.from(pendingDomains);
	pendingDomains = new Set();

	domainRefreshKeys.update((current) => {
		const next = { ...current };
		for (const domain of batch) {
			next[domain] = (next[domain] || 0) + 1;
		}
		return next;
	});
}

/**
 * Menaikkan counter `refreshKey` untuk domain tertentu.
 * Secara default di-coalesce selama 300ms agar burst event hanya memicu 1x silent re-fetch.
 */
export function bumpDomains(domains: RealtimeDomain[], options?: { immediate?: boolean }) {
	if (!Array.isArray(domains) || domains.length === 0) return;
	for (const d of domains) {
		pendingDomains.add(d);
	}
	if (options?.immediate) {
		flushPendingDomains();
		return;
	}
	if (!coalesceTimer) {
		coalesceTimer = setTimeout(flushPendingDomains, COALESCE_MS);
	}
}

export function bumpAllOwnerDomains(immediate = true) {
	bumpDomains(ALL_OWNER_DOMAINS, { immediate });
}

export function bumpAllAdminDomains(immediate = true) {
	bumpDomains(ALL_ADMIN_DOMAINS, { immediate });
}

/**
 * Berlangganan perubahan `refreshKey` untuk satu atau beberapa domain.
 * - Menyimpan snapshot versi awal saat dipanggil sehingga TIDAK memicu double-fetch saat mount.
 * - Jika tab browser sedang tersembunyi (`hidden`), menunda callback hingga tab kembali aktif.
 */
export function subscribeDomains(
	domains: RealtimeDomain[],
	onRefresh: () => void | Promise<void>
): () => void {
	const initial = get(domainRefreshKeys);
	const lastSeen: Partial<Record<RealtimeDomain, number>> = {};
	for (const d of domains) {
		lastSeen[d] = initial[d] || 0;
	}

	let pendingWhileHidden = false;
	let inFlight = false;
	let queuedAgain = false;

	const invokeRefresh = () => {
		if (inFlight) {
			queuedAgain = true;
			return;
		}
		inFlight = true;
		Promise.resolve(onRefresh())
			.catch(() => {
				// Panel menangani error secara lokal
			})
			.finally(() => {
				inFlight = false;
				if (queuedAgain) {
					queuedAgain = false;
					invokeRefresh();
				}
			});
	};

	const isHidden = () =>
		typeof document !== 'undefined' && document.visibilityState === 'hidden';

	const unsubscribeStore = domainRefreshKeys.subscribe((versions) => {
		let changed = false;
		for (const d of domains) {
			const nextVal = versions[d] || 0;
			if (nextVal !== (lastSeen[d] || 0)) {
				lastSeen[d] = nextVal;
				changed = true;
			}
		}
		if (!changed) return;

		if (isHidden()) {
			pendingWhileHidden = true;
			return;
		}
		invokeRefresh();
	});

	const handleVisibilityChange = () => {
		if (pendingWhileHidden && !isHidden()) {
			pendingWhileHidden = false;
			invokeRefresh();
		}
	};

	if (typeof document !== 'undefined') {
		document.addEventListener('visibilitychange', handleVisibilityChange);
	}

	return () => {
		unsubscribeStore();
		if (typeof document !== 'undefined') {
			document.removeEventListener('visibilitychange', handleVisibilityChange);
		}
	};
}

export function resetRefreshStoreForTests() {
	if (coalesceTimer) {
		clearTimeout(coalesceTimer);
		coalesceTimer = null;
	}
	pendingDomains = new Set();
	domainRefreshKeys.set(createInitialVersions());
	realtimeConnectionStatus.set('idle');
}

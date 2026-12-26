import { syncAuthIfNeeded } from '../../auth/authStore';
import {
	ALL_ADMIN_DOMAINS,
	ALL_OWNER_DOMAINS,
	bumpDomains,
	realtimeConnectionStatus,
	type RealtimeDomain
} from './refresh-store';

const BACKOFF_STEPS_MS = [3000, 6000, 15000, 30000];
const FOCUS_COOLDOWN_MS = 5000;

export interface StartRealtimeSyncOptions {
	onAuthInvalidated?: () => void | Promise<void>;
	onDomainsEvent?: (domains: RealtimeDomain[]) => void;
}

/**
 * Memulai 1 koneksi Server-Sent Events (SSE) terkelola per sesi dashboard (`owner` atau `admin`),
 * lengkap dengan exponential backoff reconnect dan catch-up refresh saat tab browser kembali aktif.
 */
export function startRealtimeSync(
	scope: 'owner' | 'admin',
	options?: StartRealtimeSyncOptions
): () => void {
	if (typeof window === 'undefined') {
		return () => {};
	}

	const endpoint = scope === 'admin' ? '/api/admin/events' : '/api/owner/events';
	const catchupDomains: RealtimeDomain[] =
		scope === 'admin' ? ALL_ADMIN_DOMAINS : ALL_OWNER_DOMAINS;

	let stopped = false;
	let eventSource: EventSource | null = null;
	let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
	let reconnectAttempt = 0;
	let lastFocusSyncAt = Date.now();
	let hasConnectedOnce = false;

	const closeStream = () => {
		if (eventSource) {
			eventSource.close();
			eventSource = null;
		}
	};

	const scheduleReconnect = () => {
		if (stopped || reconnectTimer) return;
		realtimeConnectionStatus.set('reconnecting');
		const delay = BACKOFF_STEPS_MS[Math.min(reconnectAttempt, BACKOFF_STEPS_MS.length - 1)];
		reconnectAttempt += 1;
		reconnectTimer = setTimeout(() => {
			reconnectTimer = null;
			connect();
		}, delay);
	};

	const handleInvalidatePayload = (rawData: string) => {
		try {
			const parsed = JSON.parse(rawData) as { domains?: RealtimeDomain[] };
			const domains = Array.isArray(parsed?.domains) ? parsed.domains : [];
			if (domains.length === 0) return;

			if (domains.includes('auth')) {
				syncAuthIfNeeded({ minIntervalMs: 500 }).finally(() => {
					options?.onAuthInvalidated?.();
				});
			}

			bumpDomains(domains);
			options?.onDomainsEvent?.(domains);
		} catch {
			// Abaikan payload malformed
		}
	};

	const connect = () => {
		if (stopped || typeof EventSource === 'undefined') return;
		closeStream();

		try {
			const es = new EventSource(endpoint, { withCredentials: true });
			eventSource = es;

			es.addEventListener('connected', () => {
				if (stopped) return;
				const wasReconnecting = hasConnectedOnce;
				hasConnectedOnce = true;
				reconnectAttempt = 0;
				realtimeConnectionStatus.set('connected');

				// Jika baru tersambung ulang setelah sempat putus, lakukan catch-up refresh ringan
				if (wasReconnecting) {
					syncAuthIfNeeded({ minIntervalMs: 2000 }).finally(() => {
						options?.onAuthInvalidated?.();
					});
					bumpDomains(catchupDomains);
				}
			});

			es.addEventListener('invalidate', (ev: MessageEvent) => {
				if (stopped) return;
				handleInvalidatePayload(ev.data);
			});

			es.addEventListener('rejected', () => {
				closeStream();
				scheduleReconnect();
			});

			es.onerror = () => {
				closeStream();
				scheduleReconnect();
			};
		} catch {
			scheduleReconnect();
		}
	};

	const handleReturnActive = () => {
		if (stopped) return;
		if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

		const now = Date.now();
		if (now - lastFocusSyncAt < FOCUS_COOLDOWN_MS) return;
		lastFocusSyncAt = now;

		syncAuthIfNeeded({ minIntervalMs: FOCUS_COOLDOWN_MS }).finally(() => {
			options?.onAuthInvalidated?.();
		});
		bumpDomains(catchupDomains);

		if (!eventSource || eventSource.readyState === EventSource.CLOSED) {
			if (reconnectTimer) {
				clearTimeout(reconnectTimer);
				reconnectTimer = null;
			}
			reconnectAttempt = 0;
			connect();
		}
	};

	window.addEventListener('focus', handleReturnActive);
	document.addEventListener('visibilitychange', handleReturnActive);
	connect();

	return () => {
		stopped = true;
		if (reconnectTimer) {
			clearTimeout(reconnectTimer);
			reconnectTimer = null;
		}
		closeStream();
		realtimeConnectionStatus.set('idle');
		window.removeEventListener('focus', handleReturnActive);
		document.removeEventListener('visibilitychange', handleReturnActive);
	};
}

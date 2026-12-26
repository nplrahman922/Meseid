import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	bumpAllAdminDomains,
	bumpDomains,
	resetRefreshStoreForTests,
	subscribeDomains
} from './refresh-store';

afterEach(() => {
	resetRefreshStoreForTests();
	vi.useRealTimers();
});

describe('refresh-store (unified domain refreshKey)', () => {
	it('does NOT trigger double-fetch on mount when global refreshKey is already > 0', () => {
		bumpAllAdminDomains(true);
		const onRefresh = vi.fn();

		const unsub = subscribeDomains(['admin-overview'], onRefresh);
		expect(onRefresh).not.toHaveBeenCalled();

		bumpDomains(['admin-overview'], { immediate: true });
		expect(onRefresh).toHaveBeenCalledTimes(1);

		unsub();
	});

	it('coalesces rapid burst invalidations into a single callback', () => {
		vi.useFakeTimers();
		const onRefresh = vi.fn();

		const unsub = subscribeDomains(['keuangan', 'dokumen'], onRefresh);

		bumpDomains(['keuangan']);
		bumpDomains(['dokumen']);
		bumpDomains(['keuangan']);

		expect(onRefresh).not.toHaveBeenCalled();
		vi.advanceTimersByTime(350);
		expect(onRefresh).toHaveBeenCalledTimes(1);

		unsub();
	});

	it('ignores unrelated domains', () => {
		const onRefresh = vi.fn();
		const unsub = subscribeDomains(['jadwal'], onRefresh);

		bumpDomains(['keuangan', 'kb'], { immediate: true });
		expect(onRefresh).not.toHaveBeenCalled();

		bumpDomains(['jadwal'], { immediate: true });
		expect(onRefresh).toHaveBeenCalledTimes(1);

		unsub();
	});
});

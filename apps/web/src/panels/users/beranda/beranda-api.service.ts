import { sanitizeUserErrorMessage } from '../../../lib/errorMessage';
import type { BerandaSummaryResponse } from './beranda.types';

/**
 * Mengambil ringkasan data operasional real-time untuk halaman Beranda owner.
 */
export async function fetchBerandaSummary(): Promise<BerandaSummaryResponse> {
	const res = await fetch('/api/owner/beranda/summary', {
		credentials: 'include',
		headers: { Accept: 'application/json' }
	});
	const json = await res.json().catch(() => null);
	if (!res.ok || !json?.data?.summary) {
		throw new Error(
			sanitizeUserErrorMessage(
				json?.message || json?.error,
				'Gagal memuat ringkasan Beranda.',
				res.status
			)
		);
	}
	return json.data.summary as BerandaSummaryResponse;
}

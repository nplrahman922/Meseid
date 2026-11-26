export interface OwnerProfileApiPayload {
	user: {
		id: string;
		email: string;
		role: string;
	};
	owner: {
		id: string;
		owner_name?: string | null;
		business_name: string;
		business_type: string;
		custom_business_type?: string | null;
		business_description?: string | null;
		phone?: string | null;
		onboarding_completed: boolean;
		timezone: string;
		status: string;
	};
}

export interface UpdateOwnerProfilePayload {
	owner_name?: string;
	business_name?: string;
	business_type?: string;
	custom_business_type?: string;
	business_description?: string;
	phone?: string;
	timezone?: string;
}

/**
 * Mengambil profil owner & bisnis asli dari GET /api/owner/profile.
 */
export async function fetchOwnerProfile(): Promise<OwnerProfileApiPayload> {
	const res = await fetch('/api/owner/profile', {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal memuat profil usaha.');
	}

	return (await res.json()) as OwnerProfileApiPayload;
}

/**
 * Memperbarui profil pemilik, profil usaha & zona waktu ke PUT /api/owner/profile.
 */
export async function updateOwnerProfile(
	payload: UpdateOwnerProfilePayload
): Promise<OwnerProfileApiPayload['owner']> {
	const res = await fetch('/api/owner/profile', {
		method: 'PUT',
		headers: {
			'Content-Type': 'application/json',
			Accept: 'application/json'
		},
		credentials: 'include',
		body: JSON.stringify(payload)
	});

	const json = await res.json().catch(() => ({}));
	if (!res.ok) {
		throw new Error(json.message || 'Gagal menyimpan profil usaha.');
	}

	return json?.data?.owner;
}

function extractDownloadFilename(disposition: string | null, fallbackHeader: string | null): string {
	if (fallbackHeader?.trim()) return fallbackHeader.trim();
	if (disposition) {
		const match = disposition.match(/filename="?([^";]+)"?/i);
		if (match?.[1]) return match[1].trim();
	}
	return `meseid-ekspor-${new Date().toISOString().slice(0, 10)}.zip`;
}

/**
 * Mengunduh arsip ekspor data akun UU PDP Pasal 13 (.zip) dari GET /api/owner/account/export.
 */
export async function exportOwnerArchive(): Promise<{ blob: Blob; filename: string }> {
	const res = await fetch('/api/owner/account/export', {
		method: 'GET',
		headers: { Accept: 'application/zip, application/json' },
		credentials: 'include'
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal menyiapkan berkas ekspor data.');
	}

	const blob = await res.blob();
	const filename = extractDownloadFilename(
		res.headers.get('Content-Disposition'),
		res.headers.get('X-Export-Filename')
	);
	return { blob, filename };
}

/**
 * Menghapus permanen seluruh data tenant sesuai UU PDP melalui DELETE /api/owner/account.
 */
export async function deleteOwnerAccount(confirmText: string): Promise<{ message: string }> {
	const res = await fetch('/api/owner/account', {
		method: 'DELETE',
		headers: {
			'Content-Type': 'application/json',
			Accept: 'application/json'
		},
		credentials: 'include',
		body: JSON.stringify({ confirm: confirmText })
	});

	const json = await res.json().catch(() => ({}));
	if (!res.ok) {
		throw new Error(json.message || 'Gagal menghapus data akun.');
	}

	return {
		message: json?.message || 'Seluruh data akun berhasil dihapus sesuai UU PDP.'
	};
}

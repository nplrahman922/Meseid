export interface OwnerProfileApiPayload {
	user: {
		id: string;
		email: string;
		role: string;
	};
	owner: {
		id: string;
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
 * Memperbarui profil usaha & zona waktu owner ke PUT /api/owner/profile.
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

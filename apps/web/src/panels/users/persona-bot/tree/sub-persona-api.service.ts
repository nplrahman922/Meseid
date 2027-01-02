import type {
	CreateSubPersonaPayload,
	ParentPersona,
	PersonaFactorTreeData,
	SubPersonaItem,
	UpdateSubPersonaPayload
} from './sub-persona.types';

const BASE = '/api/owner/personalisasi/sub-personas';

async function parseApiResponse<T>(res: Response, fallbackMsg: string): Promise<T> {
	const json = await res.json().catch(() => ({}));
	if (!res.ok) {
		throw new Error(json?.message || json?.error || fallbackMsg);
	}
	return (json?.data ?? json) as T;
}

export async function fetchPersonaFactorTree(): Promise<PersonaFactorTreeData> {
	const res = await fetch(`${BASE}/tree`, {
		headers: { Accept: 'application/json' },
		credentials: 'include',
		cache: 'no-store'
	});
	const data = await parseApiResponse<{ tree: PersonaFactorTreeData }>(
		res,
		'Gagal memuat Peta Pohon Persona.'
	);
	return data.tree;
}

export async function listSubPersonas(parentPersona?: ParentPersona): Promise<SubPersonaItem[]> {
	const qs = parentPersona ? `?parent_persona=${encodeURIComponent(parentPersona)}` : '';
	const res = await fetch(`${BASE}${qs}`, {
		headers: { Accept: 'application/json' },
		credentials: 'include',
		cache: 'no-store'
	});
	const data = await parseApiResponse<{ items: SubPersonaItem[] }>(
		res,
		'Gagal memuat daftar sub-persona.'
	);
	return data.items || [];
}

export async function createSubPersona(payload: CreateSubPersonaPayload): Promise<SubPersonaItem> {
	const res = await fetch(BASE, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(payload)
	});
	const data = await parseApiResponse<{ item: SubPersonaItem }>(res, 'Gagal membuat sub-persona.');
	return data.item;
}

export async function updateSubPersona(
	id: string,
	payload: UpdateSubPersonaPayload
): Promise<SubPersonaItem> {
	const res = await fetch(`${BASE}/${encodeURIComponent(id)}`, {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(payload)
	});
	const data = await parseApiResponse<{ item: SubPersonaItem }>(
		res,
		'Gagal memperbarui sub-persona.'
	);
	return data.item;
}

export async function deleteSubPersona(id: string): Promise<void> {
	const res = await fetch(`${BASE}/${encodeURIComponent(id)}`, {
		method: 'DELETE',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	await parseApiResponse(res, 'Gagal menghapus sub-persona.');
}

export async function syncSubPersonaKb(
	id: string,
	payload: { kb_ids?: string[]; sheet_source_ids?: string[] }
): Promise<{ kb_ids: string[]; sheet_source_ids: string[] }> {
	const res = await fetch(`${BASE}/${encodeURIComponent(id)}/kb`, {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(payload)
	});
	return await parseApiResponse(res, 'Gagal menyinkronkan KB sub-persona.');
}

export async function assignTargetsToSubPersona(
	id: string,
	payload: { access_rule_ids: string[]; mode?: 'assign' | 'unassign' | 'replace' }
): Promise<{ updated_count: number }> {
	const res = await fetch(`${BASE}/${encodeURIComponent(id)}/targets`, {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(payload)
	});
	return await parseApiResponse(res, 'Gagal menugaskan nomor/grup ke sub-persona.');
}

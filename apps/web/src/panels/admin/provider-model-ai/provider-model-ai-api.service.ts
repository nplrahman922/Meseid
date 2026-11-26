import type {
	AdminAiPresetItem,
	DiscoveredProviderModel,
	ListAiProvidersResponse,
	PresetSandboxTestResult,
	UpsertAdminPresetPayload,
	UpsertAiProviderPayload
} from './provider-model-ai.types';

async function readError(res: Response, fallback: string): Promise<string> {
	if (res.status === 401 || res.status === 403) {
		return 'Sesi Admin tidak valid atau akses ditolak. Silakan login ulang.';
	}
	try {
		const json = await res.json();
		if (typeof json?.message === 'string' && json.message.trim()) return json.message;
		if (typeof json?.error?.message === 'string' && json.error.message.trim()) {
			return json.error.message;
		}
	} catch {
		// ignore
	}
	return fallback;
}

export async function fetchAiProviders(): Promise<ListAiProvidersResponse> {
	const res = await fetch('/api/admin/ai/providers', {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readError(res, 'Gagal memuat daftar provider AI.'));
	const json = await res.json();
	const payload = json?.data?.providers ? json.data : json;
	return payload as ListAiProvidersResponse;
}

export async function saveAiProvider(payload: UpsertAiProviderPayload): Promise<string> {
	const { id, ...body } = payload;
	const url = id ? `/api/admin/ai/providers/${encodeURIComponent(id)}` : '/api/admin/ai/providers';
	const res = await fetch(url, {
		method: id ? 'PUT' : 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(body)
	});
	if (!res.ok) throw new Error(await readError(res, 'Gagal menyimpan provider AI.'));
	const json = await res.json();
	return json?.message || 'Provider AI berhasil disimpan.';
}

export async function toggleAiProvider(id: string, isActive: boolean): Promise<string> {
	const res = await fetch(`/api/admin/ai/providers/${encodeURIComponent(id)}/toggle`, {
		method: 'PATCH',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify({ isActive })
	});
	if (!res.ok) throw new Error(await readError(res, 'Gagal mengubah status provider AI.'));
	const json = await res.json();
	return json?.message || 'Status provider AI diperbarui.';
}

export async function deleteAiProvider(id: string): Promise<string> {
	const res = await fetch(`/api/admin/ai/providers/${encodeURIComponent(id)}`, {
		method: 'DELETE',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readError(res, 'Gagal menghapus provider AI.'));
	const json = await res.json();
	return json?.message || 'Provider AI dihapus.';
}

export async function testAiProviderConnection(id: string): Promise<{
	status: 'healthy' | 'error';
	latencyMs: number;
	modelsCount: number;
	error: string | null;
}> {
	const res = await fetch(`/api/admin/ai/providers/${encodeURIComponent(id)}/test`, {
		method: 'POST',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readError(res, 'Gagal menguji koneksi provider AI.'));
	const json = await res.json();
	return (json?.result ?? json?.data?.result) as {
		status: 'healthy' | 'error';
		latencyMs: number;
		modelsCount: number;
		error: string | null;
	};
}

export async function discoverProviderModels(id: string): Promise<DiscoveredProviderModel[]> {
	const res = await fetch(`/api/admin/ai/providers/${encodeURIComponent(id)}/discover-models`, {
		method: 'POST',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readError(res, 'Gagal menarik daftar model dari provider.'));
	const json = await res.json();
	const list = json?.models ?? json?.data?.models ?? [];
	return Array.isArray(list) ? (list as DiscoveredProviderModel[]) : [];
}

export async function fetchAdminPresets(): Promise<AdminAiPresetItem[]> {
	const res = await fetch('/api/admin/ai/presets', {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readError(res, 'Gagal memuat katalog preset model AI.'));
	const json = await res.json();
	const list = json?.presets ?? json?.data?.presets ?? [];
	return Array.isArray(list) ? (list as AdminAiPresetItem[]) : [];
}

export async function saveAdminPreset(payload: UpsertAdminPresetPayload): Promise<string> {
	const { id, ...body } = payload;
	const url = id ? `/api/admin/ai/presets/${encodeURIComponent(id)}` : '/api/admin/ai/presets';
	const res = await fetch(url, {
		method: id ? 'PUT' : 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(body)
	});
	if (!res.ok) throw new Error(await readError(res, 'Gagal menyimpan preset model AI.'));
	const json = await res.json();
	return json?.message || 'Preset model AI berhasil disimpan.';
}

export async function toggleAdminPreset(id: string, isActive: boolean): Promise<string> {
	const res = await fetch(`/api/admin/ai/presets/${encodeURIComponent(id)}/toggle`, {
		method: 'PATCH',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify({ isActive })
	});
	if (!res.ok) throw new Error(await readError(res, 'Gagal mengubah status preset AI.'));
	const json = await res.json();
	return json?.message || 'Status preset model diperbarui.';
}

export async function deleteAdminPreset(id: string): Promise<string> {
	const res = await fetch(`/api/admin/ai/presets/${encodeURIComponent(id)}`, {
		method: 'DELETE',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readError(res, 'Gagal menghapus preset AI.'));
	const json = await res.json();
	return json?.message || 'Preset model dihapus.';
}

export async function testAdminPresetSandbox(
	id: string,
	prompt?: string
): Promise<PresetSandboxTestResult> {
	const res = await fetch(`/api/admin/ai/presets/${encodeURIComponent(id)}/test`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(prompt ? { prompt } : {})
	});
	if (!res.ok) throw new Error(await readError(res, 'Uji prompt sandbox preset AI gagal.'));
	const json = await res.json();
	return (json?.result ?? json?.data?.result) as PresetSandboxTestResult;
}

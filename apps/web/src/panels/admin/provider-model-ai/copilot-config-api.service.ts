import type {
	AdminCopilotPlatformConfig,
	CopilotToolSandboxTestResult,
	UpdateCopilotConfigPayload
} from './copilot-config.types';

async function readError(res: Response, fallback: string): Promise<string> {
	if (res.status === 401 || res.status === 403) {
		return 'Sesi Admin tidak valid atau akses ditolak.';
	}
	try {
		const json = await res.json();
		if (typeof json?.message === 'string' && json.message.trim()) return json.message;
	} catch {
		// ignore
	}
	return fallback;
}

export async function fetchAdminCopilotConfig(): Promise<AdminCopilotPlatformConfig> {
	const res = await fetch('/api/admin/ai/copilot-config', {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readError(res, 'Gagal memuat konfigurasi Copilot AI.'));
	const json = await res.json();
	return (json?.data?.config ?? json?.config) as AdminCopilotPlatformConfig;
}

export async function saveAdminCopilotConfig(
	payload: UpdateCopilotConfigPayload
): Promise<{ config: AdminCopilotPlatformConfig; message: string }> {
	const res = await fetch('/api/admin/ai/copilot-config', {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(payload)
	});
	if (!res.ok) throw new Error(await readError(res, 'Gagal menyimpan konfigurasi Copilot AI.'));
	const json = await res.json();
	return {
		config: (json?.data?.config ?? json?.config) as AdminCopilotPlatformConfig,
		message: json?.message || 'Konfigurasi Copilot AI berhasil disimpan.'
	};
}

export async function testAdminCopilotToolCalling(payload?: {
	primaryProviderId?: string | null;
	primaryModelId?: string | null;
}): Promise<CopilotToolSandboxTestResult> {
	const res = await fetch('/api/admin/ai/copilot-config/test', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(payload || {})
	});
	if (!res.ok) throw new Error(await readError(res, 'Gagal menguji Tool Calling Copilot.'));
	const json = await res.json();
	return (json?.data?.result ?? json?.result) as CopilotToolSandboxTestResult;
}

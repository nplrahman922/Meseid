import type {
	CreatedMcpTokenResult,
	CreateMcpTokenInput,
	McpAuditProposalItem,
	OwnerMcpTokenSummary
} from './studio.types';

async function parseError(res: Response, fallback: string): Promise<string> {
	try {
		const json = await res.json();
		if (typeof json?.message === 'string' && json.message.trim()) return json.message;
	} catch {
		// ignore malformed json
	}
	return fallback;
}

export async function fetchMcpTokens(): Promise<OwnerMcpTokenSummary[]> {
	const res = await fetch('/api/owner/mcp/tokens', {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include',
		cache: 'no-store'
	});
	if (!res.ok) throw new Error(await parseError(res, 'Gagal memuat daftar token MCP.'));
	const json = await res.json();
	return (json?.tokens ?? json?.data?.tokens ?? []) as OwnerMcpTokenSummary[];
}

export async function createMcpToken(input: CreateMcpTokenInput): Promise<CreatedMcpTokenResult> {
	const res = await fetch('/api/owner/mcp/tokens', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(input)
	});
	if (!res.ok) throw new Error(await parseError(res, 'Gagal membuat token akses MCP.'));
	const json = await res.json();
	return {
		token: (json?.token ?? json?.data?.token) as OwnerMcpTokenSummary,
		plainToken: String(json?.plainToken ?? json?.data?.plainToken ?? '')
	};
}

export async function revokeMcpToken(tokenId: string): Promise<void> {
	const res = await fetch(`/api/owner/mcp/tokens/${encodeURIComponent(tokenId)}`, {
		method: 'DELETE',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await parseError(res, 'Gagal mencabut token akses MCP.'));
}

export async function fetchMcpAuditProposals(options?: {
	source?: 'all' | 'mcp_server' | 'copilot_ui' | 'studio_ui';
	status?: string;
	limit?: number;
}): Promise<McpAuditProposalItem[]> {
	const params = new URLSearchParams();
	if (options?.source && options.source !== 'all') params.set('source', options.source);
	if (options?.status && options.status !== 'all') params.set('status', options.status);
	if (options?.limit) params.set('limit', String(options.limit));
	const qs = params.toString() ? `?${params.toString()}` : '';

	const res = await fetch(`/api/owner/mcp/audit${qs}`, {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include',
		cache: 'no-store'
	});
	if (!res.ok) throw new Error(await parseError(res, 'Gagal memuat riwayat perubahan MCP.'));
	const json = await res.json();
	return (json?.items ?? json?.data?.items ?? []) as McpAuditProposalItem[];
}

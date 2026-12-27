import type { McpAllowedDomain, McpClientPreset } from './studio.types';

const DOMAIN_SHORT_MAP: Record<string, string> = {
	kb: 'KB',
	'knowledge-base': 'KB',
	persona: 'Persona',
	'persona-bot': 'Persona',
	'jam-operasional': 'Jam Buka',
	kanal: 'Moderasi & WA',
	followup: 'Follow-Up',
	beranda: 'Umum'
};

export function formatDomainTag(domain?: string | null): string {
	if (!domain) return 'Studio';
	return DOMAIN_SHORT_MAP[domain] || domain;
}

export function formatAllowedDomainsSummary(domains: McpAllowedDomain[]): string {
	if (!domains || domains.length === 0) return 'Tidak ada';
	if (domains.length >= 4) return 'Semua operasional';
	return domains.map((d) => formatDomainTag(d)).join(' & ');
}

export function formatRelativeTimeId(iso?: string | null): string {
	if (!iso) return 'Belum dipakai';
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return '-';

	const diffMs = Date.now() - date.getTime();
	const diffMin = Math.floor(diffMs / 60_000);
	if (diffMin < 1) return 'Baru saja';
	if (diffMin < 60) return `${diffMin} menit lalu`;

	const diffHours = Math.floor(diffMin / 60);
	if (diffHours < 24) {
		return `Hari ini · ${date.toLocaleTimeString('id-ID', {
			hour: '2-digit',
			minute: '2-digit'
		})}`;
	}
	if (diffHours < 48) return 'Kemarin';

	return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

export function buildMcpClientConfigSnippet(
	preset: McpClientPreset,
	endpointUrl: string,
	tokenValue?: string | null
): string {
	const token = tokenValue?.trim() ? tokenValue.trim() : '<TOKEN_ANDA>';

	if (preset === 'claude-code') {
		return [
			'claude mcp add meseid --transport http \\',
			`  ${endpointUrl} \\`,
			`  --header "Authorization: Bearer ${token}"`
		].join('\n');
	}

	if (preset === 'antigravity') {
		return JSON.stringify(
			{
				mcpServers: {
					meseid: {
						serverUrl: endpointUrl,
						headers: {
							Authorization: `Bearer ${token}`
						}
					}
				}
			},
			null,
			2
		);
	}

	return JSON.stringify(
		{
			mcpServers: {
				meseid: {
					url: endpointUrl,
					headers: {
						Authorization: `Bearer ${token}`
					}
				}
			}
		},
		null,
		2
	);
}

import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
	createAdminAlert,
	deleteModerationLexicon,
	fetchAdminAlerts,
	fetchAdminChannelsHealth,
	fetchAdminSystemLogs,
	fetchModerationLexicons,
	purgeOldSystemLogs,
	resetStaleChannel,
	toggleModerationLexicon,
	updateAdminAlertStatus,
	upsertModerationLexicon
} from './log-error-api.service';

describe('Admin Log Error & Alert API Service & Hygiene Guard', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('calls ops alerts, system logs, purge, channels health, and moderation endpoints cleanly', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(
				new Response(
					JSON.stringify({
						status: 'ok',
						items: [],
						summary: {
							totalAlerts: 0,
							openAlerts: 0,
							acknowledgedAlerts: 0,
							resolvedAlerts: 0,
							openCritical: 0,
							openHigh: 0
						}
					}),
					{ status: 200 }
				)
			)
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', message: 'Alert created' }), { status: 201 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', message: 'Alert updated' }), { status: 200 }))
			.mockResolvedValueOnce(
				new Response(
					JSON.stringify({
						status: 'ok',
						health24h: [],
						components: ['ai'],
						items: [],
						summary: { totalLogs: 0, errors24h: 0, warns24h: 0, olderThan30d: 0 }
					}),
					{ status: 200 }
				)
			)
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', message: 'Purged' }), { status: 200 }))
			.mockResolvedValueOnce(
				new Response(
					JSON.stringify({
						status: 'ok',
						items: [],
						summary: { totalConnections: 0, healthyCount: 0, errorCount: 0, disconnectedCount: 0 }
					}),
					{ status: 200 }
				)
			)
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', message: 'Channel reset' }), { status: 200 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', lexicons: [], total: 0 }), { status: 200 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', message: 'Saved term' }), { status: 200 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', message: 'Toggled term' }), { status: 200 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', message: 'Deleted term' }), { status: 200 }));

		vi.stubGlobal('fetch', fetchMock);

		const alerts = await fetchAdminAlerts({ status: 'open', severity: 'critical' });
		expect(alerts.items).toEqual([]);
		expect(fetchMock).toHaveBeenNthCalledWith(
			1,
			'/api/admin/ops/alerts?status=open&severity=critical',
			expect.objectContaining({ method: 'GET', credentials: 'include' })
		);

		await createAdminAlert({ severity: 'high', title: 'Test', description: 'Desc' });
		await updateAdminAlertStatus('alert-1', 'resolved');
		expect(fetchMock).toHaveBeenNthCalledWith(
			3,
			'/api/admin/ops/alerts/alert-1',
			expect.objectContaining({ method: 'PATCH', credentials: 'include' })
		);

		const logs = await fetchAdminSystemLogs({ level: 'error', component: 'ai', search: '429' });
		expect(logs.components).toEqual(['ai']);

		await purgeOldSystemLogs(30);
		expect(fetchMock).toHaveBeenNthCalledWith(
			5,
			'/api/admin/ops/logs/purge',
			expect.objectContaining({ method: 'POST', credentials: 'include' })
		);

		await fetchAdminChannelsHealth();
		await resetStaleChannel('owner-1', 'whatsapp', 'conn-1');
		expect(fetchMock).toHaveBeenNthCalledWith(
			7,
			'/api/admin/ops/channels/owner-1/reset-stale',
			expect.objectContaining({ method: 'POST', credentials: 'include' })
		);

		await fetchModerationLexicons({ category: 'sara' });
		await upsertModerationLexicon({ term: 'slot gacor', category: 'spam' });
		await toggleModerationLexicon('lex-1', false);
		await deleteModerationLexicon('lex-1');
		expect(fetchMock).toHaveBeenNthCalledWith(
			11,
			'/api/admin/moderation/lexicons/lex-1',
			expect.objectContaining({ method: 'DELETE', credentials: 'include' })
		);
	});

	it('enforces AGENTS.md file line limits (< 400) across all log-error files', () => {
		const files = [
			'log-error.types.ts',
			'log-error-api.service.ts',
			'LogErrorRoot.svelte',
			'components/AlertsManagementCard.svelte',
			'components/LiveComponentsHealthGrid.svelte',
			'components/SystemHealthTableCard.svelte',
			'components/BotSessionsHealthCard.svelte',
			'components/ModerationLexiconsCard.svelte'
		];
		for (const rel of files) {
			const lines = readFileSync(join(__dirname, rel), 'utf8').split('\n').length;
			expect(lines).toBeLessThanOrEqual(400);
		}
	});
});

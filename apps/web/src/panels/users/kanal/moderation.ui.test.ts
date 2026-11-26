import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchModerationSettings, updateModerationSettings } from './moderation.service';
import {
	blockModerationSender,
	fetchBlockedTargetKeys,
	fetchModerationLogs,
	fetchModerationStrikes,
	resetModerationStrike
} from './moderation-tracking.service';
import {
	filterLogsByQuery,
	filterStrikesByQuery,
	getDecisionSourceLabel
} from './moderation-tracking.utils';
import type { ModerationLogItem, ModerationStrikeItem } from './kanal.types';

describe('Kanal Moderation UI Services & Utils', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('fetches & updates moderation settings including mode and instructions', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					status: 'ok',
					data: {
						config: {
							banned_words: ['spam'],
							group_moderation_enabled: true,
							group_moderation_mode: 'smart_ai',
							group_moderation_instructions: 'Izinkan istilah petshop'
						}
					}
				})
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ status: 'ok' })
			});
		vi.stubGlobal('fetch', fetchMock);

		const loaded = await fetchModerationSettings();
		expect(loaded.success).toBe(true);
		expect(loaded.groupModerationMode).toBe('smart_ai');
		expect(loaded.groupModerationInstructions).toBe('Izinkan istilah petshop');

		const saved = await updateModerationSettings(['spam'], true, 'strict', '   ');
		expect(saved.success).toBe(true);
		const putBody = JSON.parse(fetchMock.mock.calls[1][1].body);
		expect(putBody.group_moderation_mode).toBe('strict');
		expect(putBody.group_moderation_instructions).toBeNull();
	});

	it('handles strike listing, log filtering, reset strike, and manual blocking', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					status: 'ok',
					data: {
						strikes: [{ id: 's1', sender_id: '628111', warning_count: 3 }],
						summary: { total_offenders: 1, flagged_three_plus: 1 }
					}
				})
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					status: 'ok',
					data: { logs: [{ id: 'l1', decision_source: 'ai_verified' }] }
				})
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ status: 'ok' })
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ status: 'ok' })
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					status: 'ok',
					data: {
						rules: [
							{ channel: 'whatsapp', target_id: '628111', status: 'blocked' },
							{ channel: 'whatsapp', target_id: '628222', status: 'active' }
						]
					}
				})
			});
		vi.stubGlobal('fetch', fetchMock);

		const strikesRes = await fetchModerationStrikes({ channel: 'whatsapp', minWarnings: 3 });
		expect(strikesRes.success).toBe(true);
		expect(strikesRes.summary?.flagged_three_plus).toBe(1);
		expect(fetchMock.mock.calls[0][0]).toContain('channel=whatsapp');
		expect(fetchMock.mock.calls[0][0]).toContain('min_warnings=3');

		const logsRes = await fetchModerationLogs({ senderId: '628111', chatId: '120363@g.us' });
		expect(logsRes.success).toBe(true);
		expect(logsRes.logs).toHaveLength(1);
		expect(fetchMock.mock.calls[1][0]).toContain('sender_id=628111');
		expect(fetchMock.mock.calls[1][0]).toContain('chat_id=120363%40g.us');

		const blockRes = await blockModerationSender({
			channel: 'whatsapp',
			senderId: '628111',
			senderName: 'Budi'
		});
		expect(blockRes.success).toBe(true);
		expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toMatchObject({
			channel: 'whatsapp',
			target_type: 'number',
			target_id: '628111',
			status: 'blocked'
		});

		const resetRes = await resetModerationStrike('s1');
		expect(resetRes.success).toBe(true);
		expect(fetchMock.mock.calls[3][1].method).toBe('DELETE');

		const blockedSet = await fetchBlockedTargetKeys();
		expect(blockedSet.has('whatsapp:628111')).toBe(true);
		expect(blockedSet.has('whatsapp:628222')).toBe(false);
	});

	it('filters strikes/logs and formats decision labels cleanly', () => {
		const strikes: ModerationStrikeItem[] = [
			{
				id: '1',
				owner_id: 'o1',
				channel: 'whatsapp',
				chat_id: 'g1',
				chat_title: 'Grup Petshop',
				sender_id: '628111',
				sender_name: 'Andi',
				warning_count: 3,
				last_category: 'profanity',
				last_matched_word: 'anjing',
				last_violation_at: '2026-11-13T10:00:00Z',
				created_at: '2026-11-13T10:00:00Z',
				updated_at: '2026-11-13T10:00:00Z'
			}
		];
		const logs: ModerationLogItem[] = [
			{
				id: 'l1',
				owner_id: 'o1',
				channel: 'telegram',
				chat_id: 'g2',
				chat_title: 'Grup Promo',
				sender_id: '999',
				sender_name: 'Tono',
				category: 'spam',
				matched_word: 'slot',
				message_text: 'Link slot gacor',
				decision_source: 'hard_block',
				ai_reason: null,
				strike_number: 1,
				created_at: '2026-11-13T10:00:00Z'
			}
		];

		expect(filterStrikesByQuery(strikes, 'petshop')).toHaveLength(1);
		expect(filterStrikesByQuery(strikes, 'tidakada')).toHaveLength(0);
		expect(filterLogsByQuery(logs, 'gacor')).toHaveLength(1);
		expect(getDecisionSourceLabel('ai_verified')).toBe('AI Verifier');
		expect(getDecisionSourceLabel('hard_block')).toBe('Strict / Langsung');
	});
});

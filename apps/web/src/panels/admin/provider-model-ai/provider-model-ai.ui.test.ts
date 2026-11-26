import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { PROVIDER_TEMPLATES, PROVIDER_TOKEN_GUIDES } from './provider-model-ai.types';
import {
	discoverProviderModels,
	fetchAdminPresets,
	fetchAiProviders,
	saveAdminPreset,
	saveAiProvider,
	testAdminPresetSandbox,
	testAiProviderConnection
} from './provider-model-ai-api.service';

describe('Admin Provider & Model AI Service, Templates & Hygiene Guard', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('provides ready-to-click templates and token guides for all supported providers', () => {
		const keys = PROVIDER_TEMPLATES.map((t) => t.key);
		expect(keys).toContain('openrouter');
		expect(keys).toContain('gemini_openai');
		expect(keys).toContain('groq');
		expect(keys).toContain('qwen_dashscope');
		expect(keys).toContain('huggingface_router');
		expect(keys).toContain('vercel_gateway');
		expect(keys).toContain('custom');

		expect(PROVIDER_TOKEN_GUIDES.groq.safeFreeMaxTokens).toBeLessThanOrEqual(1000);
		expect(PROVIDER_TOKEN_GUIDES.openrouter.safeFreeMaxTokens).toBeGreaterThan(0);
		expect(PROVIDER_TOKEN_GUIDES.gemini_openai.safeFreeMaxTokens).toBeGreaterThan(0);
		expect(PROVIDER_TOKEN_GUIDES.qwen_dashscope.safeFreeMaxTokens).toBeGreaterThan(0);
	});

	it('calls provider & preset endpoints with correct methods and credentials', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(
				new Response(
					JSON.stringify({
						status: 'ok',
						providers: [],
						defaultEnvGateway: { baseUrl: 'https://ai-gateway.vercel.sh/v1', hasApiKey: true, apiKeyHint: 'vck_••••1234' }
					}),
					{ status: 200 }
				)
			)
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', message: 'Saved' }), { status: 200 }))
			.mockResolvedValueOnce(
				new Response(JSON.stringify({ status: 'ok', result: { status: 'healthy', latencyMs: 120, modelsCount: 40, error: null } }), {
					status: 200
				})
			)
			.mockResolvedValueOnce(
				new Response(JSON.stringify({ status: 'ok', models: [{ id: 'qwen-vl-max', name: 'Qwen VL Max', supportsVisionHint: true }] }), {
					status: 200
				})
			)
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', presets: [] }), { status: 200 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', message: 'Preset saved' }), { status: 200 }))
			.mockResolvedValueOnce(
				new Response(
					JSON.stringify({
						status: 'ok',
						result: { ok: true, presetCode: 'qwen-vl', displayName: 'Qwen VL', modelId: 'qwen-vl-max', providerCode: 'qwen', latencyMs: 500, reply: 'Halo!', modalities: { vision: true, audio: false, webSearch: false } }
					}),
					{ status: 200 }
				)
			);
		vi.stubGlobal('fetch', fetchMock);

		const provs = await fetchAiProviders();
		expect(provs.defaultEnvGateway.hasApiKey).toBe(true);

		await saveAiProvider({
			providerCode: 'qwen-dashscope',
			displayName: 'Qwen Direct',
			driverType: 'qwen_dashscope',
			baseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
			apiKey: 'sk-test'
		});
		expect(fetchMock).toHaveBeenNthCalledWith(
			2,
			'/api/admin/ai/providers',
			expect.objectContaining({ method: 'POST', credentials: 'include' })
		);

		const testRes = await testAiProviderConnection('pid-1');
		expect(testRes.status).toBe('healthy');

		const discovered = await discoverProviderModels('pid-1');
		expect(discovered[0].id).toBe('qwen-vl-max');

		const presets = await fetchAdminPresets();
		expect(presets).toEqual([]);

		await saveAdminPreset({
			presetCode: 'qwen-vl-pro',
			displayName: 'Qwen VL Max',
			tierRequired: 'pro',
			modelId: 'qwen-vl-max',
			supportsVision: true
		});
		expect(fetchMock).toHaveBeenNthCalledWith(
			6,
			'/api/admin/ai/presets',
			expect.objectContaining({ method: 'POST', credentials: 'include' })
		);

		const sb = await testAdminPresetSandbox('pr-1');
		expect(sb.modalities.vision).toBe(true);
	});

	it('enforces AGENTS.md file line limits (< 400) across all provider-model-ai components', () => {
		const files = [
			'provider-model-ai.types.ts',
			'provider-model-ai-api.service.ts',
			'ProviderModelAiRoot.svelte',
			'components/AiProvidersSection.svelte',
			'components/AddEditProviderModal.svelte',
			'components/AiPresetsCatalogCard.svelte',
			'components/PresetSandboxResultBox.svelte',
			'components/PresetModelDiscoveryBox.svelte',
			'components/AddEditModelPresetModal.svelte'
		];
		for (const rel of files) {
			const content = readFileSync(join(__dirname, rel), 'utf-8');
			expect(content.split('\n').length).toBeLessThanOrEqual(400);
		}
	});
});

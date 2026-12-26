import { describe, expect, it } from 'vitest';
import { DEFAULT_TESTED_MODELS } from './persona-bot.constants';

describe('Persona Bot Dual-AI Model Catalog Constants', () => {
	it('contains tested catalog with 1 Free default preset and 6 Pro presets without obsolete Ling-3.1', () => {
		expect(DEFAULT_TESTED_MODELS.length).toBe(7);

		const freeModels = DEFAULT_TESTED_MODELS.filter((m) => m.tier === 'free');
		const proModels = DEFAULT_TESTED_MODELS.filter((m) => m.tier === 'pro');
		expect(freeModels.length).toBe(1);
		expect(proModels.length).toBe(6);

		expect(freeModels[0].preset_code).toBe('nemotron-free');
		expect(freeModels[0].isAccessible).toBe(true);

		const ids = DEFAULT_TESTED_MODELS.map((m) => m.model_id);
		expect(ids).toContain('google/gemini-3.8-flash');
		expect(ids).toContain('alibaba/qwen3.8-omni-flash');
		expect(ids).toContain('perplexity/sonar');
		expect(ids.some((id) => id.includes('ling-3.1'))).toBe(false);
	});

	it('marks multimodal and web search capabilities accurately per model', () => {
		const gemini38 = DEFAULT_TESTED_MODELS.find((m) => m.preset_code === 'gemini-38-flash');
		expect(gemini38?.supports_vision).toBe(true);
		expect(gemini38?.supports_audio).toBe(true);
		expect(gemini38?.supports_web_search).toBe(true);

		const sonar = DEFAULT_TESTED_MODELS.find((m) => m.preset_code === 'sonar-web-pro');
		expect(sonar?.supports_web_search).toBe(true);
		expect(sonar?.supports_vision).toBe(false);
	});
});

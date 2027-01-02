import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SUB_PERSONA_TEMPLATES } from './sub-persona.presets';

const TREE_DIR = __dirname;
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

describe('Sub-Persona Factor Tree UI Guardrails', () => {
	it('menyediakan template cepat untuk kedua induk mutlak (assistant & admin)', () => {
		const ownerTemplates = SUB_PERSONA_TEMPLATES.filter((t) => t.parent_persona === 'assistant');
		const adminTemplates = SUB_PERSONA_TEMPLATES.filter((t) => t.parent_persona === 'admin');
		expect(ownerTemplates.length).toBeGreaterThanOrEqual(3);
		expect(adminTemplates.length).toBeGreaterThanOrEqual(2);
		for (const tpl of adminTemplates) {
			expect(tpl.defaults.override_finance_mcp).not.toBe(true);
		}
	});

	it('mematuhi AGENTS.md: seluruh berkas pohon faktor <= 400 baris, nol emoji, nol font-intel', () => {
		const files = fs
			.readdirSync(TREE_DIR)
			.filter((f) => (f.endsWith('.svelte') || f.endsWith('.ts')) && !f.endsWith('.test.ts'));

		expect(files.length).toBeGreaterThanOrEqual(10);

		for (const f of files) {
			const src = fs.readFileSync(path.join(TREE_DIR, f), 'utf-8');
			const lineCount = src.split(/\r?\n/).length;
			expect(lineCount, `${f} melebihi 400 baris (${lineCount})`).toBeLessThanOrEqual(400);
			expect(EMOJI_RE.test(src), `${f} mengandung emoji terlarang`).toBe(false);
			expect(src.includes('font-intel'), `${f} menggunakan font-intel`).toBe(false);
		}
	});

	it('FactorTreeCanvas menampilkan konektor solid & putus-putus untuk 2 induk mutlak', () => {
		const canvasSrc = fs.readFileSync(path.join(TREE_DIR, 'FactorTreeCanvas.svelte'), 'utf-8');
		const nodeSrc = fs.readFileSync(
			path.join(TREE_DIR, 'FactorTreeSubPersonaNode.svelte'),
			'utf-8'
		);
		expect(canvasSrc).toContain('Akar Bisnis');
		expect(canvasSrc).toContain('2 Induk Mutlak');
		expect(canvasSrc).toContain('Langsung ikut Induk');
		expect(nodeSrc).toContain('stroke-dasharray');
		expect(nodeSrc).toContain('Mandiri');
		expect(nodeSrc).toContain('Gabung');
	});
});

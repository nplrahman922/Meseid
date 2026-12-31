import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GROUP_WELCOME_PRESETS, renderWelcomePreview } from './group-welcome.service';

describe('Group Welcome Config Modal & Preview Service', () => {
	it('renders WhatsApp and Telegram live previews with variables and mention toggles', () => {
		const waPreview = renderWelcomePreview({
			template: 'Halo {mention}, selamat datang di {grup} dari {bisnis}!',
			mentionMember: true,
			groupName: 'Pelanggan VIP',
			businessName: 'Warung Maju',
			channel: 'whatsapp'
		});
		expect(waPreview).toContain('@6281234567890');
		expect(waPreview).toContain('Pelanggan VIP');
		expect(waPreview).toContain('Warung Maju');

		const tgNoMention = renderWelcomePreview({
			template: 'Halo {mention} di {grup}',
			mentionMember: false,
			groupName: 'Komunitas',
			businessName: 'Meseid',
			channel: 'telegram'
		});
		expect(tgNoMention).toContain('Budi Santoso');
		expect(tgNoMention).not.toContain('@budi_santoso');
		expect(GROUP_WELCOME_PRESETS.length).toBe(3);
	});

	it('enforces UI hygiene (no emojis, no raw symbols, no font-intel, < 400 lines) on GroupWelcomeConfigModal', () => {
		const modalSrc = readFileSync(
			join(__dirname, 'components/GroupWelcomeConfigModal.svelte'),
			'utf-8'
		);
		const lines = modalSrc.split(/\r?\n/).length;
		expect(lines).toBeLessThan(400);
		expect(modalSrc).not.toMatch(/\bfont-intel\b/);
		expect(modalSrc).not.toMatch(/#1ED10E|#1DD205/i);
		expect(modalSrc).not.toMatch(/[🚀⚠️🛡️📬📅🔄❌✅🔒💬❓↗✕✓★⚙]/u);
	});
});

<script lang="ts">
	import { setThemePreference, themePreference } from '../lib/theme/theme.store';
	import type { ThemePreference } from '../lib/theme/theme.types';

	interface Props {
		variant?: 'owner' | 'admin';
		compact?: boolean;
	}

	let { variant = 'owner', compact = false }: Props = $props();

	const options: Array<{ id: ThemePreference; label: string; title: string }> = [
		{ id: 'light', label: 'Terang', title: 'Mode Terang (Warm Paper)' },
		{ id: 'dark', label: 'Gelap', title: 'Mode Gelap (Night Theme)' },
		{ id: 'system', label: 'Sistem', title: 'Ikut Tema Sistem OS' }
	];

	function handleSelect(mode: ThemePreference) {
		setThemePreference(mode);
	}
</script>

<div
	role="radiogroup"
	aria-label="Pilih tema tampilan"
	class="theme-switcher-track grid grid-cols-3 gap-1 p-1 rounded-xl border transition-colors {variant === 'admin'
		? 'bg-[#ECEEEB] border-[#E2E5E1]'
		: 'bg-[#F3F3EE] border-[#E5E5DF]'}"
>
	{#each options as opt (opt.id)}
		{@const isActive = $themePreference === opt.id}
		<button
			type="button"
			role="radio"
			aria-checked={isActive}
			title={opt.title}
			aria-label={opt.title}
			onclick={() => handleSelect(opt.id)}
			class="theme-switcher-btn inline-flex items-center justify-center gap-1.5 rounded-lg font-inter text-[11px] font-medium transition-colors cursor-pointer {compact
				? 'py-1.5 px-1.5'
				: 'py-1.5 px-2'} {isActive
				? variant === 'admin'
					? 'theme-switcher-btn-active-admin bg-white text-[#1B4332] shadow-xs border border-[#D5E2D9]'
					: 'theme-switcher-btn-active-owner bg-white text-[#1D5E37] shadow-xs border border-[#D1E0D3]'
				: 'text-[#6B726D] hover:text-[#1F2421] border border-transparent'}"
		>
			{#if opt.id === 'light'}
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<circle cx="12" cy="12" r="4" />
					<path d="M12 2v2" />
					<path d="M12 20v2" />
					<path d="m4.93 4.93 1.41 1.41" />
					<path d="m17.66 17.66 1.41 1.41" />
					<path d="M2 12h2" />
					<path d="M20 12h2" />
					<path d="m6.34 17.66-1.41 1.41" />
					<path d="m19.07 4.93-1.41 1.41" />
				</svg>
			{:else if opt.id === 'dark'}
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
				</svg>
			{:else}
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<rect x="2" y="3" width="20" height="14" rx="2" />
					<line x1="8" y1="21" x2="16" y2="21" />
					<line x1="12" y1="17" x2="12" y2="21" />
				</svg>
			{/if}
			{#if !compact}
				<span class="truncate">{opt.label}</span>
			{/if}
		</button>
	{/each}
</div>

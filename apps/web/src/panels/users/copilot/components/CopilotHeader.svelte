<script lang="ts">
	import CopilotMascotAvatar, { type CopilotMascotMood } from './CopilotMascotAvatar.svelte';

	interface Props {
		businessName: string;
		modelLabel: string | null;
		viewMode: 'chat' | 'history';
		isPro: boolean;
		mascotMood?: CopilotMascotMood;
		onToggleHistory: () => void;
		onNewChat: () => void;
		onClose: () => void;
	}

	let {
		businessName,
		modelLabel,
		viewMode,
		isPro,
		mascotMood = 'idle',
		onToggleHistory,
		onNewChat,
		onClose
	}: Props = $props();

	const moodLabels: Record<CopilotMascotMood, string> = {
		idle: 'Siap membantu',
		thinking: 'Membaca konteks...',
		typing: 'Menyusun jawaban...',
		happy: 'Perubahan diterapkan',
		sleepy: 'Mode siaga'
	};
</script>

<header class="h-16 px-4 bg-gradient-to-r from-[#1D5E37] to-[#1D5E37] text-white border-b border-[#164A2B]/40 flex items-center justify-between gap-2 shrink-0">
	<div class="flex items-center gap-2.5 min-w-0">
		<CopilotMascotAvatar mood={mascotMood} size="sm" showStatusDot={true} ringTone="white" />
		<div class="min-w-0">
			<div class="flex items-center gap-1.5">
				<span class="text-sm font-inter font-bold tracking-tight text-white truncate">
					Mesi · Asisten AI
				</span>
			</div>
			<div
				class="flex items-center gap-1.5 text-[11px] font-inter text-[#D1E0D3] truncate"
				title={modelLabel ? `Model aktif: ${modelLabel}` : businessName}
			>
				<span class="font-medium text-white/95 shrink-0">{moodLabels[mascotMood]}</span>
				<span class="opacity-60">·</span>
				<span class="truncate opacity-90">{businessName}</span>
			</div>
		</div>
	</div>

	<div class="flex items-center gap-1.5 shrink-0">
		{#if isPro}
			<a
				href="/studio"
				title="Buka Mesi Studio (Layar Penuh & Koneksi MCP)"
				aria-label="Buka Mesi Studio"
				class="w-8 h-8 rounded-lg border border-white/20 bg-white/12 text-white hover:bg-white/22 flex items-center justify-center transition-colors"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<polyline points="15 3 21 3 21 9" />
					<polyline points="9 21 3 21 3 15" />
					<line x1="21" y1="3" x2="14" y2="10" />
					<line x1="3" y1="21" x2="10" y2="14" />
				</svg>
			</a>

			<button
				type="button"
				onclick={onToggleHistory}
				title="Riwayat obrolan"
				aria-label="Riwayat obrolan"
				class="w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer {viewMode === 'history'
					? 'bg-white text-[#1D5E37] border-white'
					: 'bg-white/12 border-white/20 text-white hover:bg-white/22'}"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<circle cx="12" cy="12" r="10" />
					<polyline points="12 6 12 12 16 14" />
				</svg>
			</button>

			<button
				type="button"
				onclick={onNewChat}
				title="Obrolan baru"
				aria-label="Obrolan baru"
				class="w-8 h-8 rounded-lg border border-white/20 bg-white/12 text-white hover:bg-white/22 flex items-center justify-center transition-colors cursor-pointer"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<line x1="12" y1="5" x2="12" y2="19" />
					<line x1="5" y1="12" x2="19" y2="12" />
				</svg>
			</button>
		{/if}

		<button
			type="button"
			onclick={onClose}
			title="Tutup sidebar"
			aria-label="Tutup sidebar"
			class="w-8 h-8 rounded-lg border border-white/20 bg-white/12 text-white hover:bg-white/22 flex items-center justify-center transition-colors cursor-pointer"
		>
			<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<line x1="18" y1="6" x2="6" y2="18" />
				<line x1="6" y1="6" x2="18" y2="18" />
			</svg>
		</button>
	</div>
</header>

<script lang="ts">
	import type { StudioTabId } from '../studio.types';

	interface Props {
		activeTab: StudioTabId;
		onSelectTab: (tab: StudioTabId) => void;
		onOpenMobileMenu: () => void;
	}

	let { activeTab, onSelectTab, onOpenMobileMenu }: Props = $props();
</script>

<header class="h-14 px-4 sm:px-6 border-b border-[#EFEFE9] flex items-center justify-between gap-3 shrink-0 bg-white">
	<div class="flex items-center gap-2.5 min-w-0">
		<button
			type="button"
			onclick={onOpenMobileMenu}
			aria-label="Buka navigasi studio"
			class="md:hidden w-9 h-9 rounded-xl border border-[#E5E5DF] bg-[#FAF9F6] text-[#3D4440] flex items-center justify-center cursor-pointer shrink-0"
		>
			<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<line x1="3" y1="12" x2="21" y2="12" />
				<line x1="3" y1="6" x2="21" y2="6" />
				<line x1="3" y1="18" x2="21" y2="18" />
			</svg>
		</button>

		<div class="inline-flex items-center p-1 rounded-xl bg-[#F4F4EF] border border-[#EAEAE4] overflow-x-auto">
			<button
				type="button"
				onclick={() => onSelectTab('chat')}
				class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-inter transition-colors cursor-pointer shrink-0 {activeTab === 'chat'
					? 'bg-white text-[#1F2421] font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
					: 'text-[#6B726D] hover:text-[#1F2421]'}"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
				</svg>
				<span>Ruang Obrolan</span>
			</button>

			<button
				type="button"
				onclick={() => onSelectTab('mcp')}
				class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-inter transition-colors cursor-pointer shrink-0 {activeTab === 'mcp'
					? 'bg-white text-[#1F2421] font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
					: 'text-[#6B726D] hover:text-[#1F2421]'}"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
					<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
				</svg>
				<span>Koneksi MCP</span>
			</button>

			<button
				type="button"
				onclick={() => onSelectTab('audit')}
				class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-inter transition-colors cursor-pointer shrink-0 {activeTab === 'audit'
					? 'bg-white text-[#1F2421] font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
					: 'text-[#6B726D] hover:text-[#1F2421]'}"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<polyline points="1 4 1 10 7 10" />
					<path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
				</svg>
				<span>Riwayat &amp; Undo</span>
			</button>
		</div>
	</div>

	<button
		type="button"
		onclick={() => onSelectTab('mcp')}
		class="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FAF9F6] hover:bg-[#F1F1EB] border border-[#E5E5DF] text-xs font-inter text-[#3D4440] transition-colors cursor-pointer shrink-0"
	>
		<span class="w-2 h-2 rounded-full bg-[#1D5E37]"></span>
		<svg class="w-3.5 h-3.5 text-[#525A55]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
			<line x1="8" y1="21" x2="16" y2="21" />
			<line x1="12" y1="17" x2="12" y2="21" />
		</svg>
		<span>Meseid MCP Aktif</span>
	</button>
</header>

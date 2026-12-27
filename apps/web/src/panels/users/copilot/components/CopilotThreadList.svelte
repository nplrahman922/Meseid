<script lang="ts">
	import type { CopilotThreadSummary } from '../copilot.types';

	interface Props {
		threads: CopilotThreadSummary[];
		activeThreadId: string | null;
		loading: boolean;
		onSelectThread: (id: string) => void;
		onNewChat: () => void;
		onDeleteThread: (id: string) => void;
		onSearch: (q: string) => void;
	}

	let {
		threads = [],
		activeThreadId = null,
		loading = false,
		onSelectThread,
		onNewChat,
		onDeleteThread,
		onSearch
	}: Props = $props();

	let searchQuery = $state('');

	function handleInput() {
		onSearch(searchQuery);
	}
</script>

<div class="flex-1 flex flex-col min-h-0 bg-white">
	<div class="p-3.5 border-b border-[#F3F3EE] space-y-2.5">
		<div class="flex items-center justify-between gap-2">
			<span class="text-xs font-inter font-bold uppercase tracking-wide text-[#4B5563]">
				Riwayat Obrolan
			</span>
			<button
				type="button"
				onclick={onNewChat}
				class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1D5E37] hover:bg-[#164A2B] text-white text-xs font-inter font-semibold cursor-pointer"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<line x1="12" y1="5" x2="12" y2="19" />
					<line x1="5" y1="12" x2="19" y2="12" />
				</svg>
				<span>Obrolan Baru</span>
			</button>
		</div>

		<div class="relative">
			<svg class="w-3.5 h-3.5 text-[#8A918C] absolute left-3 top-1/2 -translate-y-1/2" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<circle cx="11" cy="11" r="8" />
				<line x1="21" y1="21" x2="16.65" y2="16.65" />
			</svg>
			<input
				type="text"
				bind:value={searchQuery}
				oninput={handleInput}
				placeholder="Cari judul percakapan..."
				class="w-full pl-8 pr-3 py-2 rounded-lg border border-[#E5E5DF] bg-[#FAF9F6] text-xs font-inter text-[#1F2421] focus:border-[#1D5E37] focus:bg-white focus:outline-hidden"
			/>
		</div>
	</div>

	<div class="flex-1 overflow-y-auto p-3 space-y-1.5">
		{#if loading}
			<p class="text-xs font-inter text-[#6B726D] p-2">Memuat riwayat...</p>
		{:else if threads.length === 0}
			<p class="text-xs font-inter text-[#6B726D] p-3 text-center">
				Belum ada percakapan tersimpan. Mulai obrolan baru untuk mengatur bisnis Anda.
			</p>
		{:else}
			{#each threads as t (t.id)}
				<div
					class="group flex items-start justify-between gap-2 p-2.5 rounded-xl border transition-colors {activeThreadId === t.id
						? 'bg-[#EEF5F0] border-[#D1E0D3]'
						: 'bg-white border-transparent hover:bg-[#FAF9F6] hover:border-[#E5E5DF]'}"
				>
					<button
						type="button"
						onclick={() => onSelectThread(t.id)}
						class="flex-1 text-left min-w-0 cursor-pointer"
					>
						<div class="text-xs font-inter font-semibold text-[#1F2421] truncate">{t.title}</div>
						<div class="flex flex-wrap items-center gap-1 mt-1">
							{#each t.lastDomains as d}
								<span class="px-1.5 py-0.5 rounded-full text-[10px] font-inter font-medium bg-white border border-[#E5E5DF] text-[#4B5563]">
									{d}
								</span>
							{/each}
						</div>
					</button>
					<button
						type="button"
						onclick={() => onDeleteThread(t.id)}
						title="Hapus riwayat"
						aria-label="Hapus riwayat obrolan"
						class="p-1.5 rounded-lg text-[#8A918C] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
					>
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<polyline points="3 6 5 6 21 6" />
							<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
						</svg>
					</button>
				</div>
			{/each}
		{/if}
	</div>
</div>

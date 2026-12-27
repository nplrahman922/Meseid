<script lang="ts">
	import CopilotMascotAvatar, {
		type CopilotMascotMood
	} from '../../copilot/components/CopilotMascotAvatar.svelte';
	import type { CopilotThreadSummary } from '../../copilot/copilot.types';
	import type { StudioTabId } from '../studio.types';
	import { formatDomainTag, formatRelativeTimeId } from '../studio-format.helper';
	import ThemeSwitcher from '../../../../components/ThemeSwitcher.svelte';

	interface Props {
		businessName: string;
		activeTab: StudioTabId;
		mascotMood: CopilotMascotMood;
		threads: CopilotThreadSummary[];
		activeThreadId: string | null;
		loadingThreads: boolean;
		activeTokenCount: number;
		auditBadgeCount: number;
		dailyRemaining: number;
		dailyLimit: number;
		onSelectTab: (tab: StudioTabId) => void;
		onNewChat: () => void;
		onSelectThread: (threadId: string) => void;
		onDeleteThread: (threadId: string) => void;
		onCloseMobile?: () => void;
	}

	let {
		businessName,
		activeTab,
		mascotMood,
		threads,
		activeThreadId,
		loadingThreads,
		activeTokenCount,
		auditBadgeCount,
		dailyRemaining,
		dailyLimit,
		onSelectTab,
		onNewChat,
		onSelectThread,
		onDeleteThread,
		onCloseMobile
	}: Props = $props();

	let searchQuery = $state('');

	let filteredThreads = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		if (!q) return threads;
		return threads.filter((t) => (t.title || '').toLowerCase().includes(q));
	});

	function handleThreadClick(id: string) {
		onSelectThread(id);
		onSelectTab('chat');
		onCloseMobile?.();
	}

	function handleTabClick(tab: StudioTabId) {
		onSelectTab(tab);
		onCloseMobile?.();
	}
</script>

<aside class="w-[272px] shrink-0 bg-[#FAF9F6] border-r border-[#EAEAE4] flex flex-col h-full select-none">
	<!-- Brand & Business Header -->
	<div class="px-4 pt-4 pb-3 flex items-center justify-between gap-2">
		<div class="flex items-center gap-2.5 min-w-0">
			<CopilotMascotAvatar mood={mascotMood} size="sm" ringTone="emerald" />
			<div class="min-w-0">
				<div class="text-sm font-inter font-semibold text-[#1F2421] truncate">Mesi Studio</div>
				<div class="text-[11.5px] font-inter text-[#6B726D] truncate">{businessName}</div>
			</div>
		</div>

		{#if onCloseMobile}
			<button
				type="button"
				onclick={onCloseMobile}
				title="Tutup panel samping"
				aria-label="Tutup panel samping"
				class="md:hidden w-8 h-8 rounded-lg border border-[#E5E5DF] bg-white text-[#525A55] hover:bg-[#F3F3EE] flex items-center justify-center cursor-pointer"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<line x1="18" y1="6" x2="6" y2="18" />
					<line x1="6" y1="6" x2="18" y2="18" />
				</svg>
			</button>
		{/if}
	</div>

	<!-- Primary CTA: Obrolan Baru -->
	<div class="px-3.5 pb-3">
		<button
			type="button"
			onclick={() => {
				onNewChat();
				onCloseMobile?.();
			}}
			class="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#1D5E37] hover:bg-[#164A2B] text-white text-xs sm:text-[13px] font-inter font-medium transition-colors cursor-pointer"
		>
			<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<line x1="12" y1="5" x2="12" y2="19" />
				<line x1="5" y1="12" x2="19" y2="12" />
			</svg>
			<span>Obrolan Baru</span>
		</button>
	</div>

	<!-- Primary Studio Navigation -->
	<nav class="px-3 space-y-1 pb-3 border-b border-[#EAEAE4]" aria-label="Navigasi Mesi Studio">
		<button
			type="button"
			onclick={() => handleTabClick('chat')}
			class="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-inter transition-colors cursor-pointer {activeTab === 'chat'
				? 'bg-[#EAEFE9] text-[#1D5E37] font-semibold'
				: 'text-[#3D4440] hover:bg-[#F1F1EB]'}"
		>
			<span class="inline-flex items-center gap-2.5">
				<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
				</svg>
				<span>Ruang Obrolan</span>
			</span>
		</button>

		<button
			type="button"
			onclick={() => handleTabClick('mcp')}
			class="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-inter transition-colors cursor-pointer {activeTab === 'mcp'
				? 'bg-[#EAEFE9] text-[#1D5E37] font-semibold'
				: 'text-[#3D4440] hover:bg-[#F1F1EB]'}"
		>
			<span class="inline-flex items-center gap-2.5">
				<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
					<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
				</svg>
				<span>Koneksi MCP</span>
			</span>
			{#if activeTokenCount > 0}
				<span class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#EFEFE9] text-[#525A55]">
					{activeTokenCount}
				</span>
			{/if}
		</button>

		<button
			type="button"
			onclick={() => handleTabClick('audit')}
			class="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-inter transition-colors cursor-pointer {activeTab === 'audit'
				? 'bg-[#EAEFE9] text-[#1D5E37] font-semibold'
				: 'text-[#3D4440] hover:bg-[#F1F1EB]'}"
		>
			<span class="inline-flex items-center gap-2.5">
				<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<polyline points="1 4 1 10 7 10" />
					<path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
				</svg>
				<span>Riwayat &amp; Undo</span>
			</span>
			{#if auditBadgeCount > 0}
				<span class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#EFEFE9] text-[#525A55]">
					{auditBadgeCount}
				</span>
			{/if}
		</button>
	</nav>

	<!-- Searchable Chat History -->
	<div class="flex-1 min-h-0 flex flex-col px-3 pt-3.5 pb-2">
		<div class="px-1 pb-2 flex items-center justify-between text-[11.5px] font-inter text-[#6B726D]">
			<span class="inline-flex items-center gap-1.5 font-medium">
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<circle cx="12" cy="12" r="10" />
					<polyline points="12 6 12 12 16 14" />
				</svg>
				<span>Riwayat Obrolan</span>
			</span>
			<span>{threads.length} sesi</span>
		</div>

		<div class="relative mb-2.5">
			<svg
				class="w-3.5 h-3.5 text-[#8A918C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<circle cx="11" cy="11" r="8" />
				<line x1="21" y1="21" x2="16.65" y2="16.65" />
			</svg>
			<input
				type="text"
				bind:value={searchQuery}
				placeholder="Cari judul obrolan..."
				aria-label="Cari judul obrolan"
				class="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white border border-[#E5E5DF] text-xs font-inter text-[#1F2421] placeholder:text-[#8A918C] focus:outline-hidden focus:border-[#1D5E37]/60"
			/>
		</div>

		<div class="flex-1 min-h-0 overflow-y-auto space-y-1 pr-0.5">
			{#if loadingThreads}
				<div class="px-2 py-6 text-center text-xs font-inter text-[#78807A]">
					Memuat riwayat obrolan...
				</div>
			{:else if filteredThreads.length === 0}
				<div class="px-2 py-6 text-center text-xs font-inter text-[#78807A]">
					{searchQuery.trim() ? 'Tidak ada obrolan yang cocok.' : 'Belum ada riwayat obrolan.'}
				</div>
			{:else}
				{#each filteredThreads as thread (thread.id)}
					{@const isSelected = activeTab === 'chat' && activeThreadId === thread.id}
					{@const primaryDomain = thread.lastDomains?.[0] || thread.activeTabHint}
					<div
						class="group rounded-xl border transition-colors {isSelected
							? 'bg-white border-[#E5E5DF] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
							: 'border-transparent hover:bg-[#F2F2EC]'}"
					>
						<div class="flex items-start gap-1.5 px-2.5 py-2">
							<button
								type="button"
								onclick={() => handleThreadClick(thread.id)}
								class="flex-1 min-w-0 text-left cursor-pointer"
							>
								<div class="text-[12.5px] font-inter font-medium text-[#1F2421] truncate">
									{thread.title || 'Obrolan Baru'}
								</div>
								<div class="mt-1 flex items-center gap-1.5 text-[10.5px] font-inter text-[#78807A]">
									<span class="px-1.5 py-0.5 rounded-md bg-[#F0F0EA] text-[#525A55] font-medium">
										{formatDomainTag(primaryDomain)}
									</span>
									<span class="truncate">{formatRelativeTimeId(thread.updatedAt)}</span>
								</div>
							</button>

							<button
								type="button"
								onclick={() => onDeleteThread(thread.id)}
								title="Hapus obrolan"
								aria-label="Hapus obrolan"
								class="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-lg text-[#8A918C] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-all cursor-pointer shrink-0"
							>
								<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<polyline points="3 6 5 6 21 6" />
									<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
									<path d="M10 11v6" />
									<path d="M14 11v6" />
								</svg>
							</button>
						</div>
					</div>
				{/each}
			{/if}
		</div>
	</div>

	<!-- Footer: Theme Switcher, Pro Quota & Back to Dashboard -->
	<div class="px-3.5 py-3 border-t border-[#EAEAE4] space-y-2.5 bg-[#FAF9F6]">
		<ThemeSwitcher variant="owner" />
		<div class="flex items-center justify-between px-2.5 py-2 rounded-xl bg-white border border-[#EAEAE4] text-xs font-inter">
			<span class="inline-flex items-center gap-1.5 text-[#525A55]">
				<svg class="w-3.5 h-3.5 text-[#1D5E37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
				</svg>
				<span>Kuota Pro</span>
			</span>
			<span class="font-semibold text-[#1F2421]">{dailyRemaining} / {dailyLimit}</span>
		</div>

		<a
			href="/dashboard"
			class="w-full inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-inter font-medium text-[#525A55] hover:text-[#1F2421] hover:bg-[#EFEFE9] transition-colors"
		>
			<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<polyline points="15 18 9 12 15 6" />
			</svg>
			<span>Kembali ke Dashboard</span>
		</a>
	</div>
</aside>

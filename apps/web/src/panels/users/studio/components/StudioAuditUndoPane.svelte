<script lang="ts">
	import type { McpAuditProposalItem } from '../studio.types';
	import { formatRelativeTimeId } from '../studio-format.helper';

	interface Props {
		items: McpAuditProposalItem[];
		loading: boolean;
		busyProposalId: string | null;
		feedbackBanner: string | null;
		onRefresh: () => void;
		onApprove: (id: string) => void;
		onReject: (id: string) => void;
		onRevert: (id: string) => void;
	}

	let {
		items,
		loading,
		busyProposalId,
		feedbackBanner,
		onRefresh,
		onApprove,
		onReject,
		onRevert
	}: Props = $props();

	type FilterMode = 'all' | 'pending' | 'mcp_server' | 'applied' | 'reverted';
	let filter = $state<FilterMode>('all');

	let pendingCount = $derived(items.filter((i) => i.status === 'pending').length);
	let mcpCount = $derived(items.filter((i) => i.source === 'mcp_server').length);

	let filteredItems = $derived.by(() => {
		if (filter === 'all') return items;
		if (filter === 'mcp_server') return items.filter((i) => i.source === 'mcp_server');
		return items.filter((i) => i.status === filter);
	});

	function statusLabel(status: McpAuditProposalItem['status']): string {
		if (status === 'pending') return 'Menunggu Review';
		if (status === 'applied') return 'Diterapkan';
		if (status === 'reverted') return 'Diurungkan';
		if (status === 'rejected') return 'Ditolak';
		if (status === 'expired') return 'Kedaluwarsa';
		return 'Gagal';
	}

	function statusClasses(status: McpAuditProposalItem['status']): string {
		if (status === 'pending') return 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]';
		if (status === 'applied') return 'bg-[#E9F3EC] text-[#1D5E37] border border-[#C6DFCD]';
		if (status === 'reverted') return 'bg-[#F3F3EE] text-[#525A55] border border-[#E5E5DF]';
		return 'bg-[#F4F4F0] text-[#78807A] border border-[#E5E5DF]';
	}
</script>

<div class="flex-1 min-h-0 overflow-y-auto px-5 sm:px-8 lg:px-10 py-7 bg-white">
	<div class="max-w-[960px] mx-auto space-y-5">
		<!-- Header -->
		<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
			<div class="space-y-1">
				<h1 class="text-xl sm:text-2xl font-inter font-semibold tracking-tight text-[#1F2421]">
					Riwayat Perubahan &amp; Undo
				</h1>
				<p class="text-[13px] font-inter text-[#6B726D] leading-relaxed">
					Pantau seluruh perubahan dari Mesi Studio maupun klien MCP eksternal secara real-time. Setiap perubahan bisa ditinjau atau dikembalikan 1-klik.
				</p>
			</div>

			<button
				type="button"
				onclick={onRefresh}
				disabled={loading}
				class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FAF9F6] hover:bg-[#F1F1EB] border border-[#E5E5DF] text-xs font-inter font-medium text-[#3D4440] transition-colors cursor-pointer shrink-0 disabled:opacity-50"
			>
				<svg class="w-3.5 h-3.5 {loading ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<polyline points="23 4 23 10 17 10" />
					<path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
				</svg>
				<span>{loading ? 'Memuat...' : 'Muat Ulang'}</span>
			</button>
		</div>

		{#if feedbackBanner}
			<div class="rounded-xl bg-[#EEF5F0] border border-[#C6DFCD] px-4 py-2.5 text-xs font-inter text-[#1D5E37]">
				{feedbackBanner}
			</div>
		{/if}

		<!-- Filter Pills -->
		<div class="flex flex-wrap items-center gap-2">
			{#each [
				{ id: 'all', label: `Semua (${items.length})` },
				{ id: 'pending', label: `Menunggu Review (${pendingCount})` },
				{ id: 'mcp_server', label: `Dari MCP (${mcpCount})` },
				{ id: 'applied', label: 'Diterapkan' },
				{ id: 'reverted', label: 'Diurungkan' }
			] as tab}
				<button
					type="button"
					onclick={() => (filter = tab.id as FilterMode)}
					class="px-3 py-1.5 rounded-full text-xs font-inter transition-colors cursor-pointer {filter === tab.id
						? 'bg-[#1D5E37] text-white font-medium'
						: 'bg-[#FAF9F6] border border-[#E5E5DF] text-[#525A55] hover:bg-[#F1F1EB]'}"
				>
					{tab.label}
				</button>
			{/each}
		</div>

		<!-- Audit List -->
		{#if loading && items.length === 0}
			<div class="py-12 text-center text-xs font-inter text-[#6B726D]">
				Memuat riwayat perubahan...
			</div>
		{:else if filteredItems.length === 0}
			<div class="rounded-2xl bg-[#FAF9F6] border border-dashed border-[#DCDCD5] py-12 px-6 text-center space-y-1.5">
				<div class="text-sm font-inter font-medium text-[#3D4440]">
					Belum ada catatan perubahan pada filter ini
				</div>
				<p class="text-xs font-inter text-[#78807A]">
					Perubahan yang dijalankan melalui Mesi Studio atau Claude Code / Antigravity akan muncul otomatis di sini.
				</p>
			</div>
		{:else}
			<div class="space-y-3.5">
				{#each filteredItems as item (item.id)}
					{@const isBusy = busyProposalId === item.id}
					<article class="rounded-2xl bg-[#FAF9F6] border border-[#E5E5DF] p-4 sm:p-5 space-y-3">
						<div class="flex flex-wrap items-start justify-between gap-2">
							<div class="space-y-1">
								<div class="flex flex-wrap items-center gap-2">
									{#if item.source === 'mcp_server'}
										<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-inter font-medium bg-white border border-[#DCDCD5] text-[#1F2421]">
											<svg class="w-3 h-3 text-[#1D5E37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
												<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
												<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
											</svg>
											<span>MCP · {item.mcpTokenName || 'Token Eksternal'}</span>
										</span>
									{:else}
										<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-inter font-medium bg-white border border-[#DCDCD5] text-[#525A55]">
											<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
												<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
											</svg>
											<span>Obrolan Studio</span>
										</span>
									{/if}

									<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-inter font-medium {statusClasses(item.status)}">
										{statusLabel(item.status)}
									</span>

									<span class="text-[11px] font-inter text-[#78807A]">
										{formatRelativeTimeId(item.createdAt)}
									</span>
								</div>

								<h3 class="text-sm font-inter font-semibold text-[#1F2421]">
									{item.summaryTitle}
								</h3>
								<div class="text-[11.5px] font-inter text-[#6B726D]">
									{item.diffPreview?.domainLabel || item.targetDomain} · {item.diffPreview?.operationLabel || item.operationKind}
								</div>
							</div>

							<div class="flex items-center gap-2 shrink-0">
								{#if item.status === 'pending'}
									<button
										type="button"
										disabled={isBusy}
										onclick={() => onApprove(item.id)}
										class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1D5E37] hover:bg-[#164A2B] text-white text-xs font-inter font-medium cursor-pointer disabled:opacity-50"
									>
										<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<polyline points="20 6 9 17 4 12" />
										</svg>
										<span>{isBusy ? 'Menerapkan...' : 'Terapkan'}</span>
									</button>
									<button
										type="button"
										disabled={isBusy}
										onclick={() => onReject(item.id)}
										class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F3F3EE] border border-[#DCDCD5] text-xs font-inter font-medium text-[#525A55] cursor-pointer disabled:opacity-50"
									>
										<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<line x1="18" y1="6" x2="6" y2="18" />
											<line x1="6" y1="6" x2="18" y2="18" />
										</svg>
										<span>Tolak</span>
									</button>
								{:else if item.status === 'applied'}
									<button
										type="button"
										disabled={isBusy}
										onclick={() => onRevert(item.id)}
										class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F3F3EE] border border-[#DCDCD5] text-xs font-inter font-medium text-[#3D4440] cursor-pointer disabled:opacity-50"
									>
										<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<polyline points="9 14 4 9 9 4" />
											<path d="M20 20v-7a4 4 0 0 0-4-4H4" />
										</svg>
										<span>{isBusy ? 'Mengembalikan...' : 'Undo'}</span>
									</button>
								{/if}
							</div>
						</div>

						{#if item.status === 'pending' && item.diffPreview?.riskLevel === 'sensitive'}
							<div class="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 flex items-start gap-2 text-xs font-inter text-[#92400E]">
								<svg class="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
									<line x1="12" y1="8" x2="12" y2="12" />
									<line x1="12" y1="16" x2="12.01" y2="16" />
								</svg>
								<span>
									{item.diffPreview.riskNotice ||
										'Aksi Sensitif (Level 2): Periksa perubahan ini dengan teliti sebelum menerapkan.'}
								</span>
							</div>
						{/if}

						{#if item.diffPreview?.changes && item.diffPreview.changes.length > 0}
							<div class="rounded-xl bg-white border border-[#ECECE6] p-3 grid grid-cols-1 md:grid-cols-2 gap-3">
								{#each item.diffPreview.changes as ch}
									<div class="space-y-0.5 min-w-0">
										<div class="text-[10.5px] font-inter font-semibold uppercase tracking-wide text-[#78807A]">
											{ch.fieldLabel}
										</div>
										{#if ch.before}
											<div class="text-xs font-inter text-[#991B1B] line-through opacity-80 break-words">
												{ch.before}
											</div>
										{/if}
										{#if ch.after}
											<div class="text-xs font-inter font-medium text-[#1D5E37] break-words">
												{ch.after}
											</div>
										{/if}
									</div>
								{/each}
							</div>
						{/if}
					</article>
				{/each}
			</div>
		{/if}
	</div>
</div>

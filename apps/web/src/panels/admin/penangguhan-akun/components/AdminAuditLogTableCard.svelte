<script lang="ts">
	import type { AdminAuditLogsResponse } from '../penangguhan-akun.types';

	interface Props {
		data: AdminAuditLogsResponse | null;
		loading: boolean;
		actionFilter: string;
		searchQuery: string;
		onFilterChange: (action: string, search: string, page: number) => void;
	}

	let { data, loading, actionFilter, searchQuery, onFilterChange }: Props = $props();

	let localSearch = $state('');
	let expandedId = $state<string | null>(null);

	$effect(() => {
		localSearch = searchQuery;
	});

	function actionBadge(action: string): string {
		if (action.includes('SUSPEND') && !action.includes('UNSUSPEND')) {
			return 'bg-red-100 text-red-800 border-red-200';
		}
		if (action.includes('UNSUSPEND') || action.includes('GRANT')) {
			return 'bg-[#E9F9EA] text-[#1B4332] border-[#D5E2D9]';
		}
		if (action.includes('RESET') || action.includes('PURGE')) {
			return 'bg-amber-50 text-amber-800 border-amber-200';
		}
		return 'bg-slate-100 text-slate-700 border-slate-200';
	}

	function formatTime(iso: string): string {
		try {
			return new Date(iso).toLocaleString('id-ID', {
				day: '2-digit',
				month: 'short',
				year: 'numeric',
				hour: '2-digit',
				minute: '2-digit'
			});
		} catch {
			return iso;
		}
	}

	function handleSearchSubmit(e: Event) {
		e.preventDefault();
		onFilterChange(actionFilter, localSearch, 1);
	}
</script>

<section class="bg-white rounded-2xl border border-[#E4E6E2] shadow-2xs overflow-hidden font-inter">
	<div class="px-5 py-4 border-b border-[#F4F5F3] flex flex-wrap items-center justify-between gap-3">
		<div>
			<div class="flex items-center gap-2">
				<h2 class="text-sm font-inter font-semibold text-[#1F2421]">Audit Trail Admin</h2>
				<span class="px-2 py-0.5 text-[10px] font-medium rounded-full bg-slate-100 text-slate-700 border border-slate-200">
					Permanen · Tidak Dapat Diubah
				</span>
			</div>
			<p class="text-xs text-[#6B726D] mt-0.5">
				Rekam jejak seluruh aksi administratif yang tercatat permanen untuk keperluan audit.
			</p>
		</div>
	</div>

	<form
		onsubmit={handleSearchSubmit}
		class="px-5 py-3 border-b border-[#F4F5F3] flex flex-wrap items-center gap-2"
	>
		<select
			aria-label="Filter aksi audit"
			value={actionFilter}
			onchange={(e) => onFilterChange((e.target as HTMLSelectElement).value, localSearch, 1)}
			class="text-xs font-inter text-[#111827] px-3 py-1.5 rounded-xl border border-[#E4E6E2] bg-white focus:outline-none focus:border-[#1B4332]"
		>
			<option value="all">Semua Aksi</option>
			{#each data?.availableActions || [] as act (act)}
				<option value={act}>{act}</option>
			{/each}
		</select>

		<div class="relative flex-1 min-w-[200px]">
			<svg class="w-3.5 h-3.5 text-[#8A918C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
			<input
				type="text"
				bind:value={localSearch}
				placeholder="Cari alasan, email admin, atau nama usaha..."
				class="w-full text-xs font-inter text-[#111827] placeholder:text-[#8A918C] pl-8 pr-3 py-1.5 rounded-xl border border-[#E4E6E2] bg-white focus:outline-none focus:border-[#1B4332]"
			/>
		</div>
		<button
			type="submit"
			class="inline-flex items-center gap-1.5 text-xs font-inter font-medium px-3 py-1.5 rounded-xl bg-[#1B4332] text-white hover:bg-[#0B5723] cursor-pointer"
		>
			<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
			<span>Cari</span>
		</button>
		{#if actionFilter !== 'all' || searchQuery}
			<button
				type="button"
				onclick={() => {
					localSearch = '';
					onFilterChange('all', '', 1);
				}}
				class="inline-flex items-center gap-1 text-xs font-inter px-2.5 py-1.5 rounded-xl border border-[#E4E6E2] text-[#4B5563] hover:bg-[#F4F5F3] cursor-pointer"
			>
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
				<span>Reset</span>
			</button>
		{/if}
	</form>

	<div class="overflow-x-auto">
		{#if loading && !data}
			<p class="text-xs text-[#6B726D] py-8 text-center">Memuat riwayat audit trail...</p>
		{:else if !data || data.items.length === 0}
			<p class="text-xs text-[#6B726D] py-8 text-center">
				Belum ada catatan audit trail yang cocok dengan filter ini.
			</p>
		{:else}
			<table class="w-full text-left border-collapse">
				<thead>
					<tr class="bg-[#F7F8F6] border-b border-[#E4E6E2] text-[11px] font-semibold text-[#6B726D] uppercase">
						<th class="px-4 py-2.5">Waktu</th>
						<th class="px-4 py-2.5">Aksi</th>
						<th class="px-4 py-2.5">Admin</th>
						<th class="px-4 py-2.5">Target Usaha</th>
						<th class="px-4 py-2.5">Alasan / Catatan</th>
						<th class="px-4 py-2.5 text-right">Detail</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-[#F4F5F3] text-xs">
					{#each data.items as item (item.id)}
						<tr class="hover:bg-[#F7F8F6]">
							<td class="px-4 py-2.5 whitespace-nowrap font-mono text-[11px] text-[#6B726D]">
								{formatTime(item.createdAt)}
							</td>
							<td class="px-4 py-2.5 whitespace-nowrap">
								<span class="px-2 py-0.5 text-[10px] font-bold uppercase rounded-full border {actionBadge(item.action)}">
									{item.action}
								</span>
							</td>
							<td class="px-4 py-2.5 whitespace-nowrap text-[#374151]">
								{item.adminEmail || 'System'}
							</td>
							<td class="px-4 py-2.5 whitespace-nowrap text-[#111827] font-medium">
								{#if item.targetBusinessName}
									{item.targetBusinessName}
								{:else if item.targetOwnerId}
									<span class="font-mono text-[11px] text-[#6B726D]">{item.targetOwnerId.slice(0, 8)}...</span>
								{:else}
									<span class="text-[#8A918C]">Global / Platform</span>
								{/if}
							</td>
							<td class="px-4 py-2.5 max-w-md text-[#374151] break-words">
								{item.reason}
							</td>
							<td class="px-4 py-2.5 text-right whitespace-nowrap">
								{#if Object.keys(item.metadata || {}).length > 0}
									<button
										type="button"
										onclick={() => (expandedId = expandedId === item.id ? null : item.id)}
										class="text-[11px] font-medium text-[#1B4332] hover:underline cursor-pointer"
									>
										{expandedId === item.id ? 'Tutup' : 'JSON'}
									</button>
								{:else}
									<span class="text-[#8A918C]">-</span>
								{/if}
							</td>
						</tr>
						{#if expandedId === item.id}
							<tr class="bg-[#F7F8F6]">
								<td colspan="6" class="px-4 py-2.5">
									<pre class="text-[11px] font-mono text-[#374151] bg-white border border-[#E4E6E2] rounded-lg p-3 overflow-x-auto">{JSON.stringify(item.metadata, null, 2)}</pre>
								</td>
							</tr>
						{/if}
					{/each}
				</tbody>
			</table>

			{#if data.pagination.totalPages > 1}
				<div class="px-5 py-3 border-t border-[#F4F5F3] flex items-center justify-between text-xs text-[#6B726D]">
					<span>
						Halaman {data.pagination.page} dari {data.pagination.totalPages} (Total {data.pagination.total} entri)
					</span>
					<div class="flex items-center gap-2">
						<button
							type="button"
							disabled={data.pagination.page <= 1}
							onclick={() => onFilterChange(actionFilter, searchQuery, data.pagination.page - 1)}
							class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E4E6E2] disabled:opacity-40 hover:bg-[#F4F5F3] cursor-pointer"
						>
							<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6" /></svg>
							<span>Sebelumnya</span>
						</button>
						<button
							type="button"
							disabled={data.pagination.page >= data.pagination.totalPages}
							onclick={() => onFilterChange(actionFilter, searchQuery, data.pagination.page + 1)}
							class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E4E6E2] disabled:opacity-40 hover:bg-[#F4F5F3] cursor-pointer"
						>
							<span>Berikutnya</span>
							<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6" /></svg>
						</button>
					</div>
				</div>
			{/if}
		{/if}
	</div>
</section>

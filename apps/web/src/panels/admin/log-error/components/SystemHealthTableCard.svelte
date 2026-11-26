<script lang="ts">
	import LiveComponentsHealthGrid from './LiveComponentsHealthGrid.svelte';
	import type { AdminSystemLogLevel, AdminSystemLogsResponse } from '../log-error.types';

	interface Props {
		data: AdminSystemLogsResponse | null;
		loading: boolean;
		levelFilter: string;
		componentFilter: string;
		searchQuery: string;
		onFilterChange: (level: string, component: string, search: string) => void;
		onPurgeOldLogs: (retentionDays: number) => Promise<void>;
	}

	let {
		data,
		loading,
		levelFilter,
		componentFilter,
		searchQuery,
		onFilterChange,
		onPurgeOldLogs
	}: Props = $props();

	let localSearch = $state('');
	let expandedId = $state<string | null>(null);
	let confirmPurge = $state(false);
	let purgeDays = $state(30);
	let purging = $state(false);

	$effect(() => {
		localSearch = searchQuery;
	});

	function levelBadge(level: AdminSystemLogLevel): string {
		if (level === 'fatal' || level === 'error') return 'bg-red-100 text-red-800 border-red-200';
		if (level === 'warn') return 'bg-amber-100 text-amber-800 border-amber-200';
		if (level === 'info') return 'bg-sky-50 text-sky-700 border-sky-200';
		return 'bg-slate-100 text-slate-600 border-slate-200';
	}

	function formatTime(iso: string | null): string {
		if (!iso) return '-';
		try {
			return new Date(iso).toLocaleString('id-ID', {
				day: '2-digit',
				month: 'short',
				hour: '2-digit',
				minute: '2-digit',
				second: '2-digit'
			});
		} catch {
			return iso;
		}
	}

	function handleSearchSubmit(e: Event) {
		e.preventDefault();
		onFilterChange(levelFilter, componentFilter, localSearch);
	}

	async function handlePurgeConfirm() {
		purging = true;
		try {
			await onPurgeOldLogs(purgeDays);
			confirmPurge = false;
		} finally {
			purging = false;
		}
	}
</script>

<section class="bg-white rounded-2xl border border-[#E5E7EB] shadow-2xs overflow-hidden font-inter">
	<div class="px-5 py-4 border-b border-[#F3F4F6] flex flex-wrap items-center justify-between gap-3">
		<div>
			<h2 class="text-sm font-intel font-semibold text-[#111111]">Log Sistem &amp; Kesehatan 24 Jam</h2>
			<p class="text-xs text-[#6B7280] mt-0.5">
				Sinkronisasi otomatis peringatan dan error runtime dengan redaksi kredensial otomatis.
			</p>
		</div>

		<div class="flex flex-wrap items-center gap-2">
			{#if !confirmPurge}
				<button
					type="button"
					onclick={() => (confirmPurge = true)}
					class="inline-flex items-center gap-1.5 text-xs font-inter font-medium px-3 py-1.5 rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 transition cursor-pointer"
				>
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></svg>
					<span>Bersihkan Log Lama ({data?.summary.olderThan30d ?? 0})</span>
				</button>
			{:else}
				<div class="flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1">
					<span class="text-[11px] text-red-800 font-medium">Hapus &gt;</span>
					<input
						type="number"
						min="7"
						max="365"
						bind:value={purgeDays}
						class="w-14 text-xs font-inter text-[#111827] px-1.5 py-0.5 rounded-lg border border-red-300 bg-white text-center"
					/>
					<span class="text-[11px] text-red-800">hari?</span>
					<button
						type="button"
						disabled={purging}
						onclick={handlePurgeConfirm}
						class="text-[11px] font-medium px-2 py-0.5 rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
					>
						{purging ? 'Proses...' : 'Ya, Hapus'}
					</button>
					<button
						type="button"
						onclick={() => (confirmPurge = false)}
						class="text-[11px] px-1.5 py-0.5 text-[#4B5563] hover:text-[#111827] cursor-pointer"
					>
						Batal
					</button>
				</div>
			{/if}
		</div>
	</div>

	<!-- Live Core Components Health Grid -->
	{#if data?.liveComponents && data.liveComponents.length > 0}
		<LiveComponentsHealthGrid
			components={data.liveComponents}
			activeComponentFilter={componentFilter}
			onSelectComponent={(comp) => onFilterChange('all', comp, localSearch)}
		/>
	{/if}

	<!-- 24h Component Health Summary Strip (v_admin_system_health) -->
	{#if data && data.health24h.length > 0}
		<div class="px-5 py-3 bg-[#FAFAFA] border-b border-[#F3F4F6]">
			<p class="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280] mb-2">
				Ringkasan Insiden per Komponen (24 Jam Terakhir)
			</p>
			<div class="flex flex-wrap gap-2">
				{#each data.health24h as row (`${row.component}-${row.level}`)}
					<button
						type="button"
						onclick={() => onFilterChange(row.level, row.component, localSearch)}
						class="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border bg-white hover:border-[#0E6B2B] transition text-xs cursor-pointer"
					>
						<span class="font-mono font-semibold text-[#111827]">{row.component}</span>
						<span class="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded border {levelBadge(row.level)}">
							{row.level}: {row.errorCount}
						</span>
					</button>
				{/each}
			</div>
		</div>
	{/if}

	<!-- Filters -->
	<form
		onsubmit={handleSearchSubmit}
		class="px-5 py-3 border-b border-[#F3F4F6] flex flex-wrap items-center gap-2"
	>
		<select
			aria-label="Filter level log"
			value={levelFilter}
			onchange={(e) => onFilterChange((e.target as HTMLSelectElement).value, componentFilter, localSearch)}
			class="text-xs font-inter text-[#111827] px-3 py-1.5 rounded-xl border border-[#E5E7EB] bg-white focus:outline-none focus:border-[#0E6B2B]"
		>
			<option value="all">Semua Level</option>
			<option value="fatal">Fatal</option>
			<option value="error">Error</option>
			<option value="warn">Warn</option>
			<option value="info">Info</option>
			<option value="debug">Debug</option>
		</select>

		<select
			aria-label="Filter komponen log"
			value={componentFilter}
			onchange={(e) => onFilterChange(levelFilter, (e.target as HTMLSelectElement).value, localSearch)}
			class="text-xs font-inter text-[#111827] px-3 py-1.5 rounded-xl border border-[#E5E7EB] bg-white focus:outline-none focus:border-[#0E6B2B]"
		>
			<option value="all">Semua Komponen</option>
			{#each data?.components || [] as comp (comp)}
				<option value={comp}>{comp}</option>
			{/each}
		</select>

		<div class="relative flex-1 min-w-[200px]">
			<svg class="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
			<input
				type="text"
				bind:value={localSearch}
				placeholder="Cari pesan, kode, atau komponen..."
				class="w-full text-xs font-inter text-[#111827] placeholder:text-[#9CA3AF] pl-8 pr-3 py-1.5 rounded-xl border border-[#E5E7EB] bg-white focus:outline-none focus:border-[#0E6B2B]"
			/>
		</div>
		<button
			type="submit"
			class="inline-flex items-center gap-1.5 text-xs font-inter font-medium px-3 py-1.5 rounded-xl bg-[#0E6B2B] text-white hover:bg-[#0B5723] cursor-pointer"
		>
			<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
			<span>Cari</span>
		</button>
		{#if levelFilter !== 'all' || componentFilter !== 'all' || searchQuery}
			<button
				type="button"
				onclick={() => {
					localSearch = '';
					onFilterChange('all', 'all', '');
				}}
				class="inline-flex items-center gap-1 text-xs font-inter px-2.5 py-1.5 rounded-xl border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
			>
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
				<span>Reset Filter</span>
			</button>
		{/if}
	</form>

	<!-- Logs Table -->
	<div class="overflow-x-auto">
		{#if loading && !data}
			<p class="text-xs text-[#6B7280] py-8 text-center">Memuat log sistem...</p>
		{:else if !data || data.items.length === 0}
			<p class="text-xs text-[#6B7280] py-8 text-center">
				Belum ada catatan log sistem yang cocok dengan filter ini.
			</p>
		{:else}
			<table class="w-full text-left border-collapse">
				<thead>
					<tr class="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[11px] font-semibold text-[#6B7280] uppercase">
						<th class="px-4 py-2.5">Waktu</th>
						<th class="px-4 py-2.5">Level</th>
						<th class="px-4 py-2.5">Komponen</th>
						<th class="px-4 py-2.5">Pesan &amp; Kode</th>
						<th class="px-4 py-2.5 text-right">Metadata</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-[#F3F4F6] text-xs">
					{#each data.items as log (log.id)}
						<tr class="hover:bg-[#FAFAFA]">
							<td class="px-4 py-2.5 whitespace-nowrap text-[#6B7280] font-mono text-[11px]">
								{formatTime(log.createdAt)}
							</td>
							<td class="px-4 py-2.5 whitespace-nowrap">
								<span class="px-2 py-0.5 text-[10px] font-bold uppercase rounded-full border {levelBadge(log.level)}">
									{log.level}
								</span>
							</td>
							<td class="px-4 py-2.5 whitespace-nowrap font-mono font-medium text-[#111827]">
								{log.component}
							</td>
							<td class="px-4 py-2.5 max-w-md">
								<p class="text-[#111827] break-words">{log.message}</p>
								<p class="text-[10px] font-mono text-[#6B7280] mt-0.5">{log.code}</p>
							</td>
							<td class="px-4 py-2.5 text-right whitespace-nowrap">
								{#if Object.keys(log.metadata || {}).length > 0}
									<button
										type="button"
										onclick={() => (expandedId = expandedId === log.id ? null : log.id)}
										class="text-[11px] font-medium text-[#0E6B2B] hover:underline cursor-pointer"
									>
										{expandedId === log.id ? 'Tutup JSON' : 'Lihat JSON'}
									</button>
								{:else}
									<span class="text-[#9CA3AF]">-</span>
								{/if}
							</td>
						</tr>
						{#if expandedId === log.id}
							<tr class="bg-[#F9FAFB]">
								<td colspan="5" class="px-4 py-2.5">
									<pre class="text-[11px] font-mono text-[#374151] bg-white border border-[#E5E7EB] rounded-lg p-3 overflow-x-auto">{JSON.stringify(log.metadata, null, 2)}</pre>
								</td>
							</tr>
						{/if}
					{/each}
				</tbody>
			</table>
		{/if}
	</div>
</section>

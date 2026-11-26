<script lang="ts">
	import type { AdminChannelHealthRow, AdminChannelsHealthResponse } from '../log-error.types';

	interface Props {
		data: AdminChannelsHealthResponse | null;
		loading: boolean;
		onResetChannel: (row: AdminChannelHealthRow) => Promise<void>;
	}

	let { data, loading, onResetChannel }: Props = $props();

	let filterStatus = $state<'all' | 'issues' | 'connected'>('all');
	let busyKey = $state<string | null>(null);

	let filteredItems = $derived.by(() => {
		const list = data?.items || [];
		if (filterStatus === 'connected') return list.filter((i) => i.status === 'connected');
		if (filterStatus === 'issues') return list.filter((i) => i.status !== 'connected');
		return list;
	});

	function channelBadge(type: AdminChannelHealthRow['channelType']): string {
		if (type === 'whatsapp') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
		if (type === 'telegram') return 'bg-sky-50 text-sky-800 border-sky-200';
		return 'bg-indigo-50 text-indigo-800 border-indigo-200';
	}

	function statusBadge(status: string): string {
		if (status === 'connected') return 'bg-[#E9F9EA] text-[#0E6B2B] border-[#C6F0C2]';
		if (status === 'error') return 'bg-red-100 text-red-800 border-red-200';
		return 'bg-amber-50 text-amber-800 border-amber-200';
	}

	async function handleReset(row: AdminChannelHealthRow) {
		busyKey = `${row.channelType}-${row.connectionId}`;
		try {
			await onResetChannel(row);
		} finally {
			busyKey = null;
		}
	}
</script>

<section class="bg-white rounded-2xl border border-[#E5E7EB] shadow-2xs overflow-hidden font-inter">
	<div class="px-5 py-4 border-b border-[#F3F4F6] flex flex-wrap items-center justify-between gap-3">
		<div>
			<h2 class="text-sm font-intel font-semibold text-[#111111]">Kesehatan Sesi Bot &amp; Koneksi Kanal</h2>
			<p class="text-xs text-[#6B7280] mt-0.5">
				Metadata status WhatsApp, Telegram, dan Google OAuth lintas tenant (tanpa token/kredensial).
			</p>
		</div>
		<div class="flex items-center gap-1.5 bg-[#F3F4F6] p-1 rounded-lg text-xs">
			<button
				type="button"
				onclick={() => (filterStatus = 'all')}
				class="px-2.5 py-1 rounded-md font-medium transition cursor-pointer {filterStatus === 'all' ? 'bg-white text-[#111827] shadow-xs' : 'text-[#6B7280]'}"
			>
				Semua ({data?.summary.totalConnections ?? 0})
			</button>
			<button
				type="button"
				onclick={() => (filterStatus = 'issues')}
				class="px-2.5 py-1 rounded-md font-medium transition cursor-pointer {filterStatus === 'issues' ? 'bg-white text-red-700 shadow-xs' : 'text-[#6B7280]'}"
			>
				Bermasalah ({(data?.summary.errorCount ?? 0) + (data?.summary.disconnectedCount ?? 0)})
			</button>
			<button
				type="button"
				onclick={() => (filterStatus = 'connected')}
				class="px-2.5 py-1 rounded-md font-medium transition cursor-pointer {filterStatus === 'connected' ? 'bg-white text-[#0E6B2B] shadow-xs' : 'text-[#6B7280]'}"
			>
				Terhubung ({data?.summary.healthyCount ?? 0})
			</button>
		</div>
	</div>

	<div class="overflow-x-auto">
		{#if loading && !data}
			<p class="text-xs text-[#6B7280] py-8 text-center">Memuat status koneksi kanal...</p>
		{:else if filteredItems.length === 0}
			<p class="text-xs text-[#6B7280] py-8 text-center">
				Tidak ada koneksi kanal untuk filter yang dipilih.
			</p>
		{:else}
			<table class="w-full text-left border-collapse">
				<thead>
					<tr class="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[11px] font-semibold text-[#6B7280] uppercase">
						<th class="px-4 py-2.5">Tenant / Owner</th>
						<th class="px-4 py-2.5">Kanal</th>
						<th class="px-4 py-2.5">Status</th>
						<th class="px-4 py-2.5">Info Metadata</th>
						<th class="px-4 py-2.5 text-right">Tindakan</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-[#F3F4F6] text-xs">
					{#each filteredItems as row (`${row.channelType}-${row.connectionId}`)}
						{@const key = `${row.channelType}-${row.connectionId}`}
						<tr class="hover:bg-[#FAFAFA]">
							<td class="px-4 py-2.5">
								<p class="font-semibold text-[#111827]">{row.businessName}</p>
								<p class="text-[11px] text-[#6B7280]">{row.email}</p>
							</td>
							<td class="px-4 py-2.5 whitespace-nowrap">
								<span class="px-2 py-0.5 text-[10px] font-bold uppercase rounded-full border {channelBadge(row.channelType)}">
									{row.channelType}
								</span>
							</td>
							<td class="px-4 py-2.5 whitespace-nowrap">
								<span class="px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full border {statusBadge(row.status)}">
									{row.status}
								</span>
							</td>
							<td class="px-4 py-2.5 text-[#4B5563]">
								{row.detailHint || '-'}
							</td>
							<td class="px-4 py-2.5 text-right whitespace-nowrap">
								{#if row.status === 'error' || row.status === 'connected'}
									<button
										type="button"
										disabled={busyKey === key}
										onclick={() => handleReset(row)}
										class="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
									>
										<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>
										<span>{busyKey === key ? 'Mereset...' : 'Reset Status'}</span>
									</button>
								{:else}
									<span class="text-[11px] text-[#9CA3AF]">Sudah non-aktif</span>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
	</div>
</section>

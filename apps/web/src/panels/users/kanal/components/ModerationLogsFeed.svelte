<script lang="ts">
	import type { ModerationLogItem } from '../kanal.types';
	import { formatModerationDate, getDecisionSourceLabel } from '../moderation-tracking.utils';

	interface Props {
		logs: ModerationLogItem[];
		isLoading: boolean;
		activeSenderLabel: string | null;
		onClearSenderFilter: () => void;
	}

	let { logs, isLoading, activeSenderLabel, onClearSenderFilter }: Props = $props();
</script>

<div class="space-y-3">
	{#if activeSenderLabel}
		<div class="flex items-center justify-between gap-2 px-3.5 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
			<span>
				Menampilkan riwayat khusus pelaku: <strong>{activeSenderLabel}</strong>
			</span>
			<button
				type="button"
				onclick={onClearSenderFilter}
				class="px-2.5 py-1 rounded bg-white border border-amber-300 text-[11px] font-medium hover:bg-amber-100 cursor-pointer transition-colors"
			>
				Tampilkan Semua
			</button>
		</div>
	{/if}

	<div class="rounded-xl border border-[#E5E7EB] divide-y divide-[#F3F4F6] bg-white">
		{#if isLoading}
			<div class="py-8 text-center text-xs text-gray-400">
				Memuat riwayat log pelanggaran...
			</div>
		{:else if logs.length === 0}
			<div class="py-8 text-center text-xs text-gray-400">
				Belum ada riwayat log pelanggaran yang sesuai filter.
			</div>
		{:else}
			{#each logs as log (log.id)}
				<div class="p-4 space-y-2 text-xs hover:bg-[#FAFAFA] transition-colors">
					<div class="flex flex-wrap items-center justify-between gap-2">
						<div class="flex flex-wrap items-center gap-1.5">
							<span class="font-semibold text-[#111111]">
								{log.sender_name || log.sender_id}
							</span>
							<span class="text-gray-400">({log.sender_id})</span>
							<span
								class="px-1.5 py-0.5 rounded text-[10px] font-medium uppercase {log.channel === 'whatsapp'
									? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
									: 'bg-sky-50 text-sky-700 border border-sky-200'}"
							>
								{log.channel === 'whatsapp' ? 'WA' : 'TG'}
							</span>
							<span class="text-gray-500">· Grup: {log.chat_title || log.chat_id}</span>
						</div>
						<span class="text-[11px] text-gray-400">{formatModerationDate(log.created_at)}</span>
					</div>

					<div class="flex flex-wrap items-center gap-1.5">
						<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
							Peringatan ke-{log.strike_number}
						</span>
						<span class="px-2 py-0.5 rounded text-[10px] font-medium bg-gray-100 text-gray-700 border border-gray-200">
							{log.category}{log.matched_word ? `: "${log.matched_word}"` : ''}
						</span>
						<span class="px-2 py-0.5 rounded text-[10px] font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
							{getDecisionSourceLabel(log.decision_source)}
						</span>
					</div>

					<div class="p-2.5 rounded-lg bg-gray-50 border border-gray-200 text-gray-800 wrap-break-word">
						<span class="text-[11px] font-medium text-gray-500 block mb-0.5">Pesan Pelanggar:</span>
						"{log.message_text || '-'}"
					</div>

					{#if log.ai_reason}
						<div class="text-[11px] text-gray-600 bg-amber-50/60 border border-amber-100 rounded-md px-2.5 py-1.5">
							<span class="font-semibold text-amber-800">Analisis Sistem/AI:</span> {log.ai_reason}
						</div>
					{/if}
				</div>
			{/each}
		{/if}
	</div>
</div>

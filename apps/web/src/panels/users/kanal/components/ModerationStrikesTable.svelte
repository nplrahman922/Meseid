<script lang="ts">
	import type { ModerationStrikeItem } from '../kanal.types';
	import { formatModerationDate } from '../moderation-tracking.utils';

	interface Props {
		strikes: ModerationStrikeItem[];
		blockedKeys: Set<string>;
		pendingActionId: string | null;
		isLoading: boolean;
		onViewLogs: (item: ModerationStrikeItem) => void;
		onRequestBlock: (item: ModerationStrikeItem) => void;
		onRequestReset: (item: ModerationStrikeItem) => void;
	}

	let {
		strikes,
		blockedKeys,
		pendingActionId,
		isLoading,
		onViewLogs,
		onRequestBlock,
		onRequestReset
	}: Props = $props();

	function getStrikeBadgeClass(count: number): string {
		if (count >= 3) return 'bg-rose-50 text-rose-700 border-rose-200 font-semibold';
		if (count === 2) return 'bg-orange-50 text-orange-700 border-orange-200 font-medium';
		return 'bg-amber-50 text-amber-700 border-amber-200 font-medium';
	}

	function isBlocked(item: ModerationStrikeItem): boolean {
		return blockedKeys.has(`${item.channel}:${item.sender_id}`);
	}
</script>

<div class="rounded-xl border border-[#E5E7EB] overflow-hidden bg-white">
	<div class="overflow-x-auto">
		<table class="w-full text-left text-xs">
			<thead class="text-[#6B7280] border-b border-[#E5E7EB] bg-[#FAFAFA]">
				<tr>
					<th class="py-2.5 px-4 font-medium">Peringatan</th>
					<th class="py-2.5 px-4 font-medium">Anggota &amp; Asal Grup</th>
					<th class="py-2.5 px-4 font-medium">Pelanggaran Terakhir</th>
					<th class="py-2.5 px-4 font-medium text-right">Aksi</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-[#F3F4F6]">
				{#if isLoading}
					<tr>
						<td colspan="4" class="py-8 text-center text-gray-400">
							Memuat daftar pelanggaran moderasi...
						</td>
					</tr>
				{:else if strikes.length === 0}
					<tr>
						<td colspan="4" class="py-8 text-center text-gray-400">
							Belum ada catatan pelanggaran yang sesuai filter.
						</td>
					</tr>
				{:else}
					{#each strikes as item (item.id)}
						<tr class="hover:bg-[#F9FAFB] transition-colors">
							<td class="py-3 px-4 align-top whitespace-nowrap">
								<span
									class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] border {getStrikeBadgeClass(item.warning_count)}"
								>
									{#if item.warning_count >= 3}
										<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
											<line x1="12" y1="9" x2="12" y2="13" />
											<line x1="12" y1="17" x2="12.01" y2="17" />
										</svg>
									{/if}
									<span>{item.warning_count}x Peringatan</span>
								</span>
							</td>

							<td class="py-3 px-4 align-top">
								<div class="flex items-center gap-2 flex-wrap">
									<span class="font-semibold text-[#111111]">
										{item.sender_name || item.sender_id}
									</span>
									<span
										class="px-1.5 py-0.5 rounded text-[10px] font-medium uppercase {item.channel === 'whatsapp'
											? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
											: 'bg-sky-50 text-sky-700 border border-sky-200'}"
									>
										{item.channel === 'whatsapp' ? 'WA' : 'TG'}
									</span>
								</div>
								<div class="text-[11px] text-gray-500 font-mono mt-0.5">{item.sender_id}</div>
								<div class="text-[11px] text-gray-600 mt-0.5">
									Grup: <span class="font-medium">{item.chat_title || item.chat_id}</span>
								</div>
							</td>

							<td class="py-3 px-4 align-top">
								<div class="flex items-center gap-1.5 flex-wrap">
									{#if item.last_category}
										<span class="px-2 py-0.5 rounded bg-gray-100 text-gray-700 text-[10px] font-medium border border-gray-200">
											{item.last_category}
										</span>
									{/if}
									{#if item.last_matched_word}
										<span class="text-[11px] text-rose-700 font-medium">
											"{item.last_matched_word}"
										</span>
									{/if}
								</div>
								<div class="text-[11px] text-gray-400 mt-1">
									{formatModerationDate(item.last_violation_at)}
								</div>
							</td>

							<td class="py-3 px-4 align-top text-right whitespace-nowrap">
								<div class="inline-flex items-center justify-end gap-1.5">
									<button
										type="button"
										onclick={() => onViewLogs(item)}
										class="px-2.5 py-1 rounded-md border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-[11px] font-medium cursor-pointer transition-colors"
									>
										Lihat Detail
									</button>
									{#if isBlocked(item)}
										<span class="px-2.5 py-1 rounded-md bg-red-50 text-red-700 border border-red-200 text-[11px] font-medium">
											Sudah Diblokir
										</span>
									{:else}
										<button
											type="button"
											disabled={pendingActionId === item.id}
											onclick={() => onRequestBlock(item)}
											class="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-medium cursor-pointer transition-colors disabled:opacity-50"
										>
											Blokir
										</button>
									{/if}
									<button
										type="button"
										disabled={pendingActionId === item.id}
										onclick={() => onRequestReset(item)}
										class="px-2.5 py-1 rounded-md border border-gray-200 bg-white hover:bg-gray-100 text-gray-600 text-[11px] cursor-pointer transition-colors disabled:opacity-50"
									>
										Reset
									</button>
								</div>
							</td>
						</tr>
					{/each}
				{/if}
			</tbody>
		</table>
	</div>
</div>

<script lang="ts">
	import type { CopilotProposalRecord } from '../copilot.types';

	interface Props {
		proposal: CopilotProposalRecord;
		busy: boolean;
		onApprove: (id: string) => void;
		onReject: (id: string) => void;
		onRevert: (id: string) => void;
	}

	let { proposal, busy, onApprove, onReject, onRevert }: Props = $props();
</script>

<div
	class="rounded-xl border p-3 space-y-2.5 bg-white {proposal.status === 'pending'
		? proposal.diffPreview.riskLevel === 'sensitive'
			? 'border-[#FDE68A] border-l-4 border-l-[#D97706]'
			: 'border-[#D1D5DB] border-l-4 border-l-[#1D5E37]'
		: proposal.status === 'applied'
			? 'border-[#D1E0D3] bg-[#EEF5F0]/40'
			: 'border-[#E5E5DF] opacity-85'}"
>
	{#if proposal.status === 'pending' && proposal.diffPreview.riskLevel === 'sensitive'}
		<div class="rounded-lg bg-[#FFFBEB] border border-[#FDE68A] px-2.5 py-2 flex items-start gap-2 text-[11px] font-inter text-[#92400E] leading-snug">
			<svg class="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
				<line x1="12" y1="8" x2="12" y2="12" />
				<line x1="12" y1="16" x2="12.01" y2="16" />
			</svg>
			<span>
				{proposal.diffPreview.riskNotice ||
					'Perubahan Akses Sensitif: Periksa detail tujuan dengan teliti sebelum menerapkan.'}
			</span>
		</div>
	{/if}
	<div class="flex items-center justify-between gap-2">
		<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-inter font-semibold {proposal.status === 'applied'
			? 'bg-[#EEF5F0] text-[#1D5E37] border border-[#D1E0D3]'
			: proposal.status === 'rejected' || proposal.status === 'expired'
				? 'bg-[#F3F3EE] text-[#6B726D]'
				: proposal.status === 'reverted'
					? 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]'
					: 'bg-[#EEF5F0] text-[#1D5E37] border border-[#D1E0D3]'}">
			<span>{proposal.diffPreview.domainLabel} · {proposal.diffPreview.operationLabel}</span>
		</span>

		<span class="text-[10.5px] font-inter text-[#6B726D]">
			{#if proposal.status === 'pending'}
				Menunggu persetujuan
			{:else if proposal.status === 'applied'}
				Diterapkan
			{:else if proposal.status === 'reverted'}
				Diurungkan
			{:else if proposal.status === 'rejected'}
				Dibatalkan
			{:else if proposal.status === 'expired'}
				Kedaluwarsa
			{:else}
				Gagal
			{/if}
		</span>
	</div>

	<div class="rounded-lg bg-[#FAF9F6] border border-[#E5E5DF] p-2.5 space-y-2">
		{#each proposal.diffPreview.changes as ch}
			<div class="space-y-0.5">
				<div class="text-[10px] font-inter font-semibold uppercase tracking-wide text-[#6B726D]">
					{ch.fieldLabel}
				</div>
				{#if ch.before}
					<div class="text-xs font-inter text-[#991B1B] line-through opacity-80 break-words">
						{ch.before}
					</div>
				{/if}
				{#if ch.after}
					<div class="text-xs font-inter font-semibold text-[#1D5E37] break-words">
						{ch.after}
					</div>
				{/if}
			</div>
		{/each}
	</div>

	{#if proposal.status === 'pending'}
		<div class="flex items-center gap-2 pt-0.5">
			<button
				type="button"
				disabled={busy}
				onclick={() => onApprove(proposal.id)}
				class="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1D5E37] hover:bg-[#164A2B] text-white text-xs font-inter font-semibold cursor-pointer disabled:opacity-50"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<polyline points="20 6 9 17 4 12" />
				</svg>
				<span>{busy ? 'Menerapkan...' : 'Terapkan Perubahan'}</span>
			</button>
			<button
				type="button"
				disabled={busy}
				onclick={() => onReject(proposal.id)}
				class="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F3F3EE] text-xs font-inter font-medium text-[#4B5563] cursor-pointer disabled:opacity-50"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<line x1="18" y1="6" x2="6" y2="18" />
					<line x1="6" y1="6" x2="18" y2="18" />
				</svg>
				<span>Batal</span>
			</button>
		</div>
	{:else if proposal.status === 'applied'}
		<button
			type="button"
			disabled={busy}
			onclick={() => onRevert(proposal.id)}
			class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#FAF9F6] text-xs font-inter font-medium text-[#374151] cursor-pointer disabled:opacity-50"
		>
			<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<polyline points="9 14 4 9 9 4" />
				<path d="M20 20v-7a4 4 0 0 0-4-4H4" />
			</svg>
			<span>{busy ? 'Mengembalikan...' : 'Urungkan Perubahan (Undo)'}</span>
		</button>
	{/if}
</div>

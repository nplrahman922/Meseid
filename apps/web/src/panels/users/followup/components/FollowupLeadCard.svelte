<script lang="ts">
	import {
		formatInactiveDurationId,
		formatScheduledDateId,
		INTERVAL_LABELS,
		type FollowupInterval,
		type ProactiveFollowupLead
	} from '../followup.types';

	interface Props {
		lead: ProactiveFollowupLead;
		busy: boolean;
		onApprove: (leadId: string, interval: FollowupInterval, draftMessage: string) => void;
		onDismiss: (leadId: string) => void;
		onConvert: (leadId: string) => void;
	}

	let { lead, busy, onApprove, onDismiss, onConvert }: Props = $props();

	let editableDraft = $state('');
	let expanded = $state(false);

	$effect(() => {
		editableDraft = lead.finalMessage || lead.draftMessage || '';
		expanded = lead.status === 'pending_approval';
	});

	let potentialBadge = $derived(
		lead.potentialLevel === 'high'
			? { label: `Potensi Tinggi (${lead.potentialScore}%)`, cls: 'bg-[#E9F3EC] text-[#1D5E37]' }
			: lead.potentialLevel === 'medium'
				? { label: `Potensi Sedang (${lead.potentialScore}%)`, cls: 'bg-[#FEF3C7] text-[#92400E]' }
				: { label: `Potensi Rendah (${lead.potentialScore}%)`, cls: 'bg-[#F3F3EE] text-[#525A55]' }
	);

	let canSchedule = $derived(
		lead.status === 'pending_approval' ||
			lead.status === 'scheduled' ||
			lead.status === 'sent' ||
			lead.status === 'failed'
	);

	function statusBadgeLabel(status: ProactiveFollowupLead['status']): string {
		if (status === 'pending_approval') return 'Menunggu Izin';
		if (status === 'scheduled') return 'Terjadwal';
		if (status === 'sending') return 'Mengirim...';
		if (status === 'sent') return 'Terkirim';
		if (status === 'cancelled_replied') return 'Batal (Pelanggan Membalas)';
		if (status === 'converted') return 'Berhasil Deal';
		if (status === 'dismissed') return 'Diabaikan';
		return 'Gagal Kirim';
	}
</script>

<article class="rounded-2xl bg-white border border-[#E5E5DF] p-5 space-y-4">
	<!-- Top Row: Customer Info & Badges -->
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div class="flex flex-wrap items-center gap-2 min-w-0">
			<span class="text-[15px] font-inter font-semibold text-[#1F2421]">
				{lead.customerName || 'Pelanggan'}
			</span>
			<span class="text-xs font-mono text-[#78807A]">#{lead.shortCode}</span>

			<span class="inline-flex items-center gap-1 text-xs font-inter text-[#525A55]">
				<svg class="w-3.5 h-3.5 text-[#1D5E37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
				</svg>
				<span>{lead.channel === 'telegram' ? 'Telegram' : 'WhatsApp'} {lead.customerPhoneMasked || ''}</span>
			</span>

			<span class="px-2.5 py-0.5 rounded-full text-[11px] font-inter font-medium {potentialBadge.cls}">
				{potentialBadge.label}
			</span>

			<span class="px-2 py-0.5 rounded-full text-[11px] font-inter bg-[#F4F4EF] text-[#525A55]">
				{formatInactiveDurationId(lead.lastCustomerMessageAt)}
			</span>
		</div>

		<div class="flex items-center gap-2 shrink-0">
			{#if lead.ownerNotifyChannel === 'whatsapp' || lead.ownerNotifyChannel === 'telegram'}
				<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FAF9F6] border border-[#E5E5DF] text-[11px] font-inter text-[#525A55]">
					<svg class="w-3.5 h-3.5 text-[#1D5E37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
						<path d="M13.73 21a2 2 0 0 1-3.46 0" />
					</svg>
					<span>Notifikasi terkirim ke {lead.ownerNotifyChannel === 'telegram' ? 'Telegram' : 'WA'} Owner</span>
				</span>
			{:else}
				<span class="px-2.5 py-1 rounded-full bg-[#FAF9F6] border border-[#E5E5DF] text-[11px] font-inter font-medium text-[#525A55]">
					{statusBadgeLabel(lead.status)}
				</span>
			{/if}

			{#if lead.status !== 'pending_approval'}
				<button
					type="button"
					onclick={() => (expanded = !expanded)}
					class="px-2.5 py-1 rounded-lg border border-[#E5E5DF] bg-white hover:bg-[#FAF9F6] text-[11px] font-inter text-[#3D4440] cursor-pointer"
				>
					{expanded ? 'Ringkas' : 'Detail'}
				</button>
			{/if}
		</div>
	</div>

	<!-- AI Summary -->
	<div class="rounded-xl bg-[#FAF9F6] border border-[#ECECE6] p-3.5 space-y-1">
		<div class="text-[11px] font-inter font-semibold text-[#6B726D]">Ringkasan AI</div>
		<p class="text-[13px] font-inter text-[#1F2421] leading-relaxed">{lead.aiSummary}</p>
		{#if lead.aiReason}
			<p class="text-[11.5px] font-inter text-[#525A55] leading-relaxed">
				<span class="font-medium text-[#3D4440]">Alasan kecocokan:</span> {lead.aiReason}
			</p>
		{/if}
		{#if lead.scheduledSendAt && lead.status === 'scheduled'}
			<div class="pt-1 inline-flex items-center gap-1.5 text-xs font-inter text-[#1D5E37] font-medium">
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<circle cx="12" cy="12" r="10" />
					<polyline points="12 6 12 12 16 14" />
				</svg>
				<span>
					Dijadwalkan ({lead.selectedInterval ? INTERVAL_LABELS[lead.selectedInterval] : '-'}): {formatScheduledDateId(lead.scheduledSendAt)}
				</span>
			</div>
		{:else if lead.sentAt && lead.status === 'sent'}
			<div class="pt-1 text-xs font-inter text-[#525A55]">
				Terkirim pada {formatScheduledDateId(lead.sentAt)} (Putaran #{lead.followupRound})
			</div>
		{:else if lead.errorMessage}
			<div class="pt-1 text-xs font-inter text-[#991B1B]">Catatan: {lead.errorMessage}</div>
		{/if}
	</div>

	<!-- Editable Draft Message -->
	{#if expanded}
		<div class="space-y-1.5">
			<label for={`draft-${lead.id}`} class="inline-flex items-center gap-1.5 text-xs font-inter font-medium text-[#525A55]">
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
					<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
				</svg>
				<span>Draf Pesan Follow-Up (Bisa Diedit)</span>
			</label>
			<textarea
				id={`draft-${lead.id}`}
				bind:value={editableDraft}
				rows="3"
				disabled={!canSchedule || busy}
				class="w-full rounded-xl bg-white border border-[#DCDCD5] focus:border-[#1D5E37] focus:outline-hidden p-3 text-[13px] font-inter text-[#1F2421] leading-relaxed resize-y disabled:bg-[#FAF9F6]"
			></textarea>
		</div>
	{/if}

	<!-- Bottom Owner Action Bar (Manual 3h / 1m / 1b / Kirim Sekarang / Deal / Abaikan) -->
	{#if canSchedule}
		<div class="flex flex-wrap items-center justify-between gap-2.5 pt-1">
			<div class="flex flex-wrap items-center gap-2">
				<button
					type="button"
					disabled={busy || !editableDraft.trim()}
					onclick={() => onApprove(lead.id, '3_days', editableDraft)}
					class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1D5E37] hover:bg-[#164A2B] disabled:opacity-50 text-white text-xs font-inter font-medium transition-colors cursor-pointer"
				>
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<circle cx="12" cy="12" r="10" />
						<polyline points="12 6 12 12 16 14" />
					</svg>
					<span>Setujui: 3 Hari</span>
				</button>

				<button
					type="button"
					disabled={busy || !editableDraft.trim()}
					onclick={() => onApprove(lead.id, '1_week', editableDraft)}
					class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#EEF5F0] hover:bg-[#E2EFE6] border border-[#C6DFCD] disabled:opacity-50 text-[#1D5E37] text-xs font-inter font-medium transition-colors cursor-pointer"
				>
					<span>1 Minggu</span>
				</button>

				<button
					type="button"
					disabled={busy || !editableDraft.trim()}
					onclick={() => onApprove(lead.id, '1_month', editableDraft)}
					class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#EEF5F0] hover:bg-[#E2EFE6] border border-[#C6DFCD] disabled:opacity-50 text-[#1D5E37] text-xs font-inter font-medium transition-colors cursor-pointer"
				>
					<span>1 Bulan</span>
				</button>

				<button
					type="button"
					disabled={busy || !editableDraft.trim()}
					onclick={() => onApprove(lead.id, 'now', editableDraft)}
					class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F3F3EE] border border-[#DCDCD5] disabled:opacity-50 text-[#1D5E37] text-xs font-inter font-medium transition-colors cursor-pointer"
				>
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="22" y1="2" x2="11" y2="13" />
						<polygon points="22 2 15 22 11 13 2 9 22 2" />
					</svg>
					<span>Kirim Sekarang</span>
				</button>
			</div>

			<div class="flex items-center gap-2">
				<button
					type="button"
					disabled={busy}
					onclick={() => onConvert(lead.id)}
					class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#EEF5F0] border border-[#DCDCD5] text-xs font-inter font-medium text-[#1F2421] transition-colors cursor-pointer disabled:opacity-50"
				>
					<svg class="w-3.5 h-3.5 text-[#1D5E37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
						<polyline points="22 4 12 14.01 9 11.01" />
					</svg>
					<span>Tandai Deal</span>
				</button>

				<button
					type="button"
					disabled={busy}
					onclick={() => onDismiss(lead.id)}
					class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#FEF2F2] border border-[#DCDCD5] text-xs font-inter font-medium text-[#525A55] hover:text-[#991B1B] transition-colors cursor-pointer disabled:opacity-50"
				>
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
					<span>Abaikan</span>
				</button>
			</div>
		</div>
	{/if}
</article>

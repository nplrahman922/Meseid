<script lang="ts">
	import type { UnansweredQuestion } from '../knowledge-base.types';

	interface Props {
		questions?: UnansweredQuestion[];
		isLoading?: boolean;
		onCreateEntry?: (question: UnansweredQuestion) => void;
	}

	let {
		questions = [],
		isLoading = false,
		onCreateEntry
	}: Props = $props();

	function getChannelName(ch?: string): string {
		if (!ch) return 'WhatsApp';
		return ch.toLowerCase() === 'whatsapp' ? 'WhatsApp' : 'Telegram';
	}

	function getReasonBadge(reason?: string): { icon: 'shield' | 'warn' | 'chat' | 'help'; label: string; color: string } {
		switch (reason) {
			case 'leakage':
			case 'jailbreak':
				return { icon: 'shield', label: 'Ditolak Keamanan', color: 'bg-red-50 text-red-700 border-red-200' };
			case 'out_of_scope':
				return { icon: 'warn', label: 'Di Luar Toko', color: 'bg-amber-50 text-amber-700 border-amber-200' };
			case 'ambiguous':
				return { icon: 'chat', label: 'Perlu Klarifikasi', color: 'bg-blue-50 text-blue-700 border-blue-200' };
			case 'missing_kb':
			case 'fallback':
			default:
				return { icon: 'help', label: 'Belum Ada di KB', color: 'bg-purple-50 text-purple-700 border-purple-200' };
		}
	}

	function formatDate(val?: string): string {
		if (!val) return 'Baru saja';
		try {
			const d = new Date(val);
			if (isNaN(d.getTime())) return val;
			return d.toLocaleDateString('id-ID', {
				day: 'numeric',
				month: 'short',
				hour: '2-digit',
				minute: '2-digit'
			});
		} catch {
			return val;
		}
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-5 shadow-xs">
	<!-- Card Title -->
	<div class="flex items-center justify-between">
		<h2 class="text-base sm:text-lg font-inter font-medium text-[#1F2421]">
			Pertanyaan belum terjawab
		</h2>
		{#if isLoading}
			<span class="text-xs font-inter text-[#1D5E37] animate-pulse">Memuat data...</span>
		{/if}
	</div>

	<!-- Callout Notice -->
	<div class="p-3.5 rounded-xl bg-[#EAEFE9] border border-[#D1E0D3] text-xs font-inter text-[#1D5E37] leading-relaxed">
		Pertanyaan di bawah ini diajukan oleh pelanggan tetapi bot belum memiliki informasi atau menolak menjawabnya. Klik <strong>"Buat entri"</strong> untuk menambahkan jawaban ke Knowledge Base.
	</div>

	<!-- Questions List -->
	<div class="space-y-4 pt-1">
		{#if questions.length === 0}
			<div class="py-8 text-center text-xs font-inter text-[#8A918C]">
				{#if isLoading}
					Sedang memeriksa pertanyaan belum terjawab...
				{:else}
					Semua pertanyaan pelanggan telah terjawab dan memiliki entri jawaban.
				{/if}
			</div>
		{:else}
			{#each questions as q (q.id)}
				{@const qText = q.question_text || q.questionText || ''}
				{@const times = q.times_asked ?? q.timesAsked ?? 1}
				{@const badge = getReasonBadge(q.rejection_reason || q.rejectionReason)}
				<div class="space-y-1.5 pb-3 border-b border-[#F3F3EE] last:border-b-0 last:pb-0">
					<!-- Title & Action -->
					<div class="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-inter">
						<span class="font-medium text-[#1F2421]">{qText}</span>
						<span class="text-[#8A918C]">/</span>
						<button
							type="button"
							onclick={() => onCreateEntry?.(q)}
							class="text-[#1D5E37] hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
						>
							<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<circle cx="12" cy="12" r="10" />
								<line x1="12" y1="8" x2="12" y2="16" />
								<line x1="8" y1="12" x2="16" y2="12" />
							</svg>
							<span>Buat entri</span>
						</button>
					</div>

					<!-- Metadata & Reason Pill -->
					<div class="flex flex-wrap items-center gap-2 text-xs font-inter text-[#6B726D]">
						<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border {badge.color}">
							{#if badge.icon === 'shield'}
								<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
								</svg>
							{:else if badge.icon === 'warn'}
								<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
									<line x1="12" y1="9" x2="12" y2="13" />
									<line x1="12" y1="17" x2="12.01" y2="17" />
								</svg>
							{:else if badge.icon === 'chat'}
								<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
								</svg>
							{:else}
								<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<circle cx="12" cy="12" r="10" />
									<path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
									<line x1="12" y1="17" x2="12.01" y2="17" />
								</svg>
							{/if}
							<span>{badge.label}</span>
						</span>
						<span>·</span>
						<span>{getChannelName(q.channel)}</span>
						<span>·</span>
						<span>{formatDate(q.created_at || q.timestamp)}</span>
						<span>·</span>
						<span class="font-medium text-[#1F2421]">{times}x ditanyakan</span>
					</div>
				</div>
			{/each}
		{/if}
	</div>

	<!-- Footnote Disclaimer -->
	<p class="text-xs font-inter text-[#6B726D] pt-2 border-t border-[#F3F3EE]">
		Bot tidak menebak jawaban. Tambahkan informasi yang benar sebelum dipakai untuk membalas pelanggan.
	</p>
</div>

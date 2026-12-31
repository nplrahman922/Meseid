<script lang="ts">
	import { tick } from 'svelte';
	import CopilotMascotAvatar, {
		type CopilotMascotMood
	} from '../../copilot/components/CopilotMascotAvatar.svelte';
	import CopilotProposalCard from '../../copilot/components/CopilotProposalCard.svelte';
	import CopilotAttachmentChip from '../../copilot/components/CopilotAttachmentChip.svelte';
	import {
		COPILOT_SAFE_FILE_ACCEPT,
		readFileToCopilotAttachment
	} from '../../copilot/copilot-file-policy.helper';
	import { renderCopilotMarkdown } from '../../copilot/copilot-markdown.helper';
	import type {
		CopilotMessageRecord,
		CopilotUploadAttachment
	} from '../../copilot/copilot.types';

	interface Props {
		threadTitle: string;
		businessName: string;
		messages: CopilotMessageRecord[];
		sending: boolean;
		mascotMood: CopilotMascotMood;
		busyProposalId: string | null;
		bannerError: string | null;
		onDismissError: () => void;
		onSend: (text: string, attachment?: CopilotUploadAttachment | null) => void;
		onApproveProposal: (id: string) => void;
		onRejectProposal: (id: string) => void;
		onRevertProposal: (id: string) => void;
	}

	let {
		threadTitle,
		businessName,
		messages,
		sending,
		mascotMood,
		busyProposalId,
		bannerError,
		onDismissError,
		onSend,
		onApproveProposal,
		onRejectProposal,
		onRevertProposal
	}: Props = $props();

	let draft = $state('');
	let attachment = $state<CopilotUploadAttachment | null>(null);
	let fileError = $state<string | null>(null);
	let fileInputEl = $state<HTMLInputElement | null>(null);
	let scrollContainer = $state<HTMLDivElement | null>(null);

	const quickPrompts = [
		{
			label: 'Cek pertanyaan belum terjawab',
			prompt: 'Tolong cek daftar pertanyaan pelanggan yang belum terjawab di Knowledge Base.'
		},
		{
			label: 'Cek jam operasional toko',
			prompt: 'Tolong tampilkan jadwal jam operasional toko saat ini beserta tanggal liburnya.'
		},
		{
			label: 'Lihat nomor WA yang diblokir',
			prompt: 'Tolong cek daftar nomor WhatsApp yang diblokir dan status filter kata kasar sekarang.'
		}
	];

	const capabilityPills = [
		{ id: 'kb', label: 'KB', starter: 'Tolong periksa Knowledge Base saya dan ' },
		{ id: 'persona', label: 'Persona', starter: 'Tolong cek Persona Bot saat ini dan ' },
		{ id: 'moderasi', label: 'Moderasi & WA', starter: 'Tolong cek pengaturan moderasi & akses WA lalu ' },
		{ id: 'jam', label: 'Jam Buka', starter: 'Tolong cek jam operasional toko lalu ' }
	];

	$effect(() => {
		const _len = messages.length;
		const _sending = sending;
		void _len;
		void _sending;
		tick().then(() => {
			if (scrollContainer) {
				scrollContainer.scrollTop = scrollContainer.scrollHeight;
			}
		});
	});

	function submitDraft() {
		const clean = draft.trim();
		if ((!clean && !attachment) || sending) return;
		const payloadAtt = attachment;
		draft = '';
		attachment = null;
		fileError = null;
		onSend(clean, payloadAtt);
	}

	async function handleFileChange(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		fileError = null;
		try {
			attachment = await readFileToCopilotAttachment(file);
		} catch (err: any) {
			fileError = err?.message || 'Berkas ditolak oleh sistem keamanan.';
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			submitDraft();
		}
	}

	function applyStarter(prefix: string) {
		if (!draft.trim()) {
			draft = prefix;
		} else if (!draft.toLowerCase().includes(prefix.toLowerCase().slice(0, 12))) {
			draft = `${draft.trim()} ${prefix}`;
		}
	}
</script>

<div class="flex-1 min-h-0 flex flex-col bg-white">
	<!-- Subtle Editorial Thread Sub-header -->
	<div class="px-5 sm:px-8 py-3 border-b border-[#F2F2EC] flex items-center justify-between gap-3 shrink-0">
		<div class="flex items-center gap-2 min-w-0">
			<svg class="w-4 h-4 text-[#525A55] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
			</svg>
			<h2 class="text-sm font-inter font-semibold text-[#1F2421] truncate">
				{threadTitle || 'Obrolan Baru'}
			</h2>
		</div>

		<span class="hidden sm:inline-flex items-center gap-1.5 text-[11.5px] font-inter text-[#78807A] shrink-0">
			<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
				<path d="M7 11V7a5 5 0 0 1 10 0v4" />
			</svg>
			<span>Terisolasi RLS · {businessName}</span>
		</span>
	</div>

	{#if bannerError}
		<div class="mx-5 sm:mx-8 mt-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-inter text-[#991B1B] shrink-0">
			<span class="break-words">{bannerError}</span>
			<button
				type="button"
				onclick={onDismissError}
				aria-label="Tutup pesan kesalahan"
				class="p-1 rounded-lg hover:bg-[#FEE2E2] cursor-pointer shrink-0"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<line x1="18" y1="6" x2="6" y2="18" />
					<line x1="6" y1="6" x2="18" y2="18" />
				</svg>
			</button>
		</div>
	{/if}

	<!-- Centered Editorial Conversation Stream -->
	<div bind:this={scrollContainer} class="flex-1 min-h-0 overflow-y-auto px-5 sm:px-8 py-6">
		<div class="max-w-[780px] mx-auto space-y-6">
			{#if messages.length === 0 && !sending}
				<div class="py-10 text-center space-y-4">
					<div class="flex justify-center">
						<CopilotMascotAvatar mood={mascotMood} size="lg" ringTone="emerald" />
					</div>
					<div class="space-y-1.5 max-w-md mx-auto">
						<h3 class="text-lg font-inter font-semibold text-[#1F2421]">
							Halo! Apa yang ingin kita rapikan hari ini?
						</h3>
						<p class="text-[13px] font-inter text-[#6B726D] leading-relaxed">
							Ceritakan perintah Anda untuk mengelola Knowledge Base, Persona Bot, Jam Operasional, Moderasi Kata Kasar, Akses WhatsApp, atau Model AI milik <strong>{businessName}</strong>.
						</p>
					</div>
				</div>
			{:else}
				{#each messages as msg (msg.id)}
					{#if msg.role === 'user'}
						<div class="flex justify-end">
							<div class="max-w-[82%] rounded-2xl rounded-tr-md bg-[#F1F1EB] border border-[#E7E7E0] px-4 py-3 text-[13.5px] font-inter text-[#1F2421] leading-relaxed whitespace-pre-wrap break-words">
								{msg.content}
							</div>
						</div>
					{:else if msg.role === 'assistant'}
						<div class="flex items-start gap-3.5">
							<div class="pt-0.5 shrink-0">
								<CopilotMascotAvatar mood="idle" size="sm" ringTone="emerald" />
							</div>
							<div class="flex-1 min-w-0 space-y-3">
								{#if msg.toolSteps && msg.toolSteps.length > 0}
									<div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] font-inter text-[#6B726D]">
										{#each msg.toolSteps as step}
											<span class="inline-flex items-center gap-1.5">
												<svg class="w-3.5 h-3.5 {step.status === 'error' ? 'text-[#B91C1C]' : 'text-[#1D5E37]'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
													{#if step.status === 'error'}
														<circle cx="12" cy="12" r="10" />
														<line x1="15" y1="9" x2="9" y2="15" />
														<line x1="9" y1="9" x2="15" y2="15" />
													{:else}
														<polyline points="20 6 9 17 4 12" />
													{/if}
												</svg>
												<span>{step.label}</span>
											</span>
										{/each}
									</div>
								{/if}

								{#if msg.content}
									<div class="text-[13.5px] font-inter text-[#1F2421] space-y-2 break-words">
										{@html renderCopilotMarkdown(msg.content)}
									</div>
								{/if}

								{#if msg.proposals && msg.proposals.length > 0}
									<div class="space-y-2.5 pt-1">
										{#each msg.proposals as proposal (proposal.id)}
											<CopilotProposalCard
												{proposal}
												busy={busyProposalId === proposal.id}
												onApprove={onApproveProposal}
												onReject={onRejectProposal}
												onRevert={onRevertProposal}
											/>
										{/each}
									</div>
								{/if}
							</div>
						</div>
					{/if}
				{/each}
			{/if}

			{#if sending}
				<div class="flex items-start gap-3.5">
					<CopilotMascotAvatar mood={mascotMood} size="sm" ringTone="emerald" />
					<div class="pt-2 flex items-center gap-2 text-xs font-inter text-[#6B726D]">
						<span class="w-2 h-2 rounded-full bg-[#1D5E37] animate-pulse"></span>
						<span>{mascotMood === 'typing' ? 'Mesi sedang menyusun jawaban...' : 'Mesi sedang membaca data bisnis Anda...'}</span>
					</div>
				</div>
			{/if}
		</div>
	</div>

	<!-- Pinned Soft Composer -->
	<div class="px-5 sm:px-8 pt-2 pb-5 bg-white shrink-0">
		<div class="max-w-[780px] mx-auto space-y-2.5">
			<!-- Quick Prompt Chips -->
			<div class="flex flex-wrap items-center gap-2">
				{#each quickPrompts as qp, idx}
					<button
						type="button"
						disabled={sending}
						onclick={() => onSend(qp.prompt)}
						class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF9F6] hover:bg-[#F1F1EB] border border-[#E5E5DF] text-[12px] font-inter text-[#3D4440] transition-colors cursor-pointer disabled:opacity-50"
					>
						{#if idx === 0}
							<svg class="w-3.5 h-3.5 text-[#6B726D]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
								<path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
							</svg>
						{:else if idx === 1}
							<svg class="w-3.5 h-3.5 text-[#6B726D]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<circle cx="12" cy="12" r="10" />
								<polyline points="12 6 12 12 16 14" />
							</svg>
						{:else}
							<svg class="w-3.5 h-3.5 text-[#6B726D]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
							</svg>
						{/if}
						<span>{qp.label}</span>
					</button>
				{/each}
			</div>

			<!-- Soft Paper Composer Card -->
			<div class="rounded-2xl bg-[#FAF9F6] border border-[#E5E5DF] focus-within:border-[#1D5E37]/50 transition-colors p-3 space-y-2.5">
				{#if fileError}
					<div class="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-1.5 flex items-center justify-between gap-2 text-xs font-inter text-[#991B1B]">
						<span class="break-words">{fileError}</span>
						<button type="button" onclick={() => (fileError = null)} aria-label="Tutup peringatan lampiran" class="p-0.5 rounded hover:bg-[#FEE2E2] cursor-pointer shrink-0">
							<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
						</button>
					</div>
				{/if}

				{#if attachment}
					<div class="flex items-center">
						<CopilotAttachmentChip {attachment} disabled={sending} onRemove={() => { attachment = null; fileError = null; }} />
					</div>
				{/if}

				<input bind:this={fileInputEl} type="file" accept={COPILOT_SAFE_FILE_ACCEPT} onchange={handleFileChange} class="hidden" aria-label="Pilih berkas lampiran aman" />

				<textarea
					bind:value={draft}
					onkeydown={handleKeydown}
					rows="2"
					disabled={sending}
					placeholder="Tulis perintah atau lampirkan berkas (PDF, DOCX, XLSX, PPTX, CSV, TXT, MD, JSON, PNG/JPG/WEBP)..."
					class="w-full resize-none bg-transparent text-[13.5px] font-inter text-[#1F2421] placeholder:text-[#8A918C] focus:outline-hidden leading-relaxed"
				></textarea>

				<div class="flex flex-wrap items-center justify-between gap-2 pt-1">
					<div class="flex flex-wrap items-center gap-1.5">
						<button
							type="button"
							disabled={sending}
							onclick={() => fileInputEl?.click()}
							title="Lampirkan berkas aman (maks 10 MB)"
							aria-label="Lampirkan berkas aman"
							class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#E5E5DF] hover:border-[#1D5E37]/40 hover:bg-[#EEF5F0] text-[11.5px] font-inter text-[#1D5E37] font-medium transition-colors cursor-pointer disabled:opacity-50"
						>
							<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
							</svg>
							<span>Lampirkan</span>
						</button>
						{#each capabilityPills as pill}
							<button
								type="button"
								onclick={() => applyStarter(pill.starter)}
								class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#E5E5DF] hover:bg-[#F3F3EE] text-[11.5px] font-inter text-[#525A55] transition-colors cursor-pointer"
							>
								{#if pill.id === 'kb'}
									<svg class="w-3.5 h-3.5 text-[#6B726D]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
										<polyline points="14 2 14 8 20 8" />
									</svg>
								{:else if pill.id === 'persona'}
									<svg class="w-3.5 h-3.5 text-[#6B726D]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
									</svg>
								{:else if pill.id === 'moderasi'}
									<svg class="w-3.5 h-3.5 text-[#6B726D]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
									</svg>
								{:else}
									<svg class="w-3.5 h-3.5 text-[#6B726D]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<circle cx="12" cy="12" r="10" />
										<polyline points="12 6 12 12 16 14" />
									</svg>
								{/if}
								<span>{pill.label}</span>
							</button>
						{/each}
					</div>

					<button
						type="button"
						disabled={sending || (!draft.trim() && !attachment)}
						onclick={submitDraft}
						class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D5E37] hover:bg-[#164A2B] disabled:opacity-45 text-white text-xs sm:text-[13px] font-inter font-medium transition-colors cursor-pointer"
					>
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<line x1="22" y1="2" x2="11" y2="13" />
							<polygon points="22 2 15 22 11 13 2 9 22 2" />
						</svg>
						<span>{sending ? 'Mengirim...' : 'Kirim'}</span>
					</button>
				</div>
			</div>
		</div>
	</div>
</div>

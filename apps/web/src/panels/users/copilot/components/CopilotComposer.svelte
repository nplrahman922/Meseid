<script lang="ts">
	import type { CopilotUploadAttachment } from '../copilot.types';
	import {
		COPILOT_SAFE_FILE_ACCEPT,
		readFileToCopilotAttachment
	} from '../copilot-file-policy.helper';
	import CopilotAttachmentChip from './CopilotAttachmentChip.svelte';

	interface Props {
		disabled: boolean;
		onSend: (content: string, attachment?: CopilotUploadAttachment | null) => void;
	}

	let { disabled, onSend }: Props = $props();
	let draft = $state('');
	let attachment = $state<CopilotUploadAttachment | null>(null);
	let fileError = $state<string | null>(null);
	let fileInputEl = $state<HTMLInputElement | null>(null);

	function submit() {
		const clean = draft.trim();
		if ((!clean && !attachment) || disabled) return;
		const payloadAtt = attachment;
		draft = '';
		attachment = null;
		fileError = null;
		onSend(clean, payloadAtt);
	}

	function handleKeyDown(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			submit();
		}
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
</script>

<div class="px-3.5 pt-2.5 pb-3 bg-white border-t border-[#E5E5DF] space-y-1.5 shrink-0">
	{#if fileError}
		<div class="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-inter text-[#991B1B]">
			<span class="break-words">{fileError}</span>
			<button
				type="button"
				onclick={() => (fileError = null)}
				aria-label="Tutup peringatan lampiran"
				class="p-0.5 rounded hover:bg-[#FEE2E2] cursor-pointer shrink-0"
			>
				<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<line x1="18" y1="6" x2="6" y2="18" />
					<line x1="6" y1="6" x2="18" y2="18" />
				</svg>
			</button>
		</div>
	{/if}

	{#if attachment}
		<div class="flex items-center">
			<CopilotAttachmentChip
				{attachment}
				{disabled}
				onRemove={() => {
					attachment = null;
					fileError = null;
				}}
			/>
		</div>
	{/if}

	<input
		bind:this={fileInputEl}
		type="file"
		accept={COPILOT_SAFE_FILE_ACCEPT}
		onchange={handleFileChange}
		class="hidden"
		aria-label="Pilih berkas lampiran aman"
	/>

	<div class="flex items-end gap-2 rounded-2xl border border-[#D1D5DB] bg-[#FAF9F6] focus-within:border-[#1D5E37] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1D5E37]/15 px-2.5 py-2 transition-all">
		<button
			type="button"
			{disabled}
			onclick={() => fileInputEl?.click()}
			title="Lampirkan berkas aman (PDF, DOCX, XLSX, PPTX, CSV, TXT, MD, JSON, PNG/JPG/WEBP)"
			aria-label="Lampirkan berkas aman"
			class="w-8 h-8 rounded-full text-[#525A55] hover:text-[#1D5E37] hover:bg-[#EEF5F0] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 shrink-0"
		>
			<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
			</svg>
		</button>

		<textarea
			rows="2"
			bind:value={draft}
			onkeydown={handleKeyDown}
			{disabled}
			placeholder="Tulis perintah atau lampirkan berkas ke Mesi..."
			class="flex-1 resize-none border-0 bg-transparent text-xs font-inter text-[#1F2421] placeholder:text-[#8A918C] outline-none focus:outline-none focus:ring-0 max-h-28 leading-relaxed"
		></textarea>

		<button
			type="button"
			disabled={disabled || (!draft.trim() && !attachment)}
			onclick={submit}
			title="Kirim pesan"
			aria-label="Kirim pesan"
			class="w-9 h-9 rounded-full bg-[#1D5E37] hover:bg-[#164A2B] text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 shrink-0 shadow-xs"
		>
			<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<line x1="22" y1="2" x2="11" y2="13" />
				<polygon points="22 2 15 22 11 13 2 9 22 2" />
			</svg>
		</button>
	</div>

	<div class="flex items-center justify-between text-[10.5px] font-inter text-[#8A918C] px-1">
		<span>Terisolasi akun Anda (RLS aktif)</span>
		<span>Ctrl+J untuk buka/tutup</span>
	</div>
</div>

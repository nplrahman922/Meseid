<script lang="ts">
	import type { CopilotUploadAttachment } from '../copilot.types';
	import { formatAttachmentBytes } from '../copilot-file-policy.helper';

	interface Props {
		attachment: CopilotUploadAttachment;
		disabled?: boolean;
		onRemove: () => void;
	}

	let { attachment, disabled = false, onRemove }: Props = $props();

	let isImage = $derived(
		Boolean(
			attachment.mimeType?.startsWith('image/') ||
				/\.(png|jpe?g|webp)$/i.test(attachment.fileName)
		)
	);
</script>

<div class="inline-flex items-center gap-2 max-w-full rounded-xl border border-[#D1E0D3] bg-[#EEF5F0] px-2.5 py-1.5 text-[11.5px] font-inter text-[#1F2421]">
	{#if isImage}
		<svg class="w-3.5 h-3.5 text-[#1D5E37] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
			<circle cx="8.5" cy="8.5" r="1.5" />
			<polyline points="21 15 16 10 5 21" />
		</svg>
	{:else}
		<svg class="w-3.5 h-3.5 text-[#1D5E37] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
			<polyline points="14 2 14 8 20 8" />
			<line x1="16" y1="13" x2="8" y2="13" />
			<line x1="16" y1="17" x2="8" y2="17" />
		</svg>
	{/if}

	<span class="truncate max-w-[180px] sm:max-w-[260px] font-medium" title={attachment.fileName}>
		{attachment.fileName}
	</span>
	<span class="text-[10.5px] text-[#525A55] shrink-0">
		{formatAttachmentBytes(attachment.fileSize)}
	</span>

	<button
		type="button"
		{disabled}
		onclick={onRemove}
		title="Hapus lampiran"
		aria-label="Hapus lampiran"
		class="p-0.5 rounded-md text-[#525A55] hover:text-[#991B1B] hover:bg-white/70 transition-colors cursor-pointer disabled:opacity-40 shrink-0"
	>
		<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<line x1="18" y1="6" x2="6" y2="18" />
			<line x1="6" y1="6" x2="18" y2="18" />
		</svg>
	</button>
</div>

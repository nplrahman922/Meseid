<script lang="ts">
	import type { PresetSandboxTestResult } from '../provider-model-ai.types';

	interface Props {
		result: PresetSandboxTestResult;
		applyingFix?: boolean;
		onClose: () => void;
		onApplySuggestedMaxTokens?: (presetId: string, suggestedMaxTokens: number) => void;
	}

	let {
		result,
		applyingFix = false,
		onClose,
		onApplySuggestedMaxTokens
	}: Props = $props();
</script>

<div
	class="mx-5 rounded-xl border p-4 text-xs font-inter space-y-2.5 {result.ok
		? 'bg-[#F7FDF6] border-[#1B4332]/40'
		: 'bg-red-50/70 border-red-200'}"
>
	<div class="flex items-start justify-between gap-2">
		<div class="space-y-0.5">
			<div class="flex flex-wrap items-center gap-2">
				<span class="font-semibold {result.ok ? 'text-[#1B4332]' : 'text-red-700'}">
					{result.ok ? 'Uji Sandbox Berhasil:' : 'Uji Sandbox Ditolak Provider:'} {result.displayName}
				</span>
				<span class="px-2 py-0.5 rounded-full text-[10px] font-medium bg-white border border-[#E4E6E2] text-[#374151]">
					{result.providerCode} · {result.latencyMs} ms
				</span>
				{#if result.testedMaxTokens}
					<span class="px-2 py-0.5 rounded-full text-[10px] font-medium bg-white border border-[#E4E6E2] text-[#4B5563]">
						max_tokens={result.testedMaxTokens.toLocaleString('id-ID')}
					</span>
				{/if}
			</div>
			<div class="text-[11px] font-mono text-[#6B726D]">{result.modelId}</div>
		</div>
		<button type="button" onclick={onClose} title="Tutup" aria-label="Tutup hasil uji" class="p-1 rounded-lg text-[#6B726D] hover:bg-black/5 hover:text-[#1F2421] cursor-pointer">
			<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
		</button>
	</div>

	{#if result.ok}
		<p class="text-[#1F2421] bg-white rounded-lg border border-[#E4E6E2] px-3 py-2 whitespace-pre-wrap">
			{result.reply}
		</p>
	{:else if result.error}
		<p class="text-red-800 bg-white rounded-lg border border-red-200 px-3 py-2 font-mono text-[11px] break-all">
			{result.error}
		</p>
	{/if}

	<!-- Live Rate-Limit Headers from Provider -->
	{#if result.rateLimits}
		<div class="flex flex-wrap items-center gap-2 text-[11px]">
			<span class="font-medium text-[#374151]">Kuota Akun Live (Header API):</span>
			{#if result.rateLimits.limitTokens}
				<span class="px-2 py-0.5 rounded-md bg-white border border-[#D5E2D9] text-[#1B4332] font-medium">
					Limit Token/Menit: {Number(result.rateLimits.limitTokens).toLocaleString('id-ID')}
					{#if result.rateLimits.remainingTokens}
						(sisa {Number(result.rateLimits.remainingTokens).toLocaleString('id-ID')})
					{/if}
				</span>
			{/if}
			{#if result.rateLimits.limitRequests}
				<span class="px-2 py-0.5 rounded-md bg-white border border-[#E4E6E2] text-[#374151]">
					Limit Request: {Number(result.rateLimits.limitRequests).toLocaleString('id-ID')}
					{#if result.rateLimits.remainingRequests}
						(sisa {Number(result.rateLimits.remainingRequests).toLocaleString('id-ID')})
					{/if}
				</span>
			{/if}
		</div>
	{/if}

	{#if result.usage}
		<div class="text-[11px] text-[#4B5563]">
			Pemakaian Uji: <strong>{result.usage.prompt_tokens}</strong> in / <strong>{result.usage.completion_tokens}</strong> out (total {result.usage.total_tokens} token)
		</div>
	{/if}

	<!-- Actionable Advice + 1-Click Fix for HTTP 429 / Tight TPM -->
	{#if result.rateLimitHint}
		<div class="rounded-lg bg-amber-50 border border-amber-300 px-3 py-2.5 text-[11px] text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
			<div class="space-y-0.5">
				<div class="font-semibold text-amber-900">Rekomendasi Otomatis Batas Token:</div>
				<p class="leading-snug">{result.rateLimitHint.friendlyAdvice}</p>
			</div>
			{#if result.rateLimitHint.suggestedMaxTokens && result.presetId && onApplySuggestedMaxTokens}
				<button
					type="button"
					disabled={applyingFix}
					onclick={() =>
						onApplySuggestedMaxTokens(result.presetId!, result.rateLimitHint!.suggestedMaxTokens!)}
					class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#143326] text-white font-medium cursor-pointer disabled:opacity-50 shrink-0"
				>
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>
					<span>
						{applyingFix
							? 'Menyesuaikan...'
							: `Ubah ke ${result.rateLimitHint.suggestedMaxTokens.toLocaleString('id-ID')} tok & Uji Ulang`}
					</span>
				</button>
			{/if}
		</div>
	{/if}
</div>

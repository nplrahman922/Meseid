<script lang="ts">
	import type { CopilotMessageRecord } from '../copilot.types';
	import { renderCopilotMarkdown } from '../copilot-markdown.helper';
	import CopilotMascotAvatar, { type CopilotMascotMood } from './CopilotMascotAvatar.svelte';
	import CopilotProposalCard from './CopilotProposalCard.svelte';
	import CopilotWelcomeCard from './CopilotWelcomeCard.svelte';

	interface Props {
		businessName: string;
		messages: CopilotMessageRecord[];
		sending: boolean;
		loadingMood?: CopilotMascotMood;
		busyProposalId: string | null;
		onSelectPrompt: (text: string) => void;
		onApproveProposal: (id: string) => void;
		onRejectProposal: (id: string) => void;
		onRevertProposal: (id: string) => void;
	}

	let {
		businessName,
		messages = [],
		sending = false,
		loadingMood = 'thinking',
		busyProposalId = null,
		onSelectPrompt,
		onApproveProposal,
		onRejectProposal,
		onRevertProposal
	}: Props = $props();

	let containerEl: HTMLDivElement | undefined = $state();

	$effect(() => {
		const _len = messages.length;
		const _sending = sending;
		if (containerEl) {
			containerEl.scrollTop = containerEl.scrollHeight;
		}
	});
</script>

<div bind:this={containerEl} class="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4 bg-[#EEF5F0]">
	{#if messages.length === 0 && !sending}
		<CopilotWelcomeCard {businessName} disabled={sending} {onSelectPrompt} />
	{/if}

	{#each messages as msg (msg.id)}
		{#if msg.role === 'user'}
			<div class="flex justify-end">
				<div class="max-w-[85%] rounded-2xl rounded-br-sm bg-[#1D5E37] text-white px-3.5 py-2.5 text-xs font-inter leading-relaxed whitespace-pre-wrap break-words shadow-2xs">
					{msg.content}
				</div>
			</div>
		{:else if msg.role === 'assistant'}
			<div class="flex items-start gap-2.5">
				<div class="pt-0.5 shrink-0">
					<CopilotMascotAvatar mood="idle" size="xs" />
				</div>
				<div class="flex-1 min-w-0 space-y-2.5">
					{#if msg.toolSteps && msg.toolSteps.length > 0}
						<div class="rounded-xl bg-[#EEF5F0]/85 border border-[#D1E0D3] px-3 py-2 space-y-1">
							{#each msg.toolSteps as step}
								<div class="flex items-center gap-2 text-[11px] font-inter text-[#374151]">
									<svg class="w-3.5 h-3.5 shrink-0 {step.status === 'error' ? 'text-red-600' : 'text-[#1D5E37]'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										{#if step.status === 'error'}
											<circle cx="12" cy="12" r="10" />
											<line x1="15" y1="9" x2="9" y2="15" />
											<line x1="9" y1="9" x2="15" y2="15" />
										{:else}
											<polyline points="20 6 9 17 4 12" />
										{/if}
									</svg>
									<span class="truncate">{step.label}</span>
								</div>
							{/each}
						</div>
					{/if}

					{#if msg.content}
						<div class="rounded-2xl rounded-tl-sm bg-white border border-[#E5E5DF]/90 px-3.5 py-2.5 text-xs font-inter text-[#1F2937] shadow-2xs space-y-1.5 break-words">
							{@html renderCopilotMarkdown(msg.content)}
						</div>
					{/if}

					{#if msg.proposals && msg.proposals.length > 0}
						<div class="space-y-2">
							{#each msg.proposals as prop (prop.id)}
								<CopilotProposalCard
									proposal={prop}
									busy={busyProposalId === prop.id}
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

	{#if sending}
		<div class="flex items-center gap-2.5">
			<CopilotMascotAvatar mood={loadingMood === 'typing' ? 'typing' : 'thinking'} size="sm" />
			<div class="rounded-2xl rounded-tl-sm bg-white border border-[#D1E0D3] px-3.5 py-2.5 shadow-2xs space-y-0.5">
				<div class="text-xs font-inter font-semibold text-[#1D5E37]">
					{loadingMood === 'typing'
						? 'Mesi sedang menyusun balasan...'
						: 'Mesi sedang membaca konteks bisnis...'}
				</div>
				<div class="text-[11px] font-inter text-[#6B726D]">
					Memeriksa data akun Anda secara aman
				</div>
			</div>
		</div>
	{/if}
</div>

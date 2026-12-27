<script lang="ts">
	import CopilotMascotAvatar from './CopilotMascotAvatar.svelte';

	interface Props {
		isPro: boolean;
		onOpen: () => void;
	}

	let { isPro, onOpen }: Props = $props();
</script>

<button
	type="button"
	onclick={onOpen}
	title={isPro ? 'Buka Mesi · Asisten AI (Ctrl+J)' : 'Mesi · Asisten AI (Khusus Paket Pro)'}
	aria-label="Buka Mesi Asisten AI"
	class="fixed bottom-5 right-5 z-30 group inline-flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full bg-gradient-to-r from-[#1D5E37] to-[#1D5E37] hover:from-[#164A2B] hover:to-[#1D5E37] text-white shadow-lg shadow-[#1D5E37]/25 border border-[#4ADE80]/30 transition-all hover:-translate-y-0.5 cursor-pointer focus:outline-hidden"
>
	<CopilotMascotAvatar mood={isPro ? 'idle' : 'sleepy'} size="sm" ringTone="white" />
	<div class="flex flex-col items-start leading-tight">
		<span class="text-xs font-inter font-bold tracking-tight">Tanya Mesi</span>
		<span class="text-[10px] font-inter text-[#D1E0D3]">
			{isPro ? 'Asisten AI · Ctrl+J' : 'Khusus Paket Pro'}
		</span>
	</div>
	{#if !isPro}
		<span class="px-1.5 py-0.5 rounded-full bg-[#FFFBEB] text-[#B45309] text-[9.5px] font-inter font-bold">
			PRO
		</span>
	{/if}
</button>

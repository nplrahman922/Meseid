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
	class="fixed bottom-5 right-5 z-30 group inline-flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full bg-gradient-to-r from-[#0E6B2B] to-[#15803D] hover:from-[#0B5522] hover:to-[#0E6B2B] text-white shadow-lg shadow-[#0E6B2B]/25 border border-[#4ADE80]/30 transition-all hover:-translate-y-0.5 cursor-pointer focus:outline-hidden"
>
	<CopilotMascotAvatar mood={isPro ? 'idle' : 'sleepy'} size="sm" ringTone="white" />
	<div class="flex flex-col items-start leading-tight">
		<span class="text-xs font-inter font-bold tracking-tight">Tanya Mesi</span>
		<span class="text-[10px] font-inter text-[#DCFCE7]">
			{isPro ? 'Asisten AI · Ctrl+J' : 'Khusus Paket Pro'}
		</span>
	</div>
	{#if !isPro}
		<span class="px-1.5 py-0.5 rounded-full bg-[#FFFBEB] text-[#B45309] text-[9.5px] font-inter font-bold">
			PRO
		</span>
	{/if}
</button>

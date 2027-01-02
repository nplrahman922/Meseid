<script lang="ts">
	export type CopilotMascotMood = 'idle' | 'thinking' | 'happy' | 'typing' | 'sleepy';

	interface Props {
		mood?: CopilotMascotMood;
		size?: 'xs' | 'sm' | 'md' | 'lg';
		showStatusDot?: boolean;
		ringTone?: 'emerald' | 'white';
		alt?: string;
	}

	let {
		mood = 'idle',
		size = 'sm',
		showStatusDot = false,
		ringTone = 'emerald',
		alt = 'Mesi-Bot Asisten AI Meseid'
	}: Props = $props();

	const moodSources: Record<CopilotMascotMood, string> = {
		idle: '/img/copilot/mesi-idle.gif?v=3',
		thinking: '/img/copilot/mesi-thinking.gif?v=3',
		happy: '/img/copilot/mesi-happy.gif?v=3',
		typing: '/img/copilot/mesi-typing.gif?v=3',
		sleepy: '/img/copilot/mesi-sleepy.gif?v=3'
	};

	const sizeClasses: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
		xs: 'w-6 h-6 p-0.5',
		sm: 'w-9 h-9 p-0.5',
		md: 'w-12 h-12 p-1',
		lg: 'w-20 h-20 p-1.5'
	};

	const dotColorClasses: Record<CopilotMascotMood, string> = {
		idle: 'bg-[#4ADE80]',
		thinking: 'bg-[#FACC15]',
		typing: 'bg-[#4ADE80]',
		happy: 'bg-[#4ADE80]',
		sleepy: 'bg-[#9CA3AF]'
	};
</script>

<div class="relative inline-flex shrink-0">
	<div
		class="mesi-mascot-frame rounded-full bg-white overflow-hidden flex items-center justify-center shadow-xs {sizeClasses[
			size
		]} {ringTone === 'white'
			? 'ring-2 ring-white/50 border border-[#D1E0D3]'
			: 'border border-[#D1E0D3]'}"
	>
		<img
			src={moodSources[mood]}
			{alt}
			class="w-full h-full object-contain select-none"
			loading="eager"
			decoding="async"
		/>
	</div>

	{#if showStatusDot}
		<span
			class="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-[#1D5E37] {dotColorClasses[
				mood
			]}"
		></span>
	{/if}
</div>

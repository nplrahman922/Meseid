<script lang="ts">
	import type { ConnectionLogItem } from '../kanal.types';

	interface Props {
		logs?: ConnectionLogItem[];
	}

	let { logs = [] }: Props = $props();
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-4 shadow-xs">
	<!-- Card Title -->
	<h2 class="text-base sm:text-lg font-inter font-medium text-[#1F2421]">
		Catatan koneksi
	</h2>

	<!-- Logs List -->
	<div class="space-y-4">
		{#each logs as log (log.id)}
			<div class="space-y-1 text-xs sm:text-sm font-inter">
				<div class="font-bold text-[#1F2421]">
					<span>{log.timestamp}</span>
					<span class="mx-1">·</span>
					<span>{log.title}</span>
				</div>
				<div class="font-inter text-xs text-[#6B726D]">
					{log.description}
				</div>
			</div>
		{/each}
	</div>
</div>

<script lang="ts">
	import type { KnowledgeBaseTab } from '../knowledge-base.types';

	interface Props {
		activeSubTab?: KnowledgeBaseTab;
		entriesCount?: number;
		sheetsCount?: number;
		unansweredCount?: number;
		onSelectTab?: (tab: KnowledgeBaseTab) => void;
	}

	let {
		activeSubTab = 'entries',
		entriesCount = 4,
		sheetsCount = 0,
		unansweredCount = 2,
		onSelectTab
	}: Props = $props();

	function handleTab(tab: KnowledgeBaseTab) {
		if (onSelectTab) {
			onSelectTab(tab);
		}
	}
</script>

<div class="flex items-center gap-6 border-b border-[#E5E7EB] text-xs sm:text-sm font-intel overflow-x-auto">
	<!-- Tab 1: Entri Usaha -->
	<button
		type="button"
		onclick={() => handleTab('entries')}
		class="pb-2.5 whitespace-nowrap transition-colors cursor-pointer {activeSubTab === 'entries'
			? 'border-b-2 border-[#1ED10E] text-[#111111] font-semibold'
			: 'text-[#6B7280] hover:text-[#111111]'}"
	>
		Entri usaha ({entriesCount})
	</button>

	<!-- Tab 2: Live Spreadsheet -->
	<button
		type="button"
		onclick={() => handleTab('sheets')}
		class="pb-2.5 whitespace-nowrap inline-flex items-center gap-1.5 transition-colors cursor-pointer {activeSubTab === 'sheets'
			? 'border-b-2 border-[#1ED10E] text-[#111111] font-semibold'
			: 'text-[#6B7280] hover:text-[#111111]'}"
	>
		<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
			<line x1="3" y1="9" x2="21" y2="9" />
			<line x1="3" y1="15" x2="21" y2="15" />
			<line x1="9" y1="9" x2="9" y2="21" />
		</svg>
		<span>Live Spreadsheet ({sheetsCount})</span>
	</button>

	<!-- Tab 3: Pertanyaan Belum Terjawab -->
	<button
		type="button"
		onclick={() => handleTab('unanswered')}
		class="pb-2.5 whitespace-nowrap transition-colors cursor-pointer text-left {activeSubTab === 'unanswered'
			? 'border-b-2 border-[#1ED10E] text-[#111111] font-semibold'
			: 'text-[#6B7280] hover:text-[#111111]'}"
	>
		Pertanyaan belum terjawab ({unansweredCount})
	</button>
</div>

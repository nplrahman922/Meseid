<script lang="ts">
	import type { FactorTreeSubPersonaNode, KbInheritanceMode } from './sub-persona.types';

	export interface KbOptionItem {
		id: string;
		category: string;
		title: string;
		is_internal: boolean;
		visibility_scope?: 'root' | 'sub_persona_only';
	}

	export interface SheetOptionItem {
		id: string;
		category: string;
		title: string;
		is_internal: boolean;
		visibility_scope?: 'root' | 'sub_persona_only';
	}

	interface Props {
		node: FactorTreeSubPersonaNode;
		kbOptions: KbOptionItem[];
		sheetOptions: SheetOptionItem[];
		isSaving?: boolean;
		onChangeMode: (mode: KbInheritanceMode) => void;
		onSaveLinks: (kbIds: string[], sheetIds: string[]) => Promise<void> | void;
	}

	let {
		node,
		kbOptions = [],
		sheetOptions = [],
		isSaving = false,
		onChangeMode,
		onSaveLinks
	}: Props = $props();

	let selectedKbIds = $state<string[]>([]);
	let selectedSheetIds = $state<string[]>([]);
	let search = $state('');

	$effect(() => {
		selectedKbIds = [...(node.kb_ids || [])];
		selectedSheetIds = [...(node.sheet_source_ids || [])];
	});

	let eligibleKb = $derived(
		kbOptions.filter((k) => {
			if (node.parent_persona === 'admin' && k.is_internal) return false;
			if (!search.trim()) return true;
			const q = search.trim().toLowerCase();
			return k.title.toLowerCase().includes(q) || k.category.toLowerCase().includes(q);
		})
	);

	let eligibleSheets = $derived(
		sheetOptions.filter((s) => {
			if (node.parent_persona === 'admin' && s.is_internal) return false;
			if (!search.trim()) return true;
			const q = search.trim().toLowerCase();
			return s.title.toLowerCase().includes(q) || s.category.toLowerCase().includes(q);
		})
	);

	function toggleKb(id: string) {
		selectedKbIds = selectedKbIds.includes(id)
			? selectedKbIds.filter((x) => x !== id)
			: [...selectedKbIds, id];
	}

	function toggleSheet(id: string) {
		selectedSheetIds = selectedSheetIds.includes(id)
			? selectedSheetIds.filter((x) => x !== id)
			: [...selectedSheetIds, id];
	}
</script>

<div class="space-y-4 text-xs font-inter">
	<div class="space-y-1.5">
		<span class="block font-medium text-[#1F2421]">Mode Pewarisan Knowledge Base</span>
		<div class="grid grid-cols-2 gap-2">
			<button
				type="button"
				onclick={() => onChangeMode('inherit_plus_custom')}
				class="p-2.5 rounded-xl border text-left transition-colors cursor-pointer {node.kb_inheritance_mode === 'inherit_plus_custom'
					? 'border-[#1D5E37] bg-[#EEF5F0] text-[#1D5E37]'
					: 'border-[#E5E5DF] bg-white text-[#4B5563]'}"
			>
				<div class="font-semibold">Gabung Induk</div>
				<div class="text-[11px] opacity-80 mt-0.5">KB Induk + KB Khusus</div>
			</button>
			<button
				type="button"
				onclick={() => onChangeMode('custom_only')}
				class="p-2.5 rounded-xl border text-left transition-colors cursor-pointer {node.kb_inheritance_mode === 'custom_only'
					? 'border-amber-500 bg-amber-50 text-amber-900'
					: 'border-[#E5E5DF] bg-white text-[#4B5563]'}"
			>
				<div class="font-semibold">Mandiri</div>
				<div class="text-[11px] opacity-80 mt-0.5">Hanya KB Khusus cabang</div>
			</button>
		</div>
	</div>

	<input
		type="text"
		bind:value={search}
		placeholder="Cari entri KB atau Live Spreadsheet..."
		class="w-full px-3 py-2 bg-white border border-[#E5E5DF] rounded-xl text-xs text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#1D5E37]"
	/>

	<div class="space-y-2">
		<div class="flex items-center justify-between">
			<span class="font-medium text-[#1F2421]">Entri KB Teks ({selectedKbIds.length} terpilih)</span>
		</div>
		<div class="max-h-48 overflow-y-auto space-y-1.5 pr-1">
			{#if eligibleKb.length === 0}
				<div class="p-3 rounded-xl bg-[#FAF9F6] border border-dashed border-[#DCDCD5] text-[11px] text-[#6B726D]">
					Belum ada entri KB yang cocok. Anda bisa menambah entri khusus dari menu Knowledge Base.
				</div>
			{:else}
				{#each eligibleKb as item (item.id)}
					<label class="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-[#E5E5DF] hover:border-[#1D5E37]/50 cursor-pointer">
						<input
							type="checkbox"
							checked={selectedKbIds.includes(item.id)}
							onchange={() => toggleKb(item.id)}
							class="mt-0.5 h-3.5 w-3.5 rounded text-[#1D5E37] border-[#D1D5DB] focus:ring-[#1D5E37]"
						/>
						<div class="min-w-0 flex-1">
							<div class="font-medium text-[#1F2421] truncate">{item.title}</div>
							<div class="flex items-center gap-1.5 text-[10px] text-[#6B726D] mt-0.5">
								<span>{item.category}</span>
								{#if item.visibility_scope === 'sub_persona_only'}
									<span class="px-1.5 py-0.5 rounded bg-[#EEF5F0] text-[#1D5E37]">Khusus Cabang</span>
								{/if}
								{#if item.is_internal}
									<span class="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800">Internal</span>
								{/if}
							</div>
						</div>
					</label>
				{/each}
			{/if}
		</div>
	</div>

	{#if eligibleSheets.length > 0}
		<div class="space-y-2">
			<span class="block font-medium text-[#1F2421]">Live Spreadsheet ({selectedSheetIds.length} terpilih)</span>
			<div class="max-h-36 overflow-y-auto space-y-1.5 pr-1">
				{#each eligibleSheets as sh (sh.id)}
					<label class="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-[#E5E5DF] hover:border-[#1D5E37]/50 cursor-pointer">
						<input
							type="checkbox"
							checked={selectedSheetIds.includes(sh.id)}
							onchange={() => toggleSheet(sh.id)}
							class="mt-0.5 h-3.5 w-3.5 rounded text-[#1D5E37] border-[#D1D5DB] focus:ring-[#1D5E37]"
						/>
						<div class="min-w-0 flex-1">
							<div class="font-medium text-[#1F2421] truncate">{sh.title}</div>
							<div class="text-[10px] text-[#6B726D]">{sh.category}</div>
						</div>
					</label>
				{/each}
			</div>
		</div>
	{/if}

	<button
		type="button"
		disabled={isSaving}
		onclick={() => onSaveLinks(selectedKbIds, selectedSheetIds)}
		class="w-full py-2 px-3 rounded-xl bg-[#1D5E37] hover:bg-[#164A2B] disabled:opacity-50 text-white font-medium cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5"
	>
		<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
			<polyline points="17 21 17 13 7 13 7 21" />
			<polyline points="7 3 7 8 15 8" />
		</svg>
		<span>{isSaving ? 'Menyimpan...' : 'Simpan Tautan KB & Sheet'}</span>
	</button>
</div>

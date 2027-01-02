<script lang="ts">
	import FactorTreeLeafGroup from './FactorTreeLeafGroup.svelte';
	import FactorTreeSubPersonaNode from './FactorTreeSubPersonaNode.svelte';
	import type {
		FactorTreeRootBranch,
		ParentPersona,
		PersonaFactorTreeData
	} from './sub-persona.types';

	interface Props {
		tree: PersonaFactorTreeData;
		selectedSubId: string | null;
		searchQuery?: string;
		onSelectSub: (id: string, tab?: 'profil' | 'kb' | 'targets' | 'flags') => void;
		onOpenCreate: (parent: ParentPersona) => void;
	}

	let {
		tree,
		selectedSubId,
		searchQuery = '',
		onSelectSub,
		onOpenCreate
	}: Props = $props();

	let selectedParent = $derived.by<ParentPersona | null>(() => {
		if (!selectedSubId) return null;
		if (tree.roots.assistant.sub_personas.some((s) => s.id === selectedSubId)) return 'assistant';
		if (tree.roots.admin.sub_personas.some((s) => s.id === selectedSubId)) return 'admin';
		return null;
	});

	function filterBranch(branch: FactorTreeRootBranch): FactorTreeRootBranch {
		const q = searchQuery.trim().toLowerCase();
		if (!q) return branch;
		return {
			...branch,
			sub_personas: branch.sub_personas.filter(
				(s) =>
					s.name.toLowerCase().includes(q) ||
					(s.description || '').toLowerCase().includes(q) ||
					s.targets.some(
						(t) =>
							t.target_name.toLowerCase().includes(q) ||
							t.target_id.toLowerCase().includes(q)
					)
			),
			direct_targets: branch.direct_targets.filter(
				(t) =>
					t.target_name.toLowerCase().includes(q) || t.target_id.toLowerCase().includes(q)
			)
		};
	}

	let ownerBranch = $derived(filterBranch(tree.roots.assistant));
	let adminBranch = $derived(filterBranch(tree.roots.admin));
	let totalSubCount = $derived(
		tree.roots.assistant.sub_personas.length + tree.roots.admin.sub_personas.length
	);
</script>

<!-- Desktop Top-Down Factor Tree (md and up) -->
<div class="hidden md:block overflow-x-auto pb-2">
	<div class="min-w-[680px] flex flex-col items-center">
		<!-- Level 0: Business Root -->
		<div class="px-5 py-3 rounded-2xl bg-[#FAF9F6] border-2 border-[#1D5E37] text-center space-y-0.5 shadow-xs">
			<div class="text-[11px] font-semibold uppercase tracking-wide text-[#1D5E37]">
				Akar Bisnis
			</div>
			<div class="text-sm font-semibold text-[#1F2421]">{tree.business_name}</div>
			<div class="text-[11px] text-[#6B726D]">
				2 Induk Mutlak - {totalSubCount} Sub-Persona
			</div>
		</div>

		<!-- Root -> 2 Absolute Roots SVG Connector -->
		<svg class="w-full h-10" viewBox="0 0 800 40" preserveAspectRatio="none" aria-hidden="true">
			<line x1="400" y1="0" x2="400" y2="18" stroke="#1D5E37" stroke-width="2.5" />
			<line
				x1="200"
				y1="18"
				x2="400"
				y2="18"
				stroke={selectedParent === 'assistant' ? '#1D5E37' : '#CBD5E1'}
				stroke-width={selectedParent === 'assistant' ? '3' : '2'}
			/>
			<line
				x1="400"
				y1="18"
				x2="600"
				y2="18"
				stroke={selectedParent === 'admin' ? '#1D5E37' : '#CBD5E1'}
				stroke-width={selectedParent === 'admin' ? '3' : '2'}
			/>
			<line
				x1="200"
				y1="18"
				x2="200"
				y2="40"
				stroke={selectedParent === 'assistant' ? '#1D5E37' : '#CBD5E1'}
				stroke-width={selectedParent === 'assistant' ? '3' : '2'}
			/>
			<line
				x1="600"
				y1="18"
				x2="600"
				y2="40"
				stroke={selectedParent === 'admin' ? '#1D5E37' : '#CBD5E1'}
				stroke-width={selectedParent === 'admin' ? '3' : '2'}
			/>
		</svg>

		<!-- Level 1: 2 Absolute Roots -->
		<div class="w-full grid grid-cols-2 gap-6 items-start">
			{#each [ownerBranch, adminBranch] as branch (branch.parent_persona)}
				<div class="flex flex-col items-center">
					<div class="w-full p-3.5 rounded-2xl bg-[#FAF9F6] border transition-colors {selectedParent === branch.parent_persona ? 'border-[#1D5E37]' : 'border-[#E5E5DF]'} flex items-center justify-between gap-3">
						<div class="min-w-0">
							<div class="flex items-center gap-1.5 text-xs font-semibold text-[#1D5E37]">
								{#if branch.parent_persona === 'assistant'}
									<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
									</svg>
								{:else}
									<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
										<polyline points="9 22 9 12 15 12 15 22" />
									</svg>
								{/if}
								<span class="truncate">{branch.label}</span>
							</div>
							<div class="text-[11px] text-[#6B726D] mt-0.5">
								KB Induk: {branch.root_kb_count} teks, {branch.root_sheet_count} sheet - Langsung ikut induk: {branch.direct_targets.length}
							</div>
						</div>
						<button
							type="button"
							onclick={() => onOpenCreate(branch.parent_persona)}
							class="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#1D5E37] hover:bg-[#164A2B] text-white text-[11px] font-medium cursor-pointer transition-colors"
						>
							<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<line x1="12" y1="5" x2="12" y2="19" />
								<line x1="5" y1="12" x2="19" y2="12" />
							</svg>
							<span>Sub-Persona</span>
						</button>
					</div>

					{#if branch.sub_personas.length > 0}
						<div class="w-full px-8">
							<svg class="w-full h-5" viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden="true">
								<line
									x1="150"
									y1="0"
									x2="150"
									y2="18"
									stroke={selectedParent === branch.parent_persona ? '#1D5E37' : '#CBD5E1'}
									stroke-width="2"
								/>
								{#if branch.sub_personas.length > 1}
									<line
										x1="36"
										y1="18"
										x2="264"
										y2="18"
										stroke={selectedParent === branch.parent_persona ? '#1D5E37' : '#CBD5E1'}
										stroke-width="2"
									/>
								{/if}
							</svg>
						</div>

						<div class="w-full flex flex-wrap justify-center items-start gap-3">
							{#each branch.sub_personas as sub (sub.id)}
								<FactorTreeSubPersonaNode
									node={sub}
									selected={selectedSubId === sub.id}
									onSelect={onSelectSub}
								/>
							{/each}
						</div>
					{:else}
						<div class="mt-4 w-full p-4 rounded-xl border border-dashed border-[#DCDCD5] bg-[#FAF9F6] text-center space-y-1.5">
							<p class="text-xs font-medium text-[#1F2421]">Belum ada Sub-Persona di induk ini</p>
							<p class="text-[11px] text-[#6B726D]">
								Klik tombol + Sub-Persona untuk membuat cabang khusus (mis. Grup Admin, Komunitas, Reseller, atau Keluarga).
							</p>
						</div>
					{/if}

					{#if branch.direct_targets.length > 0}
						<div class="mt-4 w-full p-3 rounded-xl bg-[#FAF9F6] border border-[#E5E5DF] space-y-2">
							<div class="text-[11px] font-medium text-[#6B726D]">
								Langsung ikut Induk ({branch.direct_targets.length})
							</div>
							<FactorTreeLeafGroup targets={branch.direct_targets} maxVisible={3} />
						</div>
					{/if}
				</div>
			{/each}
		</div>
	</div>
</div>

<!-- Mobile Vertical Indented Tree (< md) -->
<div class="md:hidden space-y-4">
	{#each [ownerBranch, adminBranch] as branch (branch.parent_persona)}
		<div class="space-y-2">
			<div class="p-3 rounded-xl bg-[#FAF9F6] border border-[#D1E0D3] flex items-center justify-between gap-2">
				<div class="min-w-0">
					<div class="text-xs font-semibold text-[#1D5E37] truncate">{branch.label}</div>
					<div class="text-[11px] text-[#6B726D]">
						KB Induk: {branch.root_kb_count} - Langsung induk: {branch.direct_targets.length}
					</div>
				</div>
				<button
					type="button"
					onclick={() => onOpenCreate(branch.parent_persona)}
					class="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1D5E37] text-white text-[11px] font-medium cursor-pointer"
				>
					<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="12" y1="5" x2="12" y2="19" />
						<line x1="5" y1="12" x2="19" y2="12" />
					</svg>
					<span>Tambah</span>
				</button>
			</div>

			<div class="pl-4 ml-3 border-l-2 border-[#D1E0D3] space-y-2">
				{#each branch.sub_personas as sub (sub.id)}
					<FactorTreeSubPersonaNode
						node={sub}
						compact={true}
						selected={selectedSubId === sub.id}
						onSelect={onSelectSub}
					/>
				{/each}
				{#if branch.sub_personas.length === 0}
					<div class="p-2.5 rounded-xl border border-dashed border-[#DCDCD5] text-[11px] text-[#6B726D]">
						Belum ada sub-persona.
					</div>
				{/if}
			</div>
		</div>
	{/each}
</div>

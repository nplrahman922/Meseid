<script lang="ts">
	import { onMount } from 'svelte';
	import { subscribeDomains } from '../../../../lib/realtime/refresh-store';
	import FactorTreeCanvas from './FactorTreeCanvas.svelte';
	import SubPersonaCreateModal from './SubPersonaCreateModal.svelte';
	import SubPersonaEditorDrawer from './SubPersonaEditorDrawer.svelte';
	import type { KbOptionItem, SheetOptionItem } from './SubPersonaDrawerKbTab.svelte';
	import {
		assignTargetsToSubPersona,
		createSubPersona,
		deleteSubPersona,
		fetchPersonaFactorTree,
		syncSubPersonaKb,
		updateSubPersona
	} from './sub-persona-api.service';
	import type {
		CreateSubPersonaPayload,
		FactorTreeSubPersonaNode,
		FactorTreeTargetLeaf,
		ParentPersona,
		PersonaFactorTreeData,
		UpdateSubPersonaPayload
	} from './sub-persona.types';

	interface Props {
		onSimulateSubPersona?: (node: FactorTreeSubPersonaNode) => void;
	}

	let { onSimulateSubPersona }: Props = $props();

	let tree = $state<PersonaFactorTreeData | null>(null);
	let kbOptions = $state<KbOptionItem[]>([]);
	let sheetOptions = $state<SheetOptionItem[]>([]);
	let isLoading = $state(true);
	let isSaving = $state(false);
	let searchQuery = $state('');
	let selectedSubId = $state<string | null>(null);
	let drawerTab = $state<'profil' | 'kb' | 'targets' | 'flags'>('profil');
	let createModalOpen = $state(false);
	let createParent = $state<ParentPersona>('admin');
	let statusMessage = $state('');
	let errorMessage = $state('');

	let allTargets = $derived.by<FactorTreeTargetLeaf[]>(() => {
		if (!tree) return [];
		const list: FactorTreeTargetLeaf[] = [];
		for (const b of [tree.roots.assistant, tree.roots.admin]) {
			list.push(...b.direct_targets);
			for (const sp of b.sub_personas) list.push(...sp.targets);
		}
		return list;
	});

	let selectedNode = $derived.by<FactorTreeSubPersonaNode | null>(() => {
		if (!tree || !selectedSubId) return null;
		return (
			tree.roots.assistant.sub_personas.find((s) => s.id === selectedSubId) ||
			tree.roots.admin.sub_personas.find((s) => s.id === selectedSubId) ||
			null
		);
	});

	async function loadAll() {
		try {
			isLoading = true;
			errorMessage = '';
			const [treeData, kbRes, sheetRes] = await Promise.all([
				fetchPersonaFactorTree(),
				fetch('/api/owner/kb', { headers: { Accept: 'application/json' }, credentials: 'include' }),
				fetch('/api/owner/kb/sheets', { headers: { Accept: 'application/json' }, credentials: 'include' })
			]);
			tree = treeData;
			if (kbRes.ok) {
				const j = await kbRes.json();
				kbOptions = j?.data?.items || j?.items || [];
			}
			if (sheetRes.ok) {
				const j = await sheetRes.json();
				sheetOptions = j?.data?.items || j?.items || [];
			}
		} catch (err: any) {
			errorMessage = err?.message || 'Gagal memuat Peta Pohon Persona.';
		} finally {
			isLoading = false;
		}
	}

	function showFeedback(msg: string) {
		statusMessage = msg;
		errorMessage = '';
		setTimeout(() => {
			if (statusMessage === msg) statusMessage = '';
		}, 3500);
	}

	async function handleCreate(payload: CreateSubPersonaPayload) {
		try {
			isSaving = true;
			errorMessage = '';
			const created = await createSubPersona(payload);
			createModalOpen = false;
			await loadAll();
			selectedSubId = created.id;
			drawerTab = 'profil';
			showFeedback(`Sub-persona "${created.name}" berhasil ditambahkan.`);
		} catch (err: any) {
			errorMessage = err?.message || 'Gagal membuat sub-persona.';
		} finally {
			isSaving = false;
		}
	}

	async function handleUpdate(id: string, payload: UpdateSubPersonaPayload) {
		try {
			isSaving = true;
			errorMessage = '';
			await updateSubPersona(id, payload);
			await loadAll();
			showFeedback('Pengaturan sub-persona berhasil disimpan.');
		} catch (err: any) {
			errorMessage = err?.message || 'Gagal memperbarui sub-persona.';
		} finally {
			isSaving = false;
		}
	}

	async function handleSyncKb(id: string, kbIds: string[], sheetIds: string[]) {
		try {
			isSaving = true;
			errorMessage = '';
			await syncSubPersonaKb(id, { kb_ids: kbIds, sheet_source_ids: sheetIds });
			await loadAll();
			showFeedback('Tautan KB & Live Sheet berhasil diperbarui.');
		} catch (err: any) {
			errorMessage = err?.message || 'Gagal memperbarui tautan KB.';
		} finally {
			isSaving = false;
		}
	}

	async function handleSaveTargets(id: string, ruleIds: string[]) {
		try {
			isSaving = true;
			errorMessage = '';
			await assignTargetsToSubPersona(id, { access_rule_ids: ruleIds, mode: 'replace' });
			await loadAll();
			showFeedback('Anggota nomor & grup cabang berhasil diperbarui.');
		} catch (err: any) {
			errorMessage = err?.message || 'Gagal memperbarui anggota cabang.';
		} finally {
			isSaving = false;
		}
	}

	async function handleDelete(id: string) {
		try {
			isSaving = true;
			errorMessage = '';
			await deleteSubPersona(id);
			selectedSubId = null;
			await loadAll();
			showFeedback('Sub-persona dihapus. Kontak/grup otomatis kembali ke induknya.');
		} catch (err: any) {
			errorMessage = err?.message || 'Gagal menghapus sub-persona.';
		} finally {
			isSaving = false;
		}
	}

	onMount(() => {
		loadAll();
		return subscribeDomains(['persona', 'kb', 'kanal'], () => {
			loadAll();
		});
	});
</script>

<div class="space-y-4 font-inter">
	<!-- Toolbar + Legend -->
	<div class="bg-white rounded-2xl border border-[#E5E5DF] p-4 space-y-3 shadow-xs">
		<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
			<div class="relative flex-1 max-w-md">
				<input
					type="text"
					bind:value={searchQuery}
					placeholder="Cari cabang sub-persona, nama grup, atau nomor..."
					class="w-full pl-9 pr-3 py-2 bg-[#FAF9F6] border border-[#E5E5DF] rounded-xl text-xs text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#1D5E37]"
				/>
				<svg class="w-4 h-4 text-[#6B726D] absolute left-3 top-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<circle cx="11" cy="11" r="8" />
					<line x1="21" y1="21" x2="16.65" y2="16.65" />
				</svg>
			</div>

			<div class="flex flex-wrap items-center gap-2 text-[11px]">
				{#if tree}
					<span class="px-2.5 py-1 rounded-full bg-[#FAF9F6] border border-[#E5E5DF] text-[#4B5563]">
						Kuota ({tree.tier === 'pro' ? 'Pro' : 'Gratis'}): Owner {tree.quota.assistant_used}/{tree.quota.per_root_limit} - Toko {tree.quota.admin_used}/{tree.quota.per_root_limit}
					</span>
				{/if}
				<button
					type="button"
					onclick={loadAll}
					class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E5E5DF] hover:bg-[#FAF9F6] text-xs font-medium text-[#1F2421] cursor-pointer"
				>
					<svg class="w-3.5 h-3.5 {isLoading ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<polyline points="23 4 23 10 17 10" />
						<path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
					</svg>
					<span>Muat Ulang</span>
				</button>
			</div>
		</div>

		<div class="flex flex-wrap items-center gap-4 pt-2 border-t border-[#F3F3EE] text-[11px] text-[#6B726D]">
			<span class="inline-flex items-center gap-1.5">
				<svg class="w-6 h-3" viewBox="0 0 24 12" aria-hidden="true"><line x1="0" y1="6" x2="24" y2="6" stroke="#1D5E37" stroke-width="2.5" /></svg>
				<strong class="text-[#1F2421]">Garis Solid:</strong> Gabung KB Induk + KB Khusus
			</span>
			<span class="inline-flex items-center gap-1.5">
				<svg class="w-6 h-3" viewBox="0 0 24 12" aria-hidden="true"><line x1="0" y1="6" x2="24" y2="6" stroke="#B45309" stroke-width="2.5" stroke-dasharray="5 3" /></svg>
				<strong class="text-[#1F2421]">Garis Putus-Putus:</strong> Mandiri (Hanya KB Khusus)
			</span>
		</div>
	</div>

	{#if statusMessage}
		<div class="p-3 rounded-xl bg-[#EEF5F0] border border-[#D1E0D3] text-xs font-medium text-[#1D5E37]">
			{statusMessage}
		</div>
	{/if}
	{#if errorMessage && !createModalOpen}
		<div class="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
			{errorMessage}
		</div>
	{/if}

	{#if isLoading && !tree}
		<div class="bg-white rounded-2xl border border-[#E5E5DF] p-8 text-center text-xs text-[#6B726D]">
			Memuat visualisasi Pohon Faktor Persona...
		</div>
	{:else if tree}
		<div class="grid grid-cols-1 {selectedNode ? 'lg:grid-cols-12' : ''} gap-4 items-start">
			<div class="bg-white rounded-2xl border border-[#E5E5DF] p-4 sm:p-5 shadow-xs {selectedNode ? 'lg:col-span-8' : ''}">
				<FactorTreeCanvas
					{tree}
					{selectedSubId}
					{searchQuery}
					onSelectSub={(id, tab) => {
						selectedSubId = id;
						if (tab) drawerTab = tab;
					}}
					onOpenCreate={(parent) => {
						createParent = parent;
						errorMessage = '';
						createModalOpen = true;
					}}
				/>
			</div>

			{#if selectedNode}
				<div class="lg:col-span-4">
					<SubPersonaEditorDrawer
						node={selectedNode}
						activeTab={drawerTab}
						{kbOptions}
						{sheetOptions}
						{allTargets}
						{isSaving}
						onTabChange={(t) => (drawerTab = t)}
						onUpdate={handleUpdate}
						onSyncKb={handleSyncKb}
						onSaveTargets={handleSaveTargets}
						onDelete={handleDelete}
						onSimulate={(n) => onSimulateSubPersona?.(n)}
						onClose={() => (selectedSubId = null)}
					/>
				</div>
			{/if}
		</div>
	{/if}
</div>

<SubPersonaCreateModal
	isOpen={createModalOpen}
	parentPersona={createParent}
	{isSaving}
	{errorMessage}
	onCreate={handleCreate}
	onClose={() => (createModalOpen = false)}
/>

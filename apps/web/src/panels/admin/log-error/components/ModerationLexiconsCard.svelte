<script lang="ts">
	import type {
		ModerationCategory,
		ModerationLexiconItem,
		ModerationLexiconsResponse
	} from '../log-error.types';

	interface Props {
		data: ModerationLexiconsResponse | null;
		loading: boolean;
		categoryFilter: string;
		onCategoryChange: (category: string) => void;
		onAddTerm: (payload: {
			term: string;
			category: ModerationCategory;
			requires_ai_check: boolean;
			notes?: string;
		}) => Promise<void>;
		onToggleTerm: (id: string, nextActive: boolean) => Promise<void>;
		onDeleteTerm: (id: string) => Promise<void>;
	}

	let {
		data,
		loading,
		categoryFilter,
		onCategoryChange,
		onAddTerm,
		onToggleTerm,
		onDeleteTerm
	}: Props = $props();

	let searchTerm = $state('');
	let showAddForm = $state(false);
	let newTerm = $state('');
	let newCategory = $state<ModerationCategory>('profanity');
	let newRequiresAi = $state(false);
	let newNotes = $state('');
	let saving = $state(false);
	let busyId = $state<string | null>(null);

	let visibleLexicons = $derived.by(() => {
		const list = data?.lexicons || [];
		const q = searchTerm.trim().toLowerCase();
		if (!q) return list;
		return list.filter(
			(item) =>
				item.term.toLowerCase().includes(q) ||
				(item.notes || '').toLowerCase().includes(q)
		);
	});

	function categoryBadge(cat: ModerationCategory): string {
		if (cat === 'sara') return 'bg-red-100 text-red-800 border-red-200';
		if (cat === 'profanity') return 'bg-orange-100 text-orange-800 border-orange-200';
		return 'bg-purple-100 text-purple-800 border-purple-200';
	}

	async function handleAddSubmit(e: Event) {
		e.preventDefault();
		if (newTerm.trim().length < 2) return;
		saving = true;
		try {
			await onAddTerm({
				term: newTerm.trim(),
				category: newCategory,
				requires_ai_check: newRequiresAi,
				notes: newNotes.trim() || undefined
			});
			newTerm = '';
			newNotes = '';
			newRequiresAi = false;
			showAddForm = false;
		} finally {
			saving = false;
		}
	}

	async function handleToggle(item: ModerationLexiconItem) {
		busyId = item.id;
		try {
			await onToggleTerm(item.id, !item.is_active);
		} finally {
			busyId = null;
		}
	}

	async function handleDelete(item: ModerationLexiconItem) {
		busyId = item.id;
		try {
			await onDeleteTerm(item.id);
		} finally {
			busyId = null;
		}
	}
</script>

<section class="bg-white rounded-2xl border border-[#E4E6E2] shadow-2xs overflow-hidden font-inter">
	<div class="px-5 py-4 border-b border-[#F4F5F3] flex flex-wrap items-center justify-between gap-3">
		<div>
			<h2 class="text-sm font-inter font-semibold text-[#1F2421]">Kamus Moderasi Konten (Guardrail)</h2>
			<p class="text-xs text-[#6B726D] mt-0.5">
				Daftar kata/frasa filter SARA, kata kasar, dan spam yang dipakai Guardrail sebelum AI membalas.
			</p>
		</div>
		<div class="flex flex-wrap items-center gap-2">
			<select
				aria-label="Filter kategori moderasi"
				value={categoryFilter}
				onchange={(e) => onCategoryChange((e.target as HTMLSelectElement).value)}
				class="text-xs font-inter text-[#111827] px-3 py-1.5 rounded-xl border border-[#E4E6E2] bg-white focus:outline-none focus:border-[#1B4332]"
			>
				<option value="all">Semua Kategori</option>
				<option value="sara">SARA</option>
				<option value="profanity">Profanity / Kasar</option>
				<option value="spam">Spam</option>
			</select>
			<div class="relative w-44">
				<svg class="w-3.5 h-3.5 text-[#8A918C] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
				<input
					type="text"
					bind:value={searchTerm}
					placeholder="Filter kata..."
					class="w-full text-xs font-inter text-[#111827] placeholder:text-[#8A918C] pl-8 pr-2.5 py-1.5 rounded-xl border border-[#E4E6E2] bg-white focus:outline-none focus:border-[#1B4332]"
				/>
			</div>
			<button
				type="button"
				onclick={() => (showAddForm = !showAddForm)}
				class="inline-flex items-center gap-1.5 text-xs font-inter font-medium px-3 py-1.5 rounded-xl bg-[#1B4332] text-white hover:bg-[#0B5723] cursor-pointer"
			>
				{#if showAddForm}
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
					<span>Tutup Form</span>
				{:else}
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
					<span>Tambah Kata</span>
				{/if}
			</button>
		</div>
	</div>

	{#if showAddForm}
		<form
			onsubmit={handleAddSubmit}
			class="px-5 py-4 bg-[#F7F8F6] border-b border-[#E4E6E2] grid grid-cols-1 md:grid-cols-12 gap-3"
		>
			<div class="md:col-span-4">
				<label for="mod-term" class="block text-[11px] font-medium text-[#374151] mb-1">Kata / Frasa</label>
				<input
					id="mod-term"
					type="text"
					required
					minlength="2"
					bind:value={newTerm}
					placeholder="Contoh: judol, slot gacor"
					class="w-full text-xs font-inter text-[#111827] placeholder:text-[#8A918C] px-3 py-2 rounded-xl border border-[#D1D5DB] bg-white focus:outline-none focus:border-[#1B4332]"
				/>
			</div>
			<div class="md:col-span-3">
				<label for="mod-cat" class="block text-[11px] font-medium text-[#374151] mb-1">Kategori</label>
				<select
					id="mod-cat"
					bind:value={newCategory}
					class="w-full text-xs font-inter text-[#111827] px-3 py-2 rounded-xl border border-[#D1D5DB] bg-white focus:outline-none focus:border-[#1B4332]"
				>
					<option value="sara">SARA</option>
					<option value="profanity">Profanity</option>
					<option value="spam">Spam</option>
				</select>
			</div>
			<div class="md:col-span-3">
				<label for="mod-notes" class="block text-[11px] font-medium text-[#374151] mb-1">Catatan (Opsional)</label>
				<input
					id="mod-notes"
					type="text"
					bind:value={newNotes}
					placeholder="Alasan pemblokiran"
					class="w-full text-xs font-inter text-[#111827] placeholder:text-[#8A918C] px-3 py-2 rounded-xl border border-[#D1D5DB] bg-white focus:outline-none focus:border-[#1B4332]"
				/>
			</div>
			<div class="md:col-span-2 flex items-end">
				<button
					type="submit"
					disabled={saving}
					class="w-full inline-flex items-center justify-center gap-1.5 text-xs font-inter font-medium px-3 py-2 rounded-xl bg-[#1B4332] text-white hover:bg-[#0B5723] disabled:opacity-50 cursor-pointer"
				>
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
					<span>{saving ? 'Menyimpan...' : 'Simpan'}</span>
				</button>
			</div>
			<div class="md:col-span-12">
				<label class="inline-flex items-center gap-2 text-xs text-[#374151] cursor-pointer">
					<input type="checkbox" bind:checked={newRequiresAi} class="rounded border-[#D1D5DB]" />
					<span>Perlu verifikasi konteks AI sekunder (tidak langsung blokir mentah)</span>
				</label>
			</div>
		</form>
	{/if}

	<div class="overflow-x-auto max-h-[420px] overflow-y-auto">
		{#if loading && !data}
			<p class="text-xs text-[#6B726D] py-8 text-center">Memuat kamus moderasi...</p>
		{:else if visibleLexicons.length === 0}
			<p class="text-xs text-[#6B726D] py-8 text-center">
				Tidak ada kata moderasi yang cocok dengan filter ini.
			</p>
		{:else}
			<table class="w-full text-left border-collapse">
				<thead class="sticky top-0 z-10">
					<tr class="bg-[#F7F8F6] border-b border-[#E4E6E2] text-[11px] font-semibold text-[#6B726D] uppercase">
						<th class="px-4 py-2.5">Kata / Frasa</th>
						<th class="px-4 py-2.5">Kategori</th>
						<th class="px-4 py-2.5">Mode</th>
						<th class="px-4 py-2.5">Status</th>
						<th class="px-4 py-2.5 text-right">Aksi</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-[#F4F5F3] text-xs">
					{#each visibleLexicons as item (item.id)}
						<tr class="hover:bg-[#F7F8F6]">
							<td class="px-4 py-2.5">
								<span class="font-mono font-semibold text-[#111827]">{item.term}</span>
								{#if item.notes}
									<p class="text-[11px] text-[#6B726D]">{item.notes}</p>
								{/if}
							</td>
							<td class="px-4 py-2.5 whitespace-nowrap">
								<span class="px-2 py-0.5 text-[10px] font-bold uppercase rounded-full border {categoryBadge(item.category)}">
									{item.category}
								</span>
							</td>
							<td class="px-4 py-2.5 whitespace-nowrap text-[#4B5563]">
								{item.requires_ai_check ? 'Verifikasi AI' : 'Blokir Langsung'}
								<span class="text-[10px] text-[#8A918C] ml-1">({item.source})</span>
							</td>
							<td class="px-4 py-2.5 whitespace-nowrap">
								<button
									type="button"
									disabled={busyId === item.id}
									onclick={() => handleToggle(item)}
									class="px-2.5 py-0.5 text-[11px] font-semibold rounded-full border transition cursor-pointer {item.is_active ? 'bg-[#E9F9EA] text-[#1B4332] border-[#D5E2D9]' : 'bg-slate-100 text-slate-600 border-slate-200'}"
								>
									{item.is_active ? 'Aktif' : 'Non-aktif'}
								</button>
							</td>
							<td class="px-4 py-2.5 text-right whitespace-nowrap">
								<button
									type="button"
									disabled={busyId === item.id}
									onclick={() => handleDelete(item)}
									title="Hapus kata moderasi"
									aria-label={`Hapus ${item.term}`}
									class="p-1.5 rounded-lg text-red-600 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
								>
									<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></svg>
								</button>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
	</div>
</section>

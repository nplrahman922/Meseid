<script lang="ts">
	import { tick } from 'svelte';

	interface Props {
		value: string;
		multiline?: boolean;
		editTitle?: string;
		deleteTitle?: string;
		onUpdate: (nextValue: string) => void;
		onRemove: () => void;
	}

	let {
		value,
		multiline = false,
		editTitle = 'Ubah item',
		deleteTitle = 'Hapus item',
		onUpdate,
		onRemove
	}: Props = $props();

	let isEditing = $state(false);
	let draft = $state('');
	let fieldEl = $state<HTMLInputElement | HTMLTextAreaElement | null>(null);

	async function startEdit() {
		draft = value;
		isEditing = true;
		await tick();
		fieldEl?.focus();
	}

	function saveEdit() {
		const trimmed = draft.trim();
		if (trimmed && trimmed !== value) {
			onUpdate(trimmed);
		}
		isEditing = false;
	}

	function cancelEdit() {
		isEditing = false;
		draft = '';
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.preventDefault();
			cancelEdit();
		} else if (e.key === 'Enter' && (!multiline || !e.shiftKey)) {
			e.preventDefault();
			saveEdit();
		}
	}
</script>

{#if isEditing}
	<div class="flex items-center gap-2 w-full rounded-2xl border-2 border-[#5FD068] bg-white px-4 py-2 shadow-xs">
		{#if multiline}
			<textarea
				bind:this={fieldEl}
				bind:value={draft}
				rows={2}
				onkeydown={handleKeydown}
				class="flex-1 min-w-0 bg-transparent text-sm sm:text-base font-intel text-[#111111] border-0 outline-none focus:ring-0 resize-none leading-snug select-text"
				aria-label={editTitle}
			></textarea>
		{:else}
			<input
				type="text"
				bind:this={fieldEl}
				bind:value={draft}
				onkeydown={handleKeydown}
				class="flex-1 min-w-0 bg-transparent text-sm sm:text-base font-intel text-[#111111] border-0 outline-none focus:ring-0 select-text"
				aria-label={editTitle}
			/>
		{/if}
		<div class="flex items-center gap-1 shrink-0">
			<button
				type="button"
				onclick={saveEdit}
				class="p-1.5 rounded-lg bg-[#5FD068] text-white hover:bg-[#52c847] transition-colors cursor-pointer shrink-0"
				title="Simpan perubahan"
				aria-label="Simpan perubahan"
			>
				<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
					<polyline points="20 6 9 17 4 12" />
				</svg>
			</button>
			<button
				type="button"
				onclick={cancelEdit}
				class="p-1.5 rounded-lg bg-neutral-100 text-neutral-600 hover:bg-neutral-200 hover:text-neutral-900 transition-colors cursor-pointer shrink-0"
				title="Batal"
				aria-label="Batal"
			>
				<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
					<line x1="18" y1="6" x2="6" y2="18" />
					<line x1="6" y1="6" x2="18" y2="18" />
				</svg>
			</button>
		</div>
	</div>
{:else}
	<div class="flex items-center gap-2.5 w-full">
		<div class="px-5 py-2.5 rounded-2xl bg-[#5FD068] text-white text-sm sm:text-base font-intel shadow-xs inline-flex items-center min-w-0 max-w-full">
			<span class="break-words min-w-0 select-text">{value}</span>
		</div>

		<div class="flex items-center gap-1 shrink-0">
			<button
				type="button"
				onclick={startEdit}
				class="p-1.5 rounded-lg text-neutral-700 hover:text-black hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
				title={editTitle}
				aria-label={editTitle}
			>
				<svg class="w-4.5 h-4.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
					<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
				</svg>
			</button>
			<button
				type="button"
				onclick={onRemove}
				class="p-1.5 rounded-lg text-[#EF4444] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
				title={deleteTitle}
				aria-label={deleteTitle}
			>
				<svg class="w-4.5 h-4.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<polyline points="3 6 5 6 21 6" />
					<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
					<line x1="10" y1="11" x2="10" y2="17" />
					<line x1="14" y1="11" x2="14" y2="17" />
				</svg>
			</button>
		</div>
	</div>
{/if}

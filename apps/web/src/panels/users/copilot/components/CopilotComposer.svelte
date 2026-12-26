<script lang="ts">
	interface Props {
		disabled: boolean;
		onSend: (content: string) => void;
	}

	let { disabled, onSend }: Props = $props();
	let draft = $state('');

	function submit() {
		const clean = draft.trim();
		if (!clean || disabled) return;
		draft = '';
		onSend(clean);
	}

	function handleKeyDown(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			submit();
		}
	}
</script>

<div class="px-3.5 pt-2.5 pb-3 bg-white border-t border-[#E5E7EB] space-y-1.5 shrink-0">
	<div class="flex items-end gap-2 rounded-2xl border border-[#D1D5DB] bg-[#F8FAF9] focus-within:border-[#0E6B2B] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#0E6B2B]/15 px-3 py-2 transition-all">
		<textarea
			rows="2"
			bind:value={draft}
			onkeydown={handleKeyDown}
			{disabled}
			placeholder="Tulis perintah ke Mesi... (Enter kirim, Shift+Enter baris baru)"
			class="flex-1 resize-none border-0 bg-transparent text-xs font-inter text-[#111111] placeholder:text-[#9CA3AF] outline-none focus:outline-none focus:ring-0 max-h-28 leading-relaxed"
		></textarea>

		<button
			type="button"
			disabled={disabled || !draft.trim()}
			onclick={submit}
			title="Kirim pesan"
			aria-label="Kirim pesan"
			class="w-9 h-9 rounded-full bg-[#0E6B2B] hover:bg-[#0B5522] text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 shrink-0 shadow-xs"
		>
			<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<line x1="22" y1="2" x2="11" y2="13" />
				<polygon points="22 2 15 22 11 13 2 9 22 2" />
			</svg>
		</button>
	</div>

	<div class="flex items-center justify-between text-[10.5px] font-inter text-[#9CA3AF] px-1">
		<span>Terisolasi akun Anda (RLS aktif)</span>
		<span>Ctrl+J untuk buka/tutup</span>
	</div>
</div>

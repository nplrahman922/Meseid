<script lang="ts">
	import CopilotMascotAvatar from './CopilotMascotAvatar.svelte';

	interface Props {
		businessName: string;
		disabled?: boolean;
		onSelectPrompt: (text: string) => void;
	}

	let { businessName, disabled = false, onSelectPrompt }: Props = $props();

	const quickCards = [
		{
			id: 'kb',
			title: 'Knowledge Base',
			subtitle: 'Tambah info produk & FAQ',
			prompt: 'Bantu saya cek ringkasan Knowledge Base saat ini dan tambahkan info promo baru.'
		},
		{
			id: 'persona',
			title: 'Persona Bot',
			subtitle: 'Atur gaya bicara & sapaan',
			prompt: 'Lihat konfigurasi Persona Bot saya saat ini dan buat sapaannya lebih ramah.'
		},
		{
			id: 'hours',
			title: 'Jam Operasional',
			subtitle: 'Jadwal buka & tanggal libur',
			prompt: 'Cek jadwal jam operasional bisnis saya saat ini.'
		},
		{
			id: 'unanswered',
			title: 'Belum Terjawab',
			subtitle: 'Ubah pertanyaan jadi KB',
			prompt: 'Cek pertanyaan pelanggan yang belum terjawab dan buatkan draf Knowledge Base.'
		}
	] as const;
</script>

<div class="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-2xs space-y-4">
	<div class="flex flex-col items-center text-center gap-2.5">
		<CopilotMascotAvatar mood="idle" size="lg" />
		<div class="space-y-1">
			<h3 class="text-sm font-inter font-bold text-[#111111]">
				Halo, saya Mesi! Siap bantu {businessName}
			</h3>
			<p class="text-xs font-inter text-[#4B5563] leading-relaxed max-w-[300px]">
				Cukup ceritakan apa yang ingin diubah. Setiap perubahan ke database akan tampil dalam
				<strong class="font-semibold text-[#111111]">Kartu Pratinjau</strong> lebih dulu sebelum disimpan.
			</p>
		</div>
	</div>

	<div class="grid grid-cols-2 gap-2">
		{#each quickCards as card (card.id)}
			<button
				type="button"
				{disabled}
				onclick={() => onSelectPrompt(card.prompt)}
				class="group text-left p-2.5 rounded-xl bg-[#FAFAFA] hover:bg-[#F0FDF4] border border-[#E5E7EB] hover:border-[#BBF7D0] transition-all cursor-pointer disabled:opacity-50 space-y-1"
			>
				<div class="w-7 h-7 rounded-lg bg-white border border-[#E5E7EB] group-hover:border-[#BBF7D0] text-[#0E6B2B] flex items-center justify-center">
					{#if card.id === 'kb'}
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
							<path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
						</svg>
					{:else if card.id === 'persona'}
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
						</svg>
					{:else if card.id === 'hours'}
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<circle cx="12" cy="12" r="10" />
							<polyline points="12 6 12 12 16 14" />
						</svg>
					{:else}
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<circle cx="12" cy="12" r="10" />
							<path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
							<line x1="12" y1="17" x2="12.01" y2="17" />
						</svg>
					{/if}
				</div>
				<div class="text-xs font-inter font-semibold text-[#111111] group-hover:text-[#0E6B2B]">
					{card.title}
				</div>
				<div class="text-[11px] font-inter text-[#6B7280] leading-snug">
					{card.subtitle}
				</div>
			</button>
		{/each}
	</div>
</div>

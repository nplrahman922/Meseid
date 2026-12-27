<script lang="ts">
	interface Props {
		activeTab: string;
		disabled: boolean;
		visible?: boolean;
		onSelectPrompt: (text: string) => void;
	}

	let { activeTab, disabled, visible = true, onSelectPrompt }: Props = $props();

	let suggestions = $derived.by(() => {
		if (activeTab === 'knowledge-base') {
			return [
				'Cek pertanyaan belum terjawab dan buatkan draf KB',
				'Tambahkan info promo akhir pekan diskon 20% ke KB'
			];
		}
		if (activeTab === 'kanal') {
			return [
				'Lihat pengaturan moderasi kata kasar dan nomor diblokir',
				'Matikan sementara fitur blocking kata kasar'
			];
		}
		if (activeTab === 'persona-bot') {
			return [
				'Lihat daftar model AI bot yang tersedia untuk saya',
				'Ubah gaya bahasa bot jadi lebih santai pakai sapaan Kak'
			];
		}
		if (activeTab === 'jam-operasional') {
			return [
				'Tutup jam operasional setiap hari Minggu',
				'Cek jadwal jam operasional bisnis saya saat ini'
			];
		}
		return [
			'Cek pertanyaan pelanggan yang belum terjawab',
			'Ubah sapaan bot jadi lebih ramah'
		];
	});
</script>

{#if visible}
	<div class="px-3.5 pt-2 pb-1.5 bg-white border-t border-[#F3F3EE] flex flex-wrap gap-1.5 shrink-0">
		{#each suggestions as text}
			<button
				type="button"
				{disabled}
				onclick={() => onSelectPrompt(text)}
				class="px-2.5 py-1 rounded-full bg-[#FAF9F6] hover:bg-[#EEF5F0] border border-[#E5E5DF] hover:border-[#D1E0D3] text-[11px] font-inter font-medium text-[#374151] hover:text-[#1D5E37] transition-colors cursor-pointer disabled:opacity-50"
			>
				{text}
			</button>
		{/each}
	</div>
{/if}

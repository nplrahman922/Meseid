<script lang="ts">
	interface Props {
		titleInput: string;
		categoryInput: string;
		isInternal: boolean;
		syncTtlSeconds: number;
		aiInstructions: string;
		onChangeTitle: (val: string) => void;
		onChangeCategory: (val: string) => void;
		onChangeIsInternal: (val: boolean) => void;
		onChangeSyncTtl: (val: number) => void;
		onChangeAiInstructions: (val: string) => void;
	}

	let {
		titleInput,
		categoryInput,
		isInternal,
		syncTtlSeconds,
		aiInstructions,
		onChangeTitle,
		onChangeCategory,
		onChangeIsInternal,
		onChangeSyncTtl,
		onChangeAiInstructions
	}: Props = $props();
</script>

<div class="space-y-3.5 text-xs font-intel">
	<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
		<label class="block space-y-1">
			<span class="font-medium text-[#111111]">Judul Sumber</span>
			<input
				type="text"
				value={titleInput}
				oninput={(e) => onChangeTitle((e.currentTarget as HTMLInputElement).value)}
				placeholder="Contoh: Stok Produk, Jadwal Dokter, Ketersediaan Mentor"
				class="w-full px-3 py-2 border border-[#D1D5DB] rounded-xl text-xs"
			/>
		</label>
		<label class="block space-y-1">
			<span class="font-medium text-[#111111]">Kategori</span>
			<input
				type="text"
				value={categoryInput}
				oninput={(e) => onChangeCategory((e.currentTarget as HTMLInputElement).value)}
				placeholder="Data Langsung"
				class="w-full px-3 py-2 border border-[#D1D5DB] rounded-xl text-xs"
			/>
		</label>
	</div>

	<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
		<div class="space-y-1">
			<span class="font-medium text-[#111111] block">Visibilitas Data</span>
			<div class="flex gap-2">
				<button
					type="button"
					onclick={() => onChangeIsInternal(false)}
					class="flex-1 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer {!isInternal ? 'border-[#0E6B2B] bg-[#F0FDF4] text-[#0E6B2B]' : 'border-[#D1D5DB] bg-white text-[#4B5563]'}"
				>
					Publik (Pelanggan)
				</button>
				<button
					type="button"
					onclick={() => onChangeIsInternal(true)}
					class="flex-1 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer {isInternal ? 'border-amber-600 bg-amber-50 text-amber-800' : 'border-[#D1D5DB] bg-white text-[#4B5563]'}"
				>
					Internal (Owner)
				</button>
			</div>
		</div>

		<label class="block space-y-1">
			<span class="font-medium text-[#111111]">Pembaruan Otomatis (TTL)</span>
			<select
				value={syncTtlSeconds}
				onchange={(e) => onChangeSyncTtl(Number((e.currentTarget as HTMLSelectElement).value))}
				class="w-full px-3 py-2 bg-white border border-[#D1D5DB] rounded-xl text-xs"
			>
				<option value={60}>Setiap 1 menit (Paling cepat)</option>
				<option value={180}>Setiap 3 menit (Rekomendasi)</option>
				<option value={300}>Setiap 5 menit</option>
				<option value={900}>Setiap 15 menit</option>
				<option value={3600}>Setiap 1 jam</option>
			</select>
		</label>
	</div>

	<label class="block space-y-1">
		<span class="font-medium text-[#111111]">Aturan Interpretasi Data untuk AI (Opsional)</span>
		<textarea
			rows="3"
			value={aiInstructions}
			oninput={(e) => onChangeAiInstructions((e.currentTarget as HTMLTextAreaElement).value)}
			placeholder="Contoh: Jika stok 0 atau status FULL/ON_REQUEST, jangan menolak mentah; tawarkan alternatif yang tersedia atau pre-order terlebih dahulu."
			class="w-full px-3 py-2 border border-[#D1D5DB] rounded-xl text-xs resize-none"
		></textarea>
	</label>
</div>

<script lang="ts">
	import type { BusinessProfile } from '../pengaturan.types';
	import { getTimezoneCode } from '../../../../lib/dateTime';

	interface Props {
		initialData?: BusinessProfile;
		isSaving?: boolean;
		onSave?: (data: BusinessProfile) => Promise<void> | void;
	}

	const TIMEZONE_OPTIONS = [
		{ value: 'Asia/Jakarta', label: 'Asia/Jakarta — WIB (UTC+07:00)' },
		{ value: 'Asia/Makassar', label: 'Asia/Makassar — WITA (UTC+08:00)' },
		{ value: 'Asia/Jayapura', label: 'Asia/Jayapura — WIT (UTC+09:00)' },
		{ value: 'Asia/Singapore', label: 'Asia/Singapore — SGT (UTC+08:00)' },
		{ value: 'Asia/Kuala_Lumpur', label: 'Asia/Kuala_Lumpur — MYT (UTC+08:00)' },
		{ value: 'Asia/Tokyo', label: 'Asia/Tokyo — JST (UTC+09:00)' },
		{ value: 'Australia/Sydney', label: 'Australia/Sydney — AEST/AEDT' },
		{ value: 'Europe/London', label: 'Europe/London — GMT/BST' },
		{ value: 'America/New_York', label: 'America/New_York — EST/EDT' },
		{ value: 'UTC', label: 'UTC (Universal Coordinated Time)' }
	];

	const BUSINESS_TYPE_OPTIONS = [
		{ value: 'kuliner', label: 'Kuliner / F&B' },
		{ value: 'toko', label: 'Toko / Ritel' },
		{ value: 'jasa', label: 'Jasa / Layanan' },
		{ value: 'lainnya', label: 'Lainnya' }
	];

	let {
		initialData = {
			businessName: '',
			businessType: 'kuliner',
			customBusinessType: '',
			address: '',
			phone: '',
			timezone: 'Asia/Jakarta'
		},
		isSaving = false,
		onSave
	}: Props = $props();

	let businessName = $state('');
	let businessType = $state('kuliner');
	let customBusinessType = $state('');
	let address = $state('');
	let phone = $state('');
	let timezone = $state('Asia/Jakarta');
	let isSaved = $state(false);
	let detectedMsg = $state('');

	let hasCustomTimezone = $derived(
		Boolean(timezone && !TIMEZONE_OPTIONS.some((opt) => opt.value === timezone))
	);

	$effect(() => {
		businessName = initialData.businessName;
		businessType = ['kuliner', 'toko', 'jasa', 'lainnya'].includes(initialData.businessType)
			? initialData.businessType
			: 'lainnya';
		customBusinessType = initialData.customBusinessType || '';
		address = initialData.address;
		phone = initialData.phone || '';
		timezone = initialData.timezone || 'Asia/Jakarta';
	});

	function detectDeviceTimezone() {
		try {
			const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
			if (tz) {
				timezone = tz;
				detectedMsg = `Terdeteksi: ${tz} (${getTimezoneCode(tz)})`;
				setTimeout(() => {
					detectedMsg = '';
				}, 3500);
			}
		} catch {
			// ignore
		}
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		await onSave?.({
			businessName,
			businessType,
			customBusinessType: businessType === 'lainnya' ? customBusinessType : '',
			address,
			phone,
			timezone
		});
		isSaved = true;
		setTimeout(() => {
			isSaved = false;
		}, 3000);
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-5">
	<h2 class="text-base sm:text-lg font-semibold text-[#1F2421]">
		Profil usaha
	</h2>

	<form onsubmit={handleSubmit} class="space-y-4">
		<!-- Nama Usaha -->
		<div class="space-y-1.5">
			<label for="business-name" class="block text-xs font-semibold text-[#1F2421]">
				Nama usaha
			</label>
			<input
				id="business-name"
				type="text"
				bind:value={businessName}
				required
				class="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-[#D1D5DB] rounded-lg text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#16A34A] focus:border-[#16A34A]"
			/>
		</div>

		<!-- Jenis Usaha -->
		<div class="space-y-1.5">
			<label for="business-type" class="block text-xs font-semibold text-[#1F2421]">
				Jenis usaha
			</label>
			<select
				id="business-type"
				bind:value={businessType}
				class="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-[#D1D5DB] rounded-lg text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#16A34A] focus:border-[#16A34A]"
			>
				{#each BUSINESS_TYPE_OPTIONS as opt}
					<option value={opt.value}>{opt.label}</option>
				{/each}
			</select>
			{#if businessType === 'lainnya'}
				<input
					id="custom-business-type"
					type="text"
					bind:value={customBusinessType}
					placeholder="Sebutkan bidang usaha Anda (misal: SaaS / Konsultan)"
					class="w-full mt-2 px-3.5 py-2 text-xs sm:text-sm bg-white border border-[#D1D5DB] rounded-lg text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#16A34A] focus:border-[#16A34A]"
				/>
			{/if}
		</div>

		<!-- Deskripsi / Alamat & Telepon -->
		<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
			<div class="space-y-1.5">
				<label for="business-address" class="block text-xs font-semibold text-[#1F2421]">
					Deskripsi / Alamat usaha
				</label>
				<input
					id="business-address"
					type="text"
					bind:value={address}
					placeholder="Contoh: Jl. Merdeka No. 10, Jakarta"
					class="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-[#D1D5DB] rounded-lg text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#16A34A] focus:border-[#16A34A]"
				/>
			</div>
			<div class="space-y-1.5">
				<label for="business-phone" class="block text-xs font-semibold text-[#1F2421]">
					Telepon / WhatsApp Pemilik
				</label>
				<input
					id="business-phone"
					type="text"
					bind:value={phone}
					placeholder="Contoh: 6281234567890"
					class="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-[#D1D5DB] rounded-lg text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#16A34A] focus:border-[#16A34A]"
				/>
			</div>
		</div>

		<!-- Zona Waktu -->
		<div class="space-y-1.5">
			<div class="flex items-center justify-between gap-2">
				<label for="business-timezone" class="block text-xs font-semibold text-[#1F2421]">
					Zona waktu ({getTimezoneCode(timezone)})
				</label>
				<button
					type="button"
					onclick={detectDeviceTimezone}
					class="text-[11px] font-medium text-[#16A34A] hover:underline cursor-pointer"
				>
					Deteksi Otomatis Perangkat
				</button>
			</div>
			<select
				id="business-timezone"
				bind:value={timezone}
				class="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-[#D1D5DB] rounded-lg text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#16A34A] focus:border-[#16A34A]"
			>
				{#each TIMEZONE_OPTIONS as opt}
					<option value={opt.value}>{opt.label}</option>
				{/each}
				{#if hasCustomTimezone}
					<option value={timezone}>{timezone} ({getTimezoneCode(timezone)})</option>
				{/if}
			</select>
			{#if detectedMsg}
				<p class="text-[11px] text-[#1D5E37]">{detectedMsg}</p>
			{/if}
		</div>

		<!-- Action Button -->
		<div class="pt-2 flex items-center gap-3">
			<button
				type="submit"
				disabled={isSaving}
				class="px-5 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#22C55E] hover:bg-[#16A34A] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
			>
				{isSaving ? 'Menyimpan...' : 'Simpan usaha'}
			</button>
			{#if isSaved && !isSaving}
				<span class="text-xs font-medium text-[#16A34A]">✓ Tersimpan</span>
			{/if}
		</div>
	</form>
</div>

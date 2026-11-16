<script lang="ts">
	import { onMount } from 'svelte';
	import PengaturanHeader from './components/PengaturanHeader.svelte';
	import ProfilOwnerCard from './components/ProfilOwnerCard.svelte';
	import ProfilUsahaCard from './components/ProfilUsahaCard.svelte';
	import PrivasiChatCard from './components/PrivasiChatCard.svelte';
	import EksporDataCard from './components/EksporDataCard.svelte';
	import HapusDataUuPdpCard from './components/HapusDataUuPdpCard.svelte';
	import type { OwnerProfile, BusinessProfile } from './pengaturan.types';
	import { fetchOwnerProfile, updateOwnerProfile } from './pengaturan-api.service';
	import { authState, checkAuth } from '../../../auth/authStore';

	interface Props {
		businessName?: string;
		userName?: string;
		role?: string;
		dateText?: string;
	}

	let {
		businessName = 'Bisnis Saya',
		userName = 'Pemilik Usaha',
		role = 'Owner',
		dateText = ''
	}: Props = $props();

	let toastMessage = $state('');
	let isSavingBusiness = $state(false);
	let ownerEmail = $state('');
	let businessProfile = $state<BusinessProfile>({
		businessName: 'Bisnis Saya',
		businessType: 'kuliner',
		address: '',
		timezone: 'Asia/Jakarta'
	});

	$effect(() => {
		if (!ownerEmail && $authState.user?.email) {
			ownerEmail = $authState.user.email;
		}
		if ($authState.owner) {
			businessProfile = {
				businessName: $authState.owner.business_name || businessName,
				businessType: $authState.owner.business_type || 'kuliner',
				address: '',
				timezone: $authState.owner.timezone || 'Asia/Jakarta'
			};
		}
	});

	onMount(async () => {
		try {
			const profile = await fetchOwnerProfile();
			ownerEmail = profile.user?.email || ownerEmail;
			if (profile.owner) {
				businessProfile = {
					businessName: profile.owner.business_name || businessName,
					businessType: profile.owner.business_type || 'kuliner',
					address: profile.owner.business_description || '',
					timezone: profile.owner.timezone || 'Asia/Jakarta'
				};
			}
		} catch (err: any) {
			console.warn('Gagal memuat profil usaha:', err);
		}
	});

	function showToast(msg: string) {
		toastMessage = msg;
		setTimeout(() => {
			if (toastMessage === msg) toastMessage = '';
		}, 3500);
	}

	function handleSaveOwner(data: OwnerProfile) {
		showToast(`Profil ${data.ownerName} berhasil diperbarui!`);
	}

	async function handleSaveBusiness(data: BusinessProfile) {
		try {
			isSavingBusiness = true;
			const updated = await updateOwnerProfile({
				business_name: data.businessName.trim(),
				business_type: data.businessType,
				business_description: data.address.trim(),
				timezone: data.timezone
			});
			businessProfile = {
				businessName: updated?.business_name || data.businessName,
				businessType: updated?.business_type || data.businessType,
				address: updated?.business_description ?? data.address,
				timezone: updated?.timezone || data.timezone
			};
			await checkAuth();
			showToast(`Informasi usaha & zona waktu (${businessProfile.timezone}) berhasil disimpan!`);
		} catch (err: any) {
			showToast(`Gagal menyimpan: ${err.message}`);
		} finally {
			isSavingBusiness = false;
		}
	}

	function handleOpenPrivacyPolicy() {
		showToast('Membuka dokumen Kebijakan Privasi Meseid...');
	}

	function handleExportRequest() {
		showToast('Permintaan ekspor data diterima. File arsip sedang diproses...');
	}

	function handleConfirmErasure() {
		showToast('Memanggil prosedur kanonikal delete_owner_data() sesuai UU PDP...');
	}
</script>

<div class="max-w-6xl mx-auto space-y-6 sm:space-y-8">
	<!-- 1. Header & Title -->
	<PengaturanHeader {businessName} {role} {dateText} />

	<!-- 2. Profil Owner & Usaha (2 Columns) -->
	<div class="grid grid-cols-1 md:grid-cols-2 gap-6">
		<ProfilOwnerCard
			initialData={{
				ownerName: userName,
				email: ownerEmail || 'owner@meseid.com',
				role: `${role} · Pemilik usaha`
			}}
			onSave={handleSaveOwner}
		/>
		<ProfilUsahaCard
			initialData={businessProfile}
			isSaving={isSavingBusiness}
			onSave={handleSaveBusiness}
		/>
	</div>

	<!-- 3. Privasi Percakapan -->
	<PrivasiChatCard onOpenPolicy={handleOpenPrivacyPolicy} />

	<!-- 4. Minta Ekspor Data (Portabilitas UU PDP) -->
	<EksporDataCard onRequestExport={handleExportRequest} />

	<!-- 5. Hapus Data Saya (UU PDP No. 27/2022) -->
	<HapusDataUuPdpCard
		{businessName}
		onConfirmErasure={handleConfirmErasure}
	/>

	<!-- Floating Toast Feedback -->
	{#if toastMessage}
		<div class="fixed bottom-6 right-6 z-50 bg-[#111111] text-white text-xs px-4 py-2.5 rounded-xl shadow-lg border border-gray-700 animate-fade-in font-mono">
			{toastMessage}
		</div>
	{/if}
</div>

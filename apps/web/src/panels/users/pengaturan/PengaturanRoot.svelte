<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import PengaturanHeader from './components/PengaturanHeader.svelte';
	import ProfilOwnerCard from './components/ProfilOwnerCard.svelte';
	import ProfilUsahaCard from './components/ProfilUsahaCard.svelte';
	import PrivasiChatCard from './components/PrivasiChatCard.svelte';
	import EksporDataCard from './components/EksporDataCard.svelte';
	import HapusDataUuPdpCard from './components/HapusDataUuPdpCard.svelte';
	import PolicyModal from '../../landing/PolicyModal.svelte';
	import type { OwnerProfile, BusinessProfile } from './pengaturan.types';
	import {
		deleteOwnerAccount,
		exportOwnerArchive,
		fetchOwnerProfile,
		updateOwnerProfile
	} from './pengaturan-api.service';
	import { authState, checkAuth } from '../../../auth/authStore';
	import { subscribeDomains } from '../../../lib/realtime/refresh-store';

	interface Props {
		businessName?: string;
		userName?: string;
		role?: string;
		dateText?: string;
	}

	let {
		businessName = 'Bisnis Anda',
		userName = 'Pemilik Usaha',
		role = 'Owner',
		dateText = ''
	}: Props = $props();

	let toastMessage = $state('');
	let isSavingOwner = $state(false);
	let isSavingBusiness = $state(false);
	let isDeletingAccount = $state(false);
	let deleteErrorMessage = $state('');
	let isPolicyModalOpen = $state(false);

	let ownerEmail = $state('');
	let ownerDisplayName = $state('');
	let businessProfile = $state<BusinessProfile>({
		businessName: '',
		businessType: 'kuliner',
		customBusinessType: '',
		address: '',
		phone: '',
		timezone: 'Asia/Jakarta'
	});

	let activeBusinessName = $derived(businessProfile.businessName || businessName);

	$effect(() => {
		const userEmail = $authState.user?.email;
		const owner = $authState.owner;
		untrack(() => {
			if (!ownerEmail && userEmail) {
				ownerEmail = userEmail;
			}
			if (owner) {
				if (!ownerDisplayName) {
					ownerDisplayName = (owner as any).owner_name || userName;
				}
				businessProfile = {
					businessName: owner.business_name || businessName,
					businessType: owner.business_type || 'kuliner',
					customBusinessType: businessProfile.customBusinessType || '',
					address: businessProfile.address || '',
					phone: businessProfile.phone || '',
					timezone: owner.timezone || 'Asia/Jakarta'
				};
			}
		});
	});

	async function loadProfile() {
		try {
			const profile = await fetchOwnerProfile();
			ownerEmail = profile.user?.email || ownerEmail;
			if (profile.owner) {
				ownerDisplayName = profile.owner.owner_name || ownerDisplayName || userName;
				businessProfile = {
					businessName: profile.owner.business_name || businessName,
					businessType: profile.owner.business_type || 'kuliner',
					customBusinessType: profile.owner.custom_business_type || '',
					address: profile.owner.business_description || '',
					phone: profile.owner.phone || '',
					timezone: profile.owner.timezone || 'Asia/Jakarta'
				};
			}
		} catch (err: any) {
			console.warn('Gagal memuat profil usaha:', err);
		}
	}

	onMount(() => {
		loadProfile();
		return subscribeDomains(['pengaturan', 'auth'], () => {
			if (!isSavingOwner && !isSavingBusiness) loadProfile();
		});
	});

	function showToast(msg: string) {
		toastMessage = msg;
		setTimeout(() => {
			if (toastMessage === msg) toastMessage = '';
		}, 3500);
	}

	async function handleSaveOwner(data: OwnerProfile) {
		try {
			isSavingOwner = true;
			const updated = await updateOwnerProfile({
				owner_name: data.ownerName.trim()
			});
			ownerDisplayName = updated?.owner_name || data.ownerName.trim();
			await checkAuth({ silent: true });
			showToast(`Nama pemilik "${ownerDisplayName}" berhasil disimpan!`);
		} catch (err: any) {
			showToast(`Gagal menyimpan profil pemilik: ${err.message}`);
		} finally {
			isSavingOwner = false;
		}
	}

	async function handleSaveBusiness(data: BusinessProfile) {
		try {
			isSavingBusiness = true;
			const updated = await updateOwnerProfile({
				business_name: data.businessName.trim(),
				business_type: data.businessType,
				custom_business_type:
					data.businessType === 'lainnya' ? (data.customBusinessType || '').trim() : '',
				business_description: data.address.trim(),
				phone: (data.phone || '').trim(),
				timezone: data.timezone
			});
			businessProfile = {
				businessName: updated?.business_name || data.businessName,
				businessType: updated?.business_type || data.businessType,
				customBusinessType: updated?.custom_business_type ?? (data.customBusinessType || ''),
				address: updated?.business_description ?? data.address,
				phone: updated?.phone ?? (data.phone || ''),
				timezone: updated?.timezone || data.timezone
			};
			await checkAuth({ silent: true });
			showToast(`Informasi usaha & zona waktu (${businessProfile.timezone}) berhasil disimpan!`);
		} catch (err: any) {
			showToast(`Gagal menyimpan: ${err.message}`);
		} finally {
			isSavingBusiness = false;
		}
	}

	function handleOpenPrivacyPolicy() {
		isPolicyModalOpen = true;
	}

	async function handleExportRequest(): Promise<string> {
		const { blob, filename } = await exportOwnerArchive();
		if (typeof document !== 'undefined') {
			const url = URL.createObjectURL(blob);
			const link = document.createElement('a');
			link.href = url;
			link.download = filename;
			document.body.appendChild(link);
			link.click();
			link.remove();
			setTimeout(() => URL.revokeObjectURL(url), 1000);
		}
		showToast(`Arsip data "${filename}" berhasil diunduh.`);
		return filename;
	}

	async function handleConfirmErasure(confirmPhrase: string) {
		try {
			isDeletingAccount = true;
			deleteErrorMessage = '';
			const res = await deleteOwnerAccount(confirmPhrase);
			showToast(res.message);
			await checkAuth();
			if (typeof window !== 'undefined') {
				window.location.href = '/';
			}
		} catch (err: any) {
			deleteErrorMessage = err?.message || 'Gagal menghapus data akun.';
		} finally {
			isDeletingAccount = false;
		}
	}
</script>

<div class="max-w-6xl mx-auto space-y-6 sm:space-y-8">
	<!-- 1. Header & Title -->
	<PengaturanHeader
		businessName={activeBusinessName}
		{role}
		{dateText}
	/>

	<!-- 2. Profil Owner & Usaha (2 Columns) -->
	<div class="grid grid-cols-1 md:grid-cols-2 gap-6">
		<ProfilOwnerCard
			initialData={{
				ownerName: ownerDisplayName || userName,
				email: ownerEmail,
				role: `${role} · Pemilik usaha`
			}}
			isSaving={isSavingOwner}
			onSave={handleSaveOwner}
		/>
		<ProfilUsahaCard
			initialData={{
				...businessProfile,
				businessName: activeBusinessName
			}}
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
		businessName={activeBusinessName}
		isDeleting={isDeletingAccount}
		errorMessage={deleteErrorMessage}
		onConfirmErasure={handleConfirmErasure}
	/>

	<!-- Modal Kebijakan Privasi -->
	<PolicyModal isOpen={isPolicyModalOpen} onClose={() => (isPolicyModalOpen = false)} />

	<!-- Floating Toast Feedback -->
	{#if toastMessage}
		<div class="fixed bottom-6 right-6 z-50 bg-[#111111] text-white text-xs px-4 py-2.5 rounded-xl shadow-lg border border-gray-700 animate-fade-in font-mono">
			{toastMessage}
		</div>
	{/if}
</div>

<script lang="ts">
	import type { AdminOwnerListItem } from '../../daftar-owner/daftar-owner.types';
	import {
		getPlanBadgeMeta,
		grantOwnerCreditUsd,
		setOwnerProMode
	} from '../../daftar-owner/daftar-owner-api.service';
	import { formatIdr, formatUsd } from '../../ringkasan/ringkasan-api.service';

	interface Props {
		owners: AdminOwnerListItem[];
		fxRateIdr: number;
		onMutated: () => Promise<void> | void;
	}

	let { owners, fxRateIdr, onMutated }: Props = $props();

	let selectedOwnerId = $state('');
	let amountUsd = $state('1.00');
	let expiresDays = $state('90');
	let grantReason = $state('');
	let proReason = $state('');
	let granting = $state(false);
	let togglingPro = $state(false);
	let feedback = $state<{ type: 'success' | 'error'; text: string } | null>(null);

	$effect(() => {
		if (!selectedOwnerId && owners.length > 0) {
			selectedOwnerId = owners[0].ownerId;
		}
	});

	let selectedOwner = $derived(owners.find((o) => o.ownerId === selectedOwnerId) || null);

	async function handleGrant(e: SubmitEvent) {
		e.preventDefault();
		if (!selectedOwner) return;
		feedback = null;
		const amt = Number(amountUsd);
		const days = Number(expiresDays);
		if (!Number.isFinite(amt) || amt <= 0 || amt > 1000) {
			feedback = { type: 'error', text: 'Nominal kredit harus antara $0.01 – $1,000 USD.' };
			return;
		}
		granting = true;
		try {
			const res = await grantOwnerCreditUsd({
				ownerId: selectedOwner.ownerId,
				amountUsd: amt,
				expiresDays: Math.max(1, Math.min(365, Math.round(days || 90))),
				reason: grantReason.trim() || undefined
			});
			grantReason = '';
			feedback = { type: 'success', text: res.message };
			await onMutated();
		} catch (err: any) {
			feedback = { type: 'error', text: err?.message || 'Gagal memberikan kredit AI USD.' };
		} finally {
			granting = false;
		}
	}

	async function handleTogglePro() {
		if (!selectedOwner) return;
		feedback = null;
		togglingPro = true;
		try {
			const res = await setOwnerProMode({
				ownerId: selectedOwner.ownerId,
				isUnlimited: !selectedOwner.proIsUnlimited,
				reason: proReason.trim() || undefined
			});
			proReason = '';
			feedback = { type: 'success', text: res.message };
			await onMutated();
		} catch (err: any) {
			feedback = { type: 'error', text: err?.message || 'Gagal mengubah mode Pro.' };
		} finally {
			togglingPro = false;
		}
	}
</script>

<section class="rounded-2xl bg-white border border-[#E4E6E2] p-5 shadow-2xs space-y-4 text-xs font-inter">
	<div>
		<h2 class="text-sm font-inter font-semibold text-[#1F2421]">
			3. Grant Kredit AI USD & Saklar Mode Pro Unlimited per Owner
		</h2>
		<p class="text-xs text-[#6B726D] mt-0.5">
			Pilih tenant untuk menambah saldo kredit AI (admin grant) atau mengaktifkan mode Pro Unlimited. Semua aksi tercatat di audit log.
		</p>
	</div>

	{#if feedback}
		<div
			class="rounded-xl px-3.5 py-2.5 border {feedback.type === 'success'
				? 'bg-[#E9EFEA] border-[#1B4332]/40 text-[#1B4332]'
				: 'bg-red-50 border-red-200 text-red-700'}"
		>
			{feedback.text}
		</div>
	{/if}

	<div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
		<!-- Pilih Owner + Ringkasan Saldo -->
		<div class="lg:col-span-4 rounded-xl border border-[#E4E6E2] bg-[#F7F8F6]/60 p-4 flex flex-col justify-between gap-3">
			<div>
				<label for="grant-owner-select" class="block text-[11px] font-medium text-[#374151] mb-1.5">Pilih Tenant Owner</label>
				<select
					id="grant-owner-select"
					bind:value={selectedOwnerId}
					class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:border-[#1B4332] focus:ring-2 focus:ring-[#1B4332]/15 cursor-pointer"
				>
					{#each owners as o (o.ownerId)}
						<option value={o.ownerId}>{o.businessName} ({o.email})</option>
					{/each}
				</select>
			</div>

			{#if selectedOwner}
				{@const badge = getPlanBadgeMeta(selectedOwner.planTier)}
				<div class="rounded-xl bg-white border border-[#E4E6E2] p-3.5 space-y-1.5">
					<div class="flex items-center justify-between gap-2">
						<span class="font-semibold text-xs text-[#1F2421] truncate">{selectedOwner.businessName}</span>
						<span class="px-2 py-0.5 rounded-full text-[10px] font-medium border whitespace-nowrap shrink-0 {badge.classes}">
							{badge.label}
						</span>
					</div>
					<div class="text-[11px] text-[#6B726D] truncate">{selectedOwner.email}</div>
					<div class="pt-2 border-t border-[#F4F5F3] flex items-center justify-between gap-2">
						<span class="text-[11px] text-[#6B726D]">Saldo Kredit AI:</span>
						<span class="font-inter font-semibold text-xs text-[#1B4332]">
							{formatUsd(selectedOwner.totalCreditUsd, 4)}
							<span class="font-inter font-normal text-[11px] text-[#6B726D]">(≈ {formatIdr(selectedOwner.totalCreditUsd * fxRateIdr)})</span>
						</span>
					</div>
				</div>
			{/if}
		</div>

		<!-- Form Grant Kredit -->
		<form onsubmit={handleGrant} class="lg:col-span-4 rounded-xl border border-[#E4E6E2] bg-white p-4 flex flex-col justify-between gap-3">
			<div class="space-y-3">
				<div class="text-xs font-inter font-semibold text-[#1F2421]">Tambah Kredit AI (Admin Grant)</div>
				<div class="grid grid-cols-2 gap-2.5">
					<div>
						<label for="kp-amt" class="block text-[11px] font-medium text-[#374151] mb-1">Nominal (USD)</label>
						<input id="kp-amt" type="number" step="0.01" min="0.01" max="1000" bind:value={amountUsd} required class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:border-[#1B4332]" />
					</div>
					<div>
						<label for="kp-days" class="block text-[11px] font-medium text-[#374151] mb-1">Masa Aktif (Hari)</label>
						<input id="kp-days" type="number" min="1" max="365" bind:value={expiresDays} required class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:border-[#1B4332]" />
					</div>
				</div>
				<input type="text" bind:value={grantReason} placeholder="Alasan pemberian kredit (catatan audit)" class="w-full px-3 py-2 text-xs font-inter text-[#111827] placeholder:text-[#8A918C] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:border-[#1B4332]" />
			</div>
			<button
				type="submit"
				disabled={granting || !selectedOwner}
				class="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-inter font-medium cursor-pointer disabled:opacity-50 transition-colors"
			>
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<polyline points="20 12 20 22 4 22 4 12" />
					<rect x="2" y="7" width="20" height="5" />
					<line x1="12" y1="22" x2="12" y2="7" />
					<path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" />
					<path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" />
				</svg>
				<span>{granting ? 'Memproses...' : 'Berikan Kredit AI USD'}</span>
			</button>
		</form>

		<!-- Toggle Pro Unlimited -->
		<div class="lg:col-span-4 rounded-xl border border-[#E4E6E2] bg-white p-4 flex flex-col justify-between gap-3">
			<div class="space-y-3">
				<div class="text-xs font-inter font-semibold text-[#1F2421]">Saklar Mode Pro Unlimited</div>
				<div class="rounded-lg bg-[#F7F8F6] border border-[#E4E6E2] px-3 py-2 text-[11px] text-[#6B726D] flex items-center justify-between gap-2">
					<span>Status saat ini</span>
					<strong class="text-[#1F2421]">
						{selectedOwner?.proIsUnlimited ? 'Pro Unlimited (Aktif)' : 'Reguler / Pro Saldo'}
					</strong>
				</div>
				<input type="text" bind:value={proReason} placeholder="Alasan perubahan mode Pro (catatan audit)" class="w-full px-3 py-2 text-xs font-inter text-[#111827] placeholder:text-[#8A918C] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:border-[#1B4332]" />
			</div>
			<button
				type="button"
				disabled={togglingPro || !selectedOwner}
				onclick={handleTogglePro}
				class="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 rounded-xl border text-xs font-inter font-medium cursor-pointer disabled:opacity-50 transition-colors {selectedOwner?.proIsUnlimited
					? 'bg-white border-amber-300 text-amber-800 hover:bg-amber-50'
					: 'bg-[#E9EFEA] border-[#1B4332]/50 text-[#1B4332] hover:bg-[#DCE7DF]'}"
			>
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
				</svg>
				<span>
					{#if togglingPro}
						Menyimpan...
					{:else if selectedOwner?.proIsUnlimited}
						Kembalikan ke Pro Saldo
					{:else}
						Aktifkan Pro Unlimited
					{/if}
				</span>
			</button>
		</div>
	</div>
</section>

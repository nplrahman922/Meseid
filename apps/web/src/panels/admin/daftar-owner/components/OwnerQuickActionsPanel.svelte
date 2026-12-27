<script lang="ts">
	import { grantOwnerCreditUsd, setOwnerProMode } from '../daftar-owner-api.service';

	interface Props {
		ownerId: string;
		proIsUnlimited: boolean;
		onMutated: () => Promise<void> | void;
		onNavigateTab?: (tabId: string) => void;
	}

	let { ownerId, proIsUnlimited, onMutated, onNavigateTab }: Props = $props();

	let grantAmountUsd = $state('1.00');
	let grantExpiresDays = $state('90');
	let grantReason = $state('');
	let granting = $state(false);

	let proModeReason = $state('');
	let togglingPro = $state(false);

	let feedback = $state<{ type: 'success' | 'error'; text: string } | null>(null);

	$effect(() => {
		// Reset form notices whenever drawer switches to another owner
		ownerId;
		feedback = null;
	});

	async function handleGrantCredit(e: SubmitEvent) {
		e.preventDefault();
		feedback = null;
		const parsedAmount = Number(grantAmountUsd);
		const parsedDays = Number(grantExpiresDays);

		if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 1000) {
			feedback = { type: 'error', text: 'Nominal kredit USD harus antara $0.01 sampai $1,000.' };
			return;
		}
		if (!Number.isFinite(parsedDays) || parsedDays < 1 || parsedDays > 365) {
			feedback = { type: 'error', text: 'Masa berlaku lot kredit harus antara 1–365 hari.' };
			return;
		}

		granting = true;
		try {
			const res = await grantOwnerCreditUsd({
				ownerId,
				amountUsd: parsedAmount,
				expiresDays: Math.round(parsedDays),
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

	async function handleToggleProUnlimited() {
		feedback = null;
		const nextMode = !proIsUnlimited;
		togglingPro = true;
		try {
			const res = await setOwnerProMode({
				ownerId,
				isUnlimited: nextMode,
				reason: proModeReason.trim() || undefined
			});
			proModeReason = '';
			feedback = { type: 'success', text: res.message };
			await onMutated();
		} catch (err: any) {
			feedback = { type: 'error', text: err?.message || 'Gagal mengubah mode Pro Unlimited.' };
		} finally {
			togglingPro = false;
		}
	}
</script>

<section class="rounded-xl border border-[#D5E2D9] bg-[#F7FDF6] p-4 space-y-4">
	<div class="flex items-center justify-between gap-2">
		<div>
			<h3 class="text-xs font-semibold uppercase tracking-wider text-[#1B4332] font-inter">
				Aksi Cepat Billing & Paket
			</h3>
			<p class="text-[11px] text-[#4B5563] font-inter mt-0.5">
				Setiap perubahan tercatat otomatis di audit log Admin.
			</p>
		</div>
	</div>

	{#if feedback}
		<div
			class="rounded-lg px-3 py-2 text-xs font-inter border {feedback.type === 'success'
				? 'bg-[#E9EFEA] border-[#1B4332]/40 text-[#1B4332]'
				: 'bg-red-50 border-red-200 text-red-700'}"
		>
			{feedback.text}
		</div>
	{/if}

	<!-- Form 1: Grant Credit AI USD -->
	<form onsubmit={handleGrantCredit} class="rounded-xl bg-white border border-[#E4E6E2] p-3.5 space-y-2.5">
		<div class="text-xs font-medium text-[#1F2421] font-inter">Tambah Kredit AI (Admin Grant)</div>
		<div class="grid grid-cols-2 gap-2.5">
			<div>
				<label for="grant-usd" class="block text-[11px] text-[#6B726D] mb-1">Nominal (USD)</label>
				<input
					id="grant-usd"
					type="number"
					step="0.01"
					min="0.01"
					max="1000"
					bind:value={grantAmountUsd}
					required
					class="w-full px-2.5 py-1.5 text-xs font-inter text-[#111827] bg-white border border-[#E4E6E2] rounded-lg focus:outline-none focus:border-[#1B4332]"
				/>
			</div>
			<div>
				<label for="grant-days" class="block text-[11px] text-[#6B726D] mb-1">Masa Aktif (Hari)</label>
				<input
					id="grant-days"
					type="number"
					min="1"
					max="365"
					bind:value={grantExpiresDays}
					required
					class="w-full px-2.5 py-1.5 text-xs font-inter text-[#111827] bg-white border border-[#E4E6E2] rounded-lg focus:outline-none focus:border-[#1B4332]"
				/>
			</div>
		</div>
		<div>
			<label for="grant-reason" class="block text-[11px] text-[#6B726D] mb-1">Catatan Audit (Opsional)</label>
			<input
				id="grant-reason"
				type="text"
				bind:value={grantReason}
				placeholder="Misal: Kompensasi kendala atau bonus onboarding"
				class="w-full px-2.5 py-1.5 text-xs font-inter text-[#111827] placeholder:text-[#8A918C] bg-white border border-[#E4E6E2] rounded-lg focus:outline-none focus:border-[#1B4332]"
			/>
		</div>
		<button
			type="submit"
			disabled={granting}
			class="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-medium font-inter transition-colors cursor-pointer disabled:opacity-50"
		>
			<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 12 20 22 4 22 4 12" /><rect x="2" y="7" width="20" height="5" /><line x1="12" y1="22" x2="12" y2="7" /><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" /><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" /></svg>
			<span>{granting ? 'Memproses Grant Kredit...' : 'Berikan Kredit AI USD'}</span>
		</button>
	</form>

	<!-- Form 2: Toggle Pro Unlimited -->
	<div class="rounded-xl bg-white border border-[#E4E6E2] p-3.5 space-y-2.5">
		<div class="flex items-center justify-between gap-2">
			<div>
				<div class="text-xs font-medium text-[#1F2421] font-inter">Mode Pro Unlimited</div>
				<div class="text-[11px] text-[#6B726D]">
					Saat ini: <strong class="text-[#1F2421]">{proIsUnlimited ? 'Pro Unlimited (Aktif)' : 'Reguler / Saldo'}</strong>
				</div>
			</div>
			<span
				class="px-2 py-0.5 rounded-full text-[10px] font-medium border {proIsUnlimited
					? 'bg-[#E9EFEA] text-[#1B4332] border-[#1B4332]/40'
					: 'bg-[#F4F5F3] text-[#4B5563] border-[#E4E6E2]'}"
			>
				{proIsUnlimited ? 'UNLIMITED' : 'SALDO'}
			</span>
		</div>
		<input
			type="text"
			bind:value={proModeReason}
			placeholder="Alasan perubahan mode Pro (opsional)"
			class="w-full px-2.5 py-1.5 text-xs font-inter text-[#111827] placeholder:text-[#8A918C] bg-white border border-[#E4E6E2] rounded-lg focus:outline-none focus:border-[#1B4332]"
		/>
		<button
			type="button"
			disabled={togglingPro}
			onclick={handleToggleProUnlimited}
			class="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border text-xs font-medium font-inter transition-colors cursor-pointer disabled:opacity-50 {proIsUnlimited
				? 'bg-white border-amber-300 text-amber-800 hover:bg-amber-50'
				: 'bg-[#E9EFEA] border-[#1B4332]/50 text-[#1B4332] hover:bg-[#DCE7DF]'}"
		>
			<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
			<span>
				{#if togglingPro}
					Menyimpan Mode Pro...
				{:else if proIsUnlimited}
					Kembalikan ke Pro Saldo Reguler
				{:else}
					Aktifkan Pro Unlimited
				{/if}
			</span>
		</button>
	</div>

	{#if onNavigateTab}
		<div class="grid grid-cols-2 gap-2 pt-1">
			<button
				type="button"
				onclick={() => onNavigateTab('kuota-paket')}
				class="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-white border border-[#E4E6E2] text-[11px] font-inter font-medium text-[#374151] hover:bg-[#F7F8F6] cursor-pointer"
			>
				<span>Buka Kuota &amp; Paket</span>
				<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
			</button>
			<button
				type="button"
				onclick={() => onNavigateTab('penangguhan-akun')}
				class="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-white border border-red-200 text-[11px] font-inter font-medium text-red-700 hover:bg-red-50 cursor-pointer"
			>
				<span>Penangguhan Akun</span>
				<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
			</button>
		</div>
	{/if}
</section>

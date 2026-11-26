<script lang="ts">
	import type {
		AdminFxSnapshot,
		AdminPlanPriceItem,
		AdminTopupPackageItem
	} from '../kuota-paket.types';
	import { formatIdr } from '../../ringkasan/ringkasan-api.service';

	type EditingTarget =
		| { kind: 'plan'; item: AdminPlanPriceItem }
		| { kind: 'topup'; item: AdminTopupPackageItem };

	interface Props {
		target: EditingTarget | null;
		fx: AdminFxSnapshot | null;
		saving?: boolean;
		errorMessage?: string | null;
		onClose: () => void;
		onSavePlan: (
			id: string,
			body: { basePriceUsd: number; monthlyCreditUsd: number; manualPriceIdr: number | null; reason?: string }
		) => Promise<void> | void;
		onSaveTopup: (
			id: string,
			body: {
				displayName: string;
				basePriceUsd: number;
				creditUsdAmount: number;
				manualPriceIdr: number | null;
				durationDays: number;
				isActive: boolean;
				reason?: string;
			}
		) => Promise<void> | void;
		onResetAuto: (target: EditingTarget) => Promise<void> | void;
	}

	let {
		target,
		fx,
		saving = false,
		errorMessage = null,
		onClose,
		onSavePlan,
		onSaveTopup,
		onResetAuto
	}: Props = $props();

	let pricingMode = $state<'auto_fx' | 'manual'>('auto_fx');
	let displayName = $state('');
	let basePriceUsd = $state(5);
	let creditUsd = $state(2);
	let manualPriceIdr = $state(90000);
	let durationDays = $state(90);
	let isActive = $state(true);
	let reason = $state('');

	$effect(() => {
		if (!target) return;
		reason = '';
		if (target.kind === 'plan') {
			pricingMode = target.item.pricingMode;
			displayName = `${target.item.displayName} (${target.item.billingPeriod})`;
			basePriceUsd = target.item.basePriceUsd;
			creditUsd = target.item.monthlyCreditUsd;
			manualPriceIdr = target.item.manualPriceIdr ?? target.item.autoPriceIdr;
		} else {
			pricingMode = target.item.pricingMode;
			displayName = target.item.displayName;
			basePriceUsd = target.item.basePriceUsd;
			creditUsd = target.item.creditUsdAmount;
			manualPriceIdr = target.item.manualPriceIdr ?? target.item.autoPriceIdr;
			durationDays = target.item.durationDays;
			isActive = target.item.isActive;
		}
	});

	let previewAutoIdr = $derived(() => {
		const rate = fx?.appliedRateIdr || 16500;
		const step = fx?.roundingStepIdr || 500;
		const raw = Number(basePriceUsd || 0) * rate;
		return Math.ceil(raw / step) * step;
	});

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (!target) return;
		const manualVal = pricingMode === 'manual' ? Math.round(Number(manualPriceIdr)) : null;

		if (target.kind === 'plan') {
			await onSavePlan(target.item.id, {
				basePriceUsd: Number(basePriceUsd),
				monthlyCreditUsd: Number(creditUsd),
				manualPriceIdr: manualVal,
				reason: reason.trim() || undefined
			});
		} else {
			await onSaveTopup(target.item.id, {
				displayName: displayName.trim(),
				basePriceUsd: Number(basePriceUsd),
				creditUsdAmount: Number(creditUsd),
				manualPriceIdr: manualVal,
				durationDays: Number(durationDays),
				isActive,
				reason: reason.trim() || undefined
			});
		}
	}
</script>

{#if target}
	<div class="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Edit Harga Paket">
		<button type="button" aria-label="Tutup modal harga" onclick={onClose} class="fixed inset-0 bg-black/35 backdrop-blur-[1px] cursor-pointer"></button>

		<div class="relative z-10 w-full max-w-lg bg-white rounded-2xl border border-[#E5E7EB] shadow-2xl overflow-hidden">
			<div class="px-5 py-4 border-b border-[#E5E7EB] bg-[#FAFAFA] flex items-center justify-between">
				<h2 class="text-sm font-intel font-semibold text-[#111111]">
					Edit Harga: {target.kind === 'plan' ? `${target.item.displayName} (${target.item.billingPeriod})` : target.item.displayName}
				</h2>
				<button type="button" onclick={onClose} aria-label="Tutup modal" class="p-1 rounded-lg text-[#6B7280] hover:text-[#111111] hover:bg-gray-100 cursor-pointer">
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</button>
			</div>

			<form onsubmit={handleSubmit} class="p-5 space-y-4 text-xs font-inter">
				{#if errorMessage}
					<div class="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-red-700">
						{errorMessage}
					</div>
				{/if}

				<!-- Mode Harga Switch -->
				<div class="space-y-1.5">
					<div class="text-[11px] font-medium text-[#374151]">Mode Penentuan Harga Rupiah (Owner & Midtrans)</div>
					<div class="grid grid-cols-2 gap-2">
						<button
							type="button"
							onclick={() => (pricingMode = 'auto_fx')}
							class="p-3 rounded-xl border text-left cursor-pointer transition-colors {pricingMode === 'auto_fx'
								? 'bg-[#E8F9E6] border-[#1ED10E]/60 text-[#0E6B2B]'
								: 'bg-white border-[#E5E7EB] text-[#4B5563]'}"
						>
							<div class="font-semibold">Otomatis (FX Oracle)</div>
							<div class="text-[10px] opacity-80 mt-0.5">
								Hitung otomatis: {formatIdr(previewAutoIdr())}
							</div>
						</button>
						<button
							type="button"
							onclick={() => (pricingMode = 'manual')}
							class="p-3 rounded-xl border text-left cursor-pointer transition-colors {pricingMode === 'manual'
								? 'bg-amber-50 border-amber-400 text-amber-950'
								: 'bg-white border-[#E5E7EB] text-[#4B5563]'}"
						>
							<div class="font-semibold">Manual (IDR Tetap)</div>
							<div class="text-[10px] opacity-80 mt-0.5">
								Override harga Rupiah tetap (promo/bundling)
							</div>
						</button>
					</div>
				</div>

				{#if target.kind === 'topup'}
					<div>
						<label for="pkg-name" class="block text-[11px] font-medium text-[#374151] mb-1">Nama Tampilan Paket</label>
						<input id="pkg-name" type="text" bind:value={displayName} required class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:border-[#0E6B2B]" />
					</div>
				{/if}

				<div class="grid grid-cols-2 gap-3">
					<div>
						<label for="price-usd" class="block text-[11px] font-medium text-[#374151] mb-1">Harga Dasar (USD)</label>
						<input id="price-usd" type="number" step="0.01" min="0.5" max="10000" bind:value={basePriceUsd} required class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:border-[#0E6B2B]" />
					</div>
					<div>
						<label for="credit-usd" class="block text-[11px] font-medium text-[#374151] mb-1">
							{target.kind === 'plan' ? 'Kredit AI Bulanan (USD)' : 'Kredit AI Diterima (USD)'}
						</label>
						<input id="credit-usd" type="number" step="0.01" min="0" max="10000" bind:value={creditUsd} required class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:border-[#0E6B2B]" />
					</div>
				</div>

				{#if pricingMode === 'manual'}
					<div class="rounded-xl bg-amber-50/70 border border-amber-200 p-3 space-y-1.5">
						<label for="manual-idr" class="block text-[11px] font-medium text-amber-950">
							Harga Manual Rupiah (IDR) *
						</label>
						<input
							id="manual-idr"
							type="number"
							step="500"
							min="1000"
							bind:value={manualPriceIdr}
							required
							class="w-full px-3 py-2 text-xs font-inter bg-white border border-amber-300 rounded-xl font-semibold text-[#111111] focus:outline-none focus:border-amber-500"
						/>
						<p class="text-[10px] text-amber-800">
							Pembanding harga otomatis FX Oracle saat ini: <strong>{formatIdr(previewAutoIdr())}</strong>.
						</p>
					</div>
				{/if}

				{#if target.kind === 'topup'}
					<div class="grid grid-cols-2 gap-3 items-center">
						<div>
							<label for="pkg-days" class="block text-[11px] font-medium text-[#374151] mb-1">Masa Aktif Lot (Hari)</label>
							<input id="pkg-days" type="number" min="7" max="730" bind:value={durationDays} class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:border-[#0E6B2B]" />
						</div>
						<label class="inline-flex items-center gap-2 pt-4 cursor-pointer">
							<input type="checkbox" bind:checked={isActive} />
							<span class="font-medium text-[#111111]">Paket aktif dijual</span>
						</label>
					</div>
				{/if}

				<div>
					<label for="price-reason" class="block text-[11px] font-medium text-[#374151] mb-1">Catatan Audit (Opsional)</label>
					<input id="price-reason" type="text" bind:value={reason} placeholder="Misal: Promo akhir tahun atau penyesuaian tarif" class="w-full px-3 py-2 text-xs font-inter text-[#111827] placeholder:text-[#9CA3AF] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:border-[#0E6B2B]" />
				</div>

				<div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E5E7EB]">
					<button
						type="button"
						disabled={saving}
						onclick={() => target && onResetAuto(target)}
						class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#E8F9E6] text-[#0E6B2B] border border-[#C6F0C2] font-medium hover:bg-[#D5F5D1] cursor-pointer disabled:opacity-50"
					>
						<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<polyline points="1 4 1 10 7 10" />
							<path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
						</svg>
						<span>Reset ke Otomatis</span>
					</button>

					<div class="flex items-center gap-2">
						<button type="button" onclick={onClose} class="px-3.5 py-2 rounded-xl border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB] cursor-pointer">
							Batal
						</button>
						<button type="submit" disabled={saving} class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E6B2B] hover:bg-[#0B5522] text-white font-medium cursor-pointer disabled:opacity-50">
							<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<polyline points="20 6 9 17 4 12" />
							</svg>
							<span>{saving ? 'Menyimpan...' : 'Simpan Harga'}</span>
						</button>
					</div>
				</div>
			</form>
		</div>
	</div>
{/if}

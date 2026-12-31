<script lang="ts">
	import { authState } from '../../../../auth/authStore';
	import type { AccessRuleItem } from '../kanal.types';
	import {
		GROUP_WELCOME_PRESETS,
		WELCOME_TEMPLATE_VARIABLES,
		renderWelcomePreview,
		saveGroupWelcomeConfig
	} from '../group-welcome.service';

	interface Props {
		rule: AccessRuleItem | null;
		onClose: () => void;
		onSaved: (updated: AccessRuleItem) => void;
	}

	let { rule, onClose, onSaved }: Props = $props();

	let welcomeEnabled = $state(false);
	let welcomeTemplate = $state('');
	let mentionMember = $state(true);
	let delaySeconds = $state(3);
	let aiEnhance = $state(false);
	let isSaving = $state(false);
	let errorMessage = $state<string | null>(null);

	let isPro = $derived(
		$authState.subscription?.plan_name?.toLowerCase() === 'pro' &&
			$authState.subscription?.status === 'active' &&
			(!$authState.subscription?.current_period_end ||
				new Date($authState.subscription.current_period_end).getTime() > Date.now())
	);

	let businessName = $derived($authState.owner?.business_name || 'Bisnis Anda');

	$effect(() => {
		if (!rule) return;
		welcomeEnabled = Boolean(rule.welcome_enabled);
		welcomeTemplate = rule.welcome_template || '';
		mentionMember = rule.welcome_mention_member !== false;
		delaySeconds = typeof rule.welcome_delay_seconds === 'number' ? rule.welcome_delay_seconds : 3;
		aiEnhance = Boolean(rule.welcome_ai_enhance) && isPro;
		errorMessage = null;
	});

	let livePreview = $derived(
		rule
			? renderWelcomePreview({
					template: welcomeTemplate,
					mentionMember,
					groupName: rule.target_name,
					businessName,
					channel: rule.channel
				})
			: ''
	);

	function insertVariable(token: string) {
		const sep = welcomeTemplate.length > 0 && !welcomeTemplate.endsWith(' ') && !welcomeTemplate.endsWith('\n') ? ' ' : '';
		welcomeTemplate = `${welcomeTemplate}${sep}${token}`.slice(0, 1500);
	}

	function applyPreset(template: string) {
		welcomeTemplate = template;
		welcomeEnabled = true;
	}

	async function handleSave() {
		if (!rule || isSaving) return;
		isSaving = true;
		errorMessage = null;

		const res = await saveGroupWelcomeConfig(rule.id, {
			welcome_enabled: welcomeEnabled,
			welcome_template: welcomeTemplate.trim() || null,
			welcome_mention_member: mentionMember,
			welcome_delay_seconds: Math.max(0, Math.min(30, Math.round(Number(delaySeconds) || 0))),
			welcome_ai_enhance: isPro ? aiEnhance : false
		});

		isSaving = false;
		if (!res.success || !res.rule) {
			errorMessage = res.message;
			return;
		}
		onSaved(res.rule);
		onClose();
	}

	function handleKeydown(e: KeyboardEvent) {
		if (rule && e.key === 'Escape') onClose();
	}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if rule}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1F2421]/45 backdrop-blur-xs font-inter"
		role="dialog"
		aria-modal="true"
		aria-labelledby="group-welcome-modal-title"
	>
		<button
			type="button"
			class="fixed inset-0 w-full h-full bg-transparent border-0 cursor-default"
			onclick={onClose}
			aria-label="Tutup modal sapaan grup"
		></button>

		<div class="relative z-10 w-full max-w-2xl max-h-[90vh] bg-white rounded-2xl border border-[#E5E5DF] shadow-2xl flex flex-col overflow-hidden">
			<!-- Header -->
			<div class="px-5 py-4 border-b border-[#E5E5DF] bg-[#FAF9F6] flex items-center justify-between gap-3">
				<div class="flex items-center gap-2.5 min-w-0">
					<span class="w-9 h-9 rounded-xl bg-[#EAEFE9] border border-[#D1E0D3] text-[#1D5E37] flex items-center justify-center shrink-0">
						<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
							<circle cx="8.5" cy="7" r="4" />
							<line x1="20" y1="8" x2="20" y2="14" />
							<line x1="23" y1="11" x2="17" y2="11" />
						</svg>
					</span>
					<div class="min-w-0">
						<h3 id="group-welcome-modal-title" class="text-sm sm:text-base font-semibold text-[#1F2421] truncate">
							Sapaan Member Baru · {rule.target_name}
						</h3>
						<p class="text-[11px] text-[#6B726D]">
							{rule.channel === 'whatsapp' ? 'Grup WhatsApp' : 'Grup Telegram'} · Template dinamis gratis untuk semua paket
						</p>
					</div>
				</div>
				<button
					type="button"
					onclick={onClose}
					aria-label="Tutup pengaturan sapaan"
					class="p-1.5 rounded-lg text-[#6B726D] hover:text-[#1F2421] hover:bg-[#EFEFE9] transition-colors cursor-pointer shrink-0"
				>
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</button>
			</div>

			<!-- Body -->
			<div class="flex-1 overflow-y-auto p-5 space-y-4">
				{#if errorMessage}
					<div class="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
						{errorMessage}
					</div>
				{/if}

				<!-- Master Enable Toggle -->
				<div class="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E5E5DF]">
					<div>
						<div class="text-xs sm:text-sm font-medium text-[#1F2421]">
							Aktifkan Sapaan Otomatis Member Baru
						</div>
						<p class="text-[11px] text-[#6B726D] mt-0.5">
							Bot otomatis menyapa anggota yang baru masuk grup (gabung sapaan 4 dtk &amp; anti-spam cooldown 60 mnt).
						</p>
					</div>
					<button
						type="button"
						role="switch"
						aria-checked={welcomeEnabled}
						aria-label="Aktifkan sapaan otomatis member baru"
						onclick={() => (welcomeEnabled = !welcomeEnabled)}
						class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors {welcomeEnabled ? 'bg-[#1D5E37]' : 'bg-[#D1D5DB]'}"
					>
						<span class="pointer-events-none inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform mt-[3px] {welcomeEnabled ? 'translate-x-4.5' : 'translate-x-1'}"></span>
					</button>
				</div>

				<!-- Presets & Variables -->
				<div class="space-y-2">
					<div class="flex flex-wrap items-center justify-between gap-2">
						<label for="group-welcome-template" class="text-xs font-medium text-[#1F2421]">
							Template Pesan Sapaan
						</label>
						<div class="flex flex-wrap items-center gap-1.5">
							<span class="text-[10.5px] text-[#6B726D]">Preset:</span>
							{#each GROUP_WELCOME_PRESETS as preset (preset.id)}
								<button
									type="button"
									onclick={() => applyPreset(preset.template)}
									class="px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-[#EAEFE9] text-[#1D5E37] border border-[#D1E0D3] hover:bg-[#DCE7DC] transition-colors cursor-pointer"
								>
									{preset.label}
								</button>
							{/each}
						</div>
					</div>

					<textarea
						id="group-welcome-template"
						rows="4"
						maxlength="1500"
						bind:value={welcomeTemplate}
						placeholder="Kosongkan untuk memakai template bawaan, atau tulis sapaan khusus grup ini..."
						class="w-full rounded-xl border border-[#DCDCD5] bg-white px-3.5 py-2.5 text-xs sm:text-sm text-[#1F2421] focus:outline-none focus:border-[#1D5E37]"
					></textarea>

					<div class="flex flex-wrap items-center justify-between gap-2">
						<div class="flex flex-wrap items-center gap-1.5">
							{#each WELCOME_TEMPLATE_VARIABLES as item (item.token)}
								<button
									type="button"
									onclick={() => insertVariable(item.token)}
									title={item.hint}
									class="px-2 py-0.5 rounded-md font-mono text-[10.5px] bg-[#F3F3EE] hover:bg-[#EAEFE9] text-[#3D4440] border border-[#E5E5DF] transition-colors cursor-pointer"
								>
									+{item.token}
								</button>
							{/each}
						</div>
						<span class="text-[10.5px] text-[#8A918C] tabular-nums">
							{welcomeTemplate.length}/1500
						</span>
					</div>
				</div>

				<!-- Options Grid: Mention, Delay, & Pro AI Natural Variation -->
				<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
					<label class="flex items-start gap-2.5 p-3 rounded-xl bg-[#FAF9F6] border border-[#E5E5DF] cursor-pointer">
						<input
							type="checkbox"
							bind:checked={mentionMember}
							class="mt-0.5 w-4 h-4 rounded text-[#1D5E37] border-[#D1D5DB] focus:ring-[#1D5E37]"
						/>
						<div>
							<div class="text-xs font-medium text-[#1F2421]">Tag / @Mention Member Baru</div>
							<p class="text-[10.5px] text-[#6B726D] mt-0.5">
								Otomatis menyebut tag asli member di WhatsApp &amp; Telegram.
							</p>
						</div>
					</label>

					<div class="p-3 rounded-xl bg-[#FAF9F6] border border-[#E5E5DF] space-y-1">
						<div class="flex items-center justify-between text-xs">
							<label for="group-welcome-delay" class="font-medium text-[#1F2421]">Jeda Kirim Natural</label>
							<span class="font-semibold text-[#1D5E37] tabular-nums">{delaySeconds} detik</span>
						</div>
						<input
							id="group-welcome-delay"
							type="range"
							min="0"
							max="15"
							step="1"
							bind:value={delaySeconds}
							class="w-full accent-[#1D5E37] cursor-pointer"
						/>
					</div>
				</div>

				<!-- Pro-Only Toggle: AI Natural Variation (Option B) -->
				<div class="flex items-center justify-between gap-3 p-3.5 rounded-xl border {isPro ? 'bg-[#EEF5F0] border-[#D1E0D3]' : 'bg-[#FFFBEB] border-[#FDE68A]'}">
					<div class="space-y-0.5">
						<div class="flex items-center gap-2 flex-wrap">
							<span class="text-xs font-semibold text-[#1F2421]">Variasi AI Natural</span>
							<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309]">
								<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
									<path d="M7 11V7a5 5 0 0 1 10 0v4" />
								</svg>
								<span>Khusus Pro</span>
							</span>
						</div>
						<p class="text-[11px] text-[#525A55]">
							{#if isPro}
								AI memparafrase tipis template Anda agar tiap sapaan terasa hangat dan tidak kaku tanpa mengubah fakta maupun @mention.
							{:else}
								Upgrade ke Paket Pro untuk mengaktifkan variasi AI otomatis. Template sapaan dinamis di atas tetap gratis dipakai kapan saja.
							{/if}
						</p>
					</div>
					<button
						type="button"
						role="switch"
						disabled={!isPro}
						aria-checked={isPro && aiEnhance}
						aria-label="Aktifkan variasi AI natural khusus Pro"
						onclick={() => {
							if (isPro) aiEnhance = !aiEnhance;
						}}
						class="relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors {isPro ? 'cursor-pointer' : 'cursor-not-allowed opacity-55'} {isPro && aiEnhance ? 'bg-[#1D5E37]' : 'bg-[#D1D5DB]'}"
					>
						<span class="pointer-events-none inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform mt-[3px] {isPro && aiEnhance ? 'translate-x-4.5' : 'translate-x-1'}"></span>
					</button>
				</div>

				<!-- Live Bubble Preview -->
				<div class="rounded-xl bg-[#FAF9F6] border border-[#E5E5DF] p-3.5 space-y-2">
					<div class="flex items-center justify-between text-[11px] text-[#6B726D]">
						<span class="font-medium text-[#1F2421]">Pratinjau Pesan di Grup</span>
						<span>{isPro && aiEnhance ? 'Basis untuk Variasi AI' : 'Teks Persis (Rp 0)'}</span>
					</div>
					<div class="rounded-xl bg-[#EAEFE9] border border-[#D1E0D3] px-3.5 py-2.5 text-xs text-[#1F2421] whitespace-pre-wrap leading-relaxed">
						{livePreview}
					</div>
				</div>
			</div>

			<!-- Footer -->
			<div class="px-5 py-3.5 border-t border-[#E5E5DF] bg-[#FAF9F6] flex items-center justify-end gap-2">
				<button
					type="button"
					onclick={onClose}
					class="px-3.5 py-2 rounded-xl bg-white hover:bg-[#F3F3EE] border border-[#DCDCD5] text-xs font-medium text-[#3D4440] transition-colors cursor-pointer"
				>
					Batal
				</button>
				<button
					type="button"
					disabled={isSaving}
					onclick={handleSave}
					class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D5E37] hover:bg-[#164A2B] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
				>
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<polyline points="20 6 9 17 4 12" />
					</svg>
					<span>{isSaving ? 'Menyimpan...' : 'Simpan Sapaan'}</span>
				</button>
			</div>
		</div>
	</div>
{/if}

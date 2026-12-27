<script lang="ts">
	import { getTimezoneCode } from '../../../lib/dateTime';

	interface Props {
		detectedTimezone: string;
		isSyncing?: boolean;
		onSync: () => void;
		onDismiss: () => void;
	}

	let { detectedTimezone, isSyncing = false, onSync, onDismiss }: Props = $props();
</script>

<div class="w-full max-w-5xl mx-auto mb-6">
	<div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm">
		<span>
			Perangkat Anda terdeteksi berada di zona waktu
			<strong>{detectedTimezone} ({getTimezoneCode(detectedTimezone)})</strong>,
			sedangkan profil usaha masih memakai <strong>Asia/Jakarta (WIB)</strong>.
		</span>
		<div class="flex items-center gap-2 shrink-0">
			<button
				type="button"
				disabled={isSyncing}
				onclick={onSync}
				class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#1D5E37] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
			>
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<circle cx="12" cy="12" r="10" />
					<polyline points="12 6 12 12 16 14" />
				</svg>
				<span>{isSyncing ? 'Menyimpan...' : `Ubah ke ${getTimezoneCode(detectedTimezone)}`}</span>
			</button>
			<button
				type="button"
				onclick={onDismiss}
				class="px-2.5 py-1.5 text-xs text-amber-800 hover:bg-amber-100 rounded-lg cursor-pointer"
			>
				Nanti
			</button>
		</div>
	</div>
</div>

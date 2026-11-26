<script lang="ts">
	import type {
		FxQuoteInfo,
		LiveTopupPackageItem,
		WalletSnapshot
	} from '../langganan.types';
	import WalletBalanceCard from './WalletBalanceCard.svelte';
	import CreditTopupCard from './CreditTopupCard.svelte';

	interface Props {
		wallet?: WalletSnapshot | null;
		fx?: FxQuoteInfo | null;
		topupPackages?: LiveTopupPackageItem[];
		busyOrder?: boolean;
		onBuyTopup?: (packageCode: string) => void;
		onUpgradePro?: () => void;
	}

	let {
		wallet = null,
		fx = null,
		topupPackages = [],
		busyOrder = false,
		onBuyTopup,
		onUpgradePro
	}: Props = $props();
</script>

<div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
	<div class="lg:col-span-7">
		<WalletBalanceCard {wallet} />
	</div>
	<div class="lg:col-span-5">
		<CreditTopupCard {wallet} {fx} {topupPackages} {busyOrder} {onBuyTopup} {onUpgradePro} />
	</div>
</div>

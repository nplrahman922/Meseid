<script lang="ts">
	import { onMount } from 'svelte';
	import './layout.css';
	import type { LayoutProps } from './$types';
	import { initThemeSync } from '../lib/theme/theme.store';

	let { children }: LayoutProps = $props();

	onMount(() => initThemeSync());
</script>

{@render children()}

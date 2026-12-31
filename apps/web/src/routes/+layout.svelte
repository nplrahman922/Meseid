<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import './layout.css';
	import type { LayoutProps } from './$types';
	import { initThemeSync, syncThemeForPath } from '../lib/theme/theme.store';

	let { children }: LayoutProps = $props();

	onMount(() => initThemeSync());

	afterNavigate((navigation) => {
		const targetPath =
			navigation.to?.url.pathname ??
			(typeof window !== 'undefined' ? window.location.pathname : '/');
		syncThemeForPath(targetPath);
	});
</script>

{@render children()}

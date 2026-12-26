import { writable } from 'svelte/store';

export const copilotDrawerOpen = writable<boolean>(false);

export function toggleCopilotDrawer(): void {
	copilotDrawerOpen.update((v) => !v);
}

export function closeCopilotDrawer(): void {
	copilotDrawerOpen.set(false);
}

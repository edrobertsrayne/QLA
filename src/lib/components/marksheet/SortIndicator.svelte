<!-- Which way a sorted column runs, or a faint both-ways arrow on a column that could be. -->
<script lang="ts">
	import ArrowDownIcon from '@lucide/svelte/icons/arrow-down';
	import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
	import ChevronsUpDownIcon from '@lucide/svelte/icons/chevrons-up-down';

	let { direction }: { direction: 'asc' | 'desc' | null } = $props();
</script>

{#if direction === 'asc'}
	<ArrowUpIcon class="size-3 shrink-0 text-primary" aria-hidden="true" />
{:else if direction === 'desc'}
	<ArrowDownIcon class="size-3 shrink-0 text-primary" aria-hidden="true" />
{:else}
	<ChevronsUpDownIcon class="size-3 shrink-0 text-muted-foreground/50" aria-hidden="true" />
{/if}

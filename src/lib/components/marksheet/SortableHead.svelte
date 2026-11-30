<!-- A numeric column's head that sorts the rows by it: high to low, low to high, class order. -->
<script lang="ts">
	import * as Table from '$lib/components/ui/table';
	import { cn } from '$lib/utils.js';
	import SortIndicator from './SortIndicator.svelte';

	let {
		label,
		direction,
		onSort,
		class: className,
		style
	}: {
		label: string;
		direction: 'asc' | 'desc' | null;
		onSort: () => void;
		class?: string;
		style?: string;
	} = $props();
</script>

<Table.Head
	class={cn('px-0.5 text-center text-xs', className)}
	{style}
	aria-sort={direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : 'none'}
>
	<button
		type="button"
		class={cn(
			'inline-flex items-center gap-0.5 rounded px-0.5 py-0.5 font-medium hover:bg-muted',
			direction && 'text-primary'
		)}
		title={`Sort by ${label.toLowerCase()}`}
		onclick={onSort}
	>
		{label}
		<SortIndicator {direction} />
	</button>
</Table.Head>

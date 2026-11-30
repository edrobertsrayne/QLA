<!--
	One entry's column head: its label and available marks, and the popover that
	says what the column is.
-->
<script lang="ts">
	import ArrowDownIcon from '@lucide/svelte/icons/arrow-down';
	import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import { Button } from '$lib/components/ui/button';
	import * as Popover from '$lib/components/ui/popover';
	import * as Table from '$lib/components/ui/table';
	import { entryName, warningsForEntry } from '$lib/marksheet/breakdown.js';
	import type { BreakdownEntry } from '$lib/marksheet/document.js';
	import { marksheetStore } from '$lib/marksheet/index.js';
	import { cn } from '$lib/utils.js';

	let {
		entry,
		active,
		direction,
		onSort
	}: {
		entry: BreakdownEntry;
		active: boolean;
		/** Which way the rows are sorted by this column's marks, or null. */
		direction: 'asc' | 'desc' | null;
		onSort: (direction: 'asc' | 'desc' | null) => void;
	} = $props();

	let open = $state(false);
	function sortBy(next: 'asc' | 'desc' | null): void {
		onSort(next);
		open = false;
	}

	const store = marksheetStore();
	const warnings = $derived(store.warnings);
</script>

<Table.Head
	role="columnheader"
	class={cn('border-l p-0', active ? 'bg-primary/15' : 'bg-muted/30')}
	aria-sort={direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : 'none'}
>
	<Popover.Root bind:open>
		<Popover.Trigger>
			{#snippet child({ props })}
				<button
					{...props}
					type="button"
					class="flex w-full flex-col items-center px-0.5 font-semibold hover:underline"
					aria-label={`Details for ${entryName(entry)}`}
					title={`${entryName(entry)} — what this column is`}
				>
					<span class="w-full truncate text-xs">{entry.label}</span>
					<span
						class={cn(
							'inline-flex items-center text-[11px] font-normal text-muted-foreground',
							direction && 'font-semibold text-primary'
						)}
					>
						/{entry.marks ?? '?'}
						{#if direction === 'desc'}<ArrowDownIcon
								class="size-2.5"
								aria-label="sorted high to low"
							/>{:else if direction === 'asc'}<ArrowUpIcon
								class="size-2.5"
								aria-label="sorted low to high"
							/>{/if}
					</span>
				</button>
			{/snippet}
		</Popover.Trigger>
		<Popover.Content class="w-72 text-xs">
			<p class="font-medium">{entryName(entry)} — {entry.summary}</p>
			<dl class="mt-1 space-y-0.5 text-muted-foreground">
				<div>
					<dt class="inline font-medium text-foreground">Available marks:</dt>
					<dd class="inline">{entry.marks ?? 'unknown'}</dd>
				</div>
				<div>
					<dt class="inline font-medium text-foreground">Specification point:</dt>
					<dd class="inline">{entry.specPoint ?? '—'}</dd>
				</div>
				<div>
					<dt class="inline font-medium text-foreground">Assessment objective:</dt>
					<dd class="inline">{entry.ao ?? '—'}</dd>
				</div>
				<div>
					<dt class="inline font-medium text-foreground">Command word:</dt>
					<dd class="inline">{entry.commandWord ?? '—'}</dd>
				</div>
			</dl>
			{#each warningsForEntry(warnings, entry.id) as warning (warning.code + warning.message)}
				<p class="mt-1 text-amber-800 dark:text-amber-300">
					<TriangleAlertIcon class="mr-1 inline size-3" /><strong>{warning.code}</strong>:
					{warning.message}
				</p>
			{/each}
			<div class="mt-2 flex flex-wrap items-center gap-1 border-t pt-2">
				<span class="w-full text-muted-foreground">Sort students by this column</span>
				<Button
					variant={direction === 'desc' ? 'default' : 'outline'}
					size="xs"
					onclick={() => sortBy('desc')}
				>
					<ArrowDownIcon /> High to low
				</Button>
				<Button
					variant={direction === 'asc' ? 'default' : 'outline'}
					size="xs"
					onclick={() => sortBy('asc')}
				>
					<ArrowUpIcon /> Low to high
				</Button>
				{#if direction}
					<Button variant="ghost" size="xs" onclick={() => sortBy(null)}>Class order</Button>
				{/if}
			</div>
		</Popover.Content>
	</Popover.Root>
</Table.Head>

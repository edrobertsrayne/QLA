<!--
	The Student column's head, and the menu behind it that sorts the class by name:
	by first name or by surname, either way, or back to class order.
-->
<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import * as Popover from '$lib/components/ui/popover';
	import * as Table from '$lib/components/ui/table';
	import type { GridSort } from '$lib/marksheet/grid-sort.js';
	import { cn } from '$lib/utils.js';
	import { NAME_COLUMN } from './grid-layout.js';
	import SortIndicator from './SortIndicator.svelte';

	let {
		sort,
		onSort
	}: {
		sort: GridSort | null;
		onSort: (next: GridSort | null) => void;
	} = $props();

	type NamePart = 'firstName' | 'surname';
	const PART_LABEL: Record<NamePart, string> = { firstName: 'First name', surname: 'Surname' };

	const namePart = $derived<NamePart | null>(
		sort?.key.kind === 'firstName' || sort?.key.kind === 'surname' ? sort.key.kind : null
	);

	function directionOf(part: NamePart): 'asc' | 'desc' | null {
		return namePart === part && sort ? sort.direction : null;
	}

	let open = $state(false);
	function choose(next: GridSort | null): void {
		onSort(next);
		open = false;
	}

	const options: { part: NamePart; direction: 'asc' | 'desc'; text: string }[] = [
		{ part: 'firstName', direction: 'asc', text: 'First name, A → Z' },
		{ part: 'firstName', direction: 'desc', text: 'First name, Z → A' },
		{ part: 'surname', direction: 'asc', text: 'Surname, A → Z' },
		{ part: 'surname', direction: 'desc', text: 'Surname, Z → A' }
	];
</script>

<Table.Head
	class={cn(NAME_COLUMN, 'px-1 text-left text-xs')}
	aria-sort={namePart && sort ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
>
	<Popover.Root bind:open>
		<Popover.Trigger>
			{#snippet child({ props })}
				<button
					{...props}
					type="button"
					aria-label="Sort students by name"
					title="Sort students by name"
					class={cn(
						'inline-flex items-center gap-1 rounded px-1 py-0.5 font-medium hover:bg-muted',
						namePart && 'text-primary'
					)}
				>
					Student
					{#if namePart}
						<span class="font-normal text-muted-foreground">
							· {PART_LABEL[namePart].toLowerCase()}
						</span>
					{/if}
					<SortIndicator direction={namePart && sort ? sort.direction : null} />
				</button>
			{/snippet}
		</Popover.Trigger>
		<Popover.Content align="start" class="w-52 p-1 text-xs">
			<p class="px-2 py-1 font-medium text-muted-foreground">Sort students by</p>
			{#each options as option (option.text)}
				{@const chosen = directionOf(option.part) === option.direction}
				<button
					type="button"
					class="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-muted"
					onclick={() => choose({ key: { kind: option.part }, direction: option.direction })}
				>
					<CheckIcon class={cn('size-3.5', !chosen && 'invisible')} />
					{option.text}
				</button>
			{/each}
			<div class="my-1 border-t"></div>
			<button
				type="button"
				class="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-muted"
				onclick={() => choose(null)}
			>
				<CheckIcon class={cn('size-3.5', sort !== null && 'invisible')} />
				Class order
			</button>
		</Popover.Content>
	</Popover.Root>
</Table.Head>

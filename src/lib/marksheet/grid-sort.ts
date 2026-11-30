// The marksheet's column sort: a way of looking at the class, never a change to
// it. The stored order stays the class order; a sort only reorders the rows on
// screen, and clearing it puts them back.

import type { StoredStudent } from './document.js';

/** What a column sorts by: a name part, or a number the row shows. */
export type GridSortKey =
	| { kind: 'firstName' }
	| { kind: 'surname' }
	| { kind: 'progress' }
	| { kind: 'total' }
	| { kind: 'entry'; entryId: string };

export interface GridSort {
	key: GridSortKey;
	direction: 'asc' | 'desc';
}

export function sameKey(a: GridSortKey, b: GridSortKey): boolean {
	return a.kind === b.kind && (a.kind !== 'entry' || a.entryId === (b as typeof a).entryId);
}

/**
 * The next sort a column head's click asks for. Names start A→Z, numbers start
 * high→low (the question a teacher asks first is who did best); a third click
 * goes back to class order.
 */
export function nextSort(current: GridSort | null, key: GridSortKey): GridSort | null {
	const first: GridSort['direction'] =
		key.kind === 'firstName' || key.kind === 'surname' ? 'asc' : 'desc';
	if (!current || !sameKey(current.key, key)) return { key, direction: first };
	if (current.direction === first) return { key, direction: first === 'asc' ? 'desc' : 'asc' };
	return null;
}

/**
 * The rows in sort order. A row with no value for the column (absent, or not
 * marked yet) sinks to the bottom whichever way the sort runs, and ties keep
 * class order.
 */
export function sortRows(
	students: readonly StoredStudent[],
	sort: GridSort | null,
	valueOf: (student: StoredStudent, key: GridSortKey) => string | number | null
): StoredStudent[] {
	if (!sort) return [...students];
	const sign = sort.direction === 'asc' ? 1 : -1;
	return [...students].sort((a, b) => {
		const x = valueOf(a, sort.key);
		const y = valueOf(b, sort.key);
		if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
		if (typeof x === 'string' && typeof y === 'string') {
			return sign * x.localeCompare(y, 'en', { sensitivity: 'base' });
		}
		return sign * (Number(x) - Number(y));
	});
}

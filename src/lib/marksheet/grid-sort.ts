// The marksheet's column sort: a way of looking at the class, never a change to
// it. The stored order stays the class order; a sort only reorders the rows on
// screen, and clearing it puts them back. Each tier's sort is remembered in this
// browser, apart from the document, so it never travels in a backup.

import type { StoredStudent, TierIndex } from './document.js';

/** What a column sorts by: a name part, or a number the row shows. */
export type GridSortKey =
	| { kind: 'firstName' }
	| { kind: 'surname' }
	| { kind: 'progress' }
	| { kind: 'total' }
	| { kind: 'entry'; entryId: string };

export type SortDirection = 'asc' | 'desc';

export interface GridSort {
	key: GridSortKey;
	direction: SortDirection;
}

/** localStorage key holding each tier's sort. */
export const GRID_SORT_KEY = 'qla:marksheet:sort:v1';

export function sameKey(a: GridSortKey, b: GridSortKey): boolean {
	if (a.kind === 'entry') return b.kind === 'entry' && a.entryId === b.entryId;
	return a.kind === b.kind;
}

/**
 * The next sort a column head's click asks for. Numbers start high to low (the
 * question a teacher asks first is who did best); a second click flips it, a
 * third goes back to class order.
 */
export function nextSort(current: GridSort | null, key: GridSortKey): GridSort | null {
	if (!current || !sameKey(current.key, key)) return { key, direction: 'desc' };
	return current.direction === 'desc' ? { key, direction: 'asc' } : null;
}

/** The name part that breaks a tie on the other: siblings sorted by surname go by first name. */
const OTHER_PART = { firstName: 'surname', surname: 'firstName' } as const;

function compareNames(a: string, b: string): number {
	return a.localeCompare(b, 'en', { sensitivity: 'base' });
}

/**
 * The rows in sort order. A row with no value for the column (absent, or not
 * marked yet) sinks to the bottom whichever way the sort runs, and other ties
 * keep class order.
 */
export function sortRows(
	students: readonly StoredStudent[],
	sort: GridSort | null,
	numberOf: (student: StoredStudent, key: GridSortKey) => number | null
): StoredStudent[] {
	if (!sort) return [...students];
	const sign = sort.direction === 'asc' ? 1 : -1;
	const { key } = sort;
	if (key.kind === 'firstName' || key.kind === 'surname') {
		const other = OTHER_PART[key.kind];
		return [...students].sort(
			(a, b) => sign * (compareNames(a[key.kind], b[key.kind]) || compareNames(a[other], b[other]))
		);
	}
	return [...students].sort((a, b) => {
		const x = numberOf(a, key);
		const y = numberOf(b, key);
		if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
		return sign * (x - y);
	});
}

/** Storage as the sort uses it: reaching for it, or writing to it, can throw. */
type SortStorage = Pick<Storage, 'getItem' | 'setItem'>;

function readAll(storage: SortStorage): Record<string, unknown> {
	try {
		const value: unknown = JSON.parse(storage.getItem(GRID_SORT_KEY) ?? '{}');
		return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
	} catch {
		return {};
	}
}

/**
 * The sort this browser last left a tier in, or null. A sort on an entry the
 * tier no longer has (a new upload, an edited breakdown) is no sort at all.
 */
export function readGridSort(
	storage: SortStorage,
	tier: TierIndex,
	entryIds: readonly string[]
): GridSort | null {
	const value = readAll(storage)[tier] as Partial<GridSort> | null | undefined;
	if (!value || (value.direction !== 'asc' && value.direction !== 'desc')) return null;
	const key = value.key as Partial<GridSortKey> | undefined;
	switch (key?.kind) {
		case 'firstName':
		case 'surname':
		case 'progress':
		case 'total':
			return { key: { kind: key.kind }, direction: value.direction };
		case 'entry':
			return typeof key.entryId === 'string' && entryIds.includes(key.entryId)
				? { key: { kind: 'entry', entryId: key.entryId }, direction: value.direction }
				: null;
		default:
			return null;
	}
}

/** Remember a tier's sort. Storage that refuses the write leaves the sort for this visit only. */
export function writeGridSort(storage: SortStorage, tier: TierIndex, sort: GridSort | null): void {
	try {
		storage.setItem(GRID_SORT_KEY, JSON.stringify({ ...readAll(storage), [tier]: sort }));
	} catch {
		// Nothing to do: the grid keeps the sort until it is closed.
	}
}

/** This browser's storage, or none where reaching for it throws. */
export function browserSortStorage(): SortStorage | null {
	try {
		return window.localStorage;
	} catch {
		return null;
	}
}

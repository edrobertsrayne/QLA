// The marksheet's column sort: a view of the class that never changes its stored
// order. Each tier's sort is remembered per browser, not in the backup.

import type { StoredStudent, TierIndex } from './document.js';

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

/** Cycles high to low, low to high, then class order. Numbers open high to low: who did best is asked first. */
export function nextSort(current: GridSort | null, key: GridSortKey): GridSort | null {
	if (!current || !sameKey(current.key, key)) return { key, direction: 'desc' };
	return current.direction === 'desc' ? { key, direction: 'asc' } : null;
}

/** A name sort follows the class live; a number sort is a snapshot, so rows hold still while marks go in. */
export function isNameSort(sort: GridSort | null): boolean {
	return sort?.key.kind === 'firstName' || sort?.key.kind === 'surname';
}

/** The name part that breaks a tie on the other: siblings sorted by surname go by first name. */
const OTHER_PART = { firstName: 'surname', surname: 'firstName' } as const;

function compareNames(a: string, b: string): number {
	return a.localeCompare(b, 'en', { sensitivity: 'base' });
}

/** A row with no value for the column (or a blank name) sinks to the bottom either way; other ties keep class order. */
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
		const blank = (student: StoredStudent) => student[key.kind].trim() === '';
		return [...students].sort((a, b) => {
			if (blank(a) !== blank(b)) return blank(a) ? 1 : -1;
			return sign * (compareNames(a[key.kind], b[key.kind]) || compareNames(a[other], b[other]));
		});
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

/** The sort this browser last left a tier in, or null. A sort on an entry the tier no longer has is dropped. */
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

/** Remember a tier's sort in this browser. */
export function writeGridSort(storage: SortStorage, tier: TierIndex, sort: GridSort | null): void {
	try {
		storage.setItem(GRID_SORT_KEY, JSON.stringify({ ...readAll(storage), [tier]: sort }));
	} catch {
		// A refused write leaves the sort for this visit only.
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

import { describe, expect, it } from 'vitest';
import { student } from './fixtures.spec-helpers.js';
import {
	GRID_SORT_KEY,
	nextSort,
	readGridSort,
	sortRows,
	writeGridSort,
	type GridSort
} from './grid-sort.js';

const class10 = [
	student('s1', 'Grace', 'Hopper'),
	student('s2', 'Ada', 'Lovelace'),
	student('s3', 'Ada', 'Byron'),
	student('s4', 'Cher', '')
];

function ids(rows: { id: string }[]): string[] {
	return rows.map(({ id }) => id);
}

/** A Storage stand-in holding plain strings, as localStorage does. */
function memoryStorage(initial: Record<string, string> = {}) {
	const items = new Map(Object.entries(initial));
	return {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value)
	};
}

describe('sortRows', () => {
	it('keeps class order with no sort, and never reorders the list it is given', () => {
		expect(ids(sortRows(class10, null, () => null))).toEqual(['s1', 's2', 's3', 's4']);
		sortRows(class10, { key: { kind: 'surname' }, direction: 'asc' }, () => null);
		expect(ids(class10)).toEqual(['s1', 's2', 's3', 's4']);
	});

	it('sorts by first name, breaking a tie on the surname', () => {
		const sorted = sortRows(class10, { key: { kind: 'firstName' }, direction: 'asc' }, () => null);
		expect(ids(sorted)).toEqual(['s3', 's2', 's4', 's1']);
	});

	it('sorts by surname either way, a blank surname first going A to Z', () => {
		const az = sortRows(class10, { key: { kind: 'surname' }, direction: 'asc' }, () => null);
		expect(ids(az)).toEqual(['s4', 's3', 's1', 's2']);
		const za = sortRows(class10, { key: { kind: 'surname' }, direction: 'desc' }, () => null);
		expect(ids(za)).toEqual(['s2', 's1', 's3', 's4']);
	});

	it('sorts by a number, rows without one last either way and ties in class order', () => {
		const numbers: Record<string, number | null> = { s1: 3, s2: null, s3: 5, s4: 3 };
		const byNumber = (direction: GridSort['direction']) =>
			ids(sortRows(class10, { key: { kind: 'total' }, direction }, ({ id }) => numbers[id]));

		expect(byNumber('desc')).toEqual(['s3', 's1', 's4', 's2']);
		expect(byNumber('asc')).toEqual(['s1', 's4', 's3', 's2']);
	});
});

describe('nextSort', () => {
	it('goes high to low, then low to high, then back to class order', () => {
		const first = nextSort(null, { kind: 'total' });
		expect(first).toEqual({ key: { kind: 'total' }, direction: 'desc' });
		const second = nextSort(first, { kind: 'total' });
		expect(second).toEqual({ key: { kind: 'total' }, direction: 'asc' });
		expect(nextSort(second, { kind: 'total' })).toBeNull();
	});

	it('starts afresh on a different column', () => {
		const onTotal: GridSort = { key: { kind: 'total' }, direction: 'asc' };
		expect(nextSort(onTotal, { kind: 'progress' })).toEqual({
			key: { kind: 'progress' },
			direction: 'desc'
		});
	});
});

describe('remembering a sort', () => {
	it('keeps each tier’s sort apart', () => {
		const storage = memoryStorage();
		writeGridSort(storage, 0, { key: { kind: 'surname' }, direction: 'asc' });
		writeGridSort(storage, 1, { key: { kind: 'entry', entryId: 'e1' }, direction: 'desc' });

		expect(readGridSort(storage, 0, [])).toEqual({
			key: { kind: 'surname' },
			direction: 'asc'
		});
		expect(readGridSort(storage, 1, ['e1'])).toEqual({
			key: { kind: 'entry', entryId: 'e1' },
			direction: 'desc'
		});
	});

	it('forgets a cleared sort', () => {
		const storage = memoryStorage();
		writeGridSort(storage, 0, { key: { kind: 'total' }, direction: 'desc' });
		writeGridSort(storage, 0, null);

		expect(readGridSort(storage, 0, [])).toBeNull();
	});

	it('drops a sort on an entry the tier no longer has', () => {
		const storage = memoryStorage();
		writeGridSort(storage, 0, { key: { kind: 'entry', entryId: 'gone' }, direction: 'desc' });

		expect(readGridSort(storage, 0, ['e1'])).toBeNull();
	});

	it.each(['not json', '[]', '{"0":{"key":{"kind":"grade"},"direction":"asc"}}'])(
		'reads %j as no sort',
		(stored) => {
			expect(readGridSort(memoryStorage({ [GRID_SORT_KEY]: stored }), 0, [])).toBeNull();
		}
	);

	it('carries on when storage refuses the write', () => {
		const refusing = {
			getItem: () => null,
			setItem: () => {
				throw new Error('full');
			}
		};
		expect(() =>
			writeGridSort(refusing, 0, { key: { kind: 'total' }, direction: 'asc' })
		).not.toThrow();
	});
});

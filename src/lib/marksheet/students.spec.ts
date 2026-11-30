import { describe, expect, it } from 'vitest';
import { entry } from './fixtures.spec-helpers.js';
import { inOrder, newStudent, progressOf, readName, splitName } from './students.js';

describe('splitName', () => {
	it('reads a comma as Surname, First name', () => {
		expect(splitName('Lovelace, Ada')).toEqual({ firstName: 'Ada', surname: 'Lovelace' });
	});

	it('takes the last word as the surname and keeps the rest together', () => {
		expect(splitName('Grace Brewster Hopper')).toEqual({
			firstName: 'Grace Brewster',
			surname: 'Hopper'
		});
	});

	it('reads a single word as a first name', () => {
		expect(splitName('Cher')).toEqual({ firstName: 'Cher', surname: '' });
	});
});

describe('readName', () => {
	it('reads a name the way splitName does', () => {
		expect(readName(' Hopper, Grace ')).toEqual({ firstName: 'Grace', surname: 'Hopper' });
	});

	it.each(['', '   ', ',', ' , '])('reads %j as nobody', (text) => {
		expect(readName(text)).toBeNull();
	});
});

describe('newStudent', () => {
	it('makes a present, unmarked student on the tier they sit, or waiting for one', () => {
		expect(newStudent({ firstName: 'Ada', surname: 'Lovelace' }, 1)).toMatchObject({
			firstName: 'Ada',
			surname: 'Lovelace',
			absent: false,
			tier: 1
		});
		expect(newStudent({ firstName: 'Grace', surname: 'Hopper' }, null)).toMatchObject({
			firstName: 'Grace',
			surname: 'Hopper',
			absent: false,
			tier: null
		});
	});
});

describe('progressOf', () => {
	const entries = [entry('entry-1', '1a', '1')];

	it('keeps a mark of zero apart from a cell nobody has marked', () => {
		// Zero is a mark the student gained: their row counts it as filled in.
		expect(progressOf({ 'entry-1': 0 }, entries)).toEqual({ marked: 1, total: 1 });
		expect(progressOf({}, entries)).toEqual({ marked: 0, total: 1 });
		expect(progressOf(undefined, entries)).toEqual({ marked: 0, total: 1 });
	});
});

describe('inOrder', () => {
	it('puts students in the order given, anyone left out following in their own order', () => {
		const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];

		expect(inOrder(rows, ['c', 'gone', 'a']).map(({ id }) => id)).toEqual(['c', 'a', 'b', 'd']);
	});
});

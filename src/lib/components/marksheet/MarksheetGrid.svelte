<!--
	The marksheet: the class down the side, the confirmed breakdown across the
	top, banded under its questions. Before a mark is entered this is the shape
	of the sheet — one column per breakdown entry, one row per student — with the
	class itself as editable here as the breakdown was on the review page: names
	pasted in a column, added one at a time, renamed in place, flagged absent or
	removed. The column heads sort the rows, never the stored class order. On a
	two-tier assessment the grid shows the open tier's paper and that tier's
	students; the students still to be placed get a list instead of columns.
-->
<script lang="ts">
	import { flushSync } from 'svelte';
	import UserPlusIcon from '@lucide/svelte/icons/user-plus';
	import { toast } from 'svelte-sonner';
	import { Button } from '$lib/components/ui/button';
	import * as Table from '$lib/components/ui/table';
	import { caretAtEnd } from '$lib/attachments.js';
	import { entryName, type QuestionBand } from '$lib/marksheet/breakdown.js';
	import {
		isOverMax,
		markText,
		otherTier,
		readMarkText,
		studentExtraTotal,
		type BreakdownEntry,
		type StoredStudent,
		type TierIndex
	} from '$lib/marksheet/document.js';
	import { boundariesOf, studentGrade, toNextText } from '$lib/marksheet/grades.js';
	import { resolveCell, step, type GridCell } from '$lib/marksheet/grid-cursor.js';
	import { marksheetStore } from '$lib/marksheet/index.js';
	import { clipboardGrid } from '$lib/marksheet/paste.js';
	import {
		browserSortStorage,
		isNameSort,
		nextSort,
		readGridSort,
		sameKey,
		sortRows,
		writeGridSort,
		type GridSort,
		type GridSortKey
	} from '$lib/marksheet/grid-sort.js';
	import { inOrder, progressOf, readName, studentName } from '$lib/marksheet/students.js';
	import { cn } from '$lib/utils.js';
	import BandHeaderRow from './BandHeaderRow.svelte';
	import EmptyClassPanel from './EmptyClassPanel.svelte';
	import EntryColumnHead from './EntryColumnHead.svelte';
	import FacilityFooter from './FacilityFooter.svelte';
	import GridNotices from './GridNotices.svelte';
	import GridToolbar from './GridToolbar.svelte';
	import NameCell from './NameCell.svelte';
	import SortableHead from './SortableHead.svelte';
	import StudentColumnHead from './StudentColumnHead.svelte';
	import TierNotSet from './TierNotSet.svelte';
	import {
		CELL_EDITOR,
		CELL_REVEAL,
		COLUMN,
		EXTRA_TIME_BG,
		EXTRA_TIME_TEXT,
		FROZEN_PROGRESS,
		NAME_COLUMN,
		PROGRESS_PIN,
		selectedCell
	} from './grid-layout.js';
	import { tierLabel } from './tier-label.js';

	let {
		tier,
		onViewAnalysis
	}: {
		/** The open tier, or null while the teacher is placing students. The parent keys the grid by it. */
		tier: TierIndex | null;
		onViewAnalysis: (entryId: string | null) => void;
	} = $props();

	/** The open mark editor: the cell it is on, and what has been typed into it. */
	interface MarkEditor {
		studentId: string;
		entryId: string;
		value: string;
	}

	/** Everything about the grid that belongs to one paper rather than the document. */
	interface SheetState {
		/** Where the cursor is: a mark cell, or a row's name cell when `entryId` is null. */
		cursor: GridCell | null;
		editing: MarkEditor | null;
		/**
		 * Why the last keystroke did not become a mark, shown beside the grid rather
		 * than floating over it: a teacher mid-entry is looking at the cell, and a
		 * message that covers a control is one they have to dismiss to keep working.
		 */
		refusal: string | null;
		/** The add-student row: whether it is open, and what has been typed into it. */
		adding: boolean;
		newName: string;
	}

	const store = marksheetStore();
	const document = $derived(store.document);
	const tiered = $derived(store.tierCount === 2);
	const entries = $derived(tier === null ? [] : store.entriesOf(tier));
	const classOrder = $derived(tier === null ? store.studentsWithoutTier() : store.studentsOf(tier));
	const bands = $derived<QuestionBand[]>(tier === null ? [] : store.bandsOf(tier));
	const marks = $derived(store.document?.marks ?? {});
	const extraTime = $derived(store.document?.extraTime ?? {});
	/** The open tier's parse findings: the ones its columns are flagged from. */
	const warnings = $derived(tier === null ? [] : store.warningsOf(tier));
	/** Grade columns beside the marks: total always, grade and to-next only with boundaries. */
	const hasGrades = $derived(
		document !== null && tier !== null && boundariesOf(document, tier) !== null
	);
	const graded = $derived.by(() => {
		if (!document) return new Map<string, ReturnType<typeof studentGrade>>();
		return new Map(classOrder.map((student) => [student.id, studentGrade(document, student)]));
	});

	const sortStorage = browserSortStorage();

	function rememberedSort(): GridSort | null {
		if (tier === null || !sortStorage) return null;
		return readGridSort(
			sortStorage,
			tier,
			store.entriesOf(tier).map((entry) => entry.id)
		);
	}

	/** The rows' sort, a view only. The grid remounts per tier, so it reopens on that tier's remembered sort. */
	const remembered = rememberedSort();
	let gridSort = $state<GridSort | null>(remembered);
	/** A number sort's row order, taken when it was chosen: marks going in never move a row. */
	let frozenOrder = $state<string[] | null>(snapshot(remembered));

	function snapshot(sort: GridSort | null): string[] | null {
		if (!sort || isNameSort(sort)) return null;
		return sortRows(classOrder, sort, sortNumber).map((student) => student.id);
	}

	function setSort(next: GridSort | null): void {
		gridSort = next;
		frozenOrder = snapshot(next);
		if (tier !== null && sortStorage) writeGridSort(sortStorage, tier, next);
	}

	/** A row's number for the column, or null where it has none: absent, or nothing marked yet. */
	function sortNumber(student: StoredStudent, key: GridSortKey): number | null {
		if (student.absent) return null;
		if (key.kind === 'entry') return marks[student.id]?.[key.entryId] ?? null;
		const progress = progressOf(marks[student.id], entries);
		if (progress.marked === 0) return null;
		if (key.kind === 'progress') return progress.marked;
		const grade = graded.get(student.id);
		return grade?.kind === 'complete' || grade?.kind === 'partial' ? grade.total : null;
	}

	/** Students added since a number sort was taken join the bottom, beside the add row. */
	const students = $derived(
		frozenOrder ? inOrder(classOrder, frozenOrder) : sortRows(classOrder, gridSort, sortNumber)
	);

	function directionFor(key: GridSortKey): 'asc' | 'desc' | null {
		return gridSort && sameKey(gridSort.key, key) ? gridSort.direction : null;
	}

	/**
	 * The grid's view state. The grid is mounted afresh for each tier, so a cursor,
	 * an open editor, a refusal or a half-typed name from another paper never
	 * reaches this one.
	 */
	const sheet = $state<SheetState>({
		cursor: null,
		editing: null,
		refusal: null,
		adding: false,
		newName: ''
	});
	/** The grid's own element, so a cell is looked for only where it can be. */
	let gridRoot: HTMLDivElement | undefined;

	/** How tall the frozen column heads stand: what a revealed cell keeps clear of at the top. */
	let headHeight = $state(0);

	function attachGridRoot(node: HTMLDivElement): void {
		gridRoot = node;
	}

	const shape = $derived({
		studentIds: students.map((student) => student.id),
		entryIds: entries.map((entry) => entry.id)
	});
	/** The cell a keystroke would land on: the cursor while its row and column exist, else the first cell. */
	const activeCell = $derived(resolveCell(sheet.cursor, shape));

	function isActiveCell(studentId: string, entryId: string | null): boolean {
		return activeCell?.studentId === studentId && activeCell.entryId === entryId;
	}

	/** Where a cell is — a mark cell, or a row's name cell when `entryId` is null. */
	function cellSelector(studentId: string, entryId: string | null): string {
		return entryId === null
			? `[data-testid="name-cell"][data-student-id="${studentId}"]`
			: `[data-testid="mark-cell"][data-student-id="${studentId}"][data-entry-id="${entryId}"]`;
	}

	/** Put the keyboard on a cell, whether or not it was in view. */
	function focusCell(studentId: string, entryId: string | null): void {
		const cell = gridRoot?.querySelector<HTMLElement>(cellSelector(studentId, entryId));
		if (!cell) return;
		cell.focus({ preventScroll: true });
		cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	}

	/** Put the cursor in a cell. The name column is a cell of the grid too. */
	function selectCell(studentId: string, entryId: string | null): void {
		// A click is not a reason to clear the message: it can be the very click
		// that left a refused cell, and the refusal was raised as the cell was left.
		sheet.cursor = { studentId, entryId };
	}

	/** Move to a cell and take the keyboard with it. */
	function moveTo(cell: GridCell | null): void {
		if (!cell) return;
		clearRefusal();
		sheet.cursor = cell;
		focusCell(cell.studentId, cell.entryId);
	}

	/** What a mark cell shows: a mark that is there, and nothing where there is none. */
	function markOf(student: StoredStudent, entry: BreakdownEntry): number | undefined {
		return marks[student.id]?.[entry.id];
	}

	/** How much of a cell's mark was gained in extra time: 0 for none. */
	function extraOf(student: StoredStudent, entry: BreakdownEntry): number {
		return extraTime[student.id]?.[entry.id] ?? 0;
	}

	/**
	 * Open a cell's editor holding `value`, with the caret after it. The editor is
	 * in the DOM and has the caret before this returns: a teacher typing at speed
	 * sends the next keystroke in the same turn, and it has to land in the editor
	 * rather than be read as another start.
	 */
	function startMarkEdit(student: StoredStudent, entry: BreakdownEntry, value: string): void {
		clearRefusal();
		sheet.cursor = { studentId: student.id, entryId: entry.id };
		sheet.editing = { studentId: student.id, entryId: entry.id, value };
		flushSync();
	}

	/** Open a cell's editor on the mark it already holds: what F2 and a double-click do. */
	function editMark(student: StoredStudent, entry: BreakdownEntry): void {
		const mark = markOf(student, entry);
		startMarkEdit(
			student,
			entry,
			mark === undefined ? '' : markText(mark, extraOf(student, entry))
		);
	}

	/**
	 * Take what the open editor holds: a whole number becomes the mark, an empty
	 * editor goes back to unmarked, and anything else is refused and leaves the cell
	 * as it was — so `2.000` never becomes 2. Returns what to tell the teacher
	 * about a refusal, or null when there was nothing to refuse.
	 */
	function commitMarkEdit(): string | null {
		const open = sheet.editing;
		sheet.editing = null;
		if (!open) return null;

		const read = readMarkText(open.value);
		if (read.kind === 'refused') {
			return `“${open.value}” was not stored: a mark is a whole number, like 3, or 2+1 with extra time after the plus, or empty for a cell with no mark.`;
		}
		if (read.kind === 'clear') store.clearMark(open.studentId, open.entryId);
		else return store.setMark(open.studentId, open.entryId, read.mark, read.extra);
		return null;
	}

	/** A refusal belongs to the cell it happened on: moving or editing again drops it. */
	function clearRefusal(): void {
		sheet.refusal = null;
	}

	/** Whether a key event came from a cell's own editor rather than the cell. */
	function isMarkEditor(target: EventTarget | null): boolean {
		return target instanceof HTMLElement && target.dataset.testid === 'mark-editor';
	}

	/**
	 * The grid's keys, handled wherever a keystroke lands in a mark cell — on the
	 * cell itself, or in the editor once it is open — so a key never depends on
	 * which of the two the browser has focused yet.
	 */
	function onMarkKeydown(
		student: StoredStudent,
		entry: BreakdownEntry,
		event: KeyboardEvent
	): void {
		if (event.target !== event.currentTarget && !isMarkEditor(event.target)) return;

		const key = event.key;
		const open = sheet.editing?.studentId === student.id && sheet.editing.entryId === entry.id;

		if (key === 'Escape') {
			if (!open) return;
			event.preventDefault();
			sheet.editing = null;
			focusCell(student.id, entry.id);
			return;
		}

		if (key === 'Enter' || key === 'Tab') {
			sheet.refusal = commitMarkEdit();
			// A refused cell is left where it is, with the keyboard still on it, so
			// the message beside the grid is about the cell in front of the teacher.
			if (sheet.refusal) {
				event.preventDefault();
				focusCell(student.id, entry.id);
				return;
			}
			const next =
				activeCell &&
				step(activeCell, shape, key === 'Enter' ? 'down' : event.shiftKey ? 'previous' : 'next');
			if (
				key === 'Tab' &&
				next &&
				next.studentId === activeCell?.studentId &&
				next.entryId === activeCell.entryId
			) {
				// Tab past the last cell, or Shift+Tab before the first, leaves the grid.
				// The keyboard goes back to the cell first: a closing editor is about to
				// leave the page, and the browser tabs on from wherever focus is.
				focusCell(student.id, entry.id);
				return;
			}
			event.preventDefault();
			moveTo(next);
			return;
		}

		if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
			// An open editor's arrows belong to the caret; the keys move the cursor.
			if (open) return;
			event.preventDefault();
			const move = {
				ArrowUp: 'up',
				ArrowDown: 'down',
				ArrowLeft: 'left',
				ArrowRight: 'right'
			} as const;
			moveTo(activeCell && step(activeCell, shape, move[key]));
			return;
		}

		if (key === 'Delete' || key === 'Backspace') {
			// Backspace in an open editor is deleting a character.
			if (open) return;
			event.preventDefault();
			clearRefusal();
			store.clearMark(student.id, entry.id);
			return;
		}

		if (key === 'F2') {
			// An editor that is already open is where the teacher is typing.
			if (open) return;
			event.preventDefault();
			editMark(student, entry);
			return;
		}

		// A digit, or the plus of an all-extra-time mark, begins a mark, replacing
		// whatever the cell holds. A keystroke that landed in the editor itself is
		// the input's to take, not the grid's.
		if (
			key.length === 1 &&
			/[\d+]/.test(key) &&
			!event.metaKey &&
			!event.ctrlKey &&
			!event.altKey &&
			!isMarkEditor(event.target)
		) {
			event.preventDefault();
			startMarkEdit(student, entry, key);
		}
	}

	/** Leaving the cell — by clicking another one — keeps what the editor holds. */
	function onEditorFocusOut(): void {
		// Only an editor that is still open has anything to take: the focusout that
		// follows a commit the keyboard already made must not undo it.
		if (!sheet.editing) return;
		sheet.refusal = commitMarkEdit();
	}

	/**
	 * Take a block from the clipboard and put it down at the cursor. A paste lands
	 * on the focused cell and bubbles here; `text/html` wins over `text/plain` so
	 * cells holding line breaks keep their rows aligned.
	 */
	function onPaste(event: ClipboardEvent): void {
		const anchor = activeCell;
		if (!anchor || tier === null) return;

		// A name field has its own paste: that text is a name, not a grid.
		const target = event.target instanceof Element ? event.target : null;
		if (target?.closest('[data-rename-field], [data-testid="new-student-name"]')) return;

		const rows = clipboardGrid(event.clipboardData);
		if (rows.length === 0) return;
		event.preventDefault();

		// An open mark editor commits first, so the block lands on the sheet the
		// teacher can see rather than over a value still being typed.
		if (sheet.editing) {
			const refused = commitMarkEdit();
			if (refused) {
				sheet.refusal = refused;
				return;
			}
		}

		clearRefusal();
		store.pasteMarks(
			rows,
			anchor.entryId === null
				? { kind: 'names', studentId: anchor.studentId }
				: { kind: 'marks', studentId: anchor.studentId, entryId: anchor.entryId },
			tier,
			students.map((student) => student.id)
		);
	}

	/** Clicking a band moves the cursor to its first column, on the row it is on. */
	function jumpToBand(band: QuestionBand): void {
		const studentId = activeCell?.studentId;
		const first = band.entries[0];
		if (!studentId || !first) return;
		moveTo({ studentId, entryId: first.id });
	}

	function startAdding(): void {
		sheet.adding = true;
	}

	/**
	 * Enter commits the name and opens the next; a blank Enter or Escape discards
	 * it. Tab commits the name and moves to the new student's first mark, as Tab
	 * moves along a row once marks are being entered.
	 */
	function onAddKeydown(event: KeyboardEvent): void {
		if (event.key === 'Escape') {
			event.preventDefault();
			discardNewStudent();
			return;
		}
		// Tab is only the grid's when there is a mark to land on: the students still
		// to be placed have no columns, so there it leaves the field as usual.
		const tab = event.key === 'Tab' && !event.shiftKey && entries.length > 0;
		if (event.key !== 'Enter' && !tab) return;
		const name = readName(sheet.newName);
		if (!name) {
			// A blank Tab leaves the field as Tab would; its blur closes the row.
			if (tab) return;
			event.preventDefault();
			discardNewStudent();
			return;
		}
		event.preventDefault();
		const before = new Set(students.map((student) => student.id));
		// On one tier there is nowhere else to put them; on two, a name typed on a
		// tier tab joins that tier, so the row they typed stays where they are.
		if (tier === null || store.tierCount === 1) store.addStudent(name);
		else store.pasteNames(sheet.newName, tier);
		sheet.newName = '';
		if (!tab) return;

		sheet.adding = false;
		flushSync();
		const added = students.find((student) => !before.has(student.id));
		const first = entries[0];
		if (added && first) moveTo({ studentId: added.id, entryId: first.id });
	}

	function discardNewStudent(): void {
		sheet.newName = '';
		sheet.adding = false;
	}

	/** Move a student to the other tier: the marks they leave behind are kept, uncounted. */
	function moveStudent(student: StoredStudent): void {
		const from = student.tier;
		if (from === null) return;
		const to: TierIndex = otherTier(from);
		if (!store.setStudentTier(student.id, to)) return;
		toast(`${studentName(student)} moved to ${tierLabel(document, to)}`, {
			description: 'Their marks on the tier they left are kept, not counted.'
		});
	}
</script>

{#snippet addStudentControl()}
	{#if sheet.adding}
		<input
			data-testid="new-student-name"
			{@attach caretAtEnd}
			aria-label="New student name"
			class={cn(CELL_EDITOR, 'w-full')}
			placeholder="First name Surname"
			value={sheet.newName}
			oninput={(event) => (sheet.newName = event.currentTarget.value)}
			onkeydown={onAddKeydown}
			onblur={() => {
				if (sheet.newName.trim() === '') sheet.adding = false;
			}}
		/>
	{:else}
		<Button variant="ghost" size="xs" onclick={startAdding}>
			<UserPlusIcon class="size-3.5" /> Add student
		</Button>
	{/if}
{/snippet}

<GridNotices refusal={sheet.refusal} />

<GridToolbar {tier} {onViewAnalysis} />

{#if tier === null && store.students.length === 0}
	<EmptyClassPanel {tier} onAddOne={startAdding} />
	{#if sheet.adding}
		<div class="max-w-xl">{@render addStudentControl()}</div>
	{/if}
{:else if tier === null}
	<TierNotSet />
	<div class="w-fit">{@render addStudentControl()}</div>
{:else}
	{#if store.students.length === 0}
		<EmptyClassPanel {tier} onAddOne={startAdding} />
	{/if}
	<!-- The grid scrolls inside its own box, so the column heads can freeze at its
	     top as the name column freezes at its left. The heads draw their own bottom
	     line, as a frozen row leaves the table's collapsed border behind. The
	     padding keeps a cell the cursor moves to clear of the frozen heads. -->
	<div
		class="relative max-h-[calc(100dvh-4rem)] overflow-auto rounded-xl border"
		style="scroll-padding-top: {headHeight}px"
		onpaste={onPaste}
		{@attach attachGridRoot}
	>
		<table
			data-slot="table"
			class="w-fit table-fixed caption-bottom text-sm"
			role="grid"
			aria-label="Marksheet grid"
		>
			<!-- The widths every cell obeys: narrow entry columns, a frozen name and
			     progress column, so a paper scrolls sideways only when it must. -->
			<colgroup>
				<col style="width: {COLUMN.name}" />
				<col style="width: {COLUMN.progress}" />
				{#each entries as entry (entry.id)}
					<col style="width: {COLUMN.entry}" />
				{/each}
				<col style="width: 4rem" />
				{#if hasGrades}
					<col style="width: 3rem" />
					<col style="width: 5rem" />
				{/if}
			</colgroup>
			<thead
				data-slot="table-header"
				class="sticky top-0 z-30 bg-background shadow-[0_1px_0_var(--border)] [&_tr]:border-b"
				bind:offsetHeight={headHeight}
			>
				{#if bands.length > 0}
					<BandHeaderRow
						{bands}
						{warnings}
						cursorEntryId={sheet.cursor?.entryId ?? null}
						onJump={jumpToBand}
						endColumns={hasGrades ? 3 : 1}
					/>
				{/if}
				<Table.Row role="row" class="hover:bg-transparent">
					<StudentColumnHead sort={gridSort} onSort={setSort} />
					<SortableHead
						label="Progress"
						class={FROZEN_PROGRESS}
						style={PROGRESS_PIN}
						direction={directionFor({ kind: 'progress' })}
						onSort={() => setSort(nextSort(gridSort, { kind: 'progress' }))}
					/>
					{#each entries as entry (entry.id)}
						<EntryColumnHead
							{entry}
							active={sheet.cursor?.entryId === entry.id}
							direction={directionFor({ kind: 'entry', entryId: entry.id })}
							onSort={(direction) =>
								setSort(
									direction ? { key: { kind: 'entry', entryId: entry.id }, direction } : null
								)}
						/>
					{/each}
					<SortableHead
						label="Total"
						class="border-l-2"
						direction={directionFor({ kind: 'total' })}
						onSort={() => setSort(nextSort(gridSort, { kind: 'total' }))}
					/>
					{#if hasGrades}
						<Table.Head class="px-1 text-center text-xs">Grade</Table.Head>
						<Table.Head class="px-1 text-center text-xs">To next</Table.Head>
					{/if}
				</Table.Row>
			</thead>
			<Table.Body>
				{#each students as student (student.id)}
					{@const name = studentName(student)}
					{@const progress = progressOf(marks[student.id], entries)}
					<Table.Row
						role="row"
						data-testid="student-row"
						data-student-id={student.id}
						class={cn(
							'group',
							activeCell?.studentId === student.id && 'bg-muted/50 hover:bg-muted/50',
							student.absent && 'text-muted-foreground'
						)}
					>
						<NameCell
							{student}
							surnameFirst={gridSort?.key.kind === 'surname'}
							active={isActiveCell(student.id, null)}
							onSelect={() => selectCell(student.id, null)}
							onMove={(move) => moveTo(activeCell && step(activeCell, shape, move))}
							onMoveTier={tiered ? () => moveStudent(student) : undefined}
							moveLabel={tiered ? tierLabel(document, otherTier(tier)) : undefined}
						/>
						<Table.Cell
							data-testid="progress-cell"
							class={cn(
								FROZEN_PROGRESS,
								'px-1 text-center text-xs text-muted-foreground tabular-nums'
							)}
							style={PROGRESS_PIN}
						>
							{student.absent ? 'absent' : `${progress.marked}/${progress.total}`}
						</Table.Cell>
						{#each entries as entry (entry.id)}
							{@const mark = markOf(student, entry)}
							{@const overMax = mark !== undefined && isOverMax(mark, entry)}
							{@const extra = extraOf(student, entry)}
							<Table.Cell
								role="gridcell"
								data-testid="mark-cell"
								data-student-id={student.id}
								data-entry-id={entry.id}
								tabindex={isActiveCell(student.id, entry.id) ? 0 : -1}
								aria-invalid={overMax ? 'true' : undefined}
								style={CELL_REVEAL}
								class={cn(
									'border-l px-0.5 py-1 text-center tabular-nums',
									// Marks gained in extra time, in the other pen, are tinted blue. An
									// over-max mark keeps its red text, so only the tint is applied to it.
									extra > 0 && EXTRA_TIME_BG,
									extra > 0 && !overMax && EXTRA_TIME_TEXT,
									// A mark above what the entry offers is kept and shown as the
									// typo it is, never clamped into a mark nobody gave.
									overMax && 'font-semibold text-destructive',
									isActiveCell(student.id, entry.id) && selectedCell,
									student.absent && 'bg-muted/40'
								)}
								onclick={() => selectCell(student.id, entry.id)}
								ondblclick={(event) => {
									// A double-click in an open editor selects what is in it.
									if ((event.target as Element).closest('input')) return;
									editMark(student, entry);
								}}
								onkeydown={(event) => onMarkKeydown(student, entry, event)}
							>
								{#if sheet.editing?.studentId === student.id && sheet.editing.entryId === entry.id}
									<input
										data-testid="mark-editor"
										{@attach caretAtEnd}
										aria-label={`Mark for ${name} on ${entryName(entry)}`}
										class="m-0 block w-full min-w-0 appearance-none rounded-none border-0 bg-transparent p-0 text-center tabular-nums shadow-none outline-none ring-0"
										value={sheet.editing.value}
										oninput={(event) => {
											if (sheet.editing) sheet.editing.value = event.currentTarget.value;
										}}
										onfocusout={onEditorFocusOut}
									/>
								{:else}
									<!-- A cell with extra time reads as it is typed, standard part then the
										     extra part: copied from here it pastes back as the same mark. -->
									{#if mark !== undefined && extra > 0}{mark - extra}<sup
											class="ml-px text-[10px]"
											title="{extra} gained in extra time">+{extra}</sup
										>{:else}{mark ?? ''}{/if}
								{/if}
							</Table.Cell>
						{/each}
						{@const grade = graded.get(student.id)}
						<Table.Cell
							data-testid="total-cell"
							data-student-id={student.id}
							class={cn(
								'border-l-2 px-1 text-center tabular-nums',
								grade?.kind === 'partial' && 'text-muted-foreground italic'
							)}
						>
							{#if grade?.kind === 'complete' || grade?.kind === 'partial'}{grade.total}{@const extraTotal =
									document
										? studentExtraTotal(document, student.id)
										: 0}{#if extraTotal > 0}<!-- Worded, never `+n` (how a mark cell reads extra time) and inline, so it copies as one cell. -->
									<span class={cn('text-[10px]', EXTRA_TIME_TEXT)}>&nbsp;{extraTotal} extra</span
									>{/if}{/if}
						</Table.Cell>
						{#if hasGrades}
							<Table.Cell
								data-testid="grade-cell"
								data-student-id={student.id}
								class={cn(
									'px-1 text-center font-semibold',
									grade?.kind === 'partial' && 'font-normal text-muted-foreground italic'
								)}
								title={grade?.kind === 'partial' ? 'Provisional: not every mark is in' : undefined}
							>
								{#if (grade?.kind === 'complete' || grade?.kind === 'partial') && grade.grade}{grade
										.grade.label}{grade.kind === 'partial'
										? '*'
										: ''}{:else if grade?.kind === 'over-max'}<span class="text-destructive">!</span
									>{/if}
							</Table.Cell>
							<Table.Cell
								data-testid="to-next-cell"
								data-student-id={student.id}
								class={cn(
									'px-1 text-center text-xs tabular-nums',
									grade?.kind === 'partial' && 'text-muted-foreground italic'
								)}
							>
								{#if grade?.kind === 'partial' && grade.grade}so far{:else if (grade?.kind === 'complete' || grade?.kind === 'partial') && grade.grade}{toNextText(
										grade.grade
									)}{/if}
							</Table.Cell>
						{/if}
					</Table.Row>
				{:else}
					{#if tiered && store.students.length > 0}
						<Table.Row role="row" class="hover:bg-transparent">
							<Table.Cell
								role="gridcell"
								colspan={entries.length + (hasGrades ? 5 : 3)}
								class="px-3 py-6 text-sm text-muted-foreground"
							>
								{#if store.studentsWithoutTier().length > 0}
									No students on {tierLabel(document, tier)} yet. Set tiers on the Tier not set tab.
								{:else}
									No students on {tierLabel(document, tier)} yet. Move a student here from
									{tierLabel(document, otherTier(tier))} with the ⇄ button.
								{/if}
							</Table.Cell>
						</Table.Row>
					{/if}
				{/each}
				<Table.Row role="row" class="hover:bg-transparent">
					<Table.Cell role="gridcell" class={cn(NAME_COLUMN, 'p-1')}>
						{@render addStudentControl()}
					</Table.Cell>
					<Table.Cell colspan={entries.length + (hasGrades ? 3 : 1)} role="gridcell" />
				</Table.Row>
			</Table.Body>
			<FacilityFooter {tier} {onViewAnalysis} />
		</table>
	</div>
{/if}

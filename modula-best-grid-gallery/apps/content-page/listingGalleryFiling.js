/**
 * Filing galleries in gallery folders from the Content page: which galleries
 * a drag or a selection moves, where Move to folder can send them, and the
 * message after a move. The move itself is the folders library's (the
 * organizer's `move()`); these rules only pick its input and word its result.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import { listingSelectionItemId } from './listingSelection';

/**
 * @typedef {Object} FolderMoveTarget The organizer's `moveTargets()` entry.
 * @property {'uncategorized'|number} view  Unfiled or a folder id.
 * @property {string}                 label The folder's name, or the scope's no-folder label.
 * @property {number}                 depth Nesting level, 0 at the root.
 */

/**
 * Only galleries are filed (dragged onto a folder, Move to folder), and a
 * trashed one is not listed in a folder.
 *
 * @param {Object|null|undefined} row Listing row.
 * @return {boolean} Whether the row is a gallery that can be filed.
 */
export function isFileableGalleryRow(row) {
	return row?.type === 'gallery' && row.status !== 'trash';
}

/**
 * The galleries among the given rows, as the organizer's object ids. Ones the
 * user may not edit stay in: the server skips them and the message counts them.
 *
 * @param {Object[]} rows Listing rows.
 * @return {number[]} Gallery ids, in row order.
 */
export function getMovableGalleryIds(rows) {
	return rows.filter(isFileableGalleryRow).map((row) => Number(row.id));
}

/**
 * What a drag that starts on `row` moves: the selection's galleries when the
 * row is selected, else the row alone.
 *
 * @param {Object}   row       The dragged row.
 * @param {string[]} selection Selected row ids.
 * @param {Object[]} pageRows  The page's rows.
 * @return {number[]} Gallery ids in page order; empty when the row cannot be dragged.
 */
export function getDraggedGalleryIds(row, selection, pageRows) {
	if (!isFileableGalleryRow(row)) {
		return [];
	}
	const isSelected = (candidate) =>
		selection.includes(listingSelectionItemId(candidate));
	return isSelected(row)
		? getMovableGalleryIds(pageRows.filter(isSelected))
		: [Number(row.id)];
}

/**
 * Move to folder's choices: Unfiled first, then the tree, as the organizer
 * lists them, without the view the table shows, and narrowed by the typed text.
 *
 * @param {FolderMoveTarget[]}           targets   The organizer's `moveTargets()`.
 * @param {string}                       query     Typed in the menu's search field.
 * @param {'all'|'uncategorized'|number} shownView The folder view the table shows.
 * @return {FolderMoveTarget[]} The targets to offer.
 */
export function filterFolderTargets(targets, query, shownView) {
	const needle = query.trim().toLowerCase();
	return targets.filter(
		(target) =>
			target.view !== shownView &&
			target.label.toLowerCase().includes(needle)
	);
}

/**
 * The toast after a move: "3 galleries moved to “Weddings”." (or “Not in a folder”), and how many
 * the server skipped ("1 could not be moved.").
 *
 * @param {{ view: 'uncategorized'|number, label: string, moved: number[], skipped: number[] }} report The organizer's move report.
 * @return {string} The message.
 */
export function formatGalleryMoveToast(report) {
	const moved = report.moved.length;
	const skipped = report.skipped.length;
	// The organizer names the destination: a folder, or the gallery scope's
	// no-folder label ("Not in a folder"), which this page does not repeat.
	const movedMessage = sprintf(
		/* translators: 1: number of galleries, 2: folder name, or the name of the galleries in no folder. */
		_n(
			'%1$d gallery moved to “%2$s”.',
			'%1$d galleries moved to “%2$s”.',
			moved,
			'modula-best-grid-gallery'
		),
		moved,
		report.label
	);
	if (0 === skipped) {
		return movedMessage;
	}
	// The server skips a gallery it refuses or no longer finds, without saying which.
	const skippedMessage = sprintf(
		/* translators: %d: number of galleries the server did not move. */
		_n(
			'%d could not be moved.',
			'%d could not be moved.',
			skipped,
			'modula-best-grid-gallery'
		),
		skipped
	);
	return sprintf(
		/* translators: 1: what moved, 2: what was skipped. */
		__('%1$s %2$s', 'modula-best-grid-gallery'),
		movedMessage,
		skippedMessage
	);
}

/**
 * The toast after Undo.
 *
 * @param {{ restored: number[] }} result The organizer's `undo()` result.
 * @return {string} "3 galleries put back."
 */
export function formatGalleryUndoToast(result) {
	const restored = result.restored.length;
	return sprintf(
		/* translators: %d: number of galleries. */
		_n(
			'%d gallery put back.',
			'%d galleries put back.',
			restored,
			'modula-best-grid-gallery'
		),
		restored
	);
}

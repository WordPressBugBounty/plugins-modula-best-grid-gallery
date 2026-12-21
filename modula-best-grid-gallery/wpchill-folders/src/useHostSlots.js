/**
 * Host slots in the Media Library sidebar: each host section's rows (through
 * `useHostSectionRows`), what the chosen host row shows and the header note
 * of the chosen media folder, and the host's add, remove and Undo. The
 * sidebar owns the view, the messages and the grid; this keeps the host
 * requests together.
 */
import { useCallback, useEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import {
	acceptingRows,
	headerNoteRequest,
	hostOperationMessage,
	hostOperationRequest,
	hostRowRequest,
	hostRowsRequest,
	hostUndoMessage,
	hostUndoRequest,
	isHostRowGone,
	parseHostView,
} from './hostSlots';
import { restErrorMessage } from './folderTreeCrud';
import { useHostSectionRows } from './useHostSectionRows';

const NO_ROWS = [];

/**
 * @param {Array}  rows  Host rows from REST.
 * @param {string} rowId
 * @return {Object|null} The row, wherever it nests.
 */
function findRow(rows, rowId) {
	for (const row of rows) {
		if (String(row.id) === rowId) {
			return row;
		}
		const found = findRow(row.children ?? NO_ROWS, rowId);
		if (found) {
			return found;
		}
	}
	return null;
}

/**
 * @param {Object}   args
 * @param {Array}    args.definitions  Host section definitions (none in the media modal).
 * @param {unknown}  args.selected     The view open now.
 * @param {boolean}  args.headerNotes  Whether a host registered a header note.
 * @param {Object}   [args.tileNotes]  Thumbnail notes (`createTileNotes`), refreshed after a change.
 * @param {Function} args.onError      Receives a message to show.
 * @param {Function} args.onMessage    Receives `{ message, undo? }`.
 * @param {Function} args.onRowChanged Called after a change to the chosen row's objects (reload the grid).
 * @return {Object} Sections for the sidebar model (with each one's search), the chosen row, `goneView` (the chosen host row's view once its host said it is gone or not this user's, else null), the header note, selection actions (`addTargets` and `findAddRows( sectionId, query )` for the "Add to …" menus), `searchSection( sectionId, query )` and operations.
 */
export function useHostSlots({
	definitions,
	selected,
	headerNotes,
	tileNotes = null,
	onError,
	onMessage,
	onRowChanged,
}) {
	const {
		sections,
		rowsBySection,
		searchBySection,
		searchSection,
		refreshSection,
	} = useHostSectionRows(definitions, onError);
	// `{ view, payload, gone }` of the chosen host row once answered: `payload`
	// null when it could not be read, `gone` when the host says it is gone.
	const [chosen, setChosen] = useState(null);
	// `{ view, note }` of the chosen media folder.
	const [headerNote, setHeaderNote] = useState(null);

	const loadChosen = useCallback(
		async (view) => {
			const parsed = parseHostView(view);
			try {
				const payload = await apiFetch(
					hostRowRequest(parsed.sectionId, parsed.rowId)
				);
				setChosen({ view, payload, gone: false });
			} catch (err) {
				setChosen({ view, payload: null, gone: isHostRowGone(err) });
				onError(
					restErrorMessage(
						err,
						__('Could not open this row.', 'modula-best-grid-gallery')
					)
				);
			}
		},
		[onError]
	);

	useEffect(() => {
		tileNotes?.reportErrorsTo((err) =>
			onError(
				restErrorMessage(
					err,
					__(
						'Could not load the notes under the files.',
						'modula-best-grid-gallery'
					)
				)
			)
		);
	}, [tileNotes, onError]);

	useEffect(() => {
		if (parseHostView(selected)) {
			loadChosen(selected);
		}
	}, [selected, loadChosen]);

	useEffect(() => {
		if (!headerNotes || !Number.isInteger(selected) || selected <= 0) {
			return undefined;
		}
		let current = true;
		apiFetch(headerNoteRequest(selected))
			.then((payload) => {
				if (current) {
					setHeaderNote({
						view: selected,
						note: payload?.note ?? null,
					});
				}
			})
			.catch((err) => {
				if (current) {
					onError(
						restErrorMessage(
							err,
							__(
								'Could not load the note for this folder.',
								'modula-best-grid-gallery'
							)
						)
					);
				}
			});
		return () => {
			current = false;
		};
	}, [headerNotes, selected, onError]);

	const chosenParsed = parseHostView(selected);
	const chosenSection = chosenParsed
		? definitions.find(
				(definition) => definition.id === chosenParsed.sectionId
			)
		: null;
	const hostRow =
		chosenSection && chosen?.view === selected && chosen.payload
			? { section: chosenSection, payload: chosen.payload }
			: null;

	// A section that searches keeps its menu even when no listed row takes
	// files: its search reaches the rows past the listed ones.
	const addTargets = sections
		.filter((section) => section.canAdd && Array.isArray(section.rows))
		.map((section) => ({
			sectionId: section.id,
			label: section.addLabel,
			rows: acceptingRows(section.rows),
			searchLabel: section.canSearch ? section.searchLabel : '',
		}))
		.filter((target) => target.rows.length > 0 || target.searchLabel);

	/**
	 * The rows of a section that take files, as its host finds them for an
	 * "Add to …" menu's search. A failure is reported and finds nothing.
	 *
	 * @param {string} sectionId
	 * @param {string} query     Non-blank search text.
	 * @return {Promise<Array>} `{ rowId, label, depth }` rows.
	 */
	const findAddRows = useCallback(
		async (sectionId, query) => {
			try {
				const payload = await apiFetch(
					hostRowsRequest(sectionId, query)
				);
				return acceptingRows(
					Array.isArray(payload?.rows) ? payload.rows : NO_ROWS
				);
			} catch (err) {
				onError(
					restErrorMessage(
						err,
						__('Could not search this section.', 'modula-best-grid-gallery')
					)
				);
				return NO_ROWS;
			}
		},
		[onError]
	);

	const removeLabel =
		hostRow?.payload.removable && chosenSection.canRemove
			? chosenSection.removeLabel
			: '';

	/**
	 * After a change: the section's counts, the chosen row's objects and
	 * the thumbnail notes on screen.
	 *
	 * @param {string} sectionId
	 * @param {string} rowId
	 * @return {Promise<void>}
	 */
	const afterChange = async (sectionId, rowId) => {
		await refreshSection(sectionId);
		const open = parseHostView(selected);
		if (open?.sectionId === sectionId && open.rowId === rowId) {
			await loadChosen(selected);
			onRowChanged();
		}
		tileNotes?.refresh(document);
	};

	const undo = async (sectionId, rowId, token) => {
		try {
			await apiFetch(hostUndoRequest(sectionId, rowId, token));
		} catch (err) {
			onError(
				restErrorMessage(
					err,
					__('Could not undo the change.', 'modula-best-grid-gallery')
				)
			);
			return;
		}
		await afterChange(sectionId, rowId);
		onMessage({ message: hostUndoMessage() });
	};

	/**
	 * Adds files to a host row, or removes them from it, and says what
	 * happened (with Undo when the host can undo it).
	 *
	 * @param {'add'|'remove'} operation
	 * @param {string}         sectionId
	 * @param {string}         rowId
	 * @param {number[]}       objectIds
	 * @param {string}         [rowLabel] The row's label when the caller knows it (a row a menu search found).
	 * @return {Promise<void>}
	 */
	const runOperation = async (
		operation,
		sectionId,
		rowId,
		objectIds,
		rowLabel = ''
	) => {
		if (objectIds.length === 0) {
			return;
		}
		let result;
		try {
			result = await apiFetch(
				hostOperationRequest(operation, sectionId, rowId, objectIds)
			);
		} catch (err) {
			onError(
				restErrorMessage(
					err,
					operation === 'add'
						? __('Could not add the files.', 'modula-best-grid-gallery')
						: __('Could not remove the files.', 'modula-best-grid-gallery')
				)
			);
			return;
		}
		await afterChange(sectionId, rowId);
		const row =
			findRow(rowsBySection[sectionId] ?? NO_ROWS, rowId) ??
			findRow(searchBySection[sectionId]?.rows ?? NO_ROWS, rowId);
		const token = result?.undo ?? null;
		onMessage({
			message: hostOperationMessage({
				operation,
				count: objectIds.length,
				rowLabel:
					rowLabel || (row?.label ?? hostRow?.payload.title ?? ''),
				result,
			}),
			undo:
				token === null
					? undefined
					: () => undo(sectionId, rowId, token),
		});
	};

	return {
		sections,
		hostRow,
		goneView: chosen?.view === selected && chosen.gone ? selected : null,
		headerNote: headerNote?.view === selected ? headerNote.note : null,
		addTargets,
		findAddRows,
		removeLabel,
		searchSection,
		addFiles: (sectionId, rowId, objectIds, rowLabel) =>
			runOperation('add', sectionId, rowId, objectIds, rowLabel),
		removeFiles: (objectIds) =>
			chosenParsed
				? runOperation(
						'remove',
						chosenParsed.sectionId,
						chosenParsed.rowId,
						objectIds
					)
				: Promise.resolve(),
	};
}

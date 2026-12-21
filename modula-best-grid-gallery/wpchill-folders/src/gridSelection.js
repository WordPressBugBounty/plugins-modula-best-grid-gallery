/**
 * WordPress's Media Library grid selection, as the selection bar uses it.
 * The grid stays WordPress's: its Manage frame holds the `selection` and
 * `library` collections and the select mode ("Bulk select").
 *
 * In select mode WordPress's toolbar has its own Cancel and delete buttons.
 * The selection bar carries them instead (folders-testing-945 ticket 22): it
 * mirrors each delete button WordPress shows, with WordPress's own label, and
 * clicks WordPress's button to run it, so WordPress's confirmation, trash
 * setting and per-file delete rights decide what happens. The buttons stay in
 * the DOM, marked with MIRRORED_ATTRIBUTE, which the page's stylesheet hides
 * while the bar is on screen.
 */

const EVENTS = 'add remove reset';
const MODE_EVENTS = 'select:activate select:deactivate';

/**
 * WordPress's select-mode delete buttons, by their toolbar ids
 * (`wp.media.view.AttachmentsBrowser.createToolbar`): Move to Trash (or
 * Delete permanently without the media trash, Restore from Trash in the
 * trash) and, with the media trash in the trash, Delete permanently.
 */
const DELETE_BUTTON_IDS = [
	'deleteSelectedButton',
	'deleteSelectedPermanentlyButton',
];

// Every WordPress button the selection bar stands in for: the delete buttons and Bulk select / Cancel.
const MIRRORED_BUTTON_IDS = ['selectModeToggleButton', ...DELETE_BUTTON_IDS];

export const MIRRORED_ATTRIBUTE = 'data-wpchill-folders-mirrored';

/**
 * @typedef {Object} SelectionAction
 * @property {string} id    WordPress's toolbar id of the button.
 * @property {string} label WordPress's label for it now.
 */

/**
 * @typedef {Object} GridSelectionState
 * @property {number}            count     Files selected.
 * @property {number}            loaded    Files the grid has loaded (what Select all can reach).
 * @property {boolean}           selecting Whether the grid is in select mode.
 * @property {SelectionAction[]} actions   The delete buttons WordPress shows in select mode now.
 */

/**
 * @param {Object|null|undefined} frame wp.media Manage frame.
 * @param {string}                key   State attribute.
 * @return {Object|null} The collection, or null.
 */
function stateCollection(frame, key) {
	const collection = frame?.state?.()?.get?.(key);
	return collection && Array.isArray(collection.models) ? collection : null;
}

/**
 * @param {Object|null|undefined} frame wp.media Manage frame.
 * @param {string}                id    Toolbar id.
 * @return {Object|null} WordPress's button view (`el`, `model`), or null.
 */
function toolbarButton(frame, id) {
	const button = frame?.content?.get?.()?.toolbar?.get?.(id);
	return button?.el && button?.model ? button : null;
}

/**
 * @param {Object|null|undefined} frame wp.media Manage frame of upload.php.
 * @return {Object} WordPress's delete buttons that exist on this grid.
 */
function deleteButtons(frame) {
	return DELETE_BUTTON_IDS.map((id) => ({
		id,
		button: toolbarButton(frame, id),
	})).filter(({ button }) => button !== null);
}

/**
 * @param {Object|null|undefined} frame wp.media Manage frame of upload.php.
 * @return {boolean} Whether the grid is in select mode.
 */
function isSelecting(frame) {
	return (
		typeof frame?.isModeActive === 'function' &&
		frame.isModeActive('select') === true
	);
}

/**
 * @param {Object|null|undefined} frame wp.media Manage frame of upload.php.
 * @return {SelectionAction[]} The delete buttons WordPress shows now.
 */
function shownActions(frame) {
	if (!isSelecting(frame)) {
		return [];
	}
	// WordPress hides a delete button that does not apply with its `hidden` class.
	return deleteButtons(frame)
		.filter(({ button }) => !button.el.classList.contains('hidden'))
		.map(({ id, button }) => ({
			id,
			label: String(button.model.get('text') ?? ''),
		}));
}

/**
 * @param {Object|null|undefined} frame wp.media Manage frame of upload.php.
 * @return {Object} The grid selection.
 */
export function gridSelection(frame) {
	const selection = () => stateCollection(frame, 'selection');
	const library = () => stateCollection(frame, 'library');

	/** @return {GridSelectionState} The selection now. */
	const read = () => ({
		count: selection()?.length ?? 0,
		loaded: library()?.length ?? 0,
		selecting: isSelecting(frame),
		actions: shownActions(frame),
	});

	return {
		/**
		 * Calls `onChange` now and whenever the selection, the loaded files,
		 * the select mode or a delete button change.
		 *
		 * @param {(state: GridSelectionState) => void} onChange Listener.
		 * @return {Function} Unsubscribe.
		 */
		subscribe(onChange) {
			const notify = () => onChange(read());
			const sources = [
				...[selection(), library()]
					.filter(Boolean)
					.map((emitter) => ({ emitter, events: EVENTS })),
				// A label changes with the trash filter.
				...deleteButtons(frame).map(({ button }) => ({
					emitter: button.model,
					events: 'change',
				})),
			];
			// WordPress's own buttons listen to the mode first, so they are settled when this reads them.
			if (typeof frame?.on === 'function') {
				sources.push({ emitter: frame, events: MODE_EVENTS });
			}
			sources.forEach(({ emitter, events }) =>
				emitter.on(events, notify, null)
			);
			notify();
			return () =>
				sources.forEach(({ emitter, events }) =>
					emitter.off(events, notify, null)
				);
		},

		/**
		 * Marks WordPress's select-mode buttons the bar stands in for, so the
		 * page's stylesheet can hide them. They stay in the DOM and keep their
		 * handlers; WordPress's re-renders keep the attribute.
		 *
		 * @return {Function} Removes the marks.
		 */
		markMirroredButtons() {
			const elements = MIRRORED_BUTTON_IDS.map(
				(id) => toolbarButton(frame, id)?.el
			).filter(Boolean);
			elements.forEach((element) =>
				element.setAttribute(MIRRORED_ATTRIBUTE, '')
			);
			return () =>
				elements.forEach((element) =>
					element.removeAttribute(MIRRORED_ATTRIBUTE)
				);
		},

		/** Selects every file the grid has loaded. */
		selectAll() {
			const models = library()?.models;
			if (!models) {
				return;
			}
			selection()?.add(models);
			// WordPress's tiles announce a selection change so its delete buttons enable; do the same.
			frame?.trigger?.('selection:toggle');
		},

		/**
		 * Runs one of WordPress's select-mode delete buttons by clicking it:
		 * its own handler confirms, checks each file's delete right, and ends
		 * select mode when done. An id it does not show does nothing.
		 *
		 * @param {string} id Toolbar id from `actions`.
		 */
		runAction(id) {
			const shown = shownActions(frame).some(
				(action) => action.id === id
			);
			if (!shown) {
				return;
			}
			const button = toolbarButton(frame, id);
			// WordPress refreshes the disabled state on its own events only; read the selection now.
			button.toggleDisabled?.();
			button.el.click();
		},

		/** Leaves select mode as WordPress's own Cancel does; that clears the selection. */
		cancel() {
			if (typeof frame?.deactivateMode !== 'function') {
				return;
			}
			frame.deactivateMode('select').activateMode('edit');
		},

		/** @return {number[]} Selected attachment ids, in selection order. */
		selectedIds() {
			return (selection()?.models ?? [])
				.map((model) => Number(model.id))
				.filter((id) => Number.isInteger(id) && id > 0);
		},
	};
}

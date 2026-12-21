/**
 * The parts sidebar row menus are built from: an item, an item only when the
 * sidebar has its action, the host's row actions, and the folder items every
 * folder-like row offers. Shared by the organizer's own menus
 * (rowMenuGroups.js) and the `rowMenuGroup` entries a host registers, so an
 * entry's items look and behave like the organizer's. Pure.
 */
import { __ } from '@wordpress/i18n';

/**
 * @param {string}   key
 * @param {string}   label
 * @param {Function} onSelect
 * @param {Object}   [extra]
 * @return {import('./rowMenuGroups').RowMenuItem} Item.
 */
export const item = (key, label, onSelect, extra = {}) => ({
	key,
	label,
	onSelect,
	...extra,
});

/**
 * @param {Function|undefined} action
 * @param {Function}           build  Receives the action, returns the item (or group).
 * @return {Array} The item (or group) when the sidebar has the action, else none.
 */
export const optional = (action, build) =>
	typeof action === 'function' ? [build(action)] : [];

/**
 * @param {Array<{ id: string, label: string }>} hostActions
 * @param {Object}                               actions     `RowMenuActions`.
 * @param {string}                               slot
 * @param {string|number}                        targetId
 * @return {Array} Host-registered row actions.
 */
export const hostItems = (hostActions, actions, slot, targetId) =>
	(hostActions || []).map((hostAction) =>
		item(`host:${hostAction.id}`, hostAction.label, () =>
			actions.runHostAction(slot, hostAction.id, targetId)
		)
	);

/**
 * @param {Object} row     A media folder or storage-residence folder row.
 * @param {Object} actions `RowMenuActions`.
 * @return {Object} New subfolder.
 */
export const newSubfolderItem = (row, actions) =>
	item('new-subfolder', __('New subfolder', 'modula-best-grid-gallery'), () =>
		actions.createChild(row.view)
	);

/**
 * @param {Object} row     A media folder or storage-residence folder row.
 * @param {Object} actions `RowMenuActions`.
 * @return {Object} Rename.
 */
export const renameItem = (row, actions) =>
	item('rename', __('Rename', 'modula-best-grid-gallery'), () =>
		actions.rename(row.view, row.label)
	);

/**
 * @param {Object} row
 * @param {Object} actions `RowMenuActions`.
 * @return {Object} Delete; the sidebar asks before it deletes.
 */
export const deleteItem = (row, actions) =>
	item(
		'delete',
		__('Delete', 'modula-best-grid-gallery'),
		() => actions.remove(row.view, row.label),
		{ destructive: true }
	);

/**
 * An action on the selected files: offered while nothing is selected, but
 * disabled, with the hint.
 *
 * @param {boolean|undefined} hasSelection Whether the action's files are selected.
 * @return {Object} The item's `disabled` and `description`.
 */
export function selectionState(hasSelection) {
	if (hasSelection !== true) {
		return {
			disabled: true,
			description: __('Select files first', 'modula-best-grid-gallery'),
		};
	}
	return { disabled: false };
}

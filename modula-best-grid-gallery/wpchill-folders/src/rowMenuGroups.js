/**
 * What each sidebar row's ⋮ menu offers, by row kind. The sidebar passes the
 * actions it can run; an optional action it leaves out (colours and duplicate
 * in a host scope's organizer) is not offered. Pure: the menu component draws
 * the groups.
 *
 * The organizer owns the menus of All files, Unfiled and a media folder.
 * `rowMenuGroup` entries of the client registry (ADR 0062, part 6) give the
 * menus of the row kinds it has none for (storage's connections, prefixes,
 * objects and storage-residence folders), and may add items to a media
 * folder's first group (`folderItems`). Storage's entry is the host's
 * (paid-code-to-pro 29); the library compiles none of it.
 */
import { __ } from '@wordpress/i18n';
import { colorMenuGroup } from './colorMenuGroup';
import { ROW_ACTION_SLOT_MEDIA_FOLDER } from './rowActions';
import {
	deleteItem,
	hostItems,
	item,
	newSubfolderItem,
	optional,
	renameItem,
	selectionState,
} from './rowMenuItems';

/**
 * @typedef {Object} RowMenuItem
 * @property {string}   key           Unique in the menu.
 * @property {string}   label         Item text.
 * @property {Function} onSelect      Runs the action.
 * @property {boolean}  [destructive] Drawn in the danger colour.
 * @property {boolean}  [disabled]    Shown but not available.
 * @property {string}   [description] Second line under the label (why it is disabled).
 */

/**
 * @typedef {Object} RowMenuGroup
 * @property {string}                                                         [label]  Heads the group ("Color").
 * @property {'swatches'}                                                     [layout] One row of colour swatches (`colorMenuGroup`) instead of a list.
 * @property {Array<RowMenuItem|import('./colorMenuGroup').ColorSwatchEntry>} items    The group's entries, in order.
 */

/**
 * A `rowMenuGroup` entry of the client registry.
 *
 * @typedef {Object} RowMenuEntry
 * @property {'rowMenuGroup'}           slot          The registry slot.
 * @property {string}                   id            Unique in the slot.
 * @property {Object<string, Function>} [rows]        By row kind the organizer has no menu for: `(row, actions)` returns that row's `RowMenuGroup[]`.
 * @property {Function}                 [folderItems] `(row, actions)`: `RowMenuItem[]` added to a media folder's first group.
 */

/**
 * @typedef {Object} RowMenuActions
 * @property {Function}                             [moveSelected]          `(view)`: file the selected files there; a folder scope's sidebar has no selection of its own.
 * @property {Function}                             createChild             `(folderId)`.
 * @property {Function}                             rename                  `(folderId, name)`.
 * @property {Function}                             remove                  `(folderId, name)`: asks before deleting.
 * @property {Function}                             createOnConnection      `(groupId)`.
 * @property {Function}                             runHostAction           `(slot, actionId, targetId)`.
 * @property {Array<{ id: string, label: string }>} mediaFolderHostActions  Host actions for media folder rows.
 * @property {Array<{ id: string, label: string }>} remotePrefixHostActions Host actions for storage prefix rows.
 * @property {Function}                             [offload]               `(folderId, connectionId)`; with a storage connection.
 * @property {Array<{ id: string, label: string }>} [offloadConnections]    Where `offload` may queue; one item each when there are several.
 * @property {Function}                             [onload]                `(folderId)`; with storage.
 * @property {Function}                             [setColor]              `(folderId, color)`; media folders only.
 * @property {Function}                             [duplicate]             `(folderId)`; media folders only.
 * @property {Function}                             [addAsMediaFolder]      `(groupId, prefixKey)`; with storage.
 * @property {Function}                             [ingest]                `({ groupId, key })`.
 * @property {Function}                             [offloadSelection]      `(connectionId)`: asks, then offloads the checked files there; with a connection, not in a storage view.
 * @property {Function}                             [offloadLibrary]        `(connectionId)`: asks, then queues the entire-library offload there; with the storage capability.
 * @property {Function}                             [uningest]              `(connectionId)`: asks, then removes the checked ingested files from the Media Library; with storage, not in the media modal or a storage view.
 * @property {Function}                             [deleteFromBucket]      `(connectionId)`: asks, then deletes the checked ingested files from the bucket and WordPress; as `uningest`.
 * @property {boolean}                              [hasMoveSelection]      Files are selected for `moveSelected`: Move selected here is enabled.
 * @property {boolean}                              [hasSelection]          Files are checked: the selection's storage actions are enabled.
 * @property {boolean}                              [storageBusy]           A storage action runs: the connection's storage actions are disabled.
 */

/**
 * @param {Object}         row     A media folder or Unfiled row.
 * @param {RowMenuActions} actions
 * @return {RowMenuItem[]} Move selected here, when the sidebar has a selection to move.
 */
const moveSelectedItems = (row, actions) =>
	optional(actions.moveSelected, (moveSelected) =>
		item(
			'move-selected',
			__('Move selected here', 'modula-best-grid-gallery'),
			() => moveSelected(row.view),
			selectionState(actions.hasMoveSelection)
		)
	);

/**
 * @param {Object}         row
 * @param {RowMenuActions} actions
 * @param {RowMenuEntry[]} entries Registered `rowMenuGroup` entries.
 * @return {RowMenuGroup[]} Media folder menu.
 */
function folderMenu(row, actions, entries) {
	const id = row.view;
	const added = entries.flatMap((entry) =>
		typeof entry.folderItems === 'function'
			? entry.folderItems(row, actions)
			: []
	);
	return [
		{
			items: [
				newSubfolderItem(row, actions),
				renameItem(row, actions),
				...moveSelectedItems(row, actions),
				...added,
			],
		},
		...optional(actions.setColor, (setColor) =>
			colorMenuGroup({
				current: row.color,
				choose: (color) => setColor(id, color),
				offersDefault: true,
			})
		),
		{
			items: [
				...optional(actions.duplicate, (duplicate) =>
					item(
						'duplicate',
						__('Duplicate folder', 'modula-best-grid-gallery'),
						() => duplicate(id)
					)
				),
				...hostItems(
					actions.mediaFolderHostActions,
					actions,
					ROW_ACTION_SLOT_MEDIA_FOLDER,
					id
				),
			],
		},
		{ items: [deleteItem(row, actions)] },
	];
}

// The organizer's own menus; an entry cannot replace them.
const ROW_MENUS = {
	all: () => [],
	unfiled: (row, actions) => [{ items: moveSelectedItems(row, actions) }],
	folder: folderMenu,
};

/**
 * @param {string}         kind
 * @param {RowMenuEntry[]} entries
 * @return {Function} The first registered menu for a row kind the organizer has none for; no menu otherwise.
 */
function registeredMenu(kind, entries) {
	const entry = entries.find(
		(candidate) =>
			candidate.rows &&
			Object.prototype.hasOwnProperty.call(candidate.rows, kind) &&
			typeof candidate.rows[kind] === 'function'
	);
	return entry ? entry.rows[kind] : () => [];
}

/**
 * @param {Object}         row       Sidebar model row.
 * @param {RowMenuActions} actions
 * @param {RowMenuEntry[]} [entries] Registered `rowMenuGroup` entries (`useSlotEntries( 'rowMenuGroup' )`).
 * @return {RowMenuGroup[]} The row's menu groups, empty ones left out; none for a row without a menu.
 */
export function rowMenuGroups(row, actions, entries = []) {
	const build = Object.prototype.hasOwnProperty.call(ROW_MENUS, row?.kind)
		? ROW_MENUS[row.kind]
		: registeredMenu(row?.kind, entries);
	return build(row, actions, entries).filter(
		(group) => group.items.length > 0
	);
}

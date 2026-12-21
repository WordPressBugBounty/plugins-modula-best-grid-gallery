/**
 * The client registry a host fills (ADR 0062, part 6):
 * `window.wpchillFolders.register( { slot, id, … } )`.
 *
 * The slots are closed, each a place in the organizer: `sidebarPanel` (a
 * panel in the Media Library sidebar and the Folders workspace),
 * `workspaceView` (a view of the Folders workspace), `rowMenuGroup` (a group
 * in a tree row's menu), `sidebarSection` (a section of both media sidebars,
 * with lazily loaded rows, its own drag and drop), `sectionNotice` (content
 * under a section), `uploadTarget` (where an upload into a view goes),
 * `viewOwner` (a view the organizer does not persist, whose grid and title
 * the entry gives), `folderCreateField` (a field of the New folder dialog),
 * `moveNote` (a note on a move or Undo toast), `rowMark` (a tag or icon on a
 * tree row) and `headerLink` (a link in the workspace header). The contract of
 * each is in slotSections.jsx. An unknown slot, an entry without an id or a
 * second entry with an id already in its slot is refused with one warning,
 * and the page goes on without it. The rest of an entry is the slot's
 * business; the library cannot read the host's contract number, so entries
 * carry none.
 *
 * One registry per page, shared by every library bundle on it. A host's
 * script registers after the library's bundle has loaded (declare it as a
 * dependency); an entry that arrives after the UI mounted re-renders it.
 * `window.wpchillFolders.api` is the part of the host API that is the same
 * everywhere: `restErrorMessage` and the row-menu item helpers.
 */
import { useEffect, useState } from '@wordpress/element';
import { restErrorMessage } from './folderTreeCrud';
import * as rowMenuItems from './rowMenuItems';

export const SLOTS = Object.freeze([
	'sidebarPanel',
	'workspaceView',
	'rowMenuGroup',
	'sidebarSection',
	'sectionNotice',
	'uploadTarget',
	'viewOwner',
	'folderCreateField',
	'moveNote',
	'rowMark',
	'headerLink',
]);

/**
 * What an entry may call whatever the page: the message of a failed REST
 * request, and the parts the organizer's row menus are built from.
 */
export const HOST_API = Object.freeze({
	restErrorMessage,
	rowMenuItems: Object.freeze({ ...rowMenuItems }),
});

/**
 * Why an entry is refused, or null when it is accepted.
 *
 * @param {Object}                entry
 * @param {Map<string, Object[]>} bySlot Entries accepted so far.
 * @return {string|null} Reason.
 */
function refusal(entry, bySlot) {
	if (!entry || typeof entry !== 'object') {
		return 'an entry is an object';
	}
	if (!SLOTS.includes(entry.slot)) {
		return `unknown slot "${String(entry.slot)}"`;
	}
	if (typeof entry.id !== 'string' || entry.id === '') {
		return `an entry in "${entry.slot}" needs an id`;
	}
	if (bySlot.get(entry.slot).some((known) => known.id === entry.id)) {
		return `"${entry.id}" is already registered in "${entry.slot}"`;
	}
	return null;
}

/**
 * A new, empty registry.
 *
 * @return {{ register: Function, entries: Function, subscribe: Function }} Registry.
 */
function createSlotRegistry() {
	const bySlot = new Map(SLOTS.map((slot) => [slot, []]));
	const listeners = new Set();

	return {
		api: HOST_API,

		/**
		 * @param {Object} entry `{ slot, id, … }`.
		 * @return {boolean} Whether the entry was accepted.
		 */
		register(entry) {
			const reason = refusal(entry, bySlot);
			if (reason !== null) {
				// eslint-disable-next-line no-console -- the one diagnostic a refused entry gets (ADR 0062).
				console.warn(`wpchillFolders.register: ${reason}; ignored.`);
				return false;
			}
			bySlot.set(entry.slot, [...bySlot.get(entry.slot), entry]);
			listeners.forEach((listener) => listener(entry.slot));
			return true;
		},

		/**
		 * @param {string} slot
		 * @return {Object[]} The slot's entries in registration order; empty for an unknown slot.
		 */
		entries(slot) {
			return bySlot.get(slot) || [];
		},

		/**
		 * @param {Function} listener Called with the slot of each accepted entry.
		 * @return {Function} Unsubscribe.
		 */
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
	};
}

/**
 * The page's registry, `window.wpchillFolders`, created by the first library bundle that asks.
 *
 * @return {{ register: Function, entries: Function, subscribe: Function }} Registry.
 */
export function slotRegistry() {
	if (typeof window.wpchillFolders?.register !== 'function') {
		window.wpchillFolders = createSlotRegistry();
	}
	return window.wpchillFolders;
}

/**
 * A slot's entries, re-rendering when one is registered after mount.
 *
 * @param {string} slot
 * @return {Object[]} Entries.
 */
export function useSlotEntries(slot) {
	const registry = slotRegistry();
	const [entries, setEntries] = useState(() => registry.entries(slot));

	useEffect(() => {
		// An entry may have arrived between the first render and this subscription.
		setEntries(registry.entries(slot));
		return registry.subscribe((changed) => {
			if (changed === slot) {
				setEntries(registry.entries(slot));
			}
		});
	}, [registry, slot]);

	return entries;
}

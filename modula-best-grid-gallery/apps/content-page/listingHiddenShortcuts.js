/**
 * The hover shortcuts each listing row's line has no room for.
 *
 * The line (Gallery cell) measures them; the row's ⋮ menu (Actions cell)
 * offers them. The two are separate cells, so the row's set lives here,
 * keyed by the row's id (`listingSelectionItemId`).
 */

import { useSyncExternalStore } from '@wordpress/element';

// Frozen: one row's list is shared by every reader until it changes.
/** @type {string[]} */
const NONE = Object.freeze([]);

/** @type {Map<string, string[]>} */
const hiddenByRow = new Map();

/** @type {Set<() => void>} */
const listeners = new Set();

/**
 * @param {string[]} current
 * @param {string[]} next
 * @return {boolean} Whether both list the same ids in the same order.
 */
function isSameList(current, next) {
	return (
		current.length === next.length &&
		current.every((id, index) => id === next[index])
	);
}

/**
 * Record the row's hidden shortcuts; an empty list forgets the row.
 *
 * @param {string}   rowKey
 * @param {string[]} ids    Hidden shortcut ids, in line order.
 */
export function setListingRowHiddenShortcuts(rowKey, ids) {
	if (isSameList(getListingRowHiddenShortcuts(rowKey), ids)) {
		return;
	}
	if (ids.length === 0) {
		hiddenByRow.delete(rowKey);
	} else {
		hiddenByRow.set(rowKey, Object.freeze([...ids]));
	}
	listeners.forEach((listener) => listener());
}

/**
 * The same array until the row's set changes, as `useSyncExternalStore`
 * needs.
 *
 * @param {string|null} rowKey
 * @return {string[]} Hidden shortcut ids (frozen).
 */
export function getListingRowHiddenShortcuts(rowKey) {
	return (rowKey !== null && hiddenByRow.get(rowKey)) || NONE;
}

/**
 * @param {() => void} listener
 * @return {() => void} Unsubscribe.
 */
function subscribe(listener) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

/**
 * @param {string|null} rowKey
 * @return {string[]} The row's hidden shortcut ids, kept current.
 */
export function useListingRowHiddenShortcuts(rowKey) {
	return useSyncExternalStore(subscribe, () =>
		getListingRowHiddenShortcuts(rowKey)
	);
}

/**
 * The page's media folder tree, shared between the sidebars that load it and
 * the media folder field in attachment details. Attachment models keep the
 * field's options from when they were fetched; the sidebar's tree is the one
 * that follows each create, rename, move and delete on the page.
 *
 * Every sidebar on a page (the Media Library's, each media modal's) reads the
 * same media scope tree, so the last one published is the page's tree.
 */

/** @type {Array|null} Null until a sidebar has loaded the tree. */
let pageTree = null;
const treeListeners = new Set();
const locationSavedListeners = new Set();

/**
 * @param {Function}      listener  Listener.
 * @param {Set<Function>} listeners Listener set.
 * @return {Function} Unsubscribe.
 */
function subscribe(listener, listeners) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

/**
 * A sidebar loaded the tree. `null` means the page has no tree again.
 *
 * @param {Array|null} tree Nested folder nodes (GET /folders/tree `tree`).
 */
export function publishMediaFolderTree(tree) {
	pageTree = Array.isArray(tree) ? tree : null;
	treeListeners.forEach((listener) => listener(pageTree));
}

/**
 * @return {Array|null} The page's folder tree, or null when no sidebar loaded one.
 */
export function currentMediaFolderTree() {
	return pageTree;
}

/**
 * @param {function(Array|null): void} listener Called with each published tree.
 * @return {Function} Unsubscribe.
 */
export function subscribeMediaFolderTree(listener) {
	return subscribe(listener, treeListeners);
}

/**
 * Attachment details saved a new media folder for a file.
 */
export function announceLocationSaved() {
	locationSavedListeners.forEach((listener) => listener());
}

/**
 * @param {Function} listener Called after attachment details save a folder.
 * @return {Function} Unsubscribe.
 */
export function subscribeLocationSaved(listener) {
	return subscribe(listener, locationSavedListeners);
}

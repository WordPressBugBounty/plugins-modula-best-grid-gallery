/**
 * Client-side media folder tree search (name filter).
 * All / Uncategorized are views, not tree nodes — callers keep them visible.
 */
import { __, _n, sprintf } from '@wordpress/i18n';

/** Combining Diacritical Marks block (U+0300–U+036F). */
const COMBINING_DIACRITICS = /[̀-ͯ]/g;

/**
 * Fold text for search: lower case, accents removed ("Ședință" → "sedinta").
 *
 * NFD splits a precomposed letter into its base letter and combining marks,
 * which are then dropped; both the comma-below (ș, ț) and the cedilla (ş, ţ)
 * Romanian forms fold to s / t. Letters Unicode does not decompose, such as
 * "ø", "ß" or "đ", have no combining mark to drop and stay as they are, so
 * "sondag" does not find "Søndag". Only the Latin/Greek/Cyrillic combining
 * block is stripped: marks of other scripts (Devanagari vowel signs, for
 * example) are part of the word and still have to match.
 *
 * @param {string} text Text to fold.
 * @return {string} Folded text.
 */
function foldForSearch(text) {
	return text
		.normalize('NFD')
		.replace(COMBINING_DIACRITICS, '')
		.toLowerCase();
}

/**
 * @param {unknown} query Raw search string.
 * @return {string} Trimmed folded needle, or empty when unfiltered.
 */
function normalizedQuery(query) {
	if (query === null || query === undefined) {
		return '';
	}
	return foldForSearch(String(query)).trim();
}

/**
 * @param {unknown} name   Media folder name.
 * @param {string}  needle Normalized query.
 * @return {boolean} Whether the folded name contains the needle.
 */
function nameMatches(name, needle) {
	return foldForSearch(String(name || '')).includes(needle);
}

/**
 * @param {unknown} selectedView Selected sidebar view.
 * @return {number|null} Positive media folder id, or null.
 */
function selectedFolderId(selectedView) {
	if (selectedView === 'all' || selectedView === 'uncategorized') {
		return null;
	}
	const id = Number(selectedView);
	return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * Filter a nested media folder tree by name.
 * Nested hits keep ancestors. Optional selected folder keeps its path visible
 * even when its name does not match. Empty / whitespace query = full tree.
 *
 * @param {unknown} tree           Nested REST tree nodes.
 * @param {unknown} query          Name substring.
 * @param {unknown} [selectedView] Current view (keeps path when a folder id).
 * @return {Array} Filtered tree (same node shape, pruned children).
 */
export function filterFolderTreeByName(tree, query, selectedView) {
	const nodes = Array.isArray(tree) ? tree : [];
	const needle = normalizedQuery(query);
	if (!needle) {
		return nodes;
	}

	const keepId = selectedFolderId(selectedView);

	/**
	 * @param {Array} list Nodes at this level.
	 * @return {Array}
	 */
	function filterNodes(list) {
		const out = [];
		for (const node of list) {
			if (!node || typeof node !== 'object') {
				continue;
			}
			const id = Number(node.id);
			const children = Array.isArray(node.children) ? node.children : [];
			const filteredChildren = filterNodes(children);
			const selfMatch = nameMatches(node.name, needle);
			const keepSelf = keepId !== null && id === keepId;

			if (!selfMatch && !keepSelf && filteredChildren.length === 0) {
				continue;
			}

			out.push({
				...node,
				children: filteredChildren,
			});
		}
		return out;
	}

	return filterNodes(nodes);
}

/**
 * What a folder search field announces for a result count.
 *
 * @param {number} resultCount Folder rows the search shows, ancestors kept above a match included.
 * @return {string} Announcement.
 */
export function folderSearchMessage(resultCount) {
	if (resultCount === 0) {
		return __('No folders match', 'modula-best-grid-gallery');
	}
	return sprintf(
		/* translators: %d: number of folders the search shows. */
		_n(
			'%d folder found',
			'%d folders found',
			resultCount,
			'modula-best-grid-gallery'
		),
		resultCount
	);
}

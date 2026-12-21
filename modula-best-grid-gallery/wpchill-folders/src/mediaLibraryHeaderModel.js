/**
 * The header above the Media Library grid (artboard 22): what the sidebar
 * selected, as the site owner reads it. Pure; the component draws it.
 */

import { __, _n, sprintf } from '@wordpress/i18n';
import {
	FOLDER_VIEW_ALL,
	FOLDER_VIEW_FAVORITES,
	FOLDER_VIEW_UNCATEGORIZED,
	folderPath,
	folderViewLabel,
} from './mediaLibraryView';
import { parseHostView } from './hostSlots';

/**
 * @typedef {Object} HeaderCrumb
 * @property {string}      label Step name.
 * @property {number|null} view  Media folder to open, or null for a step that is not a link.
 */

/**
 * @typedef {Object} ContextHeader
 * @property {string}                              kind   Kind tag ("Folder").
 * @property {string}                              tone   admin-ui Tag tone.
 * @property {HeaderCrumb[]}                       crumbs Path, the current step last (not a link); empty for All files and Unfiled.
 * @property {string}                              title  What is open.
 * @property {string}                              count  "12 files".
 * @property {string}                              note   The library's own line about the view, or the host's for a host row ('' for none).
 * @property {{ label: string, url: string }|null} [link] Host rows: the host's link ("Edit …").
 */

/**
 * @typedef {Object} HostRowHeaderSource A chosen host row, once loaded.
 * @property {{ id: string, label: string }}        section Its host section.
 * @property {import('./hostSlots').HostRowPayload} payload What the host said about it.
 */

/**
 * @param {unknown} raw Count from REST.
 * @return {string} "12 files".
 */
function fileCount(raw) {
	const count = Number.isInteger(Number(raw)) ? Math.max(0, Number(raw)) : 0;
	return sprintf(
		/* translators: %d: number of files. */
		_n('%d file', '%d files', count, 'modula-best-grid-gallery'),
		count
	);
}

/**
 * @param {'all'|'uncategorized'|'favorites'} view  Library view.
 * @param {unknown}                           count Its file count.
 * @return {string} The library's own line about the view, '' for none.
 */
function libraryNote(view, count) {
	if (view === FOLDER_VIEW_UNCATEGORIZED) {
		return __('Files that are not in any folder yet.', 'modula-best-grid-gallery');
	}
	// WordPress's grid has its own empty message; this one says why.
	if (view === FOLDER_VIEW_FAVORITES && Number(count) === 0) {
		return __('No favorites yet.', 'modula-best-grid-gallery');
	}
	return '';
}

/**
 * @param {'all'|'uncategorized'|'favorites'} view  Library view.
 * @param {unknown}                           count Its file count.
 * @return {ContextHeader} All files, Unfiled or Favorites.
 */
function libraryHeader(view, count) {
	return {
		kind: __('Library', 'modula-best-grid-gallery'),
		tone: 'outline',
		crumbs: [],
		title: folderViewLabel(view),
		count: fileCount(count),
		note: libraryNote(view, count),
	};
}

/**
 * @param {number}                                    count        Cards shown.
 * @param {import('./hostSlots').HostCountLabel|null} [countLabel] What the host calls its cards; "items" without one.
 * @return {string} "2 items", or "2 cabinets" in the host's words.
 */
function cardCount(count, countLabel) {
	if (!countLabel) {
		return sprintf(
			/* translators: %d: number of items. */
			_n('%d item', '%d items', count, 'modula-best-grid-gallery'),
			count
		);
	}
	return sprintf(
		/* translators: 1: number of cards, 2: what the host calls them ("cabinets"), already translated by the host. */
		__('%1$d %2$s', 'modula-best-grid-gallery'),
		count,
		1 === count ? countLabel.singular : countLabel.plural
	);
}

/**
 * @param {HostRowHeaderSource} hostRow
 * @return {ContextHeader} The host's kind and title, its section as the path, and what it shows.
 */
function hostRowHeader({ section, payload }) {
	const count = Array.isArray(payload.cards)
		? cardCount(payload.cards.length, payload.countLabel)
		: fileCount(payload.objectIds?.length ?? 0);
	return {
		kind: payload.kind,
		tone: payload.tone,
		crumbs: [
			{ label: section.label, view: null },
			{ label: payload.title, view: null },
		],
		title: payload.title,
		count,
		note: payload.note,
		link: payload.link ?? null,
	};
}

/**
 * @param {Object}                   args                    Inputs.
 * @param {unknown}                  args.view               Selected view: all, uncategorized, favorites, a media folder id or a host row.
 * @param {Array}                    args.tree               REST media folder tree.
 * @param {unknown}                  args.allCount           Files in the Media Library.
 * @param {unknown}                  args.uncategorizedCount Files in no media folder.
 * @param {unknown}                  [args.favoritesCount]   Starred files.
 * @param {HostRowHeaderSource|null} [args.hostRow]          The chosen host row, once loaded.
 * @return {ContextHeader|null} The header, or null for a view it does not name (a storage view, a folder not in the tree, a host row not loaded yet).
 */
export function contextHeader({
	view,
	tree,
	allCount,
	uncategorizedCount,
	favoritesCount = 0,
	hostRow = null,
}) {
	if (parseHostView(view)) {
		return hostRow ? hostRowHeader(hostRow) : null;
	}
	const libraryCounts = {
		[FOLDER_VIEW_ALL]: allCount,
		[FOLDER_VIEW_UNCATEGORIZED]: uncategorizedCount,
		[FOLDER_VIEW_FAVORITES]: favoritesCount,
	};
	if (Object.prototype.hasOwnProperty.call(libraryCounts, view)) {
		return libraryHeader(view, libraryCounts[view]);
	}
	const path = folderPath(tree, view);
	if (!path) {
		return null;
	}
	const folder = path[path.length - 1];
	return {
		kind: __('Folder', 'modula-best-grid-gallery'),
		tone: 'subtle',
		crumbs: [
			{ label: __('Folders', 'modula-best-grid-gallery'), view: null },
			...path.map((node) => ({
				label: String(node.name ?? ''),
				view: node === folder ? null : Number(node.id),
			})),
		],
		title: String(folder.name ?? ''),
		count: fileCount(folder.object_count),
		note: '',
	};
}

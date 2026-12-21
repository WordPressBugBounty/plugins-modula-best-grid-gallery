/**
 * Folders workspace view keys (All / Uncategorized / Favorites / folder id)
 * and what the workspace page says about them: the header summary, the view
 * title, empty states, the sidebar sections and the selection count. Pure.
 * Moving files (targets, message, Undo) is `attachmentAssign`'s, shared with
 * the Media Library.
 */

import { __, _n, sprintf } from '@wordpress/i18n';
import { sidebarSections } from './mediaSidebarSections';
import {
	FOLDER_VIEW_ALL,
	FOLDER_VIEW_FAVORITES,
	FOLDER_VIEW_UNCATEGORIZED,
	folderPath,
	folderViewLabel,
	resolveLibraryView,
} from './mediaLibraryView';

// The subject kinds of a host's Discovery views (paid-code-to-pro 27): its panel selects them and
// its `workspaceView` entries with these ids list them.
export const DISCOVERY_VIEW_UNUSED = 'unused';
export const DISCOVERY_VIEW_DUPLICATES = 'duplicates';

export {
	FOLDER_VIEW_ALL,
	FOLDER_VIEW_FAVORITES,
	FOLDER_VIEW_UNCATEGORIZED,
	folderViewLabel,
	resolveLibraryView,
};

/**
 * @param {'all'|'uncategorized'|'favorites'|number} view Workspace view.
 * @return {string} REST folder query value.
 */
export function workspaceViewToFolderParam(view) {
	return String(view);
}

/**
 * @param {unknown} mode Candidate view mode.
 * @return {'grid'|'list'} Normalized mode.
 */
export function parseViewMode(mode) {
	return mode === 'list' ? 'list' : 'grid';
}

/**
 * Objects list request for the workspace, newest upload first like the Media
 * Library. The server keeps the id order for every other reader.
 *
 * @param {{ folder: string|number, page?: number, perPage?: number }} args Args.
 * @return {{ path: string }} apiFetch request.
 */
export function workspaceObjectsRequest({ folder, page = 1, perPage = 40 }) {
	const params = new URLSearchParams({
		folder: workspaceViewToFolderParam(folder),
		page: String(page),
		per_page: String(perPage),
		enrich: '1',
		orderby: 'date',
	});
	return {
		path: `/wpchill-folders/v1/objects?${params.toString()}`,
	};
}

/**
 * @param {unknown} node REST media folder node.
 * @return {Array} Its children, or an empty list.
 */
function nodeChildren(node) {
	return Array.isArray(node?.children) ? node.children : [];
}

/**
 * @param {unknown} tree REST media folder tree.
 * @return {number} Media folders in it, nested ones included.
 */
function countFolders(tree) {
	return (Array.isArray(tree) ? tree : []).reduce(
		(total, node) => total + 1 + countFolders(nodeChildren(node)),
		0
	);
}

/**
 * What the grid shows, as the page decided it from its state:
 * `{ kind: 'view', view }` (a library view, media folder or a view a
 * `viewOwner` entry owns), `{ kind: 'collection', name }`, `{ kind: 'unused' }`
 * or `{ kind: 'duplicates' }`.
 *
 * @typedef {{ kind: 'view'|'collection'|'unused'|'duplicates', view?: string|number, name?: string }} WorkspaceSubject
 */

/**
 * @param {WorkspaceSubject} subject
 * @param {Object}           context
 * @param {Array}            context.tree         REST media folder tree.
 * @param {Function}         [context.ownerTitle] `(view)`: the title a `viewOwner` entry gives its view, or null.
 * @return {string} The title over the grid.
 */
export function workspaceTitle(subject, { tree, ownerTitle = () => null }) {
	switch (subject.kind) {
		case 'collection':
			return subject.name || __('Collection', 'modula-best-grid-gallery');
		case 'unused':
			return __('Not used anywhere', 'modula-best-grid-gallery');
		case 'duplicates':
			return __('Duplicates', 'modula-best-grid-gallery');
		default:
			return viewTitle(subject.view, tree, ownerTitle);
	}
}

/**
 * @param {string|number} view
 * @param {Array}         tree
 * @param {Function}      ownerTitle
 * @return {string} Name of a library view, media folder or owned view.
 */
function viewTitle(view, tree, ownerTitle) {
	if (typeof view === 'number') {
		const path = folderPath(tree, view);
		return path ? String(path[path.length - 1].name ?? '') : '';
	}
	const owned = ownerTitle(view);
	return typeof owned === 'string' ? owned : folderViewLabel(view);
}

/**
 * Empty states by library view (artboard 10, media mode).
 */
const EMPTY_VIEW_MESSAGES = {
	[FOLDER_VIEW_ALL]: () => __('No files yet.', 'modula-best-grid-gallery'),
	[FOLDER_VIEW_UNCATEGORIZED]: () =>
		__('No unfiled files.', 'modula-best-grid-gallery'),
	[FOLDER_VIEW_FAVORITES]: () => __('No favorites yet.', 'modula-best-grid-gallery'),
};

/**
 * @param {WorkspaceSubject} subject
 * @param {string|null}      [ownerMessage] What the `viewOwner` entry that owns the view says instead.
 * @return {string} What the grid says when it has nothing to show.
 */
export function workspaceEmptyMessage(subject, ownerMessage = null) {
	switch (subject.kind) {
		case 'collection':
			return __('No files in this collection.', 'modula-best-grid-gallery');
		case 'unused':
			return __('No unused files.', 'modula-best-grid-gallery');
		case 'duplicates':
			return __('No duplicates.', 'modula-best-grid-gallery');
		default:
			break;
	}
	if (typeof ownerMessage === 'string') {
		return ownerMessage;
	}
	if (
		Object.prototype.hasOwnProperty.call(EMPTY_VIEW_MESSAGES, subject.view)
	) {
		return EMPTY_VIEW_MESSAGES[subject.view]();
	}
	if (typeof subject.view === 'number') {
		return __(
			'No files here yet. Drag files onto this folder in the list on the left.',
			'modula-best-grid-gallery'
		);
	}
	// Only a registered owner's view is neither a library view nor a folder.
	return EMPTY_VIEW_MESSAGES[FOLDER_VIEW_ALL]();
}

/**
 * The workspace sidebar: the Media Library sidebar model's sections (ticket
 * 03), Favorites row included (the model owns it). The workspace shows
 * folders only, so no host section is ever added here.
 *
 * @param {Object} args                  `sidebarSections` args, plus:
 * @param {number} [args.favoritesCount] Starred files.
 * @return {Array} Sections in display order.
 */
export function workspaceSidebarSections({ favoritesCount = 0, ...args }) {
	return sidebarSections({ ...args, favoritesCount });
}

/**
 * @param {number} count Selected files.
 * @return {string} "3 files selected".
 */
export function selectionLabel(count) {
	return sprintf(
		/* translators: %d: number of selected files */
		_n('%d file selected', '%d files selected', count, 'modula-best-grid-gallery'),
		count
	);
}

/**
 * The line beside Load more, as the Media Library grid says it.
 *
 * @param {number} shown Files loaded.
 * @param {number} total Files in the view.
 * @return {string} "Showing 40 of 100".
 */
export function showingFilesLabel(shown, total) {
	return sprintf(
		/* translators: 1: number of files shown, 2: number of files in the view */
		__('Showing %1$d of %2$d', 'modula-best-grid-gallery'),
		shown,
		total
	);
}

/**
 * The line under the page title: "128 files · 3 folders".
 *
 * @param {{ allCount: number, tree: Array }} args Files in the library and the media folder tree.
 * @return {string} Summary.
 */
export function workspaceSummary({ allCount, tree }) {
	const files = Number(allCount) || 0;
	const folders = countFolders(tree);
	return [
		/* translators: %d: number of files in the Media Library */
		sprintf(_n('%d file', '%d files', files, 'modula-best-grid-gallery'), files),
		sprintf(
			/* translators: %d: number of media folders */
			_n('%d folder', '%d folders', folders, 'modula-best-grid-gallery'),
			folders
		),
	].join(' · ');
}

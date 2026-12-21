/**
 * Media Library folder view keys — same tokens as REST GET /objects?folder=.
 */

import { __ } from '@wordpress/i18n';

export const FOLDER_VIEW_ALL = 'all';
export const FOLDER_VIEW_UNCATEGORIZED = 'uncategorized';
// The starred files: a view, not a place (nothing is filed or uploaded there).
export const FOLDER_VIEW_FAVORITES = 'favorites';

/**
 * @param {unknown} raw Raw query/REST folder value.
 * @return {'all'|'uncategorized'|number} Normalized view key.
 */
export function parseFolderView(raw) {
	if (raw === null || raw === undefined || raw === '') {
		return FOLDER_VIEW_ALL;
	}

	if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0) {
		return raw;
	}

	const value = String(raw).trim().toLowerCase();
	if (value === FOLDER_VIEW_ALL || value === FOLDER_VIEW_UNCATEGORIZED) {
		return value;
	}

	if (/^[1-9]\d*$/.test(value)) {
		return Number(value);
	}

	return FOLDER_VIEW_ALL;
}

/**
 * @param {unknown} tree     REST media folder tree.
 * @param {unknown} folderId Media folder id.
 * @return {Array|null} The nodes from a root down to the folder, or null when it is not in the tree.
 */
export function folderPath(tree, folderId) {
	const nodes = Array.isArray(tree) ? tree : [];
	for (const node of nodes) {
		if (Number(node?.id) === folderId) {
			return [node];
		}
		const below = folderPath(node?.children, folderId);
		if (below) {
			return [node, ...below];
		}
	}
	return null;
}

/**
 * @param {unknown} raw  Raw view.
 * @param {unknown} tree REST folder tree.
 * @return {'all'|'uncategorized'|number} View if it exists, otherwise All.
 */
export function resolveFolderView(raw, tree) {
	const parsed = parseFolderView(raw);
	if (parsed === FOLDER_VIEW_ALL || parsed === FOLDER_VIEW_UNCATEGORIZED) {
		return parsed;
	}

	return folderPath(tree, parsed) ? parsed : FOLDER_VIEW_ALL;
}

/**
 * A view the sidebar can open: a folder view or Favorites. Code that files or
 * uploads keeps `parseFolderView`, which reads Favorites as All.
 *
 * @param {unknown} raw Raw view token.
 * @return {'all'|'uncategorized'|'favorites'|number} Normalized view.
 */
export function parseLibraryView(raw) {
	if (
		String(raw ?? '')
			.trim()
			.toLowerCase() === FOLDER_VIEW_FAVORITES
	) {
		return FOLDER_VIEW_FAVORITES;
	}
	return parseFolderView(raw);
}

/**
 * @param {unknown} raw  Raw view.
 * @param {unknown} tree REST folder tree.
 * @return {'all'|'uncategorized'|'favorites'|number} View if it exists, otherwise All.
 */
export function resolveLibraryView(raw, tree) {
	const parsed = parseLibraryView(raw);
	return parsed === FOLDER_VIEW_FAVORITES
		? parsed
		: resolveFolderView(parsed, tree);
}

/**
 * What the site owner reads for All, Uncategorized and Favorites. The stored token stays
 * `uncategorized` (REST, URL, saved startup view); only the label is "Unfiled".
 *
 * @param {unknown} folderView Folder view.
 * @return {string} Label, or '' for a view that carries its own name.
 */
export function folderViewLabel(folderView) {
	if (folderView === FOLDER_VIEW_ALL) {
		return __('All files', 'modula-best-grid-gallery');
	}
	if (folderView === FOLDER_VIEW_UNCATEGORIZED) {
		return __('Unfiled', 'modula-best-grid-gallery');
	}
	if (folderView === FOLDER_VIEW_FAVORITES) {
		return __('Favorites', 'modula-best-grid-gallery');
	}
	return '';
}

/**
 * @param {'all'|'uncategorized'|number} folderView Resolved view.
 * @return {string|null} Query param value, or null to omit.
 */
export function folderViewToQueryParam(folderView) {
	if (folderView === FOLDER_VIEW_ALL) {
		return null;
	}
	return String(folderView);
}

/**
 * @param {string}                       currentHref Current location href.
 * @param {'all'|'uncategorized'|number} folderView  Resolved view.
 * @return {string} URL with wpchill_folder applied.
 */
export function nextMediaLibraryUrl(currentHref, folderView) {
	const url = new URL(currentHref);
	const param = folderViewToQueryParam(folderView);
	if (param === null) {
		url.searchParams.delete('wpchill_folder');
	} else {
		url.searchParams.set('wpchill_folder', param);
	}
	return url.toString();
}

/**
 * @param {unknown} hrefOrSearch Full href, `?…` search, or bare query string.
 * @return {URLSearchParams} Parsed query params.
 */
function searchParamsFromHrefOrSearch(hrefOrSearch) {
	const raw =
		hrefOrSearch === null || hrefOrSearch === undefined
			? ''
			: String(hrefOrSearch);
	if (!raw) {
		return new URLSearchParams();
	}
	try {
		if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(raw)) {
			return new URL(raw).searchParams;
		}
	} catch (err) {
		return new URLSearchParams();
	}
	const query = raw.startsWith('?') ? raw.slice(1) : raw;
	return new URLSearchParams(query);
}

/**
 * @param {unknown} hrefOrSearch Full href or search string.
 * @return {boolean} Whether `wpchill_folder` is present (even if empty).
 */
export function urlHasWpchillFolderParam(hrefOrSearch) {
	return searchParamsFromHrefOrSearch(hrefOrSearch).has('wpchill_folder');
}

/**
 * Startup view: URL query wins; otherwise chrome (missing/junk → All).
 *
 * @param {{ search?: unknown, chromeFolderView?: unknown }} args Inputs.
 * @return {'all'|'uncategorized'|'favorites'|number} Preferred view before tree resolve.
 */
export function preferredFolderViewFromUrlOrChrome({
	search,
	chromeFolderView,
} = {}) {
	if (urlHasWpchillFolderParam(search)) {
		return parseLibraryView(
			searchParamsFromHrefOrSearch(search).get('wpchill_folder')
		);
	}
	return parseLibraryView(chromeFolderView);
}

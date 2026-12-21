/**
 * The sections of the Media Library sidebar and the Folders workspace:
 * the library rows, the media folders, the sections `sidebarSection`
 * entries built (storage's, when it is registered), then the host sections.
 * Built from the shared model (mediaLibrarySidebarModel.js). A registered
 * section builds its own rows, and `rowMark` entries add their marks to the
 * media folder rows (`decorateFolder`), so this module compiles no storage.
 * Pure: no DOM, no requests.
 */
import { __ } from '@wordpress/i18n';
import { FOLDER_VIEW_ALL } from './mediaLibraryView';
import { filterFolderTreeByName } from './treeSearch';
import {
	SIDEBAR_SECTION_FOLDERS,
	SIDEBAR_SECTION_LIBRARY,
	countFolders,
	folderRows,
	hostSection,
	libraryRows,
	markDropReady,
	openRowIds,
} from './mediaLibrarySidebarModel';

/** @typedef {import('./mediaLibrarySidebarModel').SidebarRow} SidebarRow */

/**
 * @param {Object}                  args
 * @param {Array}                   [args.tree]               REST media folder tree.
 * @param {number}                  [args.allCount]           Files in the Media Library.
 * @param {number}                  [args.uncategorizedCount] Files in no media folder.
 * @param {number|null}             [args.favoritesCount]     Starred files; null (the media modal) shows no Favorites row.
 * @param {string}                  [args.query]              Tree search.
 * @param {unknown}                 [args.selected]           Current view (its path stays visible while searching).
 * @param {Object<string, boolean>} [args.openState]          Rows the user opened (true) or closed (false).
 * @param {Object|null}             [args.drag]               The drag under way, if any (`SidebarDrag`).
 * @param {Array}                   [args.sections]           Sections the `sidebarSection` entries built, in registration order.
 * @param {Function|null}           [args.decorateFolder]     `(row, node)`: what `rowMark` entries add to a media folder row.
 * @param {Array}                   [args.hostSections]       Host sections and their loaded rows (`SidebarHostSection`); none in the media modal.
 * @return {Array<{ id: string, label: string|null, count?: number, items: SidebarRow[], expandedIds: string[] }>} Sections in display order; host sections also carry `hostId`, `tag`, `plan`, `locked`, `upsellUrl` and `loading`.
 */
export function sidebarSections({
	tree = [],
	allCount = 0,
	uncategorizedCount = 0,
	favoritesCount = null,
	query = '',
	selected = FOLDER_VIEW_ALL,
	openState = {},
	drag = null,
	sections = [],
	decorateFolder = null,
	hostSections = [],
}) {
	const nodes = Array.isArray(tree) ? tree : [];
	const searching = String(query).trim() !== '';
	const folders = folderRows(
		filterFolderTreeByName(nodes, query, selected),
		decorateFolder
	);

	return [
		{
			id: SIDEBAR_SECTION_LIBRARY,
			label: null,
			items: markDropReady(
				libraryRows(allCount, uncategorizedCount, favoritesCount),
				drag
			),
			expandedIds: [],
		},
		{
			id: SIDEBAR_SECTION_FOLDERS,
			label: __('Folders', 'modula-best-grid-gallery'),
			count: countFolders(nodes),
			items: markDropReady(folders, drag),
			expandedIds: openRowIds(folders, openState, () => true, searching),
		},
		...(Array.isArray(sections) ? sections : []),
		...(Array.isArray(hostSections) ? hostSections : []).map((section) =>
			hostSection(section, openState, drag)
		),
	];
}

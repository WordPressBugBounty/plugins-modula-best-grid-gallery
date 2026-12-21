/**
 * The Media Library sidebar model (spec seam 3): turns what the sidebar
 * loaded into the sections and rows the admin-ui trees draw, and decides
 * what a drop on a row means. Pure: no DOM, no requests.
 *
 * A section is `{ id, label, count, items, expandedIds }`; `label` is null
 * for the library section, which has no heading. A row is an admin-ui
 * `Tree` item plus what the sidebar needs to act on it:
 * `{ id, label, count?, children?, kind, view, dropReady?, ... }`.
 * Row ids are the view as a string ('all', 'uncategorized', a media folder
 * id, a source group view), so the current row is `String(selected)`.
 * Host sections (what a host plugin registered) append after the folders
 * and the `sidebarSection` entries; their rows' views are `host:{section}:{row}`.
 *
 * The sections of the Media Library and the workspace are built in
 * mediaSidebarSections.js from the parts exported here; a registered
 * section (storage's, paid-code-to-pro 29) builds its own rows and brings
 * its own drop rule on its drag. This module compiles no storage code.
 */
import { __ } from '@wordpress/i18n';
import { mediaFolderCount } from './folderTreeCrud';
import {
	FOLDER_VIEW_ALL,
	FOLDER_VIEW_FAVORITES,
	FOLDER_VIEW_UNCATEGORIZED,
	folderViewLabel,
} from './mediaLibraryView';
import { filterFolderTreeByName } from './treeSearch';
import { hostRowView, parseHostView } from './hostSlots';

export const SIDEBAR_SECTION_LIBRARY = 'library';
export const SIDEBAR_SECTION_FOLDERS = 'folders';

/**
 * @typedef {Object} SidebarRow
 * @property {string}                          id             Tree row id: the view as a string.
 * @property {string}                          label          Row name.
 * @property {number}                          [count]        Files in it.
 * @property {string}                          kind           all|unfiled|favorites|folder|placeholder|host-row, or a registered section's own kinds.
 * @property {string|number|null}              view           What choosing the row selects; null chooses nothing.
 * @property {SidebarRow[]}                    [children]     Nested rows.
 * @property {string}                          [color]        Media folder colour.
 * @property {boolean}                         [dropReady]    The current drag could land here.
 * @property {string}                          [sectionId]    Host rows: the host section.
 * @property {string}                          [rowId]        Host rows: the host's row id.
 * @property {number}                          [objectId]     Host rows of a section of the scope's objects: the object the row is.
 * @property {boolean}                         [accepts]      Host rows: dropped files are added here.
 * @property {string}                          [refusal]      Host rows that take no files: the host's reason, said when a file is dropped on it.
 * @property {'copy'}                          [dropEffect]   Host rows that accept files: a drop adds (drawn apart from a move).
 * @property {boolean}                         [takesEntries] Host rows: the host's own entries, dragged from its list, can be dropped here.
 * @property {{ label: string, icon: string }} [mark]         Host rows: the host's mark.
 * @property {boolean}                         [plain]        A text row: drawn without its kind's icon.
 */

/**
 * @param {unknown} node REST media folder node.
 * @return {Array} Its children, or an empty list.
 */
function nodeChildren(node) {
	return Array.isArray(node?.children) ? node.children : [];
}

/**
 * @param {Array} nodes REST media folder nodes.
 * @return {number} How many media folders the tree holds, nested ones included.
 */
export function countFolders(nodes) {
	return nodes.reduce(
		(total, node) => total + 1 + countFolders(nodeChildren(node)),
		0
	);
}

/**
 * @param {unknown} allCount
 * @param {unknown} uncategorizedCount
 * @param {unknown} favoritesCount     Starred files; null for no Favorites row.
 * @return {SidebarRow[]} All files, Unfiled and Favorites.
 */
export function libraryRows(allCount, uncategorizedCount, favoritesCount) {
	// Favorites is a view, not a place: no drop rule and no row menu takes it.
	const favorites =
		favoritesCount === null
			? []
			: [
					{
						id: FOLDER_VIEW_FAVORITES,
						label: folderViewLabel(FOLDER_VIEW_FAVORITES),
						count: mediaFolderCount(favoritesCount),
						kind: 'favorites',
						view: FOLDER_VIEW_FAVORITES,
					},
				];
	return [
		{
			id: FOLDER_VIEW_ALL,
			label: folderViewLabel(FOLDER_VIEW_ALL),
			count: mediaFolderCount(allCount),
			kind: 'all',
			view: FOLDER_VIEW_ALL,
		},
		{
			id: FOLDER_VIEW_UNCATEGORIZED,
			label: folderViewLabel(FOLDER_VIEW_UNCATEGORIZED),
			count: mediaFolderCount(uncategorizedCount),
			kind: 'unfiled',
			view: FOLDER_VIEW_UNCATEGORIZED,
		},
		...favorites,
	];
}

/**
 * @param {Array}         nodes  REST media folder nodes.
 * @param {Function|null} [mark] `(row, node)`: adds to each folder row what the media sidebars know
 *                               besides the tree (`rowMark` entries); none in a host scope.
 * @return {SidebarRow[]} Media folder rows.
 */
export function folderRows(nodes, mark = null) {
	return nodes.map((node) => {
		const id = Number(node.id);
		const children = folderRows(nodeChildren(node), mark);
		const row = {
			id: String(id),
			label: String(node.name ?? ''),
			count: mediaFolderCount(node.object_count),
			kind: 'folder',
			view: id,
		};
		if (children.length > 0) {
			row.children = children;
		}
		if (typeof node.color === 'string' && node.color !== '') {
			row.color = node.color;
		}
		if (typeof mark === 'function') {
			mark(row, node);
		}
		return row;
	});
}

// The id of a row that is one of the scope's objects.
const OBJECT_ROW_ID = /^[1-9]\d*$/;

/**
 * @param {string}  sectionId    Host section id.
 * @param {Array}   rows         Host rows from REST (`{ id, label, count, accepts, refusal?, mark?, children? }`).
 * @param {boolean} [objectRows] Each row is one of the scope's objects, its id the object id.
 * @return {SidebarRow[]} Rows whose view chooses that host row; an object's row carries its `objectId`.
 */
function hostRows(sectionId, rows, objectRows = false) {
	return rows.map((hostRow) => {
		const view = hostRowView(sectionId, hostRow.id);
		const row = {
			id: view,
			label: String(hostRow.label ?? ''),
			// null: the host counts nothing here (no number on the row).
			count:
				null === hostRow.count ? null : mediaFolderCount(hostRow.count),
			kind: 'host-row',
			view,
			sectionId,
			rowId: String(hostRow.id),
			accepts: hostRow.accepts === true,
		};
		if (row.accepts) {
			row.dropEffect = 'copy';
		} else if (typeof hostRow.refusal === 'string' && hostRow.refusal) {
			row.refusal = hostRow.refusal;
		}
		if (hostRow.takes_entries === true) {
			row.takesEntries = true;
		}
		if (objectRows && OBJECT_ROW_ID.test(row.rowId)) {
			row.objectId = Number(row.rowId);
		}
		if (hostRow.mark?.label) {
			row.mark = { label: hostRow.mark.label, icon: hostRow.mark.icon };
		}
		if (Array.isArray(hostRow.children) && hostRow.children.length > 0) {
			row.children = hostRows(sectionId, hostRow.children, objectRows);
		}
		return row;
	});
}

/**
 * @typedef {Object} SidebarHostSection A host section definition and what loaded for it.
 * @property {string}                              id            Section id.
 * @property {string}                              label         Heading.
 * @property {string}                              tag           The host's name, in the heading.
 * @property {boolean}                             locked        Plan pill and upsell, no rows.
 * @property {string}                              plan          Plan pill text.
 * @property {string}                              upsellUrl     Where a locked section leads.
 * @property {string}                              [description] A locked section's line: what the paid version adds.
 * @property {Array|null}                          [rows]        Its rows from REST; null while they load. A locked section has none.
 * @property {boolean}                             [canSearch]   The host searches this section's rows.
 * @property {number}                              [total]       How many rows the section holds when its rows are a bounded part of them.
 * @property {boolean}                             [objectRows]  Each row is one of the scope's objects (a folder scope's section).
 * @property {string}                              [searchLabel] The search field's name.
 * @property {{ query: string, rows: Array|null }} [search]      The search typed in this section and what the host found for it (null until the first answer).
 */

/**
 * @param {Array} rows Host rows of a search.
 * @return {number} How many of them match (ancestors kept as context do not).
 */
function countMatches(rows) {
	return rows.reduce(
		(total, row) =>
			total +
			(row.match === false ? 0 : 1) +
			countMatches(row.children ?? []),
		0
	);
}

/**
 * @param {SidebarHostSection} section
 * @return {{ query: string, rows: Array|null }|null} The search under way in the section, or null for its default list.
 */
function activeHostSearch(section) {
	const query = section.search?.query ?? '';
	return section.canSearch === true && query.trim() !== ''
		? { query, rows: section.search.rows ?? null }
		: null;
}

/**
 * @param {string} hostId A host section definition's id.
 * @return {string} Its sidebar section's id.
 */
function hostSidebarSectionId(hostId) {
	return `host:${hostId}`;
}

/**
 * @param {SidebarHostSection}      section
 * @param {Object<string, boolean>} openState
 * @param {SidebarDrag|null}        drag
 * @param {boolean}                 [openByDefault] Whether rows without an entry in `openState` are open (the organizer's Expand all for the section); closed by default.
 * @return {Object} The sidebar section: heading data, rows and whether any has rows under it (`expandable`), and whether it is loading; with `search` when the host searches it, and `bounded` (`{ shown, total }`) when its default list shows part of its rows.
 */
export function hostSection(section, openState, drag, openByDefault = false) {
	const loaded = Array.isArray(section.rows) && !section.locked;
	const searching = activeHostSearch(section);
	const found = Array.isArray(searching?.rows) ? searching.rows : null;
	let shownRows = loaded ? section.rows : [];
	if (searching) {
		shownRows = found ?? [];
	}
	const rows = hostRows(section.id, shownRows, section.objectRows === true);
	// The heading counts the section's own list, also while searching (as
	// Folders does): all of it when the host bounds the rows it sends.
	const total =
		Number.isInteger(section.total) && section.total > 0
			? section.total
			: null;
	const count = total ?? (loaded ? section.rows.length : 0);
	const isBounded =
		loaded && !searching && null !== total && total > section.rows.length;
	return {
		id: hostSidebarSectionId(section.id),
		hostId: section.id,
		label: section.label,
		tag: section.tag,
		plan: section.plan,
		locked: section.locked === true,
		upsellUrl: section.upsellUrl,
		description:
			typeof section.description === 'string' ? section.description : '',
		...(loaded ? { count } : {}),
		...(isBounded
			? { bounded: { shown: section.rows.length, total } }
			: {}),
		loading: !section.locked && (searching ? found === null : !loaded),
		...(section.canSearch === true && !section.locked
			? {
					search: {
						label: section.searchLabel,
						query: section.search?.query ?? '',
						resultCount:
							found !== null ? countMatches(found) : null,
					},
				}
			: {}),
		items: markDropReady(rows, drag),
		// The section's own list, not a search's result: the control stays
		// put while the user types.
		expandable: loaded && hasNestedRows(section.rows),
		expandedIds: openRowIds(
			rows,
			openState,
			() => openByDefault,
			searching !== null
		),
	};
}

/**
 * @param {Array<{ children?: Array }>} rows Host rows as the host sent them.
 * @return {boolean} Whether a row has rows under it (something for Expand all to open).
 */
function hasNestedRows(rows) {
	return rows.some(
		(row) => Array.isArray(row.children) && row.children.length > 0
	);
}

/**
 * @param {string} sectionId An organizer section's id.
 * @param {string} rowId     A row's id.
 * @return {boolean} Whether the section's Expand all governs the row: the folders section every row that is not a host's; a host section its own rows.
 */
function sectionGovernsRow(sectionId, rowId) {
	const hostRow = parseHostView(rowId);
	if (sectionId === SIDEBAR_SECTION_FOLDERS) {
		return hostRow === null;
	}
	return (
		hostRow !== null &&
		hostSidebarSectionId(hostRow.sectionId) === sectionId
	);
}

/**
 * What the user opened or closed, less the rows of one section: its Expand
 * all or Collapse all resets them to the section's new default, and leaves
 * every other section as the user left it.
 *
 * @param {Object<string, boolean>} openState Rows the user opened (true) or closed (false).
 * @param {string}                  sectionId The organizer section whose control was used.
 * @return {Object<string, boolean>} The other sections' entries.
 */
export function withoutSectionOpenState(openState, sectionId) {
	return Object.fromEntries(
		Object.entries(openState).filter(
			([rowId]) => !sectionGovernsRow(sectionId, rowId)
		)
	);
}

/**
 * Ids of rows with children that are open: a row's entry in `openState`,
 * else its default; `forceOpen` opens them all (a search shows every match).
 *
 * @param {SidebarRow[]}                 rows
 * @param {Object<string, boolean>}      openState     Rows the user opened or closed.
 * @param {(row: SidebarRow) => boolean} openByDefault
 * @param {boolean}                      forceOpen
 * @return {string[]} Open row ids, parents before children.
 */
export function openRowIds(rows, openState, openByDefault, forceOpen) {
	return rows.flatMap((row) => {
		if (!row.children) {
			return [];
		}
		const stored = openState[row.id];
		const isOpen =
			forceOpen ||
			(typeof stored === 'boolean' ? stored : openByDefault(row));
		return [
			...(isOpen ? [row.id] : []),
			...openRowIds(row.children, openState, openByDefault, forceOpen),
		];
	});
}

/**
 * @typedef {Object} SidebarDrag What is being dragged over the sidebar.
 * @property {string|null} kind             What the drag carries: `attachment`, `objects` (a host's rows dragged onto a scope's tree), `folder`, `entries` (the host's own entries dragged onto a row of one of its sections), or a registered section's own kind.
 * @property {number}      [folderId]       The dragged folder.
 * @property {number[]}    [excludedIds]    That folder and its descendants: it cannot land there.
 * @property {string}      [sectionId]      Entries: the host section whose rows take them.
 * @property {string[]}    [excludedRowIds] Entries: rows of that section they cannot land on (where they come from).
 * @property {Object}      [rule]           A `sidebarSection` entry's drag carries its own drop rule (`{ accepts, positions, intent, refuses? }`), used in place of the organizer's.
 */

const FOLDER_DROP_POSITIONS = ['before', 'inside', 'after'];

/**
 * @param {SidebarRow} row
 * @return {boolean} Whether files can be filed here: a media folder or Unfiled.
 */
export function isFilingRow(row) {
	return row.kind === 'folder' || row.kind === 'unfiled';
}

/**
 * @param {SidebarRow} row
 * @return {boolean} Whether files can be added here: a host row that takes them.
 */
function isAddingRow(row) {
	return row.kind === 'host-row' && row.accepts === true;
}

/**
 * @param {SidebarRow} row
 * @return {boolean} Whether this is a host row that takes no files.
 */
function isRefusingHostRow(row) {
	return row.kind === 'host-row' && row.accepts !== true;
}

/**
 * The one drop rule, by what is dragged: which rows take it, where on the
 * row, what the drop does, and (`refuses`) which rows say no to it rather
 * than simply being no target; those show the refusal and give a reason. Files land inside a media folder or Unfiled
 * (they move) or on a host row that accepts them (they are added and stay
 * where they are). A host's objects land inside a folder of their scope or
 * Unfiled (they move). A folder nests in or reorders around another, never into itself or a
 * descendant. A host's own entries land on a row of the host's section
 * that takes them (the host does the rest). All files takes nothing.
 */
const DROP_RULES = {
	entries: {
		accepts: (row, drag) =>
			row.kind === 'host-row' &&
			row.sectionId === drag.sectionId &&
			row.takesEntries === true &&
			!drag.excludedRowIds.includes(row.rowId),
		positions: ['inside'],
		intent: (row) => ({
			type: 'drop-entries',
			sectionId: row.sectionId,
			rowId: row.rowId,
			label: row.label,
		}),
	},
	objects: {
		accepts: isFilingRow,
		positions: ['inside'],
		intent: (row) => ({ type: 'move-objects', view: row.view }),
	},
	attachment: {
		accepts: (row) => isFilingRow(row) || isAddingRow(row),
		refuses: isRefusingHostRow,
		positions: ['inside'],
		intent: (row) =>
			isAddingRow(row)
				? {
						type: 'add-files',
						sectionId: row.sectionId,
						rowId: row.rowId,
					}
				: { type: 'move-files', view: row.view },
	},
	folder: {
		accepts: (row, drag) =>
			row.kind === 'folder' && !drag.excludedIds.includes(row.view),
		positions: FOLDER_DROP_POSITIONS,
		intent: (row, position, drag) => ({
			type: 'move-folder',
			folderId: drag.folderId,
			placement: position === 'inside' ? 'on' : position,
			targetId: row.view,
		}),
	},
};

/**
 * @param {SidebarDrag|null} drag
 * @return {Object|null} The rule for that drag (its own, for a section's drag), or null for an unknown one.
 */
function dropRule(drag) {
	if (drag?.rule && typeof drag.rule.accepts === 'function') {
		return drag.rule;
	}
	return Object.prototype.hasOwnProperty.call(DROP_RULES, drag?.kind)
		? DROP_RULES[drag.kind]
		: null;
}

/**
 * @param {SidebarRow}       row
 * @param {SidebarDrag|null} drag
 * @return {string[]} Where on the row the drag can land (admin-ui Tree positions); empty when it cannot.
 */
export function dropPositions(row, drag) {
	const rule = dropRule(drag);
	return rule && rule.accepts(row, drag) ? [...rule.positions] : [];
}

/**
 * Why a row refuses this drag, for a row its rule says refuses it (a host
 * row that takes no files, under a file drag): the row's own reason, else
 * the library's. The library names no host, so its words are generic.
 *
 * @param {SidebarRow}       row
 * @param {SidebarDrag|null} drag
 * @return {string|null} The reason; null when the row takes the drag or is simply no target for it.
 */
export function dropRefusal(row, drag) {
	const rule = dropRule(drag);
	if (!rule?.refuses?.(row, drag)) {
		return null;
	}
	return row.refusal || __('Files cannot be added here.', 'modula-best-grid-gallery');
}

/**
 * @param {SidebarRow}       row
 * @param {string}           position before|inside|after.
 * @param {SidebarDrag|null} drag
 * @return {{ type: 'move-files'|'move-objects', view: string|number }|{ type: 'add-files', sectionId: string, rowId: string }|{ type: 'move-folder', folderId: number, placement: string, targetId: number }|{ type: 'drop-entries', sectionId: string, rowId: string, label: string }|Object|null} What the drop does (a section's drag: what its rule says), or null when the row does not take it there.
 */
export function dropIntent(row, position, drag) {
	if (!dropPositions(row, drag).includes(position)) {
		return null;
	}
	return dropRule(drag).intent(row, position, drag);
}

/**
 * @param {Array}  tree     REST media folder tree.
 * @param {number} folderId The media folder being dragged.
 * @return {SidebarDrag} The drag, with the rows it cannot land on.
 */
export function folderDrag(tree, folderId) {
	const subtreeIds = (node) => [
		Number(node.id),
		...nodeChildren(node).flatMap(subtreeIds),
	];
	const find = (nodes) => {
		for (const node of nodes) {
			if (Number(node.id) === folderId) {
				return node;
			}
			const found = find(nodeChildren(node));
			if (found) {
				return found;
			}
		}
		return null;
	};
	const dragged = find(Array.isArray(tree) ? tree : []);

	return {
		kind: 'folder',
		folderId,
		excludedIds: dragged ? subtreeIds(dragged) : [folderId],
	};
}

/**
 * @param {SidebarRow[]}     rows
 * @param {SidebarDrag|null} drag
 * @return {SidebarRow[]} The rows, those the drag could land on marked `dropReady`.
 */
export function markDropReady(rows, drag) {
	if (!dropRule(drag)) {
		return rows;
	}
	return rows.map((row) => {
		const marked = { ...row };
		if (dropPositions(row, drag).length > 0) {
			marked.dropReady = true;
		}
		if (row.children) {
			marked.children = markDropReady(row.children, drag);
		}
		return marked;
	});
}

/**
 * @param {SidebarRow[]} rows
 * @return {number} Rows, nested ones included (a tree search's result count).
 */
export function countSidebarRows(rows) {
	return rows.reduce(
		(total, row) => total + 1 + countSidebarRows(row.children ?? []),
		0
	);
}

// The row of a folder being created, whose name is typed in place.
export const DRAFT_ROW_ID = 'draft';

/**
 * @param {SidebarRow[]} rows     Folder rows.
 * @param {number|null}  parentId Where the new folder goes; null for the root.
 * @return {SidebarRow[]} The rows with the draft row last under its parent.
 */
function withDraftRow(rows, parentId) {
	const draft = { id: DRAFT_ROW_ID, label: '', kind: 'draft', view: null };
	if (parentId === null) {
		return [...rows, draft];
	}
	return rows.map((row) => {
		if (row.view === parentId) {
			return { ...row, children: [...(row.children ?? []), draft] };
		}
		return row.children
			? { ...row, children: withDraftRow(row.children, parentId) }
			: row;
	});
}

/**
 * @param {{ unfiledLabel?: string }} scope A host's folder scope definition.
 * @return {string} The name of its objects in no folder: the scope's own, else the library's "Unfiled".
 */
export function scopeUnfiledLabel(scope) {
	const label = String(scope?.unfiledLabel ?? '').trim();
	return label !== '' ? label : folderViewLabel(FOLDER_VIEW_UNCATEGORIZED);
}

/**
 * The organizer sidebar of a host's folder scope: one group under the
 * scope's heading (All, the no-folder row, then the tree), then the host
 * sections registered for the scope. The group has no count beside its
 * heading: its rows count objects, so a folder count there would read as
 * one. Same rows, search, open state and drop rule as the Media Library
 * sidebar; no Favorites and no storage. A tree search narrows the folders
 * only; `folderRowCount` is how many folder rows the group shows.
 *
 * @param {Object}                                                       args
 * @param {{ heading: string, allLabel: string, unfiledLabel?: string }} args.scope                  The scope's labels.
 * @param {Array}                                                        [args.tree]                 REST folder tree of the scope.
 * @param {number|null}                                                  [args.allCount]             Objects in the scope; null shows no number on the All row.
 * @param {number}                                                       [args.uncategorizedCount]   Objects in no folder.
 * @param {string}                                                       [args.query]                Tree search.
 * @param {unknown}                                                      [args.selected]             Current view (its path stays visible while searching).
 * @param {Object<string, boolean>}                                      [args.openState]            Rows the user opened (true) or closed (false).
 * @param {boolean}                                                      [args.expandAll]            Whether folders without an entry in `openState` are open.
 * @param {Object<string, boolean>}                                      [args.expandedHostSections] By host section id: whether its rows without an entry in `openState` are open (its own Expand all); closed when absent.
 * @param {SidebarDrag|null}                                             [args.drag]                 The drag under way, if any.
 * @param {{ parentId: number|null }|null}                               [args.draft]                A folder being created: its row is added, its parent opened.
 * @param {SidebarHostSection[]}                                         [args.hostSections]         Host sections and their loaded rows.
 * @return {Array<{ id: string, label: string|null, count?: number, folderRowCount?: number, items: SidebarRow[], expandable: boolean, expandedIds: string[] }>} Sections in display order; `expandable` when a row has rows under it.
 */
export function scopeSidebarSections({
	scope,
	tree = [],
	allCount = 0,
	uncategorizedCount = 0,
	query = '',
	selected = FOLDER_VIEW_ALL,
	openState = {},
	expandAll = true,
	expandedHostSections = {},
	drag = null,
	draft = null,
	hostSections = [],
}) {
	const nodes = Array.isArray(tree) ? tree : [];
	const searching = String(query).trim() !== '';
	const filtered = folderRows(
		filterFolderTreeByName(nodes, query, selected),
		null
	);
	const folders = draft ? withDraftRow(filtered, draft.parentId) : filtered;
	const draftOpen =
		draft && draft.parentId !== null
			? { [String(draft.parentId)]: true }
			: {};
	const scopeLabels = {
		all: String(scope.allLabel),
		unfiled: scopeUnfiledLabel(scope),
	};
	// Under the scope's heading these two are text rows: the folders below
	// them carry the icons. A null All count shows no number.
	const fixedRows = libraryRows(allCount, uncategorizedCount, null).map(
		(row) => ({
			...row,
			label: scopeLabels[row.kind],
			plain: true,
			...(row.kind === 'all' && null === allCount ? { count: null } : {}),
		})
	);

	return [
		{
			id: SIDEBAR_SECTION_FOLDERS,
			label: String(scope.heading),
			folderRowCount: countSidebarRows(folders),
			items: markDropReady([...fixedRows, ...folders], drag),
			// The whole tree, not a search's result: the control stays put
			// while the user types.
			expandable: nodes.some((node) => nodeChildren(node).length > 0),
			expandedIds: openRowIds(
				folders,
				{ ...openState, ...draftOpen },
				() => expandAll,
				searching
			),
		},
		...(Array.isArray(hostSections) ? hostSections : []).map((section) =>
			hostSection(
				section,
				openState,
				drag,
				expandedHostSections[section.id] === true
			)
		),
	];
}

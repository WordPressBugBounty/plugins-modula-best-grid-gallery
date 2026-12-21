/**
 * The organizer sidebar of a host's folder scope (ADR 0061): New folder and
 * the tree search, one group under the scope's heading (All, the no-folder
 * row and the tree, with Expand all / Collapse all), and the host sections
 * registered for the scope. The host mounts it beside its own list and keeps
 * that list: the sidebar reports the view the user chose and what was
 * dropped where, moves through the library's REST and touches no page URL,
 * `wp.media` or host markup. Drawn with the Media Library sidebar's sections, rows, row menus
 * and drop rule.
 */
import {
	forwardRef,
	useCallback,
	useEffect,
	useImperativeHandle,
	useRef,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import {
	AdminUiRoot,
	Button,
	ConfirmDialog,
	Notice,
	SearchField,
	Spinner,
} from './design-system';
import {
	createFolderRequest,
	deleteFolderRequest,
	parentIdForCreate,
	renameFolderRequest,
	restErrorMessage,
	treeRequest,
	unwrapTreeResponse,
	viewAfterDeletingFolder,
} from './folderTreeCrud';
import {
	FOLDER_DRAG_TYPE,
	folderMoveRequests,
	setFolderDragActive,
	setInternalDragActive,
} from './folderTreeDrag';
import {
	DRAFT_ROW_ID,
	SIDEBAR_SECTION_FOLDERS,
	dropIntent,
	dropPositions,
	folderDrag,
	scopeSidebarSections,
	scopeUnfiledLabel,
	withoutSectionOpenState,
} from './mediaLibrarySidebarModel';
import SectionExpandAllToggle from './SectionExpandAllToggle';
import { moveTargets } from './attachmentAssign';
import { FOLDER_VIEW_UNCATEGORIZED } from './mediaLibraryView';
import {
	deleteFolderMessage,
	moveObjectsRequest,
	moveResult,
	objectsMovedMessage,
	objectsRestoredMessage,
	scopedRequest,
	undoObjectsMove,
} from './folderScopeRequests';
import { readScopeTreeExpanded, writeScopeTreeExpanded } from './sidebarChrome';
import { useSidebarRowMenu } from './SidebarRowMenu';
import SidebarSection from './SidebarSection';
import { SidebarIcon } from './sidebarIcons';
import { folderSearchMessage } from './treeSearch';
import { useHostSectionRows } from './useHostSectionRows';

// Stable default: a fresh `[]` each render would reload the host sections forever.
const NO_HOST_SECTIONS = [];

/**
 * @return {Storage|null} The browser's localStorage, when there is one.
 */
function browserStorage() {
	return typeof window !== 'undefined' ? window.localStorage : null;
}

/**
 * @param {Array}  nodes REST folder tree.
 * @param {number} id
 * @return {string} The folder's name, '' when it is not in the tree.
 */
function folderName(nodes, id) {
	for (const node of nodes) {
		if (Number(node.id) === id) {
			return String(node.name ?? '');
		}
		const found = folderName(node.children ?? [], id);
		if (found !== '') {
			return found;
		}
	}
	return '';
}

/**
 * @param {Object} item Sidebar model row.
 * @return {boolean} Whether the row is one of the scope's objects, which a drag moves.
 */
function isObjectRow(item) {
	return item.kind === 'host-row' && Number.isInteger(item.objectId);
}

/**
 * @param {EntryDrag|null} entryDrag The host's entries being dragged, or null.
 * @return {Object|null} The sidebar model's drag for them, or null.
 */
function entriesDrag(entryDrag) {
	if (!entryDrag?.sectionId) {
		return null;
	}
	return {
		kind: 'entries',
		sectionId: entryDrag.sectionId,
		excludedRowIds: (entryDrag.excludedRowIds ?? []).map(String),
	};
}

/**
 * @typedef {Object} FolderScopeDefinition A scope as the library's PHP projects it (`folder_scopes()->definitions()`).
 * @property {string}                               id              Scope id.
 * @property {string}                               heading         The group's heading, over All, the no-folder row and the tree.
 * @property {string}                               allLabel        The All row.
 * @property {string}                               [unfiledLabel]  The row of objects in no folder; '' or absent for "Unfiled".
 * @property {string}                               [noFoldersText] A line under the group's rows while the scope has no folders; '' or absent for none.
 * @property {{ singular: string, plural: string }} countLabel      What the scope holds, for messages.
 */

/**
 * @typedef {Object} FolderMoveReport What a move did, as the host is told.
 * @property {number[]}               objectIds What was asked to move.
 * @property {'uncategorized'|number} view      Where: a folder of the scope, or Unfiled.
 * @property {number}                 folderId  The folder id; 0 for Unfiled.
 * @property {string}                 label     The folder's name, or the scope's no-folder label.
 * @property {number[]}               moved     Ids that moved.
 * @property {number[]}               skipped   Ids the host refused (the user may not move them).
 * @property {string|null}            undo      Token for `undo()`, or null.
 */

/**
 * @typedef {Object} EntryDrag The host's own entries being dragged from its list onto a row of one of its sections.
 * @property {string}   sectionId        The host section whose rows (those that `takes_entries`) take them.
 * @property {string[]} [excludedRowIds] Rows of that section they cannot land on (where they come from).
 * @property {string}   hint             Shown under the sidebar while they are dragged ("Drop on … to move").
 */

/**
 * @typedef {Object} EntriesDropReport Where the host's entries were dropped; the host does the rest.
 * @property {string} sectionId The host section.
 * @property {string} rowId     The host's row id.
 * @property {string} label     The row's name.
 */

/**
 * @param {Object}                props
 * @param {FolderScopeDefinition} props.scope             The folder scope.
 * @param {string|number}         props.view              The chosen view: 'all', 'uncategorized', a folder id or a host row view.
 * @param {Function}              props.onViewChange      Receives the view the user chose.
 * @param {boolean}               [props.canManage]       Whether the user may create, rename, nest, delete folders and move objects.
 * @param {number[]|null}         [props.draggedIds]      The host's object ids being dragged now, or null.
 * @param {Function}              [props.onMove]          Receives a `FolderMoveReport` after a drop moved objects.
 * @param {EntryDrag|null}        [props.entryDrag]       The host's own entries being dragged now, or null.
 * @param {Function}              [props.onEntriesDrop]   Receives an `EntriesDropReport` when they are dropped on a row that takes them.
 * @param {Function}              [props.onFoldersChange] Called with no arguments after the user created, renamed, nested, reordered or deleted a folder, so the host can refresh its rows; not when nothing went through, and not when a deletion changed the chosen view (`onViewChange` reports that).
 * @param {string}                [props.label]           The landmark's name; the scope's heading by default.
 * @param {Array}                 [props.hostSections]    Host section definitions registered for the scope.
 * @param {number}                [props.userId]          Current user, for remembered choices.
 * @param {Object|null}           [props.allRow]          `{ label, count }` for the All row while the host's list is not the scope's objects (count null: no number); the scope's label and count otherwise.
 * @param {Object}                ref                     Receives `{ moveTargets(), move( objectIds, view ), undo( token ), refresh(), refreshSection( sectionId ) }`.
 * @return {import('@wordpress/element').JSX.Element} The organizer sidebar.
 */
function FolderOrganizer(
	{
		scope,
		view,
		onViewChange,
		canManage = false,
		draggedIds = null,
		onMove,
		entryDrag = null,
		onEntriesDrop,
		onFoldersChange,
		label = '',
		hostSections = NO_HOST_SECTIONS,
		allRow = null,
		userId = 0,
	},
	ref
) {
	const [status, setStatus] = useState('loading');
	const [tree, setTree] = useState([]);
	const [allCount, setAllCount] = useState(0);
	const [uncategorizedCount, setUncategorizedCount] = useState(0);
	const [treeQuery, setTreeQuery] = useState('');
	const [openState, setOpenState] = useState({});
	const [openSections, setOpenSections] = useState({});
	const [expandAll, setExpandAll] = useState(() =>
		readScopeTreeExpanded(browserStorage(), scope.id, userId)
	);
	// By host section id: its own Expand all is on. For the visit only;
	// a host section's rows start closed.
	const [expandedHostSections, setExpandedHostSections] = useState({});
	// The folder being dragged in the tree (sidebar model `SidebarDrag`).
	const [draggedFolder, setDraggedFolder] = useState(null);
	// The object a host section's row is, while that row is dragged: `[id]` or null.
	const [draggedRowIds, setDraggedRowIds] = useState(null);
	// A folder being created (`{ parentId }`), its name typed in place.
	const [draft, setDraft] = useState(null);
	const [renamingId, setRenamingId] = useState(null);
	const [deleteTarget, setDeleteTarget] = useState(null);
	const [error, setError] = useState('');
	// What the last move or Undo did, for screen readers.
	const [announcement, setAnnouncement] = useState('');
	const hostRows = useHostSectionRows(hostSections, setError);
	// What a folder's ⋮ menu runs: New subfolder, Rename and Delete only.
	// ⋮ and Shift+F10 only: inside a host's page, a right-click on a row
	// keeps the browser's menu; only the media sidebars replace it.
	const { renderActions: renderRowMenu } = useSidebarRowMenu({
		createChild: (parentId) => openCreate(parentId),
		rename: (id) => {
			setDraft(null);
			setRenamingId(String(id));
		},
		remove: (id, name) => setDeleteTarget({ id, name }),
	});

	// The host's objects being dragged: a row of one of its sections, or what
	// the host drags from its own list.
	const draggedObjectIds = draggedRowIds ?? draggedIds;
	const hostDragging =
		canManage &&
		Array.isArray(draggedObjectIds) &&
		draggedObjectIds.length > 0;
	const drag =
		draggedFolder ??
		(hostDragging ? { kind: 'objects' } : null) ??
		entriesDrag(entryDrag);
	const sections = scopeSidebarSections({
		scope: allRow ? { ...scope, allLabel: allRow.label } : scope,
		tree,
		allCount: allRow ? allRow.count : allCount,
		uncategorizedCount,
		query: treeQuery,
		selected: view,
		openState,
		expandAll,
		expandedHostSections,
		drag,
		draft,
		hostSections: hostRows.sections,
	});
	const foldersSection = sections.find(
		(section) => section.id === SIDEBAR_SECTION_FOLDERS
	);
	const unfiledLabel = scopeUnfiledLabel(scope);
	const noFoldersText = String(scope.noFoldersText ?? '').trim();

	const inScope = useCallback(
		(request) => scopedRequest(request, scope.id),
		[scope.id]
	);

	// Aborted when the organizer unmounts or its scope changes, so a late
	// tree answer never sets state; every load and reload of this scope uses it.
	const treeSignal = useRef(null);

	/**
	 * @param {AbortSignal|null} signal The current scope's signal.
	 * @return {Promise<void>} Rejects on failure; sets nothing once aborted.
	 */
	const loadTree = useCallback(
		async (signal) => {
			const response = await apiFetch({
				...inScope(treeRequest()),
				signal,
			});
			if (signal?.aborted) {
				return;
			}
			const unwrapped = unwrapTreeResponse(response);
			setTree(unwrapped.tree);
			setAllCount(unwrapped.allCount);
			setUncategorizedCount(unwrapped.uncategorizedCount);
			setStatus('ready');
		},
		[inScope]
	);

	/**
	 * Fresh counts after a change; a failure is shown, never thrown.
	 *
	 * @return {Promise<void>}
	 */
	const reloadTree = useCallback(async () => {
		const signal = treeSignal.current;
		try {
			await loadTree(signal);
		} catch (err) {
			if (signal?.aborted) {
				return;
			}
			setError(
				restErrorMessage(
					err,
					__('Could not load the folders.', 'modula-best-grid-gallery')
				)
			);
		}
	}, [loadTree]);

	useEffect(() => {
		const controller = new AbortController();
		treeSignal.current = controller.signal;
		setStatus('loading');
		loadTree(controller.signal).catch((err) => {
			if (controller.signal.aborted) {
				return;
			}
			setStatus('error');
			setError(
				restErrorMessage(
					err,
					__('Could not load the folders.', 'modula-best-grid-gallery')
				)
			);
		});
		return () => controller.abort();
	}, [loadTree]);

	/**
	 * Moves the host's objects into a folder of the scope or Unfiled, and
	 * reports what moved to the host.
	 *
	 * @param {number[]}               objectIds
	 * @param {'uncategorized'|number} targetView
	 * @return {Promise<FolderMoveReport|null>} The report, or null when the move failed (the sidebar shows why).
	 */
	const move = useCallback(
		async (objectIds, targetView) => {
			let payload;
			try {
				payload = await apiFetch(
					moveObjectsRequest(scope.id, objectIds, targetView)
				);
			} catch (err) {
				setError(
					restErrorMessage(
						err,
						__('Could not move them.', 'modula-best-grid-gallery')
					)
				);
				return null;
			}
			const unfiled = targetView === FOLDER_VIEW_UNCATEGORIZED;
			const report = {
				objectIds,
				view: targetView,
				folderId: unfiled ? 0 : Number(targetView),
				label: unfiled
					? unfiledLabel
					: folderName(tree, Number(targetView)),
				...moveResult(payload),
			};
			setError('');
			setAnnouncement(
				objectsMovedMessage({
					count: report.moved.length,
					countLabel: scope.countLabel,
					targetLabel: report.label,
				})
			);
			await reloadTree();
			onMove?.(report);
			return report;
		},
		[onMove, reloadTree, scope.countLabel, scope.id, tree, unfiledLabel]
	);

	/**
	 * @param {string} token The Undo token a move reported.
	 * @return {Promise<{ restored: number[], skipped: number[] }|null>} What went back, or null when the Undo failed.
	 */
	const undo = useCallback(
		async (token) => {
			let result;
			try {
				result = await undoObjectsMove(scope.id, token);
			} catch (err) {
				setError(
					restErrorMessage(
						err,
						__('Could not undo the move.', 'modula-best-grid-gallery')
					)
				);
				return null;
			}
			setError('');
			setAnnouncement(objectsRestoredMessage());
			await reloadTree();
			return result;
		},
		[reloadTree, scope.id]
	);

	useImperativeHandle(
		ref,
		() => ({
			moveTargets: () =>
				moveTargets(tree).map((target) =>
					target.view === FOLDER_VIEW_UNCATEGORIZED
						? { ...target, label: unfiledLabel }
						: target
				),
			move,
			undo,
			refresh: reloadTree,
			refreshSection: hostRows.refreshSection,
		}),
		[hostRows.refreshSection, move, reloadTree, tree, undo, unfiledLabel]
	);

	/**
	 * Runs folder requests one by one, then reloads the tree; the first
	 * failure is shown and stops the rest.
	 *
	 * @param {Array}  requests apiFetch requests (unscoped).
	 * @param {string} failure  Shown when one fails.
	 * @return {Promise<number>} How many went through.
	 */
	const runFolderRequests = async (requests, failure) => {
		let applied = 0;
		try {
			for (const request of requests) {
				await apiFetch(inScope(request));
				applied++;
			}
			setError('');
		} catch (err) {
			setError(restErrorMessage(err, failure));
		}
		await reloadTree();
		return applied;
	};

	/**
	 * Creates, renames or moves folders, and tells the host when any of it
	 * went through: a path the host shows may have changed.
	 *
	 * @param {Array}  requests apiFetch requests (unscoped).
	 * @param {string} failure  Shown when one fails.
	 * @return {Promise<void>}
	 */
	const changeFolders = async (requests, failure) => {
		if ((await runFolderRequests(requests, failure)) > 0) {
			onFoldersChange?.();
		}
	};

	const openCreate = (parentId) => {
		setRenamingId(null);
		setDraft({
			parentId:
				parentId === undefined ? parentIdForCreate(view) : parentId,
		});
	};

	const onEditCommit = (item, name) => {
		if (item.kind === 'draft') {
			const parentId = draft?.parentId ?? null;
			setDraft(null);
			changeFolders(
				[createFolderRequest({ name, parentId })],
				__('Could not create the folder.', 'modula-best-grid-gallery')
			);
			return;
		}
		setRenamingId(null);
		if (name !== item.label) {
			changeFolders(
				[renameFolderRequest({ id: item.view, name })],
				__('Could not rename the folder.', 'modula-best-grid-gallery')
			);
		}
	};

	const onEditCancel = () => {
		setDraft(null);
		setRenamingId(null);
	};

	const confirmDelete = async () => {
		const target = deleteTarget;
		setDeleteTarget(null);
		const deleted = await runFolderRequests(
			[deleteFolderRequest({ id: target.id })],
			__('Could not delete the folder.', 'modula-best-grid-gallery')
		);
		if (deleted === 0) {
			return;
		}
		// `tree` is still this render's tree, from before the deletion.
		const nextView = viewAfterDeletingFolder(view, target.id, tree);
		// The chosen view went with the folder: the host's new view brings
		// fresh rows. Otherwise its objects are now Unfiled, which the host
		// may be showing.
		if (nextView !== view) {
			onViewChange(nextView);
			return;
		}
		onFoldersChange?.();
	};

	const runFolderMove = (intent) => {
		const result = folderMoveRequests({ tree, ...intent });
		if (result.reason === 'cycle') {
			setError(
				__(
					'A folder cannot move into itself or one of its subfolders.',
					'modula-best-grid-gallery'
				)
			);
			return;
		}
		if (result.requests.length > 0) {
			changeFolders(
				result.requests,
				__('Could not move the folder.', 'modula-best-grid-gallery')
			);
		}
	};

	const onRowDrop = (item, position) => {
		const intent = dropIntent(item, position, drag);
		setDraggedFolder(null);
		setDraggedRowIds(null);
		if (intent?.type === 'move-objects') {
			move(draggedObjectIds, intent.view);
		} else if (intent?.type === 'drop-entries') {
			onEntriesDrop?.({
				sectionId: intent.sectionId,
				rowId: intent.rowId,
				label: intent.label,
			});
		} else if (intent?.type === 'move-folder') {
			runFolderMove({
				folderId: intent.folderId,
				placement: intent.placement,
				targetId: intent.targetId,
			});
		}
	};

	const onRowDragStart = (item, event) => {
		event.dataTransfer.effectAllowed = 'move';
		setInternalDragActive(document, true);
		if (isObjectRow(item)) {
			// Browsers start a drag only with some data; the tree never reads it.
			event.dataTransfer.setData('text/plain', item.label);
			setDraggedRowIds([item.objectId]);
			return;
		}
		event.dataTransfer.setData(FOLDER_DRAG_TYPE, String(item.view));
		setDraggedFolder(folderDrag(tree, item.view));
		setFolderDragActive(document, true);
	};

	const onRowDragEnd = () => {
		setDraggedFolder(null);
		setDraggedRowIds(null);
		setFolderDragActive(document, false);
		setInternalDragActive(document, false);
	};

	const treeProps = {
		currentId: String(view),
		onSelect: (item) => item.view !== null && onViewChange(item.view),
		onExpandedChange: (id, open) =>
			setOpenState((prev) => ({ ...prev, [id]: open })),
		renderActions: canManage ? renderRowMenu : undefined,
		editingId: draft ? DRAFT_ROW_ID : renamingId,
		editLabel: __('Folder name', 'modula-best-grid-gallery'),
		onEditCommit,
		onEditCancel,
		getDropPositions: (item) => dropPositions(item, drag),
		onDrop: onRowDrop,
		canDrag: (item) =>
			canManage && (item.kind === 'folder' || isObjectRow(item)),
		onDragStart: onRowDragStart,
		onDragEnd: onRowDragEnd,
	};

	// What the drag in progress lands on: folders for the scope's objects, the
	// host's own words for its entries.
	let dropHint = '';
	if (hostDragging) {
		dropHint = __('Drop on a folder to move', 'modula-best-grid-gallery');
	} else if (drag?.kind === 'entries') {
		dropHint = entryDrag.hint;
	}

	/**
	 * @param {Object} section Sidebar model section.
	 * @return {boolean} Whether its rows are open by default now.
	 */
	const isSectionExpanded = (section) =>
		section.id === SIDEBAR_SECTION_FOLDERS
			? expandAll
			: expandedHostSections[section.hostId] === true;

	/**
	 * Expand all or Collapse all of one section: its rows take the new
	 * default, the rows of the other sections stay as the user left them.
	 * The folders' choice is remembered per scope and user.
	 *
	 * @param {Object} section Sidebar model section.
	 */
	const toggleSectionExpanded = (section) => {
		const next = !isSectionExpanded(section);
		setOpenState((prev) => withoutSectionOpenState(prev, section.id));
		if (section.id !== SIDEBAR_SECTION_FOLDERS) {
			setExpandedHostSections((prev) => ({
				...prev,
				[section.hostId]: next,
			}));
			return;
		}
		setExpandAll(next);
		writeScopeTreeExpanded(browserStorage(), scope.id, userId, next);
	};

	/**
	 * Under the group's All and no-folder rows. A scope with no folders shows
	 * the host's line for that state (`noFoldersText`), or nothing: those two
	 * rows and New folder say enough. The line is plain text of the group, not
	 * a live region: it would be announced again after every reload of the tree.
	 *
	 * @return {import('@wordpress/element').JSX.Element|null} Loading, error, no-folders or no-match state of the tree.
	 */
	const folderStatus = () => {
		if (status === 'loading') {
			return (
				<div className="wpchill-folders-sidebar__status" role="status">
					<Spinner size={16} />
					<span>{__('Loading folders…', 'modula-best-grid-gallery')}</span>
				</div>
			);
		}
		if (status === 'error' && !error) {
			return (
				<p className="wpchill-folders-sidebar__status" role="alert">
					{__('Could not load the folders.', 'modula-best-grid-gallery')}
				</p>
			);
		}
		if (status !== 'ready') {
			return null;
		}
		// The stored tree, not the rows shown: a search or a folder being
		// named changes those, not whether the scope has folders.
		if (tree.length === 0) {
			return noFoldersText !== '' ? (
				<p className="wpchill-folders-sidebar__status">
					{noFoldersText}
				</p>
			) : null;
		}
		if (foldersSection.folderRowCount === 0) {
			return (
				<p className="wpchill-folders-sidebar__status">
					{__('No folders match.', 'modula-best-grid-gallery')}
				</p>
			);
		}
		return null;
	};

	/**
	 * @param {Object} section Sidebar model section.
	 * @return {import('@wordpress/element').JSX.Element|null} Its Expand all / Collapse all, while a row of it has rows under it.
	 */
	const renderExpandAllToggle = (section) =>
		section.expandable ? (
			<SectionExpandAllToggle
				sectionLabel={section.label}
				expanded={isSectionExpanded(section)}
				onToggle={() => toggleSectionExpanded(section)}
			/>
		) : null;

	return (
		<AdminUiRoot className="wpchill-folders-organizer">
			<nav
				className="wpchill-folders-sidebar__nav"
				aria-label={label || scope.heading}
			>
				{canManage ? (
					<div className="wpchill-folders-sidebar__toolbar">
						<Button
							variant="secondary"
							className="wpchill-folders-sidebar__new-folder"
							icon={<SidebarIcon name="new-folder" />}
							onClick={() => openCreate()}
						>
							{__('New folder', 'modula-best-grid-gallery')}
						</Button>
					</div>
				) : null}

				<div className="wpchill-folders-sidebar__search">
					<SearchField
						label={__('Search folders', 'modula-best-grid-gallery')}
						placeholder={__('Search folders', 'modula-best-grid-gallery')}
						value={treeQuery}
						onChange={setTreeQuery}
						resultCount={
							treeQuery.trim() === ''
								? null
								: foldersSection.folderRowCount
						}
						resultMessage={folderSearchMessage}
					/>
				</div>

				{error ? (
					<Notice
						tone="error"
						role="alert"
						className="wpchill-folders-sidebar__error"
					>
						{error}
					</Notice>
				) : null}

				<div className="wpchill-folders-sidebar__scroll">
					{sections.map((section) => (
						<SidebarSection
							key={section.id}
							section={section}
							open={openSections[section.id] !== false}
							onToggle={(open) =>
								setOpenSections((prev) => ({
									...prev,
									[section.id]: open,
								}))
							}
							footer={
								section.id === SIDEBAR_SECTION_FOLDERS
									? folderStatus()
									: null
							}
							headingAction={renderExpandAllToggle(section)}
							onSearch={hostRows.searchSection}
							treeProps={treeProps}
						/>
					))}
				</div>

				{/* After the tree and out of the flow (organizer.scss): it
				    appears as the drag starts, so it must not move the rows. */}
				{dropHint ? (
					<p className="wpchill-folders-sidebar__drop-hint">
						{dropHint}
					</p>
				) : null}

				<p
					className="wpchill-folders-sidebar__announcement"
					role="status"
				>
					{announcement}
				</p>

				<ConfirmDialog
					open={Boolean(deleteTarget)}
					title={sprintf(
						/* translators: %s: folder name. */
						__('Delete “%s”?', 'modula-best-grid-gallery'),
						deleteTarget?.name ?? ''
					)}
					message={
						deleteTarget
							? deleteFolderMessage({
									tree,
									folderId: deleteTarget.id,
									name: deleteTarget.name,
									countLabel: scope.countLabel,
									unfiledLabel,
								})
							: ''
					}
					confirmLabel={__('Delete', 'modula-best-grid-gallery')}
					onConfirm={confirmDelete}
					onCancel={() => setDeleteTarget(null)}
				/>
			</nav>
		</AdminUiRoot>
	);
}

export default forwardRef(FolderOrganizer);

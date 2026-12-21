/**
 * Folders workspace (Media → Folders) on admin-ui, after artboard 10 in its
 * `media` mode: the page header with the summary and Add files, the shared
 * sidebar (folders, Unfiled, Favorites, storage, then the collections,
 * discovery and importer panels), the files as a grid or a list, the
 * selection bar and messages. Folders only: no host section here.
 */

import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useReducer,
	useRef,
	useState,
} from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import {
	AdminPage,
	AdminUiRoot,
	Button,
	ConfirmDialog,
	Menu,
	MenuItem,
	PageHeader,
	Segmented,
	SelectionBar,
	Spinner,
	Toast,
} from './design-system';
import FolderTree from './FolderTree';
import FolderNameDialog from './FolderNameDialog';
import FileNameDialog from './FileNameDialog';
import WorkspaceFiles from './WorkspaceFiles';
import {
	createFolderRequest,
	deleteFolderRequest,
	deleteMediaFolderMessage,
	deletedMediaFolderMessage,
	deleteUndoToken,
	folderRestoreMessage,
	parentIdForCreate,
	renameFolderRequest,
	restErrorMessage,
	restoreFolderRequest,
	treeRequest,
	trimmedFolderName,
	unwrapTreeResponse,
	viewAfterDeletingFolder,
	viewAfterFolderRestore,
} from './folderTreeCrud';
import { toggleFavoriteRequest } from './favorites';
import {
	mergeMoveReplies,
	moveFilesRequests,
	moveMessage,
	moveTargets,
	undoMoveRequests,
	undoStorage,
} from './attachmentAssign';
import {
	clipboardRequest,
	duplicateAttachmentRequest,
	fileOnStorageReason,
	getClipboardRequest,
	pasteFolderIdFromView,
	renameAttachmentRequest,
	replaceAttachmentRequest,
} from './fileOps';
import {
	DISCOVERY_VIEW_DUPLICATES,
	DISCOVERY_VIEW_UNUSED,
	FOLDER_VIEW_ALL,
	FOLDER_VIEW_FAVORITES,
	parseViewMode,
	resolveLibraryView,
	selectionLabel,
	showingFilesLabel,
	workspaceEmptyMessage,
	workspaceObjectsRequest,
	workspaceSidebarSections,
	workspaceSummary,
	workspaceTitle,
} from './workspaceView';
import {
	WORKSPACE_PAGE_SIZE,
	emptyListing,
	hasMoreFiles,
	isNextPageFor,
	listingReducer,
	nextListingPage,
	pagedGrid,
} from './workspaceListing';
import {
	SIDEBAR_SECTION_FOLDERS,
	dropIntent,
	dropPositions,
	folderDrag,
} from './mediaLibrarySidebarModel';
import {
	FOLDER_DRAG_TYPE,
	dropPayloadKind,
	folderMoveRequests,
	parseFolderDragId,
} from './folderTreeDrag';
import {
	ROW_ACTION_EVENT,
	ROW_ACTION_SLOT_MEDIA_FOLDER,
	ROW_ACTION_SLOT_REMOTE_PREFIX,
	rowActionEventDetail,
	rowActionsForSlot,
} from './rowActions';
import FoldersImportPanel from './FoldersImportPanel';
import { LockedCollectionsPanel, LockedDiscoveryPanel } from './lockedPanels';
import RegisteredPanel from './RegisteredPanel';
import { slotRegistry, useSlotEntries } from './slotRegistry';
import {
	SectionControllers,
	folderDecorator,
	registeredSections,
	sectionActions,
	sectionDragFor,
	sectionDragOfKind,
	useSectionHost,
	useSectionModels,
	useSectionViews,
	viewOwnerOf,
	withMoveNotes,
} from './slotSections';
import {
	duplicateFolderTreeRequest,
	setFolderColorRequest,
} from './foldersEntitlement';
import {
	importDesktopFolderDrop,
	isDesktopFolderDrop,
	uploadFileToFolder,
} from './desktopImport';

// Defaults are module constants: a fresh `{}` per render would re-run the
// grid loads on every render.
const NO_ROW_ACTIONS = {};
const VIEW_MODE_KEY = 'wpchillFoldersViewMode';

/**
 * @return {'grid'|'list'} The view mode chosen last on this browser.
 */
function storedViewMode() {
	try {
		return parseViewMode(window.localStorage.getItem(VIEW_MODE_KEY));
	} catch (err) {
		// Storage blocked (private mode, policy): the grid, as by default.
		return 'grid';
	}
}

/**
 * @param {DataTransfer|null} dataTransfer
 * @return {number[]} The workspace files a drag carries (`text/plain` "11,12").
 */
function draggedFileIds(dataTransfer) {
	return String(dataTransfer?.getData?.('text/plain') || '')
		.split(',')
		.map(Number)
		.filter((id) => Number.isInteger(id) && id > 0);
}

/**
 * @param {Object}  args
 * @param {string}  args.discoveryView
 * @param {Object}  args.collection    `{ id, name }`; id 0 for none.
 * @param {unknown} args.view
 * @return {import('./workspaceView').WorkspaceSubject} What the grid shows.
 */
function subjectFor({ discoveryView, collection, view }) {
	if (discoveryView === DISCOVERY_VIEW_UNUSED) {
		return { kind: 'unused' };
	}
	if (discoveryView === DISCOVERY_VIEW_DUPLICATES) {
		return { kind: 'duplicates' };
	}
	if (collection.id > 0) {
		return { kind: 'collection', id: collection.id, name: collection.name };
	}
	return { kind: 'view', view };
}

/**
 * @param {import('./workspaceView').WorkspaceSubject} subject
 * @return {string} Which listing the subject's pages belong to.
 */
function subjectKey(subject) {
	return `${subject.kind}:${subject.view ?? subject.id ?? ''}`;
}

/**
 * The request for what the grid shows: a library view's files, or the
 * registered `workspaceView` entry whose id is the subject's kind (a
 * collection, unused files, duplicates). A subject whose view is no longer
 * registered lists the library's files.
 *
 * @param {import('./workspaceView').WorkspaceSubject} subject
 * @param {number}                                     page
 * @return {{ request: Object, fallback: string, toGrid: Function }} The request for what the grid shows, its error message, and how its answer becomes the grid.
 */
function gridRequest(subject, page) {
	const paging = { page, perPage: WORKSPACE_PAGE_SIZE };
	const registered = slotRegistry()
		.entries('workspaceView')
		.find((entry) => entry.id === subject.kind);
	if (registered && typeof registered.gridRequest === 'function') {
		return registered.gridRequest(subject, paging);
	}
	return {
		request: workspaceObjectsRequest({
			folder: subject.view,
			...paging,
		}),
		fallback: __('Could not load files.', 'modula-best-grid-gallery'),
		toGrid: pagedGrid,
	};
}

/**
 * Reads the subject's first `pages` pages one after another.
 *
 * @param {import('./workspaceView').WorkspaceSubject} subject
 * @param {number}                                     pages
 * @return {Promise<{ objects: Array, groups: Array, total: number }>} The pages' files, the last answer's groups and total.
 */
async function readGridPages(subject, pages) {
	const objects = [];
	let last = null;
	for (let pageNum = 1; pageNum <= pages; pageNum++) {
		const { request, toGrid } = gridRequest(subject, pageNum);
		last = toGrid(await apiFetch(request));
		objects.push(...last.objects);
	}
	return { objects, groups: last.groups, total: last.total };
}

/**
 * Storage (its section, views, New folder picker, move notes, marks and
 * header link) arrives through the place slots (slotSections.jsx).
 *
 * @param {Object} props
 * @param {Object} [props.rowActions]       Host row actions by slot.
 * @param {string} [props.mediaUrl]         Media Library page.
 * @param {string} [props.uploadUrl]        async-upload.php.
 * @param {string} [props.uploadNonce]      Its nonce.
 * @param {string} [props.foldersUpsellUrl] Upsell of the locked Collections and Discovery panels.
 * @return {import('@wordpress/element').JSX.Element} Workspace page.
 */
export default function FoldersWorkspaceApp({
	rowActions = NO_ROW_ACTIONS,
	mediaUrl = '',
	uploadUrl = '',
	uploadNonce = '',
	foldersUpsellUrl = '',
}) {
	// A registered panel takes the place the locked one has (ADR 0062, part 6).
	const panels = useSlotEntries('sidebarPanel');
	const collectionsPanel = panels.find((entry) => entry.id === 'collections');
	const discoveryPanel = panels.find((entry) => entry.id === 'discovery');
	// The place slots (paid-code-to-pro 29): storage's, when it is registered.
	const sectionEntries = useSlotEntries('sidebarSection');
	const viewOwners = useSlotEntries('viewOwner');
	const createFields = useSlotEntries('folderCreateField');
	const moveNotes = useSlotEntries('moveNote');
	const rowMarks = useSlotEntries('rowMark');
	const headerLinks = useSlotEntries('headerLink');
	const [sectionModels, publishSection] = useSectionModels();
	const sectionViews = useSectionViews(sectionModels);

	const [tree, setTree] = useState([]);
	const [allCount, setAllCount] = useState(0);
	const [uncategorizedCount, setUncategorizedCount] = useState(0);
	const [favoritesCount, setFavoritesCount] = useState(0);
	const [treeStatus, setTreeStatus] = useState('loading');
	const [view, setView] = useState(FOLDER_VIEW_ALL);
	const [viewMode, setViewMode] = useState(storedViewMode);
	// The files shown, page after page ("Load more").
	const [listing, dispatchListing] = useReducer(
		listingReducer,
		undefined,
		emptyListing
	);
	const { objects, total } = listing;
	// Read by the loaders, which must not re-run when a page lands.
	const listingRef = useRef(listing);
	// Bumped by every first-page load and re-read: an older answer is dropped.
	const gridRequestRef = useRef(0);
	// Where the files list puts focus once a page lands (-1: nowhere).
	const focusIndexRef = useRef(-1);
	const filesAreaRef = useRef(null);
	const [loadingMore, setLoadingMore] = useState(false);
	const [loadMoreError, setLoadMoreError] = useState('');
	const [duplicateGroups, setDuplicateGroups] = useState([]);
	const [loadingObjects, setLoadingObjects] = useState(true);
	const [toast, setToast] = useState(null);
	const [treeQuery, setTreeQuery] = useState('');
	const [nameDialog, setNameDialog] = useState(null);
	const [deleteTarget, setDeleteTarget] = useState(null);
	const [busyId, setBusyId] = useState(0);
	const [selectedIds, setSelectedIds] = useState([]);
	const [moveMenuOpen, setMoveMenuOpen] = useState(false);
	const [clipboard, setClipboard] = useState({
		mode: 'idle',
		attachment_ids: [],
	});
	const [renameTarget, setRenameTarget] = useState(null);
	const replaceInputRef = useRef(null);
	const folderInputRef = useRef(null);
	const addFilesInputRef = useRef(null);
	const [replaceTargetId, setReplaceTargetId] = useState(0);
	const [importingDesktop, setImportingDesktop] = useState(false);
	const [collection, setCollection] = useState({ id: 0, name: '' });
	const [discoveryView, setDiscoveryView] = useState('');
	// Discovery totals learnt from showing each view (a count costs a scan).
	const [discoveryCounts, setDiscoveryCounts] = useState({});
	// Rows the user opened (true) or closed (false); the model decides the rest.
	const [openState, setOpenState] = useState({});
	// What is being dragged over the sidebar (sidebar model `SidebarDrag`).
	const [drag, setDrag] = useState(null);

	const subject = useMemo(
		() => subjectFor({ discoveryView, collection, view }),
		[discoveryView, collection, view]
	);

	const showError = useCallback((err, fallback) => {
		setToast({
			message: restErrorMessage(err, fallback),
			tone: 'error',
		});
	}, []);

	// The sidebar panels' results (stable: they reload when it changes).
	const notify = useCallback((message, tone) => {
		setToast({ message, tone });
	}, []);

	const loadTree = useCallback(async () => {
		try {
			const payload = unwrapTreeResponse(await apiFetch(treeRequest()));
			setTree(payload.tree);
			setAllCount(payload.allCount);
			setUncategorizedCount(payload.uncategorizedCount);
			setFavoritesCount(payload.favoritesCount);
			setView((current) => resolveLibraryView(current, payload.tree));
			setTreeStatus('ready');
		} catch (err) {
			setTreeStatus('error');
			showError(
				err,
				__('Could not load media folders.', 'modula-best-grid-gallery')
			);
		}
	}, [showError]);

	const listingKey = subjectKey(subject);

	// The subject on screen now. Handlers that change files (an upload, a
	// move, a paste) reload after awaits that can outlast a view switch;
	// their reload must read the view open then, not the one they started
	// on. Set at commit, before any later await resumes.
	const shownRef = useRef({ subject, key: listingKey });
	useLayoutEffect(() => {
		shownRef.current = { subject, key: listingKey };
	}, [subject, listingKey]);

	useLayoutEffect(() => {
		listingRef.current = listing;
	}, [listing]);

	// Whether a `viewOwner` entry owns a view, read by the grid loader, which
	// must not re-run when a section's contents load.
	const ownsViewRef = useRef(() => false);
	useLayoutEffect(() => {
		ownsViewRef.current = (candidate) =>
			viewOwnerOf(viewOwners, sectionViews, candidate) !== null;
	}, [viewOwners, sectionViews]);

	// Totals the sidebar learns from showing a subject.
	const noteViewTotal = useCallback((shown, count) => {
		if (shown.view === FOLDER_VIEW_FAVORITES) {
			setFavoritesCount(count);
		}
		if (
			shown.kind === DISCOVERY_VIEW_UNUSED ||
			shown.kind === DISCOVERY_VIEW_DUPLICATES
		) {
			setDiscoveryCounts((counts) => ({
				...counts,
				[shown.kind]: count,
			}));
		}
	}, []);

	/**
	 * Shows the first `pages` pages of the subject on screen in place of the
	 * files listed: files, the duplicate groups, or nothing for a view a
	 * `viewOwner` entry owns (a storage connection: its contents are in the
	 * sidebar). Pages load in order, 40 a request.
	 */
	const showGridPages = useCallback(
		async (pages) => {
			const { subject: shown, key } = shownRef.current;
			const generation = ++gridRequestRef.current;
			setSelectedIds([]);
			setLoadMoreError('');
			if (shown.kind === 'view' && ownsViewRef.current(shown.view)) {
				dispatchListing({ type: 'reset', key });
				setDuplicateGroups([]);
				setLoadingObjects(false);
				return;
			}
			setLoadingObjects(true);
			try {
				const grid = await readGridPages(shown, pages);
				if (generation !== gridRequestRef.current) {
					return;
				}
				dispatchListing({
					type: 'replace',
					key,
					objects: grid.objects,
					total: grid.total,
					pages,
				});
				setDuplicateGroups(grid.groups);
				noteViewTotal(shown, grid.total);
			} catch (err) {
				if (generation === gridRequestRef.current) {
					showError(err, gridRequest(shown, 1).fallback);
				}
			} finally {
				if (generation === gridRequestRef.current) {
					setLoadingObjects(false);
				}
			}
		},
		[noteViewTotal, showError]
	);

	// A new subject: its first 40 files.
	const loadGrid = useCallback(() => {
		dispatchListing({ type: 'reset', key: listingKey });
		return showGridPages(1);
	}, [listingKey, showGridPages]);

	// After a change to files: the loaded pages read again, so the next
	// page follows on from what they hold now (no gap, no file twice). A
	// subject whose pages are not listed yet reads its first page.
	const refreshGrid = useCallback(() => {
		const current = listingRef.current;
		const pages = current.key === shownRef.current.key ? current.pages : 0;
		return showGridPages(Math.max(1, pages));
	}, [showGridPages]);

	// "Load more": the next page under the files listed. The selection stays.
	const loadMoreFiles = async () => {
		const current = listingRef.current;
		const pageNum = nextListingPage(current);
		const generation = gridRequestRef.current;
		const { request, fallback, toGrid } = gridRequest(subject, pageNum);
		setLoadingMore(true);
		setLoadMoreError('');
		try {
			const grid = toGrid(await apiFetch(request));
			if (generation !== gridRequestRef.current) {
				return;
			}
			const append = {
				type: 'append',
				key: current.key,
				page: pageNum,
				objects: grid.objects,
				total: grid.total,
			};
			// A second answer for the same page is dropped: it must not
			// leave a focus target for a later change to the listing.
			if (isNextPageFor(listingRef.current, append)) {
				focusIndexRef.current = current.objects.length;
			}
			dispatchListing(append);
			noteViewTotal(subject, grid.total);
		} catch (err) {
			if (generation === gridRequestRef.current) {
				setLoadMoreError(restErrorMessage(err, fallback));
			}
		} finally {
			setLoadingMore(false);
		}
	};

	// The first appended file takes focus once its page is drawn.
	useEffect(() => {
		const index = focusIndexRef.current;
		if (index < 0) {
			return;
		}
		focusIndexRef.current = -1;
		const rows = filesAreaRef.current?.querySelectorAll(
			'.wpchill-folders-workspace-file, tbody tr'
		);
		rows?.[index]?.querySelector('button, input')?.focus();
	}, [listing]);

	// After a change to files or folders: counts in the sidebar, then the grid.
	const reloadAll = useCallback(async () => {
		await loadTree();
		await refreshGrid();
	}, [loadTree, refreshGrid]);

	// The reload for the view on screen now: a toast's Undo runs after
	// renders its closure did not see, where reloadAll would read the files
	// of the view the toast was raised on.
	const reloadAllRef = useRef(reloadAll);
	useEffect(() => {
		reloadAllRef.current = reloadAll;
	}, [reloadAll]);

	useEffect(() => {
		loadTree();
	}, [loadTree]);

	useEffect(() => {
		loadGrid();
	}, [loadGrid]);

	useEffect(() => {
		let cancelled = false;
		apiFetch(getClipboardRequest())
			.then((state) => {
				if (cancelled || !state) {
					return;
				}
				setClipboard({
					mode: state.mode || 'idle',
					attachment_ids: Array.isArray(state.attachment_ids)
						? state.attachment_ids
						: [],
				});
			})
			.catch(() => {
				// The clipboard starts idle when it cannot be read; Cut and
				// Copy still work and report their own errors.
			});
		return () => {
			cancelled = true;
		};
	}, []);

	const chooseViewMode = (mode) => {
		const next = parseViewMode(mode);
		setViewMode(next);
		try {
			window.localStorage.setItem(VIEW_MODE_KEY, next);
		} catch (err) {
			// Storage blocked: the choice lasts for this visit only.
		}
	};

	const selectView = (next) => {
		setCollection({ id: 0, name: '' });
		setDiscoveryView('');
		const owned = viewOwnerOf(viewOwners, sectionViews, next) !== null;
		setView(owned ? next : resolveLibraryView(next, tree));
	};

	const selectCollection = (id, name) => {
		setDiscoveryView('');
		setCollection((current) =>
			current.id === id ? { id: 0, name: '' } : { id, name }
		);
	};

	const selectDiscovery = (next) => {
		setCollection({ id: 0, name: '' });
		setDiscoveryView((current) => (current === next ? '' : next));
	};

	/**
	 * Sends requests one after another (each membership change reads the
	 * one before it).
	 *
	 * @param {Array} requests apiFetch requests.
	 * @return {Promise<Array>} Their replies, in order.
	 */
	const runRequests = async (requests) => {
		const replies = [];
		for (const request of requests) {
			replies.push(await apiFetch(request));
		}
		return replies;
	};

	const undoMove = async (tokens) => {
		let replies;
		try {
			replies = await runRequests(undoMoveRequests(tokens));
		} catch (err) {
			showError(err, __('Could not undo the move.', 'modula-best-grid-gallery'));
			await reloadAll();
			return;
		}
		await reloadAll();
		setToast(
			withMoveNotes(
				moveNotes,
				__('Files put back where they were.', 'modula-best-grid-gallery'),
				undoStorage(replies)
			)
		);
	};

	// Files the selection bar, a row menu or a drop filed under `targetView`,
	// in requests of at most MOVE_CHUNK_SIZE files; Undo puts them back by the
	// tokens the move returned, as in the Media Library.
	const moveFiles = async (ids, targetView) => {
		const requests = moveFilesRequests({ objectIds: ids, targetView });
		if (requests.length === 0) {
			return;
		}
		let move;
		try {
			move = mergeMoveReplies(await runRequests(requests));
		} catch (err) {
			showError(err, __('Could not move files.', 'modula-best-grid-gallery'));
			await reloadAll();
			return;
		}
		await reloadAll();
		if (move.moved.length === 0) {
			return;
		}
		setToast({
			...withMoveNotes(
				moveNotes,
				moveMessage({ count: move.moved.length, targetView, tree }),
				move.storage
			),
			action:
				move.undo.length > 0
					? {
							label: __('Undo', 'modula-best-grid-gallery'),
							onClick: () => undoMove(move.undo),
						}
					: undefined,
		});
	};

	const runFolderMove = async (folderId, placement, targetId) => {
		const result = folderMoveRequests({
			tree,
			folderId,
			placement,
			targetId,
		});
		if (result.reason === 'cycle') {
			setToast({
				message: __(
					'Cannot move a media folder into one of its descendants.',
					'modula-best-grid-gallery'
				),
				tone: 'error',
			});
			return;
		}
		try {
			await runRequests(result.requests);
			await loadTree();
		} catch (err) {
			showError(
				err,
				__('Could not move the media folder.', 'modula-best-grid-gallery')
			);
		}
	};

	/**
	 * @param {DataTransfer|null} dataTransfer
	 * @return {Object|null} What is dragged: the drag the page started, else what the payload carries (a section's own kind with its rule).
	 */
	const dragFor = (dataTransfer) => {
		if (drag) {
			return drag;
		}
		const kind = dropPayloadKind(dataTransfer);
		if (kind === 'folder') {
			return folderDrag(tree, parseFolderDragId(dataTransfer));
		}
		const sectionDrag = sectionDragOfKind(sectionModels, kind);
		if (sectionDrag) {
			return sectionDrag.payload;
		}
		return kind ? { kind } : null;
	};

	// Runs what the sidebar model decided a drop means.
	const runDropIntent = {
		'move-files': (intent, dataTransfer) =>
			moveFiles(draggedFileIds(dataTransfer), intent.view),
		'move-folder': (intent) =>
			runFolderMove(intent.folderId, intent.placement, intent.targetId),
	};

	const onRowDrop = (item, position, event) => {
		const dragged = dragFor(event.dataTransfer);
		const intent = dropIntent(item, position, dragged);
		setDrag(null);
		if (!intent) {
			return;
		}
		// A section's drag runs its own drop (storage's ingest).
		const sectionDrag = sectionDragOfKind(sectionModels, dragged?.kind);
		if (sectionDrag) {
			sectionDrag.drop(intent, event.dataTransfer);
			return;
		}
		runDropIntent[intent.type]?.(intent, event.dataTransfer);
	};

	const onRowDragStart = (item, event) => {
		const { dataTransfer } = event;
		if (item.kind === 'folder') {
			dataTransfer.setData(FOLDER_DRAG_TYPE, String(item.view));
			dataTransfer.setData('text/plain', `wpchill-folder:${item.view}`);
			dataTransfer.effectAllowed = 'move';
			setDrag(folderDrag(tree, item.view));
			return;
		}
		const sectionDrag = sectionDragFor(sectionModels, item);
		if (sectionDrag) {
			setDrag(sectionDrag.start(item, dataTransfer));
		}
	};

	const onExpandedChange = (id, open) => {
		setOpenState((prev) => ({ ...prev, [id]: open }));
		const row = findRow(sections, id);
		if (open && row) {
			Object.values(sectionModels).forEach((model) =>
				model.openRow?.(row)
			);
		}
	};

	const onSetFolderColor = async (id, color) => {
		try {
			await apiFetch(setFolderColorRequest(id, color));
			await loadTree();
		} catch (err) {
			showError(
				err,
				__('Could not set folder color.', 'modula-best-grid-gallery')
			);
		}
	};

	const onDuplicateFolder = async (id) => {
		try {
			const copied = await apiFetch(duplicateFolderTreeRequest(id));
			await loadTree();
			if (copied?.id) {
				// The tree in this closure predates the copy; choose it as is.
				setCollection({ id: 0, name: '' });
				setDiscoveryView('');
				setView(Number(copied.id));
			}
		} catch (err) {
			showError(
				err,
				__('Could not duplicate folder.', 'modula-best-grid-gallery')
			);
		}
	};

	/**
	 * @param {number|null} [parentId] The folder a subfolder goes in.
	 * @param {Object}      [preset]   What a section's row asked the fields for (a connection's New folder).
	 */
	const openCreate = (parentId = null, preset = null) => {
		const context = {
			nested: parentId !== null,
			parentId,
			view,
			preset,
		};
		setNameDialog({
			type: 'create',
			parentId,
			// The `folderCreateField` entries' fields (storage's connection picker).
			fields: createFields
				.map((entry) => {
					const field = entry.field(
						context,
						sectionViews[entry.id] ?? null
					);
					return field ? { ...field, entry } : null;
				})
				.filter(Boolean),
			title: __('New media folder', 'modula-best-grid-gallery'),
			confirmLabel: __('Create', 'modula-best-grid-gallery'),
			initialName: '',
		});
	};

	const openRename = (id, name) => {
		setNameDialog({
			type: 'rename',
			id,
			fields: [],
			title: __('Rename media folder', 'modula-best-grid-gallery'),
			confirmLabel: __('Rename', 'modula-best-grid-gallery'),
			initialName: name,
		});
	};

	/**
	 * @param {Object} dialog The dialog's state.
	 * @param {string} name   Trimmed name.
	 * @param {Array}  values Its fields' values.
	 * @return {Object} The create request: a field entry's, else a local folder.
	 */
	const createRequest = (dialog, name, values) => {
		const args = { name, parentId: parentIdForCreate(dialog.parentId) };
		for (const [index, field] of dialog.fields.entries()) {
			const request = field.entry.request(args, values[index]);
			if (request) {
				return request;
			}
		}
		return createFolderRequest(args);
	};

	const submitNameDialog = async (name, ...values) => {
		const trimmed = trimmedFolderName(name);
		if (!trimmed || !nameDialog) {
			return;
		}
		const request =
			nameDialog.type === 'rename'
				? renameFolderRequest({ id: nameDialog.id, name: trimmed })
				: createRequest(nameDialog, trimmed, values);
		try {
			await apiFetch(request);
			setNameDialog(null);
			await loadTree();
		} catch (err) {
			showError(
				err,
				__('Could not save the media folder.', 'modula-best-grid-gallery')
			);
		}
	};

	// Undo of a media folder delete, while its toast shows: the tree, counts
	// and files are read again, and the deleted folder opens again when the
	// delete's view is still open.
	const undoDelete = async (token, { viewBefore, viewAfter }) => {
		let reply;
		try {
			reply = await apiFetch(restoreFolderRequest(token));
		} catch (err) {
			showError(err, __('Could not undo the delete.', 'modula-best-grid-gallery'));
			await reloadAllRef.current();
			return;
		}
		await reloadAllRef.current();
		setView((current) =>
			viewAfterFolderRestore({
				currentView: current,
				viewBefore,
				viewAfter,
			})
		);
		setToast(folderRestoreMessage(reply));
	};

	const onConfirmDelete = async () => {
		if (!deleteTarget) {
			return;
		}
		const nextView = viewAfterDeletingFolder(view, deleteTarget.id, tree);
		const { name } = deleteTarget;
		try {
			const reply = await apiFetch(
				deleteFolderRequest({ id: deleteTarget.id })
			);
			setDeleteTarget(null);
			setView(nextView);
			await loadTree();
			const token = deleteUndoToken(reply);
			setToast({
				message: deletedMediaFolderMessage(name),
				action: token
					? {
							label: __('Undo', 'modula-best-grid-gallery'),
							onClick: () =>
								undoDelete(token, {
									viewBefore: view,
									viewAfter: nextView,
								}),
						}
					: undefined,
			});
		} catch (err) {
			setDeleteTarget(null);
			showError(
				err,
				__('Could not delete media folder.', 'modula-best-grid-gallery')
			);
		}
	};

	const onToggleFavorite = async (object) => {
		const objectId = Number(object.object_id);
		if (!objectId) {
			return;
		}
		setBusyId(objectId);
		try {
			const result = await apiFetch(
				toggleFavoriteRequest(Boolean(object.is_favorite), { objectId })
			);
			const nextFavorite = Boolean(result?.is_favorite);
			setFavoritesCount((count) =>
				nextFavorite ? count + 1 : Math.max(0, count - 1)
			);
			if (subject.view === FOLDER_VIEW_FAVORITES && !nextFavorite) {
				// The file leaves Favorites: the loaded pages are read again,
				// so the next page does not skip the file that moved up.
				await refreshGrid();
				return;
			}
			dispatchListing({
				type: 'patch',
				key: listingKey,
				objectId,
				changes: { is_favorite: nextFavorite },
			});
		} catch (err) {
			showError(err, __('Could not update favorite.', 'modula-best-grid-gallery'));
		} finally {
			setBusyId(0);
		}
	};

	const toggleSelected = (objectId) => {
		const id = Number(objectId);
		setSelectedIds((current) =>
			current.includes(id)
				? current.filter((row) => row !== id)
				: [...current, id]
		);
	};

	const runClipboard = async (action) => {
		const pasteFolderId = pasteFolderIdFromView(view);
		if (action === 'paste' && !pasteFolderId) {
			setToast({
				message: __(
					'Select a media folder to paste into.',
					'modula-best-grid-gallery'
				),
				tone: 'error',
			});
			return;
		}
		try {
			const result = await apiFetch(
				clipboardRequest(action, {
					attachmentIds: selectedIds,
					folderId: pasteFolderId || undefined,
				})
			);
			if (action === 'paste') {
				setClipboard({ mode: 'idle', attachment_ids: [] });
				await reloadAll();
				return;
			}
			setClipboard({
				mode: result?.mode || 'idle',
				attachment_ids: Array.isArray(result?.attachment_ids)
					? result.attachment_ids
					: [],
			});
		} catch (err) {
			showError(err, __('Clipboard action failed.', 'modula-best-grid-gallery'));
		}
	};

	const onDuplicateSelected = async () => {
		const folderId = pasteFolderIdFromView(view) || undefined;
		// The server refuses files on storage (ticket 15): they are not sent, and the toast says why.
		const onStorage = new Set(
			objects
				.filter((object) => object.on_storage === true)
				.map((object) => Number(object.object_id))
		);
		const local = selectedIds.filter((id) => !onStorage.has(Number(id)));
		try {
			await Promise.all(
				local.map((attachmentId) =>
					apiFetch(
						duplicateAttachmentRequest({ attachmentId, folderId })
					)
				)
			);
			await reloadAll();
		} catch (err) {
			showError(err, __('Could not duplicate files.', 'modula-best-grid-gallery'));
			return;
		}
		if (local.length < selectedIds.length) {
			setToast({ message: fileOnStorageReason(), tone: 'error' });
		}
	};

	const submitRenameFile = async (filename) => {
		const attachmentId = Number(renameTarget?.object_id);
		try {
			await apiFetch(renameAttachmentRequest({ attachmentId, filename }));
			setRenameTarget(null);
			await refreshGrid();
		} catch (err) {
			showError(err, __('Could not rename file.', 'modula-best-grid-gallery'));
		}
	};

	const openReplaceFile = (object) => {
		const id = Number(object.object_id);
		if (!id || !replaceInputRef.current) {
			return;
		}
		setReplaceTargetId(id);
		replaceInputRef.current.value = '';
		replaceInputRef.current.click();
	};

	const onReplaceFileChosen = async (event) => {
		const file = event.target.files?.[0];
		const attachmentId = replaceTargetId;
		setReplaceTargetId(0);
		if (!file || !attachmentId) {
			return;
		}
		try {
			await apiFetch(replaceAttachmentRequest({ attachmentId, file }));
			await refreshGrid();
		} catch (err) {
			showError(err, __('Could not replace file.', 'modula-best-grid-gallery'));
		}
	};

	const importDesktopFiles = async (fileList) => {
		if (!isDesktopFolderDrop(fileList) || importingDesktop) {
			return;
		}
		setImportingDesktop(true);
		try {
			const result = await importDesktopFolderDrop(fileList, {
				parentId: typeof view === 'number' ? view : null,
				uploadUrl,
				uploadNonce,
				apiFetch,
			});
			await reloadAll();
			setToast({
				message: sprintf(
					/* translators: 1: media folders created, 2: files uploaded */
					__(
						'Imported %1$d media folders and %2$d files.',
						'modula-best-grid-gallery'
					),
					result.created,
					result.uploaded
				),
				tone: 'success',
			});
		} catch (err) {
			showError(
				err,
				__('Could not import the desktop folder.', 'modula-best-grid-gallery')
			);
		} finally {
			setImportingDesktop(false);
		}
	};

	// Add files: uploads into the media folder shown, else Unfiled.
	const addFiles = async (fileList) => {
		const files = Array.from(fileList || []);
		const folderId = typeof view === 'number' ? view : null;
		try {
			for (const file of files) {
				await uploadFileToFolder(file, folderId, {
					uploadUrl,
					uploadNonce,
				});
			}
			await reloadAll();
			setToast({
				message: sprintf(
					/* translators: %d: number of files uploaded */
					_n(
						'%d file added',
						'%d files added',
						files.length,
						'modula-best-grid-gallery'
					),
					files.length
				),
				tone: 'success',
			});
		} catch (err) {
			showError(
				err,
				__('Could not upload the files.', 'modula-best-grid-gallery')
			);
			await reloadAll();
		}
	};

	const sections = workspaceSidebarSections({
		tree,
		allCount,
		uncategorizedCount,
		favoritesCount,
		query: treeQuery,
		selected: view,
		openState,
		drag,
		sections: registeredSections(sectionModels, { openState, drag }),
		decorateFolder: folderDecorator(rowMarks, sectionModels),
	});

	// What a section's Controller may ask of the page (slotSections.jsx).
	const sectionHost = useSectionHost({
		loadTree,
		refreshGrid,
		showError: (message) => setToast({ message, tone: 'error' }),
		clearError: () => {},
		notify: setToast,
		openCreateFolder: (preset) => openCreate(null, preset),
	});
	const sectionContext = useMemo(() => ({ view }), [view]);

	// What the row menus can run; `rowMenuGroups` offers only what is here.
	const rowMenuActions = {
		moveSelected: (targetView) => moveFiles(selectedIds, targetView),
		hasMoveSelection: selectedIds.length > 0,
		createChild: (parentId) => openCreate(parentId),
		rename: openRename,
		remove: (id, name) => setDeleteTarget({ id, name }),
		runHostAction: (slot, actionId, targetId) =>
			window.dispatchEvent(
				new CustomEvent(ROW_ACTION_EVENT, {
					detail: rowActionEventDetail({ actionId, slot, targetId }),
				})
			),
		mediaFolderHostActions: rowActionsForSlot(
			rowActions,
			ROW_ACTION_SLOT_MEDIA_FOLDER
		),
		remotePrefixHostActions: rowActionsForSlot(
			rowActions,
			ROW_ACTION_SLOT_REMOTE_PREFIX
		),
		setColor: onSetFolderColor,
		duplicate: onDuplicateFolder,
		// Storage's: offload, onload, Add as media folder, ingest, New folder on a connection.
		...sectionActions(sectionModels),
	};

	const treeProps = {
		currentId: subject.kind === 'view' ? String(view) : null,
		// Storage objects and loading rows choose nothing.
		onSelect: (item) => item.view !== null && selectView(item.view),
		onExpandedChange,
		getDropPositions: (item, dataTransfer) =>
			dropPositions(item, dragFor(dataTransfer)),
		onDrop: onRowDrop,
		canDrag: (item) =>
			item.kind === 'folder' ||
			sectionDragFor(sectionModels, item) !== null,
		onDragStart: onRowDragStart,
		onDragEnd: () => setDrag(null),
	};

	const fileActions = {
		onToggleSelected: toggleSelected,
		onSelectionChange: (ids) => setSelectedIds(ids.map(Number)),
		onToggleFavorite,
		onRename: setRenameTarget,
		onReplace: openReplaceFile,
		onDragStart: (id, event) => {
			const ids = selectedIds.includes(id) ? selectedIds : [id];
			event.dataTransfer.setData('text/plain', ids.join(','));
			event.dataTransfer.effectAllowed = 'move';
			setDrag({ kind: 'attachment' });
		},
		onDragEnd: () => setDrag(null),
	};

	// A view a `viewOwner` entry owns: its title and empty message are the entry's.
	const subjectOwner =
		subject.kind === 'view'
			? viewOwnerOf(viewOwners, sectionViews, subject.view)
			: null;
	const ownerViews = subjectOwner ? sectionViews[subjectOwner.id] : null;
	const title = workspaceTitle(subject, {
		tree,
		ownerTitle: (owned) => subjectOwner?.title?.(owned, ownerViews) ?? null,
	});
	const emptyMessage = workspaceEmptyMessage(
		subject,
		subjectOwner?.emptyMessage?.(subject.view, ownerViews) ?? null
	);
	// A first load shows a spinner; a re-read of the listed pages keeps the
	// files where they are (scroll and focus too) and marks the area busy.
	const isFirstLoad =
		loadingObjects && (objects.length === 0 || listing.key !== listingKey);
	// The duplicates view lists every group at once: it has no pager.
	const showPager =
		subject.kind !== 'duplicates' && !isFirstLoad && objects.length > 0;
	const countLine =
		subject.kind === 'duplicates'
			? sprintf(
					/* translators: %d: number of duplicate groups */
					_n('%d group', '%d groups', total, 'modula-best-grid-gallery'),
					total
				)
			: sprintf(
					/* translators: %d: number of files in the current view */
					_n('%d file', '%d files', total, 'modula-best-grid-gallery'),
					total
				);
	const allSelected =
		objects.length > 0 && selectedIds.length === objects.length;

	const renderToolbar = () => {
		if (selectedIds.length === 0) {
			return (
				<div className="wpchill-folders-workspace-main__toolbar">
					<span className="wpchill-folders-workspace-main__count">
						{countLine}
					</span>
					<Segmented
						aria-label={__('View', 'modula-best-grid-gallery')}
						value={viewMode}
						onChange={chooseViewMode}
						options={[
							{
								value: 'grid',
								label: __('Grid', 'modula-best-grid-gallery'),
							},
							{
								value: 'list',
								label: __('List', 'modula-best-grid-gallery'),
							},
						]}
					/>
				</div>
			);
		}
		return (
			<SelectionBar
				label={selectionLabel(selectedIds.length)}
				onSelectAll={
					allSelected
						? undefined
						: () =>
								setSelectedIds(
									objects.map((row) => Number(row.object_id))
								)
				}
				onCancel={() => setSelectedIds([])}
			>
				<Menu
					open={moveMenuOpen}
					onOpenChange={setMoveMenuOpen}
					label={__('Move to folder', 'modula-best-grid-gallery')}
					trigger={(popoverProps) => (
						<Button variant="secondary" {...popoverProps}>
							{__('Move to folder', 'modula-best-grid-gallery')}
						</Button>
					)}
				>
					{moveTargets(tree)
						.filter((target) => target.view !== view)
						.map((target) => (
							<MenuItem
								key={target.view}
								onSelect={() =>
									moveFiles(selectedIds, target.view)
								}
							>
								<span
									className="wpchill-folders-workspace-move-target"
									style={{ '--depth': target.depth }}
								>
									{target.label}
								</span>
							</MenuItem>
						))}
				</Menu>
				<Button variant="ghost" onClick={onDuplicateSelected}>
					{__('Duplicate', 'modula-best-grid-gallery')}
				</Button>
				<Button variant="ghost" onClick={() => runClipboard('cut')}>
					{__('Cut', 'modula-best-grid-gallery')}
				</Button>
				<Button variant="ghost" onClick={() => runClipboard('copy')}>
					{__('Copy', 'modula-best-grid-gallery')}
				</Button>
			</SelectionBar>
		);
	};

	const renderFiles = () => {
		if (isFirstLoad) {
			return (
				<div
					className="wpchill-folders-workspace-main__status"
					role="status"
				>
					<Spinner size={20} />
					<span>{__('Loading files…', 'modula-best-grid-gallery')}</span>
				</div>
			);
		}
		const isEmpty =
			subject.kind === 'duplicates'
				? duplicateGroups.length === 0
				: objects.length === 0;
		if (isEmpty) {
			return (
				<p className="wpchill-folders-workspace-main__empty">
					{emptyMessage}
				</p>
			);
		}
		if (subject.kind === 'duplicates') {
			return duplicateGroups.map((group) => (
				<section
					key={group.hash}
					className="wpchill-folders-workspace-duplicates"
				>
					<h3 className="wpchill-folders-workspace-duplicates__title">
						{sprintf(
							/* translators: %d: number of identical files */
							__('%d identical files', 'modula-best-grid-gallery'),
							Array.isArray(group.objects)
								? group.objects.length
								: 0
						)}
					</h3>
					<WorkspaceFiles
						objects={
							Array.isArray(group.objects) ? group.objects : []
						}
						viewMode={viewMode}
						selectedIds={[]}
						busyId={0}
						readOnly
						label={title}
						actions={fileActions}
					/>
				</section>
			));
		}
		return (
			<WorkspaceFiles
				objects={objects}
				viewMode={viewMode}
				selectedIds={selectedIds}
				busyId={busyId}
				label={title}
				actions={fileActions}
			/>
		);
	};

	// Under the files: how many are shown, Load more while more remain, and
	// a failed page's reason with Retry (the files shown stay).
	const renderPager = () => (
		<div className="wpchill-folders-workspace-pager">
			<span>{showingFilesLabel(objects.length, total)}</span>
			{hasMoreFiles(listing) ? (
				<Button
					variant="secondary"
					disabled={loadingMore || loadingObjects}
					aria-busy={loadingMore ? 'true' : undefined}
					onClick={loadMoreFiles}
				>
					{loadingMore
						? __('Loading…', 'modula-best-grid-gallery')
						: __('Load more', 'modula-best-grid-gallery')}
				</Button>
			) : null}
			{loadMoreError ? (
				<span role="alert">
					{loadMoreError}{' '}
					<Button variant="link" onClick={loadMoreFiles}>
						{__('Retry', 'modula-best-grid-gallery')}
					</Button>
				</span>
			) : null}
		</div>
	);

	const header = (
		<PageHeader title={__('Folders', 'modula-best-grid-gallery')}>
			<span className="wpchill-folders-workspace__summary">
				{workspaceSummary({ allCount, tree })}
			</span>
			{mediaUrl ? (
				<Button variant="ghost" href={mediaUrl}>
					{__('Media Library', 'modula-best-grid-gallery')}
				</Button>
			) : null}
			{headerLinks.map((link) => (
				<Button key={link.id} variant="ghost" href={link.href}>
					{link.label}
				</Button>
			))}
			<Button
				variant="secondary"
				disabled={importingDesktop}
				onClick={() => folderInputRef.current?.click()}
			>
				{__('Import folder', 'modula-best-grid-gallery')}
			</Button>
			<Button
				variant="primary"
				onClick={() => addFilesInputRef.current?.click()}
			>
				{__('Add files', 'modula-best-grid-gallery')}
			</Button>
		</PageHeader>
	);

	const sidebar = (
		<FolderTree
			sections={sections}
			status={treeStatus}
			folderCount={
				sections.find(
					(section) => section.id === SIDEBAR_SECTION_FOLDERS
				)?.count ?? 0
			}
			query={treeQuery}
			onQueryChange={setTreeQuery}
			onNewFolder={() => openCreate(null)}
			rowMenuActions={rowMenuActions}
			treeProps={treeProps}
		>
			{collectionsPanel ? (
				<RegisteredPanel
					entry={collectionsPanel}
					panelProps={{
						activeId: collection.id,
						selectedObjectIds: selectedIds,
						onSelect: selectCollection,
						onLabeled: refreshGrid,
						onNotify: notify,
						onRemoved: (id) =>
							setCollection((current) =>
								current.id === id
									? { id: 0, name: '' }
									: current
							),
					}}
				/>
			) : (
				<LockedCollectionsPanel upsellUrl={foldersUpsellUrl} />
			)}
			{discoveryPanel ? (
				<RegisteredPanel
					entry={discoveryPanel}
					panelProps={{
						activeView: discoveryView,
						counts: discoveryCounts,
						onSelect: selectDiscovery,
					}}
				/>
			) : (
				<LockedDiscoveryPanel upsellUrl={foldersUpsellUrl} />
			)}
			<FoldersImportPanel onNotify={notify} onApplied={reloadAll} />
		</FolderTree>
	);

	return (
		<AdminUiRoot className="wpchill-folders-workspace-ui">
			<AdminPage header={header} nav={sidebar} title={title}>
				{/* Dropping a desktop folder anywhere on the files imports it. */}
				{/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
				<div
					ref={filesAreaRef}
					className="wpchill-folders-workspace-main"
					aria-busy={loadingObjects ? 'true' : undefined}
					onDragOver={(event) => {
						if (
							Array.from(
								event.dataTransfer?.types || []
							).includes('Files')
						) {
							event.preventDefault();
						}
					}}
					onDrop={(event) => {
						const files = event.dataTransfer?.files;
						if (!isDesktopFolderDrop(files)) {
							return;
						}
						event.preventDefault();
						event.stopPropagation();
						importDesktopFiles(files);
					}}
				>
					{renderToolbar()}
					{clipboard.mode === 'idle' ? null : (
						<div className="wpchill-folders-workspace-main__clipboard">
							<span>
								{sprintf(
									/* translators: %d: number of files on the clipboard */
									_n(
										'%d file on the clipboard',
										'%d files on the clipboard',
										clipboard.attachment_ids.length,
										'modula-best-grid-gallery'
									),
									clipboard.attachment_ids.length
								)}
							</span>
							<Button
								variant="secondary"
								onClick={() => runClipboard('paste')}
								disabled={!pasteFolderIdFromView(view)}
							>
								{__('Paste here', 'modula-best-grid-gallery')}
							</Button>
							<Button
								variant="ghost"
								onClick={() => runClipboard('clear')}
							>
								{__('Clear', 'modula-best-grid-gallery')}
							</Button>
						</div>
					)}
					{renderFiles()}
					{showPager ? renderPager() : null}
				</div>
			</AdminPage>

			<input
				ref={replaceInputRef}
				type="file"
				hidden
				onChange={onReplaceFileChosen}
			/>
			<input
				ref={addFilesInputRef}
				type="file"
				multiple
				hidden
				onChange={(event) => {
					const files = event.target.files;
					if (files?.length) {
						addFiles(files);
					}
					event.target.value = '';
				}}
			/>
			<input
				ref={folderInputRef}
				type="file"
				multiple
				hidden
				{...{ webkitdirectory: '', directory: '' }}
				onChange={(event) => {
					const files = event.target.files;
					if (files?.length) {
						importDesktopFiles(files);
					}
					event.target.value = '';
				}}
			/>

			{nameDialog ? (
				<FolderNameDialog
					title={nameDialog.title}
					confirmLabel={nameDialog.confirmLabel}
					initialName={nameDialog.initialName}
					fields={nameDialog.fields}
					onCancel={() => setNameDialog(null)}
					onSubmit={submitNameDialog}
				/>
			) : null}

			{renameTarget ? (
				<FileNameDialog
					initialName={
						String(renameTarget.url || '')
							.split('/')
							.pop() || String(renameTarget.title || '')
					}
					onCancel={() => setRenameTarget(null)}
					onSubmit={submitRenameFile}
				/>
			) : null}

			<ConfirmDialog
				open={deleteTarget !== null}
				title={sprintf(
					/* translators: %s: media folder name */
					__('Delete “%s”?', 'modula-best-grid-gallery'),
					deleteTarget?.name ?? ''
				)}
				message={
					deleteTarget
						? deleteMediaFolderMessage({
								tree,
								folderId: deleteTarget.id,
								name: deleteTarget.name,
							})
						: ''
				}
				confirmLabel={__('Delete', 'modula-best-grid-gallery')}
				onConfirm={onConfirmDelete}
				onCancel={() => setDeleteTarget(null)}
			/>

			{/* The sections' state and dialogs (storage's onload confirmation). */}
			<SectionControllers
				entries={sectionEntries}
				host={sectionHost}
				context={sectionContext}
				publish={publishSection}
			/>

			<Toast
				message={toast?.message ?? ''}
				tone={toast?.tone ?? 'success'}
				action={toast?.action ?? null}
				onDismiss={() => setToast(null)}
			/>
		</AdminUiRoot>
	);
}

/**
 * @param {Array}  sections Sidebar sections.
 * @param {string} id       Row id.
 * @return {Object|null} The row, at any depth.
 */
function findRow(sections, id) {
	const visit = (rows) => {
		for (const row of rows) {
			if (row.id === id) {
				return row;
			}
			const found = visit(row.children ?? []);
			if (found) {
				return found;
			}
		}
		return null;
	};
	for (const section of sections) {
		const found = visit(section.items);
		if (found) {
			return found;
		}
	}
	return null;
}

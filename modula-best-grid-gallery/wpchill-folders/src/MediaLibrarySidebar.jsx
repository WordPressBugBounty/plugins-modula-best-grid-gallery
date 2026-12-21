import {
	Fragment,
	createPortal,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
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
import { LockedCollectionsPanel } from './lockedPanels';
import {
	duplicateFolderTreeRequest,
	isFoldersEnabled,
	setFolderColorRequest,
} from './foldersEntitlement';
import FolderNameDialog from './FolderNameDialog';
import {
	applyFolderSelection,
	refreshFolderLibrary,
} from './applyFolderSelection';
import {
	draggedAttachmentIds,
	isAssignableDropTarget,
	mergeMoveReplies,
	moveFilesRequests,
	moveMessage,
	moveTargets,
	parseAttachmentIds,
	shouldRefreshAfterMove,
	undoMoveRequests,
	undoStorage,
} from './attachmentAssign';
import { contextHeader } from './mediaLibraryHeaderModel';
import MediaLibraryContext from './MediaLibraryContext';
import { useGridSelection } from './useGridSelection';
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
import {
	ATTACHMENT_DRAG_TYPE,
	FOLDER_DRAG_TYPE,
	dropPayloadKind,
	fileDragSource,
	folderMoveRequests,
	isListRowControlPress,
	markFileDragSources,
	parseFolderDragId,
	setFolderDragActive,
	setInternalDragActive,
} from './folderTreeDrag';
import {
	FOLDER_VIEW_ALL,
	FOLDER_VIEW_FAVORITES,
	preferredFolderViewFromUrlOrChrome,
	resolveLibraryView,
	urlHasWpchillFolderParam,
} from './mediaLibraryView';
import {
	MEDIA_LAYOUT_STACKED_MAX_WIDTH,
	isSidebarCollapsed,
	nextWidthFromPointer,
	readSidebarChrome,
	shouldRenderExpandControl,
	sidebarHostClassNames,
	sidebarHostStyle,
	syncModalBrowserSidebarWidth,
	writeSidebarChrome,
} from './sidebarChrome';
import {
	SIDEBAR_SECTION_FOLDERS,
	countSidebarRows,
	dropIntent,
	dropPositions,
	dropRefusal,
	folderDrag,
} from './mediaLibrarySidebarModel';
import { sidebarSections } from './mediaSidebarSections';
import { useSidebarRowMenu } from './SidebarRowMenu';
import { SidebarIcon } from './sidebarIcons';
import SidebarSection from './SidebarSection';
import { useHostSlots } from './useHostSlots';
import { hostRowView, registeredHostView } from './hostSlots';
import { importDesktopFolderDrop, isDesktopFolderDrop } from './desktopImport';
import { watchUploadBatches } from './uploadBatches';
import {
	publishMediaFolderTree,
	subscribeLocationSaved,
} from './mediaFolderTreeChannel';
import {
	ROW_ACTION_EVENT,
	ROW_ACTION_SLOT_MEDIA_FOLDER,
	ROW_ACTION_SLOT_REMOTE_PREFIX,
	rowActionEventDetail,
	rowActionsForSlot,
} from './rowActions';
import { useSlotEntries } from './slotRegistry';
import { folderSearchMessage } from './treeSearch';
import {
	SectionControllers,
	afterMoveNotes,
	folderDecorator,
	refreshSections,
	registeredSections,
	sectionActions,
	sectionDragFor,
	sectionDragOfKind,
	useSectionHost,
	useSectionModels,
	useSectionViews,
	viewOwnerOf,
	viewResolvedByOwner,
	withMoveNotes,
} from './slotSections';

const NARROW_SCREEN_QUERY = `(max-width: ${MEDIA_LAYOUT_STACKED_MAX_WIDTH}px)`;

// Stable defaults: a fresh `[]` each render would re-run the effects that
// load the tree, forever.
const NO_ROW_ACTIONS = {};
const NO_HOST_SECTIONS = [];
const NO_HOST_NOTES = { thumbnail: false, header: false };

/**
 * @param {Array} sections Sidebar model sections.
 * @return {Map<string, Object>} Every model row by id, across sections.
 */
function rowsById(sections) {
	const byId = new Map();
	const visit = (rows) =>
		rows.forEach((row) => {
			byId.set(row.id, row);
			visit(row.children ?? []);
		});
	sections.forEach((section) => visit(section.items));
	return byId;
}

/**
 * A host row named in the page address (a reload in list mode, a shared
 * link), when its section is registered.
 *
 * @param {Array} definitions Host section definitions.
 * @return {string|null} The host row view, or null.
 */
function hostViewFromUrl(definitions) {
	if (typeof window === 'undefined') {
		return null;
	}
	return registeredHostView(
		new URLSearchParams(window.location.search).get('wpchill_folder'),
		definitions
	);
}

/**
 * @return {boolean} Whether the screen is narrow (the stacked Media Library layout).
 */
function isNarrowScreen() {
	return (
		typeof window !== 'undefined' &&
		window.matchMedia?.(NARROW_SCREEN_QUERY)?.matches === true
	);
}

/**
 * @param {unknown} userId WordPress user id.
 * @return {{ width: number, collapsed: boolean, folderView: 'all'|'uncategorized'|number }}
 */
function readChrome(userId) {
	return readSidebarChrome(
		typeof window !== 'undefined' ? window.localStorage : null,
		userId
	);
}

/**
 * @param {Object}                                                                                                        props                 Props.
 * @param {'all'|'uncategorized'|number}                                                                                  props.initialFolder   Initial view.
 * @param {'grid'|'list'|'modal'}                                                                                         props.libraryMode     Media Library or modal.
 * @param {Object}                                                                                                        [props.mediaFrame]    wp.media frame (modal).
 * @param {number}                                                                                                        [props.userId]        Current WordPress user id.
 * @param {{ media_folder?: Array<{ id: string, label: string }>, remote_prefix?: Array<{ id: string, label: string }> }} [props.rowActions]    Host row actions.
 * @param                                                                                                                 props.uploadUrl
 * @param                                                                                                                 props.uploadNonce
 * @param                                                                                                                 props.folders
 * @param                                                                                                                 props.foldersUpsellUrl
 * @param {HTMLElement|null}                                                                                              [props.contextRoot]   Where the header above the grid goes (upload.php only).
 * @param {Array}                                                                                                         [props.hostSections]  Host section definitions; the media modal shows none.
 * @param {{ thumbnail: boolean, header: boolean }}                                                                       [props.hostNotes]     Which host notes exist.
 * @param {Object|null}                                                                                                   [props.tileNotes]     Thumbnail notes (`createTileNotes`), refreshed after a host change.
 * @param {Object|null}                                                                                                   [props.tileStars]     Grid tile stars (`createTileStars`); their changes update Favorites.
 * Storage (its section, transfer lines, upload route, views, New folder
 * picker, move notes and row marks) arrives through the place slots
 * (slotSections.jsx); without a registered entry the sidebar draws and
 * requests none of it.
 *
 * @return {import('@wordpress/element').JSX.Element} Sidebar navigation.
 */
export default function MediaLibrarySidebar({
	initialFolder,
	libraryMode,
	mediaFrame,
	userId = 0,
	rowActions = NO_ROW_ACTIONS,
	uploadUrl = '',
	uploadNonce = '',
	folders = false,
	foldersUpsellUrl = '',
	contextRoot = null,
	hostSections = NO_HOST_SECTIONS,
	hostNotes = NO_HOST_NOTES,
	tileNotes = null,
	tileStars = null,
}) {
	const hostRef = useRef(null);
	// The collapsed rail (Show folders) and the toolbar's Hide folders.
	const railRef = useRef(null);
	const hideFoldersRef = useRef(null);
	// Set by Show / Hide folders: the next collapse change moves the focus.
	const focusAfterToggleRef = useRef(false);
	const isModal = libraryMode === 'modal';
	// The media modal shows folders only: no host sections, no host notes,
	// no Favorites. (Its startup view is `initialFolder`, read as a folder
	// view, so it never opens on Favorites.)
	const hostDefinitions = isModal ? NO_HOST_SECTIONS : hostSections;
	// Tile stars have one listener: the page's sidebar, never a modal's.
	const pageTileStars = isModal ? null : tileStars;
	const startupEnabled = !isModal;
	const collapseEnabled = !isModal;
	const [status, setStatus] = useState('loading');
	const [tree, setTree] = useState([]);
	// The tree as first read, to resolve the startup view; null until then.
	const [startupTree, setStartupTree] = useState(null);
	const [allCount, setAllCount] = useState(0);
	const [uncategorizedCount, setUncategorizedCount] = useState(0);
	const [favoritesCount, setFavoritesCount] = useState(0);
	const [treeQuery, setTreeQuery] = useState('');
	const [boot] = useState(() => {
		const stored = readChrome(userId);
		const urlHostView = startupEnabled
			? hostViewFromUrl(hostDefinitions)
			: null;
		if (urlHostView) {
			return { chrome: stored, preferred: urlHostView };
		}
		const preferred = startupEnabled
			? preferredFolderViewFromUrlOrChrome({
					search:
						typeof window !== 'undefined'
							? window.location.search
							: '',
					chromeFolderView: stored.folderView,
				})
			: initialFolder;
		return { chrome: stored, preferred };
	});
	const [selected, setSelected] = useState(boot.preferred);
	// The view open now, for work that finishes after a later choice (Undo).
	const selectedRef = useRef(selected);
	// Set once the view changes after the page opened: the first row the user
	// chooses, or the address's host row dropped because it could not be read.
	// The startup view never replaces it.
	const viewChangedSinceBootRef = useRef(false);
	// The place slots (paid-code-to-pro 29): storage's, when it is registered.
	const sectionEntries = useSlotEntries('sidebarSection');
	const noticeEntries = useSlotEntries('sectionNotice');
	const uploadTargetEntries = useSlotEntries('uploadTarget');
	const viewOwners = useSlotEntries('viewOwner');
	const createFields = useSlotEntries('folderCreateField');
	const moveNotes = useSlotEntries('moveNote');
	const rowMarks = useSlotEntries('rowMark');
	const [sectionModels, publishSection] = useSectionModels();
	const sectionViews = useSectionViews(sectionModels);
	const foldersOn = isFoldersEnabled(folders);
	const mediaFolderHostActions = useMemo(
		() => rowActionsForSlot(rowActions, ROW_ACTION_SLOT_MEDIA_FOLDER),
		[rowActions]
	);
	const remotePrefixHostActions = useMemo(
		() => rowActionsForSlot(rowActions, ROW_ACTION_SLOT_REMOTE_PREFIX),
		[rowActions]
	);
	// Rows the user opened (true) or closed (false); the model decides the rest.
	const [openState, setOpenState] = useState({});
	const [openSections, setOpenSections] = useState({});
	// What is being dragged over the sidebar (sidebar model `SidebarDrag`).
	const [drag, setDrag] = useState(null);
	const [error, setError] = useState('');
	const [nameDialog, setNameDialog] = useState(null);
	const [deleteTarget, setDeleteTarget] = useState(null);
	const [chrome, setChrome] = useState(boot.chrome);
	const [narrow, setNarrow] = useState(() => !isModal && isNarrowScreen());
	const [expandedWhileNarrow, setExpandedWhileNarrow] = useState(false);
	// The message after a move: `{ message, undo? }`, or null.
	const [moveToast, setMoveToast] = useState(null);
	// upload.php's grid: the selection is WordPress's, with its select mode.
	const gridSelectionOn = Boolean(contextRoot) && libraryMode === 'grid';
	const {
		selection: gridSelected,
		gridRef,
		gridFrameRef,
	} = useGridSelection(gridSelectionOn);
	const collapsed =
		collapseEnabled &&
		isSidebarCollapsed({
			storedCollapsed: chrome.collapsed,
			narrow,
			expandedWhileNarrow,
		});
	const railWidth = isModal ? chrome.modalWidth : chrome.width;
	const hostSlots = useHostSlots({
		definitions: hostDefinitions,
		selected,
		headerNotes: !isModal && hostNotes.header === true,
		tileNotes,
		onError: setError,
		onMessage: setMoveToast,
		onRowChanged: () => {
			if (libraryMode === 'list') {
				window.location.reload();
				return;
			}
			refreshFolderLibrary(selectedRef.current, mediaFrame);
		},
	});
	const sections = sidebarSections({
		tree,
		allCount,
		uncategorizedCount,
		favoritesCount: isModal ? null : favoritesCount,
		query: treeQuery,
		selected,
		openState,
		drag,
		sections: registeredSections(sectionModels, { openState, drag }),
		decorateFolder: folderDecorator(rowMarks, sectionModels),
		hostSections: hostSlots.sections,
	});
	const modelRows = rowsById(sections);

	useEffect(() => {
		if (libraryMode === 'modal' || !uploadUrl || !uploadNonce) {
			return undefined;
		}

		let busy = false;
		const onDrop = async (event) => {
			const files = event.dataTransfer?.files;
			if (!isDesktopFolderDrop(files) || busy) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			busy = true;
			try {
				const parentId = typeof selected === 'number' ? selected : null;
				await importDesktopFolderDrop(files, {
					parentId,
					uploadUrl,
					uploadNonce,
					apiFetch,
				});
				refreshFolderLibrary(libraryMode, mediaFrame);
				const payload = unwrapTreeResponse(
					await apiFetch(treeRequest())
				);
				setTree(payload.tree);
				setAllCount(payload.allCount);
				setUncategorizedCount(payload.uncategorizedCount);
			} catch (err) {
				setError(
					restErrorMessage(
						err,
						__(
							'Could not import the desktop folder.',
							'modula-best-grid-gallery'
						)
					)
				);
			} finally {
				busy = false;
			}
		};

		const onDragOver = (event) => {
			if (
				event.dataTransfer?.types &&
				Array.from(event.dataTransfer.types).includes('Files')
			) {
				event.preventDefault();
			}
		};

		document.addEventListener('drop', onDrop, true);
		document.addEventListener('dragover', onDragOver, true);
		return () => {
			document.removeEventListener('drop', onDrop, true);
			document.removeEventListener('dragover', onDragOver, true);
		};
	}, [libraryMode, uploadUrl, uploadNonce, selected, mediaFrame]);

	const persistChrome = (next) => {
		if (isModal) {
			if (
				!next ||
				!Object.prototype.hasOwnProperty.call(next, 'modalWidth')
			) {
				return;
			}
			const written = writeSidebarChrome(
				typeof window !== 'undefined' ? window.localStorage : null,
				userId,
				{ modalWidth: next.modalWidth }
			);
			setChrome(written);
			return;
		}
		const written = writeSidebarChrome(
			typeof window !== 'undefined' ? window.localStorage : null,
			userId,
			next
		);
		setChrome(written);
	};

	// Crossing the narrow breakpoint collapses the sidebar again (or restores the stored choice).
	useEffect(() => {
		if (isModal || typeof window.matchMedia !== 'function') {
			return undefined;
		}
		const query = window.matchMedia(NARROW_SCREEN_QUERY);
		const onChange = () => {
			// A collapse the window causes is not the user's: the focus stays.
			focusAfterToggleRef.current = false;
			setNarrow(query.matches);
			setExpandedWhileNarrow(false);
		};
		query.addEventListener?.('change', onChange);
		return () => query.removeEventListener?.('change', onChange);
	}, [isModal]);

	useLayoutEffect(() => {
		const host = hostRef.current?.closest('aside');
		if (!host) {
			return undefined;
		}
		const style = sidebarHostStyle({
			collapsed,
			width: chrome.width,
			modalWidth: chrome.modalWidth,
			libraryMode,
		});
		host.style.flexBasis = style.flexBasis || '';
		host.style.width = style.width || '';
		host.classList.toggle(
			'is-collapsed',
			sidebarHostClassNames({
				collapsed,
				libraryMode,
			})
				.split(' ')
				.includes('is-collapsed')
		);

		const layout = host.closest('.wpchill-folders-media-layout');
		if (layout) {
			layout.classList.toggle('is-sidebar-collapsed', collapsed);
		}

		const browser = isModal ? host.closest('.attachments-browser') : null;
		if (browser) {
			syncModalBrowserSidebarWidth(browser, chrome.modalWidth);
		}

		return () => {
			host.classList.remove('is-collapsed');
			host.style.flexBasis = '';
			host.style.width = '';
			if (layout) {
				layout.classList.remove('is-sidebar-collapsed');
			}
			if (
				browser &&
				typeof browser.style?.removeProperty === 'function'
			) {
				browser.style.removeProperty(
					'--wpchill-folders-modal-sidebar-width'
				);
			}
		};
	}, [collapsed, chrome.width, chrome.modalWidth, isModal, libraryMode]);

	// Show folders and Hide folders each unmount the control that was
	// pressed, so the focus moves to the one that takes its place instead of
	// dropping to the page.
	useEffect(() => {
		if (!focusAfterToggleRef.current) {
			return;
		}
		focusAfterToggleRef.current = false;
		(collapsed ? railRef : hideFoldersRef).current?.focus();
	}, [collapsed]);

	// Whether a `viewOwner` entry owns the view: not persisted, not applied
	// in list mode, its uploads and refreshes are the entry's.
	const ownsView = useCallback(
		(view) => viewOwnerOf(viewOwners, sectionViews, view) !== null,
		[viewOwners, sectionViews]
	);

	const applyView = useCallback(
		(view, { keepShownView = false } = {}) => {
			if (ownsView(view) && libraryMode === 'list') {
				return;
			}
			applyFolderSelection(view, libraryMode, mediaFrame, {
				targets: uploadTargetEntries.map((entry) =>
					entry.bind(sectionViews[entry.id] ?? null)
				),
				ownsView,
				keepShownView,
			});
		},
		[ownsView, uploadTargetEntries, sectionViews, libraryMode, mediaFrame]
	);

	const fetchTree = useCallback(async () => {
		const unwrapped = unwrapTreeResponse(await apiFetch(treeRequest()));
		setTree(unwrapped.tree);
		setAllCount(unwrapped.allCount);
		setUncategorizedCount(unwrapped.uncategorizedCount);
		setFavoritesCount(unwrapped.favoritesCount);
		setStatus('ready');
		return unwrapped.tree;
	}, []);

	const resolveView = useCallback(
		(preferredView, nextTree) => {
			// A `viewOwner` entry vouches for its views (a storage connection, a
			// storage-residence folder once its connection is listed).
			if (viewResolvedByOwner(viewOwners, sectionViews, preferredView)) {
				return preferredView;
			}
			// A host row is not in the folders tree: its section vouches for it.
			if (registeredHostView(preferredView, hostDefinitions) !== null) {
				return preferredView;
			}
			return resolveLibraryView(preferredView, nextTree);
		},
		[viewOwners, sectionViews, hostDefinitions]
	);

	const loadTree = useCallback(
		async (preferredView) => {
			const nextTree = await fetchTree();
			const resolved = resolveView(preferredView, nextTree);
			setSelected(resolved);
			return { nextTree, resolved };
		},
		[fetchTree, resolveView]
	);

	// A star changed on a grid tile: fresh counts, and the Favorites grid
	// drops or gains the file. Stars live on grid tiles only, so no list reload.
	const afterFavoriteChange = useCallback(async () => {
		const view = selectedRef.current;
		try {
			await loadTree(view);
		} catch (err) {
			setError(
				restErrorMessage(
					err,
					__('Could not load media folders.', 'modula-best-grid-gallery')
				)
			);
		}
		if (view === FOLDER_VIEW_FAVORITES) {
			refreshFolderLibrary(view, mediaFrame);
		}
	}, [loadTree, mediaFrame]);

	useEffect(() => {
		if (!pageTileStars) {
			return undefined;
		}
		pageTileStars.onChange(afterFavoriteChange);
		pageTileStars.reportErrorsTo((err) =>
			setError(
				restErrorMessage(
					err,
					__('Could not save the favorite.', 'modula-best-grid-gallery')
				)
			)
		);
		return () => {
			pageTileStars.onChange(() => {});
			pageTileStars.reportErrorsTo(() => {});
		};
	}, [pageTileStars, afterFavoriteChange]);

	// The media folder field in attachment details lists this tree.
	useEffect(() => {
		if (status === 'ready') {
			publishMediaFolderTree(tree);
		}
	}, [status, tree]);

	// A file filed from attachment details: fresh counts.
	useEffect(
		() =>
			subscribeLocationSaved(() => {
				loadTree(selectedRef.current).catch((err) =>
					setError(
						restErrorMessage(
							err,
							__(
								'Could not load media folders.',
								'modula-best-grid-gallery'
							)
						)
					)
				);
			}),
		[loadTree]
	);

	const onSetFolderColor = useCallback(
		async (id, color) => {
			try {
				await apiFetch(setFolderColorRequest(id, color));
				await loadTree(selected);
			} catch (err) {
				setError(
					err?.message ||
						__('Could not set folder color.', 'modula-best-grid-gallery')
				);
			}
		},
		[loadTree, selected]
	);

	const onDuplicateFolder = useCallback(
		async (id) => {
			try {
				await apiFetch(duplicateFolderTreeRequest(id));
				await loadTree(selected);
			} catch (err) {
				setError(
					err?.message ||
						__('Could not duplicate folder.', 'modula-best-grid-gallery')
				);
			}
		},
		[loadTree, selected]
	);

	// The tree is read once when the sidebar opens. What resolves the startup
	// view (a section's listing, the host sections) can arrive
	// later; reading the tree again then would flash the folders back to
	// "Loading" and move every row below them.
	useEffect(() => {
		let cancelled = false;
		fetchTree()
			.then((nextTree) => {
				if (!cancelled) {
					setStartupTree(nextTree);
				}
			})
			.catch((err) => {
				if (!cancelled) {
					setStatus('error');
					setError(
						restErrorMessage(
							err,
							__(
								'Could not load media folders.',
								'modula-best-grid-gallery'
							)
						)
					);
				}
			});
		return () => {
			cancelled = true;
		};
	}, [fetchTree]);

	// Resolve the startup view against that tree, again whenever what resolves
	// it arrives: a storage residence folder needs its connection's listing
	// (storage's `viewOwner`).
	useEffect(() => {
		// All files and Unfiled are clickable before the tree arrives. A row
		// chosen meanwhile was already applied and stored by onSelect;
		// restoring the startup view would undo that click.
		if (startupTree === null || viewChangedSinceBootRef.current) {
			return;
		}
		const resolved = resolveView(boot.preferred, startupTree);
		setSelected(resolved);
		// This runs once per arrival; a grid already on the view is not
		// emptied and read again (All files on load, the same view twice).
		applyView(resolved, { keepShownView: true });
		// Persist All only when chrome drove a missing media folder.
		// URL-driven visits must not overwrite a still-valid stored view.
		const search =
			typeof window !== 'undefined' ? window.location.search : '';
		if (
			startupEnabled &&
			!urlHasWpchillFolderParam(search) &&
			resolved !== boot.chrome.folderView
		) {
			const written = writeSidebarChrome(
				typeof window !== 'undefined' ? window.localStorage : null,
				userId,
				{ folderView: resolved }
			);
			setChrome(written);
		}
	}, [
		startupTree,
		boot.preferred,
		boot.chrome.folderView,
		applyView,
		resolveView,
		startupEnabled,
		userId,
	]);

	useEffect(() => {
		let pressOnRowControl = false;

		/**
		 * @param {MouseEvent} event The press a drag would start from.
		 * @return {void}
		 */
		function onMouseDown(event) {
			pressOnRowControl = isListRowControlPress(event.target);
		}

		/**
		 * @param {DragEvent} event Drag start.
		 * @return {void}
		 */
		function onDragStart(event) {
			const source = fileDragSource(event.target);
			if (!source) {
				return;
			}
			// Cancelling the drag hands the press back to the control.
			if (pressOnRowControl) {
				event.preventDefault();
				return;
			}
			if (event.dataTransfer) {
				// The dedicated type says it is a file; the text is for other targets.
				event.dataTransfer.setData(
					ATTACHMENT_DRAG_TYPE,
					String(source.id)
				);
				event.dataTransfer.setData('text/plain', String(source.id));
				event.dataTransfer.effectAllowed = 'move';
			}
			setDrag({ kind: 'attachment' });
			setInternalDragActive(document, true);
		}

		/**
		 * @return {void}
		 */
		function onDragEnd() {
			setFolderDragActive(document, false);
			setInternalDragActive(document, false);
			setDrag(null);
		}

		/**
		 * @return {void}
		 */
		function markDraggable() {
			markFileDragSources(document);
		}

		document.addEventListener('mousedown', onMouseDown, true);
		document.addEventListener('dragstart', onDragStart, true);
		document.addEventListener('dragend', onDragEnd, true);
		markDraggable();
		const observer = new MutationObserver(markDraggable);
		observer.observe(document.body, { childList: true, subtree: true });
		return () => {
			document.removeEventListener('mousedown', onMouseDown, true);
			document.removeEventListener('dragstart', onDragStart, true);
			document.removeEventListener('dragend', onDragEnd, true);
			observer.disconnect();
			setFolderDragActive(document, false);
			setInternalDragActive(document, false);
		};
	}, []);

	useEffect(() => {
		selectedRef.current = selected;
	}, [selected]);

	// The page opened on a host row named in its address (a reload, a shared
	// link) and the host says the row is gone or not this user's: All files,
	// and the address loses the row. Any other failure, and a row the user
	// chose, keep the row chosen with its error.
	const goneHostView = hostSlots.goneView;
	useEffect(() => {
		const isBootViewStillOpen =
			goneHostView !== null &&
			goneHostView === boot.preferred &&
			selectedRef.current === goneHostView &&
			!viewChangedSinceBootRef.current;
		if (!isBootViewStillOpen) {
			return;
		}
		viewChangedSinceBootRef.current = true;
		setSelected(FOLDER_VIEW_ALL);
		applyView(FOLDER_VIEW_ALL);
	}, [goneHostView, boot.preferred, applyView]);

	const onSelect = (view) => {
		viewChangedSinceBootRef.current = true;
		setSelected(view);
		applyView(view);
		if (ownsView(view)) {
			return;
		}
		if (startupEnabled) {
			persistChrome({ folderView: view });
		}
	};

	const onExpandedChange = (id, open) => {
		setOpenState((prev) => ({ ...prev, [id]: open }));
		const row = modelRows.get(id);
		if (open && row) {
			// A section's rows load their contents on first open.
			Object.values(sectionModels).forEach((model) =>
				model.openRow?.(row)
			);
		}
	};

	/**
	 * Sends the requests of a move or an Undo one by one and stops at the
	 * first failure.
	 *
	 * @param {Array}  requests       apiFetch requests.
	 * @param {string} failureMessage Shown when one fails.
	 * @return {Promise<Array>} Replies of the requests that went through.
	 */
	const sendMembershipRequests = async (requests, failureMessage) => {
		const replies = [];
		try {
			for (const request of requests) {
				replies.push(await apiFetch(request));
			}
			setError('');
		} catch (err) {
			setError(restErrorMessage(err, failureMessage));
		}
		return replies;
	};

	/**
	 * After files were filed: the `moveNote` entries react (a transfer the
	 * move started shows its progress at once).
	 *
	 * @param {Array} entered What the replies say was done besides the move (their `storage`).
	 * @return {void}
	 */
	const watchMoveNotes = (entered) =>
		afterMoveNotes(moveNotes, sectionModels, entered);

	/**
	 * The frame whose grid this sidebar shows: a media modal's own, or
	 * upload.php's grid as found when the page opened. Never the frame at call
	 * time: a media modal opened over the page grid becomes `wp.media.frame`.
	 *
	 * @return {Object|null} The wp.media frame; null while the page grid's is not found.
	 */
	const libraryFrame = () => (isModal ? mediaFrame : gridFrameRef.current);

	/**
	 * After files changed media folder: fresh counts, and the grid or list
	 * reloaded when it shows the view's files.
	 *
	 * @param {unknown} view        The view open now.
	 * @param {boolean} refreshGrid Whether the files on screen changed.
	 * @return {Promise<void>}
	 */
	const afterMembershipChange = async (view, refreshGrid) => {
		try {
			await loadTree(view);
		} catch (reloadErr) {
			setError(
				restErrorMessage(
					reloadErr,
					__('Could not load media folders.', 'modula-best-grid-gallery')
				)
			);
		}
		if (!refreshGrid) {
			return;
		}
		if (libraryMode === 'list') {
			window.location.reload();
			return;
		}
		const frame = libraryFrame();
		if (frame) {
			refreshFolderLibrary(view, frame);
		}
	};

	/**
	 * @param {number[]}               objectIds  Attachment ids.
	 * @param {'uncategorized'|number} targetView Media folder or Unfiled.
	 * @return {Promise<{ moved: number[], undo: string[], storage: Array }|null>} The move, null when nothing moved.
	 */
	const runMove = async (objectIds, targetView) => {
		const move = mergeMoveReplies(
			await sendMembershipRequests(
				moveFilesRequests({ objectIds, targetView }),
				__('Could not move attachments.', 'modula-best-grid-gallery')
			)
		);
		if (move.moved.length === 0) {
			return null;
		}
		watchMoveNotes(move.storage);
		await afterMembershipChange(
			selected,
			shouldRefreshAfterMove({ currentView: selected, targetView })
		);
		return move;
	};

	/**
	 * Undo of a move: each file back where it was. It runs up to 8s after
	 * the move, so it reads the view open now, not the one at move time.
	 *
	 * @param {string[]} tokens The move's `undo` tokens.
	 * @return {Promise<void>}
	 */
	const undoMove = async (tokens) => {
		const replies = await sendMembershipRequests(
			undoMoveRequests(tokens),
			__('Could not undo the move.', 'modula-best-grid-gallery')
		);
		if (replies.length === 0) {
			return;
		}
		const entered = undoStorage(replies);
		watchMoveNotes(entered);
		const view = selectedRef.current;
		await afterMembershipChange(view, view !== FOLDER_VIEW_ALL);
		setMoveToast(
			withMoveNotes(
				moveNotes,
				__('Files put back where they were.', 'modula-best-grid-gallery'),
				entered
			)
		);
	};

	/**
	 * A move the site owner asked for (a drop, a menu): moves the files and
	 * says what happened (storage included), with Undo.
	 *
	 * @param {number[]}               objectIds  Attachment ids.
	 * @param {'uncategorized'|number} targetView Media folder or Unfiled.
	 * @return {Promise<boolean>} Whether any file moved.
	 */
	const moveFiles = async (objectIds, targetView) => {
		const move = await runMove(objectIds, targetView);
		if (!move) {
			return false;
		}
		setMoveToast({
			...withMoveNotes(
				moveNotes,
				moveMessage({ count: move.moved.length, targetView, tree }),
				move.storage
			),
			undo: move.undo.length > 0 ? () => undoMove(move.undo) : undefined,
		});
		return true;
	};

	const runFolderMove = async (folderId, placement, targetId) => {
		const result = folderMoveRequests({
			tree,
			folderId,
			placement,
			targetId,
		});
		if (result.reason === 'cycle') {
			setError(
				folderId === targetId
					? __(
							'A media folder cannot be its own parent.',
							'modula-best-grid-gallery'
						)
					: __(
							'Cannot move a media folder into one of its descendants.',
							'modula-best-grid-gallery'
						)
			);
			return;
		}
		if (result.requests.length === 0) {
			return;
		}
		try {
			for (const request of result.requests) {
				await apiFetch(request);
			}
			setError('');
			await loadTree(selected);
		} catch (err) {
			setError(
				restErrorMessage(
					err,
					__('Could not move the media folder.', 'modula-best-grid-gallery')
				)
			);
			try {
				await loadTree(selected);
			} catch (_reloadErr) {
				setError(
					restErrorMessage(
						err,
						__(
							'Could not move the media folder.',
							'modula-best-grid-gallery'
						)
					)
				);
			}
		}
	};

	/**
	 * @param {DataTransfer|null} dataTransfer
	 * @return {Object|null} What is dragged: the drag the page reported, else what the payload carries.
	 */
	const dragFor = (dataTransfer) => {
		if (drag) {
			return drag;
		}
		const kind = dropPayloadKind(dataTransfer);
		if (kind === 'folder') {
			return folderDrag(tree, parseFolderDragId(dataTransfer));
		}
		// A section's own kind carries its drop rule.
		const sectionDrag = sectionDragOfKind(sectionModels, kind);
		if (sectionDrag) {
			return sectionDrag.payload;
		}
		return kind ? { kind } : null;
	};

	/**
	 * @param {DataTransfer|null} dataTransfer A dropped tile or row.
	 * @return {number[]} The files it carries.
	 */
	const droppedFiles = (dataTransfer) =>
		draggedAttachmentIds(
			document,
			dataTransfer?.getData?.(ATTACHMENT_DRAG_TYPE)
		);

	/**
	 * @param {DataTransfer|null} dataTransfer A dropped tile or row.
	 * @return {boolean} Whether it is one of the selected files, so the drag carries the selection.
	 */
	const dragsSelection = (dataTransfer) =>
		selectedFiles().includes(
			Number(dataTransfer?.getData?.(ATTACHMENT_DRAG_TYPE))
		);

	// Runs what the sidebar model decided a drop means.
	const runDropIntent = {
		'move-files': (intent, dataTransfer) =>
			dragsSelection(dataTransfer)
				? moveSelection(intent.view)
				: moveFiles(droppedFiles(dataTransfer), intent.view),
		'add-files': (intent, dataTransfer) => {
			const objectIds = droppedFiles(dataTransfer);
			if (objectIds.length === 0) {
				return;
			}
			hostSlots.addFiles(intent.sectionId, intent.rowId, objectIds);
		},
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

	// A drop on a row that refuses it changes nothing; the toast says why.
	const onRowDropRefused = (item, refusal) => {
		setDrag(null);
		// The toast announces a message when it changes: cleared first, a
		// second drop on the same row is said again.
		setMoveToast(null);
		window.requestAnimationFrame(() =>
			setMoveToast({ message: refusal, tone: 'error' })
		);
	};

	const onRowDragStart = (item, event) => {
		const { dataTransfer } = event;
		if (item.kind === 'folder') {
			dataTransfer.setData(FOLDER_DRAG_TYPE, String(item.view));
			dataTransfer.setData('text/plain', `wpchill-folder:${item.view}`);
			dataTransfer.effectAllowed = 'move';
			setDrag(folderDrag(tree, item.view));
			setFolderDragActive(document, true);
			// Keeps WordPress's "Drop files to upload" overlay away.
			setInternalDragActive(document, true);
			return;
		}
		const sectionDrag = sectionDragFor(sectionModels, item);
		if (sectionDrag) {
			setDrag(sectionDrag.start(item, dataTransfer));
		}
	};

	/**
	 * The files selected now: the grid's own selection on upload.php's grid
	 * (it keeps files whose tiles are off screen), else the checked list rows
	 * or the media modal's selected tiles.
	 *
	 * @return {number[]} Attachment ids.
	 */
	const selectedFiles = () =>
		gridSelectionOn
			? gridRef.current.selectedIds()
			: parseAttachmentIds(document);

	/**
	 * Moves the selected files and, once some moved, ends the selection: the
	 * one way a move of the selection ends, from the selection bar, a row's
	 * "Move selected here" or a drag of a selected file. A move that moved
	 * nothing keeps the selection, to try again. Leaving select mode is a
	 * no-op off the grid.
	 *
	 * @param {'uncategorized'|number} targetView Media folder or Unfiled.
	 * @return {Promise<void>}
	 */
	const moveSelection = async (targetView) => {
		const objectIds = selectedFiles();
		// The menu item is disabled without a selection, but it was drawn earlier.
		if (objectIds.length === 0) {
			return;
		}
		if (await moveFiles(objectIds, targetView)) {
			gridRef.current.cancel();
		}
	};

	const onMoveSelected = (targetView) => {
		if (!isAssignableDropTarget(targetView)) {
			return;
		}
		moveSelection(targetView);
	};

	/**
	 * The selection bar's actions run on the grid's own selection, which
	 * they end.
	 *
	 * @param {Function} action Receives the selected ids, then its own arguments.
	 * @return {Function} The action on the grid selection.
	 */
	const onGridSelection =
		(action) =>
		(...args) => {
			const objectIds = gridRef.current.selectedIds();
			gridRef.current.cancel();
			action(objectIds, ...args);
		};

	// A host action or card that opens one of the host's rows.
	const onHostAction = (action) => {
		if (action?.open) {
			onSelect(hostRowView(action.open.section, action.open.row));
		}
	};

	const hostCards = hostSlots.hostRow?.payload.cards ?? null;

	const contextView =
		contextRoot && status === 'ready'
			? createPortal(
					<MediaLibraryContext
						header={contextHeader({
							view: selected,
							tree,
							allCount,
							uncategorizedCount,
							favoritesCount,
							hostRow: hostSlots.hostRow,
						})}
						hostNote={hostSlots.headerNote}
						onHostAction={onHostAction}
						addTargets={hostSlots.addTargets}
						onFindAddRows={hostSlots.findAddRows}
						onAdd={onGridSelection(
							(objectIds, sectionId, rowId, rowLabel) =>
								hostSlots.addFiles(
									sectionId,
									rowId,
									objectIds,
									rowLabel
								)
						)}
						removeLabel={hostSlots.removeLabel}
						onRemove={onGridSelection((objectIds) =>
							hostSlots.removeFiles(objectIds)
						)}
						cards={hostCards}
						onOpenView={onSelect}
						selection={libraryMode === 'grid' ? gridSelected : null}
						onSelectAll={() => gridRef.current.selectAll()}
						onCancelSelection={() => gridRef.current.cancel()}
						onSelectionAction={(id) =>
							gridRef.current.runAction(id)
						}
						moveTargets={moveTargets(tree)}
						onMove={moveSelection}
						toast={moveToast}
						onDismissToast={() => setMoveToast(null)}
					/>,
					contextRoot
				)
			: null;

	// A host row of cards shows them in place of WordPress's grid.
	const showsHostCards = Boolean(contextRoot) && Array.isArray(hostCards);
	useEffect(() => {
		document.body.classList.toggle(
			'wpchill-folders-shows-host-cards',
			showsHostCards
		);
		return () =>
			document.body.classList.remove('wpchill-folders-shows-host-cards');
	}, [showsHostCards]);

	// While the selection bar is on screen in select mode it stands in for
	// WordPress's select-mode buttons; the stylesheet hides those under this class.
	const barOwnsSelectMode =
		Boolean(contextView) && gridSelectionOn && gridSelected.selecting;
	useEffect(() => {
		document.body.classList.toggle(
			'wpchill-folders-owns-select-mode',
			barOwnsSelectMode
		);
		return () =>
			document.body.classList.remove('wpchill-folders-owns-select-mode');
	}, [barOwnsSelectMode]);

	/**
	 * After a batch of uploads: fresh counts and the view's files, once for
	 * the batch. The server has filed each upload already
	 * (Upload_Into_Folder), and WordPress's grid does not add an uploaded
	 * file to a query that carries `wpchill_folder`, so the view is read
	 * again. It reads the view open now: the batch can end after a later
	 * choice.
	 *
	 * The queue holds every uploader's files, a media modal's included: in
	 * list mode, which has no uploader of its own, only the counts are read
	 * again, never the page.
	 *
	 * @return {void}
	 */
	const afterUploadBatch = () => {
		const view = selectedRef.current;
		const owner = viewOwnerOf(viewOwners, sectionViews, view);
		if (!owner) {
			afterMembershipChange(view, libraryMode !== 'list');
			return;
		}
		// An owned view (a storage connection) reads its own contents again.
		owner.afterUpload?.(view, sectionViews[owner.id] ?? null);
	};

	// The batch watcher is subscribed once, so a render in the middle of a
	// batch does not forget its saved files; it calls the handler of the
	// latest render.
	const afterUploadBatchRef = useRef(afterUploadBatch);
	useEffect(() => {
		afterUploadBatchRef.current = afterUploadBatch;
	});

	// The upload queue, not wp.Uploader.prototype.success: an uploader binds
	// its own copy of every method when it is built, so a patch of the
	// prototype made after the page's uploader exists never runs.
	useEffect(
		() =>
			watchUploadBatches(window.wp?.Uploader?.queue, () =>
				afterUploadBatchRef.current()
			),
		[]
	);

	/**
	 * @param {number|null} [parentId] The folder a subfolder goes in.
	 * @param {Object}      [preset]   What a section's row asked the fields for (a connection's New folder: a root on it).
	 */
	const openCreate = (parentId, preset = null) => {
		const nested = parentId !== undefined && parentId !== null;
		const createParentId =
			nested || preset ? (parentId ?? null) : parentIdForCreate(selected);
		const context = {
			nested,
			parentId: createParentId,
			view: selected,
			preset,
		};
		setNameDialog({
			type: 'create',
			parentId: createParentId,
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
		const args = { name, parentId: dialog.parentId };
		for (const [index, field] of dialog.fields.entries()) {
			const request = field.entry.request(args, values[index]);
			if (request) {
				return request;
			}
		}
		return createFolderRequest(args);
	};

	const submitNameDialog = async (rawName, ...values) => {
		const name = trimmedFolderName(rawName);
		if (!name || !nameDialog) {
			return;
		}
		try {
			await apiFetch(
				nameDialog.type === 'create'
					? createRequest(nameDialog, name, values)
					: renameFolderRequest({ id: nameDialog.id, name })
			);
			setNameDialog(null);
			setError('');
			await loadTree(selected);
			// Each `folderCreateField` entry reads again what the save touched.
			for (const entry of createFields) {
				const index = nameDialog.fields.findIndex(
					(field) => field.entry === entry
				);
				await entry.afterSave?.(
					{
						type: nameDialog.type,
						value: index >= 0 ? values[index] : '',
						field: index >= 0 ? nameDialog.fields[index] : null,
						view: selected,
					},
					sectionViews[entry.id] ?? null
				);
			}
		} catch (err) {
			setError(
				restErrorMessage(
					err,
					__('Could not save the media folder.', 'modula-best-grid-gallery')
				)
			);
		}
	};

	/**
	 * Undo of a media folder delete: the folder, its subfolders and their
	 * files' places come back. It runs while the toast shows, so it reads
	 * the view open now and returns to the deleted folder only when the
	 * delete's view is still open.
	 *
	 * @param {string}  token            The delete's Undo token.
	 * @param {Object}  views
	 * @param {unknown} views.viewBefore The view open when the folder was deleted.
	 * @param {unknown} views.viewAfter  The view the delete opened.
	 * @return {Promise<void>} Settles once the tree, the view and the toast are updated.
	 */
	const undoDelete = async (token, { viewBefore, viewAfter }) => {
		let reply;
		try {
			reply = await apiFetch(restoreFolderRequest(token));
			setError('');
		} catch (err) {
			setError(
				restErrorMessage(
					err,
					__('Could not undo the delete.', 'modula-best-grid-gallery')
				)
			);
			return;
		}
		const current = selectedRef.current;
		const view = viewAfterFolderRestore({
			currentView: current,
			viewBefore,
			viewAfter,
		});
		if (view === current) {
			// Files went back from Unfiled to their folders, as after a move's Undo.
			await afterMembershipChange(current, current !== FOLDER_VIEW_ALL);
		} else {
			try {
				const { resolved } = await loadTree(view);
				onSelect(resolved);
			} catch (reloadErr) {
				setError(
					restErrorMessage(
						reloadErr,
						__('Could not load media folders.', 'modula-best-grid-gallery')
					)
				);
			}
		}
		setMoveToast(folderRestoreMessage(reply));
	};

	const confirmDelete = async () => {
		if (!deleteTarget) {
			return;
		}
		const nextView = viewAfterDeletingFolder(
			selected,
			deleteTarget.id,
			tree
		);
		const { name } = deleteTarget;
		try {
			const reply = await apiFetch(
				deleteFolderRequest({ id: deleteTarget.id })
			);
			setDeleteTarget(null);
			setError('');
			// The sections read their contents again (a storage folder's listing).
			await refreshSections(sectionModels);
			const { resolved } = await loadTree(nextView);
			onSelect(resolved);
			const token = deleteUndoToken(reply);
			setMoveToast({
				message: deletedMediaFolderMessage(name),
				undo: token
					? () =>
							undoDelete(token, {
								viewBefore: selected,
								viewAfter: resolved,
							})
					: undefined,
			});
		} catch (err) {
			setError(
				restErrorMessage(
					err,
					__('Could not delete the media folder.', 'modula-best-grid-gallery')
				)
			);
		}
	};

	// What a section's Controller may ask of the sidebar (slotSections.jsx).
	const sectionHost = useSectionHost({
		loadTree: () => loadTree(selectedRef.current),
		refreshGrid: () =>
			refreshFolderLibrary(selectedRef.current, mediaFrame),
		showError: setError,
		clearError: () => setError(''),
		notify: setMoveToast,
		openCreateFolder: (preset) => openCreate(null, preset),
	});
	const sectionContext = useMemo(
		() => ({ view: selected, libraryMode, mediaFrame }),
		[selected, libraryMode, mediaFrame]
	);

	// What the row menus can run; `rowMenuGroups` offers only what is here.
	const rowMenuActions = {
		moveSelected: onMoveSelected,
		createChild: openCreate,
		rename: openRename,
		remove: (id, name) => setDeleteTarget({ id, name }),
		runHostAction: (slot, actionId, targetId) =>
			window.dispatchEvent(
				new CustomEvent(ROW_ACTION_EVENT, {
					detail: rowActionEventDetail({ actionId, slot, targetId }),
				})
			),
		mediaFolderHostActions,
		remotePrefixHostActions,
		setColor: onSetFolderColor,
		duplicate: onDuplicateFolder,
		// Read when the sidebar draws, which opening a menu does.
		hasMoveSelection: selectedFiles().length > 0,
		// Storage's: offload, onload, Add as media folder, ingest, New folder on a connection, the connection's actions.
		...sectionActions(sectionModels),
	};

	const rowMenuTreeProps = useSidebarRowMenu(rowMenuActions);

	// Shared by every section's tree: choosing, opening, menus, drag and drop.
	const treeProps = {
		currentId: String(selected),
		// Storage objects and loading rows choose nothing.
		onSelect: (item) => item.view !== null && onSelect(item.view),
		onExpandedChange,
		...rowMenuTreeProps,
		getDropPositions: (item, dataTransfer) =>
			dropPositions(item, dragFor(dataTransfer)),
		getDropRefusal: (item, dataTransfer) =>
			dropRefusal(item, dragFor(dataTransfer)),
		onDrop: onRowDrop,
		onDropRefused: onRowDropRefused,
		canDrag: (item) =>
			item.kind === 'folder' ||
			sectionDragFor(sectionModels, item) !== null,
		onDragStart: onRowDragStart,
		onDragEnd: () => setDrag(null),
	};

	const foldersSection = sections.find(
		(section) => section.id === SIDEBAR_SECTION_FOLDERS
	);
	const searchResultCount =
		treeQuery.trim() === '' ? null : countSidebarRows(foldersSection.items);

	const showFoldersLabel = __('Show folders', 'modula-best-grid-gallery');
	const hideFoldersLabel = __('Hide folders', 'modula-best-grid-gallery');

	const collapseSidebar = () => {
		focusAfterToggleRef.current = true;
		if (narrow) {
			setExpandedWhileNarrow(false);
			return;
		}
		persistChrome({ width: chrome.width, collapsed: true });
	};

	const expandSidebar = () => {
		focusAfterToggleRef.current = true;
		if (narrow) {
			setExpandedWhileNarrow(true);
			return;
		}
		persistChrome({ width: chrome.width, collapsed: false });
	};

	/**
	 * @return {import('@wordpress/element').JSX.Element|null} Loading, error or empty state of the folders section.
	 */
	const folderStatus = () => {
		if (status === 'loading') {
			return (
				<div className="wpchill-folders-sidebar__status" role="status">
					<Spinner size={16} />
					<span>
						{__('Loading media folders…', 'modula-best-grid-gallery')}
					</span>
				</div>
			);
		}
		if (status === 'error' && !error) {
			return (
				<p className="wpchill-folders-sidebar__status" role="alert">
					{__('Could not load media folders.', 'modula-best-grid-gallery')}
				</p>
			);
		}
		if (status === 'ready' && tree.length === 0) {
			return (
				<p className="wpchill-folders-sidebar__status">
					{__('No media folders yet.', 'modula-best-grid-gallery')}
				</p>
			);
		}
		if (status === 'ready' && foldersSection.items.length === 0) {
			return (
				<p className="wpchill-folders-sidebar__status">
					{__('No folders match.', 'modula-best-grid-gallery')}
				</p>
			);
		}
		return null;
	};

	/**
	 * @param {string} sectionId
	 * @return {Array} The `sectionNotice` entries drawn under that section (storage's transfer lines).
	 */
	const sectionNotices = (sectionId) =>
		noticeEntries
			.filter(
				(entry) =>
					entry.id === sectionId &&
					typeof entry.Notice === 'function' &&
					sectionModels[entry.id]
			)
			.map(({ id, Notice: SectionNotice }) => (
				<SectionNotice
					key={id}
					state={sectionModels[id].state ?? null}
				/>
			));

	const onResizePointerDown = (event) => {
		event.preventDefault();
		const startX = event.clientX;
		const startWidth = railWidth;
		const onMove = (moveEvent) => {
			const nextWidth = nextWidthFromPointer({
				startWidth,
				startX,
				clientX: moveEvent.clientX,
			});
			setChrome((prev) =>
				isModal
					? { ...prev, modalWidth: nextWidth }
					: { ...prev, width: nextWidth, collapsed: false }
			);
		};
		const onUp = (upEvent) => {
			document.removeEventListener('mousemove', onMove);
			document.removeEventListener('mouseup', onUp);
			const nextWidth = nextWidthFromPointer({
				startWidth,
				startX,
				clientX: upEvent.clientX,
			});
			if (isModal) {
				persistChrome({ modalWidth: nextWidth });
				return;
			}
			persistChrome({
				width: nextWidth,
				collapsed: false,
			});
		};
		document.addEventListener('mousemove', onMove);
		document.addEventListener('mouseup', onUp);
	};

	return (
		<AdminUiRoot className="wpchill-folders-sidebar__ui">
			{contextView}
			{shouldRenderExpandControl({ collapsed, libraryMode }) ? (
				<button
					ref={railRef}
					type="button"
					className="wpchill-folders-sidebar__rail"
					aria-expanded={false}
					aria-label={showFoldersLabel}
					title={showFoldersLabel}
					onClick={expandSidebar}
				>
					<SidebarIcon name="folder" size={17} />
					<span
						className="wpchill-folders-sidebar__rail-text"
						aria-hidden="true"
					>
						{__('Folders', 'modula-best-grid-gallery')}
					</span>
					<span className="wpchill-folders-sidebar__rail-chevron">
						<SidebarIcon name="expand-sidebar" size={14} />
					</span>
				</button>
			) : null}
			{!collapsed ? (
				<button
					type="button"
					className="wpchill-folders-sidebar__resize"
					aria-label={__('Resize media folders', 'modula-best-grid-gallery')}
					onMouseDown={onResizePointerDown}
				/>
			) : null}
			<nav
				ref={hostRef}
				className="wpchill-folders-sidebar__nav"
				aria-label={__('Media folders', 'modula-best-grid-gallery')}
			>
				<div className="wpchill-folders-sidebar__toolbar">
					<Button
						variant="secondary"
						className="wpchill-folders-sidebar__new-folder"
						icon={<SidebarIcon name="new-folder" />}
						onClick={() => openCreate()}
					>
						{__('New folder', 'modula-best-grid-gallery')}
					</Button>
					{collapseEnabled ? (
						<button
							ref={hideFoldersRef}
							type="button"
							className="wpchill-folders-sidebar__collapse"
							aria-expanded={true}
							aria-label={hideFoldersLabel}
							title={hideFoldersLabel}
							onClick={collapseSidebar}
						>
							<SidebarIcon name="collapse-sidebar" />
						</button>
					) : null}
				</div>

				<div className="wpchill-folders-sidebar__search">
					<SearchField
						label={__('Search media folders', 'modula-best-grid-gallery')}
						placeholder={__(
							'Search media folders',
							'modula-best-grid-gallery'
						)}
						value={treeQuery}
						onChange={setTreeQuery}
						resultCount={searchResultCount}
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
						<Fragment key={section.id}>
							<SidebarSection
								section={section}
								open={openSections[section.id] !== false}
								onToggle={(open) =>
									setOpenSections((prev) => ({
										...prev,
										[section.id]: open,
									}))
								}
								status={
									section.id === SIDEBAR_SECTION_FOLDERS
										? folderStatus()
										: null
								}
								onSearch={hostSlots.searchSection}
								treeProps={treeProps}
							/>
							{/* Outside the section's content: closing Storage keeps a running transfer in view. */}
							{sectionNotices(section.id)}
						</Fragment>
					))}
					{/* The locked upsell sits after the media folders, as Collections do in the workspace. */}
					{!foldersOn ? (
						<LockedCollectionsPanel upsellUrl={foldersUpsellUrl} />
					) : null}
				</div>

				{nameDialog ? (
					<FolderNameDialog
						title={nameDialog.title}
						confirmLabel={nameDialog.confirmLabel}
						initialName={nameDialog.initialName}
						fields={nameDialog.fields}
						onSubmit={submitNameDialog}
						onCancel={() => setNameDialog(null)}
					/>
				) : null}

				<ConfirmDialog
					open={Boolean(deleteTarget)}
					title={sprintf(
						/* translators: %s: media folder name. */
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
					onConfirm={confirmDelete}
					onCancel={() => setDeleteTarget(null)}
				/>

				{/* The sections' state and dialogs (storage's confirmations and result). */}
				<SectionControllers
					entries={sectionEntries}
					host={sectionHost}
					context={sectionContext}
					publish={publishSection}
				/>
			</nav>
		</AdminUiRoot>
	);
}

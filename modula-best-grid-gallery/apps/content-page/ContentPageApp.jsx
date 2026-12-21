import {
	useEffect,
	useMemo,
	useReducer,
	useRef,
	useState,
	useCallback,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { useMediaQuery } from '@wordpress/compose';
import { useQueryClient } from '@tanstack/react-query';
import {
	AdminUiRoot,
	Button,
	LicenseExpiredBanner,
	Notice,
	Pagination,
	Table,
	Toast,
} from 'admin-ui';
import { licenseRenewHref } from 'gallery-shared/utils/licenseRenewHref';
import {
	FolderOrganizer,
	undoObjectsMove,
} from '../../wpchill-folders/src/organizer';
import { getContentPageConfig } from './config';
import {
	getContentSections,
	getHeaderCreateActions,
	resolveContentSection,
} from './contentSections';
import { ContentPageHeader } from './ContentPageHeader';
import { ContentSectionTabs } from './ContentSectionTabs';
import { ContentSectionUpsell } from './ContentSectionUpsell';
import { getCreatePresetOptions } from './listingCreatePresets';
import { getListingColumns } from './listingColumns';
import { ListingSearchSummary } from './ListingSearchSummary';
import { ListingToolbar } from './ListingToolbar';
import { ListingFoldersHandle } from './ListingFoldersHandle';
import { ListingFolderHeading } from './ListingFolderHeading';
import { ListingGalleryPane } from './ListingGalleryPane';
import {
	FOLDERS_DESKTOP_QUERY,
	ALBUMS_SECTION_ID,
	GALLERIES_SECTION_ID,
	FOLDER_VIEW_ALL,
	chooseFolderView,
	galleryIdOfView,
	getFolderEmptyText,
	getFolderPlace,
	getFolderHeading,
	getShownFolderView,
	getShownRowsSection,
	getSidebarAllRow,
	getSidebarFolderView,
	isFoldersHandleShown,
	toggleFoldersOpen,
	viewAfterMissingFolder,
	viewAfterMissingGallery,
} from './listingFolderView';
import { EditorChoiceModal } from './EditorChoiceModal';
import { ListingQuickEditPanel } from './ListingQuickEditPanel';
import {
	completeCreateEditorChoice,
	completeDismissEditorChoice,
	navigateAdminHref,
	skipActiveViewTransition,
} from './completeEditorChoice';
import { shouldShowBetaEditorPrompt } from './listingBetaEditorPrompt';
import { shouldShowCreateOnlyEmptyState } from './listingEmptyState';
import {
	getListingApplyPresetFeedback,
	openListingApplyPreset,
} from './listingApplyPreset';
import {
	formatListingBulkConvertToast,
	runListingBulkConvert,
} from './listingBulkConvert';
import { ListingSelectAllChooserDialog } from './ListingSelectAllChooserDialog';
import {
	isListingRowSelectable,
	listingSelectionItemId,
	resolveListingSelectionChange,
	selectListingRowsByChoice,
} from './listingSelection';
import { useClassicEditorPreferenceMutation } from './query/useClassicEditorPreferenceMutation';
import { useTryBetaGalleryMutation } from './query/useTryBetaGalleryMutation';
import {
	postConvertBetaGallery,
	useConvertBetaGalleryMutation,
} from './query/useConvertBetaGalleryMutation';
import { useRestoreClassicEditorMutation } from './query/useRestoreClassicEditorMutation';
import {
	getChangedViewFields,
	mergePersistedListingView,
} from './listingViewPersistence';
import {
	applyListingSection,
	getActiveListingSearch,
	getListingSegment,
	getListingViewStatuses,
	hasListingColumnFilters,
} from './listingToolbarView';
import { getListingEmptyMessage, getListingRowNoun } from './listingTable';
import { useDuplicateListingRowMutation } from './query/useDuplicateListingRowMutation';
import { useListingQuery } from './query/useListingQuery';
import { getProExpiredTypeKeys } from './listingProExpired';
import { useProExpiredCountQuery } from './query/useProExpiredCountQuery';
import { useListingRowLifecycleMutation } from './query/useListingRowLifecycleMutation';
import { useListingRowPostDocumentMutation } from './query/useListingRowPostDocumentMutation';
import {
	listingViewSaveRequest,
	useListingViewMutation,
} from './query/useListingViewMutation';
import { useListingViewQuery } from './query/useListingViewQuery';
import {
	getListingQuickEditSavedMessage,
	isListingQuickEditEligible,
	listingQuickEditItemKey,
} from './listingQuickEdit';
import { DEFAULT_LISTING_VIEW } from './viewToListingQuery';
import { decodeListingTitle } from './listingRowToFields';
import {
	formatGalleryMoveToast,
	formatGalleryUndoToast,
	getDraggedGalleryIds,
	getMovableGalleryIds,
	isFileableGalleryRow,
} from './listingGalleryFiling';
import { ListingLastMoves } from './ListingLastMoves';
import {
	NO_LAST_MOVES,
	forgetLastMove,
	msUntilNextLastMoveExpiry,
	rememberLastMove,
	shownLastMoves,
} from './listingLastMove';
import {
	NO_ITEM_SELECTION,
	formatItemMoveToast,
	formatItemRemovalToast,
	formatItemUndoToast,
	galleryItemsEntryDrag,
	itemChangeFailureToast,
	itemChangeUndoTable,
	itemPaneReloadFailure,
	itemSelectionIn,
} from './listingGalleryItemMove';
import {
	useMoveGalleryItemsMutation,
	useRemoveGalleryItemsMutation,
	useUndoGalleryItemMoveMutation,
	useUndoGalleryItemRemovalMutation,
} from './query/useGalleryItemMoveMutations';

/** The gallery folders sidebar the Folders handle controls. */
const FOLDERS_SIDEBAR_ID = 'modula-content-page-folders';

/** What a dragged row carries; the folders sidebar reads `draggedIds` instead. */
const GALLERY_DRAG_TYPE = 'application/x-modula-galleries';

/**
 * @typedef {Object} ContentPageToast
 * @property {string}                                    message Empty for none.
 * @property {'success'|'error'}                         tone    An error stays longer.
 * @property {{ label: string, onClick: Function }|null} action  Undo after a folder move.
 */

/** @type {ContentPageToast} */
const NO_TOAST = { message: '', tone: 'success', action: null };

/**
 * @return {string} The toast when the table or the pane could not be fetched again after a change.
 */
const listRefreshFailure = () =>
	__(
		'Could not refresh the list. Reload the page to see the latest.',
		'modula-best-grid-gallery'
	);

/**
 * A plain message replaces the toast and drops any earlier action.
 *
 * @param {ContentPageToast}        current Ignored: each toast replaces the last.
 * @param {string|ContentPageToast} next    A message, or a whole toast.
 * @return {ContentPageToast} The toast to show.
 */
function nextToast(current, next) {
	return typeof next === 'string' ? { ...NO_TOAST, message: next } : next;
}

/**
 * Content page app shell.
 */
export default function ContentPageApp() {
	// The bootstrap is printed once; read it once.
	const config = useMemo(() => getContentPageConfig(), []);
	const createPresetOptions = useMemo(
		() =>
			getCreatePresetOptions({
				galleryPresets: config.galleryPresets,
				defaultGalleryPresetId: config.defaultGalleryPresetId,
			}),
		[config.galleryPresets, config.defaultGalleryPresetId]
	);
	const queryClient = useQueryClient();
	const viewQuery = useListingViewQuery();
	const viewMutation = useListingViewMutation();
	const { mutate: saveView } = viewMutation;
	// The view waiting for its save (the 400 ms after a change), or null.
	const pendingViewRef = useRef(null);
	const [view, setView] = useState(DEFAULT_LISTING_VIEW);
	// The latest view, for changes reported back to back (rows per page, then page 1).
	const viewRef = useRef(view);
	const [viewReady, setViewReady] = useState(false);
	// A section upsell (Lite) replaces the list for this visit only; the
	// saved view keeps the list section under it.
	const [upsellSection, setUpsellSection] = useState(
		/** @type {string|null} */ (null)
	);
	const [editorChoiceMode, setEditorChoiceMode] = useState(
		/** @type {'create'|'create-album'|'open'|null} */ (null)
	);
	const [pendingEditItem, setPendingEditItem] = useState(
		/** @type {import('./listingRowToFields').ListingRow|null} */ (null)
	);
	const [quickEditItem, setQuickEditItem] = useState(
		/** @type {import('./listingRowToFields').ListingRow|null} */ (null)
	);
	const saveTimerRef = useRef(null);
	// View fields changed before the saved view arrived.
	const earlyChangesRef = useRef({});
	const listingRef = useRef(null);
	// A save whose listing refresh failed; its notice retries the refresh.
	const [refreshFailure, setRefreshFailure] = useState(null);
	// One toast for Quick edit saves, bulk Convert, Apply preset and folder moves.
	const [toast, showToast] = useReducer(nextToast, NO_TOAST);
	// Saves the view; a failure is said, not lost (ticket 18).
	const saveViewNow = useCallback(
		(nextView) =>
			saveView(nextView, {
				onError: () =>
					showToast({
						...NO_TOAST,
						tone: 'error',
						message: __(
							'Your view could not be saved. The page may open differently next time.',
							'modula-best-grid-gallery'
						),
					}),
			}),
		[saveView]
	);
	const [refreshBusy, setRefreshBusy] = useState(false);
	const [focusKey, setFocusKey] = useState(null);
	const [selection, setSelection] = useState(/** @type {string[]} */ ([]));
	const [selectionNotice, setSelectionNotice] = useState(
		/** @type {string|null} */ (null)
	);
	const [selectAllChooserOptions, setSelectAllChooserOptions] = useState(
		/** @type {import('./listingSelection').ListingSelectAllChoice[]|null} */ (
			null
		)
	);
	// The gallery folders sidebar: its handle on the list sections at desktop
	// width; the table is filtered by the chosen view only while it shows and
	// the choice applies on the section (listingFolderView.js).
	const isDesktopWidth = useMediaQuery(FOLDERS_DESKTOP_QUERY);
	const foldersAvailability = {
		available: null !== config.galleryFolders,
		wide: isDesktopWidth,
		viewLoaded: viewReady,
	};
	const shownFolderView = getShownFolderView(view, foldersAvailability);
	const sidebarFolderView = getSidebarFolderView(view, foldersAvailability);
	// The organizer's handle: `moveTargets()`, `move()`, `undo()`, `refresh()`.
	const organizerRef = useRef(null);
	// The gallery ids a row drag carries to the folders sidebar, or null.
	const [draggedIds, setDraggedIds] = useState(
		/** @type {number[]|null} */ (null)
	);
	// The photos pane's selected items, for the gallery they belong to
	// (ticket 15); another gallery's pane shows none of them.
	const [itemSelection, setItemSelection] = useState(NO_ITEM_SELECTION);
	// The items a tile drag carries to a gallery in the sidebar, or null.
	const [itemDrag, setItemDrag] = useState(
		/** @type {{ items: Object[], noun: string }|null} */ (null)
	);
	const {
		mutateAsync: moveGalleryItemsRequest,
		isPending: isItemMoveSending,
	} = useMoveGalleryItemsMutation();
	const {
		mutateAsync: undoGalleryItemMoveRequest,
		isPending: isItemUndoSending,
	} = useUndoGalleryItemMoveMutation();
	const {
		mutateAsync: removeGalleryItemsRequest,
		isPending: isItemRemovalSending,
	} = useRemoveGalleryItemsMutation();
	const {
		mutateAsync: undoGalleryItemRemovalRequest,
		isPending: isItemRemovalUndoSending,
	} = useUndoGalleryItemRemovalMutation();
	// The Undo of each kind of item change, built once for its two requests.
	const undoOfItemChange = useMemo(
		() =>
			itemChangeUndoTable({
				undoMove: undoGalleryItemMoveRequest,
				undoRemoval: undoGalleryItemRemovalRequest,
			}),
		[undoGalleryItemMoveRequest, undoGalleryItemRemovalRequest]
	);
	// While a move, a removal or an Undo of either is on its way, no second
	// one starts (menu, drag, Remove from gallery).
	const isItemChangePending =
		isItemMoveSending ||
		isItemUndoSending ||
		isItemRemovalSending ||
		isItemRemovalUndoSending;
	// The gallery folder scope, for the Undo of a filing without the sidebar.
	const galleryScopeId = config.galleryFolders?.scope?.id ?? '';
	// The last move of each kind with its Undo, kept after its toast (ticket 18).
	const [lastMoves, setLastMoves] = useState(NO_LAST_MOVES);
	// When the offered moves were last checked against their lifetime.
	const [lastMovesNow, setLastMovesNow] = useState(() => Date.now());
	// A timer, the external clock: drop each last move when it runs out.
	useEffect(() => {
		const wait = msUntilNextLastMoveExpiry(lastMoves, Date.now());
		if (null === wait) {
			return undefined;
		}
		const timer = window.setTimeout(
			() => setLastMovesNow(Date.now()),
			wait
		);
		return () => window.clearTimeout(timer);
	}, [lastMoves, lastMovesNow]);
	const { data, isLoading, isError, error, refetch } = useListingQuery(
		view,
		shownFolderView
	);
	const proExpiredTypeKeys = useMemo(
		() => getProExpiredTypeKeys(config),
		[config]
	);
	const { data: proExpiredCount = 0 } =
		useProExpiredCountQuery(proExpiredTypeKeys);
	const duplicateMutation = useDuplicateListingRowMutation();
	const lifecycleMutation = useListingRowLifecycleMutation();
	const { mutateAsync: savePostDocument } = useListingRowPostDocumentMutation(
		{ refreshListing: false }
	);
	const classicEditorPreferenceMutation =
		useClassicEditorPreferenceMutation();
	const tryBetaGalleryMutation = useTryBetaGalleryMutation();
	const convertBetaGalleryMutation = useConvertBetaGalleryMutation();
	const restoreClassicEditorMutation = useRestoreClassicEditorMutation();

	const closeEditorChoice = useCallback(() => {
		skipActiveViewTransition(
			typeof document !== 'undefined' ? document : undefined
		);
		setEditorChoiceMode(null);
		setPendingEditItem(null);
		if (listingRef.current) {
			listingRef.current.focus();
		}
	}, []);

	const dismissEditorChoice = useCallback(() => {
		completeDismissEditorChoice({
			close: closeEditorChoice,
		});
	}, [closeEditorChoice]);

	const requestGalleryEdit = useCallback(
		(item) => {
			if (!item?.editUrl) {
				return;
			}
			if (
				shouldShowBetaEditorPrompt(item, {
					albumTakeoverAvailable: config.albumTakeoverAvailable,
				})
			) {
				skipActiveViewTransition(
					typeof document !== 'undefined' ? document : undefined
				);
				setPendingEditItem(item);
				setEditorChoiceMode('open');
				return;
			}
			navigateAdminHref(item.editUrl);
		},
		[config.albumTakeoverAvailable]
	);

	// The row whose Quick edit save is in flight.
	const quickEditSavingKeyRef = useRef(null);

	// Cancel and Escape; a panel whose save is in flight stays open. The
	// Table's expansion row returns focus to Quick Edit as it closes.
	const cancelQuickEdit = useCallback(() => {
		setQuickEditItem((current) =>
			null !== quickEditSavingKeyRef.current &&
			listingQuickEditItemKey(current) === quickEditSavingKeyRef.current
				? current
				: null
		);
	}, []);

	const requestQuickEdit = useCallback((item) => {
		if (!isListingQuickEditEligible(item)) {
			return;
		}
		setRefreshFailure(null);
		showToast('');
		// Capture the edit session; query refreshes must not replace its draft.
		// One panel at a time: another row's Quick Edit replaces this one.
		setQuickEditItem(item);
	}, []);

	const refreshSavedListing = useCallback(
		async (item, saved) => {
			setRefreshBusy(true);
			try {
				const result = await refetch({ throwOnError: true });
				const isListed = !!result.data?.rows?.some(
					(row) =>
						listingQuickEditItemKey(row) ===
						listingQuickEditItemKey(item)
				);
				setRefreshFailure(null);
				showToast(
					getListingQuickEditSavedMessage({
						item,
						saved,
						isListed,
						viewStatuses: getListingViewStatuses(view),
					})
				);
			} catch (refreshError) {
				setRefreshFailure({ item, saved });
			} finally {
				setRefreshBusy(false);
				setFocusKey(listingQuickEditItemKey(item));
			}
		},
		[refetch, view]
	);

	// After the table changed galleries or albums (trash, restore, delete,
	// duplicate, Quick Edit): folder counts leave out trashed galleries and a
	// copy is filed with its original; the Galleries and Albums sections list
	// rows and titles too, so a trashed gallery is not left as a dead row.
	const refreshFolderCounts = useCallback(
		() =>
			Promise.all([
				organizerRef.current?.refresh(),
				organizerRef.current?.refreshSection(GALLERIES_SECTION_ID),
				organizerRef.current?.refreshSection(ALBUMS_SECTION_ID),
			]),
		[]
	);

	const saveQuickEdit = useCallback(
		async (item, document) => {
			const key = listingQuickEditItemKey(item);
			quickEditSavingKeyRef.current = key;
			try {
				const saved = await savePostDocument({ item, document });
				await refreshSavedListing(item, saved);
			} finally {
				quickEditSavingKeyRef.current = null;
			}
			// A new title or status shows in the sidebar's sections too.
			refreshFolderCounts();
			// Close only this row's panel; Quick Edit on another row may have
			// opened one while the save ran.
			setQuickEditItem((current) =>
				listingQuickEditItemKey(current) === key ? null : current
			);
		},
		[savePostDocument, refreshSavedListing, refreshFolderCounts]
	);

	useEffect(() => {
		if (quickEditItem || !focusKey) {
			return;
		}
		const frame = window.requestAnimationFrame(() => {
			const root = listingRef.current;
			const shortcut = Array.from(
				root?.querySelectorAll('[data-quick-edit-key]') || []
			).find(
				(element) =>
					element.getAttribute('data-quick-edit-key') === focusKey
			);
			const target =
				shortcut || root?.querySelector('input[type="search"]') || root;
			if (target?.isConnected) {
				target.focus();
			}
			setFocusKey(null);
		});
		return () => window.cancelAnimationFrame(frame);
	}, [quickEditItem, focusKey, data]);

	const rowActionHandlers = useMemo(
		() => ({
			duplicateListingRow: (item) =>
				duplicateMutation
					.mutateAsync(item)
					.finally(refreshFolderCounts),
			trashListingRows: (items) =>
				lifecycleMutation
					.mutateAsync({ action: 'trash', items })
					.finally(refreshFolderCounts),
			restoreListingRows: (items) =>
				lifecycleMutation
					.mutateAsync({ action: 'restore', items })
					.finally(refreshFolderCounts),
			deleteListingRows: (items) =>
				lifecycleMutation
					.mutateAsync({ action: 'delete', items })
					.finally(refreshFolderCounts),
			requestGalleryEdit,
			tryBetaGallery: (item) => tryBetaGalleryMutation.mutateAsync(item),
			convertBetaGallery: (item) =>
				convertBetaGalleryMutation.mutateAsync(item),
			restoreClassicEditor: (item) =>
				restoreClassicEditorMutation.mutateAsync(item),
			applyListingPreset: async (items) => {
				const result = await openListingApplyPreset(items);
				const feedback = getListingApplyPresetFeedback(result);
				if (feedback?.type === 'notice') {
					setSelectionNotice(feedback.message);
				} else if (feedback?.type === 'toast') {
					showToast(feedback.message);
				}
				if (!result || !(result.applied > 0)) {
					return result;
				}
				setSelection([]);
				setSelectionNotice(null);
				await queryClient.invalidateQueries({
					queryKey: ['modula-listing'],
				});
				return result;
			},
			convertListingGalleries: async (items) => {
				const result = await runListingBulkConvert(
					items,
					postConvertBetaGallery
				);
				showToast(formatListingBulkConvertToast(result));
				if (!(result.converted > 0)) {
					return result;
				}
				setSelection([]);
				setSelectionNotice(null);
				setSelectAllChooserOptions(null);
				await queryClient.invalidateQueries({
					queryKey: ['modula-listing'],
				});
				return result;
			},
		}),
		// mutateAsync identities are stable enough for this shell.
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[
			duplicateMutation.mutateAsync,
			lifecycleMutation.mutateAsync,
			requestGalleryEdit,
			tryBetaGalleryMutation.mutateAsync,
			convertBetaGalleryMutation.mutateAsync,
			restoreClassicEditorMutation.mutateAsync,
			queryClient,
			refreshFolderCounts,
		]
	);
	useEffect(() => {
		if (viewReady || viewQuery.isLoading) {
			return;
		}
		const restored = mergePersistedListingView(viewQuery.data);
		const earlyChanges = earlyChangesRef.current;
		const restoredView = {
			...restored,
			// A section saved under Pro (or the album CPT) may be gone.
			section: resolveContentSection(
				restored.section,
				getContentSections(config, null)
			),
			// What the user changed while the saved view was loading wins.
			...earlyChanges,
		};
		earlyChangesRef.current = {};
		viewRef.current = restoredView;
		setView(restoredView);
		setViewReady(true);
		if (Object.keys(earlyChanges).length > 0) {
			saveViewNow(restoredView);
		}
	}, [viewQuery.data, viewQuery.isLoading, viewReady, config, saveViewNow]);

	// A choice made less than 400 ms before the page is left is still saved
	// (ticket 18): the waiting save goes out at once, kept alive by the
	// browser while the page unloads. Nothing can be said if it fails then.
	useEffect(() => {
		const flushViewSave = () => {
			const pending = pendingViewRef.current;
			if (!pending) {
				return;
			}
			window.clearTimeout(saveTimerRef.current);
			pendingViewRef.current = null;
			apiFetch(
				listingViewSaveRequest(pending, { keepalive: true })
			).catch(() => {
				// The page is gone: there is no one to tell.
			});
		};
		window.addEventListener('pagehide', flushViewSave);
		return () => {
			window.removeEventListener('pagehide', flushViewSave);
			flushViewSave();
		};
	}, []);

	const handleChangeView = useCallback(
		(nextView) => {
			const previousView = viewRef.current;
			viewRef.current = nextView;
			setView(nextView);
			if (!viewReady) {
				earlyChangesRef.current = {
					...earlyChangesRef.current,
					...getChangedViewFields(previousView, nextView),
				};
				return;
			}
			if (saveTimerRef.current) {
				window.clearTimeout(saveTimerRef.current);
			}
			pendingViewRef.current = nextView;
			saveTimerRef.current = window.setTimeout(() => {
				pendingViewRef.current = null;
				saveViewNow(nextView);
			}, 400);
		},
		[viewReady, saveViewNow]
	);

	const chooseFolder = useCallback(
		(folderView) =>
			handleChangeView(chooseFolderView(viewRef.current, folderView)),
		[handleChangeView]
	);

	const toggleFolders = useCallback(
		() => handleChangeView(toggleFoldersOpen(viewRef.current)),
		[handleChangeView]
	);

	// The shown gallery is gone (deleted, trashed, no longer listed): All galleries.
	const leaveMissingGallery = useCallback(
		(galleryId) =>
			handleChangeView(
				viewAfterMissingGallery(viewRef.current, galleryId)
			),
		[handleChangeView]
	);

	// A remembered folder or album that was deleted elsewhere (or an album
	// without Pro): the listing answered unfiltered rows and `found: false`;
	// the view goes back to All galleries.
	useEffect(() => {
		const nextView = viewAfterMissingFolder(
			viewRef.current,
			data?.folder,
			data?.album
		);
		if (nextView !== viewRef.current) {
			handleChangeView(nextView);
		}
	}, [data?.folder, data?.album, handleChangeView]);

	const rows = useMemo(() => data?.rows || [], [data?.rows]);
	const pagination = data?.pagination || {
		total: 0,
		pages: 0,
		page: 1,
		perPage: view.perPage || 20,
	};
	const statusCounts = data?.statusCounts || null;
	const sections = useMemo(
		() => getContentSections(config, data?.sectionCounts),
		[config, data?.sectionCounts]
	);
	const shownSection =
		upsellSection || resolveContentSection(view.section, sections);
	const createActions = getHeaderCreateActions(shownSection, config);
	// Only the checkboxes reach this: the table selects nothing on a row click.
	const handleChangeSelection = useCallback(
		(nextSelection, { selectAll }) => {
			const result = resolveListingSelectionChange({
				currentSelection: selection,
				nextSelection,
				pageRows: rows,
				fromHeader: selectAll,
			});
			setSelection(result.selection);
			setSelectionNotice(result.notice);
			setSelectAllChooserOptions(result.chooserOptions);
		},
		[selection, rows]
	);

	// After deletes or a smaller page size the page may be past the last one.
	useEffect(() => {
		const lastPage = Math.max(1, Number(data?.pagination?.pages) || 1);
		if (!data || viewRef.current.page <= lastPage) {
			return;
		}
		const corrected = { ...viewRef.current, page: lastPage };
		viewRef.current = corrected;
		setView(corrected);
	}, [data]);

	const cancelSelectAllChooser = useCallback(() => {
		setSelectAllChooserOptions(null);
	}, []);

	const chooseSelectAll = useCallback(
		(choice) => {
			setSelection(selectListingRowsByChoice(choice, rows));
			setSelectionNotice(null);
			setSelectAllChooserOptions(null);
		},
		[rows]
	);

	// Another page, search, filter or section shows other rows: the selection
	// and the Quick edit panel go.
	useEffect(() => {
		setSelection([]);
		setSelectionNotice(null);
		setSelectAllChooserOptions(null);
		setQuickEditItem(null);
	}, [
		view.page,
		view.perPage,
		view.search,
		view.segment,
		view.columnFilters,
		view.sort?.field,
		view.sort?.direction,
		view.section,
		shownFolderView,
	]);

	const activeSearch = getActiveListingSearch(view);
	const showCreateOnlyEmptyState =
		shouldShowCreateOnlyEmptyState(statusCounts);
	const rowNoun = getListingRowNoun(
		getShownRowsSection(shownFolderView, shownSection),
		config.hasAlbums
	);
	const showFoldersHandle =
		!upsellSection && isFoldersHandleShown(view, foldersAvailability);
	const showFoldersSidebar = showFoldersHandle && view.foldersOpen;
	const folderHeading = getFolderHeading(
		shownFolderView,
		data?.folder,
		data?.album
	);
	// A gallery chosen in the sidebar's Galleries section: its photos replace
	// the toolbar, the table and its footer.
	const shownGalleryId = galleryIdOfView(shownFolderView);
	// Leaving a gallery drops its picks: coming back (A → B → A) starts with
	// none. Adjusted while rendering, as React advises for state that
	// follows a changed value.
	if (
		null !== itemSelection.galleryId &&
		itemSelection.galleryId !== shownGalleryId
	) {
		setItemSelection(NO_ITEM_SELECTION);
	}
	const isNoContentShown =
		null === shownGalleryId &&
		viewReady &&
		!isLoading &&
		!isError &&
		rows.length === 0 &&
		showCreateOnlyEmptyState;
	const isTableShown = null === shownGalleryId && !isNoContentShown;
	const folderEmptyText = getFolderEmptyText(
		shownFolderView,
		config.galleryFolders?.scope ?? null,
		{ section: shownSection, album: data?.album ?? null }
	);

	// Galleries are filed through the sidebar's handle, so only while it is
	// on screen, and only by a user who may manage gallery folders (the
	// server refuses the move to anyone else).
	const canFileGalleries =
		showFoldersSidebar && true === config.galleryFolders?.canManage;

	// The rows, the heading, a shown gallery's folder path and the photos
	// pane, fetched again. Rejects when a fetch failed (`throwOnError`;
	// without it invalidateQueries always resolves).
	const refetchListingQueries = useCallback(
		() =>
			Promise.all([
				queryClient.invalidateQueries(
					{ queryKey: ['modula-listing'] },
					{ throwOnError: true }
				),
				queryClient.invalidateQueries(
					{ queryKey: ['modula-gallery-items'] },
					{ throwOnError: true }
				),
			]),
		[queryClient]
	);

	// Fetch the rows and the heading again after the folders sidebar changed
	// them (a move, an Undo, a folder created, renamed, moved or deleted).
	// The promise never rejects: a failed fetch is said in a toast.
	const refetchListing = useCallback(
		() =>
			refetchListingQueries().catch(() => {
				showToast({
					...NO_TOAST,
					tone: 'error',
					message: listRefreshFailure(),
				});
			}),
		[refetchListingQueries]
	);

	/**
	 * Keeps a move's Undo offered after its toast (ticket 18).
	 *
	 * @param {string}                                                 kind One of LAST_MOVE_KINDS.
	 * @param {{ message: string, token: string|null, noun?: string }} move
	 */
	const rememberMove = useCallback((kind, move) => {
		const now = Date.now();
		setLastMovesNow(now);
		setLastMoves((moves) => rememberLastMove(moves, kind, move, now));
	}, []);

	// Undo of a filing, through the library's request, so it works while
	// the sidebar is closed (the organizer is then unmounted). The promise
	// never rejects: a failed Undo is said in a toast.
	const undoFolderMove = useCallback(
		async (token) => {
			// The token is spent or refused either way.
			setLastMoves((moves) => forgetLastMove(moves, 'galleries'));
			let result;
			try {
				result = await undoObjectsMove(galleryScopeId, token);
			} catch (undoError) {
				showToast({
					...NO_TOAST,
					tone: 'error',
					message:
						undoError?.message ||
						__(
							'Could not undo the move.',
							'modula-best-grid-gallery'
						),
				});
				return;
			}
			showToast(formatGalleryUndoToast(result));
			await Promise.all([
				organizerRef.current?.refresh(),
				refetchListing(),
			]);
		},
		[galleryScopeId, refetchListing]
	);

	// The sidebar has refreshed its counts; the table drops galleries that
	// left the shown folder.
	const reportFolderMove = useCallback(
		(report) => {
			setSelection([]);
			setSelectionNotice(null);
			setSelectAllChooserOptions(null);
			const canUndo = Boolean(report.undo) && report.moved.length > 0;
			const message = formatGalleryMoveToast(report);
			rememberMove('galleries', {
				message,
				token: canUndo ? report.undo : null,
			});
			showToast({
				...NO_TOAST,
				message,
				action: canUndo
					? {
							label: __('Undo', 'modula-best-grid-gallery'),
							onClick: () => undoFolderMove(report.undo),
						}
					: null,
			});
			refetchListing();
		},
		[refetchListing, rememberMove, undoFolderMove]
	);

	/**
	 * After a gallery's items changed (moved, removed, put back) or a Reload:
	 * the pane, its count, the table's row counts and the galleries' counts
	 * in the sidebar. A failed fetch keeps what was shown and is said in a
	 * toast. Never rejects.
	 *
	 * @param {string} failure What the error toast says when a fetch failed.
	 * @return {Promise<void>}
	 */
	const refreshAfterItemChange = useCallback(
		async (failure) => {
			try {
				await Promise.all([
					refetchListingQueries(),
					organizerRef.current?.refreshSection(GALLERIES_SECTION_ID),
				]);
			} catch {
				showToast({ ...NO_TOAST, tone: 'error', message: failure });
			}
		},
		[refetchListingQueries]
	);

	// The toast's Reload after a refusal for an out-of-date pane (ticket 26).
	const reloadOutOfDatePane = useCallback(
		() => refreshAfterItemChange(itemPaneReloadFailure()),
		[refreshAfterItemChange]
	);

	/**
	 * A failed move, removal or Undo of either.
	 *
	 * @param {unknown} changeError An apiFetch failure.
	 * @param {string}  fallback    Said when the server gave no message.
	 * @return {Promise<void>} Says what failed, with Reload when the pane is out of date; refreshes only when the server reports a partial result.
	 */
	const reportItemChangeFailure = useCallback(
		async (changeError, fallback) => {
			// Tiles are picked by place; after a failure the places may hold
			// other items, so nothing stays picked.
			setItemSelection(NO_ITEM_SELECTION);
			const failure = itemChangeFailureToast(changeError, fallback);
			showToast({
				...NO_TOAST,
				tone: 'error',
				message: failure.message,
				action:
					null === failure.reloadLabel
						? null
						: {
								label: failure.reloadLabel,
								onClick: reloadOutOfDatePane,
							},
			});
			// A partial move or Undo changed a gallery: show what is there now.
			if (/_partial$/.test(String(changeError?.code ?? ''))) {
				await refreshAfterItemChange(listRefreshFailure());
			}
		},
		[refreshAfterItemChange, reloadOutOfDatePane]
	);

	/**
	 * Undo of a gallery's items moved ('items') or removed ('removal'): the
	 * toast's Undo and the last move's line. A failed Undo is said in a
	 * toast; only a kind that is neither rejects (a caller's mistake).
	 *
	 * @param {'items'|'removal'}                                  kind  The last move's kind.
	 * @param {string}                                             token Its Undo token.
	 * @param {import('./listingGalleryItemMove').GalleryItemNoun} noun  The gallery's noun.
	 */
	const undoGalleryItemChange = useCallback(
		async (kind, token, noun) => {
			const undoOf = undoOfItemChange(kind);
			let result;
			try {
				result = await undoOf.send({ token });
			} catch (undoError) {
				// A gallery busy with another write keeps the token: Undo stays offered.
				if ('modula_gallery_busy' !== undoError?.code) {
					setLastMoves((moves) => forgetLastMove(moves, kind));
				}
				await reportItemChangeFailure(undoError, undoOf.failure);
				return;
			}
			setLastMoves((moves) => forgetLastMove(moves, kind));
			// The items are back at other places: the old picks no longer match.
			setItemSelection(NO_ITEM_SELECTION);
			showToast(formatItemUndoToast(result, noun));
			await refreshAfterItemChange(listRefreshFailure());
		},
		[refreshAfterItemChange, reportItemChangeFailure, undoOfItemChange]
	);

	/**
	 * Moves items of the shown gallery to another one (the selection bar's
	 * Move to gallery, or a drop on a gallery in the sidebar). A failed move
	 * changes nothing on screen and says why.
	 *
	 * @param {number}                                              galleryId The gallery the items leave.
	 * @param {{ id: number, title: string }}                       target
	 * @param {import('./listingGalleryItemMove').GalleryItemRef[]} items
	 * @param {import('./listingGalleryItemMove').GalleryItemNoun}  noun      The gallery's noun.
	 * @return {Promise<boolean>} Whether the move went through.
	 */
	const moveGalleryItems = useCallback(
		async (galleryId, target, items, noun) => {
			let result;
			try {
				result = await moveGalleryItemsRequest({
					galleryId,
					targetId: target.id,
					items,
				});
			} catch (moveError) {
				await reportItemChangeFailure(
					moveError,
					__('Could not move the items.', 'modula-best-grid-gallery')
				);
				return false;
			}
			setItemSelection(NO_ITEM_SELECTION);
			const message = formatItemMoveToast(result, noun);
			rememberMove('items', { message, token: result.undo, noun });
			showToast({
				...NO_TOAST,
				message,
				action: result.undo
					? {
							label: __('Undo', 'modula-best-grid-gallery'),
							onClick: () =>
								undoGalleryItemChange(
									'items',
									result.undo,
									noun
								),
						}
					: null,
			});
			await refreshAfterItemChange(listRefreshFailure());
			return true;
		},
		[
			moveGalleryItemsRequest,
			refreshAfterItemChange,
			rememberMove,
			reportItemChangeFailure,
			undoGalleryItemChange,
		]
	);

	/**
	 * Removes items from the shown gallery (the selection bar's Remove from
	 * gallery, after its confirmation when one is asked; ticket 20). A failed
	 * removal changes nothing on screen and says why. Never rejects.
	 *
	 * @param {number}                                              galleryId    The gallery the items leave.
	 * @param {import('./listingGalleryItemMove').GalleryItemRef[]} items
	 * @param {import('./listingGalleryItemMove').GalleryItemNoun}  noun         The gallery's noun.
	 * @param {string}                                              galleryTitle
	 * @return {Promise<boolean>} Whether the removal went through.
	 */
	const removeGalleryItems = useCallback(
		async (galleryId, items, noun, galleryTitle) => {
			let result;
			try {
				result = await removeGalleryItemsRequest({ galleryId, items });
			} catch (removeError) {
				await reportItemChangeFailure(
					removeError,
					__(
						'Could not remove the items.',
						'modula-best-grid-gallery'
					)
				);
				return false;
			}
			setItemSelection(NO_ITEM_SELECTION);
			const message = formatItemRemovalToast(result, noun, galleryTitle);
			rememberMove('removal', { message, token: result.undo, noun });
			showToast({
				...NO_TOAST,
				message,
				action: result.undo
					? {
							label: __('Undo', 'modula-best-grid-gallery'),
							onClick: () =>
								undoGalleryItemChange(
									'removal',
									result.undo,
									noun
								),
						}
					: null,
			});
			await refreshAfterItemChange(listRefreshFailure());
			return true;
		},
		[
			refreshAfterItemChange,
			rememberMove,
			removeGalleryItemsRequest,
			reportItemChangeFailure,
			undoGalleryItemChange,
		]
	);

	// "Undo" on a last move's line: the same Undo its toast offered.
	const undoLastMove = (kind) => {
		const move = lastMoves[kind];
		if (!move) {
			return;
		}
		if ('galleries' === kind) {
			undoFolderMove(move.token);
			return;
		}
		undoGalleryItemChange(kind, move.token, move.noun);
	};

	// Tiles dropped on a gallery row of the sidebar's Galleries section.
	const dropGalleryItems = useCallback(
		({ rowId, label }) => {
			const drag = itemDrag;
			setItemDrag(null);
			if (!drag || null === shownGalleryId) {
				return;
			}
			moveGalleryItems(
				shownGalleryId,
				{ id: Number(rowId), title: label },
				drag.items,
				drag.noun
			);
		},
		[itemDrag, moveGalleryItems, shownGalleryId]
	);

	/** @type {import('./ListingMoveToFolderItems').ListingFolderFiling|null} */
	const folderFiling = useMemo(
		() =>
			canFileGalleries
				? {
						moveTargets: () =>
							organizerRef.current?.moveTargets() ?? [],
						shownView: shownFolderView,
						// Resolves to null when the move failed; the sidebar says why.
						moveGalleries: async (items, targetView) =>
							(await organizerRef.current?.move(
								getMovableGalleryIds(items),
								targetView
							)) ?? null,
					}
				: null,
		[canFileGalleries, shownFolderView]
	);

	/** @type {import('admin-ui/table/Table').TableDrag|undefined} */
	const rowDrag = canFileGalleries
		? {
				canDrag: isFileableGalleryRow,
				onDragStart: (row, event) => {
					const ids = getDraggedGalleryIds(row, selection, rows);
					event.dataTransfer.setData(
						GALLERY_DRAG_TYPE,
						ids.join(',')
					);
					event.dataTransfer.effectAllowed = 'move';
					setDraggedIds(ids);
				},
				onDragEnd: () => setDraggedIds(null),
			}
		: undefined;

	const openCreateEditorChoice = useCallback(() => {
		if (!config.postNewUrl) {
			return;
		}
		skipActiveViewTransition(
			typeof document !== 'undefined' ? document : undefined
		);
		setPendingEditItem(null);
		setEditorChoiceMode('create');
	}, [config.postNewUrl]);

	const openCreateAlbumEditorChoice = useCallback(() => {
		if (!config.newAlbumUrl) {
			return;
		}
		skipActiveViewTransition(
			typeof document !== 'undefined' ? document : undefined
		);
		if (!config.albumTakeoverAvailable) {
			navigateAdminHref(config.newAlbumUrl);
			return;
		}
		setPendingEditItem(null);
		setEditorChoiceMode('create-album');
	}, [config.newAlbumUrl, config.albumTakeoverAvailable]);

	// A list section is saved with the view; an upsell only covers the list.
	const selectSection = (slug) => {
		const section = sections.find((candidate) => candidate.slug === slug);
		if (!section) {
			return;
		}
		if (section.upsell) {
			setUpsellSection(slug);
			return;
		}
		setUpsellSection(null);
		if (slug === view.section) {
			// The current tab leaves a gallery's photos for the section's table.
			if (null !== shownGalleryId) {
				handleChangeView(chooseFolderView(view, FOLDER_VIEW_ALL));
			}
			return;
		}
		handleChangeView(applyListingSection(view, slug));
	};

	// Lite: Save as preset on a row opens the Presets section upsell.
	const presetsUpsell = sections.some(
		(section) => section.slug === 'presets' && section.upsell
	);
	const tableColumns = getListingColumns({
		view,
		onChangeView: handleChangeView,
		productTypes: data?.productTypes,
		proExpiredTypeKeys,
		canUseBulkEditor: config.canUseBulkEditor,
		albumTakeoverAvailable: config.albumTakeoverAvailable,
		rowActionHandlers,
		requestGalleryEdit,
		requestQuickEdit,
		onSaveAsPresetUpsell: presetsUpsell
			? () => selectSection('presets')
			: undefined,
		folderFiling,
	});
	const clearSelection = () => {
		setSelection([]);
		setSelectionNotice(null);
		setSelectAllChooserOptions(null);
	};

	const chooseEditorAndCreate = useCallback(
		(choice, start) => {
			completeCreateEditorChoice({
				choice,
				start,
				mode: editorChoiceMode,
				config,
				close: closeEditorChoice,
				// A new gallery is filed in the folder the table shows.
				folderView: shownFolderView,
			});
		},
		[editorChoiceMode, config, closeEditorChoice, shownFolderView]
	);

	const chooseEditorForOpen = useCallback(
		async (choice) => {
			const item = pendingEditItem;
			skipActiveViewTransition(
				typeof document !== 'undefined' ? document : undefined
			);
			closeEditorChoice();
			if (!item?.editUrl) {
				return;
			}

			if ('classic' === choice) {
				try {
					await classicEditorPreferenceMutation.mutateAsync(item);
				} catch {
					return;
				}
				navigateAdminHref(item.editUrl);
				return;
			}

			try {
				const result = await tryBetaGalleryMutation.mutateAsync(item);
				if (result?.editUrl) {
					navigateAdminHref(result.editUrl);
				}
			} catch {
				// Listing is already usable; the modal was closed first.
			}
		},
		[
			pendingEditItem,
			closeEditorChoice,
			classicEditorPreferenceMutation,
			tryBetaGalleryMutation,
		]
	);

	const handleEditorChoice = useCallback(
		(choice, start) => {
			if ('open' === editorChoiceMode) {
				void chooseEditorForOpen(choice);
				return;
			}
			chooseEditorAndCreate(choice, start);
		},
		[editorChoiceMode, chooseEditorForOpen, chooseEditorAndCreate]
	);

	return (
		<div className="modula-content-page" ref={listingRef} tabIndex={-1}>
			<AdminUiRoot className="modula-content-page__chrome">
				<ContentPageHeader
					actions={createActions}
					onNewGallery={openCreateEditorChoice}
					onNewAlbum={openCreateAlbumEditorChoice}
					onAlbumUpsell={() => selectSection('albums')}
					notificationsIcon={config.notificationsIconUrl}
				/>
				<ContentSectionTabs
					sections={sections}
					current={shownSection}
					onSelect={selectSection}
				/>
				{upsellSection ? (
					<ContentSectionUpsell
						section={upsellSection}
						imagesUrl={config.sectionImagesUrl}
						upgradeUrl={config.upgradeUrl}
					/>
				) : (
					<div
						className={[
							'modula-content-page__list',
							showFoldersHandle ? 'has-folders' : '',
						]
							.filter(Boolean)
							.join(' ')}
					>
						{showFoldersHandle ? (
							<ListingFoldersHandle
								open={showFoldersSidebar}
								sidebarId={FOLDERS_SIDEBAR_ID}
								onToggle={toggleFolders}
							/>
						) : null}
						{showFoldersSidebar ? (
							<div
								id={FOLDERS_SIDEBAR_ID}
								className="modula-content-page__folders"
							>
								<FolderOrganizer
									ref={organizerRef}
									scope={config.galleryFolders.scope}
									view={sidebarFolderView}
									onViewChange={chooseFolder}
									canManage={config.galleryFolders.canManage}
									draggedIds={draggedIds}
									onMove={reportFolderMove}
									entryDrag={
										itemDrag && null !== shownGalleryId
											? galleryItemsEntryDrag(
													shownGalleryId
												)
											: null
									}
									onEntriesDrop={dropGalleryItems}
									// A deleted folder's galleries are now Unfiled and the heading's path may have changed.
									onFoldersChange={refetchListing}
									hostSections={
										config.galleryFolders.hostSections
									}
									userId={config.galleryFolders.userId}
									allRow={getSidebarAllRow(
										shownSection,
										data?.sectionCounts
									)}
									label={__(
										'Gallery folders and albums',
										'modula-best-grid-gallery'
									)}
								/>
							</div>
						) : null}
						<div className="modula-content-page__list-main">
							{proExpiredCount > 0 ? (
								<LicenseExpiredBanner
									variant="page"
									licenseState={config.licenseState}
									count={proExpiredCount}
									renewHref={licenseRenewHref(
										config.upgradeUrl
									)}
									className="modula-content-page__license-banner"
								/>
							) : null}
							{selectionNotice ? (
								<Notice
									className="modula-content-page__notice"
									onDismiss={() => setSelectionNotice(null)}
								>
									{selectionNotice}
								</Notice>
							) : null}

							{refreshFailure ? (
								<Notice
									className="modula-content-page__notice"
									role="alert"
								>
									<span>
										{__(
											'Changes saved, but the listing could not be refreshed. Refresh the listing to see the saved values.',
											'modula-best-grid-gallery'
										)}
									</span>
									<Button
										variant="secondary"
										disabled={refreshBusy}
										onClick={() =>
											refreshSavedListing(
												refreshFailure.item,
												refreshFailure.saved
											)
										}
									>
										{__(
											'Refresh listing',
											'modula-best-grid-gallery'
										)}
									</Button>
								</Notice>
							) : null}
							{isError && !refreshFailure ? (
								<p
									className="modula-content-page__error"
									role="alert"
								>
									{error?.message ||
										__(
											'Could not load galleries.',
											'modula-best-grid-gallery'
										)}
								</p>
							) : null}

							<ListingLastMoves
								moves={shownLastMoves(lastMoves, lastMovesNow)}
								onUndo={undoLastMove}
								busy={isItemChangePending}
							/>

							{folderHeading ? (
								<ListingFolderHeading
									heading={folderHeading}
									onChoose={chooseFolder}
								/>
							) : null}

							{null !== shownGalleryId ? (
								<ListingGalleryPane
									key={shownGalleryId}
									galleryId={shownGalleryId}
									onChooseFolder={chooseFolder}
									onEdit={requestGalleryEdit}
									onMissing={leaveMissingGallery}
									selection={itemSelectionIn(
										itemSelection,
										shownGalleryId
									)}
									moving={isItemChangePending}
									onSelectionChange={(items) =>
										setItemSelection({
											galleryId: shownGalleryId,
											items,
										})
									}
									onMoveItems={(target, items, noun) =>
										moveGalleryItems(
											shownGalleryId,
											target,
											items,
											noun
										)
									}
									onRemoveItems={(
										items,
										noun,
										galleryTitle
									) =>
										removeGalleryItems(
											shownGalleryId,
											items,
											noun,
											galleryTitle
										)
									}
									onItemsDragStart={(items, noun) =>
										setItemDrag({ items, noun })
									}
									onItemsDragEnd={() => setItemDrag(null)}
								/>
							) : null}

							{isNoContentShown ? (
								<div className="modula-content-page__empty">
									<p>
										{config.hasAlbums
											? __(
													'No galleries or albums yet.',
													'modula-best-grid-gallery'
												)
											: __(
													'No galleries yet.',
													'modula-best-grid-gallery'
												)}
									</p>
									<div className="modula-content-page__empty-actions">
										{config.postNewUrl ? (
											<Button
												variant="primary"
												onClick={openCreateEditorChoice}
											>
												{__(
													'New gallery',
													'modula-best-grid-gallery'
												)}
											</Button>
										) : null}
										{config.canCreateAlbum &&
										config.newAlbumUrl ? (
											<Button
												variant="secondary"
												onClick={
													openCreateAlbumEditorChoice
												}
											>
												{__(
													'New album',
													'modula-best-grid-gallery'
												)}
											</Button>
										) : null}
									</div>
								</div>
							) : null}
							{isTableShown ? (
								<>
									<ListingToolbar
										view={view}
										onChangeView={handleChangeView}
										segmentCounts={
											data?.segmentCounts || null
										}
										statusCounts={statusCounts}
										selection={selection}
										pageRows={rows}
										canUseApplyPreset={
											config.canUseApplyPreset
										}
										onApplyPreset={
											config.canUseApplyPreset
												? rowActionHandlers.applyListingPreset
												: undefined
										}
										onConvertToNewEditor={
											rowActionHandlers.convertListingGalleries
										}
										trashListingRows={
											rowActionHandlers.trashListingRows
										}
										restoreListingRows={
											rowActionHandlers.restoreListingRows
										}
										deleteListingRows={
											rowActionHandlers.deleteListingRows
										}
										onSelectionCleared={clearSelection}
										folderFiling={folderFiling}
									/>
									{activeSearch ? (
										<ListingSearchSummary
											view={view}
											total={pagination.total}
											onChangeView={handleChangeView}
										/>
									) : null}
									<div className="modula-content-page__table">
										<Table
											label={__(
												'Content',
												'modula-best-grid-gallery'
											)}
											columns={tableColumns}
											rows={rows}
											getRowId={(item) =>
												listingSelectionItemId(item) ||
												''
											}
											selection={{
												selectedIds: selection,
												onChange: handleChangeSelection,
												selectAllLabel: __(
													'Select all',
													'modula-best-grid-gallery'
												),
												rowLabel: (item) =>
													sprintf(
														/* translators: %s: gallery or album title. */
														__(
															'Select %s',
															'modula-best-grid-gallery'
														),
														decodeListingTitle(
															item.title
														)
													),
												isSelectable:
													isListingRowSelectable,
											}}
											drag={rowDrag}
											expandedRowId={listingQuickEditItemKey(
												quickEditItem
											)}
											renderExpansion={() => (
												<ListingQuickEditPanel
													key={listingQuickEditItemKey(
														quickEditItem
													)}
													item={quickEditItem}
													onCancel={cancelQuickEdit}
													onSave={(document) =>
														saveQuickEdit(
															quickEditItem,
															document
														)
													}
												/>
											)}
											onExpansionClose={cancelQuickEdit}
											loading={!viewReady || isLoading}
											emptyMessage={getListingEmptyMessage(
												{
													segment:
														getListingSegment(view),
													search: activeSearch,
													noun: rowNoun(2),
													folderEmptyText,
													place: getFolderPlace(
														shownFolderView
													),
													columnFiltered:
														hasListingColumnFilters(
															view
														),
												}
											)}
										/>
									</div>
									<Pagination
										total={pagination.total}
										page={view.page}
										perPage={view.perPage}
										noun={rowNoun}
										onPageChange={(page) =>
											handleChangeView({
												...viewRef.current,
												page,
											})
										}
										onPerPageChange={(perPage) =>
											handleChangeView({
												...viewRef.current,
												perPage,
											})
										}
									/>
								</>
							) : null}
						</div>
					</div>
				)}
				<ListingSelectAllChooserDialog
					options={selectAllChooserOptions}
					onChoose={chooseSelectAll}
					onCancel={cancelSelectAllChooser}
				/>
				<Toast
					message={toast.message}
					tone={toast.tone}
					action={toast.action}
					onDismiss={() => showToast('')}
				/>
			</AdminUiRoot>
			<EditorChoiceModal
				isOpen={editorChoiceMode !== null}
				mode={editorChoiceMode ?? 'create'}
				heroUrl={config.editorChoiceHeroUrl}
				presetOptions={
					'create' === editorChoiceMode ? createPresetOptions : null
				}
				settingsUrl={config.settingsUrl}
				onClose={dismissEditorChoice}
				onChoose={handleEditorChoice}
			/>
		</div>
	);
}

/**
 * The canvas Sort popover's sort mode and the Reorder dialog. Both change the
 * preview store only: the catalog order and the working sort mode are
 * unsaved changes of the gallery's items until the editor save (ADR 0059).
 * Custom order is Lite's; the automatic modes are the `sortMode` editor
 * slot's entries (Pro's, paid-code-to-pro 61).
 */
import {
	asGalleryItemList,
	commitPreviewCatalog,
	normalizeGalleryItemLookupString,
} from 'gallery-shared/preview';
import {
	useCallback,
	useMemo,
	useState,
	useSyncExternalStore,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { useReorderDraft, useTakeoverToast } from 'editor-shell';
import { useGalleryItemEditSidebar } from '../context/GalleryItemEditSidebarContext';
import { MANUAL_SORT_MODE } from '../utils/gallerySortingApply';
import { getSortingMenuDefinition } from '../utils/gallerySortingMenuDefinition';
import { useEditorSlot } from './useEditorSlot';
import {
	isContentBlockGalleryItemRow,
	reanchorEmbeddedRowsInMergedList,
} from '../utils/embeddedGalleryItems';
import { buildGalleryReorderRows } from '../components/gallery-reorder/buildGalleryReorderRows';
import {
	getGalleryPreviewReduxStore,
	subscribeGalleryPreviewReduxStore,
} from '../utils/previewReduxStoreRef';
import {
	reorderCoreItemsByAttachmentIds,
	stripStaleModulaRowIndex,
} from '../utils/previewItemsCommit';
import {
	readPreviewSortingMode,
	setPreviewSortingMode,
} from '../utils/previewSortingMode';

/**
 * Commit a new catalog order and sort mode to the preview store.
 *
 * `modulaRowIndex` is a row's position in the stored `modula-images` at
 * bootstrap. After a reorder it no longer matches the canvas; the writes that
 * still go by row index store the unsaved items first, so the display order
 * is the stored order they target.
 *
 * @param {import('@reduxjs/toolkit').Store} store       Preview store.
 * @param {Object[]}                         rows        Catalog rows in the new order.
 * @param {string}                           sortingMode Sort mode.
 */
function commitPreviewOrder(store, rows, sortingMode) {
	commitPreviewCatalog(
		store,
		stripStaleModulaRowIndex(reanchorEmbeddedRowsInMergedList(rows))
	);
	setPreviewSortingMode(store, sortingMode);
}

/** @return {string} The working sort mode, re-read on every store change. */
function usePreviewSortingMode() {
	const store = useSyncExternalStore(
		subscribeGalleryPreviewReduxStore,
		getGalleryPreviewReduxStore
	);
	const subscribe = useCallback(
		(onChange) => (store ? store.subscribe(onChange) : () => {}),
		[store]
	);
	return useSyncExternalStore(subscribe, () => readPreviewSortingMode(store));
}

/**
 * The automatic modes' `order` functions, by mode, from the `sortMode` slot.
 *
 * @return {Map<string, (ctx: { items: Object[] }) => Promise<number[]>>} Mode → order.
 */
function useAutomaticSortModes() {
	const entries = useEditorSlot('sortMode');
	return useMemo(
		() => new Map(entries.map((entry) => [entry.id, entry.order])),
		[entries]
	);
}

/**
 * The gallery's sort mode (the canvas toolbar's Sort popover).
 * `onManualSorting` runs once "Drag and drop reorder" is chosen; it opens the
 * Reorder view.
 *
 * A stored mode no entry supplies (Pro is away) shows as Custom order. The
 * store keeps it, so a save that does not reorder keeps it too; Save order in
 * the Reorder view stores Custom order.
 *
 * @param {{ galleryId: number, onManualSorting: () => void }} args
 * @return {{
 *   currentMode: string,
 *   sortRows: { id: string, label: string, toolbarLabel: string }[],
 *   hasAutomaticModes: boolean,
 *   handleSortOptionClick: (rowId: string) => void,
 * }} The shown mode, the modes on offer (Custom order and the registered ones, in Lite's order), whether any automatic mode is registered, and the choice handler.
 */
export function useGallerySortMode({ galleryId, onManualSorting }) {
	const storedMode = usePreviewSortingMode();
	const toast = useTakeoverToast();
	const orderByMode = useAutomaticSortModes();
	const currentMode = orderByMode.has(storedMode)
		? storedMode
		: MANUAL_SORT_MODE;

	const sortRows = useMemo(
		() =>
			getSortingMenuDefinition().filter(
				(row) => row.id === MANUAL_SORT_MODE || orderByMode.has(row.id)
			),
		[orderByMode]
	);

	/**
	 * Sort the canvas for `mode`: its entry answers the order, which is
	 * committed here with the mode.
	 */
	const applySortMode = useCallback(
		async (mode) => {
			const store = getGalleryPreviewReduxStore();
			if (!store) {
				return;
			}
			if (mode === MANUAL_SORT_MODE) {
				// Already shown as Custom order: a stored mode Pro does not supply stays stored.
				if (currentMode !== MANUAL_SORT_MODE) {
					setPreviewSortingMode(store, mode);
				}
				return;
			}
			const catalog = asGalleryItemList(store.getState().items.items);
			const order = await orderByMode.get(mode)({ items: catalog });
			// The catalog may have changed while the dates and titles loaded.
			const latest = asGalleryItemList(store.getState().items.items);
			commitPreviewOrder(
				store,
				reorderCoreItemsByAttachmentIds(latest, order),
				mode
			);
		},
		[currentMode, orderByMode]
	);

	const handleSortOptionClick = useCallback(
		(rowId) => {
			const offered =
				rowId === MANUAL_SORT_MODE || orderByMode.has(rowId);
			if (!galleryId || !offered) {
				return;
			}
			const applied = applySortMode(rowId);
			const done =
				rowId === MANUAL_SORT_MODE
					? applied.then(onManualSorting)
					: applied;
			// The mode is unchanged and the canvas keeps its order: say why.
			done.catch((error) => {
				toast?.show({
					message: sprintf(
						/* translators: %s: the error message. */
						__(
							'Could not sort the images: %s',
							'modula-best-grid-gallery'
						),
						error?.message ||
							__('Unknown error', 'modula-best-grid-gallery')
					),
					tone: 'error',
				});
			});
		},
		[applySortMode, galleryId, onManualSorting, orderByMode, toast]
	);

	return {
		currentMode,
		sortRows,
		hasAutomaticModes: orderByMode.size > 0,
		handleSortOptionClick,
	};
}

/**
 * The Reorder dialog: the draft order (drag or arrows) over the canvas's
 * current catalog. `onClose` closes the dialog; the draft goes with it.
 *
 * @param {{ onClose: () => void }} args
 */
export function useGalleryReorderController({ onClose }) {
	const itemEditSidebar = useGalleryItemEditSidebar();

	// Read when the dialog opens: the canvas cannot change behind the modal.
	const [rows] = useState(() => {
		const store = getGalleryPreviewReduxStore();
		const items = store
			? asGalleryItemList(store.getState().items.items)
			: [];
		return buildGalleryReorderRows({ items });
	});

	const { orderedRows, onDragEnd, moveOrderKey } = useReorderDraft(rows);

	const applyManualOrder = useCallback(() => {
		const store = getGalleryPreviewReduxStore();
		const ordered = orderedRows
			.map((r) => (r.rawRow ? { ...r.rawRow } : null))
			.filter(Boolean);
		if (!store || !ordered.length) {
			return;
		}
		commitPreviewOrder(store, ordered, MANUAL_SORT_MODE);
	}, [orderedRows]);

	const openContentBlockEdit = useCallback(
		(rawRow) => {
			if (!rawRow || !isContentBlockGalleryItemRow(rawRow)) {
				return;
			}
			const eidNorm = normalizeGalleryItemLookupString(
				rawRow.embeddedId || rawRow.id
			);
			if (!eidNorm) {
				return;
			}
			const store = getGalleryPreviewReduxStore();
			const items = store?.getState?.().items?.items;
			if (!Array.isArray(items)) {
				return;
			}
			const storeIndex = items.findIndex(
				(r) =>
					normalizeGalleryItemLookupString(r.embeddedId || r.id) ===
					eidNorm
			);
			if (storeIndex < 0) {
				return;
			}
			onClose();
			itemEditSidebar?.open?.(storeIndex);
		},
		[onClose, itemEditSidebar]
	);

	return {
		orderedRows,
		openContentBlockEdit,
		onDragEnd,
		moveOrderKey,
		applyManualOrder,
	};
}

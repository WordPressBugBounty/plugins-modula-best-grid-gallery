/**
 * The gallery's items as a part of the editor save session (ADR 0059): the
 * preview store is the working catalog. Custom grid moves, resizes, locks,
 * page moves, repacks, reorders, the sort mode, content block edits and the
 * Image panel's item metadata change it at once and stay unsaved changes until
 * the editor save, which stores the catalog through `save-merged-items` (with
 * each attachment's title, alt and caption) and the sort mode through
 * `set-gallery-sorting`. Nothing here touches the store on a save, so a save
 * never re-lays the canvas or cancels a gesture.
 */
import {
	asGalleryItemList,
	commitPreviewCatalog,
} from 'gallery-shared/preview';
import { useCallback, useEffect, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import {
	useEditorSaveHeaders,
	useEditorSavePart,
	useEditorSavedStateSync,
	useTakeoverSaveStatus,
} from 'editor-shell';
import {
	gallerySetSortingMode,
	saveMergedGalleryItems,
} from '../../api/galleryUploadApi';
import { GALLERY_SAVE_PARTS } from '../../constants/gallerySaveParts';
import { GALLERY_SAVE_OWNERS } from '../../constants/gallerySaveOwners';
import {
	createGalleryItemsSaveBaseline,
	galleryItemsSnapshot,
	saveGalleryItemsChanges,
} from '../../utils/galleryItemsSaveBaseline';
import {
	readPreviewSortingMode,
	setPreviewSortingMode,
} from '../../utils/previewSortingMode';
import {
	buildItemRestoreChange,
	readItemsRecoverySnapshot,
} from '../../utils/galleryItemsRecovery';
import { getBoundGallerySummaryFromEditor } from '../../utils/boundGalleryChromePolicy';
import { useModulaSettingsEditorConfig } from '../useModulaSettingsEditorConfig';

/**
 * @param {{
 *   galleryId: number,
 *   store: import('@reduxjs/toolkit').Store,
 *   commitItemsStep: (args: { label: string, change: unknown }) => number,
 * }} args
 * @return {{
 *   hasUnsavedChanges: () => boolean,
 *   adoptStoredItems: () => void,
 *   commitDerivedItems: (catalog: Object[]) => void,
 * }} Hydration and normalization hooks for the preview store.
 */
export function useGalleryItemsSavePart({ galleryId, store, commitItemsStep }) {
	const { runPersistTask } = useTakeoverSaveStatus();
	const syncSavedState = useEditorSavedStateSync();
	const saveHeaders = useEditorSaveHeaders();
	const isBound =
		getBoundGallerySummaryFromEditor(useModulaSettingsEditorConfig()) !==
		null;
	const baselineRef = useRef(null);
	const snapshotCacheRef = useRef({
		rows: null,
		sortingMode: '',
		value: null,
	});

	/** The store's catalog and sort mode, re-serialized only when they change. */
	const readSnapshot = useCallback(() => {
		const state = store.getState();
		const rows = state?.items?.items ?? [];
		const sortingMode = readPreviewSortingMode(store);
		const cache = snapshotCacheRef.current;
		if (cache.rows !== rows || cache.sortingMode !== sortingMode) {
			snapshotCacheRef.current = {
				rows,
				sortingMode,
				value: galleryItemsSnapshot(
					asGalleryItemList(rows),
					sortingMode
				),
			};
		}
		return snapshotCacheRef.current.value;
	}, [store]);

	// The store opens with the stored catalog: that is the first baseline.
	if (baselineRef.current === null) {
		baselineRef.current = createGalleryItemsSaveBaseline();
		baselineRef.current.adopt(readSnapshot());
	}

	const hasUnsavedChanges = useCallback(
		() => baselineRef.current.hasUnsavedChanges(readSnapshot()),
		[readSnapshot]
	);

	/**
	 * Store what is unsaved now; an edit made during the request stays
	 * unsaved. Each write sends the saved-state marker it is based on (the
	 * server refuses it when the gallery changed elsewhere) and reports the
	 * one it returned, so the next write and the recovery copy are based on
	 * what it stored.
	 */
	const saveUnsavedItems = useCallback(async () => {
		try {
			await saveGalleryItemsChanges({
				snapshot: readSnapshot(),
				baseline: baselineRef.current,
				writeItems: async (items, knownItemIds) =>
					syncSavedState(
						await saveMergedGalleryItems(galleryId, items, {
							headers: saveHeaders(),
							// Only a bound gallery hides files a save leaves out.
							...(isBound ? { knownItemIds } : {}),
						})
					),
				writeSortingMode: async (mode) =>
					syncSavedState(
						await gallerySetSortingMode(galleryId, mode, {
							headers: saveHeaders(),
						})
					),
			});
		} finally {
			// A row shown again during the request stays known after the save forgot it.
			baselineRef.current.noteShown(readSnapshot());
		}
	}, [galleryId, isBound, readSnapshot, saveHeaders, syncSavedState]);

	// Through the queue: the top bar's save state follows the write.
	const save = useCallback(
		() =>
			runPersistTask(saveUnsavedItems, GALLERY_SAVE_OWNERS.previewItems),
		[runPersistTask, saveUnsavedItems]
	);

	/**
	 * The recovery copy keeps the catalog as shown, so rows never stored come
	 * back too, and the item ids this editor knew.
	 */
	const getRecoverySnapshot = useCallback(
		() => ({
			catalog: asGalleryItemList(store.getState().items.items),
			sortingMode: readPreviewSortingMode(store),
			knownItemIds: baselineRef.current.knownItemIds(),
		}),
		[store]
	);

	/**
	 * Restore: the copied catalog as one history step, then its sort mode.
	 * The ids the copying editor knew replace this one's, so a file that
	 * reached a bound gallery's folder since then is not hidden by the save.
	 */
	const restoreRecoverySnapshot = useCallback(
		(snapshot) => {
			const restored = readItemsRecoverySnapshot(snapshot);
			if (!restored) {
				return;
			}
			const before = asGalleryItemList(store.getState().items.items);
			baselineRef.current.replaceKnown(restored.knownItemIds);
			commitPreviewCatalog(store, restored.catalog);
			setPreviewSortingMode(store, restored.sortingMode);
			commitItemsStep({
				label: __(
					'Restore unsaved changes',
					'modula-best-grid-gallery'
				),
				change: buildItemRestoreChange(before, restored.catalog),
			});
		},
		[store, commitItemsStep]
	);

	const notifyChange = useEditorSavePart({
		key: GALLERY_SAVE_PARTS.items,
		hasUnsavedChanges,
		save,
		getRecoverySnapshot,
		restoreRecoverySnapshot,
	});

	const adoptStoredItems = useCallback(() => {
		baselineRef.current.adopt(readSnapshot());
		notifyChange();
	}, [readSnapshot, notifyChange]);

	/**
	 * Commit a catalog change derived from the stored one (not an author's
	 * edit, e.g. Freeform occurrence ids): opening a gallery never leaves
	 * unsaved changes. With unsaved changes already, it joins them.
	 */
	const commitDerivedItems = useCallback(
		(catalog) => {
			const hadUnsavedChanges = hasUnsavedChanges();
			commitPreviewCatalog(store, catalog);
			if (!hadUnsavedChanges) {
				adoptStoredItems();
			}
		},
		[store, hasUnsavedChanges, adoptStoredItems]
	);

	// Every catalog or sort mode change may add or remove unsaved changes.
	useEffect(() => {
		let rows = store.getState()?.items?.items;
		let sortingMode = readPreviewSortingMode(store);
		return store.subscribe(() => {
			const nextRows = store.getState()?.items?.items;
			const nextSortingMode = readPreviewSortingMode(store);
			if (nextRows === rows && nextSortingMode === sortingMode) {
				return;
			}
			rows = nextRows;
			sortingMode = nextSortingMode;
			baselineRef.current.noteShown(readSnapshot());
			notifyChange();
		});
	}, [store, readSnapshot, notifyChange]);

	return { hasUnsavedChanges, adoptStoredItems, commitDerivedItems };
}

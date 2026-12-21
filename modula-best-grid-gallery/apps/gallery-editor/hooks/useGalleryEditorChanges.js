/**
 * The extension point through which a Pro flow brings its result into the
 * gallery editor as unsaved changes (ADR 0059, explicit-save ticket 12):
 * built rows and attachments join the catalog, settings join the form. Each is
 * one history step; nothing is sent until the editor Save. Exposed to Pro
 * bundles as `window.modula.settingsEditorHost.useGalleryEditorChanges`.
 *
 * Call it inside the gallery editor (it reads the settings form bundle).
 *
 * @package
 */

import { useCallback, useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useTakeoverToast } from 'editor-shell';
import { useGallerySettingsFormBundle } from '../form/GallerySettingsFormContext';
import { applyGroupedSettingsAsUnsavedChange } from '../form/applyGroupedSettingsAsUnsavedChange';
import { presetSettingsForCanvas } from '../logic/presetCanvasSettings';
import { listEditorSlot } from '../platform/editorSlotsRegistry';
import { addAttachmentsToGallery } from '../utils/addAttachmentsToGallery';
import {
	addBuiltItemsToPreviewCatalog,
	unavailableFilesMessage,
	workingTileLayout,
} from '../utils/galleryItemRowsCommit';
import { getGalleryPreviewReduxStore } from '../utils/previewReduxStoreRef';
import { isGallerySortMode } from '../utils/gallerySortingApply';
import { setPreviewSortingMode } from '../utils/previewSortingMode';
import { resolveGalleryAdminPostId } from '../utils/resolveGalleryAdminPostId';
import { useModulaSettingsEditorConfig } from './useModulaSettingsEditorConfig';

/**
 * @typedef {{ label?: string, position?: 'start'|'end' }} GalleryItemsChangeOptions
 *
 * @typedef {{
 *   addItems: (items: Object[], options?: GalleryItemsChangeOptions) => number,
 *   addAttachments: (attachmentIds: number[], options?: GalleryItemsChangeOptions & { newFiles?: boolean }) => Promise<number>,
 *   applySettings: (settings: Record<string, Record<string, unknown>>, options: { label: string, sorting?: string, layoutSlots?: Object[] }) => number,
 * }} GalleryEditorChanges
 * - `addItems`: rows built in the browser (video rows), as stored rows; returns how many were added.
 * - `addAttachments`: Media Library attachments; the server builds their rows
 *   (`item-rows`, writes nothing); rejects when that read fails, changing nothing.
 *   Attachments the gallery cannot show (no file URL) are left out, and the
 *   editor tells the user how many ("2 files could not be added: unavailable.").
 *   On a bound gallery the attachments are added to its bind target at once
 *   (a write), and those that arrived join the canvas at the end; the user is
 *   asked first when files would be moved, unless `newFiles` says the caller
 *   created them for this add (an import). Rejects when none could be added.
 * - `applySettings`: grouped settings onto the form; fields left out keep their values.
 *   A valid `sorting` also becomes the working sort mode (not an undo step, as
 *   choosing a mode is not). The `presetSettings` of the preset's type's
 *   `canvasLayout` entry maps its layout (`layoutSlots`) onto the working
 *   catalog, not the server's stored one (Pro's Freeform; ADR 0062 part 5).
 * Items go to `position`, else the form's "New images go to" value.
 */

/**
 * @return {GalleryEditorChanges} Change functions bound to the open gallery.
 */
export function useGalleryEditorChanges() {
	const { form, undoRedo } = useGallerySettingsFormBundle();
	const config = useModulaSettingsEditorConfig();
	const toast = useTakeoverToast();
	const galleryId = useMemo(
		() => resolveGalleryAdminPostId(config),
		[config]
	);

	const readTarget = useCallback(
		(options) => {
			const store = getGalleryPreviewReduxStore();
			if (!store) {
				throw new Error(
					__(
						'The gallery preview is not ready.',
						'modula-best-grid-gallery'
					)
				);
			}
			const working = form.state.values?.general?.uploadPosition;
			const position = options?.position ?? working;
			return { store, position: position === 'start' ? 'start' : 'end' };
		},
		[form]
	);

	const addItems = useCallback(
		(items, options = {}) => {
			const { store, position } = readTarget(options);
			return addBuiltItemsToPreviewCatalog({
				store,
				items: Array.isArray(items) ? items : [],
				position,
				label:
					options.label ||
					__('Add items', 'modula-best-grid-gallery'),
				commitItemsStep: undoRedo.commitItemsStep,
			});
		},
		[readTarget, undoRedo]
	);

	const addAttachments = useCallback(
		async (attachmentIds, options = {}) => {
			const { store, position } = readTarget(options);
			if (!Array.isArray(attachmentIds) || attachmentIds.length === 0) {
				return 0;
			}
			return addAttachmentsToGallery({
				editor: config,
				store,
				galleryId,
				attachmentIds,
				position,
				layout: workingTileLayout(form.state.values),
				commitItemsStep: undoRedo.commitItemsStep,
				onUnavailable: (count) =>
					toast?.show({
						message: unavailableFilesMessage(count),
						tone: 'error',
					}),
				newFiles: options.newFiles === true,
				notify: (notice) => toast?.show(notice),
			});
		},
		[config, form, galleryId, readTarget, toast, undoRedo]
	);

	const applySettings = useCallback(
		(settings, { label, sorting, layoutSlots }) => {
			const store = getGalleryPreviewReduxStore();
			const changed = applyGroupedSettingsAsUnsavedChange({
				form,
				undoRedo,
				settings: presetSettingsForCanvas(
					listEditorSlot('canvasLayout'),
					settings,
					layoutSlots,
					store?.getState().items.items ?? []
				),
				label,
			});
			// The mode only, as the stored Apply wrote it: the order is not re-sorted.
			if (store && isGallerySortMode(sorting)) {
				setPreviewSortingMode(store, sorting);
			}
			return changed;
		},
		[form, undoRedo]
	);

	return useMemo(
		() => ({ addItems, addAttachments, applySettings }),
		[addItems, addAttachments, applySettings]
	);
}

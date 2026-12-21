/**
 * Image panel metadata edits (title, alt, caption, link, filters, hover,
 * CSS class, video and EXIF fields) go into the preview store as they are
 * made, so the canvas shows them at once. They are unsaved changes of the
 * gallery's items until the editor save stores the catalog, which also writes
 * the attachment's title, alt and caption (ADR 0059). Nothing is sent here.
 *
 * Uses the preview Redux store ref: the panel mounts outside the preview
 * `<Provider>`.
 */
import {
	asGalleryItemList,
	commitPreviewCatalog,
	storeIndexToCoreIndex,
} from 'gallery-shared/preview';
import { useCallback, useEffect, useRef } from '@wordpress/element';
import { useGallerySettingsFormBundle } from '../form/GallerySettingsFormContext';
import { resolveProGateLock } from '../logic/proGateLock';
import { useModulaSettingsEditorConfig } from './useModulaSettingsEditorConfig';
import { collectImageMetadataEditValues } from '../utils/galleryItemEditDirtyState';
import { applyImageMetadataEditToCatalog } from '../utils/galleryItemMetadataEdit';
import { getGalleryPreviewReduxStore } from '../utils/previewReduxStoreRef';
import { imageEditSectionFieldKeys } from '../utils/imageEditSectionFields';

/**
 * @param {{
 *   storeIndex: number,
 *   attachmentId: number,
 *   form: import('@tanstack/react-form').ReactFormExtendedApi<any>,
 *   item?: Object,
 *   onStorage?: boolean,
 *   enabled?: boolean,
 * }} args `item`, `onStorage`: the image and whether its file is on storage, for the Pro sections' `isShown`.
 * @return {{
 *   flush: () => Promise<void>,
 *   videoGate: { allowed: boolean },
 * }} `flush` applies what the store does not have yet (the caption editor's live text).
 */
export function useGalleryItemMetadataEdits({
	storeIndex,
	attachmentId,
	form,
	item,
	onStorage = false,
	enabled = true,
}) {
	const { form: gallerySettingsForm } = useGallerySettingsFormBundle();
	const editor = useModulaSettingsEditorConfig();

	const videoGate = resolveProGateLock(
		{ kind: 'requiresExtension', extensionSlug: 'modula-video' },
		editor
	);

	const argsRef = useRef(null);
	argsRef.current = {
		storeIndex,
		attachmentId,
		form,
		enabled,
		groups: {
			video: videoGate.allowed,
			// The fields of the Pro sections shown for this image
			// (`imageEditSection`), such as EXIF's and the filters.
			sectionFields: imageEditSectionFieldKeys({
				item,
				attachmentId,
				form,
				settings: gallerySettingsForm.state.values,
				onStorage,
			}),
		},
	};

	const applyEdits = useCallback(() => {
		const args = argsRef.current;
		const store = getGalleryPreviewReduxStore();
		// Only the author's edits count: opening the panel and the Media
		// Library hydration reset the form and must not leave unsaved changes.
		if (!args.enabled || !store || !args.form.state.isDirty) {
			return;
		}
		const items = store.getState().items.items;
		const coreIndex = storeIndexToCoreIndex(items, args.storeIndex);
		if (coreIndex < 0) {
			return;
		}
		const catalog = asGalleryItemList(items);
		const next = applyImageMetadataEditToCatalog(
			catalog,
			coreIndex,
			collectImageMetadataEditValues(
				args.form,
				args.storeIndex,
				args.attachmentId
			),
			args.groups
		);
		if (next === catalog) {
			return;
		}
		commitPreviewCatalog(store, next);
	}, []);

	useEffect(() => {
		if (!enabled) {
			return undefined;
		}
		return form.store.subscribe(applyEdits);
	}, [enabled, form.store, applyEdits]);

	const flush = useCallback(() => {
		applyEdits();
		return Promise.resolve();
	}, [applyEdits]);

	return { flush, videoGate };
}

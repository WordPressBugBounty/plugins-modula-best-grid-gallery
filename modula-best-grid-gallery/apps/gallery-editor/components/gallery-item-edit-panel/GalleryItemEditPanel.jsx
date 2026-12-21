/**
 * Image edit panel (canvas "Edit image"): replaces the settings panel in its
 * column. The header pages through the gallery; the cards hold the file, the
 * text, the link, the cards Pro adds (the filters) and the hover effect, and
 * "More settings" holds Video, the sections Pro adds (EXIF, Watermark) and
 * Advanced. Edits change the item in the preview at once; the editor save
 * stores them (ADR 0059).
 */
import { useCallback, useEffect, useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { ItemEditPanelHeader } from 'editor-shell';
import { useModulaSettingsEditorConfig } from '../../hooks/useModulaSettingsEditorConfig';
import { usePreviewReduxStoreItems } from '../../hooks/usePreviewReduxStoreItems';
import { useImageMetadataForm } from '../../form/useImageMetadataForm';
import { useGalleryItemMetadataEdits } from '../../hooks/useGalleryItemMetadataEdits';
import { useGallerySettingsFormBundle } from '../../form/GallerySettingsFormContext';
import { useGalleryItemEditSidebar } from '../../context/GalleryItemEditSidebarContext';
import { useGalleryPreviewAdminActionsOptional } from '../../hooks/useGalleryPreviewAdminActionsOptional';
import { buildImageMetadataPreviewChips } from '../../utils/imageMetadataPreviewMeta';
import { resolveGalleryAdminPostId } from '../../utils/resolveGalleryAdminPostId';
import CanvasItemPanelControls from './CanvasItemPanelControls';
import ImageEditFileCard from './ImageEditFileCard';
import ImageEditHoverCard from './ImageEditHoverCard';
import ImageEditLinkCard from './ImageEditLinkCard';
import ImageEditMainSections from './ImageEditMainSections';
import ImageEditMoreSettings from './ImageEditMoreSettings';
import ImageEditTextCard from './ImageEditTextCard';
import { removeAfterFlush, useItemEditPager } from './useItemEditPager';

/**
 * @param {Object|null} item  Redux gallery row.
 * @param {Object|null} media WP media attachment.
 * @return {string} The thumbnail shown in the file card.
 */
function resolveThumbSrc(item, media) {
	return (
		item?.thumbnail ||
		item?.src ||
		item?.url ||
		media?.media_details?.sizes?.thumbnail?.source_url ||
		media?.source_url ||
		''
	);
}

/**
 * @param {Object} props
 * @param {number} props.storeIndex
 */
export default function GalleryItemEditPanel({ storeIndex }) {
	const editor = useModulaSettingsEditorConfig();
	const galleryId = resolveGalleryAdminPostId(editor);
	const itemEdit = useGalleryItemEditSidebar();
	const close = itemEdit?.close;
	const back = itemEdit?.back;
	const adminActions = useGalleryPreviewAdminActionsOptional();
	const reduxItems = usePreviewReduxStoreItems(true);
	const { form: gallerySettingsForm } = useGallerySettingsFormBundle();
	const pager = useItemEditPager(
		reduxItems,
		storeIndex,
		__('Image', 'modula-best-grid-gallery')
	);

	const item = reduxItems[storeIndex] || null;
	const attachmentId = item?.id ? Number(item.id) : 0;

	const { form, mediaQuery } = useImageMetadataForm(
		Boolean(item),
		storeIndex,
		item,
		attachmentId
	);
	const media = mediaQuery.data;

	const { videoGate, flush } = useGalleryItemMetadataEdits({
		storeIndex,
		attachmentId,
		form,
		item,
		onStorage: item?.onStorage === true,
		enabled: Boolean(item && galleryId),
	});

	useEffect(() => {
		return () => {
			flush();
		};
		// Flush only on unmount / storeIndex change handled by remount key.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [storeIndex]);

	// Back to the settings; the tile stays selected.
	const onBack = useCallback(() => {
		flush();
		back?.();
	}, [back, flush]);

	const onRemove = useMemo(
		() => removeAfterFlush(flush, storeIndex, adminActions),
		[adminActions, flush, storeIndex]
	);

	const chips = useMemo(
		() => buildImageMetadataPreviewChips(item, media),
		[item, media]
	);

	if (!item) {
		return (
			<div className="modula-settings-panel modula-gallery-item-edit-panel">
				<ItemEditPanelHeader
					title={__('Image', 'modula-best-grid-gallery')}
					onBack={close}
				/>
				<p className="modula-gallery-item-edit-panel__gone">
					{__(
						'This tile is no longer in the gallery.',
						'modula-best-grid-gallery'
					)}
				</p>
			</div>
		);
	}

	const values = gallerySettingsForm.state.values;
	const galleryType = values?.general?.type || values?.type || '';

	return (
		<div className="modula-settings-panel modula-gallery-item-edit-panel">
			<ItemEditPanelHeader {...pager} onBack={onBack} />
			<div className="modula-settings-panel__scroll modula-gallery-item-edit-panel__scroll">
				<ImageEditFileCard
					storeIndex={storeIndex}
					item={item}
					reduxItems={reduxItems}
					galleryType={galleryType}
					thumbSrc={resolveThumbSrc(item, media)}
					fileName={
						chips.filename ||
						__('Image', 'modula-best-grid-gallery')
					}
					meta={[chips.dimensions, chips.fileSize]
						.filter(Boolean)
						.join(' · ')}
					onRemove={onRemove}
				/>
				<CanvasItemPanelControls storeIndex={storeIndex} />
				<ImageEditTextCard
					form={form}
					storeIndex={storeIndex}
					attachmentId={attachmentId}
				/>
				<ImageEditLinkCard form={form} />
				<ImageEditMainSections
					form={form}
					item={item}
					attachmentId={attachmentId}
					settings={values}
					onStorage={item.onStorage === true}
				/>
				<ImageEditHoverCard form={form} />
				<ImageEditMoreSettings
					form={form}
					item={item}
					attachmentId={attachmentId}
					showVideo={videoGate.allowed}
					settings={values}
					onStorage={item.onStorage === true}
				/>
			</div>
		</div>
	);
}

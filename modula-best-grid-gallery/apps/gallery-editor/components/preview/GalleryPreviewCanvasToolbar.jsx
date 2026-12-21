/**
 * Redesign canvas toolbar above the live preview:
 * Select multiple | Bulk edit | Sort · <mode> ⌄ ··· Add split (+ import host).
 * Select multiple and Bulk edit are Pro's selection mode (the `canvasSelection`
 * slot, paid-code-to-pro 62); without it they are PRO entries.
 * Sort opens its popover (GallerySortPopover). Custom grid and Freeform have no Sort.
 */
import { useEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { isManualLayoutGalleryType } from 'gallery-shared/layoutRules';
import { CanvasToolbar } from 'editor-shell';
import { useGallerySettingsFormBundle } from '../../form/GallerySettingsFormContext';
import { useInvalidateGalleryBootstrap } from '../../hooks/useInvalidateGalleryBootstrap';
import { ExtensionImportHostProvider } from '../../platform/ExtensionImportHostContext';
import { getModulaSettingsEditorConfig } from '../../config/modulaSettingsEditorConfig';
import PreviewAddNewSplit from './PreviewAddNewSplit';
import TakeoverPreviewImportModals from '../import-dialog/TakeoverPreviewImportModals';
import { useTakeoverPreviewImportFlows } from '../../hooks/useTakeoverPreviewImportFlows';
import { CanvasSelectionToolbarActions } from '../canvas-selection/CanvasSelectionSlot';
import GallerySortPopover from './GallerySortPopover';
import {
	getBoundGalleryAddPathAccess,
	getBoundGallerySummaryFromEditor,
	resolveBoundGalleryAddPolicy,
} from '../../utils/boundGalleryChromePolicy';

/**
 * @param {{
 *   galleryId?: number,
 *   galleryType?: string,
 * }} props
 */
export default function GalleryPreviewCanvasToolbar({
	galleryId = 0,
	galleryType = '',
}) {
	const { form } = useGallerySettingsFormBundle();
	const editor = getModulaSettingsEditorConfig();
	// On a manual layout the author places every tile; there is no order to sort.
	const canSort = !isManualLayoutGalleryType(galleryType);
	const [mediaLibraryError, setMediaLibraryError] = useState('');

	const invalidateBootstrap = useInvalidateGalleryBootstrap(galleryId);
	const { openFlow, openPreviewImport, closePreviewImport, zipSession } =
		useTakeoverPreviewImportFlows({ invalidateBootstrap });

	useEffect(() => {
		const onRequestOpen = (event) => {
			const reactFlow =
				event &&
				typeof event === 'object' &&
				event.detail &&
				typeof event.detail.reactFlow === 'string'
					? event.detail.reactFlow.trim()
					: '';
			if (!reactFlow) {
				return;
			}
			// This event skips the Add menu, so it asks the bound gallery's add policy itself.
			const access = getBoundGalleryAddPathAccess(
				resolveBoundGalleryAddPolicy(
					getBoundGallerySummaryFromEditor(
						getModulaSettingsEditorConfig()
					)
				),
				reactFlow
			);
			if (access && access.state !== 'enabled') {
				return;
			}
			openPreviewImport(
				/** @type {'folder' | 'zip' | 'content-galleries' | 'instagram' | 'video' | 'video-playlist'} */ (
					reactFlow
				)
			);
		};
		window.addEventListener(
			'modulaExtensionImportRequestOpen',
			onRequestOpen
		);
		return () =>
			window.removeEventListener(
				'modulaExtensionImportRequestOpen',
				onRequestOpen
			);
	}, [openPreviewImport]);

	return (
		<form.Subscribe
			selector={(s) =>
				s.values?.general?.uploadPosition === 'start' ? 'start' : 'end'
			}
		>
			{(uploadPosition) => (
				<ExtensionImportHostProvider
					value={{
						galleryId,
						uploadPosition,
						invalidateBootstrap,
						form,
						config: editor,
					}}
				>
					<CanvasToolbar
						errorNotice={mediaLibraryError}
						onDismissErrorNotice={() => setMediaLibraryError('')}
						actions={
							<>
								<CanvasSelectionToolbarActions
									galleryId={galleryId}
								/>
								{canSort ? (
									<GallerySortPopover galleryId={galleryId} />
								) : null}
							</>
						}
						addSplit={
							<PreviewAddNewSplit
								mainLabel={__(
									'Add',
									'modula-best-grid-gallery'
								)}
								galleryId={galleryId}
								galleryType={galleryType}
								uploadPosition={uploadPosition}
								onLibraryAdded={() => {
									setMediaLibraryError('');
									invalidateBootstrap();
								}}
								onLibraryError={setMediaLibraryError}
								onOpenPreviewImport={openPreviewImport}
							/>
						}
					>
						{/* Folder and ZIP import are free; each extension modal checks its own access. */}
						{editor.takeover && galleryId ? (
							<TakeoverPreviewImportModals
								galleryId={galleryId}
								editor={editor}
								openFlow={openFlow}
								onClose={closePreviewImport}
								zipSession={zipSession}
							/>
						) : null}
					</CanvasToolbar>
				</ExtensionImportHostProvider>
			)}
		</form.Subscribe>
	);
}

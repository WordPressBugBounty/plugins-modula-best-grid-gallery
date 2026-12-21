/**
 * Mounts takeover Add New import flows: folder, ZIP, and registry-driven extension modals.
 * Folder and ZIP import are Lite's own (free since paid-code-to-pro 07). An
 * older Pro that still registers its copy on `window.modula.proCore` finds no
 * registry there, so only these modals mount.
 */
import { lazy } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Spinner } from 'admin-ui';
import { AdminUiScope } from 'editor-shell';
import { useExtensionImportHost } from '../../platform/ExtensionImportHostContext';
import LazySettingsEditorBoundary from '../shell/LazySettingsEditorBoundary';
import TakeoverExtensionImportModals from './TakeoverExtensionImportModals';

// Code-split: loaded the first time the Add menu opens the flow.
const FolderImportModal = lazy(() => import('./FolderImportModal'));
const ZipImporter = lazy(() => import('./ZipImporter'));
const ZipImportModal = lazy(() => import('./ZipImportModal'));

function ImportModalFallback() {
	return (
		<div
			className="modula-import-dialog__spinner-wrap modula-import-dialog__lazy-fallback"
			role="status"
			aria-label={__('Loading…', 'modula-best-grid-gallery')}
			aria-live="polite"
		>
			<AdminUiScope>
				<Spinner />
			</AdminUiScope>
		</div>
	);
}

/**
 * @param {{
 *   galleryId: number,
 *   editor: Record<string, unknown> & { folderBrowseRoot?: string },
 *   openFlow: 'folder' | 'zip' | 'content-galleries' | 'instagram' | 'video' | 'video-playlist' | null,
 *   onClose: () => void,
 *   zipSession: ReturnType<import('../../hooks/useTakeoverZipImportSession').useTakeoverZipImportSession>,
 * }} props
 */
export default function TakeoverPreviewImportModals({
	galleryId,
	editor,
	openFlow,
	onClose,
	zipSession,
}) {
	const { uploadPosition, invalidateBootstrap } = useExtensionImportHost();

	if (!galleryId || !openFlow) {
		return null;
	}

	if (openFlow === 'folder') {
		return (
			<LazySettingsEditorBoundary fallback={<ImportModalFallback />}>
				<FolderImportModal
					isOpen
					onClose={onClose}
					galleryId={galleryId}
					rootPath={editor.folderBrowseRoot || ''}
					uploadPosition={uploadPosition}
					onImported={invalidateBootstrap}
				/>
			</LazySettingsEditorBoundary>
		);
	}

	if (openFlow === 'zip') {
		return (
			<LazySettingsEditorBoundary fallback={<ImportModalFallback />}>
				<TakeoverZipImportFlow
					galleryId={galleryId}
					uploadPosition={uploadPosition}
					onClose={onClose}
					zipSession={zipSession}
				/>
			</LazySettingsEditorBoundary>
		);
	}

	return (
		<TakeoverExtensionImportModals
			galleryId={galleryId}
			editor={editor}
			openFlow={openFlow}
			onClose={onClose}
		/>
	);
}

/**
 * @param {{
 *   galleryId: number,
 *   uploadPosition: 'start' | 'end',
 *   onClose: () => void,
 *   zipSession: ReturnType<import('../../hooks/useTakeoverZipImportSession').useTakeoverZipImportSession>,
 * }} props
 */
function TakeoverZipImportFlow({
	galleryId,
	uploadPosition,
	onClose,
	zipSession,
}) {
	const {
		zipImporterRef,
		zipStatus,
		setZipStatus,
		zipError,
		setZipError,
		zipDeleteAfter,
		setZipDeleteAfter,
		handleZipSuccess,
	} = zipSession;

	return (
		<>
			<ZipImporter
				ref={zipImporterRef}
				galleryId={galleryId}
				uploadPosition={uploadPosition}
				deleteAfterUpload={zipDeleteAfter}
				onBusy={() => {}}
				onStatus={setZipStatus}
				onSuccess={handleZipSuccess}
				onError={(msg) => {
					setZipError(msg);
				}}
			/>
			<ZipImportModal
				isOpen
				onClose={onClose}
				zipDeleteAfter={zipDeleteAfter}
				onZipDeleteAfterChange={setZipDeleteAfter}
				zipError={zipError}
				zipStatus={zipStatus}
				onChooseZip={() => {
					setZipError('');
					setZipStatus('');
					zipImporterRef.current?.openFileDialog();
				}}
			/>
		</>
	);
}

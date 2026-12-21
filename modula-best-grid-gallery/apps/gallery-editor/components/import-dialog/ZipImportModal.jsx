/**
 * The "Import from ZIP" modal of the canvas Add menu (free since
 * paid-code-to-pro 07; it was Pro's `settings-editor-pro-core`). The archive
 * itself goes through `ZipImporter`.
 */
import { __ } from '@wordpress/i18n';
import { Button, Checkbox, Notice } from 'admin-ui';
import { AdminUiScope, GalleryModal } from 'editor-shell';
import '../../styles/takeover/preview/_folder-zip-import.scss';

/**
 * @param {{
 *   isOpen: boolean,
 *   onClose: () => void,
 *   zipDeleteAfter: boolean,
 *   onZipDeleteAfterChange: (next: boolean) => void,
 *   zipError: string,
 *   zipStatus: string,
 *   onChooseZip: () => void,
 * }} props
 */
export default function ZipImportModal({
	isOpen,
	onClose,
	zipDeleteAfter,
	onZipDeleteAfterChange,
	zipError,
	zipStatus,
	onChooseZip,
}) {
	return (
		<GalleryModal
			isOpen={isOpen}
			onClose={onClose}
			size="medium"
			title={__('Import from ZIP', 'modula-best-grid-gallery')}
			subtitle={__(
				'Upload a .zip archive containing images.',
				'modula-best-grid-gallery'
			)}
			className="modula-zip-import-modal"
			bodyClassName="modula-zip-import-modal__body"
			bodyOverflow="auto"
			footerRight={
				<AdminUiScope>
					<Button variant="ghost" onClick={onClose}>
						{__('Close', 'modula-best-grid-gallery')}
					</Button>
					<Button variant="primary" onClick={onChooseZip}>
						{__('Choose ZIP file…', 'modula-best-grid-gallery')}
					</Button>
				</AdminUiScope>
			}
		>
			<AdminUiScope>
				<Checkbox
					label={__(
						'Delete source files from the server after import',
						'modula-best-grid-gallery'
					)}
					checked={zipDeleteAfter}
					onChange={onZipDeleteAfterChange}
				/>
				{zipError ? (
					<Notice tone="error" role="alert">
						{zipError}
					</Notice>
				) : null}
				{zipStatus ? (
					<p className="modula-zip-import-modal__status">
						{zipStatus}
					</p>
				) : null}
			</AdminUiScope>
		</GalleryModal>
	);
}

/**
 * The canvas Add menu's folder import (free since paid-code-to-pro 07; it was
 * Pro's `settings-editor-pro-core`): a folder picker under the import browse
 * root, then the import pipeline. The files become attachments at once, like
 * an upload; their rows join the editor as an unsaved change (ADR 0059).
 */
import { useEffect, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Icon, archive, chevronDown, chevronRight } from '@wordpress/icons';
import { Button, Checkbox, Notice, Skeleton } from 'admin-ui';
import { AdminUiScope, GalleryModal } from 'editor-shell';
import {
	galleryUploadPost,
	importFoldersToMediaLibrary,
} from '../../api/galleryUploadApi';
import { useGalleryEditorChanges } from '../../hooks/useGalleryEditorChanges';
import '../../styles/takeover/preview/_folder-zip-import.scss';

const DELETE_AFTER_HELP_ID = 'modula-folder-import-delete-after-help';
// Placeholder rows while a folder level loads, each about one tree row tall.
const LOADING_ROW_WIDTHS = ['62%', '48%', '56%'];
const LOADING_ROW_HEIGHT = 20;

/**
 * @param {{
 *   onClose: () => void,
 *   galleryId: number,
 *   rootPath: string,
 *   uploadPosition: string,
 *   onImported: () => void,
 * }} props
 */
function FolderImportModalOpen({
	onClose,
	galleryId,
	rootPath,
	uploadPosition,
	onImported,
}) {
	const [expandedPaths, setExpandedPaths] = useState(() => new Set());
	const [childrenByPath, setChildrenByPath] = useState({});
	const [loadingPaths, setLoadingPaths] = useState({});
	const [selectedPaths, setSelectedPaths] = useState(() => new Set());
	const [deleteAfter, setDeleteAfter] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [status, setStatus] = useState('');
	const { addAttachments } = useGalleryEditorChanges();

	useEffect(() => {
		if (!rootPath || !galleryId) {
			return undefined;
		}

		let cancelled = false;
		(async () => {
			setLoadingPaths((m) => ({ ...m, [rootPath]: true }));
			try {
				const res = await galleryUploadPost(galleryId, 'list-folders', {
					path: rootPath,
					input_checked: false,
				});
				const items = Array.isArray(res?.items) ? res.items : [];
				if (!cancelled) {
					setChildrenByPath({ [rootPath]: items });
				}
			} catch (e) {
				if (!cancelled) {
					setError(e?.message || String(e));
				}
			} finally {
				if (!cancelled) {
					setLoadingPaths((m) => ({ ...m, [rootPath]: false }));
				}
			}
		})();

		return () => {
			cancelled = true;
		};
	}, [rootPath, galleryId]);

	const toggleSelect = (value, checked) => {
		setSelectedPaths((prev) => {
			const next = new Set(prev);
			if (checked) {
				next.add(value);
			} else {
				next.delete(value);
			}
			return next;
		});
	};

	const toggleExpand = async (item, rowChecked) => {
		const p = item.data_path;
		if (expandedPaths.has(p)) {
			setExpandedPaths((ex) => {
				const n = new Set(ex);
				n.delete(p);
				return n;
			});
			return;
		}
		setExpandedPaths((ex) => new Set(ex).add(p));
		if (childrenByPath[p] !== undefined) {
			return;
		}
		setLoadingPaths((m) => ({ ...m, [p]: true }));
		setError('');
		try {
			const res = await galleryUploadPost(galleryId, 'list-folders', {
				path: p,
				input_checked: Boolean(rowChecked),
			});
			const items = Array.isArray(res?.items) ? res.items : [];
			setChildrenByPath((c) => ({ ...c, [p]: items }));
		} catch (e) {
			setError(e?.message || String(e));
		} finally {
			setLoadingPaths((m) => ({ ...m, [p]: false }));
		}
	};

	const runImport = async () => {
		const paths = Array.from(selectedPaths);
		if (!paths.length) {
			setError(__('No folder(s) selected.', 'modula-best-grid-gallery'));
			return;
		}
		setBusy(true);
		setError('');
		setStatus('');
		const phaseLabels = {
			paths: __('Validating folders…', 'modula-best-grid-gallery'),
			files: __('Finding image files…', 'modula-best-grid-gallery'),
			import: __('Importing images…', 'modula-best-grid-gallery'),
		};
		try {
			const ids = await importFoldersToMediaLibrary(galleryId, paths, {
				deleteFiles: deleteAfter,
				onPhase: (phase) => {
					setStatus(phaseLabels[phase] || '');
				},
				onImportProgress: (c, t) => {
					setStatus(
						sprintf(
							/* translators: 1: current file index, 2: total files */
							__(
								'Importing file %1$d of %2$d…',
								'modula-best-grid-gallery'
							),
							c,
							t
						)
					);
				},
			});
			await addAttachments(ids, {
				position: uploadPosition === 'start' ? 'start' : 'end',
				// Just imported: a bound gallery files them on its bind target with no question.
				newFiles: true,
			});
			onImported();
			onClose();
		} catch (e) {
			setError(e?.message || String(e));
		} finally {
			setBusy(false);
		}
	};

	/**
	 * @param {string} parentPath
	 * @param {number} depth
	 * @return {import('react').ReactNode} The level's rows, its loading rows, or its empty note.
	 */
	function renderLevel(parentPath, depth) {
		const loading = loadingPaths[parentPath];
		const items = childrenByPath[parentPath];

		if (loading && items === undefined) {
			return (
				<div
					className="modula-folder-import-modal__loading"
					role="status"
				>
					{LOADING_ROW_WIDTHS.map((width) => (
						<Skeleton
							key={width}
							width={width}
							height={LOADING_ROW_HEIGHT}
						/>
					))}
					<span className="screen-reader-text">
						{__('Loading…', 'modula-best-grid-gallery')}
					</span>
				</div>
			);
		}

		if (!items || !items.length) {
			if (parentPath === rootPath && depth === 0) {
				return (
					<p className="modula-folder-import-modal__empty">
						{__('No subfolders found.', 'modula-best-grid-gallery')}
					</p>
				);
			}
			return null;
		}

		return items.map((item) => {
			const isExpanded = expandedPaths.has(item.data_path);
			const rowChecked = selectedPaths.has(item.value);
			const expandLabel = isExpanded
				? sprintf(
						/* translators: %s: folder name */
						__('Collapse folder “%s”', 'modula-best-grid-gallery'),
						item.basename
					)
				: sprintf(
						/* translators: %s: folder name */
						__('Expand folder “%s”', 'modula-best-grid-gallery'),
						item.basename
					);
			return (
				<div
					key={item.value}
					className="modula-folder-import-modal__node"
				>
					<div
						className={`modula-folder-import-modal__row${
							rowChecked
								? ' modula-folder-import-modal__row--checked'
								: ''
						}`}
						style={{
							'--modula-folder-depth': String(depth),
						}}
					>
						<Checkbox
							className="modula-folder-import-modal__checkbox"
							aria-label={sprintf(
								/* translators: %s: folder name */
								__(
									'Include folder “%s” in this import',
									'modula-best-grid-gallery'
								),
								item.basename
							)}
							checked={rowChecked}
							onChange={(v) => toggleSelect(item.value, v)}
						/>
						<button
							type="button"
							className="modula-folder-import-modal__row-main"
							aria-expanded={isExpanded}
							aria-label={expandLabel}
							onClick={() => {
								void toggleExpand(item, rowChecked);
							}}
						>
							<span
								className="modula-folder-import-modal__chevron"
								aria-hidden="true"
							>
								<Icon
									icon={
										isExpanded ? chevronDown : chevronRight
									}
									size={16}
								/>
							</span>
							<span
								className="modula-folder-import-modal__folder-ico"
								aria-hidden="true"
							>
								<Icon icon={archive} size={16} />
							</span>
							<span className="modula-folder-import-modal__basename">
								{item.basename}
							</span>
						</button>
					</div>
					{isExpanded ? renderLevel(item.data_path, depth + 1) : null}
				</div>
			);
		});
	}

	return (
		<GalleryModal
			isOpen
			onClose={onClose}
			size="medium"
			title={__('Import images from folder', 'modula-best-grid-gallery')}
			subtitle={__(
				'Select folders under your uploads directory.',
				'modula-best-grid-gallery'
			)}
			className="modula-folder-import-modal"
			bodyClassName="modula-folder-import-modal__inner"
			bodyOverflow="auto"
			closeDisabled={busy}
			footerRight={
				<AdminUiScope>
					<Button variant="ghost" onClick={onClose} disabled={busy}>
						{__('Cancel', 'modula-best-grid-gallery')}
					</Button>
					<Button
						variant="primary"
						onClick={() => void runImport()}
						aria-busy={busy || undefined}
						disabled={busy || !rootPath}
					>
						{busy
							? __(
									'Importing images…',
									'modula-best-grid-gallery'
								)
							: __(
									'Import selected folders',
									'modula-best-grid-gallery'
								)}
					</Button>
				</AdminUiScope>
			}
		>
			<AdminUiScope>
				<div className="modula-folder-import-modal__content">
					<p className="modula-folder-import-modal__intro">
						{__(
							'Choose folders under your site uploads directory. Selected folders are scanned for images and added to this gallery.',
							'modula-best-grid-gallery'
						)}
					</p>

					{!rootPath ? (
						<Notice
							tone="error"
							className="modula-folder-import-modal__notice"
						>
							{__(
								'Could not resolve the uploads directory on the server.',
								'modula-best-grid-gallery'
							)}
						</Notice>
					) : null}

					{error ? (
						<Notice
							tone="error"
							role="alert"
							className="modula-folder-import-modal__notice"
						>
							{error}
						</Notice>
					) : null}

					{status ? (
						<p
							className="modula-folder-import-modal__progress"
							role="status"
						>
							{status}
						</p>
					) : null}

					<div className="modula-folder-import-modal__tree-panel">
						<div className="modula-folder-import-modal__tree-scroll">
							{rootPath ? renderLevel(rootPath, 0) : null}
						</div>
					</div>

					<div className="modula-folder-import-modal__options">
						<Checkbox
							label={__(
								'Delete files from folder after upload',
								'modula-best-grid-gallery'
							)}
							checked={deleteAfter}
							disabled={busy}
							onChange={setDeleteAfter}
							aria-describedby={DELETE_AFTER_HELP_ID}
						/>
						<p
							id={DELETE_AFTER_HELP_ID}
							className="modula-folder-import-modal__help"
						>
							{__(
								'When enabled, source files are removed from the server after a successful import.',
								'modula-best-grid-gallery'
							)}
						</p>
					</div>
				</div>
			</AdminUiScope>
		</GalleryModal>
	);
}

/**
 * @param {{
 *   isOpen: boolean,
 *   onClose: () => void,
 *   galleryId: number,
 *   rootPath: string,
 *   uploadPosition: string,
 *   onImported: () => void,
 * }} props
 */
export default function FolderImportModal({
	isOpen,
	onClose,
	galleryId,
	rootPath,
	uploadPosition,
	onImported,
}) {
	if (!isOpen) {
		return null;
	}
	return (
		<FolderImportModalOpen
			key={`${galleryId}-${rootPath}`}
			onClose={onClose}
			galleryId={galleryId}
			rootPath={rootPath}
			uploadPosition={uploadPosition}
			onImported={onImported}
		/>
	);
}

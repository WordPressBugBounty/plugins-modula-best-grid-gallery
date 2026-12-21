/**
 * Folders importers in the sidebar: the other folder plugins found on the
 * site, a preview of what each would import, then the one-way import.
 * Hidden when none is found. Results go to the page's toast through
 * `onNotify`.
 */

import { useCallback, useEffect, useId, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { Button, SectionHeading, Spinner } from './design-system';
import {
	applyImporterRequest,
	availableImporters,
	listImportersRequest,
	previewImporterRequest,
} from './foldersImporters';
import { restErrorMessage } from './folderTreeCrud';

/**
 * Media folders a preview lists before it stops.
 */
const PREVIEW_FOLDER_LIMIT = 12;

/**
 * @param {Object}                                             props
 * @param {(message: string, tone: 'success'|'error') => void} props.onNotify    The page's toast; must be stable.
 * @param {() => void}                                         [props.onApplied] After an import.
 * @return {import('@wordpress/element').JSX.Element|null} Panel, or nothing without an importer.
 */
export default function FoldersImportPanel({ onNotify, onApplied }) {
	const contentId = `wpchill-folders-importers-${useId()}`;
	const [open, setOpen] = useState(true);
	const [importers, setImporters] = useState([]);
	const [loading, setLoading] = useState(true);
	const [preview, setPreview] = useState(null);
	const [busyId, setBusyId] = useState('');

	const refresh = useCallback(async () => {
		setLoading(true);
		try {
			const rows = await apiFetch(listImportersRequest());
			setImporters(Array.isArray(rows) ? rows : []);
		} catch (err) {
			onNotify(
				restErrorMessage(
					err,
					__('Could not load Folders importers.', 'modula-best-grid-gallery')
				),
				'error'
			);
		} finally {
			setLoading(false);
		}
	}, [onNotify]);

	useEffect(() => {
		refresh();
	}, [refresh]);

	const available = availableImporters(importers);
	if (!loading && available.length === 0) {
		return null;
	}

	const runPreview = async (id) => {
		setBusyId(id);
		try {
			setPreview(await apiFetch(previewImporterRequest(id)));
		} catch (err) {
			onNotify(
				restErrorMessage(
					err,
					__(
						'Could not preview this Folders importer.',
						'modula-best-grid-gallery'
					)
				),
				'error'
			);
		} finally {
			setBusyId('');
		}
	};

	const runApply = async (id) => {
		setBusyId(id);
		try {
			const result = await apiFetch(applyImporterRequest(id));
			setPreview(null);
			onNotify(
				sprintf(
					/* translators: 1: folders created, 2: memberships assigned */
					__(
						'Imported %1$d media folders and %2$d memberships. Source plugin data was left unchanged.',
						'modula-best-grid-gallery'
					),
					Number(result?.folders_created) || 0,
					Number(result?.memberships_assigned) || 0
				),
				'success'
			);
			if (typeof onApplied === 'function') {
				onApplied();
			}
		} catch (err) {
			onNotify(
				restErrorMessage(
					err,
					__(
						'Could not apply this Folders importer.',
						'modula-best-grid-gallery'
					)
				),
				'error'
			);
		} finally {
			setBusyId('');
		}
	};

	return (
		<section className="wpchill-folders-panel wpchill-folders-import-panel">
			<SectionHeading
				label={__('Import from other plugins', 'modula-best-grid-gallery')}
				open={open}
				onToggle={setOpen}
				controls={contentId}
			/>
			<div
				id={contentId}
				className="wpchill-folders-panel__body"
				hidden={!open}
			>
				<p className="wpchill-folders-panel__help">
					{__(
						'One-way import into media folders. Review before writing. Source data is not modified.',
						'modula-best-grid-gallery'
					)}
				</p>
				{loading ? (
					<div className="wpchill-folders-panel__help" role="status">
						<Spinner size={16} />
						<span>
							{__(
								'Looking for folder plugins…',
								'modula-best-grid-gallery'
							)}
						</span>
					</div>
				) : null}
				<ul className="wpchill-folders-import-panel__list">
					{available.map((row) => (
						<li key={row.id}>
							<span>{row.label}</span>
							<Button
								variant="secondary"
								disabled={busyId === row.id}
								onClick={() => runPreview(row.id)}
							>
								{__('Preview', 'modula-best-grid-gallery')}
							</Button>
						</li>
					))}
				</ul>
				{preview ? (
					<ImportPreview
						preview={preview}
						busy={busyId === preview.id}
						onImport={() => runApply(preview.id)}
						onCancel={() => setPreview(null)}
					/>
				) : null}
			</div>
		</section>
	);
}

/**
 * @param {Object}     props
 * @param {Object}     props.preview  `GET /importers/{id}/preview` answer.
 * @param {boolean}    props.busy     The import is running.
 * @param {() => void} props.onImport
 * @param {() => void} props.onCancel
 * @return {import('@wordpress/element').JSX.Element} What the import would write.
 */
function ImportPreview({ preview, busy, onImport, onCancel }) {
	const folders = Array.isArray(preview.folders) ? preview.folders : [];
	return (
		<div className="wpchill-folders-import-panel__preview">
			<p>
				{sprintf(
					/* translators: 1: importer label, 2: folder count, 3: membership count */
					__(
						'%1$s: %2$d media folders, %3$d memberships.',
						'modula-best-grid-gallery'
					),
					preview.label || preview.id,
					Number(preview.folder_count) || 0,
					Number(preview.membership_count) || 0
				)}
			</p>
			<ul>
				{folders.slice(0, PREVIEW_FOLDER_LIMIT).map((folder) => (
					<li key={folder.source_id}>
						{folder.name}
						{folder.member_count ? ` (${folder.member_count})` : ''}
					</li>
				))}
			</ul>
			<div className="wpchill-folders-import-panel__actions">
				<Button variant="primary" disabled={busy} onClick={onImport}>
					{__('Import', 'modula-best-grid-gallery')}
				</Button>
				<Button variant="ghost" onClick={onCancel}>
					{__('Cancel', 'modula-best-grid-gallery')}
				</Button>
			</div>
		</div>
	);
}

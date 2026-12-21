/**
 * The editor's answer to a save the server refused because the document
 * changed since the editor loaded it (ADR 0059, amended 2026-11-19): photos
 * moved in or out from the Content page, a Media Library add or remove,
 * another editor's save, Quick Edit. Nothing was saved; the unsaved changes
 * stay on screen.
 *
 * Reload drops them and loads the saved document; Keep editing closes the
 * dialog with nothing saved (Retry, from the top bar, asks again). There is
 * no "Save anyway". Editors place it inside their save session provider and
 * pass their own copy.
 *
 * It carries its own admin-ui scope: editors place it beside their layout,
 * outside the layout's scoped regions, and `ConfirmDialog`'s rules and
 * tokens apply only under an admin-ui root.
 */
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { ConfirmDialog } from 'admin-ui';
import AdminUiScope from '../appearance/AdminUiScope';
import { useEditorSaveConflict } from './EditorSaveSessionContext';

/**
 * @param {Object} props
 * @param {string} props.title   The outcome, e.g. "Your changes were not saved".
 * @param {string} props.message What happened and what Reload does.
 */
export function EditorSaveConflictDialog({ title, message }) {
	const { conflict, reloadWithoutSaving } = useEditorSaveConflict();
	const [answered, setAnswered] = useState(null);

	return (
		<AdminUiScope>
			<ConfirmDialog
				open={conflict !== null && conflict !== answered}
				title={title}
				message={message}
				confirmLabel={__('Reload', 'modula-best-grid-gallery')}
				onConfirm={() => {
					setAnswered(conflict);
					reloadWithoutSaving();
				}}
				cancelLabel={__('Keep editing', 'modula-best-grid-gallery')}
				onCancel={() => setAnswered(conflict)}
			/>
		</AdminUiScope>
	);
}

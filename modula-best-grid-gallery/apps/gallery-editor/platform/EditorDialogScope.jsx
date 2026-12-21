/**
 * The admin-ui scope of a dialog drawn in a root of its own, outside the
 * editor's tree (a question an `itemsAdd` entry asks): `AdminUiScope` needs
 * the editor's appearance provider, which such a root does not have. It
 * takes the appearance the editor painted on `<html>`, so it matches the
 * editor and changes nothing; a dialog is short-lived, so it is read once.
 */
import { AdminUiRoot } from 'admin-ui';
import {
	APPEARANCE_DARK,
	APPEARANCE_LIGHT,
	SETTINGS_EDITOR_APPEARANCE_DOCUMENT_ATTR,
} from 'editor-shell/appearance/settingsEditorAppearance';

/**
 * @param {Object}                    props
 * @param {import('react').ReactNode} props.children
 */
export default function EditorDialogScope({ children }) {
	const painted = document.documentElement.getAttribute(
		SETTINGS_EDITOR_APPEARANCE_DOCUMENT_ATTR
	);

	return (
		<AdminUiRoot
			appearance={
				painted === APPEARANCE_DARK ? APPEARANCE_DARK : APPEARANCE_LIGHT
			}
			className="modula-takeover__admin-ui-scope"
		>
			{children}
		</AdminUiRoot>
	);
}

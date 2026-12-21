/**
 * The top bar's `topBarItem` slot, after the status menu: each entry draws a
 * fact about the gallery with `{ galleryId, editor }` (Pro's bound gallery
 * badge). With no entry, a gallery that has a bind record (`bindRecord`)
 * shows "Follows a folder" with the PRO pill.
 */
import { Fragment } from '@wordpress/element';
import { useEditorSlot } from '../../hooks/useEditorSlot';
import { useModulaSettingsEditorConfig } from '../../hooks/useModulaSettingsEditorConfig';
import FollowsFolderPill from './FollowsFolderPill';

/**
 * @param {Object} props
 * @param {number} props.galleryId The open gallery.
 */
export default function TopBarItemSlot({ galleryId }) {
	const editor = useModulaSettingsEditorConfig();
	const entries = useEditorSlot('topBarItem');

	if (entries.length === 0) {
		return editor.bindRecord === true ? <FollowsFolderPill /> : null;
	}
	const ctx = { galleryId, editor };
	return entries.map((entry) => (
		<Fragment key={entry.id}>{entry.render(ctx)}</Fragment>
	));
}

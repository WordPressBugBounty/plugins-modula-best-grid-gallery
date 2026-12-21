/**
 * Folders entitlement (collections, discovery), and the free folder colours
 * and duplicate folder tree requests.
 *
 * Palette hex values match Folders\Folder_Color::palette().
 */
import { __ } from '@wordpress/i18n';

/**
 * The folder and collection colours, in menu order, each with the name a
 * menu shows. Menus call it when they render, so the names are translated
 * then, like every other string in the library; FOLDER_COLOR_PALETTE below
 * keeps only the hex codes.
 *
 * @return {Array<{ color: string, name: string }>} Hex code and name.
 */
export function folderColors() {
	return [
		{ color: '#d63638', name: __('Red', 'modula-best-grid-gallery') },
		{ color: '#e26f56', name: __('Orange', 'modula-best-grid-gallery') },
		{ color: '#dba617', name: __('Yellow', 'modula-best-grid-gallery') },
		{ color: '#00a32a', name: __('Green', 'modula-best-grid-gallery') },
		{ color: '#2271b1', name: __('Blue', 'modula-best-grid-gallery') },
		{ color: '#3858e9', name: __('Indigo', 'modula-best-grid-gallery') },
		{ color: '#9b51e0', name: __('Purple', 'modula-best-grid-gallery') },
		{ color: '#787c82', name: __('Gray', 'modula-best-grid-gallery') },
	];
}

export const FOLDER_COLOR_PALETTE = folderColors().map(({ color }) => color);

/**
 * Host Folders entitlement from boot data.
 *
 * @param {unknown} folders Boot folders flag.
 * @return {boolean} Whether paid organizer features are unlocked.
 */
export function isFoldersEnabled(folders) {
	return folders === true || folders === 1 || folders === '1';
}

/**
 * @param {number} folderId Media folder id.
 * @param {string} color    Palette colour, or empty to clear.
 * @return {{ path: string, method: string, data: { color: string } }} apiFetch request.
 */
export function setFolderColorRequest(folderId, color) {
	return {
		path: `/wpchill-folders/v1/folders/${folderId}/color`,
		method: 'POST',
		data: { color },
	};
}

/**
 * @param {number} folderId Root media folder id.
 * @return {{ path: string, method: string }} apiFetch request.
 */
export function duplicateFolderTreeRequest(folderId) {
	return {
		path: `/wpchill-folders/v1/folders/${folderId}/duplicate`,
		method: 'POST',
	};
}

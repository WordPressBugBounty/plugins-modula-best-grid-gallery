/**
 * Plupload multipart_params for assigning uploads to the selected media folder.
 * An `uploadTarget` entry (storage's, paid-code-to-pro 29) may send an
 * upload into one of its views elsewhere; this module compiles none.
 */

import {
	FOLDER_VIEW_ALL,
	FOLDER_VIEW_UNCATEGORIZED,
	parseFolderView,
} from './mediaLibraryView';

/**
 * An `uploadTarget` entry bound to what its section loaded.
 *
 * @typedef {Object} UploadTarget
 * @property {Function} settings `(existing, view)`: the uploader settings for an upload into `view`, or null when the view is not the entry's.
 * @property {Function} restore  `(settings)`: the settings without what the entry added, when the view is no longer its.
 * @property {Function} ownsUrl  `(url)`: whether the uploader URL is the entry's, not WordPress's.
 */

/**
 * @param {unknown} folderView Selected folder view.
 * @return {string|null} Folder id for wpchill_folder, or null to omit.
 */
export function uploadFolderParam(folderView) {
	const parsed = parseFolderView(folderView);
	if (parsed === FOLDER_VIEW_ALL || parsed === FOLDER_VIEW_UNCATEGORIZED) {
		return null;
	}

	return String(parsed);
}

/**
 * @param {Record<string, unknown>} existingParams Current plupload multipart_params.
 * @param {unknown}                 folderView     Selected folder view.
 * @return {Record<string, unknown>} New params object.
 */
export function nextUploaderMultipartParams(existingParams, folderView) {
	const next = { ...(existingParams || {}) };
	const folder = uploadFolderParam(folderView);
	if (folder === null) {
		delete next.wpchill_folder;
	} else {
		next.wpchill_folder = folder;
	}
	return next;
}

/**
 * The uploader settings for an upload into the view: an `uploadTarget`
 * entry's when the view is one of its, else WordPress's own upload, without
 * what an entry added for an earlier view.
 *
 * @param {Record<string, unknown>}                                  existing  Current uploader settings.
 * @param {unknown}                                                  view      Selected organizer view.
 * @param {{ wpUploadUrl?: unknown, targets?: Array<UploadTarget> }} [options] WP upload URL and the bound `uploadTarget` entries.
 * @return {{ url: unknown, multipart_params: Record<string, unknown>, headers: Record<string, unknown> }} Settings.
 */
export function nextUploaderSettings(existing, view, options = {}) {
	const current = existing && typeof existing === 'object' ? existing : {};
	const targets = Array.isArray(options.targets) ? options.targets : [];
	for (const target of targets) {
		const claimed = target.settings(current, view);
		if (claimed) {
			return claimed;
		}
	}
	const coreParams = nextUploaderMultipartParams(
		current.multipart_params || {},
		view
	);
	const restored = targets.reduce(
		(settings, target) => target.restore(settings),
		{
			url: current.url,
			multipart_params: coreParams,
			headers: { ...(current.headers || {}) },
		}
	);
	return { ...restored, url: options.wpUploadUrl || current.url };
}

/**
 * @param {unknown}             url       Candidate WP async-upload URL.
 * @param {Array<UploadTarget>} [targets] Bound `uploadTarget` entries.
 * @return {string} Remembered core upload URL.
 */
export function rememberWpUploadUrl(url, targets = []) {
	if (
		typeof url !== 'string' ||
		url === '' ||
		targets.some((target) => target.ownsUrl(url))
	) {
		return '';
	}
	return url;
}

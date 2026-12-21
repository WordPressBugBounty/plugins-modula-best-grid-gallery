/**
 * Update gallery post via WP REST (`modula-gallery` CPT, `show_in_rest`).
 *
 * Status / slug follow the listing row post document field contract.
 */
import apiFetch from '@wordpress/api-fetch';
import { buildEditorPostDocumentPatch } from 'editor-shell/logic';

/**
 * @param {number}                                             galleryId
 * @param {{ title?: string, status?: string, slug?: string }} patch
 * @param {{ headers?: Record<string, string> }}               [options] Extra request headers (the editor save's saved-state marker).
 * @return {Promise<Record<string, unknown>>} The stored post, with the gallery's new `savedState`.
 */
export function patchModulaGalleryPost(galleryId, patch, options = {}) {
	if (!galleryId) {
		return Promise.reject(new Error('Missing gallery id'));
	}
	const data = buildEditorPostDocumentPatch(patch);
	return apiFetch({
		path: `/wp/v2/modula-gallery/${galleryId}`,
		method: 'PUT',
		data,
		...(options.headers ? { headers: options.headers } : {}),
	});
}

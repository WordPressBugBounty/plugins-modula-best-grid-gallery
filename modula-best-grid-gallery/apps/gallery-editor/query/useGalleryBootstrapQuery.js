import { replaceEqualDeep, useQuery } from '@tanstack/react-query';
import apiFetch from '@wordpress/api-fetch';
import { EDITOR_DOCUMENT_QUERY_OPTIONS } from 'editor-shell/logic';

/**
 * Coerce post ID for React Query keys / REST paths so "1560" and 1560 share one cache.
 *
 * @param {unknown} galleryId
 * @return {number|unknown} Numeric ID when parseable, otherwise the original argument.
 */
export function normalizeGalleryPostId(galleryId) {
	if (galleryId === null || galleryId === undefined || galleryId === '') {
		return galleryId;
	}
	const n = Number(galleryId);
	return Number.isFinite(n) ? n : galleryId;
}

/**
 * @param {number} galleryId Gallery post ID.
 * @return {import('@tanstack/react-query').QueryKey} Stable bootstrap cache key for this gallery.
 */
export function getGalleryBootstrapQueryKey(galleryId) {
	const id = normalizeGalleryPostId(galleryId);
	return ['modula', 'gallery-bootstrap', id, 'settings_editor'];
}

/**
 * @param {number} galleryId Gallery post ID.
 * @return {Promise<Object>} Bootstrap payload (items, metadata, server settings snapshot).
 */
export function fetchGalleryBootstrapPayload(galleryId) {
	const id = normalizeGalleryPostId(galleryId);
	return apiFetch({
		path: `modula/v2/gallery/${id}/bootstrap?context=settings_editor`,
	});
}

/**
 * Structural sharing for the bootstrap: everything stays shared except the
 * catalog, which is the fetched array on every fetch. The canvas takes a
 * fetched catalog only when its array is new, and the cache can hold the
 * page load's catalog while the canvas differs: an editor Save stores the
 * canvas and leaves the cache. A bound gallery's Restore is that case (Hide
 * and Save stored the canvas without a file; the server derives the catalog
 * the page loaded), and plain sharing would hand back the old array. A
 * write to the cache that keeps `items` (the settings save) still keeps it.
 *
 * It sits on the query, not on one fetch: a fetch's own option is replaced
 * by the mounted reader's options when the editor renders during it.
 *
 * @param {unknown} cached  The cached bootstrap.
 * @param {unknown} fetched The bootstrap just fetched or written.
 * @return {unknown} The bootstrap to cache.
 */
export function shareBootstrapKeepingFetchedCatalog(cached, fetched) {
	const shared = replaceEqualDeep(cached, fetched);
	if (!fetched || typeof fetched !== 'object' || shared === fetched) {
		return shared;
	}
	return { ...shared, items: fetched.items };
}

/**
 * Full gallery bootstrap (items + metadata + pagination/filtering + server settings snapshot).
 * Merge `{ ...data, settings: formValues }` for a reactive preview.
 *
 * @param {number} galleryId Gallery post ID.
 */
export function useGalleryBootstrapQuery(galleryId) {
	const id = normalizeGalleryPostId(galleryId);
	return useQuery({
		...EDITOR_DOCUMENT_QUERY_OPTIONS,
		queryKey: getGalleryBootstrapQueryKey(id),
		enabled: Boolean(id),
		queryFn: () => fetchGalleryBootstrapPayload(id),
		structuralSharing: shareBootstrapKeepingFetchedCatalog,
	});
}

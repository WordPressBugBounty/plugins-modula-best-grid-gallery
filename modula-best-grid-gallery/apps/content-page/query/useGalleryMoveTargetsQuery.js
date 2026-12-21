import { keepPreviousData, useQuery } from '@tanstack/react-query';
import apiFetch from '@wordpress/api-fetch';
import { itemMoveTargetsPath } from '../listingGalleryItemMove';

/**
 * "Move to gallery" choices: the galleries the user may move this gallery's
 * items into (GET modula/v2/listing/{id}/items/move-targets), bounded and
 * searched on the server. Asked only while the menu is open.
 *
 * @param {number}  galleryId The gallery the items leave.
 * @param {string}  search    Typed in the menu's search field, already debounced.
 * @param {boolean} enabled   The menu is open.
 */
export function useGalleryMoveTargetsQuery(galleryId, search, enabled) {
	const text = search.trim();
	return useQuery({
		queryKey: ['modula-gallery-move-targets', galleryId, text],
		queryFn: ({ signal }) =>
			apiFetch({ path: itemMoveTargetsPath(galleryId, text), signal }),
		enabled,
		// The choices stay while a new search loads.
		placeholderData: keepPreviousData,
	});
}

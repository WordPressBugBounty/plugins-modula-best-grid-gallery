import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import apiFetch from '@wordpress/api-fetch';
import {
	galleryItemsPath,
	isMissingGallery,
	nextGalleryItemsPage,
} from '../listingGalleryItems';

/**
 * A gallery's items for its photos pane, a page at a time
 * (GET modula/v2/listing/{id}/items).
 *
 * @param {number} galleryId
 * @param {string} search    "Find a photo…" text, already debounced.
 */
export function useGalleryItemsQuery(galleryId, search) {
	const text = search.trim();
	return useInfiniteQuery({
		queryKey: ['modula-gallery-items', galleryId, text],
		queryFn: ({ pageParam, signal }) =>
			apiFetch({
				path: galleryItemsPath(galleryId, {
					page: pageParam,
					search: text,
				}),
				signal,
			}),
		initialPageParam: 1,
		getNextPageParam: nextGalleryItemsPage,
		// The header and tiles stay while a new search loads.
		placeholderData: keepPreviousData,
		// A gallery that is gone stays gone: the page falls back at once.
		retry: (failures, error) => !isMissingGallery(error) && failures < 2,
	});
}

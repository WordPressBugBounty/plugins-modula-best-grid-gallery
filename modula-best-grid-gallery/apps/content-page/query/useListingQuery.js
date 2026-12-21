import { useQuery } from '@tanstack/react-query';
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';
import { viewToListingQuery } from '../viewToListingQuery';

/**
 * @param {import('../viewToListingQuery').ListingView} view
 * @param {import('../listingFolderView').FolderView}   [shownFolderView] The gallery folder view the table shows.
 */
export function useListingQuery(view, shownFolderView) {
	const queryArgs = viewToListingQuery(view, shownFolderView);

	return useQuery({
		queryKey: ['modula-listing', queryArgs],
		queryFn: async () => {
			const path = addQueryArgs('/modula/v2/listing', queryArgs);
			return apiFetch({ path });
		},
	});
}

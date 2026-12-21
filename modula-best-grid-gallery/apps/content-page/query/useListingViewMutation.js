import { useMutation, useQueryClient } from '@tanstack/react-query';
import apiFetch from '@wordpress/api-fetch';
import { pickPersistedView } from '../listingViewPersistence';

/**
 * The request that saves the user's listing view.
 *
 * @param {import('../viewToListingQuery').ListingView} view
 * @param {{ keepalive?: boolean }}                     [options] `keepalive` lets the save finish while the page is being left.
 * @return {Object} The apiFetch request.
 */
export function listingViewSaveRequest(view, { keepalive = false } = {}) {
	return {
		path: '/modula/v2/listing/view',
		method: 'PUT',
		data: pickPersistedView(view),
		...(keepalive ? { keepalive: true } : {}),
	};
}

/**
 * Save persisted gallery listing view preferences for the current user.
 */
export function useListingViewMutation() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async (view) => apiFetch(listingViewSaveRequest(view)),
		onSuccess: (data) => {
			queryClient.setQueryData(['modula-listing-view'], data);
		},
	});
}

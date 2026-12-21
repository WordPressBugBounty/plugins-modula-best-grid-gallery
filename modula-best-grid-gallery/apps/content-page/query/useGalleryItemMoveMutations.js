import { useMutation } from '@tanstack/react-query';
import apiFetch from '@wordpress/api-fetch';
import {
	itemMoveRequest,
	itemMoveUndoRequest,
	itemRemovalRequest,
	itemRemovalUndoRequest,
} from '../listingGalleryItemMove';

/**
 * Moves a gallery's items to another gallery
 * (POST modula/v2/listing/{id}/items/move). The page refreshes what it shows.
 */
export function useMoveGalleryItemsMutation() {
	return useMutation({
		mutationFn: ({ galleryId, targetId, items }) =>
			apiFetch(itemMoveRequest(galleryId, targetId, items)),
	});
}

/**
 * Undoes a move by its token (POST modula/v2/listing/items/move-undo).
 */
export function useUndoGalleryItemMoveMutation() {
	return useMutation({
		mutationFn: ({ token }) => apiFetch(itemMoveUndoRequest(token)),
	});
}

/**
 * Removes a gallery's items (POST modula/v2/listing/{id}/items/remove). The
 * page refreshes what it shows.
 */
export function useRemoveGalleryItemsMutation() {
	return useMutation({
		mutationFn: ({ galleryId, items }) =>
			apiFetch(itemRemovalRequest(galleryId, items)),
	});
}

/**
 * Undoes a removal by its token (POST modula/v2/listing/items/remove-undo).
 */
export function useUndoGalleryItemRemovalMutation() {
	return useMutation({
		mutationFn: ({ token }) => apiFetch(itemRemovalUndoRequest(token)),
	});
}

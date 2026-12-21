/**
 * Favorite REST helpers (per-site stars on foldable objects).
 */

const FAVORITES_PATH = '/wpchill-folders/v1/favorites';
const OBJECT_TYPE_ATTACHMENT = 'attachment';

/**
 * @param {{ objectId: number, objectType?: string }} args Args.
 * @return {{ path: string, method: string, data: Object }} apiFetch request.
 */
export function starFavoriteRequest({
	objectId,
	objectType = OBJECT_TYPE_ATTACHMENT,
}) {
	return {
		path: FAVORITES_PATH,
		method: 'POST',
		data: {
			object_id: objectId,
			object_type: objectType,
		},
	};
}

/**
 * @param {{ objectId: number, objectType?: string }} args Args.
 * @return {{ path: string, method: string, data: Object }} apiFetch request.
 */
export function unstarFavoriteRequest({
	objectId,
	objectType = OBJECT_TYPE_ATTACHMENT,
}) {
	return {
		path: FAVORITES_PATH,
		method: 'DELETE',
		data: {
			object_id: objectId,
			object_type: objectType,
		},
	};
}

/**
 * @param {boolean}                                   isFavorite Current state.
 * @param {{ objectId: number, objectType?: string }} args       Args.
 * @return {{ path: string, method: string, data: Object }} Toggle request.
 */
export function toggleFavoriteRequest(isFavorite, args) {
	return isFavorite ? unstarFavoriteRequest(args) : starFavoriteRequest(args);
}

/**
 * The Folders workspace's file listing as pages of the paged REST routes
 * load into it ("Load more"). Pure.
 *
 * A listing belongs to one subject (`key`): a page answering for another
 * subject, one the user left while it loaded, is dropped. Pages are counted
 * as asked for, so the next request follows on from the last one even when
 * a page added fewer new files than it held. Files are keyed by type and id,
 * so a file the listing pushed onto the next page is not listed twice.
 *
 * @typedef {{ key: string, objects: Array, total: number, pages: number }} WorkspaceListing
 */

export const WORKSPACE_PAGE_SIZE = 40;

/**
 * A page of a paged objects REST answer as the grid shows it.
 *
 * @param {Object} payload A page of the paged objects REST answer.
 * @return {{ objects: Array, groups: Array, total: number }} What the grid shows.
 */
export function pagedGrid(payload) {
	return {
		objects: Array.isArray(payload?.objects) ? payload.objects : [],
		groups: [],
		total: Number(payload?.total) || 0,
	};
}

/**
 * @return {WorkspaceListing} No subject, nothing loaded.
 */
export function emptyListing() {
	return { key: '', objects: [], total: 0, pages: 0 };
}

/**
 * @param {{ object_id: unknown, object_type?: unknown }} object Workspace object row.
 * @return {string} Its identity in the listing.
 */
function objectKey(object) {
	return `${object.object_type}-${Number(object.object_id)}`;
}

/**
 * @param {Array} loaded Rows already listed.
 * @param {Array} page   Rows a page brought.
 * @return {Array} The rows, then the page's rows not listed yet.
 */
function withNewRows(loaded, page) {
	const seen = new Set(loaded.map(objectKey));
	const fresh = page.filter((object) => {
		const key = objectKey(object);
		if (seen.has(key)) {
			return false;
		}
		seen.add(key);
		return true;
	});
	return [...loaded, ...fresh];
}

/**
 * @param {WorkspaceListing}              listing
 * @param {{ key: string, page: number }} answer  A page's answer.
 * @return {boolean} It is the page the listing waits for: same subject, next
 *                   page. Only such an answer is appended.
 */
export function isNextPageFor(listing, answer) {
	return (
		answer.key === listing.key && answer.page === nextListingPage(listing)
	);
}

/**
 * Actions:
 * - `{ type: 'reset', key }`: a new subject, nothing loaded.
 * - `{ type: 'append', key, page, objects, total }`: the next page; an
 *   answer for any other page (a second click's) is dropped.
 * - `{ type: 'replace', key, objects, total, pages }`: the first `pages`
 *   pages read again after a change (a move, a delete).
 * - `{ type: 'patch', key, objectId, changes }`: one loaded file changed in
 *   place (its star); the pages stay as they are.
 *
 * @param {WorkspaceListing} listing
 * @param {Object}           action
 * @return {WorkspaceListing} The listing after the action.
 */
export function listingReducer(listing, action) {
	switch (action.type) {
		case 'reset':
			return { ...emptyListing(), key: action.key };
		case 'append':
			if (!isNextPageFor(listing, action)) {
				return listing;
			}
			return {
				key: listing.key,
				objects: withNewRows(listing.objects, action.objects),
				total: action.total,
				pages: listing.pages + 1,
			};
		case 'replace':
			if (action.key !== listing.key) {
				return listing;
			}
			return {
				key: listing.key,
				objects: withNewRows([], action.objects),
				total: action.total,
				pages: action.pages,
			};
		case 'patch':
			if (action.key !== listing.key) {
				return listing;
			}
			return {
				...listing,
				objects: listing.objects.map((object) =>
					Number(object.object_id) === action.objectId
						? { ...object, ...action.changes }
						: object
				),
			};
		default:
			return listing;
	}
}

/**
 * @param {WorkspaceListing} listing
 * @return {number} The page "Load more" asks for.
 */
export function nextListingPage(listing) {
	return listing.pages + 1;
}

/**
 * @param {WorkspaceListing} listing
 * @return {boolean} The subject has files past the loaded pages.
 */
export function hasMoreFiles(listing) {
	return listing.pages * WORKSPACE_PAGE_SIZE < listing.total;
}

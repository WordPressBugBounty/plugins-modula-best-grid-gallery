/**
 * The editor save's precondition (ADR 0059, amended 2026-11-19): each save
 * write sends the saved-state marker its changes are based on, and the server
 * refuses the write, storing nothing, when the document changed since (moved
 * photos, a Media Library add, another editor's save, Quick Edit).
 *
 * The header and the error code are the server's contract
 * (`Modula\V2\Gallery_Save_Precondition`).
 */

/** Request header carrying the marker. */
export const SAVED_STATE_HEADER = 'X-Modula-Saved-State';

/** Error code of a refused save write. */
export const SAVED_STATE_CONFLICT_CODE = 'modula_saved_state_conflict';

/**
 * @param {string|null|undefined} marker The saved-state marker the save is based on.
 * @return {Record<string, string>} Headers for the write: none without a marker (a never-saved document, or an editor without a recovery copy), so the server writes as before.
 */
export function savedStateRequestHeaders(marker) {
	if (typeof marker !== 'string' || marker === '') {
		return {};
	}
	return { [SAVED_STATE_HEADER]: marker };
}

/**
 * @param {unknown} error A save part's rejection (an `apiFetch` error body).
 * @return {boolean} Whether the server refused the write because the document changed since the editor loaded it.
 */
export function isSavedStateConflict(error) {
	return (
		Boolean(error) &&
		typeof error === 'object' &&
		error.code === SAVED_STATE_CONFLICT_CODE
	);
}

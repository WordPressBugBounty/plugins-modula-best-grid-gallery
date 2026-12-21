/**
 * The key a Bulk edit draft and its ticks use for a gallery row. Bulk edit is
 * Pro's (paid-code-to-pro 62); the key stays Lite's because Pro's Bulk edit
 * and its filters column (`bulkEditColumn`) read it from the settings editor
 * host, so both key the same row the same way.
 */

/**
 * Supports numeric attachment ids and string video template ids
 * (`video_template_N`).
 *
 * @param {Object|string|number|null|undefined} rowOrId A row, or its id.
 * @return {string} The key; empty for a row without an id.
 */
export function bulkEditRowKey(rowOrId) {
	if (rowOrId && typeof rowOrId === 'object') {
		return String(rowOrId.id ?? '').trim();
	}
	return String(rowOrId ?? '').trim();
}

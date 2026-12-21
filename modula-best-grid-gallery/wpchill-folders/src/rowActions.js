/**
 * Host action slots on organizer tree rows.
 * The library dispatches a custom event; it does not know host post types.
 */

export const ROW_ACTION_SLOT_MEDIA_FOLDER = 'media_folder';
export const ROW_ACTION_SLOT_REMOTE_PREFIX = 'remote_prefix';

export const ROW_ACTION_EVENT = 'wpchill-folders-row-action';

/**
 * @param {unknown} rowActions Boot `rowActions` map.
 * @param {string}  slot       media_folder or remote_prefix.
 * @return {Array<{ id: string, label: string }>}
 */
export function rowActionsForSlot(rowActions, slot) {
	if (!rowActions || typeof rowActions !== 'object') {
		return [];
	}
	const list = rowActions[slot];
	if (!Array.isArray(list)) {
		return [];
	}

	return list.filter(
		(action) =>
			action &&
			typeof action.id === 'string' &&
			action.id !== '' &&
			typeof action.label === 'string' &&
			action.label !== ''
	);
}

/**
 * @param {{ actionId: string, slot: string, targetId: string|number }} args Action click.
 * @return {{ actionId: string, slot: string, targetId: string|number }}
 */
export function rowActionEventDetail({ actionId, slot, targetId }) {
	return {
		actionId,
		slot,
		targetId,
	};
}

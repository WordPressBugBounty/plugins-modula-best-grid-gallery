/**
 * The gallery sort modes Lite presents (the canvas toolbar's Sort): the names
 * a gallery's `modulaSorting` can hold, the same keys as
 * `Gallery_Sorting::modes()`. Custom order (`manual`) is Lite's own; the
 * automatic modes' order comes from Pro through the `sortMode` editor slot
 * (ADR 0062 part 5, paid-code-to-pro 61). Recovery, Apply preset and the
 * preview store read these names whether or not Pro supplies the modes.
 */

/** @typedef {'manual'|'dateCreatedNew'|'dateCreatedOld'|'dateModifiedFirst'|'dateModifiedLast'|'titleAZ'|'titleZA'|'fileNameAZ'|'fileNameZA'|'random'} GallerySortMode */

/** Custom order: the order the author drags in the Reorder view. */
export const MANUAL_SORT_MODE = 'manual';

export const GALLERY_SORT_MODES = [
	MANUAL_SORT_MODE,
	'dateCreatedNew',
	'dateCreatedOld',
	'dateModifiedFirst',
	'dateModifiedLast',
	'titleAZ',
	'titleZA',
	'fileNameAZ',
	'fileNameZA',
	'random',
];

/**
 * @param {unknown} v
 * @return {v is GallerySortMode} Whether `v` names a gallery sort mode.
 */
export function isGallerySortMode(v) {
	return (
		typeof v === 'string' &&
		GALLERY_SORT_MODES.includes(/** @type {any} */ (v))
	);
}

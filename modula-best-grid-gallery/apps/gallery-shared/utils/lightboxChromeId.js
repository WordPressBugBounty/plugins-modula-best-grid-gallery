/**
 * Exact ids of the lightbox chromes that are not the default shell.
 *
 * Comparison does not trim. A padded id such as " framed " is not one of
 * these, so it stays the default lightbox chrome.
 *
 * @package
 */

/** @type {Set<string>} */
const NON_DEFAULT_LIGHTBOX_CHROME_IDS = new Set([
	'framed',
	'full-bleed',
	'detail',
]);

/**
 * Whether a saved chrome is exactly framed, full-bleed, or detail.
 *
 * @param {unknown} chrome Saved `lightbox.chrome` value.
 * @return {boolean} True only for those three ids.
 */
export function isNonDefaultLightboxChrome(chrome) {
	return NON_DEFAULT_LIGHTBOX_CHROME_IDS.has(chrome);
}

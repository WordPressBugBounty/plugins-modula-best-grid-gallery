/**
 * Lightbox chrome: the shell of one open.
 *
 * The library owns the shells and selects one from the id. The open-options
 * builder passes the id. `framed`, `full-bleed`, and `detail` have shells
 * here; any other id, including none, stays the default lightbox chrome.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { createDetailLightboxChrome } from './chrome/detail.js';
import { createFramedLightboxChrome } from './chrome/framed.js';
import { createFullBleedLightboxChrome } from './chrome/full-bleed.js';
import { lightboxChromeTexts } from './chrome/texts.js';

const FRAMED_CHROME_ID = 'framed';
const FULL_BLEED_CHROME_ID = 'full-bleed';
const DETAIL_CHROME_ID = 'detail';

/**
 * Toolbar keys a chrome draws itself. Each chrome here has its own
 * zero-padded counter, so the toolbar's counter is not a tool.
 */
const OWN_COUNTER_TOOLBAR_KEYS = ['counter'];

/**
 * The chromes Modula owns: the shell factory and the toolbar keys the shell
 * draws itself. An id that is not here keeps today's shell.
 *
 * @type {Record<string, {create: function(Object): Object, toolbarOmitKeys: string[]}>}
 */
const LIGHTBOX_CHROMES = {
	[FRAMED_CHROME_ID]: {
		create: createFramedLightboxChrome,
		toolbarOmitKeys: OWN_COUNTER_TOOLBAR_KEYS,
	},
	[FULL_BLEED_CHROME_ID]: {
		create: createFullBleedLightboxChrome,
		toolbarOmitKeys: OWN_COUNTER_TOOLBAR_KEYS,
	},
	[DETAIL_CHROME_ID]: {
		create: createDetailLightboxChrome,
		toolbarOmitKeys: OWN_COUNTER_TOOLBAR_KEYS,
	},
};

/**
 * @param {unknown} chromeId Id the open asked for.
 * @return {Object|null} The chrome's row, or null for an id Modula has no shell for.
 */
function lightboxChromeRow(chromeId) {
	if (
		typeof chromeId !== 'string' ||
		!Object.prototype.hasOwnProperty.call(LIGHTBOX_CHROMES, chromeId)
	) {
		return null;
	}
	return LIGHTBOX_CHROMES[chromeId];
}

/**
 * Toolbar keys the chrome draws itself, so the toolbar leaves them out. The
 * caller reads them before it builds the shell, to know whether any tool is
 * left for the shell's tools slot.
 *
 * @param {unknown} chromeId Id the open asked for.
 * @return {string[]} The keys, or none for an id Modula has no shell for.
 */
function lightboxChromeToolbarOmitKeys(chromeId) {
	const chrome = lightboxChromeRow(chromeId);
	return chrome ? [...chrome.toolbarOmitKeys] : [];
}

/**
 * The shell for a chrome id. `framed` is the framed lightbox chrome,
 * `full-bleed` is the full-bleed lightbox chrome, and `detail` is the detail
 * lightbox chrome. Any other id selects nothing here, and the open keeps the
 * default lightbox chrome.
 *
 * @param {unknown} chromeId Id the open asked for.
 * @param {Object}  details  Gallery name, count, and which regions are on.
 * @return {Object|null} The selected shell, or null so the open keeps today's shell.
 */
function selectLightboxChrome(chromeId, details = {}) {
	const chrome = lightboxChromeRow(chromeId);
	if (!chrome) {
		return null;
	}
	return chrome.create(details);
}

export {
	lightboxChromeTexts,
	lightboxChromeToolbarOmitKeys,
	selectLightboxChrome,
};

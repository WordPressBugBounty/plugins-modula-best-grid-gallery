/**
 * PostCSS prefix for lightbox vendor CSS under the lightbox CSS host.
 *
 * Same host as the classic lightbox CSS (`.modula-best-grid-gallery`), but
 * document-level selectors must not become impossible descendants:
 * - `:root` defaults → host (variables inherit into the lightbox)
 * - `html` / `body` scroll-lock rules → stay at document level
 *
 * @param {string} prefix
 * @param {string} selector
 * @param {string} prefixedSelector
 * @return {string}
 */
function transformLightboxVendorSelector(prefix, selector, prefixedSelector) {
	const trimmed = String(selector || '').trim();
	if (trimmed === ':root' || trimmed.startsWith(':root:')) {
		return prefix;
	}
	if (/^(html|body)([.\s:#\[\],>]|$)/.test(trimmed)) {
		return selector;
	}
	return prefixedSelector;
}

/**
 * @return {import('postcss').AcceptedPlugin}
 */
function createLightboxVendorPrefixPlugin() {
	// eslint-disable-next-line @typescript-eslint/no-var-requires -- webpack/CommonJS seam
	const prefixSelector = require('postcss-prefix-selector');
	return prefixSelector({
		prefix: '.modula-best-grid-gallery',
		transform: transformLightboxVendorSelector,
	});
}

module.exports = {
	transformLightboxVendorSelector,
	createLightboxVendorPrefixPlugin,
};

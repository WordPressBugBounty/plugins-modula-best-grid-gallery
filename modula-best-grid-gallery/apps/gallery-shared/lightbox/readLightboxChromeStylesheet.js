/**
 * Read one declaration from the compiled lightbox chrome stylesheet.
 *
 * Stacking and caption color live in `_modula-lightbox-v1.scss`. The open
 * options carry the shell; tests lock the rule the stylesheet actually emits.
 */

import path from 'path';

import postcss from 'postcss';
import sass from 'sass';

let compiledChromeStylesheet;

/**
 * @return {string} Expanded CSS for the lightbox chrome stylesheet.
 */
function chromeStylesheet() {
	if (!compiledChromeStylesheet) {
		compiledChromeStylesheet = sass.compile(
			path.join(__dirname, '_modula-lightbox-v1.scss'),
			{ style: 'expanded' }
		).css;
	}
	return compiledChromeStylesheet;
}

/**
 * A rule shared by several chromes lists one selector per chrome, so the
 * selector matches any member of the rule's selector list.
 *
 * @param {string} selector Rule selector, as Sass emits it.
 * @param {string} property CSS property.
 * @return {string|undefined} The value, when the rule sets it.
 */
export function stylesheetDeclaration(selector, property) {
	const root = postcss.parse(chromeStylesheet());
	let value;
	root.walkRules((rule) => {
		if (!rule.selectors.includes(selector)) {
			return;
		}
		rule.walkDecls(property, (decl) => {
			value = decl.value;
		});
	});
	return value;
}

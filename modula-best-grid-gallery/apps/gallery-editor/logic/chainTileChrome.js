/**
 * Tile chrome of the preview canvas, chained: what an editor slot entry draws
 * on a tile (`canvasOverlay`, ADR 0062 part 5) after what the chrome around
 * it draws.
 */
import { createElement, Fragment } from '@wordpress/element';

/**
 * @typedef {(itemData: Object) => import('react').ReactNode} TileChromeRenderer
 */

/**
 * @param {TileChromeRenderer|null} enclosing The chrome around the entry; null for none.
 * @param {TileChromeRenderer|null} own       The entry's chrome; null while it draws nothing.
 * @return {TileChromeRenderer|null} Both, enclosing first; null when neither draws.
 */
export function chainTileChrome(enclosing, own) {
	if (typeof own !== 'function') {
		return enclosing ?? null;
	}
	if (typeof enclosing !== 'function') {
		return own;
	}
	return (itemData) => {
		const outer = enclosing(itemData) ?? null;
		const inner = own(itemData) ?? null;
		if (outer === null || inner === null) {
			return outer ?? inner;
		}
		return createElement(Fragment, null, outer, inner);
	};
}

/**
 * @typedef {'before'|'inside'|'after'} DropPosition
 */

// The edge bands of a row that also takes `inside`: a quarter of its height
// at the top and at the bottom, as the media folder tree has always used.
const EDGE_BAND = 0.25;

/**
 * Where a drop lands on a row, from the pointer's height on it and the
 * positions the caller allows for this drag. With `inside`, the top and
 * bottom quarters are `before` and `after` (when allowed) and the rest is
 * `inside`; without it, the row splits at its middle. A row that allows one
 * position takes the drop there wherever the pointer is.
 *
 * @param {number}                          clientY Pointer height in the viewport.
 * @param {{ top: number, height: number }} rect    The row's box.
 * @param {DropPosition[]}                  allowed Positions this row takes for this drag.
 * @return {DropPosition|null} Where it lands, or null when the row takes no drop.
 */
export function dropPosition(clientY, rect, allowed) {
	if (0 === allowed.length) {
		return null;
	}
	const ratio = pointerRatio(clientY, rect);
	const allows = (position) => allowed.includes(position);

	if (allows('inside')) {
		if (allows('before') && ratio < EDGE_BAND) {
			return 'before';
		}
		if (allows('after') && ratio > 1 - EDGE_BAND) {
			return 'after';
		}

		return 'inside';
	}
	if (!allows('after')) {
		return 'before';
	}
	if (!allows('before')) {
		return 'after';
	}

	return ratio < 0.5 ? 'before' : 'after';
}

/**
 * @param {number}                          clientY
 * @param {{ top: number, height: number }} rect
 * @return {number} Pointer height on the row, 0 (top) to 1 (bottom); the middle for a row without height.
 */
function pointerRatio(clientY, rect) {
	if (rect.height <= 0) {
		return 0.5;
	}

	return Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
}

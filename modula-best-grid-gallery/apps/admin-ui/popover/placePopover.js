/** Space between the trigger and the panel. */
const GAP = 6;

/** Space the panel keeps from the edges of its bounds. */
const MARGIN = 8;

/**
 * @typedef {{ top: number, bottom: number, left: number, right: number }} Box
 */

/**
 * @typedef {Object} PopoverPlacement
 * @property {number}         top       The panel's top, in window coordinates.
 * @property {number}         left      The panel's left, in window coordinates.
 * @property {number}         maxHeight Room on the chosen side (when it slides, the frame's height); a taller panel scrolls inside.
 * @property {'bottom'|'top'} side      The side it opened on.
 * @property {boolean}        hidden    The trigger is out of sight (scrolled out of its bounds).
 */

/**
 * Where a popover panel sits, in window coordinates, inside `bounds`: the
 * part of the window its trigger can be seen in (the window, cut down to
 * the trigger's scroll containers). It opens on `side` of its trigger when
 * its content fits there, else on the other side when that fits, else on
 * the roomier side, and never taller than that side's room. `align` lines
 * up its start or end edge with the trigger's. When the trigger has
 * scrolled out of `bounds` the panel is `hidden`, as it would have been
 * clipped with it.
 *
 * With a `frame`, the panel takes its room and its edges from the frame
 * instead (a sidebar row menu: the window, past a short scrolling part with
 * other panels under it); `bounds` still decides when it hides.
 *
 * With `shift`, a panel that fits neither side but fits the frame slides
 * along it from the roomier side, over its own trigger, and stays whole (a
 * sidebar row menu from a row mid-window); it scrolls inside only when it
 * is taller than the frame, and then takes all of it.
 *
 * @param {Box}                                                                             anchor The trigger's client rect.
 * @param {{ width: number, height: number }}                                               size   The panel's natural size.
 * @param {Box}                                                                             bounds The visible area, in window coordinates.
 * @param {{ align?: 'start'|'end', side?: 'bottom'|'top', frame?: Box, shift?: boolean }} [prefer]
 * @return {PopoverPlacement} The panel's placement.
 */
export function placePopover(anchor, size, bounds, prefer = {}) {
	const {
		align = 'start',
		side = 'bottom',
		frame = bounds,
		shift = false,
	} = prefer;
	const room = {
		bottom: Math.max(0, frame.bottom - anchor.bottom - GAP - MARGIN),
		top: Math.max(0, anchor.top - frame.top - GAP - MARGIN),
	};
	const other = side === 'bottom' ? 'top' : 'bottom';
	let chosen = side;
	if (size.height > room[side]) {
		const otherFits = size.height <= room[other];
		chosen = otherFits || room[other] > room[side] ? other : side;
	}
	const wanted = align === 'end' ? anchor.right - size.width : anchor.left;
	const hidden =
		anchor.bottom <= bounds.top ||
		anchor.top >= bounds.bottom ||
		anchor.right <= bounds.left ||
		anchor.left >= bounds.right;
	const left = Math.max(
		frame.left + MARGIN,
		Math.min(wanted, frame.right - MARGIN - size.width)
	);

	if (shift && size.height > room[chosen]) {
		return {
			...slideAlongFrame(size.height, frame, chosen),
			left,
			side: chosen,
			hidden,
		};
	}

	const maxHeight = room[chosen];
	const height = Math.min(size.height, maxHeight);

	return {
		top:
			chosen === 'bottom'
				? anchor.bottom + GAP
				: anchor.top - GAP - height,
		left,
		maxHeight,
		side: chosen,
		hidden,
	};
}

/**
 * A panel too tall for either side of its trigger, kept whole inside the
 * frame: against the frame's foot when it opened below, its top when it
 * opened above. Taller than the frame, it fills it and scrolls inside.
 *
 * @param {number}         height The panel's natural height.
 * @param {Box}            frame
 * @param {'bottom'|'top'} side   The side it opened on.
 * @return {{ top: number, maxHeight: number }} Its top and its cap.
 */
function slideAlongFrame(height, frame, side) {
	const maxHeight = Math.max(0, frame.bottom - frame.top - 2 * MARGIN);
	const top =
		side === 'bottom' && height < maxHeight
			? frame.bottom - MARGIN - height
			: frame.top + MARGIN;

	return { top, maxHeight };
}

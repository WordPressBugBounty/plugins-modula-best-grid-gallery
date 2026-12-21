/**
 * The trigger's scroll containers: the panel stays inside what they show,
 * so it never covers the chrome around them (the top bar over the settings
 * panel). Clipping-only ancestors (a card's rounded `overflow: hidden`) do
 * not count; they are what the panel must escape.
 *
 * @param {Element} element The anchor.
 * @return {Element[]} Scrollable ancestors, nearest first.
 */
export function scrollContainersOf(element) {
	const view = element.ownerDocument.defaultView;
	const containers = [];
	for (
		let node = element.parentElement;
		node && node !== element.ownerDocument.body;
		node = node.parentElement
	) {
		const { overflowX, overflowY } = view.getComputedStyle(node);
		if (/auto|scroll/.test(`${overflowX} ${overflowY}`)) {
			containers.push(node);
		}
	}
	return containers;
}

/**
 * The custom property a host sets on an ancestor of a `boundary="window"`
 * trigger to say where the chrome fixed over the page ends (the Media
 * Library page: the admin bar's foot), so the panel may rise to it.
 */
export const FRAME_TOP_PROPERTY = '--modula-admin-popover-top';

/**
 * Where the host's fixed chrome ends, from `FRAME_TOP_PROPERTY` as the
 * trigger inherits it. Only a plain pixel length counts (a `var()` of one
 * arrives resolved; `calc()` does not); unset or anything else is null, and
 * the panel keeps to its scroll containers' top.
 *
 * @param {Element} element The anchor.
 * @return {number|null} Window y, or null when the host declares none.
 */
export function declaredFrameTop(element) {
	const value = element.ownerDocument.defaultView
		.getComputedStyle(element)
		.getPropertyValue(FRAME_TOP_PROPERTY);
	const match = /^\s*(\d+(?:\.\d+)?)px\s*$/.exec(value);
	return match ? Number(match[1]) : null;
}

/**
 * The attribute a host sets on an ancestor of a `boundary="window"` trigger
 * that is a layer under chrome it cannot measure in a stylesheet (the media
 * modal's folders column: the modal's tabs above it and its toolbar below
 * paint over it). The panel then stays between that element's top and foot.
 */
export const POPOVER_FRAME_ATTRIBUTE = 'data-modula-popover-frame';

/**
 * The top and foot of the nearest ancestor that declares itself the frame
 * (`POPOVER_FRAME_ATTRIBUTE`), or null when none does.
 *
 * @param {Element} element The anchor.
 * @return {{ top: number, bottom: number }|null} Window y of its edges.
 */
export function declaredFrameEdges(element) {
	const host = element.closest(`[${POPOVER_FRAME_ATTRIBUTE}]`);
	if (!host) {
		return null;
	}
	const { top, bottom } = host.getBoundingClientRect();
	return { top, bottom };
}

/**
 * Whether the container's content is taller than its box. CSS turns a lone
 * `overflow-x: auto` (a table that scrolls sideways on narrow windows) into
 * `auto` on both axes, so the computed style cannot tell a sideways-only
 * scroller from one that scrolls up and down; its content can.
 *
 * @param {Element} container
 * @return {boolean} True when it scrolls up and down.
 */
function scrollsVertically(container) {
	return container.scrollHeight > container.clientHeight;
}

/**
 * The part of the window the trigger can be seen in: the window without its
 * scrollbars, cut down to each scroll container's box. A container sets the
 * top and bottom only when it scrolls up and down: one that cannot never
 * moves the trigger out of sight vertically, and its foot is just where the
 * page's content ends (a two-row listing), not chrome to stay off.
 *
 * @param {Element[]} containers
 * @param {Document}  doc
 * @return {import('./placePopover').Box} Bounds in window coordinates.
 */
export function visibleBounds(containers, doc) {
	const bounds = {
		top: 0,
		left: 0,
		right: doc.documentElement.clientWidth,
		bottom: doc.documentElement.clientHeight,
	};
	for (const container of containers) {
		const box = container.getBoundingClientRect();
		bounds.left = Math.max(bounds.left, box.left);
		bounds.right = Math.min(bounds.right, box.right);
		if (!scrollsVertically(container)) {
			continue;
		}
		bounds.top = Math.max(bounds.top, box.top);
		bounds.bottom = Math.min(bounds.bottom, box.bottom);
	}
	return bounds;
}

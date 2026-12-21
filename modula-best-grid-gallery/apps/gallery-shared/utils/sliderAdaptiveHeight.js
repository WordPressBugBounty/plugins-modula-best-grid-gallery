/**
 * Slider "Height follows slide": the viewport height of the selected slide.
 *
 * The carousel measures the selected slides with `getBoundingClientRect` on every
 * render, so a transform on a slide skews it: a slide playing its Motion
 * entrance (Rise scales the tile to .96) measures short while the track
 * tweens, and the viewport keeps that height once the tween settles. These
 * helpers measure the layout box instead, which no transform changes.
 *
 * The carousel also measures only the slide's last child. A slide with its
 * caption below the image (captions.contentPlacement = below-image) holds the
 * image area and then the caption, so that measure is the caption alone and
 * the viewport collapses to a strip. These helpers add up every child that
 * takes room in the slide.
 *
 * @package
 */

/**
 * Edges added to a content-box `height` to get the border box.
 */
const CONTENT_BOX_EDGES = [
	'paddingTop',
	'paddingBottom',
	'borderTopWidth',
	'borderBottomWidth',
];

/**
 * @param {CSSStyleDeclaration} style
 * @param {string[]}            edges Style properties holding pixel lengths.
 * @return {number} Their sum in pixels.
 */
function sumEdges(style, edges) {
	return edges.reduce((sum, edge) => sum + (parseFloat(style[edge]) || 0), 0);
}

/**
 * Border-box layout height of an element, unaffected by transforms on it or
 * its ancestors. Read from the computed height so fractional heights survive
 * (`offsetHeight` rounds, which would clip a fraction of a pixel off the
 * slide).
 *
 * @param {HTMLElement}         el
 * @param {CSSStyleDeclaration} style Its computed style.
 * @return {number} Height in pixels, 0 when it has no box.
 */
function borderBoxLayoutHeight(el, style) {
	const height = parseFloat(style.height);
	// `auto` (no box, or an inline box): only the rounded offset height is known.
	if (!Number.isFinite(height)) {
		return el.offsetHeight || 0;
	}
	if (style.boxSizing === 'border-box') {
		return height;
	}
	return height + sumEdges(style, CONTENT_BOX_EDGES);
}

/**
 * Whether a computed style puts its element in the slide's flow. Positioned
 * chrome (the link, the editor's admin mount, share buttons) lies over the
 * image and adds no height.
 *
 * @param {CSSStyleDeclaration} style
 * @return {boolean} True when the element takes room in the flow.
 */
function takesRoomInFlow(style) {
	return (
		style.display !== 'none' &&
		style.position !== 'absolute' &&
		style.position !== 'fixed'
	);
}

/**
 * The boxes a slide's height is measured from: its in-flow children, or the
 * slide itself when it has no child. Whoever watches the height for changes
 * (a ResizeObserver) watches these.
 *
 * @param {HTMLElement} slideEl
 * @return {HTMLElement[]} The boxes, in document order.
 */
export function measuredSlideBoxes(slideEl) {
	if (!slideEl.firstElementChild) {
		return [slideEl];
	}
	return [...slideEl.children].filter((child) =>
		takesRoomInFlow(window.getComputedStyle(child))
	);
}

/**
 * Layout height of a slide's content: its in-flow children with their
 * vertical margins (the slide is a flex column, so margins do not collapse),
 * plus the slide's own padding and border. A slide with no child measures
 * its own box.
 *
 * @param {HTMLElement} slideEl
 * @return {number} Height in pixels, 0 when nothing in it has a box.
 */
export function slideLayoutHeight(slideEl) {
	if (!slideEl.firstElementChild) {
		return borderBoxLayoutHeight(slideEl, window.getComputedStyle(slideEl));
	}
	let contentHeight = 0;
	for (const child of measuredSlideBoxes(slideEl)) {
		const style = window.getComputedStyle(child);
		contentHeight +=
			borderBoxLayoutHeight(child, style) +
			sumEdges(style, ['marginTop', 'marginBottom']);
	}
	if (contentHeight <= 0) {
		return 0;
	}
	return (
		contentHeight +
		sumEdges(window.getComputedStyle(slideEl), CONTENT_BOX_EDGES)
	);
}

/**
 * Sizes the viewport to the tallest slide of the selected page, as the
 * carousel's own adaptive height does, from layout heights. Leaves the height
 * alone when no selected slide has a box yet.
 *
 * @param {*} api Carousel instance.
 */
export function syncSliderAdaptiveHeight(api) {
	const viewport = api.getViewport?.();
	const slides = api.getPage?.()?.slides;
	if (!viewport || !Array.isArray(slides)) {
		return;
	}
	const height = slides.reduce(
		(tallest, slide) =>
			slide?.el
				? Math.max(tallest, slideLayoutHeight(slide.el))
				: tallest,
		0
	);
	if (height > 0) {
		viewport.style.height = `${height}px`;
	}
}

/**
 * Legacy Fancybox DOM names kept on nodes for backward-compatible CSS.
 *
 * Modula source uses `own`. Templates and classList writes also apply
 * `legacy` so existing selectors (gallery-shared, classic, third parties)
 * keep matching. This file is the only place in v1 that spells the old names.
 *
 * Modified and maintained by Modula (WPChill).
 */

/**
 * @typedef {{own: string, legacy: string}} DomClassPair
 */

/** @type {Record<string, DomClassPair>} */
const CLASS = {
	dialog: {
		own: 'modula-lightbox__dialog',
		legacy: 'fancybox__dialog',
	},
	container: {
		own: 'modula-lightbox__container',
		legacy: 'fancybox__container',
	},
	backdrop: {
		own: 'modula-lightbox__backdrop',
		legacy: 'fancybox__backdrop',
	},
	lightboxCarousel: {
		own: 'modula-lightbox__carousel',
		legacy: 'fancybox__carousel',
	},
	lightboxViewport: {
		own: 'modula-lightbox__viewport',
		legacy: 'fancybox__viewport',
	},
	lightboxSlide: {
		own: 'modula-lightbox__slide',
		legacy: 'fancybox__slide',
	},
	lightboxThumbs: {
		own: 'modula-lightbox__thumbs',
		legacy: 'fancybox__thumbs',
	},
	lightboxGrid: {
		own: 'modula-lightbox__grid',
		legacy: 'fancybox__grid',
	},
	lightboxColumn: {
		own: 'modula-lightbox__column',
		legacy: 'fancybox__column',
	},
	lightboxSidebar: {
		own: 'modula-lightbox__sidebar',
		legacy: 'fancybox__sidebar',
	},
	lightboxFooter: {
		own: 'modula-lightbox__footer',
		legacy: 'fancybox__footer',
	},
	rootHtml: {
		own: 'with-modula-lightbox',
		legacy: 'with-fancybox',
	},
	button: {
		own: 'modula-lightbox__button',
		legacy: 'f-button',
	},
	spinner: {
		own: 'modula-lightbox__spinner',
		legacy: 'f-spinner',
	},
	counter: {
		own: 'modula-lightbox__counter',
		legacy: 'f-counter',
	},
	caption: {
		own: 'modula-lightbox__caption',
		legacy: 'f-caption',
	},
	html: {
		own: 'modula-lightbox__html',
		legacy: 'f-html',
	},
	iframe: {
		own: 'modula-lightbox__iframe',
		legacy: 'f-iframe',
	},
	html5video: {
		own: 'modula-lightbox__html5video',
		legacy: 'f-html5video',
	},
	lazyload: {
		own: 'modula-lightbox__lazyload',
		legacy: 'f-lazyload',
	},
	progressbar: {
		own: 'modula-lightbox__progressbar',
		legacy: 'f-progressbar',
	},
	carousel: {
		own: 'modula-carousel',
		legacy: 'f-carousel',
	},
	carouselViewport: {
		own: 'modula-carousel__viewport',
		legacy: 'f-carousel__viewport',
	},
	carouselSlide: {
		own: 'modula-carousel__slide',
		legacy: 'f-carousel__slide',
	},
	carouselToolbar: {
		own: 'modula-carousel__toolbar',
		legacy: 'f-carousel__toolbar',
	},
	carouselToolbarColumn: {
		own: 'modula-carousel__toolbar__column',
		legacy: 'f-carousel__toolbar__column',
	},
	carouselDots: {
		own: 'modula-carousel__dots',
		legacy: 'f-carousel__dots',
	},
	carouselDot: {
		own: 'modula-carousel__dot',
		legacy: 'f-carousel__dot',
	},
	thumbs: {
		own: 'modula-thumbs',
		legacy: 'f-thumbs',
	},
	thumbsViewport: {
		own: 'modula-thumbs__viewport',
		legacy: 'f-thumbs__viewport',
	},
	thumbsSlide: {
		own: 'modula-thumbs__slide',
		legacy: 'f-thumbs__slide',
	},
	panzoom: {
		own: 'modula-panzoom',
		legacy: 'f-panzoom',
	},
	panzoomWrapper: {
		own: 'modula-panzoom__wrapper',
		legacy: 'f-panzoom__wrapper',
	},
	panzoomContent: {
		own: 'modula-panzoom__content',
		legacy: 'f-panzoom__content',
	},
	panzoomViewport: {
		own: 'modula-panzoom__viewport',
		legacy: 'f-panzoom__viewport',
	},
	panzoomProtected: {
		own: 'modula-panzoom__protected',
		legacy: 'f-panzoom__protected',
	},
	zoomable: {
		own: 'modula-zoomable',
		legacy: 'f-zoomable',
	},
	fadeIn: {
		own: 'modula-lightbox-fadeIn',
		legacy: 'f-fadeIn',
	},
	fadeOut: {
		own: 'modula-lightbox-fadeOut',
		legacy: 'f-fadeOut',
	},
	crossfadeIn: {
		own: 'modula-lightbox-crossfadeIn',
		legacy: 'f-crossfadeIn',
	},
	crossfadeOut: {
		own: 'modula-lightbox-crossfadeOut',
		legacy: 'f-crossfadeOut',
	},
	slideIn: {
		own: 'modula-lightbox-slideIn',
		legacy: 'f-slideIn',
	},
	slideOut: {
		own: 'modula-lightbox-slideOut',
		legacy: 'f-slideOut',
	},
	zoomInUp: {
		own: 'modula-lightbox-zoomInUp',
		legacy: 'f-zoomInUp',
	},
	zoomOutDown: {
		own: 'modula-lightbox-zoomOutDown',
		legacy: 'f-zoomOutDown',
	},
	throwOutUp: {
		own: 'modula-lightbox-throwOutUp',
		legacy: 'f-throwOutUp',
	},
	throwOutDown: {
		own: 'modula-lightbox-throwOutDown',
		legacy: 'f-throwOutDown',
	},
	panzoomFullscreenHtml: {
		own: 'with-modula-panzoom-in-fullscreen',
		legacy: 'with-panzoom-in-fullscreen',
	},
};

/** @type {Map<string, DomClassPair>} */
const OWN_TO_PAIR = new Map(
	Object.values(CLASS).map((pair) => [pair.own, pair])
);

/** @type {Map<string, DomClassPair>} */
const NAME_TO_PAIR = new Map(
	Object.values(CLASS).flatMap((pair) => [
		[pair.own, pair],
		[pair.legacy, pair],
	])
);

/**
 * Space-separated own + legacy class names for templates and classList writes.
 *
 * @param {keyof typeof CLASS} key
 * @return {string}
 */
function classes(key) {
	const entry = CLASS[key];
	return `${entry.own} ${entry.legacy}`;
}

/**
 * Class name Modula JS and CSS use for queries and contains checks.
 *
 * @param {keyof typeof CLASS} key
 * @return {string}
 */
function ownClass(key) {
	return CLASS[key].own;
}

/**
 * Legacy class kept on the node for external CSS.
 *
 * @param {keyof typeof CLASS} key
 * @return {string}
 */
function legacyClass(key) {
	return CLASS[key].legacy;
}

/**
 * Expand Modula own class tokens to own + legacy for DOM writes.
 * Unknown tokens pass through unchanged.
 *
 * @param {string} classNames
 * @return {string[]}
 */
function expandClassNames(classNames = '') {
	const expanded = [];
	for (const className of String(classNames).split(/\s+/)) {
		if (!className) {
			continue;
		}
		const pair = OWN_TO_PAIR.get(className);
		if (pair) {
			expanded.push(pair.own, pair.legacy);
			continue;
		}
		expanded.push(className);
	}
	return expanded;
}

/**
 * CSS selector that matches either the Modula or the legacy class.
 * A string second argument is a class modifier on both sides
 * (e.g. `is-hiding` → `.own.is-hiding, .legacy.is-hiding`).
 * An object may set `ancestor`, `modifier`, and/or `descendant` on each
 * side so comma lists stay valid.
 *
 * @param {keyof typeof CLASS} key
 * @param {string|{ancestor?: string, modifier?: string, descendant?: string}} [options]
 * @return {string}
 */
function selectorFor(key, options = '') {
	const entry = CLASS[key];
	let ancestor = '';
	let modifier = '';
	let descendant = '';
	if (typeof options === 'string') {
		modifier = options;
	} else if (options && typeof options === 'object') {
		ancestor = options.ancestor || '';
		modifier = options.modifier || '';
		descendant = options.descendant || '';
	}
	const prefix = ancestor ? `${String(ancestor).trim()} ` : '';
	const suffix = modifier ? `.${String(modifier).replace(/^\./, '')}` : '';
	const nested = descendant
		? ` ${String(descendant).replace(/^\s+/, '')}`
		: '';
	return `${prefix}.${entry.own}${suffix}${nested}, ${prefix}.${entry.legacy}${suffix}${nested}`;
}

/**
 * CSS selector for one class name (an option value such as
 * `classes.slide`) that also matches its twin: `modula-carousel__slide`
 * and `f-carousel__slide` both give `.modula-carousel__slide, .f-carousel__slide`.
 * Lookups need both because markup the carousel did not write may carry
 * only the legacy class (released Pro checks and emits `f-carousel__slide`).
 * A name with no twin gives `.name`.
 *
 * @param {string} className Own or legacy class name.
 * @return {string} Selector list matching the name and its twin.
 */
function selectorForClassName(className) {
	const pair = NAME_TO_PAIR.get(className);
	if (!pair) {
		return `.${className}`;
	}
	return `.${pair.own}, .${pair.legacy}`;
}

/**
 * True when the element carries the Modula class or its legacy twin.
 *
 * @param {Element|null|undefined} element
 * @param {keyof typeof CLASS} key
 * @return {boolean}
 */
function elementHasClass(element, key) {
	if (!element || !element.classList) {
		return false;
	}
	const entry = CLASS[key];
	return (
		element.classList.contains(entry.own) ||
		element.classList.contains(entry.legacy)
	);
}

/**
 * Attributes that stay on the public trigger/DOM contract.
 */
const ATTR = {
	group: 'data-fancybox',
	close: 'data-fancybox-close',
	page: 'data-fancybox-page',
	pages: 'data-fancybox-pages',
	index: 'data-fancybox-index',
	delegate: 'data-fancybox-delegate',
};

/**
 * CSS custom properties Modula writes. Readers fall back to the legacy
 * `--f-*` / `--fancybox-*` name when gallery-shared or a theme sets that.
 */
const CSS_VAR = {
	dragOpacity: '--modula-lightbox-drag-opacity',
	dragOffset: '--modula-lightbox-drag-offset',
	carouselGap: '--modula-lightbox-carousel-gap',
	carouselGapLegacy: '--f-carousel-gap',
	scrollbarCompensate: '--modula-lightbox-scrollbar-compensate',
	bodyMargin: '--modula-lightbox-body-margin',
	thumbPrefix: '--modula-lightbox-thumb-',
	thumbPrefixLegacy: '--f-thumb-',
};

/**
 * Read a Modula custom property, then its legacy twin.
 *
 * @param {CSSStyleDeclaration} style
 * @param {string} modulaName
 * @param {string} legacyName
 * @return {string}
 */
function readCssVar(style, modulaName, legacyName) {
	return (
		style.getPropertyValue(modulaName).trim() ||
		style.getPropertyValue(legacyName).trim()
	);
}

export {
	ATTR,
	CLASS,
	CSS_VAR,
	classes,
	elementHasClass,
	expandClassNames,
	legacyClass,
	ownClass,
	readCssVar,
	selectorFor,
	selectorForClassName,
};

/**
 * Lite's carousel for a layout Pro compiles (ADR 0062 part 3).
 *
 * Pro has no second copy: that would duplicate the carousel the
 * lightbox already ships. The host offers it lazily, so a page without a
 * carousel layout loads neither the carousel nor its stylesheet.
 *
 * @package
 */

/**
 * @return {Promise<{ Carousel: Function, Autoplay: Object, Arrows: Object, Lazyload: Object, Thumbs: Object, Dots: Object }>}
 *     The carousel and its plugins, after the carousel stylesheet loaded.
 */
export function loadFancyappsCarousel() {
	return import(
		/* webpackChunkName: "fancyapps-carousel" */ './fancyappsCarouselRuntime'
	);
}

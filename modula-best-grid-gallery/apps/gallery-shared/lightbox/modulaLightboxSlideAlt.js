/**
 * The image alt of a Modula lightbox slide.
 *
 * Lightbox v6's Zoomable sets the image alt to `slide.alt || slide.caption`,
 * so an image without alt text would announce the caption's HTML. Each slide
 * carries its plain alt (`withModulaLightboxSlideAlt`), and the image gets it
 * once Lightbox attaches the slide (`applyModulaLightboxSlideAlt`).
 *
 * @package
 */

import { lightboxImageAlt } from '../utils/lightboxImageAlt';
import { selectorFor } from './lightboxDomNames';

/**
 * @param {{ alt?: unknown, opts?: { alt?: unknown } }} link Slide as the gallery builds it.
 * @return {Object} The slide with its plain alt, top level (where Lightbox reads it) and in `opts`; '' without one.
 */
export function withModulaLightboxSlideAlt(link) {
	const alt = lightboxImageAlt(link.opts?.alt ?? link.alt);
	return { ...link, alt, opts: { ...(link.opts || {}), alt } };
}

/**
 * For Lightbox's `Carousel.attachSlideEl`, which runs after Zoomable built
 * the slide's image. Panzoom may already have put its `is-clone` copy before
 * the image, so both get the alt.
 *
 * @param {{ el?: HTMLElement, alt?: unknown }} slide Lightbox slide.
 */
export function applyModulaLightboxSlideAlt(slide) {
	// The Modula class or its legacy twin: an image may carry either alone.
	const images =
		slide?.el?.querySelectorAll?.(selectorFor('panzoomContent')) || [];
	const alt = typeof slide?.alt === 'string' ? slide.alt : '';
	for (const image of images) {
		image.setAttribute('alt', alt);
	}
}

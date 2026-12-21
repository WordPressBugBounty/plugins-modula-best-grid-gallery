/**
 * The caption height of a Modula lightbox slide, for its stylesheet.
 *
 * A captioned image slide gives the caption its text's height and the image
 * the rest (`_modula-lightbox-v1.scss`). The caption is as wide as the image,
 * so its height depends on the image's size and the image's size on its
 * height. Left to CSS alone, each browser engine settles that differently
 * (Firefox drew the image over the caption, WebKit a caption wider than the
 * image), so the height is measured here and the stylesheet sizes both from
 * it. Without the property the stylesheet falls back to a fixed split.
 *
 * @package
 */

export const MODULA_LIGHTBOX_CAPTION_HEIGHT_PROPERTY =
	'--modula-lightbox-caption-height';

const CAPTION_SELECTOR = ':scope > .modula-lightbox__caption';

/*
 * A narrower image wraps the caption to more lines, which narrows the image
 * again. The height only grows and the stylesheet caps it, so this settles in
 * two or three passes.
 */
const MAX_FIT_PASSES = 4;

/*
 * `scrollHeight` is rounded, so it can be a fraction of a pixel under the
 * text's height. A caption that short would scroll by that fraction and show
 * the fade the stylesheet gives a scrolling caption.
 */
const ROUNDING_SLACK = 1;

/**
 * Measures the slide's caption and writes its height on the slide. Starts
 * from 0, where the stylesheet gives the image the whole slide height, and
 * grows the height until the caption's text fits at the image's width.
 *
 * @param {HTMLElement|null|undefined} slideEl Lightbox slide element.
 */
export function fitModulaLightboxCaptionHeight(slideEl) {
	if (!slideEl?.style) {
		return;
	}
	const captionEl = slideEl.querySelector(CAPTION_SELECTOR);
	if (!captionEl) {
		slideEl.style.removeProperty(MODULA_LIGHTBOX_CAPTION_HEIGHT_PROPERTY);
		return;
	}

	let height = 0;
	for (let pass = 0; pass < MAX_FIT_PASSES; pass++) {
		slideEl.style.setProperty(
			MODULA_LIGHTBOX_CAPTION_HEIGHT_PROPERTY,
			`${height}px`
		);
		// The text's height at the caption's current width, whatever its box.
		const neededHeight = captionEl.scrollHeight + ROUNDING_SLACK;
		if (neededHeight <= height) {
			return;
		}
		height = neededHeight;
	}
	slideEl.style.setProperty(
		MODULA_LIGHTBOX_CAPTION_HEIGHT_PROPERTY,
		`${height}px`
	);
}

/**
 * Keeps the caption height of one lightbox's slides current: measured when a
 * slide is attached, when its content is ready (the image's size is known)
 * and when the slide's own size changes (window, thumbnail strip, comments
 * sidebar, fullscreen, the editor preview's device frames). Writing the
 * property does not change the slide's size, so the observer does not feed
 * itself.
 *
 * @return {{ attach: (slide: { el?: HTMLElement }) => void, refresh: (slide: { el?: HTMLElement }) => void, detach: (slide: { el?: HTMLElement }) => void, disconnect: () => void }} Handlers for Lightbox's slide events and its `destroy`.
 */
export function createModulaLightboxCaptionHeight() {
	const observer =
		typeof ResizeObserver === 'function'
			? new ResizeObserver((entries) => {
					for (const entry of entries) {
						fitModulaLightboxCaptionHeight(entry.target);
					}
				})
			: null;

	return {
		attach(slide) {
			if (!slide?.el) {
				return;
			}
			fitModulaLightboxCaptionHeight(slide.el);
			observer?.observe(slide.el);
		},
		refresh(slide) {
			fitModulaLightboxCaptionHeight(slide?.el);
		},
		detach(slide) {
			if (!slide?.el) {
				return;
			}
			observer?.unobserve(slide.el);
			slide.el.style.removeProperty(
				MODULA_LIGHTBOX_CAPTION_HEIGHT_PROPERTY
			);
		},
		disconnect() {
			observer?.disconnect();
		},
	};
}

/**
 * Carousel plugin: the previous and next arrow buttons.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { addClass } from '../../utils/addClass.js';
import { isPlainObject } from '../../utils/isPlainObject.js';
import { stringToHtml } from '../../utils/strToHtml.js';
import { toggleClass } from '../../utils/toggleClass.js';

import { classes } from '../../compat/legacyDom.js';
const SVG_OPEN_TAG =
	'<svg width="24" height="24" viewBox="0 0 24 24" tabindex="-1">';
const SVG_CLOSE_TAG = '</svg>';
const DEFAULT_OPTIONS = {
	prevTpl: SVG_OPEN_TAG + '<path d="M15 3l-9 9 9 9"></path>' + SVG_CLOSE_TAG,
	nextTpl: SVG_OPEN_TAG + '<path d="M9 3l9 9-9 9"></path>' + SVG_CLOSE_TAG,
};
const Arrows = () => {
	let carousel, prevButton, nextButton;
	function createButton(direction) {
		const options = (function () {
				const userOptions = carousel?.getOptions().Arrows;
				return isPlainObject(userOptions)
					? { ...DEFAULT_OPTIONS, ...userOptions }
					: DEFAULT_OPTIONS;
			})(),
			buttonHtml =
				`<button data-carousel-go-${direction} tabindex="0" class="${classes('button')} is-arrow is-${direction}" title="{{${direction.toUpperCase()}}}">` +
				options[`${direction}Tpl`] +
				'</button>',
			button = stringToHtml(carousel.localize(buttonHtml)) || void 0;
		if (button) {
			addClass(button, options[`${direction}Class`]);
		}
		return button;
	}
	function removeArrows() {
		prevButton?.remove();
		prevButton = void 0;
		nextButton?.remove();
		nextButton = void 0;
		carousel?.getContainer()?.classList.remove('has-arrows');
	}
	function refreshArrows() {
		if (
			!carousel ||
			!1 === carousel.getOptions().Arrows ||
			carousel.getPages().length <= 1
		) {
			removeArrows();
			return;
		}
		if (carousel) {
			const viewport = carousel.getViewport();
			if (viewport) {
				if (!prevButton) {
					prevButton = createButton('prev');
					if (prevButton) {
						viewport.insertAdjacentElement(
							'beforebegin',
							prevButton
						);
					}
				}
				if (!nextButton) {
					nextButton = createButton('next');
					if (nextButton) {
						viewport.insertAdjacentElement('afterend', nextButton);
					}
				}
				toggleClass(carousel.getContainer(), 'has-arrows', !0);
			}
		}
		if (carousel) {
			prevButton?.toggleAttribute('aria-disabled', !carousel.canGoPrev());
			nextButton?.toggleAttribute('aria-disabled', !carousel.canGoNext());
		}
	}
	return {
		init(carouselInstance) {
			carousel = carouselInstance.on(
				['change', 'refresh'],
				refreshArrows
			);
		},
		destroy() {
			removeArrows();
			carousel?.off(['change', 'refresh'], refreshArrows);
			carousel = void 0;
		},
	};
};

export { Arrows };

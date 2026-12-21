/**
 * Carousel core: slide creation, attachment, detachment, filtering, captions,
 * loading/error display and HTML content rendering.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { isString } from '../../utils/isString.js';
import { getDirectChildren } from '../../utils/getDirectChildren.js';
import { addClass } from '../../utils/addClass.js';
import { removeClass } from '../../utils/removeClass.js';
import { stringToHtml } from '../../utils/strToHtml.js';

import {
	elementHasClass,
	ownClass,
	selectorFor,
	selectorForClassName,
} from '../../compat/legacyDom.js';
/**
 * Install slide management functions onto the host.
 *
 * @param {object} host Shared carousel host object.
 */
function installSlides(host) {
	host.createSlide = function createSlide(slideData) {
		if (isString(slideData) || slideData instanceof HTMLElement) {
			slideData = { html: slideData };
		}
		return {
			index: -1,
			el: undefined,
			class: '',
			isVirtual: true,
			dim: 0,
			pos: 0,
			offset: 0,
			html: '',
			src: '',
			...slideData,
		};
	};

	host.renderHtmlContent = function renderHtmlContent(slide) {
		const slideElement = slide.el;
		if (!slide || !slideElement) {
			return;
		}
		const htmlElement = slide.html
			? slide.html instanceof HTMLElement
				? slide.html
				: stringToHtml(slide.html)
			: undefined;
		if (htmlElement) {
			addClass(htmlElement, ownClass('html'));
			slide.htmlEl = htmlElement;
			addClass(slideElement, 'has-html');
			slideElement.append(htmlElement);
			host.emit('contentReady', slide);
		}
	};

	host.attachSlideElement = function attachSlideElement(slide) {
		if (!host.viewport || !slide) {
			return;
		}
		const slideElement = slide.el;
		if (!slideElement) {
			return;
		}

		slideElement.setAttribute('index', slide.index + '');

		if (slideElement.parentElement !== host.viewport) {
			let nextElement;
			addClass(slideElement, host.options.classes.slide);
			addClass(slideElement, slide.class);
			host.updateCaption(slide);

			for (const otherSlide of host.slides) {
				if (otherSlide.index > slide.index) {
					nextElement = otherSlide.el;
					break;
				}
			}
			host.viewport.insertBefore(
				slideElement,
				nextElement && host.viewport.contains(nextElement)
					? nextElement
					: null
			);
			host.emit('attachSlideEl', slide);
		}

		host.updateSlideIndexLabels(slide);
		return slideElement;
	};

	host.detachSlideElement = function detachSlideElement(slide) {
		const slideElement = slide?.el;
		if (slideElement) {
			slideElement.remove();
			host.clearTransition(slideElement);
			host.emit('detachSlideEl', slide);
		}
	};

	host.updateSlideIndexes = function updateSlideIndexes() {
		for (let index = 0; index < host.slides.length; index++) {
			const slide = host.slides[index];
			const slideElement = slide.el;
			if (slideElement) {
				if (slide.index !== index) {
					host.clearTransition(slideElement);
				}
				slideElement.setAttribute('index', `${index}`);
			}
			slide.index = index;
		}
	};

	host.applyFilter = function applyFilter(selector = '*') {
		const matchingSlides = [];
		for (const slide of host.slides) {
			if (
				'*' === selector ||
				(slide.class && slide.class.includes(selector)) ||
				(slide.el && slide.el?.classList.contains(selector))
			) {
				matchingSlides.push(slide);
			}
		}
		host.previousPageIndex = undefined;
		host.filterSelector = selector;
		host.filteredSlides = [...matchingSlides];
	};

	host.addSlides = function addSlides(oneOrMoreSlides, position) {
		const newSlides = [];
		const items = Array.isArray(oneOrMoreSlides)
			? oneOrMoreSlides
			: [oneOrMoreSlides];
		for (const slideData of items) {
			const slide = host.createSlide({ ...slideData, isVirtual: true });
			if (!slide.el) {
				slide.el = document.createElement('div');
			}
			host.emit('createSlide', slide);
			newSlides.push(slide);
		}
		host.slides.splice(
			position === undefined ? host.slides.length : position,
			0,
			...newSlides
		);
		host.updateSlideIndexes();
		for (const slide of newSlides) {
			host.emit('addSlide', slide);
			host.renderHtmlContent(slide);
		}
		host.applyFilter(host.filterSelector);
		return newSlides;
	};

	host.hideLoading = function hideLoading(slide) {
		const slideElement = slide.el;
		if (slideElement) {
			slideElement.querySelector(selectorFor('spinner'))?.remove();
		}
	};

	host.hideError = function hideError(slide) {
		const slideElement = slide.el;
		if (slideElement) {
			slideElement
				.querySelector(selectorFor('html', 'is-error'))
				?.remove();
			removeClass(slideElement, 'has-error');
		}
	};

	host.updateCaption = function updateCaption(slide) {
		if (!slide) {
			slide = host.pages[host.currentPageIndex]?.slides[0];
		}
		const slideElement = slide?.el;
		if (!slideElement) {
			return;
		}

		let caption = host.getOption('formatCaption', slide);
		if (caption === undefined) {
			caption = slide.caption;
		}
		caption = caption || '';

		const captionContainer = host.getOption('captionEl');
		if (captionContainer && captionContainer instanceof HTMLElement) {
			if (slide.index !== host.currentPageIndex) {
				return;
			}
			if (isString(caption)) {
				captionContainer.innerHTML = host.localize(caption + '');
			}
			if (caption instanceof HTMLElement) {
				if (caption.parentElement === captionContainer) {
					return;
				}
				captionContainer.innerHTML = '';
				if (caption.parentElement) {
					caption = caption.cloneNode(true);
				}
				captionContainer.append(caption);
			}
			return;
		}

		if (!caption) {
			return;
		}

		let captionElement =
			slide.captionEl ||
			slideElement.querySelector(selectorFor('caption'));
		if (
			!captionElement &&
			caption instanceof HTMLElement &&
			elementHasClass(caption, 'caption')
		) {
			captionElement = caption;
		}
		if (!captionElement) {
			captionElement = document.createElement('div');
			addClass(captionElement, ownClass('caption'));
			if (isString(caption)) {
				captionElement.innerHTML = host.localize(caption + '');
			} else if (caption instanceof HTMLElement) {
				if (caption.parentElement) {
					caption = caption.cloneNode(true);
				}
				captionElement.append(caption);
			}
		}

		const captionId = `modula-lightbox-caption-${host.instanceId}_${slide.index}`;
		captionElement.setAttribute('id', captionId);
		captionElement.dataset.selectable = 'true';
		addClass(slideElement, 'has-caption');
		slideElement.setAttribute('aria-labelledby', captionId);
		slide.captionEl = captionElement;
		slideElement.insertAdjacentElement('beforeend', captionElement);
	};

	host.updateSlideIndexLabels = function updateSlideIndexLabels(slide) {
		if (!slide) {
			slide = host.pages[host.currentPageIndex]?.slides[0];
		}
		const slideElement = slide?.el;
		if (!slideElement) {
			return;
		}
		for (const labelElement of slideElement.querySelectorAll(
			'[data-slide-index]'
		)) {
			labelElement.innerHTML = slide.index + 1 + '';
		}
	};

	host.initSlides = function initSlides() {
		if (!host.viewport) {
			return;
		}
		const classes = host.getOption('classes') || {};
		host.slides = [];

		const existingElements = [
			...getDirectChildren(
				host.viewport,
				selectorForClassName(classes.slide)
			),
		];
		existingElements.forEach((slideElement) => {
			if (slideElement.parentElement) {
				const slide = host.createSlide({
					el: slideElement,
					isVirtual: false,
					...(slideElement.dataset || {}),
				});
				host.emit('createSlide', slide);
				host.slides.push(slide);
			}
		});
		host.updateSlideIndexes();

		for (const slide of host.slides) {
			host.emit('addSlide', slide);
		}
		host.addSlides(host.getOption('slides'));

		for (const slide of host.slides) {
			const slideElement = slide.el;
			if (slideElement?.parentElement === host.viewport) {
				addClass(slideElement, host.options.classes.slide);
				addClass(slideElement, slide.class);
				host.updateCaption(slide);
				host.emit('attachSlideEl', slide);
			}
		}
		host.emit('initSlides');
	};
}

export { installSlides };

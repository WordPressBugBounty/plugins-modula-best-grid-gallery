/**
 * Carousel plugin: loads images and backgrounds when their slide is near.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { addClass } from '../../utils/addClass.js';
import { isPlainObject } from '../../utils/isPlainObject.js';
import { removeClass } from '../../utils/removeClass.js';

import { elementHasClass, ownClass } from '../../compat/legacyDom.js';
const DEFAULT_OPTIONS = { showLoading: !0, preload: 1 };
const LOADING_CLASS_NAME = 'is-lazyloading';
const LOADED_CLASS_NAME = 'is-lazyloaded';
const ERROR_CLASS_NAME = 'has-lazyerror';
const Lazyload = () => {
	let carousel;
	function getPluginOptions() {
		const userOptions = carousel?.getOptions().Lazyload;
		return isPlainObject(userOptions)
			? { ...DEFAULT_OPTIONS, ...userOptions }
			: DEFAULT_OPTIONS;
	}
	function loadSlide(slide) {
		const slideElement = slide.el;
		if (!slideElement) {
			return;
		}
		const options = getPluginOptions(),
			lazySelector = '[data-lazy-src],[data-lazy-srcset],[data-lazy-bg]',
			lazyElements = Array.from(
				slideElement.querySelectorAll(lazySelector)
			);
		if (slideElement.matches(lazySelector)) {
			lazyElements.push(slideElement);
		}
		for (const element of lazyElements) {
			const lazySrc = element.dataset.lazySrc,
				lazySrcset = element.dataset.lazySrcset,
				lazySizes = element.dataset.lazySizes,
				lazyBg = element.dataset.lazyBg,
				isLazyImage =
					(element instanceof HTMLImageElement ||
						element instanceof HTMLSourceElement) &&
					(lazySrc || lazySrcset),
				isLazyBackground = !!lazyBg;
			if (!isLazyImage && !isLazyBackground) {
				continue;
			}
			const lazySource = lazySrc || lazySrcset || lazyBg;
			if (lazySource) {
				if (isLazyImage) {
					const isInPanzoomWrapper = elementHasClass(
						element.parentElement,
						'panzoomWrapper'
					);
					if (options.showLoading) {
						carousel?.showLoading(slide);
					}
					element.addEventListener('load', () => {
						carousel?.hideLoading(slide);
						removeClass(element, ERROR_CLASS_NAME);
						if (element instanceof HTMLImageElement) {
							element
								.decode()
								.finally(() => {
									removeClass(element, LOADING_CLASS_NAME);
									addClass(element, LOADED_CLASS_NAME);
								})
								.catch(() => {});
						} else {
							removeClass(element, LOADING_CLASS_NAME);
							addClass(element, LOADED_CLASS_NAME);
						}
						if (!isInPanzoomWrapper) {
							carousel?.emit(
								'lazyLoad:loaded',
								slide,
								element,
								lazySource
							);
						}
					});
					element.addEventListener('error', () => {
						carousel?.hideLoading(slide);
						removeClass(element, LOADING_CLASS_NAME);
						addClass(element, ERROR_CLASS_NAME);
						if (!isInPanzoomWrapper) {
							carousel?.emit(
								'lazyLoad:error',
								slide,
								element,
								lazySource
							);
						}
					});
					addClass(element, ownClass('lazyload'));
					element.classList.add(LOADING_CLASS_NAME);
					if (!isInPanzoomWrapper) {
						carousel?.emit(
							'lazyLoad:load',
							slide,
							element,
							lazySource
						);
					}
					if (lazySrc) {
						element.src = lazySrc;
					}
					if (lazySrcset) {
						element.srcset = lazySrcset;
					}
					if (lazySizes) {
						element.sizes = lazySizes;
					}
				} else if (isLazyBackground) {
					element.style.backgroundImage = `url('${lazyBg}')`;
				}
				delete element.dataset.lazySrc;
				delete element.dataset.lazySrcset;
				delete element.dataset.lazySizes;
				delete element.dataset.lazyBg;
			}
		}
	}
	function loadVisibleSlides() {
		if (!carousel) {
			return;
		}
		const slides = [...carousel.getVisibleSlides()],
			preload = getPluginOptions().preload;
		if (preload > 0) {
			const position = carousel.getPosition(),
				viewportSize = carousel.getViewportDim();
			slides.push(
				...carousel.getVisibleSlides(position + viewportSize * preload),
				...carousel.getVisibleSlides(position - viewportSize * preload)
			);
		}
		for (const slide of slides) {
			loadSlide(slide);
		}
	}
	return {
		init(carouselInstance) {
			carousel = carouselInstance;
			carousel.on('render', loadVisibleSlides);
		},
		destroy() {
			carousel?.off('render', loadVisibleSlides);
			carousel = void 0;
		},
	};
};

export { Lazyload };

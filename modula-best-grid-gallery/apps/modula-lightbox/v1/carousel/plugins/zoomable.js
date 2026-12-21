/**
 * Carousel plugin: image slides that zoom and pan with Panzoom.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { isPlainObject } from '../../utils/isPlainObject.js';
import { isString } from '../../utils/isString.js';
import { replaceAll } from '../../utils/replaceAll.js';
import { Panzoom, PanzoomAction } from '../../panzoom/panzoom.js';

import { classes, ownClass, selectorFor } from '../../compat/legacyDom.js';
const DEFAULT_OPTIONS = {
	tpl: (slide) =>
		`<img class="${classes('panzoomContent')}" \n    ${slide.srcset ? 'data-lazy-srcset="{{srcset}}"' : ''} \n    ${slide.sizes ? 'data-lazy-sizes="{{sizes}}"' : ''} \n    data-lazy-src="{{src}}" alt="{{alt}}" />`,
};
const Zoomable = () => {
	let carousel;
	function getOption(optionName, slide) {
		const userOptions = carousel?.getOptions().Zoomable;
		const value = (
			isPlainObject(userOptions)
				? { ...DEFAULT_OPTIONS, ...userOptions }
				: DEFAULT_OPTIONS
		)[optionName];
		return value && 'function' === typeof value && slide
			? value(slide)
			: value;
	}
	function onInitPlugins() {
		if (carousel && !1 !== carousel.getOptions().Zoomable) {
			carousel.on('addSlide', onAddSlide);
			carousel.on('removeSlide', onRemoveSlide);
			carousel.on('attachSlideEl', onAttachSlideEl);
			carousel.on('click', onClick);
			carousel.on('change', resetHiddenSlides);
			carousel.on('ready', resetHiddenSlides);
		}
	}
	function resetHiddenSlides() {
		updateControls();
		const visibleSlides = carousel?.getVisibleSlides() || [];
		if (
			visibleSlides.length > 1 ||
			'slide' === carousel?.getOption('transition')
		) {
			for (const slide of visibleSlides) {
				const panzoom = slide.panzoomRef;
				if (
					panzoom &&
					(carousel?.getPage().slides || []).indexOf(slide) < 0
				) {
					panzoom.execute(PanzoomAction.ZoomTo, {
						...panzoom.getStartPosition(),
					});
				}
			}
		}
	}
	function onClick(_carousel, event) {
		const targetElement = event.target;
		if (
			targetElement &&
			!event.defaultPrevented &&
			targetElement.dataset.panzoomAction
		) {
			executeAction(targetElement.dataset.panzoomAction);
		}
	}
	function onAddSlide(_carousel, slide) {
		const slideElement = slide.el;
		if (!carousel || !slideElement || slide.panzoomRef) {
			return;
		}
		const src = slide.src || slide.lazySrc || '',
			alt = slide.alt || slide.caption || `Image #${slide.index}`,
			srcset = slide.srcset || slide.lazySrcset || '',
			sizes = slide.sizes || slide.lazySizes || '';
		if (
			src &&
			isString(src) &&
			!slide.html &&
			(!slide.type || 'image' === slide.type)
		) {
			slide.type = 'image';
			slide.thumbSrc = slide.thumbSrc || src;
			let html = getOption('tpl', slide);
			html = replaceAll(html, '{{src}}', src + '');
			html = replaceAll(html, '{{srcset}}', srcset + '');
			html = replaceAll(html, '{{sizes}}', sizes + '');
			slideElement.insertAdjacentHTML('afterbegin', html);
		}
		const contentElement = slideElement.querySelector(
			selectorFor('panzoomContent')
		);
		if (!contentElement) {
			return;
		}
		contentElement.setAttribute('alt', alt + '');
		const width =
				slide.width && 'auto' !== slide.width
					? parseFloat(slide.width + '')
					: 'auto',
			height =
				slide.height && 'auto' !== slide.height
					? parseFloat(slide.height + '')
					: 'auto',
			panzoom = Panzoom(slideElement, {
				width,
				height,
				classes: { container: ownClass('zoomable') },
				event: () => carousel?.getLastMouseMove(),
				spinnerTpl: () => carousel?.getOption('spinnerTpl') || '',
				...getOption('Panzoom'),
			});
		panzoom.on('*', (_panzoomInstance, eventName, ...args) => {
			if (!carousel) {
				return;
			}
			if ('loading' === eventName) {
				slide.state = 0;
			}
			if ('loaded' === eventName) {
				slide.state = 1;
			}
			if ('error' === eventName) {
				slide.state = 2;
				carousel?.showError(slide, '{{IMAGE_ERROR}}');
			}
			carousel.emit(`panzoom:${eventName}`, slide, ...args);
			if ('loading' === eventName) {
				carousel.emit('contentLoading', slide);
			}
			if ('ready' === eventName) {
				carousel.emit('contentReady', slide);
			}
			if (slide.index === carousel?.getPageIndex()) {
				updateControls();
			}
		});
		slide.panzoomRef = panzoom;
	}
	function onRemoveSlide(_carousel, slide) {
		if (slide.panzoomRef) {
			slide.panzoomRef.destroy();
			slide.panzoomRef = void 0;
		}
	}
	function onAttachSlideEl(_carousel, slide) {
		const panzoom = slide.panzoomRef;
		if (panzoom) {
			switch (panzoom.getState()) {
				case 0:
					panzoom.init();
					break;
				case 3:
					panzoom.execute(PanzoomAction.ZoomTo, {
						...panzoom.getStartPosition(),
						velocity: 0,
					});
			}
		}
	}
	function updateControls() {
		const container = carousel?.getContainer() || void 0,
			panzoom = carousel?.getPage()?.slides[0]?.panzoomRef;
		if (container) {
			if (panzoom) {
				panzoom.updateControls(container);
			} else {
				for (const actionElement of container.querySelectorAll(
					'[data-panzoom-action]'
				) || []) {
					actionElement.setAttribute('aria-disabled', '');
					actionElement.setAttribute('tabindex', '-1');
				}
			}
		}
	}
	function executeAction(action, ...args) {
		carousel?.getPage().slides[0].panzoomRef?.execute(action, ...args);
	}
	return {
		init(carouselInstance) {
			carousel = carouselInstance;
			carousel.on('initPlugins', onInitPlugins);
		},
		destroy() {
			if (carousel) {
				carousel.off('initPlugins', onInitPlugins);
				carousel.off('addSlide', onAddSlide);
				carousel.off('removeSlide', onRemoveSlide);
				carousel.off('attachSlideEl', onAttachSlideEl);
				carousel.off('click', onClick);
				carousel.off('change', resetHiddenSlides);
				carousel.off('ready', resetHiddenSlides);
				for (const slide of carousel.getSlides()) {
					onRemoveSlide(0, slide);
				}
			}
			carousel = void 0;
		},
		execute: executeAction,
	};
};

export { Zoomable };

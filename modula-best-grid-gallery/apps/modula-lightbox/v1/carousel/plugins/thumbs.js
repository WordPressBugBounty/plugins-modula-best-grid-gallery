/**
 * Carousel plugin: the thumbnail strip, itself a Carousel.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { isPlainObject } from '../../utils/isPlainObject.js';
import { extend } from '../../utils/extend.js';
import { replaceAll } from '../../utils/replaceAll.js';
import { clamp } from '../../utils/clamp.js';
import { stringToHtml } from '../../utils/strToHtml.js';
import { Sync } from './sync.js';
import { Lazyload } from './lazyload.js';
import { addClass } from '../../utils/addClass.js';
import {
	CSS_VAR,
	classes,
	ownClass,
	readCssVar,
	selectorFor,
	selectorForClassName,
} from '../../compat/legacyDom.js';

const DEFAULT_OPTIONS = {
	Carousel: { Lazyload: { showLoading: !1 } },
	minCount: 2,
	showOnStart: !0,
	thumbTpl:
		'<button aria-label="Slide to #{{page}}"><img draggable="false" alt="{{alt}}" data-lazy-src="{{src}}" /></button>',
	type: 'modern',
};

let CarouselFactory;

const Thumbs = () => {
	let carousel,
		thumbsCarousel,
		container,
		viewport,
		lazyImageObserver,
		thumbWidth = 0,
		thumbClipWidth = 0,
		shouldFollowCarousel = !0;
	function getOption(key) {
		const thumbsOptions = carousel?.getOptions().Thumbs;
		const value = (
			isPlainObject(thumbsOptions)
				? { ...DEFAULT_OPTIONS, ...thumbsOptions }
				: DEFAULT_OPTIONS
		)[key];
		return value && 'function' === typeof value && carousel
			? value(carousel)
			: value;
	}
	function isEnabled() {
		if (!carousel) {
			return !1;
		}
		if (!1 === carousel?.getOptions().Thumbs) {
			return !1;
		}
		let thumbCount = 0;
		for (const slide of carousel.getSlides()) {
			if (slide.thumbSrc) {
				thumbCount++;
			}
		}
		return thumbCount >= getOption('minCount');
	}
	function isModern() {
		return 'modern' === getOption('type');
	}
	function isScrollable() {
		return 'scrollable' === getOption('type');
	}
	function getThumbList() {
		const thumbs = [],
			slides = carousel?.getSlides() || [];
		for (const slide of slides) {
			thumbs.push({
				index: slide.index,
				class: slide.thumbClass,
				html: renderThumbHtml(slide),
			});
		}
		return thumbs;
	}
	function renderThumbHtml(slide) {
		const src = slide.thumb
				? slide.thumb instanceof HTMLImageElement
					? slide.thumb.src
					: slide.thumb
				: slide.thumbSrc || void 0,
			alt =
				void 0 === slide.thumbAlt
					? `Thumbnail #${(slide.index || 0) + 1}`
					: slide.thumbAlt + '';
		let html = getOption('thumbTpl');
		return (
			(html = replaceAll(html, '{{alt}}', alt)),
			(html = replaceAll(html, '{{src}}', src + '')),
			(html = replaceAll(html, '{{index}}', `${slide.index || 0}`)),
			(html = replaceAll(html, '{{page}}', `${(slide.index || 0) + 1}`)),
			html
		);
	}
	function wrapThumbSlide(thumb) {
		return `<div index="${thumb.index || 0}" class="${classes('thumbsSlide')} ${thumb.class || ''}">${thumb.html || ''}</div>`;
	}
	function createContainer(isHidden = !1) {
		const carouselContainer = carousel?.getContainer();
		if (!carousel || !carouselContainer || container || !isEnabled()) {
			return;
		}
		const carouselClasses = getOption('Carousel')?.classes || {};
		carouselClasses.container =
			carouselClasses.container || ownClass('thumbs');
		if (!container) {
			const nextSibling = carouselContainer.nextElementSibling;
			if (
				nextSibling?.matches(
					selectorForClassName(carouselClasses.container)
				)
			) {
				container = nextSibling;
			}
		}
		if (!container) {
			container = document.createElement('div');
			const parentElement = getOption('parentEl');
			if (parentElement) {
				parentElement.insertAdjacentElement('beforeend', container);
			} else {
				carouselContainer.insertAdjacentElement('afterend', container);
			}
		}
		addClass(container, carouselClasses.container);
		addClass(container, ownClass('thumbs'));
		addClass(container, `is-${getOption('type')}`);
		if (isHidden) {
			addClass(container, 'is-hidden');
		}
	}
	function renderScrollable() {
		if (!container || !isScrollable()) {
			return;
		}
		viewport = document.createElement('div');
		addClass(viewport, ownClass('thumbsViewport'));
		let html = '';
		for (const thumb of getThumbList()) {
			if ('string' === typeof (thumb.html || '')) {
				html += wrapThumbSlide(thumb);
			}
		}
		viewport.innerHTML = html;
		container.append(viewport);
		container.addEventListener('click', (event) => {
			event.preventDefault();
			const thumbElement = event.target.closest('[index]'),
				slideIndex = parseInt(
					thumbElement?.getAttribute('index') || '-1'
				);
			if (carousel && slideIndex > -1) {
				carousel.goTo(slideIndex);
			}
		});
		lazyImageObserver = new IntersectionObserver(
			(entries) => {
				entries.forEach((entry) => {
					if (
						entry.isIntersecting &&
						entry.target instanceof HTMLImageElement
					) {
						entry.target.src =
							entry.target.getAttribute('data-lazy-src') + '';
						entry.target.removeAttribute('data-lazy-src');
						lazyImageObserver?.unobserve(entry.target);
					}
				});
			},
			{ root: viewport, rootMargin: '100px' }
		);
		container.querySelectorAll('[data-lazy-src]').forEach((image) => {
			lazyImageObserver?.observe(image);
		});
		carousel?.emit('thumbs:ready');
	}
	function createThumbsCarousel() {
		if (
			!CarouselFactory ||
			!carousel ||
			!container ||
			isScrollable() ||
			thumbsCarousel
		) {
			return;
		}
		const thumbs = getThumbList();
		if (!thumbs.length) {
			return;
		}
		const carouselOptions = extend(
			{},
			{
				Sync: { target: carousel },
				Lazyload: { preload: 1 },
				slides: thumbs,
				classes: {
					container: ownClass('thumbs'),
					viewport: ownClass('thumbsViewport'),
					slide: ownClass('thumbsSlide'),
				},
				center: !0,
				fill: !isModern(),
				infinite: !1,
				dragFree: !0,
				rtl: carousel.getOptions().rtl || !1,
				slidesPerPage: (thumbsInstance) => {
					let reservedSpace = 0;
					if (isModern()) {
						(function () {
							if (!isModern()) {
								return;
							}
							if (!container) {
								return;
							}
							const getCssNumber = (propertyName) =>
								(container &&
									parseFloat(
										readCssVar(
											getComputedStyle(container),
											CSS_VAR.thumbPrefix + propertyName,
											CSS_VAR.thumbPrefixLegacy +
												propertyName
										)
									)) ||
								0;
							thumbWidth = getCssNumber('width');
							thumbClipWidth = getCssNumber('clip-width');
						})();
						reservedSpace = 4 * (thumbWidth - thumbClipWidth);
					}
					return thumbsInstance &&
						thumbsInstance.getTotalSlideDim() <=
							thumbsInstance.getViewportDim() - reservedSpace
						? 1 / 0
						: 1;
				},
			},
			DEFAULT_OPTIONS.Carousel || {},
			getOption('Carousel') || {}
		);
		thumbsCarousel = CarouselFactory(container, carouselOptions, {
			Sync,
			Lazyload,
		});
		thumbsCarousel.on('ready', () => {
			addClass(container, 'is-syncing');
			carousel?.emit('thumbs:ready');
			if (isModern()) {
				carousel?.on('render', onRender);
			}
		});
		thumbsCarousel.on('destroy', () => {
			carousel?.emit('thumbs:destroy');
		});
		thumbsCarousel.init();
		thumbsCarousel.getGestures()?.on('start', () => {
			shouldFollowCarousel = !1;
		});
		thumbsCarousel.on('click', (_thumbsInstance, event) => {
			const target = event.target;
			if (target) {
				const button = target.matches('button')
					? target
					: target.firstElementChild;
				if (button && button.matches('button')) {
					event.preventDefault();
					button.focus({ preventScroll: !0 });
				}
			}
		});
		addClass(carousel.getContainer(), 'has-thumbs');
		updateProgress();
	}
	function onInitSlides() {
		if (isEnabled() && getOption('showOnStart')) {
			createContainer();
			renderScrollable();
		}
	}
	function onReady() {
		if (isEnabled()) {
			createThumbsCarousel();
			carousel?.on('addSlide', onAddSlide);
			carousel?.on('removeSlide', onRemoveSlide);
			carousel?.on('click', onClick);
			carousel?.on('refresh', onRefresh);
			carousel?.getGestures()?.on('start', onGestureStart);
			updateScrollable(!0);
		}
	}
	function onGestureStart() {
		shouldFollowCarousel = !0;
		// eslint-disable-next-line @wordpress/no-global-active-element -- gesture handler; no ownerDocument ref available
		const activeThumbs = document.activeElement?.closest(
			selectorFor('thumbs')
		);
		if (activeThumbs) {
			// eslint-disable-next-line @wordpress/no-global-active-element -- gesture handler; no ownerDocument ref available
			document.activeElement?.blur();
		}
	}
	function onRender() {
		container?.classList.toggle(
			'is-syncing',
			!1 === carousel?.hasNavigated() || carousel?.getTween()?.isRunning()
		);
		updateProgress();
		if (carousel?.getGestures()?.isPointerDown()) {
			(function () {
				if (!isModern()) {
					return;
				}
				if (!carousel || !thumbsCarousel) {
					return;
				}
				if (!shouldFollowCarousel) {
					return;
				}
				const tween = thumbsCarousel.getTween(),
					pages = thumbsCarousel.getPages(),
					pageIndex = carousel.getPageIndex() || 0,
					pageProgress = carousel.getPageProgress() || 0;
				if (!(carousel && pages && pages[pageIndex] && tween)) {
					return;
				}
				const startPos = tween.isRunning()
					? tween.getCurrentValues().pos
					: thumbsCarousel.getPosition();
				if (void 0 === startPos) {
					return;
				}
				let endPos =
					pages[pageIndex].pos +
					pageProgress * (thumbWidth - thumbClipWidth);
				endPos = clamp(
					pages[0].pos,
					endPos,
					pages[pages.length - 1].pos
				);
				tween.from({ pos: startPos }).to({ pos: endPos }).start();
			})();
		}
	}
	function onChange() {
		shouldFollowCarousel = !0;
		updateScrollable();
	}
	function onAddSlide(_carousel, slide) {
		const thumb = { html: renderThumbHtml(slide) };
		if (thumbsCarousel) {
			thumbsCarousel.add(thumb, slide.index);
		} else if (viewport) {
			const thumbElement = stringToHtml(wrapThumbSlide(thumb));
			if (thumbElement) {
				viewport.append(thumbElement);
				const image = thumbElement.querySelector('img');
				if (image) {
					lazyImageObserver?.observe(image);
				}
			}
		}
	}
	function onRemoveSlide(_carousel, slide) {
		if (thumbsCarousel) {
			thumbsCarousel.remove(slide.index);
		} else if (viewport) {
			viewport.querySelector(`[index="${slide.index}"]`)?.remove();
		}
	}
	function onClick(_carousel, event) {
		const target = event.target;
		if (
			event.defaultPrevented ||
			'toggle' !== target?.dataset?.thumbsAction
		) {
			return;
		}
		if (!container) {
			createContainer(!0);
			renderScrollable();
			createThumbsCarousel();
		}
		if (container) {
			container.classList.toggle('is-hidden');
		}
	}
	function onRefresh() {
		updateScrollable();
	}
	function updateScrollable(isInstant = !1) {
		if (!carousel || !viewport || !isScrollable()) {
			return;
		}
		const pageIndex = carousel.getPageIndex();
		viewport.querySelectorAll('.is-selected').forEach((selectedElement) => {
			selectedElement.classList.remove('is-selected');
		});
		const thumbElement = viewport.querySelector(`[index="${pageIndex}"]`);
		if (thumbElement) {
			thumbElement.classList.add('is-selected');
			const viewportRect = viewport.getBoundingClientRect(),
				thumbRect = thumbElement.getBoundingClientRect(),
				scrollTop =
					thumbElement.offsetTop -
					viewport.offsetTop -
					0.5 * viewportRect.height +
					0.5 * thumbRect.height,
				scrollLeft =
					thumbElement.scrollLeft -
					viewport.scrollLeft -
					0.5 * viewportRect.width +
					0.5 * thumbRect.width;
			viewport.scrollTo({
				top: scrollTop,
				left: scrollLeft,
				behavior: isInstant ? 'instant' : 'smooth',
			});
		}
	}
	function updateProgress() {
		if (!isModern()) {
			return;
		}
		if (!carousel || !thumbsCarousel) {
			return;
		}
		const slides = thumbsCarousel?.getSlides() || [];
		let shift = -0.5 * thumbWidth;
		for (const slide of slides) {
			const slideElement = slide.el;
			if (!slideElement) {
				continue;
			}
			let progress = carousel.getPageProgress(slide.index) || 0;
			progress = Math.max(-1, Math.min(1, progress));
			if (progress > -1 && progress < 1) {
				shift += 0.5 * thumbWidth * (1 - Math.abs(progress));
			}
			progress = Math.round(1e4 * progress) / 1e4;
			shift = Math.round(1e4 * shift) / 1e4;
			slideElement.style.setProperty(
				'--progress',
				`${Math.abs(progress)}`
			);
			slideElement.style.setProperty(
				'--shift',
				`${carousel?.isRTL() ? -1 * shift : shift}px`
			);
			if (progress > -1 && progress < 1) {
				shift += 0.5 * thumbWidth * (1 - Math.abs(progress));
			}
		}
	}
	return {
		init(carouselInstance, carouselConstructor) {
			CarouselFactory = carouselConstructor;
			carousel = carouselInstance;
			carousel.on('ready', onReady);
			carousel.on('initSlides', onInitSlides);
			carousel.on('change', onChange);
		},
		destroy() {
			if (isScrollable()) {
				carousel?.emit('thumbs:destroy');
			}
			carousel?.off('ready', onReady);
			carousel?.off('initSlides', onInitSlides);
			carousel?.off('change', onChange);
			carousel?.off('render', onRender);
			carousel?.off('addSlide', onAddSlide);
			carousel?.off('click', onClick);
			carousel?.off('refresh', onRefresh);
			carousel?.getGestures()?.off('start', onGestureStart);
			carousel?.getContainer()?.classList.remove('has-thumbs');
			carousel = void 0;
			thumbsCarousel?.destroy();
			thumbsCarousel = void 0;
			container?.remove();
			container = void 0;
		},
		getCarousel() {
			return thumbsCarousel;
		},
		getContainer() {
			return container;
		},
		getType() {
			return getOption('type');
		},
		isEnabled,
	};
};

export { Thumbs };

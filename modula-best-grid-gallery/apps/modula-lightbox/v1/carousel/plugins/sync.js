/**
 * Carousel plugin: keeps two carousels on the same slide.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { isPlainObject } from '../../utils/isPlainObject.js';

const DEFAULT_OPTIONS = { syncOnChange: !1, syncOnClick: !0, syncOnHover: !1 };
const Sync = () => {
	let carousel, targetCarousel;
	function getPluginOptions() {
		const userOptions = carousel?.getOptions().Sync;
		return isPlainObject(userOptions)
			? { ...DEFAULT_OPTIONS, ...userOptions }
			: DEFAULT_OPTIONS;
	}
	function syncWith(target) {
		if (!carousel || !target) {
			return;
		}
		targetCarousel = target;
		carousel.getOptions().classes = {
			...carousel.getOptions().classes,
			isSelected: '',
		};
		carousel.getOptions().initialSlide =
			targetCarousel.getPage()?.slides[0]?.index || 0;
		if (getPluginOptions().syncOnChange) {
			carousel.on('change', onChange);
		}
		if (getPluginOptions().syncOnClick) {
			carousel.on('click', onClick);
		}
		if (getPluginOptions().syncOnHover) {
			carousel.getViewport()?.addEventListener('mouseover', onMouseOver);
		}
		if (carousel && targetCarousel) {
			carousel.on('ready', onReady);
			carousel.on('refresh', onRefresh);
			targetCarousel.on('change', onTargetChange);
			targetCarousel.on('filter', onTargetFilter);
		}
	}
	function onInitSlides() {
		const target = getPluginOptions().target;
		if (carousel && target) {
			syncWith(target);
		}
	}
	function onReady() {
		markSelectedSlide();
	}
	function onChange() {
		if (carousel && targetCarousel) {
			const slides = carousel.getPage()?.slides || [],
				targetPageIndex = targetCarousel.getPageIndex(
					slides[0].index || 0
				);
			if (targetPageIndex > -1) {
				targetCarousel.goTo(
					targetPageIndex,
					carousel.hasNavigated()
						? void 0
						: { tween: !1, transition: !1 }
				);
			}
			markSelectedSlide();
		}
	}
	function onTargetChange() {
		if (carousel && targetCarousel) {
			const pageIndex = carousel.getPageIndex(
				targetCarousel.getPage()?.slides[0].index || 0
			);
			if (pageIndex > -1) {
				carousel.goTo(
					pageIndex,
					targetCarousel.hasNavigated()
						? void 0
						: { tween: !1, transition: !1 }
				);
			}
			markSelectedSlide();
		}
	}
	function onClick(_carousel, event) {
		if (!carousel || !targetCarousel) {
			return;
		}
		if (carousel.getTween()?.isRunning()) {
			return;
		}
		const slideClassName = carousel?.getOptions().classes.slide;
		if (!slideClassName) {
			return;
		}
		const slideElement = event.target.closest(`.${slideClassName}`);
		if (slideElement) {
			const slideIndex =
					parseInt(slideElement.getAttribute('index') || '') || 0,
				targetPageIndex = targetCarousel.getPageIndex(slideIndex);
			targetCarousel.goTo(targetPageIndex);
		}
	}
	function onMouseOver(event) {
		if (carousel) {
			onClick(0, event);
		}
	}
	function onRefresh() {
		if (carousel && targetCarousel) {
			const pageIndex = carousel.getPageIndex(
				targetCarousel.getPage()?.slides[0].index || 0
			);
			if (pageIndex > -1) {
				carousel.goTo(pageIndex, { tween: !1, transition: !1 });
			}
			markSelectedSlide();
		}
	}
	function onTargetFilter(_targetCarousel, selector) {
		if (carousel && targetCarousel) {
			carousel.filter(selector);
			onTargetChange();
		}
	}
	function markSelectedSlide() {
		if (!targetCarousel) {
			return;
		}
		const selectedIndex = targetCarousel.getPage()?.slides[0]?.index || 0;
		for (const slide of carousel?.getSlides() || []) {
			slide.el?.classList.toggle(
				'is-selected',
				slide.index === selectedIndex
			);
		}
	}
	return {
		init(carouselInstance) {
			carousel = carouselInstance;
			carousel.on('initSlides', onInitSlides);
		},
		destroy() {
			carousel?.off('ready', onReady);
			carousel?.off('refresh', onRefresh);
			carousel?.off('change', onChange);
			carousel?.off('click', onClick);
			carousel
				?.getViewport()
				?.removeEventListener('mouseover', onMouseOver);
			targetCarousel?.off('change', onTargetChange);
			targetCarousel?.off('filter', onTargetFilter);
			targetCarousel = void 0;
			carousel?.off('initSlides', onInitSlides);
			carousel = void 0;
		},
		getTarget() {
			return targetCarousel;
		},
	};
};

export { Sync };

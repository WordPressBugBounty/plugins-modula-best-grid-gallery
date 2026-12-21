/**
 * Carousel plugin: slideshow with a progress bar.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { isPlainObject } from '../../utils/isPlainObject.js';
import { addClass } from '../../utils/addClass.js';

import { ownClass } from '../../compat/legacyDom.js';
const DEFAULT_OPTIONS = {
	autoStart: !0,
	pauseOnHover: !0,
	showProgressbar: !0,
	timeout: 2e3,
};
const Autoplay = () => {
	let carousel,
		timer,
		isRunning = !1,
		isPaused = !1,
		isHovered = !1,
		progressBar = null;
	function getOption(optionName) {
		const userOptions = carousel?.getOptions().Autoplay;
		const value = (
			isPlainObject(userOptions)
				? { ...DEFAULT_OPTIONS, ...userOptions }
				: DEFAULT_OPTIONS
		)[optionName];
		return value && 'function' === typeof value && carousel
			? value(carousel)
			: value;
	}
	function clearTimer() {
		clearTimeout(timer);
		timer = void 0;
	}
	function scheduleNext() {
		if (
			!carousel ||
			!isRunning ||
			isHovered ||
			isPaused ||
			timer ||
			!carousel.isSettled() ||
			(function () {
				const slides = carousel?.getPage()?.slides || [];
				for (const slide of slides) {
					if (0 === slide.state) {
						return !0;
					}
				}
				return !1;
			})()
		) {
			return;
		}
		(function () {
			if (!carousel) {
				return;
			}
			removeProgressBar();
			if (!getOption('showProgressbar')) {
				return;
			}
			let parentElement = getOption('progressbarParentEl');
			if (!parentElement && carousel.getPlugins().Toolbar?.isEnabled()) {
				parentElement = carousel.getContainer();
			}
			if (
				!parentElement &&
				!0 !== carousel.getPlugins().Toolbar?.isEnabled()
			) {
				const firstPageSlides = carousel.getPages()[0]?.slides || [],
					currentPageSlides = carousel.getPage()?.slides || [];
				if (
					1 === firstPageSlides.length &&
					1 === currentPageSlides.length
				) {
					parentElement = currentPageSlides[0].el;
				}
			}
			if (!parentElement) {
				parentElement = carousel.getViewport();
			}
			if (!parentElement) {
				return;
			}
			progressBar = document.createElement('div');
			addClass(progressBar, ownClass('progressbar'));
			parentElement.prepend(progressBar);
			const animationDuration = getOption('timeout') || 1e3;
			progressBar.style.animationDuration = `${animationDuration}ms`;
		})();
		const timeout = getOption('timeout');
		timer = setTimeout(() => {
			if (carousel && isRunning && !isPaused) {
				if (
					carousel.isInfinite() ||
					carousel.getPageIndex() !== carousel.getPages().length - 1
				) {
					carousel.next();
				} else {
					carousel.goTo(0);
				}
			}
		}, timeout);
	}
	function startAutoplay() {
		if (
			!carousel ||
			carousel.getPages().length < 2 ||
			!1 === carousel.getOptions().Autoplay
		) {
			return;
		}
		if (isRunning) {
			return;
		}
		isRunning = !0;
		carousel.emit('autoplay:start', getOption('timeout'));
		addClass(carousel.getContainer(), 'has-autoplay');
		carousel.getTween()?.on('start', onTweenStart);
		const container = carousel?.getContainer();
		if (
			container &&
			getOption('pauseOnHover') &&
			matchMedia('(hover: hover)').matches
		) {
			container.addEventListener('mouseenter', onMouseEnter, !1);
			container.addEventListener('mouseleave', onMouseLeave, !1);
		}
		carousel.on('change', onChange);
		carousel.on('settle', onSettle);
		carousel.on('contentReady', onContentReady);
		carousel.on('panzoom:touchStart', stopAutoplay);
		carousel.on('panzoom:wheel', stopAutoplay);
		if (carousel.isSettled()) {
			scheduleNext();
		}
	}
	function stopAutoplay() {
		clearTimer();
		removeProgressBar();
		if (carousel) {
			if (isRunning) {
				carousel.emit('autoplay:end');
				carousel.getTween()?.off('start', onTweenStart);
				const container = carousel.getContainer();
				if (container) {
					container.classList.remove('has-autoplay');
					container.removeEventListener(
						'mouseenter',
						onMouseEnter,
						!1
					);
					container.removeEventListener(
						'mouseleave',
						onMouseLeave,
						!1
					);
				}
			}
			carousel.off('change', onChange);
			carousel.off('settle', onSettle);
			carousel.off('contentReady', onContentReady);
			carousel.off('panzoom:touchStart', stopAutoplay);
			carousel.off('panzoom:wheel', stopAutoplay);
		}
		isRunning = !1;
		isPaused = !1;
	}
	function removeProgressBar() {
		if (progressBar) {
			progressBar.remove();
			progressBar = null;
		}
	}
	function onReady() {
		if (
			carousel &&
			carousel.getPages().length > 1 &&
			getOption('autoStart')
		) {
			startAutoplay();
		}
	}
	function onContentReady() {
		scheduleNext();
	}
	function onClick(_carousel, event) {
		const targetElement = event.target;
		if (
			targetElement &&
			!event.defaultPrevented &&
			'toggle' === targetElement.dataset.autoplayAction
		) {
			autoplay.toggle();
		}
	}
	function onChange() {
		if (
			!carousel ||
			(!carousel?.isInfinite() &&
				carousel.getPageIndex() === carousel.getPages().length - 1)
		) {
			stopAutoplay();
		} else {
			clearTimer();
			removeProgressBar();
		}
	}
	function onSettle() {
		scheduleNext();
	}
	function onTweenStart() {
		clearTimer();
		removeProgressBar();
	}
	function onMouseEnter() {
		isHovered = !0;
		if (isRunning) {
			clearTimer();
			removeProgressBar();
		}
	}
	function onMouseLeave() {
		isHovered = !1;
		if (isRunning && !isPaused && carousel?.isSettled()) {
			scheduleNext();
		}
	}
	const autoplay = {
		init(carouselInstance) {
			carousel = carouselInstance;
			carousel.on('ready', onReady);
			carousel.on('click', onClick);
		},
		destroy() {
			stopAutoplay();
			carousel?.off('ready', onReady);
			carousel?.off('click', onClick);
			carousel = void 0;
		},
		isEnabled: () => isRunning,
		pause() {
			isPaused = !0;
			clearTimer();
			removeProgressBar();
		},
		resume() {
			isPaused = !1;
			if (isRunning && !isHovered) {
				scheduleNext();
			}
		},
		start() {
			startAutoplay();
		},
		stop() {
			stopAutoplay();
		},
		toggle() {
			if (isRunning) {
				stopAutoplay();
			} else {
				startAutoplay();
			}
		},
	};
	return autoplay;
};

export { Autoplay };

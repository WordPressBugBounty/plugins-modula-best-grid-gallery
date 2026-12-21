/**
 * Carousel: slides, pages, navigation, transitions and plugins.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { isPlainObject } from '../utils/isPlainObject.js';
import { isNode } from '../utils/isNode.js';
import { addClass } from '../utils/addClass.js';
import { clamp } from '../utils/clamp.js';
import { stringToHtml } from '../utils/strToHtml.js';

import { installOptions, DEFAULT_OPTIONS } from './core/options.js';
import { installSlides } from './core/slides.js';
import { installPages } from './core/pages.js';
import { installNavigation } from './core/navigation.js';
import { installGestures } from './core/gestures.js';

import { en_EN } from './l10n/en_EN.js';
import { ownClass, selectorFor } from '../compat/legacyDom.js';
export { CarouselSlideContentState, CarouselState } from './state.js';

let instanceCount = 0;

const Carousel = (userContainerEl, userOptions = {}, userPlugins = {}) => {
	instanceCount++;

	// ── Host: shared mutable state ──────────────────────────────────────

	const host = {
		// Identity
		instanceId: instanceCount,
		CarouselRef: null, // set after Carousel is fully defined (for plugin init)

		// Core state
		state: 0,
		baseOptions: { ...DEFAULT_OPTIONS },
		options: { ...DEFAULT_OPTIONS },
		plugins: {},
		userPlugins,

		// DOM
		container: null,
		viewport: null,

		// Metrics
		viewportDim: 0,
		overflowBefore: 0,
		overflowAfter: 0,
		isInfinite: false,
		isRtl: false,
		isVertical: false,
		dimProperty: 'height',

		// Track
		trackPosition: 0,
		isSettled: true,
		currentPageIndex: 0,
		targetPosition: 0,
		minPosition: 0,
		maxPosition: 0,

		// Slides
		filterSelector: '*',
		slides: [],
		filteredSlides: [],
		slidesInTransition: new Set(),
		visibleSlides: [],

		// Pages
		pages: [],
		previousPageIndex: undefined,
		activeBreakpoints: undefined,

		// Viewport size cache (for resize observer)
		viewportHeight: 0,
		viewportWidth: 0,
		gapDim: 0,

		// Managed resources (assigned by install functions)
		gestures: undefined,
		tween: undefined,
		resizeObserver: undefined,

		// Forward reference — set below.
		instance: null,

		// Convenience alias for addClass (used by options/pages probe).
		addClass,
	};

	// ── Install feature modules ─────────────────────────────────────────

	installOptions(host);
	installSlides(host);
	installPages(host);
	installNavigation(host);
	installGestures(host);

	// ── Public instance object ──────────────────────────────────────────

	const instance = {
		add(oneOrMoreSlides, position) {
			let startPosition = host.trackPosition;
			const pageIndexBefore = host.currentPageIndex;
			const totalDim = host.getTotalSlideDim();
			const currentPosition = host.tween?.isRunning()
				? host.tween.getEndValues().pos
				: host.trackPosition;
			const loopCount =
				(totalDim &&
					Math.floor(
						(currentPosition - (host.pages[0]?.pos || 0)) / totalDim
					)) ||
				0;

			host.addSlides(oneOrMoreSlides, position);
			host.applyFilter(host.filterSelector);
			host.updateMetrics();

			if (host.tween && totalDim) {
				if (pageIndexBefore === host.currentPageIndex) {
					startPosition -= loopCount * totalDim;
				}
				if (startPosition === host.targetPosition) {
					host.trackPosition = host.targetPosition;
				} else {
					host.tween
						.spring({
							clamp: true,
							mass: 1,
							tension: 300,
							friction: 25,
							restDelta: 1,
							restSpeed: 1,
						})
						.from({ pos: startPosition })
						.to({ pos: host.targetPosition })
						.start();
				}
			}
			host.render();
			return instance;
		},

		canGoPrev: host.canGoPrev,
		canGoNext: host.canGoNext,

		destroy() {
			host.emit('destroy');
			window.removeEventListener('resize', host.applyOptions);
			host.teardown();
			host.clearListeners();
			host.container = null;
			host.pages = [];
			host.slides = [];
			host.options = { ...DEFAULT_OPTIONS };
			host.plugins = {};
			host.filteredSlides = [];
			host.activeBreakpoints = undefined;
			host.filterSelector = '*';
			host.state = 2;
			return instance;
		},

		emit: host.emit,

		filter(selector = '*') {
			host.applyFilter(selector);
			host.updateMetrics();
			host.trackPosition = clamp(
				host.minPosition,
				host.trackPosition,
				host.maxPosition
			);
			host.render();
			host.emit('filter', selector);
			return instance;
		},

		getContainer() {
			return host.container;
		},
		getGapDim: host.getGapDim,
		getGestures() {
			return host.gestures;
		},
		getLastMouseMove() {
			return host.getLastMouseMove();
		},
		getOption(optionName) {
			return host.getOption(optionName);
		},
		getOptions() {
			return host.options;
		},
		getPage() {
			return host.pages[host.currentPageIndex];
		},
		getPageIndex(slideIndex) {
			if (slideIndex !== undefined) {
				for (const page of host.pages || []) {
					for (const slide of page.slides) {
						if (slide.index === slideIndex) {
							return page.index;
						}
					}
				}
				return -1;
			}
			return host.currentPageIndex;
		},
		getPageIndexFromPosition: host.getPageIndexFromPosition,
		getPageProgress(pageIndex, ignoreInfinite) {
			if (pageIndex === undefined) {
				pageIndex = host.currentPageIndex;
			}
			const page = host.pages[pageIndex];
			if (!page) {
				return pageIndex > host.currentPageIndex ? -1 : 1;
			}
			const totalDim = host.getTotalSlideDim();
			const gap = host.getGapDim();
			let pagePosition = page.pos;
			let currentPosition = host.getPosition();

			if (host.isInfinite && ignoreInfinite !== true) {
				const loopCount =
					Math.floor(
						(currentPosition - host.pages[0]?.pos) / totalDim
					) || 0;
				currentPosition -= loopCount * totalDim;
				pagePosition = [
					pagePosition + totalDim,
					pagePosition,
					pagePosition - totalDim,
				].reduce(function (closest, candidate) {
					return Math.abs(candidate - currentPosition) <
						Math.abs(closest - currentPosition)
						? candidate
						: closest;
				});
			}
			return (currentPosition - pagePosition) / (page.dim + gap) || 0;
		},
		getPageVisibility(pageIndex) {
			if (pageIndex === undefined) {
				pageIndex = host.currentPageIndex;
			}
			const page = host.pages[pageIndex];
			if (!page) {
				return pageIndex > host.currentPageIndex ? -1 : 1;
			}
			const currentPosition = host.getPosition();
			const currentViewportDim = host.getViewportDim();
			let pagePosition = page.pos;

			if (host.isInfinite) {
				const totalDim = host.getTotalSlideDim();
				const basePosition =
					pagePosition +
					(Math.floor(
						(currentPosition - host.pages[0]?.pos) / totalDim
					) || 0) *
						totalDim;
				pagePosition = [
					basePosition + totalDim,
					basePosition,
					basePosition - totalDim,
				].reduce(function (closest, candidate) {
					return Math.abs(candidate - currentPosition) <
						Math.abs(closest - currentPosition)
						? candidate
						: closest;
				});
			}

			if (
				pagePosition > currentPosition &&
				pagePosition + page.dim < currentPosition + currentViewportDim
			) {
				return 1;
			}
			if (pagePosition < currentPosition) {
				return (
					(pagePosition + page.dim - currentPosition) / page.dim || 0
				);
			}
			if (
				pagePosition + page.dim >
				currentPosition + currentViewportDim
			) {
				return (
					(currentPosition + currentViewportDim - pagePosition) /
						page.dim || 0
				);
			}
			return 0;
		},
		getPages() {
			return host.pages;
		},
		getPlugins() {
			return host.plugins;
		},
		getPosition: host.getPosition,
		getSlides() {
			return host.slides;
		},
		getState() {
			return host.state;
		},
		getTotalSlideDim: host.getTotalSlideDim,
		getTween() {
			return host.tween;
		},
		getViewport() {
			return host.viewport;
		},
		getViewportDim: host.getViewportDim,
		getVisibleSlides(position) {
			return position === undefined
				? host.visibleSlides
				: host.findVisibleSlides(position);
		},
		goTo: host.goTo,
		hasNavigated() {
			return host.previousPageIndex !== undefined;
		},
		hideError: host.hideError,
		hideLoading: host.hideLoading,
		init() {
			if (!userContainerEl || !isNode(userContainerEl)) {
				throw new Error('No Element found');
			}
			if (host.state !== 0) {
				host.teardown();
				host.state = 0;
			}
			host.container = userContainerEl;
			host.baseOptions = userOptions;
			window.removeEventListener('resize', host.applyOptions);
			if (host.baseOptions.breakpoints) {
				window.addEventListener('resize', host.applyOptions);
			}
			host.applyOptions();
			return instance;
		},
		isInfinite() {
			return host.isInfinite;
		},
		isInTransition() {
			return host.slidesInTransition.size > 0;
		},
		isRTL() {
			return host.isRtl;
		},
		isSettled() {
			return host.isSettled;
		},
		isVertical() {
			return host.isVertical;
		},
		localize: host.localize,
		next(args = {}) {
			host.goTo(host.currentPageIndex + 1, args);
			return instance;
		},
		off: host.off,
		on: host.on,
		prev(args = {}) {
			host.goTo(host.currentPageIndex - 1, args);
			return instance;
		},
		reInit(newOptions = {}, newPlugins) {
			host.teardown();
			host.state = 0;
			host.activeBreakpoints = undefined;
			host.filterSelector = '*';
			userOptions = newOptions;
			host.baseOptions = newOptions;
			if (isPlainObject(newPlugins)) {
				host.userPlugins = newPlugins;
			}
			host.applyOptions();
			return instance;
		},
		remove(position) {
			if (position === undefined) {
				position = host.slides.length - 1;
			}
			const slide = host.slides[position];
			if (slide) {
				host.emit('removeSlide', slide);
				if (slide.el) {
					host.clearTransition(slide.el);
					slide.el.remove();
					slide.el = undefined;
				}
				host.slides.splice(position, 1);
				host.applyFilter(host.filterSelector);
				host.updateMetrics();
				host.trackPosition = clamp(
					host.minPosition,
					host.trackPosition,
					host.maxPosition
				);
				host.render();
			}
			return instance;
		},
		setPosition(newPosition) {
			host.trackPosition = newPosition;
			host.syncPageIndex();
			host.render();
		},
		showError(slide, message) {
			if (host.state === 1) {
				host.hideLoading(slide);
				host.hideError(slide);
				const slideElement = slide.el;
				if (slideElement) {
					const errorElement = document.createElement('div');
					addClass(errorElement, ownClass('html'));
					addClass(errorElement, 'is-error');
					errorElement.innerHTML = host.localize(
						message || '<p>{{ERROR}}</p>'
					);
					slide.htmlEl = errorElement;
					addClass(slideElement, 'has-html has-error');
					slideElement.insertAdjacentElement(
						'afterbegin',
						errorElement
					);
					host.emit('contentReady', slide);
				}
			}
			return instance;
		},
		showLoading(slide) {
			const slideElement = slide.el;
			const existingSpinner = slideElement?.querySelector(
				selectorFor('spinner')
			);
			if (!slideElement || existingSpinner) {
				return instance;
			}
			const spinnerTemplate = host.getOption('spinnerTpl');
			const spinnerElement = stringToHtml(spinnerTemplate);
			if (spinnerElement) {
				addClass(spinnerElement, ownClass('spinner'));
				slideElement.insertAdjacentElement('beforeend', spinnerElement);
			}
			return instance;
		},
		version: '1.0.0',
	};

	// Wire host ↔ instance cross-references.
	host.instance = instance;
	host.CarouselRef = Carousel;

	return instance;
};

Carousel.l10n = { en_EN };
Carousel.getDefaults = () => DEFAULT_OPTIONS;

export { Carousel };

/**
 * Carousel core: option resolution, breakpoints, localization and event bus.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { extend } from '../../utils/extend.js';
import { en_EN } from '../l10n/en_EN.js';

import { classes, ownClass } from '../../compat/legacyDom.js';
const DEFAULT_OPTIONS = {
	adaptiveHeight: false,
	center: true,
	classes: {
		container: ownClass('carousel'),
		isEnabled: 'is-enabled',
		isLTR: 'is-ltr',
		isRTL: 'is-rtl',
		isHorizontal: 'is-horizontal',
		isVertical: 'is-vertical',
		hasAdaptiveHeight: 'has-adaptive-height',
		viewport: ownClass('carouselViewport'),
		slide: ownClass('carouselSlide'),
		isSelected: 'is-selected',
	},
	dragFree: false,
	enabled: true,
	errorTpl: `<div class="${classes('html')}">{{ERROR}}</div>`,
	fill: true,
	infinite: true,
	initialPage: 0,
	l10n: en_EN,
	rtl: false,
	slides: [],
	slidesPerPage: 'auto',
	spinnerTpl: `<div class="${classes('spinner')}"></div>`,
	transition: 'fade',
	tween: {
		clamp: true,
		mass: 1,
		tension: 160,
		friction: 25,
		restDelta: 1,
		restSpeed: 1,
		velocity: 0,
	},
	vertical: false,
};

/**
 * Install option helpers, event bus, and localization onto the host.
 *
 * @param {object} host Shared carousel host object.
 */
function installOptions(host) {
	const listeners = new Map();

	host.getOption = function getOption(optionName, ...args) {
		const value = host.options[optionName];
		return value && value instanceof Function
			? value(host.instance, ...args)
			: value;
	};

	host.localize = function localize(str, params = []) {
		const strings = host.getOption('l10n') || {};
		str = String(str).replace(
			/\{\{(\w+)\}\}/g,
			(match, key) => strings[key] || match
		);
		for (let index = 0; index < params.length; index++) {
			str = str.split(params[index][0]).join(params[index][1]);
		}
		str = str.replace(/\{\{(.*?)\}\}/g, (_match, key) => key);
		return str;
	};

	host.emit = function emit(eventName, ...args) {
		const callbacks = [...(listeners.get(eventName) || [])];
		if (host.options.on) {
			callbacks.push(host.options.on[eventName]);
		}
		for (const callback of callbacks) {
			if (callback && callback instanceof Function) {
				callback(host.instance, ...args);
			}
		}
		if ('click' === eventName) {
			host.handleControlClick(args[0]);
		}
		if ('*' !== eventName) {
			host.emit('*', eventName, ...args);
		}
	};

	host.on = function on(eventNames, callback) {
		for (const eventName of eventNames instanceof Array
			? eventNames
			: [eventNames]) {
			listeners.set(eventName, [
				...(listeners.get(eventName) || []),
				callback,
			]);
		}
		return host.instance;
	};

	host.off = function off(eventNames, callback) {
		for (const eventName of eventNames instanceof Array
			? eventNames
			: [eventNames]) {
			if (listeners.has(eventName)) {
				listeners.set(
					eventName,
					listeners
						.get(eventName)
						.filter((listener) => listener !== callback)
				);
			}
		}
		return host.instance;
	};

	host.clearListeners = function clearListeners() {
		listeners.clear();
	};

	host.applyOptions = function applyOptions() {
		const mergedOptions = extend({}, DEFAULT_OPTIONS, host.baseOptions);
		let matchedBreakpoints = '';
		const breakpoints = host.baseOptions.breakpoints || {};

		for (const [mediaQuery, breakpointOptions] of Object.entries(
			breakpoints
		)) {
			if (window.matchMedia(mediaQuery).matches) {
				matchedBreakpoints += mediaQuery;
				extend(mergedOptions, breakpointOptions);
			}
		}

		if (
			host.activeBreakpoints === undefined ||
			matchedBreakpoints !== host.activeBreakpoints
		) {
			host.activeBreakpoints = matchedBreakpoints;

			if (host.state !== 0) {
				let currentSlideIndex =
					host.pages[host.currentPageIndex]?.slides[0]?.index;
				if (currentSlideIndex === undefined) {
					currentSlideIndex = host.options.initialSlide;
				}
				mergedOptions.initialSlide = currentSlideIndex;
				mergedOptions.slides = [];
				for (const slide of host.slides) {
					if (slide.isVirtual) {
						mergedOptions.slides.push(slide);
					}
				}
			}

			host.teardown();
			host.options = mergedOptions;

			if (host.getOption('enabled') !== false) {
				host.state = 0;
				host.emit('init');
				host.initPlugins();
				host.initLayout();
				host.initSlides();
				host.updateMetrics();
				host.state = 1;

				const optionClasses = host.getOption('classes') || {};
				host.addClass(host.container, optionClasses.isEnabled || '');

				host.render();
				host.updateControls();
				host.initTween();
				host.updateGestures();
				host.initEvents();
				host.emit('ready');
			}
		}
	};
}

export { installOptions, DEFAULT_OPTIONS };

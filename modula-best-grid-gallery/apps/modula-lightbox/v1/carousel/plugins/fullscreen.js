/**
 * Carousel plugin: full-screen mode.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { isPlainObject } from '../../utils/isPlainObject.js';

import { classes } from '../../compat/legacyDom.js';
const DEFAULT_OPTIONS = {
	autoStart: !1,
	btnTpl: `<button data-fullscreen-action="toggle" class="${classes('button')}" title="{{TOGGLE_FULLSCREEN}}"><svg><g><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></g><g><path d="M15 19v-2a2 2 0 0 1 2-2h2M15 5v2a2 2 0 0 0 2 2h2M5 15h2a2 2 0 0 1 2 2v2M5 9h2a2 2 0 0 0 2-2V5"/></g></svg></button>`,
};
const FULLSCREEN_CLASS_NAME = 'in-fullscreen-mode';
const Fullscreen = () => {
	let carousel;
	function getOption(optionName) {
		const userOptions = carousel?.getOptions().Fullscreen;
		const value = (
			isPlainObject(userOptions)
				? { ...DEFAULT_OPTIONS, ...userOptions }
				: DEFAULT_OPTIONS
		)[optionName];
		return value && 'function' === typeof value && carousel
			? value(carousel)
			: value;
	}
	function onInitPlugins() {
		carousel
			?.getPlugins()
			.Toolbar?.add('fullscreen', { tpl: getOption('btnTpl') });
	}
	function onReady() {
		if (getOption('autoStart')) {
			const targetElement = getTargetElement();
			if (targetElement) {
				requestFullscreen(targetElement);
			}
		}
	}
	function onClick(_carousel, event) {
		const targetElement = event.target;
		if (
			targetElement &&
			!event.defaultPrevented &&
			'toggle' === targetElement.dataset.fullscreenAction
		) {
			toggleFullscreen();
		}
	}
	function getTargetElement() {
		return getOption('el') || carousel?.getContainer() || void 0;
	}
	function isInFullscreen() {
		const vendorDocument = document;
		return vendorDocument.fullscreenEnabled
			? !!vendorDocument.fullscreenElement
			: !!vendorDocument.webkitFullscreenEnabled &&
					!!vendorDocument.webkitFullscreenElement;
	}
	function requestFullscreen(element) {
		const vendorDocument = document;
		let requestPromise;
		if (!element) {
			element = vendorDocument.documentElement;
		}
		if (vendorDocument.fullscreenEnabled) {
			requestPromise = element.requestFullscreen();
		} else if (vendorDocument.webkitFullscreenEnabled) {
			requestPromise = element.webkitRequestFullscreen(
				Element.ALLOW_KEYBOARD_INPUT
			);
		}
		if (requestPromise) {
			requestPromise.then(() => {
				element.classList.add(FULLSCREEN_CLASS_NAME);
			});
		}
		return requestPromise;
	}
	function exitFullscreen() {
		const vendorDocument = document;
		let exitPromise;
		if (vendorDocument.fullscreenEnabled) {
			exitPromise =
				vendorDocument.fullscreenElement &&
				vendorDocument.exitFullscreen();
		} else if (vendorDocument.webkitFullscreenEnabled) {
			exitPromise =
				vendorDocument.webkitFullscreenElement &&
				vendorDocument.webkitExitFullscreen();
		}
		if (exitPromise) {
			exitPromise.then(() => {
				getTargetElement()?.classList.remove(FULLSCREEN_CLASS_NAME);
			});
		}
		return exitPromise;
	}
	function toggleFullscreen() {
		if (isInFullscreen()) {
			exitFullscreen();
		} else {
			const targetElement = getTargetElement();
			if (targetElement) {
				requestFullscreen(targetElement);
			}
		}
	}
	return {
		init(carouselInstance) {
			carousel = carouselInstance;
			carousel.on('initPlugins', onInitPlugins);
			carousel.on('ready', onReady);
			carousel.on('click', onClick);
		},
		destroy() {
			carousel?.off('initPlugins', onInitPlugins);
			carousel?.off('ready', onReady);
			carousel?.off('click', onClick);
		},
		exit: exitFullscreen,
		inFullscreen: isInFullscreen,
		request: requestFullscreen,
		toggle: toggleFullscreen,
	};
};

export { Fullscreen };

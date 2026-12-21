import { isPlainObject } from '../utils/isPlainObject.js';
import { isString } from '../utils/isString.js';
import { stringToHtml } from '../utils/strToHtml.js';
import { getScrollableParent } from '../utils/getScrollableParent.js';
import { scrollLock } from '../utils/scrollLock.js';
import { extend } from '../utils/extend.js';
import { canUseDOM } from '../utils/canUseDOM.js';
import { addClass } from '../utils/addClass.js';
import { PANZOOM_DEFAULT_POS, PanzoomAction } from '../panzoom/panzoom.js';
import { ATTR, classes, ownClass, selectorFor } from '../compat/legacyDom.js';
export { Panzoom, PanzoomState, PanzoomZoomLevel } from '../panzoom/panzoom.js';
import { Carousel } from '../carousel/carousel.js';
import { Zoomable } from '../carousel/plugins/zoomable.js';
import { Sync } from '../carousel/plugins/sync.js';
import { Lazyload } from '../carousel/plugins/lazyload.js';
import { Arrows } from '../carousel/plugins/arrows.js';
import { Toolbar } from '../carousel/plugins/toolbar.js';
export { ToolbarColumn } from '../carousel/plugins/toolbar.js';
import { Autoplay } from '../carousel/plugins/autoplay.js';
import { Thumbs } from '../carousel/plugins/thumbs.js';
import { Html } from '../carousel/plugins/html.js';
import { Video } from '../carousel/plugins/video.js';
import { Fullscreen } from '../carousel/plugins/fullscreen.js';
import { Hash } from './plugins/hash.js';
import { en_EN } from './l10n/en_EN.js';

import { installSlides } from './instance/slides.js';
import { installIdle } from './instance/idle.js';
import { installKeyboard } from './instance/keyboard.js';
import { installClose } from './instance/close.js';
import {
	setupPlugins,
	fromTriggerEl,
	registerOpener,
	unregisterOpener,
} from './instance/open.js';

const CLOSE_BUTTON_TPL = `<button class="${classes('button')}" title="{{CLOSE}}" ${ATTR.close}><svg tabindex="-1" width="24" height="24" viewBox="0 0 24 24"><path d="M19.286 4.714 4.714 19.286M4.714 4.714l14.572 14.572" /></svg></button>`;

Toolbar().add('close', { tpl: CLOSE_BUTTON_TPL });

const cancelEvent = (event) => {
	if (event.cancelable) {
		event.preventDefault();
	}
};

let LightboxState;

// eslint-disable-next-line no-shadow -- TypeScript's enum form; the minifier inlines a free name.
(function (LightboxState) {
	LightboxState[(LightboxState.Init = 0)] = 'Init';
	LightboxState[(LightboxState.Ready = 1)] = 'Ready';
	LightboxState[(LightboxState.Closing = 2)] = 'Closing';
	LightboxState[(LightboxState.Destroyed = 3)] = 'Destroyed';
})(LightboxState || (LightboxState = {}));

const DEFAULT_OPTIONS = {
	ajax: null,
	// Off leaves the focus where it is at open. A modal dialog always takes it.
	autoFocus: true,
	backdropClick: 'close',
	Carousel: {},
	closeButton: 'auto',
	closeButtonTpl: CLOSE_BUTTON_TPL,
	closeExisting: false,
	delegateEl: undefined,
	dragToClose: true,
	fadeEffect: true,
	groupAll: false,
	groupAttr: ATTR.group,
	hideClass: ownClass('fadeOut'),
	hideScrollbar: true,
	id: undefined,
	idle: false,
	keyboard: {
		Escape: 'close',
		Delete: 'close',
		Backspace: 'close',
		PageUp: 'next',
		PageDown: 'prev',
		ArrowUp: 'prev',
		ArrowDown: 'next',
		ArrowRight: 'next',
		ArrowLeft: 'prev',
	},
	l10n: en_EN,
	mainClass: '',
	mainStyle: {},
	mainTpl: `<dialog class="${classes('dialog')}">\n    <div class="${classes('container')}" tabindex="0" aria-label="{{MODAL}}">\n      <div class="${classes('backdrop')}"></div>\n      <div class="${classes('lightboxCarousel')}"></div>\n    </div>\n  </dialog>`,
	modal: true,
	on: {},
	parentEl: undefined,
	placeFocusBack: true,
	showClass: ownClass('zoomInUp'),
	startIndex: 0,
	sync: undefined,
	theme: 'dark',
	triggerEl: undefined,
	triggerEvent: undefined,
	zoomEffect: true,
};

const instances = new Map();

let instanceCounter = 0;

const ROOT_CLASS_NAME = ownClass('rootHtml');

const CreateInstance = () => {
	const listeners = new Map();

	/* ---- shared host object ---- */
	const host = {
		dialog: undefined,
		container: undefined,
		carouselElement: undefined,
		carousel: undefined,
		gestures: undefined,
		dragTween: undefined,
		idleTimer: undefined,
		pointerDownPos: undefined,
		state: LightboxState.Init,
		options: { ...DEFAULT_OPTIONS },
		id: -1,
		plugins: {},
		slides: [],
		isIdle: false,
		isOpening: true,
		lastWheelTime: 0,
		listeners,
		instance: null,
	};

	/* ---- core helpers on host ---- */
	host.getOption = function getOption(key, ...args) {
		const value = host.options[key];
		return value && 'function' === typeof value
			? value(host.instance, ...args)
			: value;
	};

	host.localize = function localize(str, params = []) {
		const translations = host.getOption('l10n') || {};
		str = String(str).replace(
			/\{\{(\w+)\}\}/g,
			(match, key) => translations[key] || match
		);
		for (let index = 0; index < params.length; index++) {
			str = str.split(params[index][0]).join(params[index][1]);
		}
		str = str.replace(/\{\{(.*?)\}\}/g, (match, content) => content);
		return str;
	};

	host.emit = function emit(eventName, ...args) {
		const callbacks = [...(listeners.get(eventName) || [])];
		for (const [eventKey, handler] of Object.entries(
			host.options.on || {}
		)) {
			if (
				eventKey === eventName ||
				eventKey.split(' ').indexOf(eventName) > -1
			) {
				callbacks.push(handler);
			}
		}
		for (const callback of callbacks) {
			if (callback && 'function' === typeof callback) {
				callback(host.instance, ...args);
			}
		}
		if ('*' !== eventName) {
			host.emit('*', eventName, ...args);
		}
	};

	host.isTopMost = function isTopMost() {
		return Lightbox.getInstance()?.getId() === host.id;
	};

	host.getSlide = function getSlide() {
		return host.carousel?.getPage()?.slides[0];
	};

	host.getTriggerEl = function getTriggerEl() {
		const slide = host.getSlide();
		return slide
			? slide.triggerEl || host.getOption('triggerEl')
			: undefined;
	};

	/* ---- install feature modules ---- */
	installSlides(host, LightboxState.Ready);
	installIdle(host);
	installKeyboard(host, LightboxState.Ready);
	installClose(host, LightboxState, instances, ROOT_CLASS_NAME);

	/* ---- public instance object ---- */
	const instance = {
		close: host.requestClose,
		destroy: host.destroy,
		getCarousel() {
			return host.carousel;
		},
		getContainer() {
			return host.container;
		},
		getId() {
			return host.id;
		},
		getOptions() {
			return host.options;
		},
		getPlugins() {
			return host.plugins;
		},
		getSlide() {
			return host.getSlide();
		},
		getState() {
			return host.state;
		},
		init(userSlides = [], userOptions = {}) {
			if (host.state !== LightboxState.Init) {
				instance.destroy();
				host.state = LightboxState.Init;
			}
			host.options = extend({}, DEFAULT_OPTIONS, userOptions);
			host.id =
				host.getOption('id') || 'modula-lightbox-' + ++instanceCounter;

			const existingInstance = instances.get(host.id);
			if (existingInstance) {
				existingInstance.destroy();
			}
			instances.set(host.id, instance);
			host.emit('init');

			/* plugins */
			(function () {
				for (const [pluginName, pluginFactory] of Object.entries({
					...Lightbox.Plugins,
					...(host.options.plugins || {}),
				})) {
					if (
						pluginName &&
						!host.plugins[pluginName] &&
						pluginFactory instanceof Function
					) {
						const plugin = pluginFactory();
						plugin.init(instance);
						host.plugins[pluginName] = plugin;
					}
				}
				host.emit('initPlugins');
			})();

			/* slides */
			(function (inputSlides = []) {
				host.emit('initSlides', inputSlides);
				host.slides = [...inputSlides];
			})(userSlides);

			/* layout */
			(function () {
				const parentEl = host.getOption('parentEl') || document.body;
				if (!(parentEl && parentEl instanceof HTMLElement)) {
					return;
				}
				const mainHtml = host.localize(host.getOption('mainTpl') || '');
				host.dialog = stringToHtml(mainHtml) || undefined;
				if (!host.dialog) {
					return;
				}
				host.container = host.dialog.querySelector(
					selectorFor('container')
				);
				if (
					!(host.container && host.container instanceof HTMLElement)
				) {
					return;
				}
				const mainClass = host.getOption('mainClass');
				if (mainClass) {
					addClass(host.container, mainClass);
				}
				const mainStyle = host.getOption('mainStyle');
				if (mainStyle && isPlainObject(mainStyle)) {
					for (const [property, propertyValue] of Object.entries(
						mainStyle
					)) {
						host.container.style.setProperty(
							property,
							propertyValue
						);
					}
				}
				const theme = host.getOption('theme');
				const isLight =
					'auto' === theme
						? window.matchMedia('(prefers-color-scheme:light)')
								.matches
						: 'light' === theme;
				host.container.setAttribute(
					'theme',
					isLight ? 'light' : 'dark'
				);
				host.dialog.setAttribute('id', `${host.id}`);
				host.dialog.addEventListener('keydown', (event) => {
					if ('Escape' === event.key) {
						cancelEvent(event);
					}
				});
				host.dialog.addEventListener(
					'wheel',
					(event) => {
						const targetEl = event.target;
						let wheelAction = host.getOption('wheel', event);
						if (targetEl.closest(selectorFor('thumbs'))) {
							wheelAction = 'slide';
						}
						const isSlideAction = 'slide' === wheelAction;
						const dominantDelta = [
							-event.deltaX || 0,
							-event.deltaY || 0,
							-event.detail || 0,
						].reduce(function (largestDelta, currentDelta) {
							return Math.abs(currentDelta) >
								Math.abs(largestDelta)
								? currentDelta
								: largestDelta;
						});
						const direction = Math.max(
							-1,
							Math.min(1, dominantDelta)
						);
						const now = Date.now();
						if (
							host.lastWheelTime &&
							now - host.lastWheelTime < 300
						) {
							if (isSlideAction) {
								cancelEvent(event);
							}
						} else {
							host.lastWheelTime = now;
							host.emit('wheel', event, direction);
							if (!event.defaultPrevented) {
								if ('close' === wheelAction) {
									host.requestClose(event);
								} else if (
									'slide' === wheelAction &&
									host.carousel &&
									!getScrollableParent(targetEl)
								) {
									cancelEvent(event);
									host.carousel[
										direction > 0 ? 'prev' : 'next'
									]();
								}
							}
						}
					},
					{ capture: true, passive: false }
				);
				host.dialog.addEventListener('cancel', (event) => {
					host.requestClose(event);
				});
				parentEl.append(host.dialog);
				if (1 === instances.size) {
					if (host.getOption('hideScrollbar')) {
						scrollLock(true);
					}
					addClass(document.documentElement, ROOT_CLASS_NAME);
				}
				host.emit('initLayout');
				if (host.dialog instanceof HTMLDialogElement) {
					if (host.getOption('modal')) {
						host.dialog.showModal();
					} else if (false === host.getOption('autoFocus')) {
						// `show()` moves the focus into the dialog; the attribute does not.
						host.dialog.open = true;
					} else {
						host.dialog.show();
					}
				}
			})();

			/* carousel */
			(function () {
				host.carouselElement =
					host.dialog?.querySelector(
						selectorFor('lightboxCarousel')
					) || undefined;
				if (!host.carouselElement) {
					return;
				}
				host.carouselElement.modulaLightbox = instance;
				const carouselOptions = extend(
					{},
					{
						Autoplay: {
							autoStart: false,
							pauseOnHover: false,
							progressbarParentEl: (carouselInstance) => {
								const carouselContainer =
									carouselInstance.getContainer();
								return (
									carouselContainer?.querySelector(
										selectorFor('carouselToolbar', {
											descendant:
												'[data-autoplay-action]',
										})
									) || carouselContainer
								);
							},
						},
						Fullscreen: { el: host.container },
						Toolbar: {
							absolute: true,
							items: {
								counter: {
									tpl: `<div class="${classes('counter')}"><span ${ATTR.page}></span>/<span ${ATTR.pages}></span></div>`,
								},
							},
							display: {
								left: ['counter'],
								right: [
									'toggleFull',
									'autoplay',
									'fullscreen',
									'thumbs',
									'close',
								],
							},
						},
						Video: { autoplay: true },
						Thumbs: {
							minCount: 2,
							Carousel: {
								classes: {
									container: ownClass('lightboxThumbs'),
								},
							},
						},
						classes: {
							container: ownClass('lightboxCarousel'),
							viewport: ownClass('lightboxViewport'),
							slide: ownClass('lightboxSlide'),
						},
						spinnerTpl: `<div class="${classes('spinner')}" ${ATTR.close}></div>`,
						dragFree: false,
						slidesPerPage: 1,
						plugins: {
							Sync,
							Arrows,
							Lazyload,
							Zoomable,
							Html,
							Video,
							Autoplay,
							Fullscreen,
							Thumbs,
							Toolbar,
						},
					},
					host.getOption('Carousel') || {},
					{
						slides: host.slides,
						enabled: true,
						initialPage: host.getOption('startIndex') || 0,
						l10n: host.getOption('l10n'),
					}
				);
				host.carousel = Carousel(host.carouselElement, carouselOptions);
				host.emit('initCarousel', host.carousel);
				host.carousel.on(
					'*',
					(carouselInstance, carouselEventName, ...eventArgs) => {
						host.emit(
							`Carousel.${carouselEventName}`,
							carouselInstance,
							...eventArgs
						);
					}
				);
				host.carousel.on('attachSlideEl', host.onAttachSlideEl);
				host.carousel.on('detachSlideEl', host.onDetachSlideEl);
				host.carousel.on('contentLoading', host.onContentLoading);
				host.carousel.on('contentReady', host.onContentReady);
				host.carousel.on('ready', host.onReady);
				host.carousel.on('change', host.onChange);
				host.carousel.on('settle', host.onSettle);
				host.carousel.on('thumbs:ready', host.updateThumbsClasses);
				host.carousel.on('thumbs:destroy', host.updateThumbsClasses);
				host.carousel.init();
			})();

			if (host.dialog && host.container) {
				if (host.getOption('closeExisting')) {
					for (const [
						instanceId,
						otherInstance,
					] of instances.entries()) {
						if (instanceId !== host.id) {
							otherInstance.close();
						}
					}
				}
				if (host.getOption('fadeEffect')) {
					setTimeout(() => {
						host.focusOnOpen();
					}, 500);
					addClass(host.container, 'is-revealing');
				} else {
					host.focusOnOpen();
				}
				host.container.classList.add('is-ready');
				host.state = LightboxState.Ready;
				host.emit('ready');
			}
		},
		isCurrentSlide(slide) {
			const currentSlide = host.getSlide();
			return (
				!(!slide || !currentSlide) && currentSlide.index === slide.index
			);
		},
		isTopMost() {
			return host.isTopMost();
		},
		localize: host.localize,
		off(eventName, callback) {
			if (listeners.has(eventName)) {
				listeners.set(
					eventName,
					listeners
						.get(eventName)
						.filter((listener) => listener !== callback)
				);
			}
			return instance;
		},
		on(eventName, callback) {
			listeners.set(eventName, [
				...(listeners.get(eventName) || []),
				callback,
			]);
			return instance;
		},
		toggleIdle(force) {
			if (host.isIdle || true === force) {
				host.activateIdle();
			}
			if (!host.isIdle || false === force) {
				host.deactivateIdle();
			}
		},
	};

	host.instance = instance;
	return instance;
};

const Lightbox = {
	Plugins: { Hash },
	version: '1.0.0',
	openers: new Map(),
	bind(
		containerOrSelector,
		groupOrItemSelector,
		itemSelectorOrOptions,
		userOptions
	) {
		if (!canUseDOM()) {
			return;
		}
		let container = document.body;
		let groupSelector = null;
		let itemSelector = '[' + ATTR.group + ']';
		let options = {};
		if (containerOrSelector instanceof Element) {
			container = containerOrSelector;
		}
		if (isString(containerOrSelector) && isString(groupOrItemSelector)) {
			groupSelector = containerOrSelector;
			itemSelector = groupOrItemSelector;
		} else if (
			isString(groupOrItemSelector) &&
			isString(itemSelectorOrOptions)
		) {
			groupSelector = groupOrItemSelector;
			itemSelector = itemSelectorOrOptions;
		} else if (isString(groupOrItemSelector)) {
			itemSelector = groupOrItemSelector;
		} else if (isString(containerOrSelector)) {
			itemSelector = containerOrSelector;
		}
		if ('object' === typeof groupOrItemSelector) {
			options = groupOrItemSelector || {};
		}
		if ('object' === typeof itemSelectorOrOptions) {
			options = itemSelectorOrOptions || {};
		}
		if ('object' === typeof userOptions) {
			options = userOptions || {};
		}
		registerOpener(
			Lightbox,
			container,
			groupSelector,
			itemSelector,
			options
		);
	},
	close(all = true, ...args) {
		if (all) {
			for (const inst of instances.values()) {
				inst.close(...args);
			}
		} else {
			const topInstance = Lightbox.getInstance();
			if (topInstance) {
				topInstance.close(...args);
			}
		}
	},
	destroy() {
		let inst;
		while ((inst = Lightbox.getInstance())) {
			inst.destroy();
		}
		for (const openerEl of Lightbox.openers.keys()) {
			openerEl.removeEventListener('click', Lightbox.fromEvent);
		}
		Lightbox.openers.clear();
	},
	fromEvent(event) {
		if (event.defaultPrevented) {
			return;
		}
		if (event.button && 0 !== event.button) {
			return;
		}
		if (event.ctrlKey || event.metaKey || event.shiftKey) {
			return;
		}
		let triggerEl = event.composedPath()[0];
		const eventOptions = { triggerEvent: event };
		if (triggerEl.closest(selectorFor('container', 'is-hiding'))) {
			cancelEvent(event);
			event.stopPropagation();
			return;
		}
		const delegateEl =
			triggerEl.closest('[' + ATTR.delegate + ']') || undefined;
		if (delegateEl) {
			const groupName = delegateEl.dataset.fancyboxDelegate || '';
			const groupNodes = document.querySelectorAll(
				`[${ATTR.group}="${groupName}"]`
			);
			const delegateIndex =
				parseInt(delegateEl.dataset.fancyboxIndex || '', 10) || 0;
			triggerEl = groupNodes[delegateIndex] || groupNodes[0];
			extend(eventOptions, {
				delegateEl,
				startIndex: delegateIndex,
			});
		}
		return fromTriggerEl(
			Lightbox,
			DEFAULT_OPTIONS,
			LightboxState,
			triggerEl,
			eventOptions
		);
	},
	fromNodes(nodes, options) {
		options = extend({}, DEFAULT_OPTIONS, options || {});
		const slides = [];
		const findImage = (element) =>
			element instanceof HTMLImageElement
				? element
				: element instanceof HTMLElement
					? element.querySelector('img:not([aria-hidden])')
					: undefined;
		for (const node of nodes) {
			const dataset = node.dataset || {};
			const delegateEl =
				options.delegateEl && nodes.indexOf(node) === options.startIndex
					? options.delegateEl
					: undefined;
			const image = findImage(node);
			const thumbEl = findImage(delegateEl) || image || undefined;
			const src =
				dataset.src ||
				node.getAttribute('href') ||
				node.getAttribute('currentSrc') ||
				node.getAttribute('src') ||
				undefined;
			const thumbSrc =
				dataset.thumb ||
				dataset.thumbSrc ||
				thumbEl?.getAttribute('currentSrc') ||
				thumbEl?.getAttribute('src') ||
				thumbEl?.dataset.lazySrc ||
				undefined;
			const slide = {
				src,
				alt:
					dataset.alt ||
					image?.getAttribute('alt') ||
					thumbEl?.getAttribute('alt') ||
					undefined,
				thumbSrc,
				thumbEl,
				triggerEl: node,
				delegateEl,
			};
			for (const dataKey in dataset) {
				const dataValue = dataset[dataKey] + '';
				slide[dataKey] =
					'true' === dataValue
						? 'fancybox' !== dataKey || ''
						: 'false' !== dataValue && dataValue;
			}
			slides.push(slide);
		}
		return Lightbox.show(slides, options);
	},
	fromSelector(
		containerOrSelector,
		groupOrItemSelector,
		itemSelectorOrOptions,
		userOptions
	) {
		if (!canUseDOM()) {
			return;
		}
		let container = document.body;
		let groupSelector = null;
		let itemSelector = '[' + ATTR.group + ']';
		let options = {};
		if (containerOrSelector instanceof Element) {
			container = containerOrSelector;
		}
		if (isString(containerOrSelector) && isString(groupOrItemSelector)) {
			groupSelector = containerOrSelector;
			itemSelector = groupOrItemSelector;
		} else if (
			isString(groupOrItemSelector) &&
			isString(itemSelectorOrOptions)
		) {
			groupSelector = groupOrItemSelector;
			itemSelector = itemSelectorOrOptions;
		} else if (isString(groupOrItemSelector)) {
			itemSelector = groupOrItemSelector;
		} else if (isString(containerOrSelector)) {
			itemSelector = containerOrSelector;
		}
		if ('object' === typeof groupOrItemSelector) {
			options = groupOrItemSelector || {};
		}
		if ('object' === typeof itemSelectorOrOptions) {
			options = itemSelectorOrOptions || {};
		}
		if ('object' === typeof userOptions) {
			options = userOptions || {};
		}
		for (const [openerEl, groupMap] of Lightbox.openers) {
			for (const [openerGroupSelector, selectorMap] of groupMap) {
				for (const [
					openerItemSelector,
					_selectorOptions,
				] of selectorMap) {
					if (
						openerEl === container &&
						openerGroupSelector === groupSelector
					) {
						const triggerEl = container.querySelector(
							(openerGroupSelector
								? `${openerGroupSelector} `
								: '') + itemSelector
						);
						if (
							triggerEl &&
							triggerEl.matches(openerItemSelector)
						) {
							return Lightbox.fromTriggerEl(triggerEl, options);
						}
					}
				}
			}
		}
	},
	fromTriggerEl(triggerEl, userOptions) {
		return fromTriggerEl(
			Lightbox,
			DEFAULT_OPTIONS,
			LightboxState,
			triggerEl,
			userOptions
		);
	},
	getCarousel() {
		return Lightbox.getInstance()?.getCarousel() || undefined;
	},
	getDefaults() {
		return DEFAULT_OPTIONS;
	},
	getInstance(id) {
		if (id) {
			const inst = instances.get(id);
			return inst && inst.getState() !== LightboxState.Destroyed
				? inst
				: undefined;
		}
		return (
			Array.from(instances.values())
				.reverse()
				.find(
					(candidate) =>
						candidate.getState() !== LightboxState.Destroyed
				) || undefined
		);
	},
	getSlide() {
		return Lightbox.getInstance()?.getSlide() || undefined;
	},
	show(slides = [], options = {}) {
		setupPlugins(Lightbox);
		return CreateInstance().init(slides, options);
	},
	unbind(containerOrSelector, groupOrItemSelector, selector) {
		if (!canUseDOM()) {
			return;
		}
		let container = document.body;
		let groupSelector = null;
		let itemSelector = '[' + ATTR.group + ']';
		if (containerOrSelector instanceof Element) {
			container = containerOrSelector;
		}
		if (isString(containerOrSelector) && isString(groupOrItemSelector)) {
			groupSelector = containerOrSelector;
			itemSelector = groupOrItemSelector;
		} else if (isString(groupOrItemSelector) && isString(selector)) {
			groupSelector = groupOrItemSelector;
			itemSelector = selector;
		} else if (isString(groupOrItemSelector)) {
			itemSelector = groupOrItemSelector;
		} else if (isString(containerOrSelector)) {
			itemSelector = containerOrSelector;
		}
		unregisterOpener(Lightbox, container, groupSelector, itemSelector);
	},
};

export {
	Arrows,
	Autoplay,
	Carousel,
	Lightbox,
	LightboxState,
	Fullscreen,
	Html,
	Lazyload,
	PANZOOM_DEFAULT_POS,
	PanzoomAction,
	Sync,
	Thumbs,
	Toolbar,
	Video,
	Zoomable,
};

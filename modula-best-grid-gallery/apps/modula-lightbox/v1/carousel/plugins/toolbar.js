/**
 * Carousel plugin: the toolbar and its buttons.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { isPlainObject } from '../../utils/isPlainObject.js';
import { isString } from '../../utils/isString.js';
import { stringToHtml } from '../../utils/strToHtml.js';
import { PanzoomButtons } from '../../shared/buttons.js';
import { extend } from '../../utils/extend.js';
import { addClass } from '../../utils/addClass.js';
import { removeClass } from '../../utils/removeClass.js';

import { classes, ownClass, selectorFor } from '../../compat/legacyDom.js';
let ToolbarColumn;

// eslint-disable-next-line no-shadow -- TypeScript's enum form; the minifier inlines a free name.
(function (ToolbarColumn) {
	ToolbarColumn.Left = 'left';
	ToolbarColumn.middle = 'middle';
	ToolbarColumn.right = 'right';
})(ToolbarColumn || (ToolbarColumn = {}));

const allToolbarItems = {
	counter: {
		tpl: `<div class="${classes('counter')}"><span data-carousel-page></span>/<span data-carousel-pages></span></div>`,
	},
	download: {
		tpl: `<button data-carousel-download class="${classes('button')}" title="{{DOWNLOAD}}"><svg><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M7 11l5 5 5-5M12 4v12"/></svg></button>`,
	},
	autoplay: {
		tpl: `<button data-autoplay-action="toggle" class="${classes('button')}" title="{{TOGGLE_AUTOPLAY}}"><svg><g><path d="M5 3.5 19 12 5 20.5Z"/></g><g><path d="M8 4v15M17 4v15"/></g></svg></button>`,
	},
	thumbs: {
		tpl: `<button data-thumbs-action="toggle" class="${classes('button')}" title="{{TOGGLE_THUMBS}}"><svg><rect width="18" height="14" x="3" y="3" rx="2"/><path d="M4 21h1M9 21h1M14 21h1M19 21h1"/></svg></button>`,
	},
	...PanzoomButtons,
};
const DEFAULT_OPTIONS = {
	absolute: !1,
	display: {
		left: [],
		middle: [
			'zoomIn',
			'zoomOut',
			'toggle1to1',
			'rotateCCW',
			'rotateCW',
			'flipX',
			'flipY',
			'reset',
		],
		right: [],
	},
	enabled: 'auto',
	items: {},
};
const Toolbar = () => {
	let carousel, toolbar;
	function getOption(optionName) {
		const userOptions = carousel?.getOptions().Toolbar;
		const value = (
			isPlainObject(userOptions)
				? { ...DEFAULT_OPTIONS, ...userOptions }
				: DEFAULT_OPTIONS
		)[optionName];
		return value && 'function' === typeof value && carousel
			? value(carousel)
			: value;
	}
	function createToolbar() {
		if (!carousel || toolbar) {
			return;
		}
		if (!1 === carousel?.getOptions().Toolbar) {
			return;
		}
		const container = carousel.getContainer();
		if (!container) {
			return;
		}
		let enabled = getOption('enabled');
		if (!enabled) {
			return;
		}
		const isAbsolute = getOption('absolute'),
			hasMultipleSlides = carousel.getSlides().length > 1;
		let hasPanzoom = !1,
			hasDownload = !1;
		for (const slide of carousel.getSlides()) {
			if (slide.panzoomRef) {
				hasPanzoom = !0;
			}
			if (slide.downloadSrc || ('image' === slide.type && slide.src)) {
				hasDownload = !0;
			}
		}
		const hasThumbs = carousel.getPlugins().Thumbs?.isEnabled() || !1,
			hasAutoplay =
				(hasMultipleSlides && carousel.getPlugins().Autoplay) || !1,
			hasFullscreen =
				carousel.getPlugins().Fullscreen &&
				(document.fullscreenEnabled ||
					document.webkitFullscreenEnabled);
		if ('auto' === enabled) {
			enabled = hasPanzoom;
		}
		if (!enabled) {
			return;
		}
		toolbar =
			container.querySelector(selectorFor('carouselToolbar')) || void 0;
		if (!toolbar) {
			toolbar = document.createElement('div');
			addClass(toolbar, ownClass('carouselToolbar'));
		}
		const display = getOption('display'),
			toolbarItems = extend({}, allToolbarItems, getOption('items'));
		for (const column of ['left', 'middle', 'right']) {
			const columnEntries = display[column] || [],
				columnElement = document.createElement('div');
			addClass(
				columnElement,
				`${ownClass('carouselToolbarColumn')} is-${column}`
			);
			for (const entry of columnEntries) {
				let item;
				if (isString(entry)) {
					if ('counter' === entry && !hasMultipleSlides) {
						continue;
					}
					if ('autoplay' === entry && !hasAutoplay) {
						continue;
					}
					if (
						Object.prototype.hasOwnProperty.call(
							PanzoomButtons,
							entry
						) &&
						!hasPanzoom
					) {
						continue;
					}
					if ('fullscreen' === entry && !hasFullscreen) {
						continue;
					}
					if ('thumbs' === entry && !hasThumbs) {
						continue;
					}
					if ('download' === entry && !hasDownload) {
						continue;
					}
					item = toolbarItems[entry];
				}
				if (isPlainObject(entry)) {
					item = entry;
				}
				if (item && item.tpl) {
					let itemHtml = carousel.localize(item.tpl);
					itemHtml = itemHtml
						.split('<svg>')
						.join(
							'<svg tabindex="-1" width="24" height="24" viewBox="0 0 24 24">'
						);
					const itemElement = stringToHtml(itemHtml);
					if (itemElement) {
						if ('function' === typeof item.click && carousel) {
							itemElement.addEventListener('click', (event) => {
								event.preventDefault();
								event.stopPropagation();
								if (
									'function' === typeof item.click &&
									carousel
								) {
									item.click(carousel, event);
								}
							});
						}
						columnElement.append(itemElement);
					}
				}
			}
			toolbar.append(columnElement);
		}
		if (toolbar.childElementCount) {
			if (isAbsolute) {
				addClass(toolbar, 'is-absolute');
			}
			if (!toolbar.parentElement) {
				const parentElement = getOption('parentEl');
				if (parentElement) {
					parentElement.insertAdjacentElement('afterbegin', toolbar);
				} else {
					container.insertAdjacentElement('afterbegin', toolbar);
				}
			}
			if (container.contains(toolbar)) {
				addClass(container, 'has-toolbar');
				if (isAbsolute) {
					addClass(container, 'has-absolute-toolbar');
				}
			}
		}
	}
	return {
		init(carouselInstance) {
			carousel = carouselInstance;
			carousel?.on('initSlides', createToolbar);
		},
		destroy() {
			carousel?.off('initSlides', createToolbar);
			removeClass(
				carousel?.getContainer(),
				'has-toolbar has-absolute-toolbar'
			);
			toolbar?.remove();
			toolbar = void 0;
		},
		add(id, item) {
			allToolbarItems[id] = item;
		},
		isEnabled() {
			return !!toolbar;
		},
	};
};

export { Toolbar, ToolbarColumn };

/**
 * Carousel plugin: the dot navigation.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { isPlainObject } from '../../utils/isPlainObject.js';
import { stringToHtml } from '../../utils/strToHtml.js';
import { addClass } from '../../utils/addClass.js';
import { removeClass } from '../../utils/removeClass.js';

import { classes, ownClass, selectorFor } from '../../compat/legacyDom.js';
const DEFAULT_OPTIONS = {
	dotTpl: `<button class="${classes('carouselDot')}" data-carousel-go-to="%i" aria-label="{{GOTO}}"></button>`,
	dynamicFrom: 11,
	dynamicPadd: 4,
	maxCount: 1 / 0,
	minCount: 2,
};
const DOTS_CLASS_NAME = ownClass('carouselDots');
const HAS_DOTS_CLASS_NAME = 'has-dots';
const Dots = () => {
	let carousel,
		dotsContainer,
		isDynamic = !1,
		dynamicPadding = 4,
		rangeStart = 0,
		rangeEnd = dynamicPadding;
	function refreshDots() {
		if (!carousel) {
			return;
		}
		const userOptions = carousel.getOptions().Dots,
			options = isPlainObject(userOptions)
				? { ...DEFAULT_OPTIONS, ...userOptions }
				: DEFAULT_OPTIONS;
		dynamicPadding = options.dynamicPadd;
		rangeStart = 0;
		rangeEnd = dynamicPadding;
		const container = carousel.getContainer(),
			viewport = carousel.getViewport(),
			pageCount = carousel.getPages().length;
		if (
			!1 === userOptions ||
			!container ||
			!viewport ||
			pageCount < options.minCount ||
			pageCount > options.maxCount
		) {
			hideDots();
			return;
		}
		if (!dotsContainer) {
			dotsContainer = Array.from(
				container.querySelectorAll(selectorFor('carouselDots'))
			)
				.filter((candidate) => !viewport.contains(candidate))
				.pop();
		}
		if (!dotsContainer) {
			dotsContainer = document.createElement('div');
			addClass(dotsContainer, DOTS_CLASS_NAME);
			viewport.insertAdjacentElement('afterend', dotsContainer);
		}
		const wasDynamic = isDynamic,
			{ dynamicFrom } = options;
		isDynamic = !!(
			dynamicFrom &&
			pageCount >= dynamicFrom &&
			pageCount >= dynamicPadding + 4
		);
		if (wasDynamic !== isDynamic) {
			hideDots();
		}
		(function (dotsOptions) {
			if (!carousel || !dotsContainer) {
				return;
			}
			const dotCount = carousel.getPages().length;
			if (dotCount !== dotsContainer.childElementCount) {
				const dots = [],
					dotTemplate = dotsOptions.dotTpl || '%d';
				for (let pageIndex = 0; pageIndex < dotCount; pageIndex++) {
					const dot = stringToHtml(
						carousel
							.localize(dotTemplate, [['%d', pageIndex + 1]])
							.replace(/%i/g, pageIndex + '')
					);
					if (dot) {
						dots.push(dot);
					}
				}
				dotsContainer.replaceChildren(...dots);
			}
		})(options);
		updateDynamicDots();
		dotsContainer.classList.toggle('is-dynamic', isDynamic);
		dotsContainer.style.display = '';
		addClass(container, HAS_DOTS_CLASS_NAME);
	}
	function onChange() {
		updateDynamicDots();
	}
	function updateDynamicDots() {
		if (!carousel || !dotsContainer || !isDynamic) {
			return;
		}
		const currentPageIndex = carousel.getPageIndex(),
			pageCount = carousel.getPages().length;
		if (currentPageIndex < rangeStart) {
			rangeStart = currentPageIndex;
			rangeEnd = Math.min(rangeStart + dynamicPadding, pageCount);
		}
		if (currentPageIndex > rangeEnd) {
			rangeEnd = currentPageIndex;
			rangeStart = Math.max(rangeEnd - dynamicPadding, 0);
		}
		const getDotClassName = (dotIndex) =>
				dotIndex === currentPageIndex
					? 'active'
					: dotIndex >= rangeStart && dotIndex <= rangeEnd
						? 'padd'
						: dotIndex === rangeStart - 1 ||
							  dotIndex === rangeEnd + 1
							? 'small'
							: dotIndex === rangeStart - 2 ||
								  dotIndex === rangeEnd + 2
								? 'micro'
								: 'hidden',
			dots = [...dotsContainer.childNodes];
		for (const dot of dots) {
			const dotIndex = parseInt(dot.dataset.carouselGoTo || '0', 10);
			removeClass(dot, 'active padd small micro hidden');
			addClass(dot, getDotClassName(dotIndex));
		}
	}
	function hideDots() {
		if (dotsContainer) {
			dotsContainer.replaceChildren();
			dotsContainer.style.display = 'none';
		}
		removeClass(carousel?.getContainer(), HAS_DOTS_CLASS_NAME);
	}
	return {
		init(carouselInstance) {
			carousel = carouselInstance;
			carousel.on('refresh', refreshDots);
			carousel.on('change', onChange);
		},
		destroy() {
			hideDots();
			carousel?.off('refresh', refreshDots);
			carousel?.off('change', onChange);
			carousel = void 0;
		},
	};
};

export { Dots };

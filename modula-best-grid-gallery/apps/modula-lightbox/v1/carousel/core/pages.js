/**
 * Carousel core: page metrics, viewport dimensions, visible-slide discovery,
 * and page-index resolution from track position.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { isNode } from '../../utils/isNode.js';
import { clamp } from '../../utils/clamp.js';
import { toggleClass } from '../../utils/toggleClass.js';

import { CSS_VAR, readCssVar } from '../../compat/legacyDom.js';
/**
 * Install page/metrics functions onto the host.
 *
 * @param {object} host Shared carousel host object.
 */
function installPages(host) {
	host.getGapDim = function getGapDim() {
		return host.gapDim;
	};

	host.getViewportDim = function getViewportDim() {
		return host.viewportDim;
	};

	host.getTotalSlideDim = function getTotalSlideDim(
		addExtraGapForInfinite = true
	) {
		if (!host.filteredSlides.length) {
			return 0;
		}
		return (
			host.filteredSlides.reduce((total, slide) => total + slide.dim, 0) +
			(host.filteredSlides.length -
				(host.isInfinite && addExtraGapForInfinite ? 0 : 1)) *
				host.gapDim
		);
	};

	host.findVisibleSlides = function findVisibleSlides(position) {
		const totalDim = host.getTotalSlideDim();
		const currentViewportDim = host.getViewportDim();
		if (!totalDim || !host.viewport || !currentViewportDim) {
			return [];
		}

		const visible = [];
		if (position === undefined) {
			position = host.trackPosition;
		}
		if (host.isInfinite) {
			position -= Math.floor(position / totalDim) * totalDim || 0;
		}

		let offset = 0;
		for (const slide of host.filteredSlides) {
			const checkVisibility = (shift = 0) => {
				if (visible.indexOf(slide) > -1) {
					return;
				}
				slide.pos = offset - position + shift || 0;
				if (
					slide.offset + shift >
						position - slide.dim - host.overflowBefore + 0.51 &&
					slide.offset + shift <
						position +
							currentViewportDim +
							host.overflowAfter -
							0.51
				) {
					visible.push(slide);
				}
			};
			slide.offset = offset;
			if (host.isInfinite) {
				checkVisibility(totalDim);
				checkVisibility(-1 * totalDim);
			}
			checkVisibility();
			offset += slide.dim + host.gapDim;
		}
		return visible;
	};

	host.getPageIndexFromPosition = function getPageIndexFromPosition(
		position
	) {
		if (!host.pages.length) {
			return 0;
		}
		const totalDim = host.getTotalSlideDim();
		let normalizedPosition = position;

		if (host.isInfinite) {
			normalizedPosition -=
				Math.floor((position - host.pages[0]?.pos) / totalDim) *
					totalDim || 0;
		} else {
			normalizedPosition = clamp(
				host.pages[0]?.pos,
				position,
				host.pages[host.pages.length - 1]?.pos
			);
		}

		const distances = new Map();
		let pageIndex = 0;
		for (const page of host.pages) {
			const distance = Math.abs(page.pos - normalizedPosition);
			const distanceAfter = Math.abs(
				page.pos - normalizedPosition - totalDim
			);
			const distanceBefore = Math.abs(
				page.pos - normalizedPosition + totalDim
			);
			const minDistance = Math.min(
				distance,
				distanceAfter,
				distanceBefore
			);
			distances.set(pageIndex, minDistance);
			pageIndex++;
		}

		const closestEntry =
			distances.size > 0
				? [...distances.entries()].reduce((best, entry) =>
						entry[1] < best[1] ? entry : best
					)
				: [host.currentPageIndex, 0];

		return parseInt(closestEntry[0]);
	};

	host.updateMetrics = function updateMetrics() {
		if (!host.container || !host.viewport) {
			return;
		}

		host.isRtl = host.getOption('rtl');
		host.isVertical = host.getOption('vertical');
		host.dimProperty = host.isVertical ? 'height' : 'width';

		const classes = host.getOption('classes');
		toggleClass(host.container, classes.isLTR, !host.isRtl);
		toggleClass(host.container, classes.isRTL, host.isRtl);
		toggleClass(host.container, classes.isHorizontal, !host.isVertical);
		toggleClass(host.container, classes.isVertical, host.isVertical);
		toggleClass(
			host.container,
			classes.hasAdaptiveHeight,
			host.getOption('adaptiveHeight')
		);

		host.viewportDim = 0;
		host.overflowBefore = 0;
		host.overflowAfter = 0;
		host.gapDim = 0;

		if (host.viewport) {
			if (!host.viewport.childElementCount) {
				host.viewport.style.display = 'grid';
			}
			const viewportRect = host.viewport.getBoundingClientRect();
			host.viewportDim =
				host.viewport.getBoundingClientRect()[host.dimProperty] || 0;
			const viewportStyle = window.getComputedStyle(host.viewport);
			host.gapDim =
				parseFloat(
					readCssVar(
						viewportStyle,
						CSS_VAR.carouselGap,
						CSS_VAR.carouselGapLegacy
					)
				) || 0;

			const overflowAxis = host.isVertical ? 'y' : 'x';
			if (
				'visible' ===
				viewportStyle.getPropertyValue('overflow-' + overflowAxis)
			) {
				host.overflowBefore = Math.abs(
					viewportRect[host.isVertical ? 'top' : 'left']
				);
				host.overflowAfter = Math.abs(
					window[host.isVertical ? 'innerHeight' : 'innerWidth'] -
						viewportRect[host.isVertical ? 'bottom' : 'right']
				);
			}
			host.viewport.style.display = '';
		}

		if (!host.viewportDim) {
			return;
		}

		// Measure default slide dimension via a probe element.
		const defaultSlideDim = (function () {
			let probeDim = 0;
			if (host.viewport) {
				let probeElement = document.createElement('div');
				probeElement.style.display = 'block';
				host.addClass(probeElement, host.options.classes.slide);
				host.viewport.appendChild(probeElement);
				probeDim =
					probeElement.getBoundingClientRect()[host.dimProperty];
				probeElement.remove();
				probeElement = undefined;
			}
			return probeDim;
		})();

		for (const slide of host.filteredSlides) {
			const slideElement = slide.el;
			let slideDim = 0;
			if (!slide.isVirtual && slideElement && isNode(slideElement)) {
				let wasAppended = false;
				if (
					!slideElement.parentElement ||
					slideElement.parentElement !== host.viewport
				) {
					host.viewport.appendChild(slideElement);
					wasAppended = true;
				}
				slideDim =
					slideElement.getBoundingClientRect()[host.dimProperty];
				if (wasAppended) {
					slideElement.parentElement?.removeChild(slideElement);
				}
			} else {
				slideDim = defaultSlideDim;
			}
			slide.dim = slideDim;
		}

		// Decide whether infinite scrolling is possible.
		host.isInfinite = false;
		if (host.getOption('infinite')) {
			host.isInfinite = true;
			const totalDim = host.getTotalSlideDim();
			const visibleArea =
				host.viewportDim + host.overflowBefore + host.overflowAfter;
			for (let index = 0; index < host.filteredSlides.length; index++) {
				const slideSpace =
					host.filteredSlides[index]?.dim + host.gapDim;
				if (
					totalDim - slideSpace < visibleArea &&
					totalDim - slideSpace - visibleArea < slideSpace
				) {
					host.isInfinite = false;
					break;
				}
			}
		}

		// Build pages from filtered slides.
		buildPages();

		host.minPosition = host.pages[0]?.pos || 0;
		host.maxPosition = host.pages[host.pages.length - 1]?.pos || 0;

		if (host.state === 0) {
			initPagePosition();
		} else {
			host.targetPosition =
				host.pages[host.currentPageIndex || 0]?.pos || 0;
		}

		host.emit('refresh');
		host.updateControls();
	};

	function buildPages() {
		if (!host.container) {
			return;
		}
		const currentViewportDim = host.getViewportDim();
		const contentDim = host.getTotalSlideDim(false);
		let slidesPerPage = host.getOption('slidesPerPage');
		slidesPerPage =
			'auto' === slidesPerPage
				? Infinity
				: parseFloat(slidesPerPage + '');

		host.pages = [];
		let pageDim = 0;
		let slideCount = 0;

		for (const slide of host.filteredSlides) {
			if (
				!host.pages.length ||
				pageDim + slide.dim - currentViewportDim > 0.05 ||
				slideCount >= slidesPerPage
			) {
				host.pages.push({
					index: host.pages.length,
					slides: [],
					dim: 0,
					offset: 0,
					pos: 0,
				});
				pageDim = 0;
				slideCount = 0;
			}
			host.pages[host.pages.length - 1]?.slides.push(slide);
			pageDim += slide.dim + host.gapDim;
			slideCount++;
		}

		const shouldCenter = host.getOption('center');
		const shouldFill = host.getOption('fill');
		let offset = 0;

		for (const page of host.pages) {
			page.dim = (page.slides.length - 1) * host.gapDim;
			for (const slide of page.slides) {
				page.dim += slide.dim;
			}
			page.offset = offset;
			page.pos = offset;
			if (shouldCenter !== false) {
				page.pos -= 0.5 * (currentViewportDim - page.dim);
			}
			if (
				shouldFill &&
				!host.isInfinite &&
				contentDim > currentViewportDim
			) {
				page.pos = clamp(0, page.pos, contentDim - currentViewportDim);
			}
			offset += page.dim + host.gapDim;
		}

		// Merge pages whose positions are virtually identical.
		const mergedPages = [];
		let previousPage;
		for (const page of host.pages) {
			const pageCopy = { ...page };
			if (
				previousPage &&
				Math.abs(pageCopy.pos - previousPage.pos) < 0.1
			) {
				previousPage.dim += pageCopy.dim;
				previousPage.slides = [
					...previousPage.slides,
					...pageCopy.slides,
				];
			} else {
				previousPage = pageCopy;
				pageCopy.index = mergedPages.length;
				mergedPages.push(pageCopy);
			}
		}
		host.pages = mergedPages;
		host.currentPageIndex = clamp(
			0,
			host.currentPageIndex,
			host.pages.length - 1
		);
	}

	function initPagePosition() {
		host.previousPageIndex = undefined;
		host.currentPageIndex = host.getOption('initialPage');
		const initialSlide = host.getOption('initialSlide') || undefined;
		if (initialSlide !== undefined) {
			host.currentPageIndex =
				host.instance.getPageIndex(initialSlide) || 0;
		}
		host.currentPageIndex = clamp(
			0,
			host.currentPageIndex,
			host.pages.length - 1
		);
		host.trackPosition = host.pages[host.currentPageIndex]?.pos || 0;
		host.targetPosition = host.trackPosition;
	}
}

export { installPages };

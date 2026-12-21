/**
 * Carousel core: goTo, position helpers, render loop, transitions,
 * control‐click handling, and tween/event wiring.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { isPlainObject } from '../../utils/isPlainObject.js';
import { isNode } from '../../utils/isNode.js';
import { isString } from '../../utils/isString.js';
import { getDirectChildren } from '../../utils/getDirectChildren.js';
import { extend } from '../../utils/extend.js';
import { map } from '../../utils/map.js';
import { clamp } from '../../utils/clamp.js';
import { addClass } from '../../utils/addClass.js';
import { removeClass } from '../../utils/removeClass.js';
import { toggleClass } from '../../utils/toggleClass.js';
import { Tween } from '../../libs/tween.js';
import {
	CLASS,
	ownClass,
	selectorForClassName,
} from '../../compat/legacyDom.js';

const preventDefaultIfCancelable = (event) => {
	if (event.cancelable) {
		event.preventDefault();
	}
};

/**
 * CSS class for a carousel transition In/Out step (Modula own name;
 * addClass/removeClass also toggle the legacy twin).
 *
 * @param {string} transitionName e.g. `fade`, `slide`, `crossfade`
 * @param {'In'|'Out'} suffix
 * @return {string}
 */
function transitionClass(transitionName, suffix) {
	const key = `${transitionName}${suffix}`;
	if (Object.prototype.hasOwnProperty.call(CLASS, key)) {
		return ownClass(/** @type {keyof typeof CLASS} */ (key));
	}
	return `modula-lightbox-${transitionName}${suffix}`;
}

/**
 * True when an animationend name belongs to a carousel transition.
 *
 * @param {string|undefined} animationName
 * @return {boolean}
 */
function isCarouselTransitionAnimation(animationName) {
	if (!animationName) {
		return false;
	}
	return (
		animationName.startsWith('modula-lightbox-') ||
		animationName.startsWith('f-')
	);
}

let documentClickListener;
let lastMouseMoveEvent;

const getElementByHash = (targetRef) =>
	document.getElementById(`${targetRef.split('#').pop()}`);

/**
 * Install navigation, rendering, transitions, tween setup, event wiring, and
 * control‐click handling onto the host.
 *
 * @param {object} host Shared carousel host object.
 */
function installNavigation(host) {
	// ── Position helpers ────────────────────────────────────────────────

	host.getPosition = function getPosition(ignoreInfinite) {
		let position = host.trackPosition;
		if (host.isInfinite && ignoreInfinite !== true) {
			const totalDim = host.getTotalSlideDim();
			position -=
				(Math.floor(
					(host.trackPosition - host.pages[0]?.pos || 0) / totalDim
				) || 0) * totalDim;
		}
		return position;
	};

	host.syncPageIndex = function syncPageIndex() {
		if (!host.tween) {
			return;
		}
		const newPageIndex = host.getPageIndexFromPosition(
			host.tween.isRunning()
				? host.tween.getEndValues().pos
				: host.trackPosition
		);
		if (newPageIndex !== host.currentPageIndex) {
			host.previousPageIndex = host.currentPageIndex;
			host.currentPageIndex = newPageIndex;
			host.updateCaption();
			host.updateControls();
			host.updateSlideIndexLabels();
			host.emit('change', host.currentPageIndex, host.previousPageIndex);
		}
	};

	// ── Transition helpers ──────────────────────────────────────────────

	host.clearTransition = function clearTransition(element) {
		if (!element || !isNode(element)) {
			return;
		}
		let transitionName = '';
		for (const className of Array.from(element.classList)) {
			const match = className.match(
				/^(?:modula-lightbox-|f-)(\w+)(In|Out)$/
			);
			if (match && match[1]) {
				transitionName = match[1] + '';
			}
		}
		if (!element || !transitionName) {
			return;
		}
		const slideIndex = parseInt(element.getAttribute('index') || '-1');
		const transitionClasses = [
			transitionClass(transitionName, 'Out'),
			transitionClass(transitionName, 'In'),
			'to-prev',
			'to-next',
			'from-prev',
			'from-next',
		];
		element.removeEventListener('animationend', host.onAnimationEnd);
		removeClass(element, transitionClasses.join(' '));
		host.slidesInTransition.delete(slideIndex);
	};

	host.stopTransitions = function stopTransitions() {
		if (!host.viewport) {
			return;
		}
		const wasInTransition = host.slidesInTransition.size > 0;
		for (const slide of host.filteredSlides) {
			host.clearTransition(slide.el);
		}
		host.slidesInTransition.clear();
		if (wasInTransition) {
			host.render();
		}
	};

	host.onAnimationEnd = function onAnimationEnd(event) {
		if (!isCarouselTransitionAnimation(event.animationName)) {
			return;
		}
		host.clearTransition(event.target);
		if (!host.slidesInTransition.size) {
			removeClass(host.container, 'in-transition');
			if (
				!host.isSettled &&
				Math.abs(
					host.instance.getPosition(true) - host.targetPosition
				) < 0.5
			) {
				host.isSettled = true;
				host.emit('settle');
			}
		}
		host.render();
	};

	// ── Controls ────────────────────────────────────────────────────────

	host.updateControls = function updateControls() {
		if (!host.container) {
			return;
		}
		for (const indexElement of host.container.querySelectorAll(
			'[data-carousel-index]'
		)) {
			indexElement.innerHTML = host.currentPageIndex + '';
		}
		for (const pageElement of host.container.querySelectorAll(
			'[data-carousel-page]'
		)) {
			pageElement.innerHTML = host.currentPageIndex + 1 + '';
		}
		for (const pagesElement of host.container.querySelectorAll(
			'[data-carousel-pages]'
		)) {
			pagesElement.innerHTML = host.pages.length + '';
		}

		const classes = host.getOption('classes') || {};
		const containerSelector = selectorForClassName(classes.container);
		const goToButtons = Array.from(
			host.container.querySelectorAll('[data-carousel-go-to]')
		).filter(
			(element) => element.closest(containerSelector) === host.container
		);
		for (const goToButton of goToButtons) {
			if (
				parseInt(goToButton.dataset?.carouselGoTo || '-1', 10) ===
				host.currentPageIndex
			) {
				goToButton.setAttribute('aria-current', 'true');
			} else {
				goToButton.removeAttribute('aria-current');
			}
		}

		const canPrev = host.canGoPrev();
		for (const prevButton of host.container.querySelectorAll(
			'[data-carousel-go-prev]'
		)) {
			prevButton.toggleAttribute('aria-disabled', !canPrev);
			if (canPrev) {
				prevButton.removeAttribute('tabindex');
			} else {
				prevButton.setAttribute('tabindex', '-1');
			}
		}

		const canNext = host.canGoNext();
		for (const nextButton of host.container.querySelectorAll(
			'[data-carousel-go-next]'
		)) {
			nextButton.toggleAttribute('aria-disabled', !canNext);
			if (canNext) {
				nextButton.removeAttribute('tabindex');
			} else {
				nextButton.setAttribute('tabindex', '-1');
			}
		}

		let canDownload = false;
		const firstSlide = host.pages[host.currentPageIndex]?.slides[0];
		if (
			firstSlide &&
			(firstSlide.downloadSrc ||
				('image' === firstSlide.type && firstSlide.src))
		) {
			canDownload = true;
		}
		for (const downloadButton of host.container.querySelectorAll(
			'[data-carousel-download]'
		)) {
			downloadButton.toggleAttribute('aria-disabled', !canDownload);
		}
	};

	// ── Click handling ──────────────────────────────────────────────────

	host.handleControlClick = function handleControlClick(event) {
		if (event.defaultPrevented) {
			return;
		}
		const clickedElement = event.composedPath()[0];
		const triggerElement = clickedElement.closest('[data-carousel-target]');
		const targetId = triggerElement?.dataset?.carouselTarget;
		if (targetId) {
			if (getElementByHash(targetId) !== host.container) {
				return;
			}
		}

		if (clickedElement.closest('[data-carousel-go-prev]')) {
			preventDefaultIfCancelable(event);
			host.instance.prev();
			return;
		}
		if (clickedElement.closest('[data-carousel-go-next]')) {
			preventDefaultIfCancelable(event);
			host.instance.next();
			return;
		}

		const goToElement = clickedElement.closest('[data-carousel-go-to]');
		if (goToElement) {
			preventDefaultIfCancelable(event);
			host.instance.goTo(
				parseFloat(goToElement.dataset.carouselGoTo || '') || 0
			);
			return;
		}

		if (clickedElement.closest('[data-carousel-download]')) {
			preventDefaultIfCancelable(event);
			const slide = host.pages[host.currentPageIndex]?.slides[0];
			if (
				slide &&
				(slide.downloadSrc || ('image' === slide.type && slide.src))
			) {
				const filename = slide.downloadFilename;
				const link = document.createElement('a');
				const downloadSrc = slide.downloadSrc || slide.src || '';
				link.href = downloadSrc;
				link.target = '_blank';
				link.download = filename || downloadSrc;
				link.click();
			}
		}
	};

	host.onClick = function onClick(event) {
		host.handleControlClick(event);
		host.emit('click', event);
	};

	function onMouseMove(event) {
		lastMouseMoveEvent = event;
	}

	host.getLastMouseMove = function getLastMouseMove() {
		return lastMouseMoveEvent;
	};

	// ── goTo with CSS-transition support ────────────────────────────────

	host.goTo = function goTo(newPageIndex, args = {}) {
		const { transition, tween: tweenOptions } = {
			transition: host.options.transition,
			tween: host.options.tween,
			...(args || {}),
		};
		if (!host.container || !host.tween) {
			return;
		}
		const pageCount = host.pages.length;
		if (!pageCount) {
			return;
		}

		if (attemptCssTransition(newPageIndex, transition)) {
			return;
		}

		newPageIndex = host.isInfinite
			? ((newPageIndex % pageCount) + pageCount) % pageCount
			: clamp(0, newPageIndex, pageCount - 1);

		const pagePosition = host.pages[newPageIndex || 0]?.pos || 0;
		host.targetPosition = pagePosition;

		const currentPosition = host.tween.isRunning()
			? host.tween.getEndValues().pos
			: host.trackPosition;

		if (Math.abs(host.targetPosition - currentPosition) < 1) {
			host.trackPosition = host.targetPosition;
			if (host.currentPageIndex !== newPageIndex) {
				host.updateCaption();
				host.previousPageIndex = host.currentPageIndex;
				host.currentPageIndex = newPageIndex;
				host.updateControls();
				host.updateSlideIndexLabels();
				host.emit(
					'change',
					host.currentPageIndex,
					host.previousPageIndex
				);
			}
			host.render();
			if (!host.isSettled) {
				host.isSettled = true;
				host.emit('settle');
			}
			return;
		}

		host.tween.pause();
		host.stopTransitions();

		if (host.isInfinite) {
			const totalDim = host.getTotalSlideDim();
			const loopCount =
				Math.floor((currentPosition - host.pages[0]?.pos) / totalDim) ||
				0;
			const basePosition = host.targetPosition + loopCount * totalDim;
			host.targetPosition = [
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

		if (transition !== false && isPlainObject(tweenOptions)) {
			host.tween
				.spring(extend({}, host.options.tween, tweenOptions))
				.from({ pos: host.trackPosition })
				.to({ pos: host.targetPosition })
				.start();
		} else {
			host.trackPosition = host.targetPosition;
			host.syncPageIndex();
			host.render();
			if (!host.isSettled) {
				host.isSettled = true;
				host.emit('settle');
			}
		}
	};

	function attemptCssTransition(targetIndex, transitionName) {
		if (
			!(
				host.container &&
				host.viewportDim &&
				host.tween &&
				transitionName &&
				isString(transitionName) &&
				'tween' !== transitionName
			)
		) {
			return false;
		}

		for (const visibleSlide of host.visibleSlides) {
			if (host.viewportDim - visibleSlide.dim > 0.5) {
				return false;
			}
		}

		if (host.overflowBefore > 0.5 || host.overflowAfter > 0.5) {
			return;
		}

		const totalPages = host.pages.length;
		let direction = targetIndex > host.currentPageIndex ? 1 : -1;
		targetIndex = host.isInfinite
			? ((targetIndex % totalPages) + totalPages) % totalPages
			: clamp(0, targetIndex, totalPages - 1);
		if (host.isRtl) {
			direction *= -1;
		}

		const currentSlide = host.pages[host.currentPageIndex]?.slides[0];
		const currentSlideIndex = currentSlide?.index;
		const targetSlide = host.pages[targetIndex]?.slides[0];
		const targetSlideIndex = targetSlide?.index;
		const targetPagePosition = host.pages[targetIndex]?.pos;

		if (
			targetSlideIndex === undefined ||
			currentSlideIndex === undefined ||
			currentSlideIndex === targetSlideIndex ||
			host.trackPosition === targetPagePosition ||
			Math.abs(host.viewportDim - (targetSlide?.dim || 0)) > 1
		) {
			return false;
		}

		host.isSettled = false;
		host.tween.pause();
		host.stopTransitions();
		addClass(host.container, 'in-transition');
		host.trackPosition = host.targetPosition = targetPagePosition;

		const currentSlideElement = host.attachSlideElement(currentSlide);
		const targetSlideElement = host.attachSlideElement(targetSlide);

		host.syncPageIndex();

		if (currentSlideElement) {
			host.slidesInTransition.add(currentSlideIndex);
			currentSlideElement.style.transform = '';
			currentSlideElement.addEventListener(
				'animationend',
				host.onAnimationEnd
			);
			removeClass(currentSlideElement, host.options.classes.isSelected);
			currentSlideElement.inert = false;
			addClass(
				currentSlideElement,
				`${transitionClass(transitionName, 'Out')} to-${
					direction > 0 ? 'next' : 'prev'
				}`
			);
		}

		if (targetSlideElement) {
			host.slidesInTransition.add(targetSlideIndex);
			targetSlideElement.style.transform = '';
			targetSlideElement.addEventListener(
				'animationend',
				host.onAnimationEnd
			);
			addClass(targetSlideElement, host.options.classes.isSelected);
			targetSlideElement.inert = false;
			addClass(
				targetSlideElement,
				`${transitionClass(transitionName, 'In')} from-${
					direction > 0 ? 'prev' : 'next'
				}`
			);
		}

		host.render();
		return true;
	}

	// ── Prev / Next helpers ─────────────────────────────────────────────

	host.canGoPrev = function canGoPrev() {
		return host.isInfinite || host.currentPageIndex > 0;
	};

	host.canGoNext = function canGoNext() {
		return host.isInfinite || host.currentPageIndex < host.pages.length - 1;
	};

	// ── Render ──────────────────────────────────────────────────────────

	host.render = function render() {
		if (!host.container || !host.viewport) {
			return;
		}
		host.visibleSlides = host.findVisibleSlides();

		const selectedElements = new Set();
		const renderedSlides = [];
		const currentPage = host.pages[host.currentPageIndex];
		const setTransform = host.options.setTransform;
		let maxHeight;

		for (const slide of host.filteredSlides) {
			const isTransitioning = host.slidesInTransition.has(slide.index);
			const isVisible = host.visibleSlides.indexOf(slide) > -1;
			const isOnCurrentPage = currentPage?.slides?.indexOf(slide) > -1;

			if (slide.isVirtual && !isTransitioning && !isVisible) {
				continue;
			}

			const slideElement = host.attachSlideElement(slide);
			if (!slideElement) {
				continue;
			}

			renderedSlides.push(slide);
			if (isOnCurrentPage) {
				selectedElements.add(slideElement);
			}

			if (host.getOption('adaptiveHeight') && isOnCurrentPage) {
				const contentHeight = (
					slideElement.lastElementChild || slideElement
				).getBoundingClientRect().height;
				maxHeight =
					maxHeight == null // eslint-disable-line eqeqeq -- intentional == for null/undefined coercion
						? contentHeight
						: Math.max(maxHeight, contentHeight);
			}
		}

		if (host.viewport && maxHeight) {
			host.viewport.style.height = `${maxHeight}px`;
		}

		const viewportSlideElements = [
			...getDirectChildren(
				host.viewport,
				selectorForClassName(host.options.classes.slide)
			),
		];
		viewportSlideElements.forEach((slideElement) => {
			toggleClass(
				slideElement,
				host.options.classes.isSelected,
				selectedElements.has(slideElement)
			);

			const slide =
				host.slides[
					parseInt(slideElement.getAttribute('index') || '-1')
				];
			if (!slide) {
				slideElement.remove();
				host.clearTransition(slideElement);
				return;
			}

			const isTransitioning = host.slidesInTransition.has(slide.index);
			const isVisible = host.visibleSlides.indexOf(slide) > -1;

			if (slide.isVirtual && !isTransitioning && !isVisible) {
				host.detachSlideElement(slide);
				return;
			}

			slideElement.inert = !isVisible;

			if (setTransform === false) {
				return;
			}

			const slidePosition = slide.pos
				? Math.round(1e4 * slide.pos) / 1e4
				: 0;
			let posX = 0;
			let posY = 0;
			let xPercent = 0;
			let yPercent = 0;

			if (!isTransitioning) {
				posX = host.isVertical
					? 0
					: host.isRtl
						? -1 * slidePosition
						: slidePosition;
				posY = host.isVertical ? slidePosition : 0;
				xPercent = map(posX, 0, slide.dim, 0, 100);
				yPercent = map(posY, 0, slide.dim, 0, 100);
			}

			if (setTransform instanceof Function && !isTransitioning) {
				setTransform(host.instance, slide, {
					x: posX,
					y: posY,
					xPercent,
					yPercent,
				});
			} else {
				slideElement.style.transform =
					posX || posY
						? `translate3d(${xPercent}%, ${yPercent}%,0)`
						: '';
			}
		});

		host.emit('render', renderedSlides);
	};

	// ── Tween setup ─────────────────────────────────────────────────────

	host.initTween = function initTween() {
		host.tween = Tween()
			.on('start', () => {
				if (host.gestures && host.gestures.isPointerDown()) {
					return;
				}
				host.syncPageIndex();
				host.render();
			})
			.on('step', (tweenValues) => {
				const previousPosition = host.trackPosition;
				host.trackPosition = tweenValues.pos;
				if (host.trackPosition !== previousPosition) {
					host.isSettled = false;
					host.render();
				}
			})
			.on('end', (tweenValues) => {
				if (host.gestures?.isPointerDown()) {
					return;
				}
				host.trackPosition = tweenValues.pos;
				if (
					host.tween &&
					!host.isInfinite &&
					(host.trackPosition < host.minPosition ||
						host.trackPosition > host.maxPosition)
				) {
					host.tween
						.spring({
							clamp: true,
							mass: 1,
							tension: 200,
							friction: 25,
							velocity: 0,
							restDelta: 1,
							restSpeed: 1,
						})
						.from({ pos: host.trackPosition })
						.to({
							pos: clamp(
								host.minPosition,
								host.trackPosition,
								host.maxPosition
							),
						})
						.start();
				} else if (!host.isSettled) {
					host.isSettled = true;
					host.emit('settle');
				}
			});
	};

	// ── DOM event wiring (resize observer, clicks, mousemove) ───────────

	host.initEvents = function initEvents() {
		if (!host.container || !host.viewport) {
			return;
		}

		host.container.addEventListener('click', host.onClick);
		document.addEventListener('mousemove', onMouseMove);

		if (!documentClickListener) {
			documentClickListener = function (event) {
				const clickedElement = event.target;
				if (!(clickedElement instanceof Element)) {
					return;
				}
				const triggerElement = clickedElement.closest(
					'[data-carousel-target]'
				);
				const targetId = triggerElement?.dataset?.carouselTarget;
				if (targetId) {
					const targetElement = getElementByHash(targetId);
					const targetCarousel = targetElement?.carousel;
					targetCarousel?.emit('click', event);
				}
			};
			document.addEventListener('click', documentClickListener);
		}

		const viewportRect = host.viewport.getBoundingClientRect();
		host.viewportHeight = viewportRect.height;
		host.viewportWidth = viewportRect.width;

		if (!host.resizeObserver) {
			let frameRequest = null;
			host.resizeObserver = new ResizeObserver(() => {
				if (frameRequest) {
					return;
				}
				frameRequest = requestAnimationFrame(() => {
					handleResize();
					frameRequest = null;
				});
			});
			host.resizeObserver.observe(host.viewport);
		}
	};

	function handleResize() {
		if (host.state !== 1 || !host.viewport) {
			return;
		}
		const pageCount = host.pages.length;
		const newRect = host.viewport.getBoundingClientRect();
		const newHeight = newRect.height;
		const newWidth = newRect.width;

		if (
			pageCount > 1 &&
			((host.isVertical &&
				Math.abs(newHeight - host.viewportHeight) < 0.5) ||
				(!host.isVertical &&
					Math.abs(newWidth - host.viewportWidth) < 0.5))
		) {
			return;
		}

		host.updateMetrics();
		host.updateGestures();
		host.viewportHeight = newHeight;
		host.viewportWidth = newWidth;

		if (
			(host.isVertical && !host.viewportHeight) ||
			(!host.isVertical && !host.viewportWidth)
		) {
			return;
		}
		if (!host.container || !host.viewport) {
			return;
		}

		if (pageCount === host.pages.length && host.gestures?.isPointerDown()) {
			return;
		}

		if (
			host.getOption('dragFree') &&
			(host.isInfinite ||
				(host.trackPosition > host.minPosition &&
					host.trackPosition < host.maxPosition))
		) {
			host.syncPageIndex();
			host.render();
		} else {
			host.goTo(host.currentPageIndex, { transition: false });
		}
	}

	// ── Layout init ─────────────────────────────────────────────────────

	host.initLayout = function initLayout() {
		if (!host.container) {
			return;
		}
		const classes = host.getOption('classes') || {};
		addClass(host.container, classes.container);

		const customStyle = host.getOption('style');
		if (customStyle && isPlainObject(customStyle)) {
			for (const [property, value] of Object.entries(customStyle)) {
				host.container.style.setProperty(property, value);
			}
		}

		const containerSelector = selectorForClassName(classes.container);
		host.viewport =
			Array.from(
				host.container.querySelectorAll(
					selectorForClassName(classes.viewport)
				)
			)
				.filter(
					(viewportCandidate) =>
						viewportCandidate.closest(containerSelector) ===
						host.container
				)
				.pop() || null;

		if (!host.viewport) {
			host.viewport = document.createElement('div');
			host.viewport.append(
				...getDirectChildren(
					host.container,
					selectorForClassName(classes.slide)
				)
			);
			host.container.insertAdjacentElement('afterbegin', host.viewport);
		}
		// A viewport found by its legacy class gets the own class too: the
		// carousel CSS targets the own class only.
		addClass(host.viewport, classes.viewport);

		host.container.carousel = host.instance;
		host.emit('initLayout');
	};

	// ── Plugin init ─────────────────────────────────────────────────────

	host.initPlugins = function initPlugins() {
		for (const [pluginName, pluginFactory] of Object.entries({
			...host.userPlugins,
			...(host.options.plugins || {}),
		})) {
			if (
				pluginName &&
				!host.plugins[pluginName] &&
				pluginFactory instanceof Function
			) {
				const plugin = pluginFactory();
				plugin.init(host.instance, host.CarouselRef);
				host.plugins[pluginName] = plugin;
			}
		}
		host.emit('initPlugins');
	};

	// ── Teardown ────────────────────────────────────────────────────────

	host.teardown = function teardown() {
		host.container?.removeEventListener('click', host.onClick);
		document.removeEventListener('mousemove', onMouseMove);
		host.slidesInTransition.clear();
		host.resizeObserver?.disconnect();
		host.resizeObserver = undefined;

		for (const slide of host.slides) {
			const slideElement = slide.el;
			if (slideElement && isNode(slideElement)) {
				slide.state = undefined;
				host.hideLoading(slide);
				host.hideError(slide);
				if (slide.isVirtual) {
					host.detachSlideElement(slide);
					slide.el = undefined;
				} else {
					host.clearTransition(slideElement);
					slideElement.style.transform = '';
					if (
						host.viewport &&
						!host.viewport.contains(slideElement)
					) {
						host.viewport.appendChild(slideElement);
					}
				}
			}
		}

		for (const plugin of Object.values(host.plugins)) {
			plugin?.destroy();
		}
		host.plugins = {};

		host.gestures?.destroy();
		host.gestures = undefined;
		host.tween?.destroy();
		host.tween = undefined;

		for (const [key, className] of Object.entries(
			host.options.classes || {}
		)) {
			if ('container' !== key) {
				removeClass(host.container, className);
			}
		}
		removeClass(host.viewport, 'is-draggable');
	};
}

export { installNavigation };

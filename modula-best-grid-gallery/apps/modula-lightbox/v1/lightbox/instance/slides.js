/**
 * Slide lifecycle for a lightbox instance: attach, detach, reveal,
 * close-button, counters, gestures and the carousel-ready handler.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { isString } from '../../utils/isString.js';
import { getScrollableParent } from '../../utils/getScrollableParent.js';
import { addClass } from '../../utils/addClass.js';
import { removeClass } from '../../utils/removeClass.js';
import { toggleClass } from '../../utils/toggleClass.js';
import { map } from '../../utils/map.js';
import { stringToHtml } from '../../utils/strToHtml.js';
import { Tween } from '../../libs/tween.js';
import { Gestures, isTouchEvent } from '../../libs/gestures.js';
import { PanzoomAction } from '../../panzoom/panzoom.js';

import {
	ATTR,
	CSS_VAR,
	elementHasClass,
	ownClass,
	selectorFor,
} from '../../compat/legacyDom.js';
/** @type {Function} Shared event canceller. */
const cancelEvent = (event) => {
	if (event.cancelable) {
		event.preventDefault();
	}
};

/**
 * Run a CSS animation class and invoke a callback when it ends.
 *
 * @param {HTMLElement|null} element   Target element.
 * @param {string}           className Animation class name.
 * @param {Function}         callback  Called when animation ends.
 */
const runClassAnimation = (element = null, className = '', callback) => {
	if (!element || !element.parentElement || !className) {
		if (callback) {
			callback();
		}
		return;
	}
	endAnimation(element);

	const onAnimationEnd = (event) => {
		if (event.target !== element || !element.dataset.animationName) {
			return;
		}
		element.removeEventListener('animationend', onAnimationEnd);
		delete element.dataset.animationName;
		if (callback) {
			callback();
		}
		removeClass(element, className);
	};

	element.dataset.animationName = className;
	element.addEventListener('animationend', onAnimationEnd);
	addClass(element, className);
};

/**
 * Force-end any pending animation on an element.
 *
 * @param {HTMLElement|null} element Target element.
 */
const endAnimation = (element) => {
	if (element) {
		element.dispatchEvent(
			new CustomEvent('animationend', {
				bubbles: false,
				cancelable: true,
				currentTarget: element,
			})
		);
	}
};

/**
 * Install slide-lifecycle methods on the host object.
 *
 * @param {Object} host      Shared instance state.
 * @param {number} stateReady Value of LightboxState.Ready.
 */
export function installSlides(host, stateReady) {
	host.focusOnOpen = function focusOnOpen() {
		removeClass(host.container, 'is-revealing');
		try {
			if (
				host.dialog &&
				host.dialog.ownerDocument.activeElement === host.dialog
			) {
				const target =
					host.container?.querySelector('[autofocus]') ||
					host.container;
				target.focus();
			}
		} catch (_error) {
			/* focus may throw in edge cases */
		}
	};

	host.addCloseButton = function addCloseButton(slide) {
		const {
			el: slideEl,
			htmlEl: htmlElement,
			panzoomRef: panzoom,
			closeButtonEl,
		} = slide;
		const wrapper = panzoom ? panzoom.getWrapper() : htmlElement;
		if (!slideEl || !slideEl.parentElement || !wrapper) {
			return;
		}
		let showCloseButton = host.getOption('closeButton');
		if ('auto' === showCloseButton) {
			showCloseButton =
				true !== host.carousel?.getPlugins().Toolbar?.isEnabled();
		}
		if (showCloseButton) {
			if (!closeButtonEl) {
				const closeButton = stringToHtml(
					host.localize(host.getOption('closeButtonTpl'))
				);
				if (closeButton) {
					addClass(closeButton, 'is-close-button');
					slide.closeButtonEl = wrapper.insertAdjacentElement(
						'afterbegin',
						closeButton
					);
					addClass(slideEl, 'has-close-btn');
				}
			}
		} else {
			host.removeCloseButton(slide);
		}
	};

	host.removeCloseButton = function removeCloseButton(slide) {
		if (slide.closeButtonEl) {
			slide.closeButtonEl.remove();
			slide.closeButtonEl = undefined;
		}
		removeClass(slide.el, 'has-close-btn');
	};

	host.updateCounters = function updateCounters() {
		if (!host.container) {
			return;
		}
		const pageCount = host.carousel?.getPages().length || 0;
		const pageIndex = host.carousel?.getPageIndex() || 0;
		const counterEls = host.container.querySelectorAll(
			`[${ATTR.index}],[${ATTR.page}],[${ATTR.pages}]`
		);
		for (const counterEl of counterEls) {
			if (counterEl.hasAttribute(ATTR.index)) {
				counterEl.textContent = String(pageIndex);
			} else if (counterEl.hasAttribute(ATTR.page)) {
				counterEl.textContent = String(pageIndex + 1);
			} else {
				counterEl.textContent = String(pageCount);
			}
		}
	};

	host.updateThumbsClasses = function updateThumbsClasses() {
		const thumbs = host.carousel?.getPlugins().Thumbs;
		toggleClass(host.container, 'has-thumbs', thumbs?.isEnabled() || false);
		toggleClass(
			host.container,
			'has-vertical-thumbs',
			!!thumbs &&
				('scrollable' === thumbs.getType() ||
					true === thumbs.getCarousel()?.isVertical())
		);
	};

	/**
	 * Check whether a thumbnail element is visible in the viewport.
	 *
	 * @param {HTMLElement} element Thumbnail element.
	 * @return {boolean} True when at least partially visible.
	 */
	function isThumbVisible(element) {
		const elementRect = element.getBoundingClientRect();
		const transformedEl = element.closest('[style]');
		const transformParent = transformedEl?.parentElement;
		if (transformedEl && transformedEl.style.transform && transformParent) {
			const parentRect = transformParent.getBoundingClientRect();
			if (
				elementRect.left < parentRect.left ||
				elementRect.left >
					parentRect.left + parentRect.width - elementRect.width
			) {
				return false;
			}
			if (
				elementRect.top < parentRect.top ||
				elementRect.top >
					parentRect.top + parentRect.height - elementRect.height
			) {
				return false;
			}
		}
		const viewportHeight = Math.max(
			document.documentElement.clientHeight,
			window.innerHeight
		);
		const viewportWidth = Math.max(
			document.documentElement.clientWidth,
			window.innerWidth
		);
		return !(
			elementRect.bottom < 0 ||
			elementRect.top - viewportHeight >= 0 ||
			elementRect.right < 0 ||
			elementRect.left - viewportWidth >= 0
		);
	}

	host.getThumbZoomPosition = function getThumbZoomPosition(slide) {
		const thumbEl = slide.thumbEl;
		if (!thumbEl || !isThumbVisible(thumbEl)) {
			return undefined;
		}
		const wrapperRect = slide.panzoomRef
			?.getWrapper()
			?.getBoundingClientRect();
		const wrapperWidth = wrapperRect?.width;
		const wrapperHeight = wrapperRect?.height;
		if (!wrapperWidth || !wrapperHeight) {
			return undefined;
		}
		const thumbRect = thumbEl.getBoundingClientRect();
		let thumbWidth = thumbRect.width;
		let thumbHeight = thumbRect.height;
		let thumbLeft = thumbRect.left;
		let thumbTop = thumbRect.top;
		if (!thumbRect || !thumbWidth || !thumbHeight) {
			return undefined;
		}
		if (thumbEl instanceof HTMLImageElement) {
			const objectFit = window
				.getComputedStyle(thumbEl)
				.getPropertyValue('object-fit');
			if ('contain' === objectFit || 'scale-down' === objectFit) {
				const { width: fittedWidth, height: fittedHeight } = ((
					width,
					height,
					maxWidth,
					maxHeight,
					fit = 'contain'
				) => {
					if (
						'contain' === fit ||
						width > maxWidth ||
						height > maxHeight
					) {
						const ratioX = maxWidth / width;
						const ratioY = maxHeight / height;
						const ratio = Math.min(ratioX, ratioY);
						width *= ratio;
						height *= ratio;
					}
					return { width, height };
				})(
					thumbEl.naturalWidth,
					thumbEl.naturalHeight,
					thumbWidth,
					thumbHeight,
					objectFit
				);
				thumbLeft += 0.5 * (thumbWidth - fittedWidth);
				thumbTop += 0.5 * (thumbHeight - fittedHeight);
				thumbWidth = fittedWidth;
				thumbHeight = fittedHeight;
			}
		}
		if (
			Math.abs(wrapperWidth / wrapperHeight - thumbWidth / thumbHeight) >
			0.1
		) {
			return undefined;
		}
		return {
			x:
				thumbLeft +
				0.5 * thumbWidth -
				(wrapperRect.left + 0.5 * wrapperWidth),
			y:
				thumbTop +
				0.5 * thumbHeight -
				(wrapperRect.top + 0.5 * wrapperHeight),
			scale: thumbWidth / wrapperWidth,
		};
	};

	host.scrollTriggerIntoView = function scrollTriggerIntoView() {
		const triggerEl = host.getTriggerEl();
		if (!triggerEl) {
			return;
		}
		const rect = triggerEl.getBoundingClientRect();
		const inViewport =
			rect.bottom > 0 &&
			rect.right > 0 &&
			rect.left <
				(window.innerWidth || document.documentElement.clientWidth) &&
			rect.top <
				(window.innerHeight || document.documentElement.clientHeight);
		if (inViewport) {
			return;
		}
		if (triggerEl.closest('[inert]')) {
			return;
		}
		triggerEl.scrollIntoView({
			behavior: 'instant',
			block: 'center',
			inline: 'center',
		});
	};

	host.revealSlide = function revealSlide(slide) {
		if (
			!host.isOpening ||
			!host.carousel ||
			host.carousel.getState() !== 1 ||
			!slide ||
			slide.index !== host.carousel.getOptions().initialPage ||
			!slide.el ||
			!slide.el.parentElement
		) {
			return;
		}
		if (slide.state !== undefined && slide.state !== 1) {
			return;
		}
		host.isOpening = false;
		const panzoom = slide.panzoomRef;
		const tween = panzoom?.getTween();
		const zoomFrom =
			host.getOption('zoomEffect') && tween
				? host.getThumbZoomPosition(slide)
				: undefined;
		if (panzoom && tween && zoomFrom) {
			const {
				x: startX,
				y: startY,
				scale: startScale,
			} = panzoom.getStartPosition();
			tween
				.spring({
					tension: 215,
					friction: 25,
					restDelta: 0.001,
					restSpeed: 0.001,
					maxSpeed: Infinity,
				})
				.from(zoomFrom)
				.to({ x: startX, y: startY, scale: startScale })
				.start();
			return;
		}
		const contentEl = panzoom?.getContent() || slide.htmlEl;
		if (contentEl) {
			runClassAnimation(contentEl, host.getOption('showClass', slide));
		}
	};

	host.onSlideClick = function onSlideClick(event) {
		if (!host.isTopMost()) {
			return;
		}
		if (host.state !== stateReady) {
			cancelEvent(event);
			event.stopPropagation();
			return;
		}
		if (event.defaultPrevented) {
			return;
		}
		if (!Gestures.isClickAllowed()) {
			return;
		}
		const clickedEl = event.composedPath()[0];
		if (
			clickedEl.closest(selectorFor('lightboxCarousel')) &&
			elementHasClass(clickedEl, 'lightboxSlide')
		) {
			host.handleDismissClick(event);
		}
	};

	/**
	 * Handle inline / clone slide content on attach.
	 *
	 * @param {Object} inlineSlide Slide being attached.
	 */
	function handleInlineSlide(inlineSlide) {
		if (!host.carousel || !inlineSlide || !inlineSlide.el) {
			return;
		}
		let htmlElement = null;
		if (isString(inlineSlide.src)) {
			const elementId = inlineSlide.src.split('#', 2).pop();
			htmlElement = elementId ? document.getElementById(elementId) : null;
		}
		if (!htmlElement) {
			host.carousel?.showError(inlineSlide, '{{ELEMENT_NOT_FOUND}}');
			return;
		}

		addClass(htmlElement, ownClass('html'));
		if (
			'clone' === inlineSlide.type ||
			htmlElement.closest(selectorFor('lightboxCarousel'))
		) {
			htmlElement = htmlElement.cloneNode(true);
			const animationName = htmlElement.dataset.animationName;
			if (animationName) {
				htmlElement.classList.remove(animationName);
				delete htmlElement.dataset.animationName;
			}
			let cloneId = htmlElement.getAttribute('id');
			cloneId = cloneId
				? `${cloneId}--clone`
				: `clone-${host.id}-${inlineSlide.index}`;
			htmlElement.setAttribute('id', cloneId);
		} else if (htmlElement.parentNode) {
			const placeholder = document.createElement('div');
			placeholder.inert = true;
			htmlElement.parentNode.insertBefore(placeholder, htmlElement);
			inlineSlide.placeholderEl = placeholder;
		}

		inlineSlide.htmlEl = htmlElement;
		addClass(inlineSlide.el, 'has-html');
		inlineSlide.el.prepend(htmlElement);
		htmlElement.classList.remove('hidden');
		if ('none' === htmlElement.style.display) {
			htmlElement.style.display = '';
		}
		if (
			'none' === getComputedStyle(htmlElement).getPropertyValue('display')
		) {
			htmlElement.style.display = htmlElement.dataset.display || 'flex';
		}
		host.carousel?.emit('contentReady', inlineSlide);
	}

	/**
	 * Handle AJAX slide content on attach.
	 *
	 * @param {Object} ajaxSlide Slide being attached.
	 */
	function handleAjaxSlide(ajaxSlide) {
		const slideEl = ajaxSlide.el;
		if (!slideEl) {
			return;
		}
		if (ajaxSlide.htmlEl || ajaxSlide.xhr) {
			return;
		}
		host.carousel?.showLoading(ajaxSlide);
		ajaxSlide.state = 0;

		const xhr = new XMLHttpRequest();
		xhr.onreadystatechange = function () {
			if (
				xhr.readyState !== XMLHttpRequest.DONE ||
				host.state !== stateReady
			) {
				return;
			}
			host.carousel?.hideLoading(ajaxSlide);
			ajaxSlide.state = 1;
			if (200 !== xhr.status) {
				host.carousel?.showError(ajaxSlide);
				return;
			}

			const responseHtml = xhr.responseText + '';
			let htmlElement = null;
			let filteredElement = null;
			if (ajaxSlide.filter) {
				const wrapper = document.createElement('div');
				wrapper.innerHTML = responseHtml;
				filteredElement = wrapper.querySelector(ajaxSlide.filter + '');
			}
			if (filteredElement && filteredElement instanceof HTMLElement) {
				htmlElement = filteredElement;
			} else {
				htmlElement = document.createElement('div');
				htmlElement.innerHTML = responseHtml;
			}
			addClass(htmlElement, ownClass('html'));
			ajaxSlide.htmlEl = htmlElement;
			slideEl.classList.add('has-html');
			slideEl.classList.add('has-ajax');
			slideEl.prepend(htmlElement);
			host.carousel?.emit('contentReady', ajaxSlide);
		};

		const postData = host.getOption('ajax') || null;
		xhr.open(postData ? 'POST' : 'GET', ajaxSlide.src + '');
		xhr.setRequestHeader(
			'Content-Type',
			'application/x-www-form-urlencoded'
		);
		xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
		xhr.send(postData);
		ajaxSlide.xhr = xhr;
	}

	host.onAttachSlideEl = function onAttachSlideEl(_carousel, slide) {
		host.addCloseButton(slide);
		host.updateCounters();
		slide.el?.addEventListener('click', host.onSlideClick);
		if ('inline' === slide.type || 'clone' === slide.type) {
			handleInlineSlide(slide);
		}
		if ('ajax' === slide.type) {
			handleAjaxSlide(slide);
		}
	};

	host.onDetachSlideEl = function onDetachSlideEl(_carousel, slide) {
		host.removeCloseButton(slide);
		slide.el?.removeEventListener('click', host.onSlideClick);
		if ('inline' === slide.type || 'clone' === slide.type) {
			const htmlElement = slide.htmlEl;
			const placeholder = slide.placeholderEl;
			if (htmlElement) {
				if (
					'none' !==
					getComputedStyle(htmlElement).getPropertyValue('display')
				) {
					htmlElement.style.display = 'none';
				}
				// eslint-disable-next-line no-unused-expressions -- Force layout recalc.
				htmlElement.offsetHeight;
			}
			if (placeholder) {
				if (htmlElement && placeholder.parentNode) {
					placeholder.parentNode.insertBefore(
						htmlElement,
						placeholder
					);
				}
				placeholder.remove();
			}
			slide.htmlEl = undefined;
			slide.placeholderEl = undefined;
		}
		if (slide.xhr) {
			slide.xhr.abort();
			slide.xhr = undefined;
		}
	};

	host.onChange = function onChange() {
		host.isOpening = false;
		if (host.container && host.carousel) {
			host.container.classList.remove('is-revealing');
		}
		host.updateCounters();
		const syncCarousel = host.getOption('sync');
		if (host.carousel && syncCarousel) {
			const pageIndex =
				syncCarousel.getPageIndex(host.carousel.getPageIndex()) || 0;
			syncCarousel.goTo(pageIndex, { transition: false, tween: false });
		}
	};

	host.onSettle = function onSettle() {
		if (host.carousel?.canGoNext()) {
			host.startIdleTimer();
		} else {
			host.deactivateIdle();
		}
	};

	host.onContentLoading = function onContentLoading(_carousel, slide) {
		host.addCloseButton(slide);
	};

	host.onContentReady = function onContentReady(_carousel, slide) {
		host.addCloseButton(slide);
		host.revealSlide(slide);
	};

	/**
	 * Set up drag-to-close gestures on the carousel viewport.
	 */
	function initGestures() {
		const viewport = host.carousel?.getViewport();
		if (!host.carousel || !viewport) {
			return;
		}
		host.gestures = Gestures(viewport).init();
		if (!host.gestures) {
			return;
		}
		host.updateGestures();

		let isDragging = false;
		let dragOffset = 0;
		let targetOffset = 0;
		let savedPanzoomOptions = {};
		let startScale = 1;

		function springToOffset() {
			host.dragTween
				?.spring({
					clamp: true,
					mass: 1,
					tension: 0 === targetOffset ? 140 : 960,
					friction: 17,
					restDelta: 0.1,
					restSpeed: 0.1,
					maxSpeed: Infinity,
				})
				.from({ y: dragOffset })
				.to({ y: targetOffset })
				.start();
			const viewportHeight =
				host.carousel?.getViewport()?.getBoundingClientRect().height ||
				0;
			const panzoom = host.getSlide()?.panzoomRef;
			if (!viewportHeight || !panzoom) {
				return;
			}
			if (0 === targetOffset) {
				panzoom.execute(PanzoomAction.Reset);
			} else {
				const scale = map(
					Math.abs(dragOffset),
					0,
					0.33 * viewportHeight,
					startScale,
					0.77 * startScale,
					false
				);
				panzoom.execute(PanzoomAction.ZoomTo, { scale });
			}
		}

		const canDragToClose = (gestureEvent) => {
			const srcEvent = gestureEvent.srcEvent;
			const targetEl = srcEvent.target;
			return (
				host.getOption('dragToClose') &&
				host.carousel &&
				!(isTouchEvent(srcEvent) && srcEvent.touches?.length > 1) &&
				targetEl &&
				!getScrollableParent(targetEl)
			);
		};

		host.dragTween = Tween().on('step', (values) => {
			if (!host.container || !viewport || host.state !== stateReady) {
				return;
			}
			const height = viewport.getBoundingClientRect().height;
			dragOffset = Math.min(height, Math.max(-1 * height, values.y));
			const opacity = map(
				Math.abs(dragOffset),
				0,
				0.65 * height,
				1,
				0.2,
				true
			);
			host.container.style.setProperty(CSS_VAR.dragOpacity, opacity + '');
			host.container.style.setProperty(
				CSS_VAR.dragOffset,
				dragOffset + 'px'
			);
		});

		host.gestures
			.on('start', function () {
				if (!isDragging) {
					host.dragTween?.pause();
					targetOffset = dragOffset;
				}
			})
			.on('panstart', (gestureEvent) => {
				if (
					isDragging ||
					!canDragToClose(gestureEvent) ||
					'y' !== gestureEvent.axis
				) {
					isDragging = false;
					return;
				}
				cancelEvent(gestureEvent.srcEvent);
				isDragging = true;
				host.scrollTriggerIntoView();
				host.carousel?.getViewport()?.classList.add('is-dragging');
				const panzoom = host.getSlide()?.panzoomRef;
				if (panzoom) {
					startScale = panzoom.getTransform().scale || 1;
					const panzoomOptions = panzoom.getOptions();
					savedPanzoomOptions = { ...panzoomOptions };
					panzoomOptions.bounds = false;
					panzoomOptions.gestures = false;
				}
			})
			.on('pan', function (gestureEvent) {
				if (!isDragging || !canDragToClose(gestureEvent)) {
					return;
				}
				cancelEvent(gestureEvent.srcEvent);
				gestureEvent.srcEvent.stopPropagation();
				if ('y' === gestureEvent.axis) {
					targetOffset += gestureEvent.deltaY;
					springToOffset();
				}
			})
			.on('end', (gestureEvent) => {
				host.carousel?.getViewport()?.classList.remove('is-dragging');
				if (isDragging) {
					const panzoom = host.getSlide()?.panzoomRef;
					if (panzoom) {
						panzoom.getTween()?.end();
						const panzoomOptions = panzoom.getOptions();
						panzoomOptions.bounds =
							savedPanzoomOptions.bounds || false;
						panzoomOptions.gestures =
							savedPanzoomOptions.gestures || false;
					}
					if (
						canDragToClose(gestureEvent) &&
						'y' === gestureEvent.axis &&
						(Math.abs(gestureEvent.velocityY) > 5 ||
							Math.abs(dragOffset) > 50)
					) {
						host.requestClose(
							gestureEvent.srcEvent,
							ownClass(
								gestureEvent.velocityY > 0
									? 'throwOutDown'
									: 'throwOutUp'
							)
						);
					}
				}
				isDragging = false;
				if (host.state === stateReady && 0 !== dragOffset) {
					targetOffset = 0;
					springToOffset();
				}
			});
	}

	host.onReady = function onReady() {
		initGestures();
		document.body.addEventListener('click', host.onBodyClick);
		document.body.addEventListener('pointerdown', host.onPointerDown, {
			capture: true,
		});
		document.body.addEventListener('keydown', host.onKeydown, {
			passive: false,
			capture: true,
		});
		host.updateCounters();
		host.startIdleTimer();
		const syncCarousel = host.getOption('sync');
		if (host.carousel && syncCarousel) {
			syncCarousel.getTween()?.start();
		}
		host.revealSlide(host.getSlide());
	};
}

export { runClassAnimation, endAnimation };

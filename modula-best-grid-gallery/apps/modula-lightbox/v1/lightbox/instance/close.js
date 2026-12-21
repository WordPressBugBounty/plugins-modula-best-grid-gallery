/**
 * Close, hide-animation and destroy for a lightbox instance.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { extend } from '../../utils/extend.js';
import { scrollLock } from '../../utils/scrollLock.js';
import { PANZOOM_DEFAULT_POS } from '../../panzoom/panzoom.js';
import { Tween } from '../../libs/tween.js';
import { runClassAnimation, endAnimation } from './slides.js';

import { removeClass } from '../../utils/removeClass.js';
/** @type {Function} Shared event canceller. */
const cancelEvent = (event) => {
	if (event.cancelable) {
		event.preventDefault();
	}
};

/**
 * Install close / destroy methods on the host object.
 *
 * @param {Object} host               Shared instance state.
 * @param {Object} LightboxStateEnum  The LightboxState enum object.
 * @param {Object} instances          The module-level instances Map.
 * @param {string} ROOT_CLASS_NAME    CSS class added to <html>.
 */
export function installClose(
	host,
	LightboxStateEnum,
	instances,
	ROOT_CLASS_NAME
) {
	host.requestClose = function requestClose(event, customHideClass) {
		if (
			host.state === LightboxStateEnum.Closing ||
			host.state === LightboxStateEnum.Destroyed
		) {
			return;
		}
		const shouldCloseEvent = new Event('shouldClose', {
			bubbles: true,
			cancelable: true,
		});
		host.emit('shouldClose', shouldCloseEvent, event);
		if (shouldCloseEvent.defaultPrevented) {
			return;
		}
		host.clearIdleTimer();
		if (event) {
			if (event.defaultPrevented) {
				return;
			}
			cancelEvent(event);
			event.stopPropagation();
			event.stopImmediatePropagation();
		}
		host.state = LightboxStateEnum.Closing;
		host.dragTween?.pause();
		host.gestures?.destroy();

		if (host.carousel) {
			host.carousel.getGestures()?.destroy();
			host.carousel.getTween()?.pause();
			for (const slide of host.carousel.getSlides()) {
				const panzoom = slide.panzoomRef;
				if (panzoom) {
					extend(panzoom.getOptions(), {
						clickAction: false,
						dblClickAction: false,
						wheelAction: false,
						bounds: false,
						minScale: 0,
						maxScale: Infinity,
					});
					panzoom.getGestures()?.destroy();
					panzoom.getTween()?.pause();
				}
			}
		}

		const carouselPlugins = host.carousel?.getPlugins();
		carouselPlugins?.Autoplay?.stop();
		const fullscreen = carouselPlugins?.Fullscreen;
		if (fullscreen && fullscreen.inFullscreen()) {
			Promise.resolve(fullscreen.exit()).then(() => {
				setTimeout(() => {
					host.animateClose(event, customHideClass);
				}, 150);
			});
		} else {
			host.animateClose(event, customHideClass);
		}
	};

	host.animateClose = function animateClose(event, customHideClass) {
		if (host.state !== LightboxStateEnum.Closing) {
			return;
		}
		host.emit('close', event);
		host.isOpening = false;
		document.body.removeEventListener('click', host.onBodyClick);
		document.body.removeEventListener('pointerdown', host.onPointerDown, {
			capture: true,
		});
		document.body.removeEventListener('keydown', host.onKeydown, {
			passive: false,
			capture: true,
		});
		host.pointerDownPos = undefined;
		if (host.getOption('placeFocusBack')) {
			host.scrollTriggerIntoView();
		}

		const focusedEl = host.dialog?.ownerDocument?.activeElement;
		if (focusedEl && host.dialog?.contains(focusedEl)) {
			focusedEl.blur();
		}
		if (host.getOption('fadeEffect')) {
			host.container?.classList.remove('is-ready');
			host.container?.classList.add('is-hiding');
		}
		host.container?.classList.add('is-closing');

		const slide = host.getSlide();
		const slideEl = slide?.el;
		const panzoom = slide?.panzoomRef;
		const tween = slide?.panzoomRef?.getTween();
		const hideClass = customHideClass || host.getOption('hideClass');
		let isZooming = false;
		let isAnimating = false;

		if (host.carousel && slide && slideEl && panzoom && tween) {
			let zoomTarget;
			if (host.getOption('zoomEffect') && 1 === slide.state) {
				zoomTarget = host.getThumbZoomPosition(slide);
			}
			if (zoomTarget) {
				isZooming = true;
				const updateZoomTarget = () => {
					zoomTarget = host.getThumbZoomPosition(slide);
					if (zoomTarget) {
						tween.to({
							...PANZOOM_DEFAULT_POS,
							...zoomTarget,
						});
					} else {
						host.destroy();
					}
				};
				panzoom.on('refresh', () => {
					updateZoomTarget();
				});
				tween
					.easing(Tween.Easings.EaseOut)
					.duration(350)
					.from({ ...panzoom.getTransform() })
					.to({ ...PANZOOM_DEFAULT_POS, ...zoomTarget })
					.start();
				if (slideEl?.getAnimations()) {
					slideEl.style.animationPlayState = 'paused';
					requestAnimationFrame(() => {
						updateZoomTarget();
					});
				}
			}
		}

		const contentEl = slide?.htmlEl || slide?.panzoomRef?.getWrapper();
		if (contentEl) {
			endAnimation(contentEl);
		}
		if (!isZooming && hideClass && contentEl) {
			isAnimating = true;
			runClassAnimation(contentEl, hideClass, () => {
				host.destroy();
			});
		}
		if (isZooming || isAnimating) {
			setTimeout(() => {
				host.destroy();
			}, 350);
		} else {
			host.destroy();
		}
	};

	host.destroy = function destroy() {
		if (host.state === LightboxStateEnum.Destroyed) {
			return;
		}
		host.state = LightboxStateEnum.Destroyed;
		const triggerEl = host.getTriggerEl();
		host.emit('destroy');
		host.getOption('sync')?.getPlugins().Autoplay?.resume();
		host.getOption('sync')?.getPlugins().Autoscroll?.resume();
		if (host.dialog instanceof HTMLDialogElement) {
			host.dialog.close();
		}
		host.carousel?.getContainer()?.classList.remove('is-idle');
		host.carousel?.destroy();
		for (const plugin of Object.values(host.plugins)) {
			plugin?.destroy();
		}
		host.plugins = {};
		host.dialog?.remove();
		host.dialog = undefined;
		host.container = undefined;
		host.carousel = undefined;
		instances.delete(host.id);
		if (!instances.size) {
			scrollLock(false);
			removeClass(document.documentElement, ROOT_CLASS_NAME);
			if (
				host.getOption('placeFocusBack') &&
				triggerEl &&
				!triggerEl.closest('[inert]')
			) {
				try {
					triggerEl?.focus({ preventScroll: true });
				} catch (_error) {
					/* focus may throw in edge cases */
				}
			}
		}
	};
}

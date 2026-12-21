/**
 * Carousel core: drag / swipe gesture wiring via the Gestures library.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { getScrollableParent } from '../../utils/getScrollableParent.js';
import { clamp } from '../../utils/clamp.js';
import { addClass } from '../../utils/addClass.js';
import { removeClass } from '../../utils/removeClass.js';
import { toggleClass } from '../../utils/toggleClass.js';
import { Gestures, isTouchEvent } from '../../libs/gestures.js';

const preventDefaultIfCancelable = (event) => {
	if (event.cancelable) {
		event.preventDefault();
	}
};

/**
 * Install gesture (drag/swipe) handling onto the host.
 *
 * @param {object} host Shared carousel host object.
 */
function installGestures(host) {
	host.updateGestures = function updateGestures() {
		if (host.getOption('gestures') === false) {
			if (host.gestures) {
				host.gestures.destroy();
				host.gestures = undefined;
			}
		} else if (!host.gestures) {
			initGestureHandlers();
		}

		toggleClass(
			host.viewport,
			'is-draggable',
			!!host.gestures && host.pages.length > 0
		);
	};

	function initGestureHandlers() {
		const gesturesOptions = host.getOption('gestures');
		if (host.gestures || gesturesOptions === false || !host.viewport) {
			return;
		}

		host.gestures = Gestures(host.viewport, gesturesOptions)
			.on('start', onGestureStart)
			.on('move', onGestureMove)
			.on('panstart', onPanStart)
			.on('panend', onPanEnd)
			.on('end', onGestureEnd)
			.init();
	}

	// ── start ───────────────────────────────────────────────────────────

	function onGestureStart(gestureEvent) {
		if (!host.tween) {
			return;
		}
		if (host.getOption('gestures', gestureEvent) === false) {
			return;
		}

		const { srcEvent } = gestureEvent;
		if (
			host.isVertical &&
			isTouchEvent(srcEvent) &&
			!getScrollableParent(srcEvent.target)
		) {
			preventDefaultIfCancelable(srcEvent);
		}

		host.tween.pause();
		host.tween.getCurrentVelocities().pos = 0;

		const firstSlide = host.pages[host.currentPageIndex]?.slides[0];
		const slideElement = firstSlide?.el;

		if (
			firstSlide &&
			host.slidesInTransition.has(firstSlide.index) &&
			slideElement
		) {
			host.trackPosition = firstSlide.offset || 0;
			host.trackPosition +=
				(getSlideTranslate(slideElement)[host.dimProperty] || 0) *
				(host.isRtl && !host.isVertical ? 1 : -1);
		}

		host.stopTransitions();

		if (
			!host.isInfinite &&
			(host.trackPosition < host.minPosition ||
				host.trackPosition > host.maxPosition)
		) {
			host.tween
				.spring({
					clamp: true,
					mass: 1,
					tension: 500,
					friction: 25,
					velocity: host.tween.getCurrentVelocities()?.pos || 0,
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
		}
	}

	function getSlideTranslate(element) {
		const computedStyle = window.getComputedStyle(element);
		const matrix = new DOMMatrixReadOnly(computedStyle.transform);
		return {
			width: matrix.m41 || 0,
			height: matrix.m42 || 0,
		};
	}

	// ── move ────────────────────────────────────────────────────────────

	function onGestureMove(gestureEvent) {
		if (host.getOption('gestures', gestureEvent) === false) {
			return;
		}

		const { srcEvent, axis, deltaX, deltaY } = gestureEvent;

		if (isTouchEvent(srcEvent) && srcEvent.touches?.length > 1) {
			return;
		}

		const target = srcEvent.target;
		const scrollableParent = getScrollableParent(target);
		const scrollAxis = scrollableParent
			? scrollableParent.scrollHeight > scrollableParent.clientHeight
				? 'y'
				: 'x'
			: undefined;

		if (
			scrollableParent &&
			scrollableParent !== host.viewport &&
			(!axis || axis === scrollAxis)
		) {
			return;
		}

		if (!axis) {
			preventDefaultIfCancelable(srcEvent);
			srcEvent.stopPropagation();
			srcEvent.stopImmediatePropagation();
			return;
		}

		if (
			('y' === axis && !host.isVertical) ||
			('x' === axis && host.isVertical)
		) {
			return;
		}

		preventDefaultIfCancelable(srcEvent);
		srcEvent.stopPropagation();

		if (!host.tween) {
			return;
		}

		const direction = host.isRtl && !host.isVertical ? 1 : -1;
		const delta = host.isVertical ? deltaY : deltaX;

		let newPosition = host.tween?.isRunning()
			? host.tween.getEndValues().pos
			: host.trackPosition;
		let resistance = 1;

		if (!host.isInfinite) {
			if (newPosition <= host.minPosition && delta * direction < 0) {
				resistance = Math.max(
					0.01,
					1 -
						(Math.abs(
							(1 / host.getViewportDim()) *
								Math.abs(newPosition - host.minPosition)
						) || 0)
				);
				resistance *= 0.2;
			} else if (
				newPosition >= host.maxPosition &&
				delta * direction > 0
			) {
				resistance = Math.max(
					0.01,
					1 -
						(Math.abs(
							(1 / host.getViewportDim()) *
								Math.abs(newPosition - host.maxPosition)
						) || 0)
				);
				resistance *= 0.2;
			}
		}

		newPosition += delta * resistance * direction;

		host.tween
			.spring({
				clamp: true,
				mass: 1,
				tension: 700,
				friction: 25,
				velocity: host.tween.getCurrentVelocities()?.pos || 0,
				restDelta: 1,
				restSpeed: 1,
			})
			.from({ pos: host.trackPosition })
			.to({ pos: newPosition })
			.start();
	}

	// ── panstart / panend ───────────────────────────────────────────────

	function onPanStart(gestureEvent) {
		if (host.getOption('gestures', gestureEvent) === false) {
			return;
		}
		if (gestureEvent?.axis === (host.isVertical ? 'y' : 'x')) {
			addClass(host.viewport, 'is-dragging');
		}
	}

	function onPanEnd(gestureEvent) {
		if (host.getOption('gestures', gestureEvent) === false) {
			return;
		}
		removeClass(host.viewport, 'is-dragging');
	}

	// ── end ─────────────────────────────────────────────────────────────

	function onGestureEnd(gestureEvent) {
		if (host.getOption('gestures', gestureEvent) === false) {
			return;
		}

		const { srcEvent, axis, velocityX, velocityY, currentTouch } =
			gestureEvent;

		if (currentTouch.length > 0 || !host.tween) {
			return;
		}

		const target = srcEvent.target;
		const scrollableParent = getScrollableParent(target);
		const scrollAxis = scrollableParent
			? scrollableParent.scrollHeight > scrollableParent.clientHeight
				? 'y'
				: 'x'
			: undefined;
		const isInsideScrollable =
			scrollableParent && (!axis || axis === scrollAxis);

		if (host.isVertical && isTouchEvent(srcEvent) && !axis) {
			host.onClick(srcEvent);
		}

		const pageCount = host.pages.length;
		if (!pageCount) {
			return;
		}

		const isDragFree = host.getOption('dragFree');

		let velocity = isInsideScrollable
			? 0
			: host.getOption('vertical')
				? velocityY
				: velocityX;

		if (axis !== (host.isVertical ? 'y' : 'x')) {
			velocity = 0;
		}

		let newPosition = host.tween?.isRunning()
			? host.tween.getEndValues().pos
			: host.trackPosition;

		const directionSign = host.isRtl && !host.isVertical ? 1 : -1;

		if (!isInsideScrollable) {
			newPosition += velocity * (isDragFree ? 5 : 1) * directionSign;
		}

		// Boundary overshoot when not infinite.
		if (
			!host.isInfinite &&
			((velocity * directionSign <= 0 &&
				newPosition < host.minPosition) ||
				(velocity * directionSign >= 0 &&
					newPosition > host.maxPosition))
		) {
			let overshoot = 0;
			if (Math.abs(velocity) > 0) {
				overshoot = 2 * Math.abs(velocity);
				overshoot = Math.min(0.3 * host.getViewportDim(), overshoot);
			}
			newPosition = clamp(
				host.minPosition + -1 * overshoot,
				newPosition,
				host.maxPosition + overshoot
			);
			host.tween
				.spring({
					clamp: true,
					mass: 1,
					tension: 380,
					friction: 25,
					velocity: -1 * velocity,
					restDelta: 1,
					restSpeed: 1,
				})
				.from({ pos: host.trackPosition })
				.to({ pos: newPosition })
				.start();
			return;
		}

		// Drag-free or autoscroll mode.
		if (isDragFree || host.plugins.Autoscroll?.isEnabled()) {
			if (Math.abs(velocity) > 10) {
				host.tween
					.spring({
						clamp: true,
						mass: 1,
						tension: 150,
						friction: 25,
						velocity: -1 * velocity,
						restDelta: 1,
						restSpeed: 1,
					})
					.from({ pos: host.trackPosition })
					.to({ pos: newPosition })
					.start();
			} else if (!host.tween.isRunning() && !host.isSettled) {
				host.isSettled = true;
				host.emit('settle');
			}
			return;
		}

		// No meaningful drag offset.
		if (
			!isDragFree &&
			!host.plugins.Autoscroll?.isEnabled() &&
			((!gestureEvent.offsetX && !gestureEvent.offsetY) ||
				('y' === axis && !host.isVertical) ||
				('x' === axis && host.isVertical))
		) {
			host.goTo(host.currentPageIndex, { transition: 'tween' });
			return;
		}

		// Snap to nearest page, nudging if velocity is high.
		let newPageIndex = host.getPageIndexFromPosition(newPosition);
		if (Math.abs(velocity) > 10 && newPageIndex === host.currentPageIndex) {
			newPageIndex +=
				velocity > 0
					? host.isRtl && !host.isVertical
						? 1
						: -1
					: host.isRtl && !host.isVertical
						? -1
						: 1;
		}
		host.goTo(newPageIndex, {
			transition: 'tween',
			tween: { velocity: -1 * velocity },
		});
	}
}

export { installGestures };

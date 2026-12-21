/**
 * Gestures module: wheel, click, keyboard and touch gesture wiring.
 */

import { isNode } from '../../utils/isNode.js';
import { getScrollableParent } from '../../utils/getScrollableParent.js';
import { clamp } from '../../utils/clamp.js';
import { Gestures } from '../../libs/gestures.js';
import { cancelEvent, roundValue } from './helpers.js';

// Shared across all Panzoom instances (matches original module scope).
let clickTimer;
let lastClickTime = 0;
let lastWheelTime = 0;
let wheelLimitCount = 0;

export function installGestures(host) {
	host.onWheel = function (event) {
		if (!host.isReady()) {
			return;
		}

		const target = event.target;
		if (getScrollableParent(target)) {
			return;
		}

		const wheelDelta = [
			-event.deltaX || 0,
			-event.deltaY || 0,
			-event.detail || 0,
		].reduce(function (strongestDelta, candidateDelta) {
			return Math.abs(candidateDelta) > Math.abs(strongestDelta)
				? candidateDelta
				: strongestDelta;
		});
		const wheelDirection = clamp(-1, wheelDelta, 1);

		host.emit('wheel', event, wheelDirection);

		const wheelAction = host.getOption('wheelAction');
		if (!wheelAction) {
			return;
		}
		if (event.defaultPrevented) {
			return;
		}

		const now = Date.now();
		const { PanzoomAction } = host;
		const fromScale = host.targetTransform.scale;
		let nextScale = fromScale * (wheelDirection > 0 ? 1.5 : 0.5);

		if (wheelAction === PanzoomAction.Zoom) {
			const isSmallDelta =
				Math.abs(event.deltaY) < 100 && Math.abs(event.deltaX) < 100;

			if (now - lastWheelTime < (isSmallDelta ? 200 : 45)) {
				cancelEvent(event);
				return;
			}
			lastWheelTime = now;

			const minScale = host.getMinScale();
			const maxScale = host.getMaxScale();

			if (
				roundValue(nextScale) < roundValue(minScale) &&
				roundValue(fromScale) <= roundValue(minScale)
			) {
				wheelLimitCount += Math.abs(wheelDirection);
				nextScale = minScale;
			} else if (
				roundValue(nextScale) > roundValue(maxScale) &&
				roundValue(fromScale) >= roundValue(maxScale)
			) {
				wheelLimitCount += Math.abs(wheelDirection);
				nextScale = maxScale;
			} else {
				wheelLimitCount = 0;
				nextScale = clamp(minScale, nextScale, maxScale);
			}

			if (wheelLimitCount > 7) {
				return;
			}
		}

		cancelEvent(event);

		switch (wheelAction) {
			case PanzoomAction.Pan:
				host.execute(wheelAction, {
					srcEvent: event,
					deltaX: 2 * -event.deltaX,
					deltaY: 2 * -event.deltaY,
				});
				break;
			case PanzoomAction.Zoom:
				host.execute(PanzoomAction.ZoomTo, {
					srcEvent: event,
					scale: nextScale,
					center: { x: event.clientX, y: event.clientY },
				});
				break;
			default:
				host.execute(wheelAction, { srcEvent: event });
				break;
		}
	};

	host.onClick = function (event) {
		const target = event.composedPath()[0];

		if (!Gestures.isClickAllowed()) {
			return;
		}
		if (!isNode(target) || event.defaultPrevented) {
			return;
		}
		if (!host.container?.contains(target)) {
			return;
		}
		if (
			target.hasAttribute('disabled') ||
			target.hasAttribute('aria-disabled') ||
			target.hasAttribute('data-carousel-go-prev') ||
			target.hasAttribute('data-carousel-go-next')
		) {
			return;
		}

		const { PanzoomAction } = host;
		const actionElement = target.closest('[data-panzoom-action]');
		const action = actionElement?.dataset?.panzoomAction;
		const actionValue = actionElement?.dataset?.panzoomValue || '';

		if (action) {
			cancelEvent(event);

			switch (action) {
				case PanzoomAction.ZoomTo:
				case PanzoomAction.ZoomIn:
				case PanzoomAction.ZoomOut:
					host.execute(action, {
						scale: parseFloat(actionValue || '') || undefined,
					});
					break;
				case PanzoomAction.MoveLeft:
				case PanzoomAction.MoveRight:
					host.execute(action, {
						deltaX: parseFloat(actionValue || '') || undefined,
					});
					break;
				case PanzoomAction.MoveUp:
				case PanzoomAction.MoveDown:
					host.execute(action, {
						deltaY: parseFloat(actionValue || '') || undefined,
					});
					break;
				case PanzoomAction.ToggleFS:
					host.toggleFS();
					break;
				default:
					host.execute(action);
					break;
			}
			return;
		}

		if (!host.wrapper?.contains(target)) {
			return;
		}

		const clickParams = { srcEvent: event };
		host.execute(host.getOption('clickAction'), clickParams);

		if (host.getOption('dblClickAction')) {
			const now = Date.now();
			const sinceLastClick = now - (lastClickTime || now);
			lastClickTime = now;

			if (sinceLastClick > 0 && sinceLastClick <= 250) {
				if (clickTimer) {
					clearTimeout(clickTimer);
					clickTimer = undefined;
				}
				host.execute(host.getOption('dblClickAction'), clickParams);
			} else {
				clickTimer = setTimeout(() => {
					host.execute(
						host.getOption('singleClickAction'),
						clickParams
					);
				}, 250);
			}
		}
	};

	host.onMouseMove = function (event) {
		host.lastMouseEvent = event;

		if (!host.isReady() || !host.isMousemoveMode()) {
			return;
		}
		if (
			host.currentTransform.scale <= 1 ||
			host.targetTransform.scale <= 1
		) {
			return;
		}
		if ((host.wrapper?.dataset.animationName || '').indexOf('zoom') > -1) {
			return;
		}

		const mousemovePos = host.getMousemovePos(host.targetTransform.scale);
		if (!mousemovePos) {
			return;
		}

		host.execute(host.PanzoomAction.Pan, {
			deltaX: mousemovePos.x - host.targetTransform.x,
			deltaY: mousemovePos.y - host.targetTransform.y,
		});
	};

	// --- gesture handler initialisation (called from onLoad) -----------------

	host.initGestureHandlers = function () {
		const gesturesOptions = host.getOption('gestures');
		if (!gesturesOptions) {
			return;
		}
		if (!host.viewport || !host.content) {
			return;
		}

		const { PanzoomAction } = host;
		let isTracking = false;

		host.gestures = Gestures(host.viewport, gesturesOptions)
			.on('start', (gestureEvent) => {
				if (!host.getOption('gestures')) {
					return;
				}
				if (!host.tween) {
					return;
				}
				if (!host.isReady() || host.isMousemoveMode()) {
					return;
				}

				const sourceEvent = gestureEvent.srcEvent;

				if (
					host.currentTransform.scale > 1 ||
					host.isRotatedSideways(host.currentTransform.angle) ||
					gestureEvent.currentTouch.length > 1
				) {
					sourceEvent?.stopPropagation();
					host.tween.pause();
					isTracking = true;
				}

				if (gestureEvent.currentTouch.length === 1) {
					host.emit('touchStart');
				}
			})
			.on('move', (gestureEvent) => {
				if (!isTracking) {
					return;
				}
				if (
					host.targetTransform.scale !== 1 ||
					host.isRotatedSideways(host.targetTransform.angle) ||
					gestureEvent.currentTouch.length > 1
				) {
					cancelEvent(gestureEvent.srcEvent);
					gestureEvent.srcEvent?.stopPropagation();
				}
			})
			.on('pan', (gestureEvent) => {
				if (!isTracking) {
					return;
				}

				const sourceEvent = gestureEvent.srcEvent;

				if (
					host.targetTransform.scale !== 1 ||
					host.isRotatedSideways(host.targetTransform.angle) ||
					gestureEvent.currentTouch.length > 1
				) {
					cancelEvent(sourceEvent);
					host.execute(PanzoomAction.Pan, gestureEvent);
				}
			})
			.on('swipe', (gestureEvent) => {
				if (!isTracking) {
					return;
				}
				if (
					host.targetTransform.scale > 1 ||
					host.isRotatedSideways(host.targetTransform.angle)
				) {
					host.execute(PanzoomAction.Swipe, gestureEvent);
				}
			})
			.on('tap', (gestureEvent) => {
				host.emit('click', gestureEvent);
			})
			.on('singleTap', (gestureEvent) => {
				host.emit('singleClick', gestureEvent);
			})
			.on('doubleTap', (gestureEvent) => {
				host.emit('dblClick', gestureEvent);
			})
			.on('pinch', (gestureEvent) => {
				if (!isTracking) {
					return;
				}
				if (gestureEvent.scale > host.getBaseScale()) {
					host.execute(PanzoomAction.ZoomIn, gestureEvent);
				} else if (gestureEvent.scale < host.getBaseScale()) {
					host.execute(PanzoomAction.ZoomOut, gestureEvent);
				} else {
					host.execute(PanzoomAction.Pan, gestureEvent);
				}
			})
			.on('end', (gestureEvent) => {
				if (!isTracking) {
					return;
				}
				if (gestureEvent.currentTouch.length) {
					gestureEvent.srcEvent.stopPropagation();
					cancelEvent(gestureEvent.srcEvent);
					host.tween?.end();
				} else {
					isTracking = false;
					host.updateControls();
					host.checkBounds();
					host.emit('touchEnd');
				}
			})
			.init();
	};

	// --- DOM event listener wiring (called from onLoad) ----------------------

	host.initEventListeners = function () {
		if (host.viewport) {
			host.viewport.addEventListener('wheel', host.onWheel, {
				passive: false,
			});
			host.cleanupCallbacks.push(() => {
				host.viewport?.removeEventListener('wheel', host.onWheel, {
					passive: false,
				});
			});
		}

		host.container?.addEventListener('click', host.onClick);
		document?.addEventListener('mousemove', host.onMouseMove);

		host.cleanupCallbacks.push(() => {
			host.container?.removeEventListener('click', host.onClick);
			document?.removeEventListener('mousemove', host.onMouseMove);
		});
	};
}

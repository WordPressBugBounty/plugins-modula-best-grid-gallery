/**
 * Pointer, touch and wheel gestures on an element: pan, pinch, swipe, tap
 * and double tap.
 *
 * Modified and maintained by Modula (WPChill).
 */

function isTouchEvent(event) {
	return 'undefined' !== typeof TouchEvent && event instanceof TouchEvent;
}

function getPointerPositions(event, touchListKey) {
	const positions = [],
		pointers = isTouchEvent(event)
			? event[touchListKey]
			: event instanceof MouseEvent &&
				  ('changedTouches' === touchListKey ||
						'mouseup' !== event.type)
				? [event]
				: [];
	for (const pointer of pointers) {
		positions.push({
			x: pointer.clientX,
			y: pointer.clientY,
			ts: Date.now(),
		});
	}
	return positions;
}

function getCurrentPosition(event) {
	return getPointerPositions(event, 'touches');
}

function getTargetPosition(event) {
	return getPointerPositions(event, 'targetTouches');
}

function getChangedPosition(event) {
	return getPointerPositions(event, 'changedTouches');
}

function getMidpoint(touches) {
	const firstPoint = touches[0],
		secondPoint = touches[1] || firstPoint;
	return {
		x: (firstPoint.x + secondPoint.x) / 2,
		y: (firstPoint.y + secondPoint.y) / 2,
		ts: secondPoint.ts,
	};
}

function getDistance(points) {
	const firstPoint = points[0],
		secondPoint = points[1] || points[0];
	return firstPoint && secondPoint
		? -1 *
				Math.sqrt(
					(secondPoint.x - firstPoint.x) *
						(secondPoint.x - firstPoint.x) +
						(secondPoint.y - firstPoint.y) *
							(secondPoint.y - firstPoint.y)
				)
		: 0;
}

const preventDefaultIfCancelable = (event) => {
	if (event.cancelable) {
		event.preventDefault();
	}
};
const NON_PASSIVE_OPTIONS = { passive: !1 };
const DEFAULT_OPTIONS = {
	panThreshold: 5,
	swipeThreshold: 3,
	ignore: [
		'textarea',
		'input',
		'select',
		'[contenteditable]',
		'[data-selectable]',
		'[data-draggable]',
	],
};

let isTouchInProgress = !1;
let isClickAllowed = !0;

const Gestures = (containerElement, userOptions) => {
	let sourceEvent,
		center,
		axis,
		singleTapTimer,
		clickAllowTimer,
		isEnabled = !0,
		firstTouch = [],
		currentTouch = [],
		previousTouch = [],
		isPanRecognized = !1,
		isSwipeRecognized = !1,
		isPinchRecognized = !1,
		isDoubleTap = !1,
		lastStartTime = 0,
		pointerCount = 0,
		deltaX = 0,
		deltaY = 0,
		offsetX = 0,
		offsetY = 0,
		velocityX = 0,
		velocityY = 0,
		angle = 0,
		velocitySamples = [];
	const options = { ...DEFAULT_OPTIONS, ...userOptions };
	const listeners = new Map();
	function emit(eventName) {
		const currentDistance = getDistance(currentTouch),
			previousDistance = getDistance(previousTouch),
			scale =
				currentDistance && previousDistance
					? currentDistance / previousDistance
					: 0,
			velocity =
				Math.abs(velocityX) > Math.abs(velocityY)
					? velocityX
					: velocityY,
			eventObject = {
				srcEvent: sourceEvent,
				isPanRecognized,
				isSwipeRecognized,
				firstTouch,
				previousTouch,
				currentTouch,
				deltaX,
				deltaY,
				offsetX,
				offsetY,
				velocityX,
				velocityY,
				velocity,
				angle,
				axis,
				scale,
				center,
			};
		for (const listener of listeners.get(eventName) || []) {
			listener(eventObject);
		}
	}
	function checkIgnoredTarget(event) {
		const target = event.target,
			composedTarget = event.composedPath()[0],
			ignoreSelector = options.ignore.join(','),
			isIgnoredElement = (element) =>
				element &&
				element instanceof HTMLElement &&
				(element.matches(ignoreSelector) ||
					element.closest(ignoreSelector));
		if (isIgnoredElement(target) || isIgnoredElement(composedTarget)) {
			return !1;
		}
	}
	function updateVelocity(point) {
		const now = Date.now();
		velocitySamples = velocitySamples.filter(
			(sample) => !sample.ts || sample.ts > now - 100
		);
		if (point) {
			velocitySamples.push(point);
		}
		velocityX = 0;
		velocityY = 0;
		if (velocitySamples.length > 3) {
			const oldestSample = velocitySamples[0],
				newestSample = velocitySamples[velocitySamples.length - 1];
			if (oldestSample && newestSample) {
				const distanceX = newestSample.x - oldestSample.x,
					distanceY = newestSample.y - oldestSample.y,
					elapsed =
						oldestSample.ts && newestSample.ts
							? newestSample.ts - oldestSample.ts
							: 0;
				if (elapsed > 0) {
					velocityX =
						Math.abs(distanceX) > 3
							? distanceX / (elapsed / 30)
							: 0;
					velocityY =
						Math.abs(distanceY) > 3
							? distanceY / (elapsed / 30)
							: 0;
				}
			}
		}
	}
	function onPointerDown(event) {
		if (!isEnabled) {
			return;
		}
		if (!1 === checkIgnoredTarget(event)) {
			return;
		}
		if ('undefined' !== typeof MouseEvent && event instanceof MouseEvent) {
			if (isTouchInProgress) {
				return;
			}
		} else {
			isTouchInProgress = !0;
		}
		if ('undefined' !== typeof MouseEvent && event instanceof MouseEvent) {
			if (!event.buttons || 0 !== event.button) {
				return;
			}
			preventDefaultIfCancelable(event);
		}
		if (event instanceof MouseEvent) {
			window.addEventListener('mousemove', onPointerMove);
			window.addEventListener('mouseup', onPointerUp);
		}
		window.addEventListener('blur', onWindowBlur);
		sourceEvent = event;
		currentTouch = getTargetPosition(event);
		firstTouch = [...currentTouch];
		previousTouch = [];
		pointerCount = currentTouch.length;
		center = getMidpoint(currentTouch);
		if (1 === pointerCount) {
			isPanRecognized = !1;
			isSwipeRecognized = !1;
			isPinchRecognized = !1;
		}
		if (pointerCount) {
			updateVelocity(getMidpoint(currentTouch));
		}
		const now = Date.now(),
			sinceLastStart = now - (lastStartTime || now);
		isDoubleTap =
			sinceLastStart > 0 && sinceLastStart <= 250 && 1 === pointerCount;
		lastStartTime = now;
		clearTimeout(singleTapTimer);
		emit('start');
	}
	function onPointerMove(event) {
		if (!firstTouch.length) {
			return;
		}
		if (event.defaultPrevented) {
			return;
		}
		if (!1 === checkIgnoredTarget(event)) {
			return;
		}
		sourceEvent = event;
		previousTouch = [...currentTouch];
		currentTouch = getCurrentPosition(event);
		const previousMidpoint = getMidpoint(previousTouch),
			currentMidpoint = getMidpoint(getCurrentPosition(event));
		updateVelocity(currentMidpoint);
		pointerCount = currentTouch.length;
		center = currentMidpoint;
		if (previousTouch.length === currentTouch.length) {
			deltaX = currentMidpoint.x - previousMidpoint.x;
			deltaY = currentMidpoint.y - previousMidpoint.y;
		} else {
			deltaX = 0;
			deltaY = 0;
		}
		if (firstTouch.length) {
			const firstMidpoint = getMidpoint(firstTouch);
			offsetX = currentMidpoint.x - firstMidpoint.x;
			offsetY = currentMidpoint.y - firstMidpoint.y;
		}
		if (currentTouch.length > 1) {
			const currentDistance = getDistance(currentTouch),
				previousDistance = getDistance(previousTouch);
			if (Math.abs(currentDistance - previousDistance) >= 0.1) {
				isPinchRecognized = !0;
				emit('pinch');
			}
		}
		if (!isPanRecognized) {
			isPanRecognized =
				Math.abs(offsetX) >= options.panThreshold ||
				Math.abs(offsetY) >= options.panThreshold;
			if (isPanRecognized) {
				isClickAllowed = !1;
				clearTimeout(clickAllowTimer);
				clickAllowTimer = void 0;
				angle = Math.abs(
					(180 * Math.atan2(offsetY, offsetX)) / Math.PI
				);
				axis = angle > 45 && angle < 135 ? 'y' : 'x';
				firstTouch = [...currentTouch];
				previousTouch = [...currentTouch];
				offsetX = 0;
				offsetY = 0;
				deltaX = 0;
				deltaY = 0;
				// eslint-disable-next-line @wordpress/no-global-get-selection -- gesture handler; no ownerDocument ref available
				window.getSelection()?.removeAllRanges();
				emit('panstart');
			}
		}
		if (isPanRecognized && (deltaX || deltaY)) {
			emit('pan');
		}
		emit('move');
	}
	function onPointerUp(event) {
		sourceEvent = event;
		if (!firstTouch.length) {
			return;
		}
		const remainingPoints = getTargetPosition(event),
			changedPoints = getChangedPosition(event);
		pointerCount = remainingPoints.length;
		center = getMidpoint(changedPoints);
		if (changedPoints.length) {
			updateVelocity(getMidpoint(changedPoints));
		}
		previousTouch = [...currentTouch];
		currentTouch = [...remainingPoints];
		firstTouch = [...remainingPoints];
		if (pointerCount > 0) {
			emit('end');
			isPanRecognized = !1;
			isSwipeRecognized = !1;
			velocitySamples = [];
		} else {
			const swipeThreshold = options.swipeThreshold;
			if (
				Math.abs(velocityX) > swipeThreshold ||
				Math.abs(velocityY) > swipeThreshold
			) {
				isSwipeRecognized = !0;
			}
			if (isPanRecognized) {
				emit('panend');
			}
			if (isSwipeRecognized) {
				emit('swipe');
			}
			if (!isPanRecognized && !isSwipeRecognized && !isPinchRecognized) {
				emit('tap');
				if (isDoubleTap) {
					emit('doubleTap');
				} else {
					singleTapTimer = setTimeout(function () {
						emit('singleTap');
					}, 250);
				}
			}
			emit('end');
			reset();
		}
	}
	function onWindowBlur() {
		clearTimeout(singleTapTimer);
		reset();
		if (isPanRecognized) {
			emit('panend');
		}
		emit('end');
	}
	function reset() {
		isTouchInProgress = !1;
		isPanRecognized = !1;
		isSwipeRecognized = !1;
		isDoubleTap = !1;
		pointerCount = 0;
		velocitySamples = [];
		currentTouch = [];
		previousTouch = [];
		firstTouch = [];
		deltaX = 0;
		deltaY = 0;
		offsetX = 0;
		offsetY = 0;
		velocityX = 0;
		velocityY = 0;
		angle = 0;
		axis = void 0;
		window.removeEventListener('mousemove', onPointerMove);
		window.removeEventListener('mouseup', onPointerUp);
		window.removeEventListener('blur', onWindowBlur);
		if (!isClickAllowed && !clickAllowTimer) {
			clickAllowTimer = setTimeout(() => {
				isClickAllowed = !0;
				clickAllowTimer = void 0;
			}, 100);
		}
	}
	function onClick(event) {
		const target = event.target;
		isTouchInProgress = !1;
		if (target && !event.defaultPrevented && !isClickAllowed) {
			preventDefaultIfCancelable(event);
			event.stopPropagation();
		}
	}
	const instance = {
		init() {
			if (containerElement) {
				containerElement.addEventListener(
					'click',
					onClick,
					NON_PASSIVE_OPTIONS
				);
				containerElement.addEventListener(
					'mousedown',
					onPointerDown,
					NON_PASSIVE_OPTIONS
				);
				containerElement.addEventListener(
					'touchstart',
					onPointerDown,
					NON_PASSIVE_OPTIONS
				);
				containerElement.addEventListener(
					'touchmove',
					onPointerMove,
					NON_PASSIVE_OPTIONS
				);
				containerElement.addEventListener('touchend', onPointerUp);
				containerElement.addEventListener('touchcancel', onPointerUp);
			}
			return instance;
		},
		on(eventName, callback) {
			return (
				(function (type, handler) {
					listeners.set(type, [
						...(listeners.get(type) || []),
						handler,
					]);
				})(eventName, callback),
				instance
			);
		},
		off(eventName, callback) {
			return (
				listeners.has(eventName) &&
					listeners.set(
						eventName,
						listeners
							.get(eventName)
							.filter((listener) => listener !== callback)
					),
				instance
			);
		},
		enable() {
			return (isEnabled = !0), instance;
		},
		disable() {
			if (firstTouch.length) {
				isSwipeRecognized = !1;
				velocityX = 0;
				velocityY = 0;
				deltaX = 0;
				deltaY = 0;
				emit('end');
			}
			isEnabled = !1;
			reset();
			return instance;
		},
		isPointerDown: () => pointerCount > 0,
		destroy() {
			clearTimeout(singleTapTimer);
			clearTimeout(clickAllowTimer);
			clickAllowTimer = void 0;
			if (containerElement) {
				containerElement.removeEventListener(
					'click',
					onClick,
					NON_PASSIVE_OPTIONS
				);
				containerElement.removeEventListener(
					'mousedown',
					onPointerDown,
					NON_PASSIVE_OPTIONS
				);
				containerElement.removeEventListener(
					'touchstart',
					onPointerDown,
					NON_PASSIVE_OPTIONS
				);
				containerElement.removeEventListener(
					'touchmove',
					onPointerMove,
					NON_PASSIVE_OPTIONS
				);
				containerElement.removeEventListener('touchend', onPointerUp);
				containerElement.removeEventListener(
					'touchcancel',
					onPointerUp
				);
			}
			containerElement = null;
			reset();
		},
	};
	return instance;
};

Gestures.isClickAllowed = () => isClickAllowed;

export {
	Gestures,
	getChangedPosition,
	getCurrentPosition,
	getDistance,
	getMidpoint,
	getTargetPosition,
	isTouchEvent,
};

/**
 * Animates a set of numbers over time, by easing or by a spring.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { clamp } from '../utils/clamp.js';
import { isEqual } from '../utils/isEqual.js';

const tickActiveTweens = function (timestamp) {
	for (const tween of activeTweens) {
		if (tween.getState() === TweenState.Running) {
			tween.tick(lastFrameTime ? timestamp - lastFrameTime : 0);
		}
	}
	lastFrameTime = timestamp;
	animationFrameId = window.requestAnimationFrame(tickActiveTweens);
};

let TweenState;
let TweenMode;
let TweenRepeatType;

// eslint-disable-next-line no-shadow -- TypeScript's enum form; the minifier inlines a free name.
(function (TweenState) {
	TweenState[(TweenState.Initializing = 0)] = 'Initializing';
	TweenState[(TweenState.Running = 1)] = 'Running';
	TweenState[(TweenState.Paused = 2)] = 'Paused';
	TweenState[(TweenState.Completed = 3)] = 'Completed';
	TweenState[(TweenState.Destroyed = 4)] = 'Destroyed';
})(TweenState || (TweenState = {}));
// eslint-disable-next-line no-shadow -- TypeScript's enum form; the minifier inlines a free name.
(function (TweenMode) {
	TweenMode[(TweenMode.Spring = 0)] = 'Spring';
	TweenMode[(TweenMode.Ease = 1)] = 'Ease';
})(TweenMode || (TweenMode = {}));
// eslint-disable-next-line no-shadow -- TypeScript's enum form; the minifier inlines a free name.
(function (TweenRepeatType) {
	TweenRepeatType[(TweenRepeatType.Loop = 0)] = 'Loop';
	TweenRepeatType[(TweenRepeatType.Reverse = 1)] = 'Reverse';
})(TweenRepeatType || (TweenRepeatType = {}));

const activeTweens = new Set();

let animationFrameId = null;
let lastFrameTime = 0;

function Tween() {
	let state = TweenState.Initializing,
		mode = TweenMode.Ease,
		completedRepeats = 0,
		elapsed = 0,
		easingFunction = Tween.Easings.Linear,
		durationMs = 500,
		springVelocity = 0,
		springMass = 0,
		springTension = 0,
		springFriction = 0,
		springMaxSpeed = 1 / 0,
		springRestSpeed = 0.01,
		springRestDelta = 0.01,
		shouldClampSpring = !1,
		startValues = {},
		startTimer = null,
		currentValues = {},
		endValues = {},
		currentVelocities = {},
		repeatTimes = 0,
		repeatDelay = 0,
		repeatType = TweenRepeatType.Loop,
		repeatEasing = Tween.Easings.Linear;
	const listeners = new Map();
	function emit(eventName, ...args) {
		for (const listener of listeners.get(eventName) || []) {
			listener(...args);
		}
	}
	function scheduleStart(delay) {
		elapsed = 0;
		if (delay) {
			startTimer = setTimeout(() => {
				beginRunning();
			}, delay);
		} else {
			beginRunning();
		}
		return instance;
	}
	function beginRunning() {
		state = TweenState.Running;
		emit('start', currentValues, endValues);
	}
	function end() {
		state = TweenState.Completed;
		currentVelocities = {};
		emit('end', currentValues);
		if (state === TweenState.Completed) {
			if (completedRepeats < repeatTimes) {
				completedRepeats++;
				if (repeatType === TweenRepeatType.Reverse) {
					const previousStartValues = { ...startValues };
					startValues = { ...endValues };
					endValues = previousStartValues;
				}
				scheduleStart(repeatDelay);
			} else {
				completedRepeats = 0;
			}
		}
		return instance;
	}
	const instance = {
		getState() {
			return state;
		},
		easing(easing) {
			return (
				(easingFunction = easing),
				(mode = TweenMode.Ease),
				(currentVelocities = {}),
				instance
			);
		},
		duration(milliseconds) {
			return (durationMs = milliseconds), instance;
		},
		spring(options = {}) {
			mode = TweenMode.Spring;
			const defaultSpringOptions = {
					velocity: 0,
					mass: 1,
					tension: 170,
					friction: 26,
					restDelta: 0.1,
					restSpeed: 0.1,
					maxSpeed: 1 / 0,
					clamp: !0,
				},
				{
					velocity: velocity,
					mass: mass,
					tension: tension,
					friction: friction,
					restDelta: restDelta,
					restSpeed: restSpeed,
					maxSpeed: maxSpeed,
					clamp: shouldClamp,
				} = { ...defaultSpringOptions, ...options };
			return (
				(springVelocity = velocity),
				(springMass = mass),
				(springTension = tension),
				(springFriction = friction),
				(springRestDelta = restDelta),
				(springRestSpeed = restSpeed),
				(springMaxSpeed = maxSpeed),
				(shouldClampSpring = shouldClamp),
				(currentVelocities = {}),
				instance
			);
		},
		isRunning() {
			return state === TweenState.Running;
		},
		isSpring() {
			return mode === TweenMode.Spring;
		},
		from(values) {
			return (currentValues = { ...values }), instance;
		},
		to(values) {
			return (endValues = values), instance;
		},
		repeat(times, delay = 0, type = TweenRepeatType.Loop, easing) {
			return (
				(repeatTimes = times),
				(repeatDelay = delay),
				(repeatType = type),
				(repeatEasing = easing || easingFunction),
				instance
			);
		},
		on(eventName, callback) {
			let type, handler;
			return (
				(type = eventName),
				(handler = callback),
				listeners.set(type, [...(listeners.get(type) || []), handler]),
				instance
			);
		},
		off(eventName, callback) {
			let type, handler;
			return (
				(type = eventName),
				(handler = callback),
				listeners.has(type) &&
					listeners.set(
						type,
						listeners
							.get(type)
							.filter((listener) => listener !== handler)
					),
				instance
			);
		},
		start(delay) {
			return (
				isEqual(currentValues, endValues) ||
					((state = TweenState.Initializing),
					(startValues = { ...currentValues }),
					activeTweens.add(this),
					animationFrameId ||
						(animationFrameId =
							window.requestAnimationFrame(tickActiveTweens)),
					scheduleStart(delay)),
				instance
			);
		},
		pause() {
			return (
				startTimer && (clearTimeout(startTimer), (startTimer = null)),
				state === TweenState.Running &&
					((state = TweenState.Paused), emit('pause', currentValues)),
				instance
			);
		},
		end,
		tick(milliseconds) {
			if (milliseconds > 50) {
				milliseconds = 50;
			}
			elapsed += milliseconds;
			let progress = 0,
				isFinished = !1;
			if (state !== TweenState.Running) {
				return instance;
			}
			if (mode === TweenMode.Ease) {
				progress = clamp(0, elapsed / durationMs, 1);
				isFinished = 1 === progress;
				const ease =
					repeatType === TweenRepeatType.Reverse
						? repeatEasing
						: easingFunction;
				for (const property in currentValues) {
					currentValues[property] =
						startValues[property] +
						(endValues[property] - startValues[property]) *
							ease(progress);
				}
			}
			if (mode === TweenMode.Spring) {
				const deltaSeconds = 0.001 * milliseconds;
				let unsettledCount = 0;
				for (const property in currentValues) {
					const targetValue = endValues[property];
					let currentValue = currentValues[property];
					if (
						'number' !== typeof targetValue ||
						isNaN(targetValue) ||
						'number' !== typeof currentValue ||
						isNaN(currentValue)
					) {
						continue;
					}
					if (
						Math.abs(targetValue - currentValue) <= springRestDelta
					) {
						currentValues[property] = targetValue;
						currentVelocities[property] = 0;
						continue;
					}
					if (!currentVelocities[property]) {
						if (
							'object' === typeof springVelocity &&
							'number' === typeof springVelocity[property]
						) {
							currentVelocities[property] =
								springVelocity[property];
						} else {
							currentVelocities[property] =
								'number' === typeof springVelocity
									? springVelocity
									: 0;
						}
					}
					let velocity = currentVelocities[property];
					velocity = clamp(
						-1 * Math.abs(springMaxSpeed),
						velocity,
						Math.abs(springMaxSpeed)
					);
					const dampingForce = velocity * springMass * springFriction;
					velocity +=
						(((currentValue > targetValue ? -1 : 1) *
							(Math.abs(targetValue - currentValue) *
								springTension) -
							dampingForce) /
							springMass) *
						deltaSeconds;
					currentValue += velocity * deltaSeconds;
					const hasOvershot =
						currentValues[property] > targetValue
							? currentValue < targetValue
							: currentValue > targetValue;
					let isSettled =
						Math.abs(velocity) < springRestSpeed &&
						Math.abs(targetValue - currentValue) <= springRestDelta;
					if (shouldClampSpring && hasOvershot) {
						isSettled = !0;
					}
					if (isSettled) {
						currentValue = targetValue;
						velocity = 0;
					} else {
						unsettledCount++;
					}
					currentValues[property] = currentValue;
					currentVelocities[property] = velocity;
				}
				isFinished = !unsettledCount;
			}
			const endValuesSnapshot = { ...endValues };
			return (
				emit('step', currentValues, startValues, endValues, progress),
				isFinished &&
					state === TweenState.Running &&
					isEqual(endValues, endValuesSnapshot) &&
					((state = TweenState.Completed), end()),
				instance
			);
		},
		getStartValues() {
			return startValues;
		},
		getCurrentValues() {
			return currentValues;
		},
		getCurrentVelocities() {
			return currentVelocities;
		},
		getEndValues() {
			return endValues;
		},
		destroy() {
			state = TweenState.Destroyed;
			if (startTimer) {
				clearTimeout(startTimer);
				startTimer = null;
			}
			startValues = currentValues = endValues = {};
			activeTweens.delete(this);
		},
	};
	return instance;
}

Tween.destroy = () => {
	for (const tween of activeTweens) {
		tween.destroy();
	}
	if (animationFrameId) {
		cancelAnimationFrame(animationFrameId);
		animationFrameId = null;
	}
};
Tween.Easings = {
	Linear(progress) {
		return progress;
	},
	EaseIn(progress) {
		return 0 === progress ? 0 : Math.pow(2, 10 * progress - 10);
	},
	EaseOut(progress) {
		return 1 === progress ? 1 : 1 - Math.pow(2, -10 * progress);
	},
	EaseInOut(progress) {
		return 0 === progress
			? 0
			: 1 === progress
				? 1
				: progress < 0.5
					? Math.pow(2, 20 * progress - 10) / 2
					: (2 - Math.pow(2, -20 * progress + 10)) / 2;
	},
};

export { Tween, TweenRepeatType, TweenState };

/**
 * Actions module: execute dispatcher, zoom predicates, control updates.
 */

import { clamp } from '../../utils/clamp.js';
import { getMidpoint, getChangedPosition } from '../../libs/gestures.js';
import { addClass } from '../../utils/addClass.js';
import { removeClass } from '../../utils/removeClass.js';
import { toggleClass } from '../../utils/toggleClass.js';
import { isEqual } from '../../utils/isEqual.js';

import { ownClass } from '../../compat/legacyDom.js';
export function installActions(host) {
	host.getActionScale = function (action, params) {
		if (action === undefined) {
			action = host.getOption('clickAction');
		}
		if (params === undefined) {
			params = {};
		}

		const { PanzoomAction } = host;
		const currentScale = host.targetTransform.scale;
		let nextScale = host.getBaseScale();
		let scaleSteps = [];

		if (typeof action === 'number') {
			nextScale = action;
		} else if (action) {
			switch (action) {
				case PanzoomAction.ZoomTo:
					nextScale = params.scale || 1;
					break;
				case PanzoomAction.ZoomIn:
					nextScale = currentScale * (params.scale || 2);
					break;
				case PanzoomAction.ZoomOut:
					nextScale = currentScale * (params.scale || 0.5);
					break;
				case PanzoomAction.ToggleCover:
					scaleSteps = [host.getBaseScale(), host.getScale('cover')];
					break;
				case PanzoomAction.ToggleFull:
					scaleSteps = [host.getBaseScale(), host.getFullScale()];
					break;
				case PanzoomAction.ToggleMax:
					scaleSteps = [host.getBaseScale(), host.getMaxScale()];
					break;
				case PanzoomAction.IterateZoom:
					scaleSteps = [
						host.getBaseScale(),
						host.getFullScale(),
						host.getMaxScale(),
					];
					break;
				case PanzoomAction.Zoom: {
					const fullScale = host.getFullScale();
					nextScale =
						currentScale >= fullScale - 0.05
							? host.getBaseScale()
							: Math.min(
									fullScale,
									currentScale * (params.scale || 2)
								);
					break;
				}
			}

			if (scaleSteps.length) {
				nextScale =
					scaleSteps.find((step) => step > currentScale + 1e-4) ??
					host.getBaseScale();
			}
		}

		if (action !== PanzoomAction.ZoomTo) {
			nextScale = clamp(
				host.getMinScale(),
				nextScale,
				host.getMaxScale()
			);
		}

		return nextScale;
	};

	// --- zoom predicates -----------------------------------------------------

	host.willZoomIn = function () {
		return !!(
			host.isReady() && host.getActionScale() > host.targetTransform.scale
		);
	};

	host.willZoomOut = function () {
		return !!(
			host.isReady() && host.getActionScale() < host.targetTransform.scale
		);
	};

	host.canZoomOut = function () {
		return !!(
			host.isReady() && host.targetTransform.scale > host.getMinScale()
		);
	};

	host.canZoomIn = function () {
		return !!(
			host.isReady() && host.targetTransform.scale < host.getMaxScale()
		);
	};

	host.canZoomToFull = function () {
		return !!(
			host.isReady() && host.targetTransform.scale < host.getFullScale()
		);
	};

	host.canDrag = function () {
		if (!host.isReady()) {
			return false;
		}
		if (
			!host.isExpanded() &&
			!host.isRotatedSideways(host.targetTransform.angle)
		) {
			return false;
		}
		if (!host.gestures) {
			return false;
		}
		if (host.isMousemoveMode()) {
			return false;
		}
		return true;
	};

	host.isDragging = function () {
		if (!host.isReady()) {
			return false;
		}
		if (!host.gestures?.isPointerDown()) {
			return false;
		}
		if (host.isMousemoveMode()) {
			return false;
		}
		return true;
	};

	host.isExpanded = function () {
		return !!(
			host.isReady() && host.targetTransform.scale > host.getBaseScale()
		);
	};

	host.isFullsize = function () {
		return !!(
			host.isReady() && host.targetTransform.scale >= host.getFullScale()
		);
	};

	// --- control updates -----------------------------------------------------

	host.updateControls = function (parentElement) {
		if (!host.isReady()) {
			return;
		}

		const isDraggable = host.canDrag();
		const isDragActive = host.isDragging();
		const isScaledUp = host.isExpanded();
		const isAtFullsize = host.isFullsize();
		const willZoomInOnClick = host.willZoomIn();
		const willZoomOutOnClick = host.willZoomOut();

		toggleClass(host.wrapper, 'is-fullsize', isAtFullsize);
		toggleClass(host.wrapper, 'is-expanded', isScaledUp);
		toggleClass(host.wrapper, 'is-dragging', isDragActive);
		toggleClass(host.wrapper, 'can-drag', isDraggable);
		toggleClass(host.wrapper, 'will-zoom-in', willZoomInOnClick);
		toggleClass(host.wrapper, 'will-zoom-out', willZoomOutOnClick);

		const hasRoomToZoomIn = host.canZoomIn();
		const hasRoomToZoomFull = host.canZoomToFull();
		const hasRoomToZoomOut = host.canZoomOut();
		const shouldDisableAll = !host.isReady();
		const { PanzoomAction } = host;

		const actionButtons =
			(parentElement || host.container)?.querySelectorAll(
				'[data-panzoom-action]'
			) || [];

		for (const actionButton of actionButtons) {
			const action = actionButton.dataset.panzoomAction;
			let isDisabled = false;

			if (shouldDisableAll) {
				isDisabled = true;
			} else {
				switch (action) {
					case PanzoomAction.ZoomIn:
						if (!hasRoomToZoomIn) {
							isDisabled = true;
						}
						break;
					case PanzoomAction.ZoomOut:
						if (!hasRoomToZoomOut) {
							isDisabled = true;
						}
						break;
					case PanzoomAction.ToggleFull: {
						if (!hasRoomToZoomFull && !hasRoomToZoomOut) {
							isDisabled = true;
						}
						const iconGroup = actionButton.querySelector('g');
						if (iconGroup) {
							iconGroup.style.display =
								isAtFullsize && !isDisabled ? 'none' : '';
						}
						break;
					}
					case PanzoomAction.IterateZoom: {
						if (!hasRoomToZoomIn && !hasRoomToZoomOut) {
							isDisabled = true;
						}
						const iconGroup = actionButton.querySelector('g');
						if (iconGroup) {
							iconGroup.style.display =
								hasRoomToZoomIn || isDisabled ? '' : 'none';
						}
						break;
					}
					case PanzoomAction.ToggleCover:
					case PanzoomAction.ToggleMax:
						if (!hasRoomToZoomIn && !hasRoomToZoomOut) {
							isDisabled = true;
						}
						break;
				}
			}

			if (isDisabled) {
				actionButton.setAttribute('aria-disabled', '');
				actionButton.setAttribute('tabindex', '-1');
			} else {
				actionButton.removeAttribute('aria-disabled');
				actionButton.removeAttribute('tabindex');
			}
		}
	};

	// --- fullscreen ----------------------------------------------------------

	host.onKeydown = function (event) {
		if (event.key === 'Escape' && !event.defaultPrevented) {
			host.toggleFS();
		}
	};

	host.toggleFS = function () {
		const fullscreenClass = 'in-fullscreen';
		const documentFullscreenClass = ownClass('panzoomFullscreenHtml');

		host.container?.classList.toggle(fullscreenClass);
		const isFullscreen =
			host.container?.classList.contains(fullscreenClass);

		if (isFullscreen) {
			addClass(document.documentElement, documentFullscreenClass);
			document.addEventListener('keydown', host.onKeydown, true);
		} else {
			removeClass(document.documentElement, documentFullscreenClass);
			document.removeEventListener('keydown', host.onKeydown, true);
		}

		host.render();
		host.emit(isFullscreen ? 'enterFS' : 'exitFS');
	};

	// --- execute dispatcher --------------------------------------------------

	host.execute = function (action, params) {
		if (
			!(
				action &&
				host.container &&
				host.content &&
				host.tween &&
				host.isReady()
			)
		) {
			return;
		}

		const { PanzoomAction } = host;

		if (
			action === PanzoomAction.Swipe &&
			Math.abs(host.tween.getCurrentVelocities().scale) > 0.01
		) {
			return;
		}

		const startTransform = { ...host.targetTransform };
		let nextTransform = { ...host.targetTransform };
		let boundaries = host.getBoundaries(
			host.isMousemoveMode()
				? startTransform.scale
				: host.currentTransform.scale
		);
		const velocities = host.tween.getCurrentVelocities();
		const wrapperRect = host.getWrapperRect();

		params = params || {};
		const isMultiTouch = (params.currentTouch?.length || 0) > 1;
		const velocityX = params.velocityX || 0;
		const velocityY = params.velocityY || 0;

		let center = params.center;
		if (params.srcEvent) {
			center = getMidpoint(getChangedPosition(params.srcEvent));
		}

		let deltaX = params.deltaX || 0;
		let deltaY = params.deltaY || 0;

		switch (action) {
			case PanzoomAction.MoveRight:
				deltaX = params.deltaX || 100;
				break;
			case PanzoomAction.MoveLeft:
				deltaX = params.deltaX || -100;
				break;
			case PanzoomAction.MoveUp:
				deltaY = params.deltaY || -100;
				break;
			case PanzoomAction.MoveDown:
				deltaY = params.deltaY || 100;
				break;
		}

		const scaleSteps = [];

		if (typeof action === 'number') {
			nextTransform.scale = action;
		} else {
			switch (action) {
				case PanzoomAction.Reset:
					nextTransform = { ...host.PANZOOM_DEFAULT_POS };
					nextTransform.scale = host.getBaseScale();
					break;
				case PanzoomAction.ZoomTo:
				case PanzoomAction.ZoomIn:
				case PanzoomAction.ZoomOut:
				case PanzoomAction.ToggleCover:
				case PanzoomAction.ToggleFull:
				case PanzoomAction.ToggleMax:
				case PanzoomAction.IterateZoom:
				case PanzoomAction.Zoom:
					nextTransform.scale = host.getActionScale(action, params);
					break;
				case PanzoomAction.Pan:
				case PanzoomAction.Move:
				case PanzoomAction.MoveLeft:
				case PanzoomAction.MoveRight:
				case PanzoomAction.MoveUp:
				case PanzoomAction.MoveDown:
					if (host.isDragging()) {
						let dampingX = 1;
						let dampingY = 1;

						if (
							nextTransform.x <= boundaries.x[0] &&
							velocityX <= 0
						) {
							dampingX = Math.max(
								0.01,
								1 -
									Math.abs(
										(1 / wrapperRect.width) *
											Math.abs(
												nextTransform.x -
													boundaries.x[0]
											)
									)
							);
							dampingX *= 0.2;
						}
						if (
							nextTransform.x >= boundaries.x[1] &&
							velocityX >= 0
						) {
							dampingX = Math.max(
								0.01,
								1 -
									Math.abs(
										(1 / wrapperRect.width) *
											Math.abs(
												nextTransform.x -
													boundaries.x[1]
											)
									)
							);
							dampingX *= 0.2;
						}
						if (
							nextTransform.y <= boundaries.y[0] &&
							velocityY <= 0
						) {
							dampingY = Math.max(
								0.01,
								1 -
									Math.abs(
										(1 / wrapperRect.height) *
											Math.abs(
												nextTransform.y -
													boundaries.y[0]
											)
									)
							);
							dampingY *= 0.2;
						}
						if (
							nextTransform.y >= boundaries.y[1] &&
							velocityY >= 0
						) {
							dampingY = Math.max(
								0.01,
								1 -
									Math.abs(
										(1 / wrapperRect.height) *
											Math.abs(
												nextTransform.y -
													boundaries.y[1]
											)
									)
							);
							dampingY *= 0.2;
						}

						nextTransform.x += deltaX * dampingX;
						nextTransform.y += deltaY * dampingY;
					} else {
						nextTransform.x = clamp(
							boundaries.x[0],
							nextTransform.x + deltaX,
							boundaries.x[1]
						);
						nextTransform.y = clamp(
							boundaries.y[0],
							nextTransform.y + deltaY,
							boundaries.y[1]
						);
					}
					break;
				case PanzoomAction.Swipe: {
					const boostVelocity = (velocity = 0) =>
						Math.sign(velocity) * Math.pow(Math.abs(velocity), 1.5);

					nextTransform.x += clamp(
						-1e3,
						boostVelocity(velocityX),
						1e3
					);
					nextTransform.y += clamp(
						-1e3,
						boostVelocity(velocityY),
						1e3
					);

					if (velocityY && !velocityX) {
						nextTransform.x = clamp(
							boundaries.x[0],
							nextTransform.x,
							boundaries.x[1]
						);
					}
					if (!velocityY && velocityX) {
						nextTransform.y = clamp(
							boundaries.y[0],
							nextTransform.y,
							boundaries.y[1]
						);
					}

					velocities.x = velocityX;
					velocities.y = velocityY;
					break;
				}
				case PanzoomAction.RotateCW:
					nextTransform.angle += 90;
					break;
				case PanzoomAction.RotateCCW:
					nextTransform.angle -= 90;
					break;
				case PanzoomAction.FlipX:
					nextTransform.flipX *= -1;
					break;
				case PanzoomAction.FlipY:
					nextTransform.flipY *= -1;
					break;
			}
		}

		// Normalize angle wrap-around.
		if (
			host.currentTransform.angle !== undefined &&
			Math.abs(host.currentTransform.angle) >= 360
		) {
			nextTransform.angle -=
				360 * Math.floor(host.currentTransform.angle / 360);
			host.currentTransform.angle -=
				360 * Math.floor(host.currentTransform.angle / 360);
		}

		if (scaleSteps.length) {
			const stepIndex = scaleSteps.findIndex(
				(step) => step > nextTransform.scale + 1e-4
			);
			nextTransform.scale = scaleSteps[stepIndex] || scaleSteps[0];
		}

		// Clamp scale for multi-touch.
		if (isMultiTouch) {
			nextTransform.scale = clamp(
				host.getMinScale() * 0.8,
				nextTransform.scale,
				host.getMaxScale() * 1.6
			);
		}

		if (host.isMousemoveMode()) {
			const mousemovePos = host.getMousemovePos(nextTransform.scale);
			if (mousemovePos) {
				nextTransform.x = mousemovePos.x;
				nextTransform.y = mousemovePos.y;
			}
		} else if (
			Math.abs(nextTransform.scale - startTransform.scale) > 1e-4
		) {
			let centerX = 0;
			let centerY = 0;

			if (center) {
				centerX = center.x;
				centerY = center.y;
			} else {
				const containerRect = host.container.getBoundingClientRect();
				centerX = containerRect.x + 0.5 * containerRect.width;
				centerY = containerRect.y + 0.5 * containerRect.height;
			}

			let offsetX = centerX - wrapperRect.left;
			let offsetY = centerY - wrapperRect.top;
			offsetX -= 0.5 * wrapperRect.width;
			offsetY -= 0.5 * wrapperRect.height;

			const contentPointX =
				(offsetX - startTransform.x) / startTransform.scale;
			const contentPointY =
				(offsetY - startTransform.y) / startTransform.scale;

			nextTransform.x = offsetX - contentPointX * nextTransform.scale;
			nextTransform.y = offsetY - contentPointY * nextTransform.scale;

			if (!isMultiTouch && host.getOption('bounds')) {
				boundaries = host.getBoundaries(nextTransform.scale);
				nextTransform.x = clamp(
					boundaries.x[0],
					nextTransform.x,
					boundaries.x[1]
				);
				nextTransform.y = clamp(
					boundaries.y[0],
					nextTransform.y,
					boundaries.y[1]
				);
			}
		}

		// Spring configuration.
		if (action === PanzoomAction.Swipe) {
			host.tween.spring({
				tension: 94,
				friction: 17,
				maxSpeed: 500 * nextTransform.scale,
				restDelta: 0.1,
				restSpeed: 0.1,
				velocity: velocities,
			});
		} else if (action === PanzoomAction.Pan || isMultiTouch) {
			host.tween.spring({
				tension: 900,
				friction: 17,
				restDelta: 0.01,
				restSpeed: 0.01,
				maxSpeed: 1,
			});
		} else {
			host.tween.spring({
				tension: 170,
				friction: 17,
				restDelta: 0.001,
				restSpeed: 0.001,
				maxSpeed: Infinity,
				velocity: velocities,
			});
		}

		if (
			params.velocity === 0 ||
			isEqual(host.currentTransform, nextTransform)
		) {
			host.currentTransform = { ...nextTransform };
			host.targetTransform = { ...nextTransform };
			host.tween.end();
			host.render();
			host.updateControls();
		} else {
			if (isEqual(host.targetTransform, nextTransform)) {
				return;
			}
			host.tween.from(host.currentTransform).to(nextTransform).start();
		}

		host.emit('action', action);
	};
}

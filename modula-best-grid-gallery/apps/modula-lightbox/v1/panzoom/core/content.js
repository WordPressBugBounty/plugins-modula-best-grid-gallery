/**
 * Content module: load, error, start position, layout, rendering.
 */

import { isString } from '../../utils/isString.js';
import { clamp } from '../../utils/clamp.js';
import { Tween } from '../../libs/tween.js';
import { addClass } from '../../utils/addClass.js';
import { removeClass } from '../../utils/removeClass.js';
import { stringToHtml } from '../../utils/strToHtml.js';
import { cancelEvent, roundValue, isImage } from './helpers.js';

import { ownClass, selectorFor } from '../../compat/legacyDom.js';
export function installContent(host) {
	host.isRotatedSideways = function (angle) {
		return Math.abs(angle % 180) === 90;
	};

	host.hideLoading = function () {
		if (!host.container) {
			return;
		}
		removeClass(host.container, 'is-loading');
		host.container.querySelector(selectorFor('spinner'))?.remove();
	};

	host.getWrapperRect = function () {
		const rect = { top: 0, left: 0, width: 0, height: 0 };

		if (!host.wrapper) {
			return rect;
		}

		const boundingRect = host.wrapper.getBoundingClientRect();

		if (host.isRotatedSideways(host.targetTransform.angle)) {
			rect.top =
				boundingRect.top +
				0.5 * boundingRect.height -
				0.5 * boundingRect.width;
			rect.left =
				boundingRect.left +
				0.5 * boundingRect.width -
				0.5 * boundingRect.height;
			rect.width = boundingRect.height;
			rect.height = boundingRect.width;
		} else {
			rect.top = boundingRect.top;
			rect.left = boundingRect.left;
			rect.width = boundingRect.width;
			rect.height = boundingRect.height;
		}

		return rect;
	};

	host.getFullDim = function () {
		let width = host.getOption('width');
		let height = host.getOption('height');

		if (host.content && width === 'auto') {
			const widthAttribute = host.content.getAttribute('width');
			width = widthAttribute
				? parseFloat(widthAttribute + '')
				: host.content.dataset.width !== undefined
					? parseFloat(host.content.dataset.width + '')
					: isImage(host.viewport)
						? host.viewport.naturalWidth
						: isImage(host.content)
							? host.content.naturalWidth
							: host.wrapper?.getBoundingClientRect().width || 0;
		} else {
			width = isString(width) ? parseFloat(width) : width;
		}

		if (host.content && height === 'auto') {
			const heightAttribute = host.content.getAttribute('height');
			height = heightAttribute
				? parseFloat(heightAttribute + '')
				: host.content.dataset.height !== undefined
					? parseFloat(host.content.dataset.height + '')
					: isImage(host.viewport)
						? host.viewport.naturalHeight
						: isImage(host.content)
							? host.content.naturalHeight
							: host.wrapper?.getBoundingClientRect().height || 0;
		} else {
			height = isString(height) ? parseFloat(height) : height;
		}

		return { width, height };
	};

	host.getFitDim = function () {
		const rect = host.getWrapperRect();
		return { width: rect.width, height: rect.height };
	};

	host.isMousemoveMode = function () {
		return (
			host.getOption('panMode') === 'mousemove' &&
			matchMedia('(hover: hover)').matches
		);
	};

	host.getMousemovePos = function (scale) {
		const mouseEvent = host.lastMouseEvent || host.getOption('event');
		const wrapperRect = host.wrapper?.getBoundingClientRect();

		if (!mouseEvent || !wrapperRect || scale <= 1) {
			return { x: 0, y: 0 };
		}

		const offsetX = (mouseEvent.clientX || 0) - wrapperRect.left;
		const offsetY = (mouseEvent.clientY || 0) - wrapperRect.top;
		const { width: fitWidth, height: fitHeight } = host.getFitDim();
		const boundaries = host.getBoundaries(scale);

		if (scale > 1) {
			const mouseMoveFactor = host.getOption('mouseMoveFactor');
			if (mouseMoveFactor > 1) {
				scale *= mouseMoveFactor;
			}
		}

		const scaledWidth = fitWidth * scale;
		const scaledHeight = fitHeight * scale;
		let posX =
			0.5 * (scaledWidth - fitWidth) -
			(((offsetX / fitWidth) * 100) / 100) * (scaledWidth - fitWidth);
		let posY =
			0.5 * (scaledHeight - fitHeight) -
			(((offsetY / fitHeight) * 100) / 100) * (scaledHeight - fitHeight);

		posX = clamp(boundaries.x[0], posX, boundaries.x[1]);
		posY = clamp(boundaries.y[0], posY, boundaries.y[1]);

		return { x: posX, y: posY };
	};

	host.getStartPosition = function () {
		const startPos = { ...(host.getOption('startPos') || {}) };
		const startScale = startPos.scale;
		let scale;

		if (typeof startScale === 'string') {
			scale = host.getScale(startScale);
		} else if (typeof startScale === 'number') {
			scale = startScale;
		} else {
			scale = host.getBaseScale();
		}

		const position = {
			...host.PANZOOM_DEFAULT_POS,
			...startPos,
			scale,
		};
		const mousemovePos = host.isMousemoveMode()
			? host.getMousemovePos(scale)
			: undefined;

		if (mousemovePos) {
			position.x = mousemovePos.x;
			position.y = mousemovePos.y;
		}

		return position;
	};

	// --- rendering -----------------------------------------------------------

	function computeRenderInfo() {
		const { width: contentWidth, height: contentHeight } =
			host.getFullDim();
		const { width: fitWidth, height: fitHeight } = host.getFitDim();

		if (!host.container) {
			return {
				x: 0,
				y: 0,
				width: 0,
				height: 0,
				scale: 0,
				flipX: 0,
				flipY: 0,
				angle: 0,
				fitWidth,
				fitHeight,
				fullWidth: contentWidth,
				fullHeight: contentHeight,
			};
		}

		const {
			scale: currentScale,
			angle: currentAngle,
			flipX: currentFlipX,
			flipY: currentFlipY,
		} = host.currentTransform;
		let offsetX = host.currentTransform.x;
		let offsetY = host.currentTransform.y;

		const inverseFullScale = 1 / host.getFullScale();
		let boxWidth = contentWidth;
		let boxHeight = contentHeight;
		let displayScale = host.currentTransform.scale * inverseFullScale;
		const targetRelativeScale =
			host.targetTransform.scale * inverseFullScale;

		const maxFitSide = Math.max(fitWidth, fitHeight);
		const minFitSide = Math.min(fitWidth, fitHeight);

		if (contentWidth > contentHeight) {
			boxWidth = maxFitSide;
			boxHeight = minFitSide;
		} else {
			boxWidth = minFitSide;
			boxHeight = maxFitSide;
		}

		displayScale =
			contentWidth > contentHeight
				? (maxFitSide * currentScale) / contentWidth || 1
				: (maxFitSide * currentScale) / contentHeight || 1;

		const scaledWidth = boxWidth ? contentWidth * targetRelativeScale : 0;
		const scaledHeight = boxHeight
			? contentHeight * targetRelativeScale
			: 0;
		const renderScale =
			boxWidth && boxHeight
				? (contentWidth * displayScale) / scaledWidth
				: 0;

		offsetX = offsetX + 0.5 * boxWidth - 0.5 * scaledWidth;
		offsetY = offsetY + 0.5 * boxHeight - 0.5 * scaledHeight;

		return {
			x: offsetX,
			y: offsetY,
			width: scaledWidth,
			height: scaledHeight,
			scale: renderScale,
			flipX: currentFlipX,
			flipY: currentFlipY,
			angle: currentAngle,
			fitWidth,
			fitHeight,
			fullWidth: contentWidth,
			fullHeight: contentHeight,
		};
	}

	host.render = function () {
		if (!host.content || !host.wrapper || !host.viewport) {
			return;
		}

		const { width: fullWidth, height: fullHeight } = host.getFullDim();

		Object.assign(host.wrapper.style, {
			maxWidth: `min(${fullWidth}px, 100%)`,
			maxHeight: `min(${fullHeight}px, 100%)`,
		});

		const renderInfo = computeRenderInfo();
		const {
			x: translateX,
			y: translateY,
			width: viewportWidth,
			height: viewportHeight,
			scale: viewportScale,
			angle: rotation,
			flipX,
			flipY,
		} = renderInfo;

		let transformValue = `translate(${roundValue(translateX, 100)}px, ${roundValue(translateY, 100)}px)`;

		if (flipX !== 1 || flipY !== 1) {
			transformValue += ` scaleX(${roundValue(viewportScale * flipX)}) scaleY(${roundValue(viewportScale * flipY)})`;
		} else {
			transformValue += ` scale(${roundValue(viewportScale)})`;
		}

		if (rotation !== 0) {
			transformValue += ` rotate(${rotation}deg)`;
		}

		host.viewport.style.width = `${roundValue(viewportWidth)}px`;
		host.viewport.style.height = `${roundValue(viewportHeight)}px`;
		host.viewport.style.transform = `${transformValue}`;
		host.emit('render');
	};

	// --- tween setup (called from onLoad) ------------------------------------

	host.initTween = function () {
		host.tween = Tween()
			.on('start', (_currentValues, targetValues) => {
				if (targetValues.angle !== undefined) {
					targetValues.angle =
						90 * Math.round(targetValues.angle / 90);
				}
				if (targetValues.flipX !== undefined) {
					targetValues.flipX = targetValues.flipX > 0 ? 1 : -1;
				}
				if (targetValues.flipY !== undefined) {
					targetValues.flipY = targetValues.flipY > 0 ? 1 : -1;
				}
				host.targetTransform = {
					...host.PANZOOM_DEFAULT_POS,
					...targetValues,
				};
				host.updateControls();
				host.emit('animationStart');
			})
			.on('pause', (pausedValues) => {
				host.targetTransform = {
					...host.PANZOOM_DEFAULT_POS,
					...pausedValues,
				};
			})
			.on('step', (currentValues) => {
				if (!host.isReady()) {
					host.tween?.end();
					return;
				}

				host.currentTransform = {
					...host.PANZOOM_DEFAULT_POS,
					...currentValues,
				};

				if (
					host.isMousemoveMode() ||
					!host.getOption('bounds') ||
					host.isDragging() ||
					host.targetTransform.scale > host.currentTransform.scale ||
					host.targetTransform.scale < host.getBaseScale()
				) {
					host.render();
					return;
				}

				const boundaries = host.getBoundaries(
					host.targetTransform.scale
				);

				const isCurrentBeforeMinX =
					host.currentTransform.x < boundaries.x[0];
				const isCurrentAfterMaxX =
					host.currentTransform.x > boundaries.x[1];
				const isCurrentBeforeMinY =
					host.currentTransform.y < boundaries.y[0];
				const isCurrentAfterMaxY =
					host.currentTransform.y > boundaries.y[1];

				const isTargetBeforeMinX =
					host.targetTransform.x < boundaries.x[0];
				const isTargetAfterMaxX =
					host.targetTransform.x > boundaries.x[1];
				const isTargetBeforeMinY =
					host.targetTransform.y < boundaries.y[0];
				const isTargetAfterMaxY =
					host.targetTransform.y > boundaries.y[1];

				let hasCorrection = false;

				if (
					(isCurrentAfterMaxX && isTargetAfterMaxX) ||
					(isCurrentBeforeMinX && isTargetBeforeMinX)
				) {
					host.targetTransform.x = clamp(
						boundaries.x[0],
						host.targetTransform.x,
						boundaries.x[1]
					);
					hasCorrection = true;
				}

				if (
					(isCurrentAfterMaxY && isTargetAfterMaxY) ||
					(isCurrentBeforeMinY && isTargetBeforeMinY)
				) {
					host.targetTransform.y = clamp(
						boundaries.y[0],
						host.targetTransform.y,
						boundaries.y[1]
					);
					hasCorrection = true;
				}

				if (hasCorrection && host.tween) {
					host.tween
						.spring({
							tension: 94,
							friction: 17,
							maxSpeed: 555 * host.targetTransform.scale,
							restDelta: 0.1,
							restSpeed: 0.1,
							velocity: host.tween.getCurrentVelocities(),
						})
						.from(host.currentTransform)
						.to(host.targetTransform)
						.start();
				}

				host.render();
			})
			.on('end', () => {
				if (!host.gestures?.isPointerDown()) {
					host.checkBounds();
				}
				if (!host.tween?.isRunning()) {
					host.updateControls();
					host.emit('animationEnd');
				}
			});
	};

	// --- content loaded handler -----------------------------------------------

	host.onLoad = function () {
		if (!host.container || !host.content) {
			return;
		}

		host.hideLoading();

		if (
			isImage(host.content) &&
			(!host.content.complete || !host.content.naturalWidth)
		) {
			host.state = 2;
			host.wrapper?.classList.add('has-error');
			host.emit('error');
			return;
		}

		host.emit('loaded');

		const { width: fullWidth, height: fullHeight } = host.getFullDim();

		if (isImage(host.content)) {
			host.content.setAttribute('width', fullWidth + '');
			host.content.setAttribute('height', fullHeight + '');
		}

		if (host.wrapper) {
			removeClass(host.wrapper, 'has-error');
			if (isImage(host.content)) {
				host.wrapper.setAttribute('width', fullWidth + '');
				host.wrapper.setAttribute('height', fullHeight + '');
				host.wrapper.style.aspectRatio = `${fullWidth / fullHeight || ''}`;
			}
		}

		host.initTween();
		host.initGestureHandlers();
		host.initEventListeners();

		const startPosition = host.getStartPosition();
		host.currentTransform = { ...startPosition };
		host.targetTransform = { ...startPosition };
		host.state = 3;
		host.render();
		host.updateControls();
		host.emit('ready');

		requestAnimationFrame(() => {
			if (host.state === 3) {
				host.hideLoading();
				if (host.viewport) {
					host.viewport.style.visibility = '';
				}
			}
		});
	};

	// --- init helpers (called from panzoom.init) -----------------------------

	host.initLayout = function () {
		const classes = {
			...host.DEFAULT_OPTIONS.classes,
			...host.getOption('classes'),
		};
		const contentClass = classes.content?.split(' ').shift();
		const wrapperClass = classes.wrapper?.split(' ').shift();
		const viewportClass = classes.viewport?.split(' ').shift();

		if (!contentClass || !wrapperClass || !viewportClass) {
			return;
		}
		if (!host.container) {
			return;
		}

		addClass(host.container, classes.container);
		host.content = host.container.querySelector(
			`.${contentClass}:not(.is-clone)`
		);

		if (!host.content) {
			return;
		}

		host.content.setAttribute('draggable', 'false');
		host.wrapper = host.container.querySelector(`.${wrapperClass}`);

		if (!host.wrapper) {
			host.wrapper = document.createElement('div');
			addClass(host.wrapper, classes.wrapper);
			host.content.insertAdjacentElement('beforebegin', host.wrapper);
			host.wrapper.insertAdjacentElement('afterbegin', host.content);
		}

		host.viewport = host.container.querySelector(`.${viewportClass}`);

		if (!host.viewport) {
			host.viewport = document.createElement('div');
			addClass(host.viewport, classes.viewport);
			host.wrapper.insertAdjacentElement('beforeend', host.viewport);
		}

		if (!host.viewport.contains(host.content)) {
			host.viewport.insertAdjacentElement('afterbegin', host.content);
		}

		host.contentClone = host.container.querySelector(
			`.${contentClass}.is-clone`
		);

		if (!host.contentClone) {
			host.contentClone = host.content.cloneNode(true);
			host.contentClone.removeAttribute('id');
			addClass(host.contentClone, 'is-clone');
			host.wrapper.insertAdjacentElement('afterbegin', host.contentClone);
		}

		if (host.content instanceof HTMLPictureElement) {
			host.content = host.content.querySelector('img');
		}
		if (host.contentClone instanceof HTMLPictureElement) {
			host.contentClone = host.contentClone.querySelector('img');
		}
		if (host.viewport instanceof HTMLPictureElement) {
			host.viewport = host.viewport.querySelector('img');
		}

		if (host.viewport) {
			host.viewport.style.visibility = 'hidden';

			if (host.getOption('protected')) {
				host.viewport.addEventListener('contextmenu', (event) => {
					cancelEvent(event);
				});
				const protectedOverlay = document.createElement('div');
				addClass(protectedOverlay, ownClass('panzoomProtected'));
				host.viewport.appendChild(protectedOverlay);
			}
		}

		host.emit('initLayout');
	};

	host.initResizeObserver = function () {
		if (!host.container || !host.wrapper || host.resizeObserver) {
			return;
		}

		let animationFrameId = null;

		host.resizeObserver = new ResizeObserver(() => {
			if (!host.isReady()) {
				return;
			}
			animationFrameId =
				animationFrameId ||
				requestAnimationFrame(() => {
					if (host.isReady()) {
						host.updateControls();
						host.checkBounds();
						host.emit('refresh');
					}
					animationFrameId = null;
				});
		});

		host.resizeObserver.observe(host.wrapper);

		host.cleanupCallbacks.push(() => {
			host.resizeObserver?.disconnect();
			host.resizeObserver = undefined;
			if (animationFrameId) {
				cancelAnimationFrame(animationFrameId);
				animationFrameId = null;
			}
		});
	};

	host.initContentLoading = function () {
		if (!host.container || !host.content) {
			return;
		}

		if (!isImage(host.content) || !isImage(host.contentClone)) {
			host.onLoad();
			return;
		}

		const handleImageLoad = () => {
			if (host.content && isImage(host.content)) {
				host.content
					.decode()
					.then(() => {
						host.onLoad();
					})
					.catch(() => {
						host.onLoad();
					});
			}
		};

		host.state = 1;
		host.container.classList.add('is-loading');
		host.emit('loading');

		if (host.contentClone.src && host.contentClone.complete) {
			handleImageLoad();
			return;
		}

		// Show spinner while the clone image loads.
		const existingSpinner = host.container.querySelector(
			selectorFor('spinner')
		);
		if (!existingSpinner) {
			const spinnerTpl = host.getOption('spinnerTpl');
			const spinner = stringToHtml(spinnerTpl);
			if (spinner) {
				addClass(spinner, ownClass('spinner'));
				host.container.classList.add('is-loading');
				host.wrapper?.insertAdjacentElement('afterbegin', spinner);
			}
		}

		host.contentClone.addEventListener('load', handleImageLoad, false);
		host.contentClone.addEventListener('error', handleImageLoad, false);

		host.cleanupCallbacks.push(() => {
			host.contentClone?.removeEventListener(
				'load',
				handleImageLoad,
				false
			);
			host.contentClone?.removeEventListener(
				'error',
				handleImageLoad,
				false
			);
		});
	};
}

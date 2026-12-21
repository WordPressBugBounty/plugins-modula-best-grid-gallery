/**
 * Scale module: scale levels and boundary calculations.
 */

import { clamp } from '../../utils/clamp.js';

export function installScale(host) {
	host.getScale = function (level) {
		if (!level) {
			return host.targetTransform.scale;
		}
		if (!host.container) {
			return 1;
		}

		const containerRect = host.container.getBoundingClientRect();
		const wrapperRect = host.getWrapperRect();
		const { width: fullWidth, height: fullHeight } = host.getFullDim();

		const resolveScale = (scaleLevel) => {
			if (typeof scaleLevel === 'number') {
				return scaleLevel;
			}
			switch (scaleLevel) {
				case 'min':
				case 'base':
					return 1;
				case 'cover':
					return (
						Math.max(
							containerRect.height / wrapperRect.height,
							containerRect.width / wrapperRect.width
						) || 1
					);
				case 'full':
				case 'max': {
					const fullSize = host.isRotatedSideways(
						host.targetTransform.angle
					)
						? fullHeight
						: fullWidth;
					return fullSize && wrapperRect.width
						? fullSize / wrapperRect.width
						: 1;
				}
			}
		};

		const minScaleOption = host.getOption('minScale');
		const maxScaleOption = host.getOption('maxScale');
		const minScale = Math.min(
			resolveScale('full'),
			resolveScale(minScaleOption)
		);
		const maxScale =
			typeof maxScaleOption === 'number'
				? resolveScale('full') * maxScaleOption
				: Math.min(resolveScale('full'), resolveScale(maxScaleOption));

		switch (level) {
			case 'min':
				return minScale;
			case 'base':
				return clamp(minScale, 1, maxScale);
			case 'cover':
				return resolveScale('cover');
			case 'full':
				return Math.min(maxScale, resolveScale('full'));
			case 'max':
				return maxScale;
		}
	};

	host.getMinScale = function () {
		return host.getScale('min');
	};

	host.getBaseScale = function () {
		return host.getScale('base');
	};

	host.getFullScale = function () {
		return host.getScale('full');
	};

	host.getMaxScale = function () {
		return host.getScale('max');
	};

	host.getBoundaries = function (scale) {
		const boundaries = { x: [0, 0], y: [0, 0] };
		const containerRect = host.container?.getBoundingClientRect();

		if (!containerRect) {
			return boundaries;
		}

		const wrapperRect = host.getWrapperRect();
		const containerWidth = containerRect.width;
		const containerHeight = containerRect.height;
		let scaledWidth = wrapperRect.width;
		let scaledHeight = wrapperRect.height;

		scale = scale === undefined ? host.targetTransform.scale : scale;
		let scaleX = scale;
		let scaleY = scale;

		if (host.isMousemoveMode() && scale > 1) {
			const mouseMoveFactor = host.getOption('mouseMoveFactor');
			if (mouseMoveFactor > 1) {
				if (scaledWidth * scale > containerWidth + 0.01) {
					scaleX *= mouseMoveFactor;
				}
				if (scaledHeight * scale > containerHeight + 0.01) {
					scaleY *= mouseMoveFactor;
				}
			}
		}

		scaledWidth *= scaleX;
		scaledHeight *= scaleY;

		if (scaledWidth > containerWidth) {
			boundaries.x[0] = 0.5 * (containerWidth - scaledWidth);
			boundaries.x[1] = 0.5 * (scaledWidth - containerWidth);
			const leftOffset = 0.5 * (wrapperRect.left - containerRect.left);
			const rightOffset =
				0.5 *
				(wrapperRect.left + wrapperRect.width - containerRect.right);
			boundaries.x[0] -= leftOffset + rightOffset;
			boundaries.x[1] -= leftOffset + rightOffset;
		}

		if (scaledHeight > containerHeight) {
			boundaries.y[0] = 0.5 * (containerHeight - scaledHeight);
			boundaries.y[1] = 0.5 * (scaledHeight - containerHeight);
			const topOffset = 0.5 * (wrapperRect.top - containerRect.top);
			const bottomOffset =
				0.5 *
				(wrapperRect.top + wrapperRect.height - containerRect.bottom);
			boundaries.y[0] -= topOffset + bottomOffset;
			boundaries.y[1] -= topOffset + bottomOffset;
		}

		return boundaries;
	};

	host.checkBounds = function () {
		if (!host.isReady()) {
			return;
		}
		if (!host.getOption('bounds')) {
			return;
		}
		if (!host.tween) {
			return;
		}

		const minScale = host.getMinScale();
		const maxScale = host.getMaxScale();
		const clampedScale = clamp(
			minScale,
			host.targetTransform.scale,
			maxScale
		);

		if (
			host.targetTransform.scale < minScale - 0.01 ||
			host.targetTransform.scale > maxScale + 0.01
		) {
			host.execute(host.PanzoomAction.ZoomTo, {
				scale: clampedScale,
			});
			return;
		}

		if (host.tween.isRunning()) {
			return;
		}
		if (host.isDragging()) {
			return;
		}

		const boundaries = host.getBoundaries(clampedScale);

		if (
			host.targetTransform.x < boundaries.x[0] ||
			host.targetTransform.x > boundaries.x[1] ||
			host.targetTransform.y < boundaries.y[0] ||
			host.targetTransform.y > boundaries.y[1]
		) {
			host.targetTransform.x = clamp(
				boundaries.x[0],
				host.targetTransform.x,
				boundaries.x[1]
			);
			host.targetTransform.y = clamp(
				boundaries.y[0],
				host.targetTransform.y,
				boundaries.y[1]
			);
			host.tween.spring({
				tension: 170,
				friction: 17,
				restDelta: 0.001,
				restSpeed: 0.001,
				maxSpeed: Infinity,
				velocity: host.tween.getCurrentVelocities(),
			});
			host.tween
				.from(host.currentTransform)
				.to(host.targetTransform)
				.start();
		} else {
			host.render();
		}
	};
}

/**
 * Shared utilities for Panzoom core modules.
 *
 * Stateless helpers extracted from panzoom.js so every feature module
 * can import them without circular dependencies.
 */

export const cancelEvent = (event) => {
	if (event.cancelable) {
		event.preventDefault();
	}
};

export const roundValue = (value, precision = 1e4) => {
	value = parseFloat(value + '') || 0;
	return Math.round((value + Number.EPSILON) * precision) / precision;
};

export const isImage = (element) => element instanceof HTMLImageElement;

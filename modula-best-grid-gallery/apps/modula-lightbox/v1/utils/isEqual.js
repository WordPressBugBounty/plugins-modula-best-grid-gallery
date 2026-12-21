/**
 * Deep equality of two values.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { isPlainObject } from './isPlainObject.js';

function isObjectOrArray(value) {
	return isPlainObject(value) || Array.isArray(value);
}

function isEqual(firstObject, secondObject) {
	const firstKeys = Object.keys(firstObject),
		secondKeys = Object.keys(secondObject);
	return (
		firstKeys.length === secondKeys.length &&
		firstKeys.every((key) => {
			const firstValue = firstObject[key],
				secondValue = secondObject[key];
			return 'function' === typeof firstValue
				? `${firstValue}` === `${secondValue}`
				: isObjectOrArray(firstValue) && isObjectOrArray(secondValue)
					? isEqual(firstValue, secondValue)
					: firstValue === secondValue;
		})
	);
}

export { isEqual };

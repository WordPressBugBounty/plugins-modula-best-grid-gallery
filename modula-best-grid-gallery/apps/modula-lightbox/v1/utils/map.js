/**
 * Maps a number from one range to another.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { clamp } from './clamp.js';

const map = function (
	inputValue = 0,
	inputLower = 0,
	inputUpper = 0,
	outputLower = 0,
	outputUpper = 0,
	withinBounds = !1
) {
	const outputValue =
		((inputValue - inputLower) / (inputUpper - inputLower)) *
			(outputUpper - outputLower) +
		outputLower;
	return withinBounds
		? outputLower < outputUpper
			? clamp(outputLower, outputValue, outputUpper)
			: clamp(outputUpper, outputValue, outputLower)
		: outputValue;
};

export { map };

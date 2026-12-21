/**
 * Keeps a number between a lower and an upper limit.
 *
 * Modified and maintained by Modula (WPChill).
 */

const clamp = function (min = 0, num = 0, max = 0) {
	return Math.max(Math.min(num, max), min);
};

export { clamp };

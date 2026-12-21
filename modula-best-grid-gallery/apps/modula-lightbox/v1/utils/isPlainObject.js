/**
 * Tells whether a value is a plain object.
 *
 * Modified and maintained by Modula (WPChill).
 */

const isPlainObject = (value) =>
	'object' === typeof value &&
	null !== value &&
	value.constructor === Object &&
	'[object Object]' === Object.prototype.toString.call(value);

export { isPlainObject };

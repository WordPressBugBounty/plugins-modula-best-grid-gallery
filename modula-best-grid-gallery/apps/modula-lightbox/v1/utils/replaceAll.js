/**
 * Replaces every occurrence of a text in a string.
 *
 * Modified and maintained by Modula (WPChill).
 */

const replaceAll = function (target = '', search = '', replacement = '') {
	return target.split(search).join(replacement);
};

export { replaceAll };

/**
 * Tells whether the code runs where a document exists.
 *
 * Modified and maintained by Modula (WPChill).
 */

function canUseDOM() {
	return !(
		'undefined' === typeof window ||
		!window.document ||
		!window.document.createElement
	);
}

export { canUseDOM };

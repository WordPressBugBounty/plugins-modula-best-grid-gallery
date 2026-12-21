/**
 * Finds the nearest ancestor of an element that can still scroll.
 *
 * Modified and maintained by Modula (WPChill).
 */

const isScrollable = function (element) {
	if (!(element && element instanceof Element && element.offsetParent)) {
		return !1;
	}
	let canScrollX = !1,
		canScrollY = !1;
	if (element.scrollWidth > element.clientWidth) {
		const overflowX = window.getComputedStyle(element).overflowX,
			isHiddenX = -1 !== overflowX.indexOf('hidden'),
			isClippedX = -1 !== overflowX.indexOf('clip'),
			isVisibleX = -1 !== overflowX.indexOf('visible');
		canScrollX = !isHiddenX && !isClippedX && !isVisibleX;
	}
	if (element.scrollHeight > element.clientHeight) {
		const overflowY = window.getComputedStyle(element).overflowY,
			isHiddenY = -1 !== overflowY.indexOf('hidden'),
			isClippedY = -1 !== overflowY.indexOf('clip'),
			isVisibleY = -1 !== overflowY.indexOf('visible');
		canScrollY = !isHiddenY && !isClippedY && !isVisibleY;
	}
	return canScrollX || canScrollY;
};
const getScrollableParent = function (element, limit = void 0) {
	return !element || element === document.body || (limit && element === limit)
		? null
		: isScrollable(element)
			? element
			: getScrollableParent(element.parentElement, limit);
};

export { getScrollableParent, isScrollable };

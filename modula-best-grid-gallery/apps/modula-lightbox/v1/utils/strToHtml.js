/**
 * Turns an HTML string into an element.
 *
 * Modified and maintained by Modula (WPChill).
 */

const stringToHtml = function (html) {
	const body = new DOMParser().parseFromString(html, 'text/html').body;
	let wrapper;
	if (body.childElementCount > 1) {
		wrapper = document.createElement('div');
		for (; body.firstChild; ) {
			wrapper.appendChild(body.firstChild);
		}
		return wrapper;
	}
	const firstChild = body.firstChild;
	if (!firstChild || firstChild instanceof HTMLElement) {
		return firstChild;
	}
	wrapper = document.createElement('div');
	wrapper.appendChild(firstChild);
	return wrapper;
};

export { stringToHtml };

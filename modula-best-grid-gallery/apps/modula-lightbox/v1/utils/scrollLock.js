/**
 * Stops the page behind an overlay from scrolling on touch devices.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { CSS_VAR } from '../compat/legacyDom.js';
const scrollLock = (
	shouldLock = !0,
	scrollbarCompensateProperty = CSS_VAR.scrollbarCompensate,
	bodyMarginProperty = CSS_VAR.bodyMargin,
	hideScrollbarClass = 'hide-scrollbar'
) => {
	const currentDocument = document,
		body = currentDocument.body,
		rootElement = currentDocument.documentElement;
	if (shouldLock) {
		if (body.classList.contains(hideScrollbarClass)) {
			return;
		}
		let scrollbarWidth =
			window.innerWidth - rootElement.getBoundingClientRect().width;
		if (scrollbarWidth < 0) {
			scrollbarWidth = 0;
		}
		rootElement.style.setProperty(
			scrollbarCompensateProperty,
			`${scrollbarWidth}px`
		);
		const bodyMarginRight = parseFloat(
			window.getComputedStyle(body).marginRight
		);
		if (bodyMarginRight) {
			body.style.setProperty(bodyMarginProperty, `${bodyMarginRight}px`);
		}
		body.classList.add(hideScrollbarClass);
	} else {
		body.classList.remove(hideScrollbarClass);
		body.style.setProperty(bodyMarginProperty, '');
		currentDocument.documentElement.style.setProperty(
			scrollbarCompensateProperty,
			''
		);
	}
};

export { scrollLock };

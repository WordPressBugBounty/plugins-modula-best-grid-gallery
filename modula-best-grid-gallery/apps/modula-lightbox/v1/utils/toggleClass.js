/**
 * Adds or removes one or more space-separated class names on an element.
 * Modula own class tokens also toggle their legacy twin for CSS compat.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { expandClassNames } from '../compat/legacyDom.js';

const toggleClass = (element, classNames = '', condition) => {
	if (element && element.classList) {
		expandClassNames(classNames).forEach((className) => {
			element.classList.toggle(className, condition || !1);
		});
	}
};

export { toggleClass };

/**
 * Adds one or more space-separated class names to an element.
 * Modula own class tokens also receive their legacy twin for CSS compat.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { expandClassNames } from '../compat/legacyDom.js';

const addClass = (element, classNames = '') => {
	if (element && element.classList) {
		expandClassNames(classNames).forEach((className) => {
			element.classList.add(className);
		});
	}
};

export { addClass };

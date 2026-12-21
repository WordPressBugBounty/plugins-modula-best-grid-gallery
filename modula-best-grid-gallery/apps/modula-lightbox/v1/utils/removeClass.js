/**
 * Removes one or more space-separated class names from an element.
 * Modula own class tokens also drop their legacy twin for CSS compat.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { expandClassNames } from '../compat/legacyDom.js';

const removeClass = (element, classNames = '') => {
	if (element && element.classList) {
		expandClassNames(classNames).forEach((className) => {
			element.classList.remove(className);
		});
	}
};

export { removeClass };

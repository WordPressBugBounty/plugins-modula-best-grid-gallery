/**
 * Deep-merges plain objects into a target object.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { isPlainObject } from './isPlainObject.js';

const extend = (target, ...sources) => {
	const sourceCount = sources.length;
	for (let index = 0; index < sourceCount; index++) {
		const source = sources[index] || {};
		Object.entries(source).forEach(([key, value]) => {
			const emptyValue = Array.isArray(value) ? [] : {};
			if (!target[key]) {
				Object.assign(target, { [key]: emptyValue });
			}
			if (isPlainObject(value)) {
				Object.assign(target[key], extend(target[key], value));
			} else if (Array.isArray(value)) {
				Object.assign(target, { [key]: [...value] });
			} else {
				Object.assign(target, { [key]: value });
			}
		});
	}
	return target;
};

export { extend };

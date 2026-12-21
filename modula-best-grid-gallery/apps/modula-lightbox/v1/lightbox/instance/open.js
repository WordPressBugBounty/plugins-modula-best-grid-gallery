/**
 * Static open helpers that live outside the instance closure:
 * fromTriggerEl, setupPlugins, and the bind/unbind registration helpers.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { extend } from '../../utils/extend.js';

import { selectorFor } from '../../compat/legacyDom.js';
/**
 * Set up all registered Lightbox plugins.
 *
 * @param {Object} Lightbox The Lightbox API object.
 */
export function setupPlugins(Lightbox) {
	for (const plugin of Object.values(Lightbox.Plugins)) {
		const setup = plugin.setup;
		if ('function' === typeof setup) {
			setup(Lightbox);
		}
	}
}

/**
 * Open a lightbox from a trigger element matched against registered openers.
 *
 * @param {Object} Lightbox        The Lightbox API object.
 * @param {Object} DEFAULT_OPTIONS Default lightbox options.
 * @param {Object} LightboxStateEnum The LightboxState enum.
 * @param {Element} triggerEl      The DOM element that triggered the open.
 * @param {Object}  userOptions    User-supplied options override.
 * @return {Object|undefined} The lightbox instance, or undefined.
 */
export function fromTriggerEl(
	Lightbox,
	DEFAULT_OPTIONS,
	LightboxStateEnum,
	triggerEl,
	userOptions = {}
) {
	if (!(triggerEl && triggerEl instanceof Element)) {
		return undefined;
	}

	let matchedTriggerEl;
	let matchedOpenerEl;
	let matchedGroupEl;
	let matchedSelector;
	const matchedOptions = {};

	for (const [openerEl, groupMap] of Lightbox.openers) {
		if (!openerEl.contains(triggerEl)) {
			continue;
		}
		for (const [groupSelector, selectorMap] of groupMap) {
			let groupContainer;
			if (groupSelector) {
				for (const candidate of openerEl.querySelectorAll(
					groupSelector
				)) {
					if (candidate.contains(triggerEl)) {
						groupContainer = candidate;
						break;
					}
				}
				if (!groupContainer) {
					continue;
				}
			}
			for (const [selector, selectorOptions] of selectorMap) {
				let closestMatch = null;
				try {
					closestMatch = triggerEl.closest(selector);
				} catch (_error) {
					/* invalid selector */
				}
				if (closestMatch) {
					matchedOpenerEl = openerEl;
					matchedGroupEl = groupContainer;
					matchedTriggerEl = closestMatch;
					matchedSelector = selector;
					extend(matchedOptions, selectorOptions || {});
				}
			}
		}
	}

	if (!matchedOpenerEl || !matchedSelector || !matchedTriggerEl) {
		return undefined;
	}

	const options = extend({}, DEFAULT_OPTIONS, userOptions, matchedOptions, {
		triggerEl: matchedTriggerEl,
	});

	let nodes = [].slice.call(
		(matchedGroupEl || matchedOpenerEl).querySelectorAll(matchedSelector)
	);

	const carouselEl = matchedTriggerEl.closest(selectorFor('carousel'));
	const carousel = carouselEl?.carousel;

	if (carousel && (!matchedGroupEl || !carouselEl.contains(matchedGroupEl))) {
		const carouselNodes = [];
		for (const slide of carousel.getSlides()) {
			const slideEl = slide.el;
			if (!slideEl) {
				continue;
			}
			if (slideEl.matches(matchedSelector)) {
				carouselNodes.push(slideEl);
			} else {
				carouselNodes.push(
					...[].slice.call(slideEl.querySelectorAll(matchedSelector))
				);
			}
		}
		if (carouselNodes.length) {
			nodes = [...carouselNodes];
			carousel.getPlugins().Autoplay?.pause();
			carousel.getPlugins().Autoscroll?.pause();
			options.sync = carousel;
		}
	}

	if (false === options.groupAll) {
		const groupAttr = options.groupAttr;
		const groupValue =
			groupAttr && matchedTriggerEl
				? matchedTriggerEl.getAttribute(`${groupAttr}`)
				: '';
		if (groupAttr && groupValue && 'true' !== groupValue) {
			nodes = nodes.filter(
				(node) => node.getAttribute(`${groupAttr}`) === groupValue
			);
		} else {
			nodes = [matchedTriggerEl];
		}
	}

	if (!nodes.length) {
		return undefined;
	}

	options.triggerEvent?.preventDefault();

	const topInstance = Lightbox.getInstance();
	const topState = topInstance?.getState();
	if (
		topInstance &&
		(topState === LightboxStateEnum.Init ||
			topState === LightboxStateEnum.Ready)
	) {
		const currentTriggerEl = topInstance.getOptions().triggerEl;
		if (currentTriggerEl && nodes.indexOf(currentTriggerEl) > -1) {
			return undefined;
		}
	}

	if ({ ...(options.Carousel || {}) }.rtl) {
		nodes = nodes.reverse();
	}
	if (matchedTriggerEl && userOptions.startIndex === undefined) {
		options.startIndex = nodes.indexOf(matchedTriggerEl);
	}

	return Lightbox.fromNodes(nodes, options);
}

/**
 * Register an opener: store the container → group → selector → options map
 * and attach the click listener on the container.
 *
 * @param {Object}       Lightbox             The Lightbox API object.
 * @param {HTMLElement}  targetContainer      Container element.
 * @param {string|null}  targetGroupSelector  Group selector or null.
 * @param {string}       targetItemSelector   Item selector.
 * @param {Object}       targetOptions        Options for this selector.
 */
export function registerOpener(
	Lightbox,
	targetContainer,
	targetGroupSelector,
	targetItemSelector,
	targetOptions = {}
) {
	if (
		!(
			targetContainer &&
			targetContainer instanceof Element &&
			targetItemSelector
		)
	) {
		return;
	}
	const groupMap = Lightbox.openers.get(targetContainer) || new Map();
	const selectorMap = groupMap.get(targetGroupSelector) || new Map();
	selectorMap.set(targetItemSelector, targetOptions);
	groupMap.set(targetGroupSelector, selectorMap);
	Lightbox.openers.set(targetContainer, groupMap);
	if (1 === groupMap.size) {
		targetContainer.addEventListener('click', Lightbox.fromEvent);
	}
	setupPlugins(Lightbox);
}

/**
 * Unregister an opener: remove the selector from the map and clean up the
 * click listener when the container has no more openers.
 *
 * @param {Object}       Lightbox             The Lightbox API object.
 * @param {HTMLElement}  targetContainer      Container element.
 * @param {string|null}  targetGroupSelector  Group selector or null.
 * @param {string}       targetItemSelector   Item selector.
 */
export function unregisterOpener(
	Lightbox,
	targetContainer,
	targetGroupSelector,
	targetItemSelector
) {
	if (
		!(
			targetContainer &&
			targetContainer instanceof Element &&
			targetItemSelector
		)
	) {
		return;
	}
	const groupMap = Lightbox.openers.get(targetContainer) || new Map();
	const selectorMap = groupMap.get(targetGroupSelector) || new Map();
	if (selectorMap && targetItemSelector) {
		selectorMap.delete(targetItemSelector);
	}
	if (!selectorMap.size || !targetItemSelector) {
		groupMap.delete(targetGroupSelector);
	}
	if (!groupMap.size) {
		Lightbox.openers.delete(targetContainer);
		targetContainer.removeEventListener('click', Lightbox.fromEvent);
	}
}

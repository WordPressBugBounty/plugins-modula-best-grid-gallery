/**
 * Modula Gallery - Data Loader
 * Loads gallery data from JS object near the gallery element
 *
 * @package
 */

/**
 * Find and load gallery data object from script tag near the gallery
 *
 * @param {HTMLElement} element - Gallery container element
 * @return {Object|null} Gallery data object or null
 */
export function loadGalleryData(element) {
	const scriptTag = findGalleryJsonScriptTag(element);
	if (scriptTag) {
		return parseScriptData(scriptTag);
	}

	const galleryId = element.id || element.getAttribute('data-gallery-id');
	if (!galleryId) {
		return null;
	}

	// Fallback: look for window object
	if (typeof window !== 'undefined' && window.modulaGalleries) {
		const galleryData = window.modulaGalleries[galleryId];
		if (galleryData) {
			return galleryData;
		}
	}

	return null;
}

/**
 * Parse data from script tag
 *
 * @param {HTMLElement} scriptTag - Script element
 * @return {{ ok: true, data: Object }|{ ok: false, reason: 'empty'|'parse_error', error?: unknown }}
 */
function parseScriptDataResult(scriptTag) {
	try {
		const textContent = scriptTag.textContent || scriptTag.innerHTML;
		if (!textContent || !String(textContent).trim()) {
			return { ok: false, reason: 'empty' };
		}

		const data = JSON.parse(textContent);
		// Inline Beta delivery shares identical presentation fields. Restore the
		// established item contract here; REST and older cached HTML stay valid.
		if (data.itemDefaults && Array.isArray(data.items)) {
			const defaults = data.itemDefaults;
			for (const item of data.items) {
				for (const field of ['itemClasses', 'linkClasses']) {
					if (
						!Object.prototype.hasOwnProperty.call(item, field) &&
						field in defaults
					) {
						item[field] = defaults[field];
					}
				}
				for (const field of ['itemAttributes', 'linkAttributes']) {
					if (defaults[field]) {
						item[field] = { ...defaults[field], ...item[field] };
					}
				}
			}
			delete data.itemDefaults;
		}
		return { ok: true, data };
	} catch (error) {
		console.error(
			'Modula: Failed to parse gallery data from script tag',
			error
		);
		return { ok: false, reason: 'parse_error', error };
	}
}

/**
 * Parse data from script tag
 *
 * @param {HTMLElement} scriptTag - Script element
 * @return {Object|null} Parsed data or null
 */
function parseScriptData(scriptTag) {
	const result = parseScriptDataResult(scriptTag);
	return result.ok ? result.data : null;
}

/**
 * @param {Element|null} node
 * @return {boolean} Whether the node is an inline gallery JSON script.
 */
function isGalleryJsonScript(node) {
	return (
		!!node &&
		node.tagName === 'SCRIPT' &&
		node.type === 'application/json' &&
		node.hasAttribute('data-modula-gallery')
	);
}

/**
 * @param {HTMLElement} element
 * @return {HTMLElement|null}
 */
function findGalleryJsonScriptTag(element) {
	const galleryId = element.id || element.getAttribute('data-gallery-id');

	if (!galleryId) {
		const siblings = [
			element.previousElementSibling,
			element.nextElementSibling,
			element.parentElement?.previousElementSibling,
		];
		return siblings.find(isGalleryJsonScript) || null;
	}

	// The same gallery embedded twice shares its id, and each embed can carry
	// its own shortcode attributes; the shortcode prints each root's data right
	// after it, so that script wins over the page's first match.
	const ownScript = element.nextElementSibling;
	if (
		isGalleryJsonScript(ownScript) &&
		ownScript.getAttribute('data-modula-gallery-id') === galleryId
	) {
		return ownScript;
	}

	const scriptSelector = `script[data-modula-gallery-id="${galleryId}"]`;
	return document.querySelector(scriptSelector);
}

/**
 * Resolve inline gallery JSON from the DOM (script tag or window.modulaGalleries).
 *
 * @param {HTMLElement} element Gallery container element.
 * @return {{ status: 'ok', data: Object }|{ status: 'missing' }|{ status: 'parse_error', error?: unknown }}
 */
export function resolveGalleryDataFromDom(element) {
	const scriptTag = findGalleryJsonScriptTag(element);
	if (scriptTag) {
		const parsed = parseScriptDataResult(scriptTag);
		if (!parsed.ok) {
			return parsed.reason === 'parse_error'
				? { status: 'parse_error', error: parsed.error }
				: { status: 'missing' };
		}
		return { status: 'ok', data: parsed.data };
	}

	const galleryId = element.id || element.getAttribute('data-gallery-id');
	if (
		typeof window !== 'undefined' &&
		window.modulaGalleries &&
		galleryId &&
		window.modulaGalleries[galleryId]
	) {
		return { status: 'ok', data: window.modulaGalleries[galleryId] };
	}

	const dataConfig = element.getAttribute('data-config');
	if (dataConfig && String(dataConfig).trim() !== '') {
		try {
			const config = JSON.parse(dataConfig);
			return {
				status: 'ok',
				data: {
					...createDefaultData(element),
					config: config && typeof config === 'object' ? config : {},
				},
			};
		} catch (error) {
			console.warn('Modula: Failed to parse data-config', error);
			return { status: 'parse_error', error };
		}
	}

	return { status: 'missing' };
}

/**
 * Create default data structure
 *
 * @param {HTMLElement} element - Gallery element
 * @return {Object} Default data structure
 */
export function createDefaultData(element) {
	// Try to parse from data-config as fallback
	const dataConfig = element.getAttribute('data-config');
	let config = {};

	if (dataConfig) {
		try {
			config = JSON.parse(dataConfig);
		} catch (e) {
			console.warn('Modula: Failed to parse data-config', e);
		}
	}

	return {
		config,
		items: [],
		metadata: {},
		pagination: {
			enabled: false,
			type: 'client',
			perPage: 12,
			currentPage: 1,
		},
		filtering: {
			enabled: false,
			type: 'client',
			activeFilters: [],
			availableFilters: [],
		},
	};
}

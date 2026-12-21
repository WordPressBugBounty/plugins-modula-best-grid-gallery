/**
 * Gallery types registered from outside Lite (ADR 0062 part 2, amending ADR 0002).
 *
 * Lite's own table (`GALLERY_LAYOUT_TYPES`) is read first. An outside entry is
 * accepted only for a type Lite lists by name for its upsell (the settings
 * document's presented values of `general.type`, passed in the boot data) and
 * no longer implements. Refusals warn once and never throw; the first
 * registration of a type wins.
 *
 * The visitor gallery registers loaders here. The editor preview takes its
 * eager layouts from the `canvasLayout` editor slot, which asks
 * `outsideLayoutRefusal()` so both places apply one rule.
 *
 * @package
 */

import { GALLERY_LAYOUT_TYPES } from './layoutTypes';

/** Before configuration nothing is presented, so every type is refused. */
let presentedTypes = new Set();
let minimumContract = Infinity;

/** @type {Map<string, { contract: number, load: () => Promise<Object> }>} */
let entriesByType = new Map();

/** @type {Set<string>} Warnings already given. */
let reported = new Set();

/**
 * @param {string}  message Warning text.
 * @param {unknown} detail  What it is about.
 */
function warnOnce(message, detail) {
	if (reported.has(message)) {
		return;
	}
	reported.add(message);
	// eslint-disable-next-line no-console -- ADR 0062: one console.warn per refusal.
	console.warn(message, detail);
}

/**
 * Set what the page's boot data allows: the oldest contract Lite serves and
 * the type names Lite presents for registration.
 *
 * @param {{ minimumContract?: unknown, presentedTypes?: unknown }} options
 */
export function configureOutsideLayouts(options) {
	const minimum = options?.minimumContract;
	minimumContract = Number.isInteger(minimum) ? minimum : 1;
	presentedTypes = new Set(
		Array.isArray(options?.presentedTypes)
			? options.presentedTypes.filter((type) => typeof type === 'string')
			: []
	);
}

/**
 * Why a type cannot come from outside Lite, or null when it can: Lite's own
 * table wins, and only a type Lite presents by name may register.
 *
 * @param {unknown}          type      Gallery type.
 * @param {Iterable<string>} presented Type names Lite presents (boot data).
 * @return {'lite_owned'|'unknown_type'|null} Refusal reason.
 */
export function layoutTypeRefusal(type, presented) {
	if (GALLERY_LAYOUT_TYPES.includes(type)) {
		return 'lite_owned';
	}
	if (!new Set(presented).has(type)) {
		return 'unknown_type';
	}
	return null;
}

/**
 * `layoutTypeRefusal()` against the configured boot data.
 *
 * @param {unknown} type Gallery type.
 * @return {'lite_owned'|'unknown_type'|null} Refusal reason.
 */
export function outsideLayoutRefusal(type) {
	return layoutTypeRefusal(type, presentedTypes);
}

/**
 * @param {unknown} type  Gallery type.
 * @param {unknown} entry Candidate entry.
 * @return {string|null} Why the entry cannot be registered, or null.
 */
function refusalReason(type, entry) {
	const typeRefusal = outsideLayoutRefusal(type);
	if (typeRefusal !== null) {
		return typeRefusal;
	}
	if (!entry || typeof entry.load !== 'function') {
		return 'malformed';
	}
	if (!Number.isInteger(entry.contract) || entry.contract < minimumContract) {
		return 'contract';
	}
	if (entriesByType.has(type)) {
		return 'duplicate';
	}
	return null;
}

/**
 * Register the visitor layout of a gallery type Lite does not implement.
 *
 * @param {string}                                            type  Gallery type (`general.type`).
 * @param {{ contract: number, load: () => Promise<Object> }} entry Contract number and a loader resolving to the layout module.
 * @return {boolean} Whether the entry was registered.
 */
export function registerLayout(type, entry) {
	const reason = refusalReason(type, entry);
	if (reason !== null) {
		warnOnce(
			`Modula gallery layouts: "${type}" refused (${reason}).`,
			entry
		);
		return false;
	}
	entriesByType.set(type, { contract: entry.contract, load: entry.load });
	return true;
}

/**
 * The loader of an outside type. A loader that rejects (a blocked or missing
 * chunk) resolves to the fallback layout, so the gallery still renders.
 *
 * @param {string}                type         Gallery type.
 * @param {() => Promise<Object>} loadFallback Loader of the fallback layout.
 * @return {(() => Promise<Object>)|undefined} Loader, or undefined when none is registered.
 */
export function getOutsideLayoutLoader(type, loadFallback) {
	const entry = entriesByType.get(type);
	if (!entry) {
		return undefined;
	}
	return () =>
		entry.load().catch((error) => {
			warnOnce(`Modula gallery layouts: "${type}" did not load.`, error);
			return loadFallback();
		});
}

/** Clears registrations, configuration and warnings (tests only). */
export function resetOutsideLayoutsForTests() {
	presentedTypes = new Set();
	minimumContract = Infinity;
	entriesByType = new Map();
	reported = new Set();
}

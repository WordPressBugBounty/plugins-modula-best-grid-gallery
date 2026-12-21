/**
 * Visitor runtime modules registered from outside Lite (ADR 0062 part 3).
 *
 * A module's id is a feature this Lite no longer carries (the `moved` slugs of
 * `Extension_Contract`, sent in the boot data); any other id is refused. A
 * gallery's payload lists the modules it needs in `modules`; they are loaded
 * before it mounts and fixed for it then (`setGalleryModules`). A module that
 * is not registered, whose loader rejects, or whose export is not a valid
 * module is skipped with one `console.warn`, and the gallery mounts without it.
 *
 * A module's export is `{ contract, …hooks }` with hooks from
 * `GALLERY_MODULE_HOOKS` only, validated whole.
 *
 * @package
 */

import {
	GALLERY_MODULE_HOOKS,
	isValidModuleChrome,
} from './galleryModuleHooks';

/** Before configuration nothing is presented, so every module is refused. */
let presentedModules = new Set();
let minimumContract = Infinity;

/** @type {Map<string, { contract: number, load: () => Promise<Object> }>} */
let entriesById = new Map();

/** @type {Map<string, Promise<Object|null>>} One load per module. */
let loadsById = new Map();

/** @type {Map<string, Object[]>} Modules by gallery id. */
let modulesByGallery = new Map();

/** @type {Set<string>} Warnings already given. */
let reported = new Set();

const NO_MODULES = Object.freeze([]);

/**
 * @param {string}  message Warning text.
 * @param {unknown} detail  What it is about.
 */
function warnOnce(message, detail) {
	if (reported.has(message)) {
		return;
	}
	reported.add(message);
	// eslint-disable-next-line no-console -- ADR 0062: one console.warn per refused or failed module.
	console.warn(message, detail);
}

/**
 * Set what the page's boot data allows.
 *
 * @param {{ minimumContract?: unknown, presentedModules?: unknown }} options
 */
export function configureGalleryModules(options) {
	const minimum = options?.minimumContract;
	minimumContract = Number.isInteger(minimum) ? minimum : 1;
	presentedModules = new Set(
		Array.isArray(options?.presentedModules)
			? options.presentedModules.filter((id) => typeof id === 'string')
			: []
	);
}

/**
 * @param {unknown} contract Contract number.
 * @return {boolean} Whether Lite serves it.
 */
function isServedContract(contract) {
	return Number.isInteger(contract) && contract >= minimumContract;
}

/**
 * @param {unknown} id    Module id.
 * @param {unknown} entry Candidate entry.
 * @return {string|null} Why it cannot be registered, or null.
 */
function refusalReason(id, entry) {
	if (!presentedModules.has(id)) {
		return 'unknown_module';
	}
	if (!entry || typeof entry.load !== 'function') {
		return 'malformed';
	}
	if (!isServedContract(entry.contract)) {
		return 'contract';
	}
	if (entriesById.has(id)) {
		return 'duplicate';
	}
	return null;
}

/**
 * Register the loader of a module.
 *
 * @param {string}                                            id    Feature slug.
 * @param {{ contract: number, load: () => Promise<Object> }} entry Contract number and loader.
 * @return {boolean} Whether it was registered.
 */
export function registerGalleryModule(id, entry) {
	const reason = refusalReason(id, entry);
	if (reason !== null) {
		warnOnce(`Modula gallery module "${id}" refused (${reason}).`, entry);
		return false;
	}
	entriesById.set(id, { contract: entry.contract, load: entry.load });
	return true;
}

/**
 * @param {unknown} module Loaded export (or its `default`).
 * @return {boolean} Whether it is a module Lite can run, whole.
 */
function isValidModule(module) {
	if (!module || typeof module !== 'object') {
		return false;
	}
	if (!isServedContract(module.contract)) {
		return false;
	}
	return Object.keys(module).every((key) => {
		if (key === 'contract') {
			return true;
		}
		if (key === 'chrome') {
			return isValidModuleChrome(module.chrome);
		}
		return (
			GALLERY_MODULE_HOOKS.includes(key) &&
			typeof module[key] === 'function'
		);
	});
}

/**
 * @param {string} id Module id.
 * @return {Promise<Object|null>} The module, or null when it cannot run.
 */
function loadModule(id) {
	if (loadsById.has(id)) {
		return loadsById.get(id);
	}
	const entry = entriesById.get(id);
	const load = entry
		? Promise.resolve()
				.then(() => entry.load())
				.then((exported) => {
					const module = exported?.default ?? exported;
					if (isValidModule(module)) {
						return module;
					}
					warnOnce(
						`Modula gallery module "${id}" skipped (malformed).`,
						exported
					);
					return null;
				})
				.catch((error) => {
					warnOnce(
						`Modula gallery module "${id}" skipped (did not load).`,
						error
					);
					return null;
				})
		: Promise.resolve().then(() => {
				warnOnce(
					`Modula gallery module "${id}" skipped (not registered).`,
					id
				);
				return null;
			});
	loadsById.set(id, load);
	return load;
}

/**
 * Load the modules a gallery lists. Never rejects.
 *
 * @param {unknown} ids The payload's `modules`.
 * @return {Promise<Object[]>} The modules that can run, in the listed order.
 */
export async function loadGalleryModules(ids) {
	if (!Array.isArray(ids) || ids.length === 0) {
		return [];
	}
	const unique = [...new Set(ids.filter((id) => typeof id === 'string'))];
	const modules = await Promise.all(unique.map(loadModule));
	return modules.filter(Boolean);
}

/**
 * Fix a gallery's modules (when it mounts).
 *
 * @param {string|number} galleryId Gallery id.
 * @param {Object[]}      modules   Its loaded modules.
 */
export function setGalleryModules(galleryId, modules) {
	modulesByGallery.set(String(galleryId), Object.freeze([...modules]));
}

/**
 * @param {string|number|undefined} galleryId Gallery id.
 * @return {Object[]} Its modules; none when it has not mounted with any.
 */
export function galleryModules(galleryId) {
	if (galleryId === undefined || galleryId === null) {
		return NO_MODULES;
	}
	return modulesByGallery.get(String(galleryId)) || NO_MODULES;
}

/** Clears registrations, loads, galleries and warnings (tests only). */
export function resetGalleryModulesForTests() {
	presentedModules = new Set();
	minimumContract = Infinity;
	entriesById = new Map();
	loadsById = new Map();
	modulesByGallery = new Map();
	reported = new Set();
}

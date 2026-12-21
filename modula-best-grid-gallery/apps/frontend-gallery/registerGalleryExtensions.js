/**
 * Registers the gallery extensions queued on the visitor page (ADR 0062 parts
 * 2 and 3). Runs in the bootstrap chunk, after React was chosen.
 *
 * An extension is `{ contract, layouts: { type: load }, modules: { id: load } }`.
 * Layouts go to the layout registry, modules to the module registry. Each
 * outside loader first sets `window.ModulaGalleryHost` from
 * `gallery-shared/host`, so the outside chunk evaluates against Lite's React
 * and store. The host is its own chunk: a page with no outside layout
 * requests nothing more.
 *
 * @package
 */

import {
	configureOutsideLayouts,
	registerLayout,
} from 'gallery-shared/layouts';
import {
	configureGalleryModules,
	registerGalleryModule,
} from 'gallery-shared/modules/galleryModules';

/** @type {Promise<void>|null} */
let hostPromise = null;

/** @type {Set<string>} Warnings already given. */
let reported = new Set();

/**
 * @param {string}  reason  Refusal reason.
 * @param {unknown} payload Refused extension.
 */
function refuseOnce(reason, payload) {
	if (reported.has(reason)) {
		return;
	}
	reported.add(reason);
	// eslint-disable-next-line no-console -- ADR 0062: one console.warn per refusal.
	console.warn(
		`Modula gallery extensions: extension refused (${reason}).`,
		payload
	);
}

/**
 * Set `window.ModulaGalleryHost` once, from the host chunk.
 *
 * @return {Promise<void>} Settles when the host is set.
 */
function loadGalleryHost() {
	if (!hostPromise) {
		hostPromise = import(
			/* webpackChunkName: "modula-gallery-host" */ 'gallery-shared/host'
		)
			.then((host) => {
				window.ModulaGalleryHost =
					window.ModulaGalleryHost || Object.freeze({ ...host });
			})
			.catch((error) => {
				hostPromise = null;
				throw error;
			});
	}
	return hostPromise;
}

/**
 * @param {() => Promise<Object>} load Outside loader.
 * @return {() => Promise<Object>} The loader, run once the host is set.
 */
function afterHost(load) {
	return () => loadGalleryHost().then(() => load());
}

/**
 * Apply the page's boot data (`window.modulaGallery`) to the layout registry.
 *
 * @param {{ extensionContract?: { minimum?: number }, presentedLayoutTypes?: string[] }|undefined} bootData
 */
export function configureGalleryExtensions(bootData) {
	configureOutsideLayouts({
		minimumContract: bootData?.extensionContract?.minimum,
		presentedTypes: bootData?.presentedLayoutTypes,
	});
	configureGalleryModules({
		minimumContract: bootData?.extensionContract?.minimum,
		presentedModules: bootData?.extensionContract?.moved,
	});
}

/**
 * Register one queued extension's layouts. Never throws.
 *
 * @param {unknown} extension Pushed extension.
 */
export function registerGalleryExtension(extension) {
	if (!extension || typeof extension !== 'object') {
		refuseOnce('malformed', extension);
		return;
	}
	const { contract, layouts = {}, modules = {} } = extension;
	if (
		!layouts ||
		typeof layouts !== 'object' ||
		!modules ||
		typeof modules !== 'object'
	) {
		refuseOnce('malformed', extension);
		return;
	}
	const withHost = (load) =>
		typeof load === 'function' ? afterHost(load) : load;
	Object.entries(layouts).forEach(([type, load]) => {
		registerLayout(type, { contract, load: withHost(load) });
	});
	Object.entries(modules).forEach(([id, load]) => {
		registerGalleryModule(id, { contract, load: withHost(load) });
	});
}

/** Forgets the host chunk and the warnings given (tests only). */
export function resetGalleryExtensionsForTests() {
	hostPromise = null;
	reported = new Set();
}

/**
 * The hooks a visitor runtime module adds to the gallery (ADR 0062 part 3).
 *
 * A module is `{ contract, …hooks }`. The list of hooks is closed and owned
 * here; a hook is added only when a moving feature needs it (ticket 23 built
 * the two lightbox hooks for the slideshow):
 *
 * - `lightboxOptions( options, context )` returns the Lightbox v6 options with
 *   the module's additions; `context` is
 *   `{ settings, galleryId, editorPreview, metadata }` (`settings`: grouped
 *   gallery settings, null on the legacy flat path; `metadata`: the gallery
 *   payload's metadata, which Pro writes through `modula_modern_shortcode_data`,
 *   null where the lightbox has none, as in the editor's Lightbox panel).
 * - `lightboxSession( session, context )` runs once the lightbox's carousel is
 *   ready and may return its cleanup. `session` is `{ fancybox, onChange }`:
 *   the Lightbox instance, and a way to hear each change of slide.
 * - `useGallery( context )` is a React hook run inside `Gallery` on every
 *   render (tickets 31 and 32: zoom's root class, Image Guardian's grid
 *   protection; ticket 35: opening from a photo's own link); `context` is
 *   `{ settings, galleryId, editorPreview, rootRef, type, openLightbox }`
 *   (`rootRef`: the gallery root's ref; `type`: the gallery type it renders;
 *   `openLightbox( ref )`: opens the gallery's lightbox on the image `ref`
 *   names, see `useGalleryLightboxOpener`, and resolves to whether it opened).
 *   A gallery's modules are fixed at mount, so the hooks it runs are too. A
 *   `useGallery` that throws is skipped with one `console.warn`.
 * - `chrome: { aboveGallery?, belowGallery? }` holds components `Gallery`
 *   mounts above and below the layout (ticket 33: Download all), with the
 *   props `{ settings, galleryId, editorPreview, type }`. A component that
 *   throws draws nothing, with one `console.warn`.
 * - `prepareItem( item, context )` returns a gallery row, changed, before Lite
 *   prepares its tile (ticket 35: the share links' photo link); `context` is
 *   `{ config, galleryId, lightboxIndex }` (`config`: the flat gallery config;
 *   `lightboxIndex`: the row's 0-based place among the gallery's lightbox
 *   images in full gallery order, when known). Lite reads `shareParams` from
 *   the answer: extra query parameters of the tile's share-page address.
 * - `filterBar` is the component of the gallery's filter bar (ticket 36 Q5,
 *   moved with ticket 37), which `Gallery` draws in its filter layout before
 *   and after the layout as the position settings say, and the settings
 *   editor's Filters panel draws over its stub. Its props are
 *   `{ settings, galleryId, editorPreview, type, previewViewport, items,
 *   surface, ariaLabel }`: `editorPreview` asks for the static bar of an
 *   editor (no store may be around it, so it reads only its props); `items`
 *   are the rows the gallery shows (the counts' source in an editor);
 *   `surface` is `gallery` or `filtersPanel`; `ariaLabel` is optional. The
 *   first module that supplies one draws it; without one, no bar shows. One
 *   that throws draws nothing, with one `console.warn`.
 *
 * A hook that throws or answers out of shape is skipped with one
 * `console.warn`; the lightbox carries on without it.
 *
 * @package
 */

/** The hooks a module may define. */
export const GALLERY_MODULE_HOOKS = Object.freeze([
	'lightboxOptions',
	'lightboxSession',
	'useGallery',
	'chrome',
	'prepareItem',
	'filterBar',
]);

/**
 * @param {Object[]} modules Gallery modules.
 * @return {Function|null} The filter bar of the first module that supplies one.
 */
export function moduleFilterBar(modules) {
	const supplier = modules.find(
		(module) => typeof module.filterBar === 'function'
	);
	return supplier ? supplier.filterBar : null;
}

/** The places of `chrome`, in the order `Gallery` draws them. */
export const GALLERY_CHROME_SLOTS = Object.freeze([
	'aboveGallery',
	'belowGallery',
]);

/**
 * @param {unknown} chrome A module's `chrome`.
 * @return {boolean} Whether it names only known places, each a component.
 */
export function isValidModuleChrome(chrome) {
	return (
		Boolean(chrome) &&
		typeof chrome === 'object' &&
		Object.keys(chrome).every(
			(slot) =>
				GALLERY_CHROME_SLOTS.includes(slot) &&
				typeof chrome[slot] === 'function'
		)
	);
}

/**
 * @param {Object[]} modules Gallery modules.
 * @param {string}   slot    One of `GALLERY_CHROME_SLOTS`.
 * @return {Function[]} The components the modules put there, in order.
 */
export function galleryModuleChrome(modules, slot) {
	return modules
		.map((module) => module.chrome?.[slot])
		.filter((component) => typeof component === 'function');
}

/**
 * Report a chrome component that failed to render, once per message.
 *
 * @param {unknown} error What it threw.
 */
export function reportModuleChromeFailure(error) {
	warnOnce('Modula gallery module: a chrome component failed.', error);
}

/** Options key carrying the modules whose sessions the lightbox runs. */
const SESSION_MODULES_KEY = 'modulaLightboxSessionModules';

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
	// eslint-disable-next-line no-console -- ADR 0062: one console.warn per failing module.
	console.warn(message, detail);
}

/**
 * @param {Object}   module Gallery module.
 * @param {Function} hook   One of its hooks.
 * @param {Array}    args   Arguments.
 * @return {{ ok: boolean, value?: unknown }} The hook's answer, or not ok when it threw.
 */
function runHook(module, hook, args) {
	try {
		return { ok: true, value: hook.apply(module, args) };
	} catch (error) {
		warnOnce('Modula gallery module: a hook failed.', error);
		return { ok: false };
	}
}

/**
 * Pass the lightbox options through each module's `lightboxOptions`, in
 * order, and remember the modules with a `lightboxSession` for the open.
 *
 * @param {Object[]} modules Gallery modules.
 * @param {Object}   options Lightbox v6 options.
 * @param {Object}   context `{ settings, galleryId, editorPreview, metadata }`.
 * @return {Object} The options.
 */
export function applyLightboxOptionsHooks(modules, options, context) {
	let next = options;
	for (const module of modules) {
		if (typeof module.lightboxOptions !== 'function') {
			continue;
		}
		const answer = runHook(module, module.lightboxOptions, [next, context]);
		if (!answer.ok) {
			continue;
		}
		if (!answer.value || typeof answer.value !== 'object') {
			warnOnce(
				'Modula gallery module: lightboxOptions returned no options.',
				module
			);
			continue;
		}
		next = answer.value;
	}
	const withSessions = modules.filter(
		(module) => typeof module.lightboxSession === 'function'
	);
	if (withSessions.length === 0) {
		return next;
	}
	return {
		...next,
		[SESSION_MODULES_KEY]: { modules: withSessions, context },
	};
}

/**
 * The options without the session modules and their context, which holds the
 * whole settings document: what the lightbox itself is given to draw.
 *
 * @param {Object} options Lightbox v6 options.
 * @return {Object} The options, the session modules left out.
 */
export function lightboxOptionsWithoutSessions(options) {
	const { [SESSION_MODULES_KEY]: _sessionModules, ...drawn } = options || {};
	return drawn;
}

/**
 * Pass a gallery row through each module's `prepareItem`, in order.
 *
 * @param {Object[]} modules Gallery modules.
 * @param {Object}   item    Raw gallery row.
 * @param {Object}   context `{ config, galleryId, lightboxIndex }`.
 * @return {Object} The row, as the modules changed it.
 */
export function applyPrepareItemHooks(modules, item, context) {
	let next = item;
	for (const module of modules) {
		if (typeof module.prepareItem !== 'function') {
			continue;
		}
		const answer = runHook(module, module.prepareItem, [next, context]);
		if (!answer.ok) {
			continue;
		}
		if (!answer.value || typeof answer.value !== 'object') {
			warnOnce(
				'Modula gallery module: prepareItem returned no item.',
				module
			);
			continue;
		}
		next = answer.value;
	}
	return next;
}

/**
 * Start the sessions of the modules the options carry.
 *
 * @param {Object} options  Lightbox v6 options the lightbox opened with.
 * @param {Object} fancybox Lightbox instance.
 * @return {{ change: () => void, stop: () => void }} Calls for a change of slide and for the close.
 */
export function startLightboxSessions(options, fancybox) {
	const { modules = [], context = {} } = options?.[SESSION_MODULES_KEY] || {};
	const changeListeners = [];
	const cleanups = [];
	for (const module of modules) {
		const session = {
			fancybox,
			onChange(listener) {
				if (typeof listener === 'function') {
					changeListeners.push(listener);
				}
			},
		};
		const answer = runHook(module, module.lightboxSession, [
			session,
			context,
		]);
		if (answer.ok && typeof answer.value === 'function') {
			cleanups.push(answer.value);
		}
	}
	let stopped = false;
	return {
		change() {
			if (stopped) {
				return;
			}
			changeListeners.forEach((listener) => runHook(null, listener, []));
		},
		stop() {
			if (stopped) {
				return;
			}
			stopped = true;
			cleanups.forEach((cleanup) => runHook(null, cleanup, []));
		},
	};
}

/**
 * Run each module's `useGallery` hook, in order. Call it from a component, on
 * every render, with the modules the gallery mounted with.
 *
 * @param {Object[]} modules Gallery modules, fixed at mount.
 * @param {Object}   context `{ settings, galleryId, editorPreview, rootRef, type, openLightbox }`.
 */
export function useGalleryModuleHooks(modules, context) {
	for (const module of modules) {
		if (typeof module.useGallery === 'function') {
			runHook(module, module.useGallery, [context]);
		}
	}
}

/** Forgets the warnings given (tests only). */
export function resetGalleryModuleHooksForTests() {
	reported = new Set();
}

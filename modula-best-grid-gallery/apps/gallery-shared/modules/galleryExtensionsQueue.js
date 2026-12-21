/**
 * The visitor queue of gallery extensions (ADR 0062 part 3).
 *
 * Either side creates it: `window.modulaGalleryExtensions =
 * window.modulaGalleryExtensions || []`, then `push( { contract, layouts,
 * modules } )`. Until Lite's code that reads it runs, the array keeps every
 * push; that code then takes it over, replaces `push` and connects its
 * handler, which validates and registers each extension. So the order of
 * Lite's and Pro's scripts does not matter. On the visitor page the visitor
 * bootstrap chunk reads it (the loader every page downloads carries none of
 * this); in the gallery editor the editor's entry reads its `modules`.
 *
 * @package
 */

/** @type {Object[]} Pushed before a handler connected. */
let pending = [];

/** @type {((extension: Object) => void)|null} */
let handler = null;

let takenOver = false;

/**
 * @param {Object} extension Pushed extension.
 * @return {number} Queue length, as `Array#push` returns.
 */
function receive(extension) {
	if (handler) {
		handler(extension);
	} else {
		pending.push(extension);
	}
	return pending.length;
}

/**
 * Take over `window.modulaGalleryExtensions`: keep what was pushed so far and
 * receive later pushes. Idempotent.
 */
export function takeOverGalleryExtensions() {
	if (takenOver || typeof window === 'undefined') {
		return;
	}
	takenOver = true;
	const queued = window.modulaGalleryExtensions;
	if (Array.isArray(queued)) {
		pending.push(...queued);
	}
	window.modulaGalleryExtensions = { push: receive };
}

/**
 * Hand every waiting extension to `next`, then each later push. A second
 * connection receives only what is pushed after it.
 *
 * @param {(extension: Object) => void} next Registers one extension.
 */
export function connectGalleryExtensions(next) {
	handler = next;
	const waiting = pending;
	pending = [];
	waiting.forEach((extension) => next(extension));
}

/** Forgets the takeover, the handler and what waits (tests only). */
export function resetGalleryExtensionsQueueForTests() {
	pending = [];
	handler = null;
	takenOver = false;
}

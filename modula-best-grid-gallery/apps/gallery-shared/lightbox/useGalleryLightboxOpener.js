/**
 * Open a gallery's lightbox on one of its images, for the gallery's modules:
 * the `openLightbox` of the `useGallery` context (ADR 0062 part 3). A photo's
 * own link opens its image with it (Pro, paid-code-to-pro 35).
 *
 * @package
 */
import { useCallback, useEffect, useRef } from '@wordpress/element';
import {
	cancelModulaGalleryLightboxOpen,
	openModulaGalleryLightboxAtRoot,
} from './lightboxOpenFacade';
import { listLightboxItems } from './lightboxItemPositions';
import { galleryUsesFancyboxLightbox } from '../utils/resolveGalleryItemLink';

/**
 * @param {HTMLElement|null} hostEl React host (display:contents) or gallery root.
 * @return {HTMLElement|null} The gallery root.
 */
function resolveGalleryRoot(hostEl) {
	if (!(hostEl instanceof HTMLElement)) {
		return null;
	}
	return (
		hostEl.closest('.modula.modula-gallery') ||
		hostEl.closest('.modula-gallery-modern') ||
		hostEl
	);
}

/**
 * Prefer store items for the slides; retry briefly if the first paint races
 * an empty list (avoids silent DOM-only image slides for video tiles).
 *
 * @param {unknown[]}                          items
 * @param {() => Promise<unknown[]>|unknown[]} [resolveItems]
 * @return {Promise<unknown[]>} The rows to open.
 */
async function resolveSourceItems(items, resolveItems) {
	const attempt = async () => {
		if (typeof resolveItems === 'function') {
			try {
				const resolved = await resolveItems();
				if (Array.isArray(resolved) && resolved.length > 0) {
					return resolved;
				}
			} catch {
				// Fall through to `items`.
			}
		}
		return Array.isArray(items) ? items : [];
	};

	let sourceItems = await attempt();
	if (sourceItems.length > 0) {
		return sourceItems;
	}

	await new Promise((resolve) => {
		setTimeout(resolve, 50);
	});
	sourceItems = await attempt();
	if (sourceItems.length > 0) {
		return sourceItems;
	}

	await new Promise((resolve) => {
		setTimeout(resolve, 150);
	});
	return attempt();
}

/**
 * Item id a 1-based place names among the gallery's lightbox images.
 *
 * @param {string}    ref          1-based place.
 * @param {unknown[]} catalogItems All gallery rows, unfiltered.
 * @param {Object}    config
 * @return {string} Item id, or '' when `ref` is not a place in the catalog.
 */
function resolveTargetItemId(ref, catalogItems, config) {
	const ordered = listLightboxItems(catalogItems, config);
	const position = Number.parseInt(ref, 10);
	const isPosition =
		Number.isFinite(position) &&
		position >= 1 &&
		position <= ordered.length;
	if (!isPosition) {
		return '';
	}
	const id = ordered[position - 1]?.id;
	return id === undefined || id === null ? '' : String(id);
}

/**
 * 0-based slide index `ref` names: the image at that place in full gallery
 * order (matched by item id, so a filtered slide list still opens the right
 * image), else that place among these slides, else an attachment id.
 *
 * @param {string}                                                                                     ref
 * @param {Array<{ item_id?: string, opts?: { image_id?: string|number }, image_id?: string|number }>} slides
 * @param {string}                                                                                     targetItemId
 * @return {number} The index, or -1 when unresolved.
 */
function resolveStartIndex(ref, slides, targetItemId) {
	const list = Array.isArray(slides) ? slides : [];
	if (list.length === 0) {
		return -1;
	}
	if (targetItemId) {
		return list.findIndex(
			(slide) => String(slide?.item_id ?? '') === targetItemId
		);
	}

	const asNumber = Number.parseInt(ref, 10);
	if (Number.isFinite(asNumber) && asNumber >= 1 && asNumber <= list.length) {
		return asNumber - 1;
	}

	return list.findIndex((slide) => {
		const id =
			slide?.opts?.image_id ??
			slide?.opts?.imageId ??
			slide?.image_id ??
			slide?.imageId;
		return id !== undefined && id !== null && String(id) === ref;
	});
}

/**
 * @param {HTMLElement} rootEl
 * @param {Object}      source `{ config, settings, items, resolveItems, catalogItems }`.
 * @param {string}      ref    The image: a 1-based place in full gallery order, or an attachment id.
 * @return {Promise<boolean>} Whether the lightbox opened.
 */
async function openGalleryLightboxAt(rootEl, source, ref) {
	const { config, settings, items, resolveItems, catalogItems } = source;
	const targetItemId = resolveTargetItemId(ref, catalogItems, config);
	const startIndex = (slides) => resolveStartIndex(ref, slides, targetItemId);

	const openedInView = await openModulaGalleryLightboxAtRoot(
		rootEl,
		config,
		startIndex,
		{
			resolveItems: () => resolveSourceItems(items, resolveItems),
			settings,
			catalogItems,
		}
	);
	if (openedInView || !targetItemId) {
		return openedInView;
	}

	// The active filter hides the image: show it over the whole gallery.
	return openModulaGalleryLightboxAtRoot(rootEl, config, startIndex, {
		resolveItems: () => catalogItems,
		settings,
		catalogItems,
	});
}

/**
 * `openLightbox( ref )` for the gallery's modules: opens the lightbox on the
 * image `ref` names (its 1-based place among the gallery's lightbox images in
 * full gallery order, or else its attachment id), over the images in view, or
 * over the whole gallery when the active filter hides it. Resolves to whether
 * it opened. A new function whenever what it opens changes, and an open still
 * pending then, or at unmount, is cancelled.
 *
 * @param {import('react').RefObject<HTMLElement|null>} hostRef
 * @param {Object}                                      config
 * @param {Object}                                      [options]
 * @param {boolean}                                     [options.enabled]
 * @param {unknown[]}                                   [options.items]
 * @param {Object}                                      [options.settings]
 * @param {() => Promise<unknown[]>|unknown[]}          [options.resolveItems]
 * @param {unknown[]}                                   [options.catalogItems] All gallery rows, unfiltered.
 * @return {(ref: string|number) => Promise<boolean>} The opener.
 */
export function useGalleryLightboxOpener(hostRef, config, options = {}) {
	const enabled = options.enabled !== false;
	const configRef = useRef(config);
	configRef.current = config;
	const pendingRootRef = useRef(null);
	const { items, settings, resolveItems, catalogItems } = options;

	const openLightbox = useCallback(
		async (ref) => {
			const currentConfig = configRef.current;
			if (!enabled || !galleryUsesFancyboxLightbox(currentConfig?.lightbox)) {
				return false;
			}
			const rootEl = resolveGalleryRoot(hostRef.current);
			if (!rootEl) {
				return false;
			}
			pendingRootRef.current = rootEl;
			return openGalleryLightboxAt(
				rootEl,
				{
					config: currentConfig,
					settings,
					items,
					resolveItems,
					catalogItems,
				},
				String(ref)
			);
		},
		// The config is read when it opens; its lightbox fields still renew the opener, so a module retries with them.
		[
			enabled,
			hostRef,
			config?.lightbox,
			config?.lightboxOpts,
			config?.galleryId,
			items,
			settings,
			resolveItems,
			catalogItems,
		]
	);

	useEffect(
		() => () => {
			if (pendingRootRef.current) {
				cancelModulaGalleryLightboxOpen(pendingRootRef.current);
				pendingRootRef.current = null;
			}
		},
		[openLightbox]
	);

	return openLightbox;
}

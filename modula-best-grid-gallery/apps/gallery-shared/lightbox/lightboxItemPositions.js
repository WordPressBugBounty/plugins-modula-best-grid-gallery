/**
 * The places of a gallery's lightbox images in full gallery order.
 *
 * A place counts the rows that open in the Lightbox lightbox over the whole,
 * unfiltered gallery, so it names the same image whichever filter is active.
 * Modules read it (ADR 0062 part 3): a photo's own link numbers its images by
 * it (Pro, paid-code-to-pro 35).
 *
 * @package
 */
import { isEmbeddedGalleryItemRow } from '../utils/embeddedGalleryItemKinds';
import { isGalleryItemHiddenFromLightbox } from '../utils/prepareItemData';
import { resolveGalleryLayoutType } from '../layouts/layoutTypes';
// The slot counts only, so the Template's slot maps stay in its lazy chunk.
import {
	resolveTemplateSlug,
	withoutTemplateOverflow,
} from '../layouts/template/templateImageSlots';

/**
 * @param {unknown[]} items          Gallery rows.
 * @param {string}    layoutType     The layout that renders them.
 * @param {unknown}   templateLayout The saved `template.templateLayout`.
 * @return {unknown[]} The rows without those the layout leaves out.
 */
function rowsShownByLayoutType(items, layoutType, templateLayout) {
	if (!Array.isArray(items)) {
		return [];
	}
	if (layoutType !== 'template') {
		return items;
	}
	return withoutTemplateOverflow(items, resolveTemplateSlug(templateLayout));
}

/**
 * Rows the gallery's layout shows, in the order given: a Template leaves out
 * the photos beyond its slots; every other layout shows them all.
 *
 * @param {unknown[]} items  Gallery rows.
 * @param {Object}    config Flat gallery config.
 * @return {unknown[]} The shown rows.
 */
export function listRowsShownByLayout(items, config) {
	return rowsShownByLayoutType(
		items,
		resolveGalleryLayoutType(config),
		config?.template?.templateLayout
	);
}

/**
 * The same rows, from grouped settings (the editor's Lightbox preview).
 *
 * @param {unknown[]} items           Gallery rows.
 * @param {Object}    groupedSettings Grouped gallery settings.
 * @return {unknown[]} The shown rows.
 */
export function listRowsShownBySettings(items, groupedSettings) {
	return rowsShownByLayoutType(
		items,
		groupedSettings?.general?.type,
		groupedSettings?.template?.templateLayout
	);
}

/**
 * Rows that open in the Lightbox lightbox, in the order given.
 *
 * @param {unknown[]} items  Gallery rows.
 * @param {Object}    config Flat gallery config (`lightbox` is the default mode).
 * @return {Object[]} Rows in gallery order that open in the lightbox.
 */
export function listLightboxItems(items, config) {
	return listRowsShownByLayout(items, config).filter((row) => {
		if (!row || isEmbeddedGalleryItemRow(row)) {
			return false;
		}
		if (isGalleryItemHiddenFromLightbox(row)) {
			return false;
		}
		const mode =
			typeof row.lightbox === 'string' && row.lightbox.trim() !== ''
				? row.lightbox
				: config?.lightbox || 'fancybox';
		return mode === 'fancybox';
	});
}

/**
 * Give each slide its 1-based place among the gallery's lightbox images in
 * full gallery order (`lightboxPosition`), for the modules' lightbox sessions.
 *
 * @param {Object[]}  slides
 * @param {unknown[]} catalogItems All gallery rows, unfiltered.
 * @param {Object}    [config]     Flat gallery config.
 * @return {Object[]} Slides, with `lightboxPosition` set on those found in the catalog.
 */
export function withLightboxPositions(slides, catalogItems, config) {
	const ordered = listLightboxItems(catalogItems, config);
	if (ordered.length === 0) {
		return slides;
	}

	const positions = new Map();
	ordered.forEach((row, index) => {
		const id = String(row.id ?? '');
		if (id && !positions.has(id)) {
			positions.set(id, index + 1);
		}
	});
	return slides.map((slide) => {
		const position = positions.get(slide.item_id);
		return position ? { ...slide, lightboxPosition: position } : slide;
	});
}

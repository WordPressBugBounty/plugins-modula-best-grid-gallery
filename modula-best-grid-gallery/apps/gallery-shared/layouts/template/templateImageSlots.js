/**
 * How many photos each Template preset places: the rule the layout and the
 * lightbox share. Kept apart from the slot maps (`templateDefinitions.js`), so
 * the lightbox, which every gallery loads, does not pull those maps out of the
 * lazy Template chunk (QA 2026-12-17 ticket 13).
 *
 * A preset's image slots take the first `count` image rows in gallery order
 * (`imageOrder` 0…count-1, pinned by templateImageSlots.test.js).
 *
 * @package
 */

/** @type {string} */
export const DEFAULT_TEMPLATE_SLUG = 'split-stack';

/**
 * Image slots per preset slug; also each definition's `imageSlotCount`.
 *
 * @type {Readonly<Record<string, number>>}
 */
export const TEMPLATE_IMAGE_SLOT_COUNTS = Object.freeze({
	'split-stack': 3,
	'asymmetric-trio': 3,
	'offset-duo': 3,
	'minimal-feature': 3,
	'editorial-hero': 4,
	'magazine-spread': 3,
	'lookbook-ladder': 5,
	'corner-collage': 5,
	'portfolio-statement': 4,
	'editorial-cluster': 6,
});

/**
 * The preset a Template renders: a known slug as saved, else Split Stack
 * (`settingsToConfig` and the editor's Lightbox preview both ask here).
 *
 * @param {unknown} templateLayout The saved `template.templateLayout`.
 * @return {string} A known preset slug.
 */
export function resolveTemplateSlug(templateLayout) {
	const slug = String(templateLayout || '').trim();
	return Object.prototype.hasOwnProperty.call(
		TEMPLATE_IMAGE_SLOT_COUNTS,
		slug
	)
		? slug
		: DEFAULT_TEMPLATE_SLUG;
}

/**
 * Whether a row fills an image slot (content blocks and shortcodes do not).
 *
 * @param {unknown} row Gallery row.
 * @return {boolean} True for an image or video row.
 */
export function isTemplateImageRow(row) {
	if (!row || typeof row !== 'object') {
		return false;
	}
	const kind = String(row.itemKind || '').trim();
	if (kind === 'content_block' || kind === 'shortcode') {
		return false;
	}
	return !row.embeddedId && !row.shortcodeRaw;
}

/**
 * The rows without the photos the preset has no slot for, in gallery order.
 *
 * @param {unknown[]} items Gallery rows.
 * @param {string}    slug  A known preset slug (`resolveTemplateSlug`).
 * @return {unknown[]} Every row except the image rows past the preset's slots.
 */
export function withoutTemplateOverflow(items, slug) {
	if (!Array.isArray(items)) {
		return [];
	}
	const slotCount = TEMPLATE_IMAGE_SLOT_COUNTS[slug] ?? 0;
	const shown = [];
	let placedImages = 0;
	for (const row of items) {
		if (!isTemplateImageRow(row)) {
			shown.push(row);
			continue;
		}
		if (placedImages < slotCount) {
			shown.push(row);
			placedImages += 1;
		}
	}
	return shown;
}

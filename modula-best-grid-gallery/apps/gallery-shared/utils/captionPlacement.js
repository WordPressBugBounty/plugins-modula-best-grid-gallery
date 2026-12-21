/**
 * Caption/title placement relative to the image tile.
 *
 * @package
 */

import { resolveCompactCaptionMinSize } from './compactCaptionTile';

/**
 * Gallery types that manage captions in their own layout (not below-image placement).
 * Bento: a tile is a fixed number of square cells, so a caption below the
 * image would either break the closed grid or shrink the photo.
 */
export const GALLERY_TYPES_WITHOUT_BELOW_IMAGE_CAPTIONS = [
	'story',
	'bnb',
	'parallax-masonry',
	'bento',
];

/**
 * Layouts where the small-tile caption popover must stay off so hover-builder
 * overlays (and layout-owned motion) are not replaced by a floating panel.
 */
export const GALLERY_TYPES_WITHOUT_COMPACT_CAPTION_POPOVER = [
	'story',
	'bnb',
	'slider',
	'parallax-masonry',
];

/**
 * @param {string|null|undefined} galleryType
 * @return {boolean}
 */
export function galleryTypeSupportsBelowImageCaptions(galleryType) {
	const type = typeof galleryType === 'string' ? galleryType.trim() : '';
	if (type === '') {
		return true;
	}
	return !GALLERY_TYPES_WITHOUT_BELOW_IMAGE_CAPTIONS.includes(type);
}

/**
 * @param {string|null|undefined} galleryType
 * @return {boolean}
 */
export function galleryTypeSupportsCompactCaptionPopover(galleryType) {
	const type = typeof galleryType === 'string' ? galleryType.trim() : '';
	if (type === '') {
		return true;
	}
	return !GALLERY_TYPES_WITHOUT_COMPACT_CAPTION_POPOVER.includes(type);
}

/**
 * @param {Object|null|undefined} source Config, grouped settings, or captions fragment.
 * @return {string}
 */
export function resolveGalleryTypeFromSource(source) {
	if (!source || typeof source !== 'object') {
		return '';
	}
	if (typeof source.type === 'string' && source.type.trim() !== '') {
		return source.type.trim();
	}
	if (
		typeof source.general?.type === 'string' &&
		source.general.type.trim() !== ''
	) {
		return source.general.type.trim();
	}
	return '';
}

/**
 * @param {Object|null|undefined} source        Config, grouped settings, or captions fragment.
 * @param {string|null|undefined} [galleryType] Optional gallery type when `source` lacks it.
 * @return {boolean} Default on when unset (and the layout supports it).
 */
export function isCompactCaptionPopoverEnabled(source, galleryType = null) {
	if (!source || typeof source !== 'object') {
		return true;
	}
	const type =
		galleryType !== null && galleryType !== undefined
			? String(galleryType).trim()
			: resolveGalleryTypeFromSource(source);
	if (!galleryTypeSupportsCompactCaptionPopover(type)) {
		return false;
	}
	const raw =
		source.compactCaptionPopover !== undefined
			? source.compactCaptionPopover
			: source.captions?.compactCaptionPopover;
	if (raw === false || raw === 0 || raw === '0') {
		return false;
	}
	return true;
}

/**
 * Shortest-side threshold (px) for compact caption popover. Default 240.
 *
 * @param {Object|null|undefined} source Config, grouped settings, or captions fragment.
 * @return {number}
 */
export function resolveCompactCaptionMinSizeFromSource(source) {
	const raw =
		source?.compactCaptionMinSize ??
		source?.captions?.compactCaptionMinSize;
	return resolveCompactCaptionMinSize(raw);
}

/**
 * @param {Object|null|undefined} source        Config or grouped settings fragment.
 * @param {string|null|undefined} [galleryType] Optional gallery type when `source` lacks it.
 * @return {boolean}
 */
export function isCaptionBelowImage(source, galleryType = null) {
	if (!source || typeof source !== 'object') {
		return false;
	}
	const type =
		galleryType !== null && galleryType !== undefined
			? String(galleryType).trim()
			: resolveGalleryTypeFromSource(source);
	if (!galleryTypeSupportsBelowImageCaptions(type)) {
		return false;
	}
	const placement =
		typeof source.contentPlacement === 'string'
			? source.contentPlacement.trim()
			: typeof source.captions?.contentPlacement === 'string'
				? source.captions.contentPlacement.trim()
				: 'inside-image';
	return placement === 'below-image';
}

/**
 * @param {Object|null|undefined} source Config or grouped settings fragment.
 * @return {'left'|'center'|'right'}
 */
export function resolveBelowImageAlignment(source) {
	const raw =
		typeof source?.belowImageAlignment === 'string'
			? source.belowImageAlignment.trim()
			: typeof source?.captions?.belowImageAlignment === 'string'
				? source.captions.belowImageAlignment.trim()
				: 'left';
	if (raw === 'center' || raw === 'right') {
		return raw;
	}
	return 'left';
}

/**
 * Stable layout remount key when caption placement toggles (masonry / grid measure).
 *
 * @param {Object|null|undefined} config
 * @return {'below-image'|'inside-image'}
 */
export function captionPlacementLayoutKey(config) {
	return isCaptionBelowImage(config) ? 'below-image' : 'inside-image';
}

/**
 * @param {Object|null|undefined} source Config or grouped settings fragment.
 * @return {number}
 */
export function resolveBelowImageSpacing(source) {
	const raw =
		source?.belowImageSpacing ?? source?.captions?.belowImageSpacing ?? 8;
	const n = parseInt(raw, 10);
	if (!Number.isFinite(n)) {
		return 8;
	}
	return Math.min(48, Math.max(0, n));
}

/**
 * @param {Object|null|undefined} source Config or grouped settings fragment.
 * @return {number}
 */
export function resolveBelowImagePadding(source) {
	const raw =
		source?.belowImagePadding ?? source?.captions?.belowImagePadding ?? 0;
	const n = parseInt(raw, 10);
	if (!Number.isFinite(n)) {
		return 0;
	}
	return Math.min(48, Math.max(0, n));
}

/**
 * Captions → Background: the colour that fills the under-image card. The PHP
 * sanitizer stores hex, rgb() or rgba() only; unsaved editor state is not
 * sanitized yet, so a value that could leave its CSS declaration is refused.
 *
 * @param {Object|null|undefined} source Config or grouped settings fragment.
 * @return {string} The colour, or '' for transparent.
 */
export function resolveBelowImageBackgroundColor(source) {
	const raw =
		source?.belowImageBackgroundColor ??
		source?.captions?.belowImageBackgroundColor;
	const color = typeof raw === 'string' ? raw.trim() : '';
	if (color === '' || /[;{}<>]/.test(color)) {
		return '';
	}
	return color;
}

/**
 * Red, green and blue (0–255) of a hex, rgb() or rgba() colour; alpha is
 * ignored.
 *
 * @param {string} color CSS colour.
 * @return {number[]|null} `[r, g, b]`, or null when the colour can't be read.
 */
function parseRgbChannels(color) {
	const value = color.trim().toLowerCase();
	const hex = value.match(/^#([0-9a-f]{3,8})$/);
	if (hex) {
		const digits =
			hex[1].length <= 4
				? hex[1].replace(/./g, (digit) => digit + digit)
				: hex[1];
		if (digits.length !== 6 && digits.length !== 8) {
			return null;
		}
		return [0, 2, 4].map((at) => parseInt(digits.slice(at, at + 2), 16));
	}
	const functional = value.match(
		/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,[^)]*)?\)$/
	);
	if (functional) {
		return functional.slice(1, 4).map((channel) => Math.min(255, +channel));
	}
	return null;
}

/**
 * WCAG relative luminance.
 *
 * @param {number[]} rgb `[r, g, b]`, 0–255.
 * @return {number} 0 (black) to 1 (white).
 */
function relativeLuminance(rgb) {
	const [r, g, b] = rgb.map((channel) => {
		const c = channel / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * @param {number} a Relative luminance.
 * @param {number} b Relative luminance.
 * @return {number} WCAG contrast ratio.
 */
function contrastRatio(a, b) {
	return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/**
 * Overlay defaults (#fff) are for text on top of images, not below the tile.
 *
 * @param {string} [color]
 * @return {boolean}
 */
export function isOverlayDefaultCaptionColor(color) {
	const normalized =
		typeof color === 'string' ? color.trim().toLowerCase() : '';
	return (
		!normalized ||
		normalized === '#ffffff' ||
		normalized === '#fff' ||
		normalized === 'white'
	);
}

/**
 * @param {string} [configuredColor]
 * @param {string} [fallback]
 * @return {string}
 */
export function resolveBelowImageTextColor(
	configuredColor,
	fallback = '#1e1e1e'
) {
	if (isOverlayDefaultCaptionColor(configuredColor)) {
		return fallback;
	}
	return String(configuredColor).trim();
}

/**
 * Settings-editor preview: while the colors are still the overlay defaults,
 * text outside the image reads the canvas stage's ink. The stage is dark in
 * both appearances, so the panel's ink would vanish on it in the light one
 * (ticket 104). Outside the stage it falls back to the visitor's defaults.
 *
 * @param {string}            [configuredColor]
 * @param {'title'|'caption'} kind
 * @return {string} The picked color, or the stage's ink as a CSS `var()`.
 */
export function resolveBelowImagePreviewTextColor(configuredColor, kind) {
	if (!isOverlayDefaultCaptionColor(configuredColor)) {
		return String(configuredColor).trim();
	}
	return kind === 'title'
		? 'var(--modula-takeover-stage-ink, #1e1e1e)'
		: 'var(--modula-takeover-stage-ink-muted, #50575e)';
}

/**
 * Text under the image on a Captions → Background fill. A picked colour is
 * kept; the overlay default (white) becomes white or the dark ink, whichever
 * contrasts more with the fill. The fill covers the page and the preview
 * stage alike, so the preview uses this too. A semi-transparent fill is
 * judged by its colour; how much of the page shows through is not known.
 *
 * @param {string} [configuredColor] Title or caption colour setting.
 * @param {string} fillColor         The fill (resolveBelowImageBackgroundColor).
 * @param {string} darkInk           The dark ink for this text (title or caption).
 * @return {string} CSS colour.
 */
export function resolveBelowImageTextColorOnFill(
	configuredColor,
	fillColor,
	darkInk
) {
	if (!isOverlayDefaultCaptionColor(configuredColor)) {
		return String(configuredColor).trim();
	}
	const fill = parseRgbChannels(fillColor);
	const ink = parseRgbChannels(darkInk);
	if (!fill || !ink) {
		return darkInk;
	}
	const fillLuminance = relativeLuminance(fill);
	const whiteContrast = contrastRatio(fillLuminance, 1);
	const inkContrast = contrastRatio(fillLuminance, relativeLuminance(ink));
	return whiteContrast > inkContrast ? '#ffffff' : darkInk;
}

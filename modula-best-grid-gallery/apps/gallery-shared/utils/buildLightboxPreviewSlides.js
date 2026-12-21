/**
 * Build Lightbox slide payloads for the settings-editor lightbox preview.
 *
 * @package
 */

import { isLightboxToggleOn } from './lightboxSettingsToLightboxOpts';
import { sanitizeCaptionHtml } from './sanitizeCaptionHtml';

/**
 * @param {string} text
 * @return {string}
 */
function escapeHtml(text) {
	return String(text)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

/**
 * The title is plain text; the description is caption HTML, as on grid tiles
 * and the classic lightbox's `data-caption`.
 *
 * @param {{ title?: string, description?: string }} row
 * @param {Object}                                   lightboxSettings
 * @return {string}
 */
export function buildLightboxPreviewCaption(row, lightboxSettings) {
	const showTitle = isLightboxToggleOn(lightboxSettings?.showTitle);
	const showCaption = isLightboxToggleOn(lightboxSettings?.showCaption);
	const title = typeof row.title === 'string' ? row.title.trim() : '';
	const description =
		typeof row.description === 'string' ? row.description.trim() : '';

	const parts = [];
	if (showTitle && title) {
		parts.push(
			`<span class="modula-caption-title">${escapeHtml(title)}</span>`
		);
	}
	if (showCaption && description) {
		parts.push(
			`<span class="modula-caption-description">${sanitizeCaptionHtml(description)}</span>`
		);
	}
	return parts.join('<br>');
}

/**
 * The preview's slides. Each carries its gallery row as `itemFields`, data for
 * the gallery's modules: Pro's EXIF module adds its line from them
 * (`Carousel.formatCaption`, paid-code-to-pro 34), as the visitor gets it from
 * Pro's `captionExtraHtml`.
 *
 * @param {import('./collectGalleryImageRowsForLightboxPreview').LightboxPreviewImageRow[]} rows
 * @param {Object}                                                                          settings Grouped gallery settings.
 * @return {Array<{ src: string, itemFields: Object, opts: { caption?: string, alt?: string, thumb?: string } }>} One slide per row.
 */
export function buildLightboxPreviewSlides(rows, settings) {
	const lightbox = settings?.lightbox || {};
	return rows.map((row) => ({
		src: row.src,
		title: typeof row.title === 'string' ? row.title : '',
		itemFields: row.itemFields,
		opts: {
			caption: buildLightboxPreviewCaption(row, lightbox),
			alt: row.alt,
			thumb: row.thumb || row.src,
		},
	}));
}

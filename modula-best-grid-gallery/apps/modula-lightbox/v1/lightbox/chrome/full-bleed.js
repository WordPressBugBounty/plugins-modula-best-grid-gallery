/**
 * Full-bleed lightbox chrome shell.
 *
 * Modified and maintained by Modula (WPChill).
 */

import {
	chromeRegion,
	chromeToolbarParentEl,
	counterPage,
	counterTotal,
	forwardToolClicks,
	syncPageCounter,
	thumbsRegion,
} from './sync.js';
import { classes } from '../../compat/legacyDom.js';

/**
 * The stage fills the open. Tools sit over the picture at the top right. The
 * caption sits at the bottom left, the counter and the thumbnails at the
 * bottom right. There is no kind badge.
 *
 * @param {Object} details Which tools, counter, and thumbnails are on.
 * @return {string} Markup for the tools slot, when the tools are on.
 */
function fullBleedTools(details) {
	if (!details.showTools) {
		return '';
	}
	return '<div class="modula-lightbox-chrome-tools" data-modula-chrome-toolbar></div>';
}

/**
 * The picture's stage, edge to edge, with the tools over it when they are on.
 *
 * @param {Object} details Which tools are on.
 * @return {string} Markup for the stage.
 */
function fullBleedStage(details) {
	return (
		'<div class="modula-lightbox-chrome-stage">' +
		`<div class="${classes('lightboxCarousel')}"></div>` +
		fullBleedTools(details) +
		'</div>'
	);
}

/**
 * The counter along the bottom: the current page large with two digits, then
 * "/total" small. It is the chrome's own element, filled on every slide
 * change; the library's counter would write an unpadded page.
 *
 * @param {Object} details Item count.
 * @return {string} Markup for the counter.
 */
function fullBleedCounter(details) {
	return (
		'<p class="modula-lightbox-chrome-counter" data-modula-chrome-counter>' +
		counterPage() +
		'<span class="modula-lightbox-chrome-pages">/' +
		`<span data-modula-chrome-pages>${counterTotal(details)}</span>` +
		'</span>' +
		'</p>'
	);
}

/**
 * Counter and thumbnails along the bottom. Either region is left out when that
 * toggle is off, and the strip is left out of a one-item open, where the
 * lightbox shows none. An open with neither has no bottom bar.
 *
 * @param {Object} details `showCounter`, `showThumbs` and the item count.
 * @return {string} Markup for the bottom, or an empty string.
 */
function fullBleedBottom(details) {
	const counter = details.showCounter ? fullBleedCounter(details) : '';
	const thumbs = thumbsRegion(details);
	if (counter === '' && thumbs === '') {
		return '';
	}
	return (
		'<div class="modula-lightbox-chrome-bottom">' +
		counter +
		thumbs +
		'</div>'
	);
}

/**
 * One row along the bottom of the picture: the caption, then the counter and
 * the thumbnails. The caption host is empty: the lightbox writes the slide's
 * caption HTML into it.
 *
 * @param {Object} details Which bottom regions are on.
 * @return {string} Markup for the overlay.
 */
function fullBleedOverlay(details) {
	return (
		'<div class="modula-lightbox-chrome-overlay">' +
		`<div class="${classes('caption')} modula-lightbox-chrome-caption" data-modula-chrome-caption></div>` +
		fullBleedBottom(details) +
		'</div>'
	);
}

/**
 * @param {Object} details Which tools, counter, and thumbnails are on.
 * @return {Object} Shell markup and the regions the lightbox fills.
 */
export function createFullBleedLightboxChrome(details) {
	const mainTpl =
		`<dialog class="${classes('dialog')}">\n` +
		`  <div class="${classes('container')} modula-lightbox-chrome modula-lightbox-chrome-full-bleed" tabindex="0" aria-label="{{MODAL}}" data-modula-lightbox-chrome="full-bleed">\n` +
		`    <div class="${classes('backdrop')}"></div>\n` +
		`    ${fullBleedStage(details)}\n` +
		`    ${fullBleedOverlay(details)}\n` +
		'  </div>\n' +
		'</dialog>';

	return {
		mainTpl,
		mainClass: 'modula-lightbox-chrome modula-lightbox-chrome-full-bleed',
		toolbarParentEl: chromeToolbarParentEl,
		thumbsParentEl: chromeRegion('[data-modula-chrome-thumbs]'),
		captionEl: chromeRegion('[data-modula-chrome-caption]'),
		// Only image slides are zoomable, so this crops photos to fill the
		// viewport while video and HTML slides stay contained. Cover is also
		// the zoom-out floor; zooming in still works.
		imagePanzoom: { minScale: 'cover' },
		onSlide: (carousel) => {
			forwardToolClicks(carousel);
			syncPageCounter(carousel);
		},
	};
}

/**
 * Framed lightbox chrome shell.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { chromeTexts } from './texts.js';
import {
	chromeRegion,
	chromeToolbarParentEl,
	forwardToolClicks,
	framedBottom,
	slideStage,
	syncFramedBottom,
	syncPictureOffsets,
	syncSlideBadge,
	syncTopBar,
	topBar,
} from './sync.js';
import { classes } from '../../compat/legacyDom.js';

/**
 * @param {Object} details Gallery name, count, texts, and which regions are on.
 * @return {Object} Shell markup and the regions the lightbox fills.
 */
export function createFramedLightboxChrome(details) {
	const texts = chromeTexts(details.l10n);
	const mainTpl =
		`<dialog class="${classes('dialog')}">\n` +
		`  <div class="${classes('container')} modula-lightbox-chrome modula-lightbox-chrome-framed" tabindex="0" aria-label="{{MODAL}}" data-modula-lightbox-chrome="framed">\n` +
		`    <div class="${classes('backdrop')}"></div>\n` +
		`    ${topBar(details, texts)}\n` +
		`    ${slideStage()}\n` +
		`    ${framedBottom(details)}\n` +
		'  </div>\n' +
		'</dialog>';

	return {
		mainTpl,
		mainClass: 'modula-lightbox-chrome modula-lightbox-chrome-framed',
		toolbarParentEl: chromeToolbarParentEl,
		thumbsParentEl: chromeRegion('[data-modula-chrome-thumbs]'),
		captionEl: chromeRegion('[data-modula-chrome-caption]'),
		onSlide: (carousel) => {
			forwardToolClicks(carousel);
			syncSlideBadge(carousel, texts);
			syncPictureOffsets(carousel);
			syncTopBar(carousel, texts);
			syncFramedBottom(carousel);
		},
	};
}

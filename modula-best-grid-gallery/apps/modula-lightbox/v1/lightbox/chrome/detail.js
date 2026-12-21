/**
 * Detail lightbox chrome shell.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { chromeTexts, escapeHtml } from './texts.js';
import {
	chromeContainerFromCarousel,
	chromeRegion,
	chromeToolbarParentEl,
	forwardToolClicks,
	slideHasCaption,
	slideStage,
	syncPictureOffsets,
	syncSlideBadge,
	syncTopBar,
	thumbsRegion,
	topBar,
} from './sync.js';
import { classes } from '../../compat/legacyDom.js';

/**
 * Plain title on a slide. Not read out of the caption HTML.
 *
 * @param {Object|undefined} slide Slide the carousel has.
 * @return {string} Trimmed title, or empty when the slide has none.
 */
function slideTitle(slide) {
	const title = slide?.title ?? slide?.opts?.title;
	if (typeof title !== 'string') {
		return '';
	}
	return title.trim();
}

/**
 * Thumbnail the slide already carries.
 *
 * @param {Object|undefined} slide Slide the carousel has.
 * @return {string} Thumbnail URL, or empty when the slide has none.
 */
function slideThumbSrc(slide) {
	const candidates = [slide?.thumbSrc, slide?.thumb, slide?.opts?.thumb];
	for (const candidate of candidates) {
		if (typeof candidate === 'string' && candidate.trim() !== '') {
			return candidate.trim();
		}
	}
	return '';
}

/**
 * The slide the next arrow would open. Absent when that arrow has nowhere
 * to go: one item, or the last slide when loop is off. Loop wraps to the first.
 *
 * @param {Object} carousel Carousel instance.
 * @return {Object|null} The next slide, or null when there is no next item.
 */
function nextSlideForChrome(carousel) {
	const slides = carousel?.getSlides?.();
	if (!Array.isArray(slides) || slides.length < 2) {
		return null;
	}
	const nextArrowHasNowhereToGo =
		typeof carousel.canGoNext === 'function' &&
		carousel.canGoNext() !== true;
	if (nextArrowHasNowhereToGo) {
		return null;
	}
	const index = carousel.getPageIndex?.();
	const current = Number.isInteger(index) && index >= 0 ? index : 0;
	const nextIndex = current + 1 < slides.length ? current + 1 : 0;
	return slides[nextIndex] || null;
}

/** Arrow at the end of the next-item card. */
const NEXT_ITEM_ARROW =
	'<svg class="modula-lightbox-chrome-next-arrow" aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

/**
 * The next-item card's content: the next slide's thumbnail, the UP NEXT
 * label, its title when the title toggle is on, and an arrow.
 *
 * @param {Object}                 next      The slide the next arrow would open.
 * @param {boolean}                showTitle Whether the title toggle is on.
 * @param {Record<string, string>} texts     Chrome texts.
 * @return {string} Markup for the card.
 */
function nextItemCard(next, showTitle, texts) {
	const thumb = slideThumbSrc(next);
	const title = showTitle ? slideTitle(next) : '';
	const parts = [];
	if (thumb !== '') {
		parts.push(
			`<img class="modula-lightbox-chrome-next-thumb" alt="" src="${escapeHtml(thumb)}">`
		);
	}
	parts.push(
		'<span class="modula-lightbox-chrome-next-text">',
		`<span class="modula-lightbox-chrome-next-label" data-modula-chrome-next-label>${escapeHtml(texts.CHROME_UP_NEXT)}</span>`
	);
	if (title !== '') {
		parts.push(
			`<span class="modula-lightbox-chrome-next-title" data-modula-chrome-next-title>${escapeHtml(title)}</span>`
		);
	}
	parts.push('</span>', NEXT_ITEM_ARROW);
	return parts.join('');
}

/**
 * Fill the next-item card from the slide the next arrow would open, and
 * hide it when that arrow has nowhere to go. A click on the card goes to the
 * next slide.
 *
 * @param {Object}                 carousel  Carousel instance.
 * @param {boolean}                showTitle Whether the title toggle is on.
 * @param {Record<string, string>} texts     Chrome texts.
 */
function syncDetailNextItem(carousel, showTitle, texts) {
	const container = chromeContainerFromCarousel(carousel);
	const card = container?.querySelector('[data-modula-chrome-next]');
	if (!card) {
		return;
	}
	const next = nextSlideForChrome(carousel);
	if (!next) {
		card.innerHTML = '';
		card.setAttribute('hidden', '');
		return;
	}
	card.innerHTML = nextItemCard(next, showTitle, texts);
	// A property, not a listener: this runs on ready, change and settle,
	// and each run replaces the handler instead of stacking another.
	card.onclick = () => carousel.next?.();
	card.removeAttribute('hidden');
}

/**
 * The column holds the caption and the next-item card. With neither, it is
 * hidden, so the picture takes its width. Run after `syncDetailNextItem`.
 *
 * @param {Object} carousel Carousel instance.
 */
function syncDetailColumn(carousel) {
	const container = chromeContainerFromCarousel(carousel);
	const column = container?.querySelector('[data-modula-chrome-column]');
	if (!column) {
		return;
	}
	const card = column.querySelector('[data-modula-chrome-next]');
	const hasNextItem = card !== null && !card.hasAttribute('hidden');
	column.toggleAttribute(
		'hidden',
		!hasNextItem && !slideHasCaption(container)
	);
}

/**
 * The picture's stage with the thumbnails pill under it, so the pill centres
 * on the picture and not on the whole body.
 *
 * @param {Object} details `showThumbs` and the item count.
 * @return {string} Markup for the picture side of the body.
 */
function detailPicture(details) {
	return (
		'<div class="modula-lightbox-chrome-picture">' +
		slideStage() +
		thumbsRegion(details) +
		'</div>'
	);
}

/**
 * The framed top bar over a body: the picture, with the thumbnails under it,
 * on one side and the lightbox caption in a column on the other. The caption
 * host is empty: the lightbox writes the slide's caption HTML into it. The
 * column also holds the next-item card.
 *
 * @param {Object} details Gallery name, count, texts, title toggle, which regions are on, and whether the open is compact.
 * @return {Object} Shell markup and the regions the lightbox fills.
 */
export function createDetailLightboxChrome(details) {
	const stack = details.compact === true ? 'under' : 'beside';
	const showTitle = details.showTitle === true;
	const texts = chromeTexts(details.l10n);
	const mainTpl =
		`<dialog class="${classes('dialog')}">\n` +
		`  <div class="${classes('container')} modula-lightbox-chrome modula-lightbox-chrome-detail" tabindex="0" aria-label="{{MODAL}}" data-modula-lightbox-chrome="detail">\n` +
		`    <div class="${classes('backdrop')}"></div>\n` +
		`    ${topBar(details, texts)}\n` +
		`    <div class="modula-lightbox-chrome-body" data-modula-chrome-stack="${stack}">\n` +
		`      ${detailPicture(details)}\n` +
		'      <div class="modula-lightbox-chrome-column" data-modula-chrome-column>\n' +
		`        <div class="${classes('caption')} modula-lightbox-chrome-caption" data-modula-chrome-caption></div>\n` +
		'        <button type="button" class="modula-lightbox-chrome-next" data-modula-chrome-next hidden></button>\n' +
		'      </div>\n' +
		'    </div>\n' +
		'  </div>\n' +
		'</dialog>';

	return {
		mainTpl,
		mainClass: 'modula-lightbox-chrome modula-lightbox-chrome-detail',
		captionEl: chromeRegion('[data-modula-chrome-caption]'),
		toolbarParentEl: chromeToolbarParentEl,
		thumbsParentEl: chromeRegion('[data-modula-chrome-thumbs]'),
		onSlide: (carousel) => {
			forwardToolClicks(carousel);
			syncSlideBadge(carousel, texts);
			syncPictureOffsets(carousel);
			syncTopBar(carousel, texts);
			syncDetailNextItem(carousel, showTitle, texts);
			syncDetailColumn(carousel);
		},
	};
}

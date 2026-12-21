/**
 * Shared chrome mount points, counters, badges and picture offsets.
 *
 * Modified and maintained by Modula (WPChill).
 */

import {
	countInWords,
	escapeHtml,
	paddedPage,
	slideKind,
	slidesCountLabel,
} from './texts.js';
import { classes, selectorFor } from '../../compat/legacyDom.js';

/**
 * The lightbox container that holds this carousel.
 *
 * @param {Object} carousel Carousel instance.
 * @return {HTMLElement|null} The container, when the carousel is mounted.
 */
export function chromeContainerFromCarousel(carousel) {
	const carouselEl = carousel?.getContainer?.();
	if (!carouselEl || typeof carouselEl.closest !== 'function') {
		return null;
	}
	return carouselEl.closest(selectorFor('container'));
}

/**
 * Where the toolbar plugin mounts the tools for this chrome.
 *
 * @param {Object} carousel Carousel instance.
 * @return {HTMLElement|null} The tools slot, when the shell has one.
 */
export function chromeToolbarParentEl(carousel) {
	const container = chromeContainerFromCarousel(carousel);
	if (!container) {
		return null;
	}
	return container.querySelector('[data-modula-chrome-toolbar]');
}

/** Tools slots that already hand their clicks to the carousel. */
const forwardingToolSlots = new WeakSet();

/**
 * The fullscreen, slideshow and zoom buttons act on the carousel's `click`
 * event, which the carousel emits only for clicks inside its own element. A
 * chrome mounts the tools outside it, so the slot hands its clicks over. Once
 * per slot: this runs on every slide event.
 *
 * @param {Object} carousel Carousel instance.
 */
export function forwardToolClicks(carousel) {
	const slot = chromeToolbarParentEl(carousel);
	if (
		!slot ||
		forwardingToolSlots.has(slot) ||
		typeof carousel.emit !== 'function'
	) {
		return;
	}
	forwardingToolSlots.add(slot);
	slot.addEventListener('click', (event) => carousel.emit('click', event));
}

/**
 * A region of the shell, found from the carousel once it is mounted.
 *
 * @param {string} selector Region selector.
 * @return {Function} Resolver the lightbox calls with the carousel.
 */
export function chromeRegion(selector) {
	return (carousel) => {
		const container = chromeContainerFromCarousel(carousel);
		if (!container) {
			return null;
		}
		return container.querySelector(selector);
	};
}

/**
 * The lightbox shows no thumbnails strip for a one-item open, so a shell
 * leaves its strip region out there too.
 *
 * @param {Object} details `showThumbs` and the item count.
 * @return {boolean} True when the shell has a thumbnails region.
 */
export function showsThumbsRegion(details) {
	return details.showThumbs === true && details.itemCount !== 1;
}

/**
 * The host the thumbnails plugin mounts the strip in, when the shell has one.
 *
 * @param {Object} details `showThumbs` and the item count.
 * @return {string} Markup for the thumbnails host, or an empty string.
 */
export function thumbsRegion(details) {
	if (!showsThumbsRegion(details)) {
		return '';
	}
	return '<div class="modula-lightbox-chrome-thumbs" data-modula-chrome-thumbs></div>';
}

/**
 * Caption and thumbnails sit along the bottom, under the stage. The caption
 * host is empty: the lightbox writes the slide's caption HTML into it. A slide
 * with no caption and no strip leaves the row hidden (`syncFramedBottom`).
 * Without a strip the row starts hidden, until a slide brings a caption.
 *
 * @param {Object} details Region flags. `showThumbs` includes the strip.
 * @return {string} Markup for the bottom of the shell.
 */
export function framedBottom(details) {
	const thumbs = thumbsRegion(details);
	const hidden = thumbs === '' ? ' hidden' : '';
	return (
		`<div class="modula-lightbox-chrome-bottom" data-modula-chrome-bottom${hidden}>` +
		`<div class="${classes('caption')} modula-lightbox-chrome-caption" data-modula-chrome-caption></div>` +
		thumbs +
		'</div>'
	);
}

/**
 * Whether the lightbox wrote a caption for the slide on show. The library
 * writes it before it emits `ready`, `change` and `settle`. Empty matches the
 * stylesheet's `:empty`, which hides the caption itself.
 *
 * @param {HTMLElement} container The lightbox container.
 * @return {boolean} True when the caption host has content.
 */
export function slideHasCaption(container) {
	const caption = container.querySelector('[data-modula-chrome-caption]');
	return caption !== null && caption.hasChildNodes();
}

/**
 * The bottom row holds the caption and the strip. With neither, it is hidden,
 * so it reserves no space. The caption can come from the server for any
 * slide (Pro's caption extra), so only the written caption tells.
 *
 * @param {Object} carousel Carousel instance.
 */
export function syncFramedBottom(carousel) {
	const container = chromeContainerFromCarousel(carousel);
	const bottom = container?.querySelector('[data-modula-chrome-bottom]');
	if (!bottom) {
		return;
	}
	const hasThumbs =
		bottom.querySelector('[data-modula-chrome-thumbs]') !== null;
	bottom.toggleAttribute('hidden', !hasThumbs && !slideHasCaption(container));
}

/**
 * @param {unknown} itemCount Count the open passed.
 * @return {boolean} True for a count a visitor can read.
 */
export function isKnownItemCount(itemCount) {
	return (
		typeof itemCount === 'number' &&
		Number.isFinite(itemCount) &&
		itemCount >= 0
	);
}

/**
 * Gallery name in bold and the item count beside it. An empty name is left
 * out; the count stays. Until the lightbox is ready, the count is in items:
 * the slide kinds are known only then.
 *
 * @param {Object}                 details Gallery name and item count.
 * @param {Record<string, string>} texts   Chrome texts.
 * @return {string} Markup for the name and the count.
 */
export function topBarIdentity(details, texts) {
	const galleryName =
		typeof details.galleryName === 'string'
			? details.galleryName.trim()
			: '';
	const parts = [
		'<div class="modula-lightbox-chrome-identity" data-modula-chrome-region="identity">',
	];
	if (galleryName !== '') {
		parts.push(
			`<p class="modula-lightbox-chrome-name">${escapeHtml(galleryName)}</p>`
		);
	}
	if (isKnownItemCount(details.itemCount)) {
		const count = countInWords(texts, 'item', details.itemCount);
		parts.push(
			`<p class="modula-lightbox-chrome-count" data-modula-chrome-count="${details.itemCount}">${escapeHtml(count)}</p>`
		);
	}
	parts.push('</div>');
	return parts.join('');
}

/**
 * The current page of a chrome's counter, as the template shows it before
 * the first slide sync. `syncPageCounter` keeps it in step after that.
 *
 * @return {string} Markup for the page.
 */
export function counterPage() {
	return `<span class="modula-lightbox-chrome-page" data-modula-chrome-page>${paddedPage(1)}</span>`;
}

/**
 * The total of a chrome's counter, as the template shows it before the first
 * slide sync.
 *
 * @param {Object} details Item count.
 * @return {string} The total, or empty when the open did not say.
 */
export function counterTotal(details) {
	return isKnownItemCount(details.itemCount) ? String(details.itemCount) : '';
}

/**
 * The centred counter: the current page with two digits, a short line, and
 * the total. The chrome fills it on every slide change; the library's own
 * counter attributes are not used, so it never writes an unpadded page here.
 *
 * @param {Object} details Item count.
 * @return {string} Markup for the counter.
 */
export function topBarCounter(details) {
	return (
		'<p class="modula-lightbox-chrome-counter" data-modula-chrome-counter data-modula-chrome-region="counter">' +
		counterPage() +
		'<span class="modula-lightbox-chrome-counter-line" aria-hidden="true"></span>' +
		`<span class="modula-lightbox-chrome-pages" data-modula-chrome-pages>${counterTotal(details)}</span>` +
		'</p>'
	);
}

/**
 * Name and count, the counter when it is on, and the slot for the tools
 * already enabled, in that order.
 *
 * @param {Object}                 details Gallery name, item count, and which regions are on.
 * @param {Record<string, string>} texts   Chrome texts.
 * @return {string} Markup for the top bar.
 */
export function topBar(details, texts) {
	const parts = [
		'<div class="modula-lightbox-chrome-topbar">',
		topBarIdentity(details, texts),
	];
	if (details.showCounter) {
		parts.push(topBarCounter(details));
	}
	if (details.showTools) {
		parts.push(
			'<div class="modula-lightbox-chrome-tools" data-modula-chrome-toolbar data-modula-chrome-region="tools"></div>'
		);
	}
	parts.push('</div>');
	return parts.join('');
}

/**
 * Keep the chrome's counter on the slide on show: the current page with two
 * digits, and the total.
 *
 * @param {Object} carousel Carousel instance.
 */
export function syncPageCounter(carousel) {
	const container = chromeContainerFromCarousel(carousel);
	if (!container) {
		return;
	}
	const page = container.querySelector('[data-modula-chrome-page]');
	const pageIndex = carousel.getPageIndex?.();
	if (page && Number.isInteger(pageIndex) && pageIndex >= 0) {
		page.textContent = paddedPage(pageIndex + 1);
	}
	const pages = container.querySelector('[data-modula-chrome-pages]');
	const pageList = carousel.getPages?.();
	if (pages && Array.isArray(pageList)) {
		pages.textContent = String(pageList.length);
	}
}

/**
 * Keep the top bar's count and counter in step with the slide on show.
 *
 * @param {Object}                 carousel Carousel instance.
 * @param {Record<string, string>} texts    Chrome texts.
 */
export function syncTopBar(carousel, texts) {
	const container = chromeContainerFromCarousel(carousel);
	if (!container) {
		return;
	}
	const slides = carousel.getSlides?.();
	const count = container.querySelector('[data-modula-chrome-count]');
	if (count && Array.isArray(slides)) {
		count.textContent = slidesCountLabel(texts, slides);
	}
	syncPageCounter(carousel);
}

/** Badge text keys by slide kind. */
const BADGE_TEXT_KEYS = {
	photo: 'CHROME_BADGE_PHOTO',
	video: 'CHROME_BADGE_VIDEO',
};

/** Each shell's badge, kept once it leaves the shell for a slide. */
const chromeBadges = new WeakMap();

/**
 * The badge moves into a slide, and the library drops slides far from the
 * one on show, so it is kept here rather than looked up again.
 *
 * @param {HTMLElement|null|undefined} container The chrome's container.
 * @return {HTMLElement|null} The shell's badge, when it has one.
 */
export function chromeBadge(container) {
	if (!container) {
		return null;
	}
	if (!chromeBadges.has(container)) {
		const badge = container.querySelector('[data-modula-chrome-badge]');
		if (!badge) {
			return null;
		}
		chromeBadges.set(container, badge);
	}
	return chromeBadges.get(container);
}

/** Stage properties holding the picture's offset inside the frame. */
const PICTURE_X_PROPERTY = '--modula-lightbox-chrome-picture-x';
const PICTURE_Y_PROPERTY = '--modula-lightbox-chrome-picture-y';

/**
 * The library's box around a fitted image, or around a video. The stylesheet
 * puts the top shade on the same boxes. A content block has none.
 */
const PICTURE_BOX_SELECTOR = [
	selectorFor('panzoomWrapper'),
	selectorFor('html', { ancestor: '.has-html5video' }),
	selectorFor('html', { ancestor: '.has-youtube' }),
	selectorFor('html', { ancestor: '.has-vimeo' }),
].join(', ');

/** Observers that follow each stage and its picture, so a resize re-measures. */
const pictureObservers = new WeakMap();

/**
 * The slide on show and the box around its picture.
 *
 * @typedef {{slide: HTMLElement, box: HTMLElement}} ChromePicture
 */

/**
 * @param {Object} carousel Carousel instance.
 * @return {ChromePicture|null} The slide on show and its picture box, when it has one.
 */
export function selectedPicture(carousel) {
	const slide = carousel?.getPage?.()?.slides?.[0]?.el;
	if (!slide || typeof slide.querySelector !== 'function') {
		return null;
	}
	const box = slide.querySelector(PICTURE_BOX_SELECTOR);
	return box ? { slide, box } : null;
}

/**
 * The badge sits in the picture's own box, so it moves with the picture when
 * a visitor drags between slides. A slide with no picture box leaves it where
 * it is.
 *
 * @param {HTMLElement}        badge   The shell's badge.
 * @param {ChromePicture|null} picture The slide on show and its picture box.
 */
export function placeBadgeOnPicture(badge, picture) {
	if (picture && badge.parentElement !== picture.box) {
		picture.box.append(badge);
	}
}

/**
 * Show PHOTO or VIDEO for the slide on show. A content block or shortcode
 * keeps the badge hidden. The shell stays the one this open selected.
 *
 * @param {Object}                 carousel Carousel instance.
 * @param {Record<string, string>} texts    Chrome texts.
 */
export function syncSlideBadge(carousel, texts) {
	const badge = chromeBadge(chromeContainerFromCarousel(carousel));
	const label = badge?.querySelector('[data-modula-chrome-badge-label]');
	if (!label) {
		return;
	}
	const kind = slideKind(carousel?.getPage?.()?.slides?.[0]);
	if (kind === '') {
		label.textContent = '';
		badge.removeAttribute('data-modula-chrome-badge-kind');
		badge.setAttribute('hidden', '');
		return;
	}
	label.textContent = texts[BADGE_TEXT_KEYS[kind]];
	badge.setAttribute('data-modula-chrome-badge-kind', kind);
	badge.removeAttribute('hidden');
	placeBadgeOnPicture(badge, selectedPicture(carousel));
}

/**
 * Where the picture is laid out inside its slide, transforms left out. Both
 * the slide's move on `change` and the open's zoom out of the thumbnail are
 * transforms, and neither is followed by a resize to re-measure on. The
 * offsets add up the `offsetParent` chain to the slide. When that chain does
 * not reach the slide (no layout, or a parent in between that is not
 * positioned), the boxes on screen are compared instead.
 *
 * @param {ChromePicture} picture The slide on show and its picture box.
 * @return {{x: number, y: number}} The picture's offset from the slide's corner.
 */
export function pictureOffsetInSlide(picture) {
	let x = 0;
	let y = 0;
	let el = picture.box;
	while (el && el !== picture.slide) {
		x += el.offsetLeft;
		y += el.offsetTop;
		el = el.offsetParent;
	}
	if (el === picture.slide) {
		return { x, y };
	}
	const slideBox = picture.slide.getBoundingClientRect();
	const pictureBox = picture.box.getBoundingClientRect();
	return {
		x: pictureBox.left - slideBox.left,
		y: pictureBox.top - slideBox.top,
	};
}

/**
 * Write where the picture sits in its slide. The lightbox centres it, so one
 * horizontal and one vertical offset place the badge, the arrows and the top
 * shade on it. Without a picture they stay on the frame's edges. A settled
 * slide covers the stage, so the offset holds for the stage too.
 *
 * @param {HTMLElement}        stage   The chrome's stage.
 * @param {ChromePicture|null} picture The slide on show and its picture box.
 */
export function writePictureOffsets(stage, picture) {
	if (!picture) {
		stage.style.removeProperty(PICTURE_X_PROPERTY);
		stage.style.removeProperty(PICTURE_Y_PROPERTY);
		return;
	}
	const { x, y } = pictureOffsetInSlide(picture);
	const offset = (value) => `${Math.max(0, Math.round(value))}px`;
	stage.style.setProperty(PICTURE_X_PROPERTY, offset(x));
	stage.style.setProperty(PICTURE_Y_PROPERTY, offset(y));
}

/**
 * Re-measure when the stage or the picture changes size: a window resize, or
 * an image that finishes loading after the slide event. One observer per
 * stage; it follows the picture on show. It goes with the stage when the
 * lightbox closes and removes the shell.
 *
 * @param {HTMLElement}        stage   The chrome's stage.
 * @param {ChromePicture|null} picture The slide on show and its picture box.
 */
export function followPictureResizes(stage, picture) {
	// The stage's own window: the editor preview opens it inside an iframe.
	const Observer = stage.ownerDocument.defaultView?.ResizeObserver;
	if (typeof Observer !== 'function') {
		return;
	}
	let follower = pictureObservers.get(stage);
	if (!follower) {
		follower = { picture };
		follower.observer = new Observer(() =>
			writePictureOffsets(stage, follower.picture)
		);
		pictureObservers.set(stage, follower);
	}
	follower.picture = picture;
	follower.observer.disconnect();
	follower.observer.observe(stage);
	if (picture) {
		follower.observer.observe(picture.box);
	}
}

/**
 * Keep the badge, the arrows and the top shade on the picture of the slide on
 * show, so a letterboxed picture reads as the frame.
 *
 * @param {Object} carousel Carousel instance.
 */
export function syncPictureOffsets(carousel) {
	const container = chromeContainerFromCarousel(carousel);
	const stage = container?.querySelector('.modula-lightbox-chrome-stage');
	if (!stage) {
		return;
	}
	const picture = selectedPicture(carousel);
	writePictureOffsets(stage, picture);
	followPictureResizes(stage, picture);
}

/** Photo and video icons for the badge; CSS shows the one for the slide's kind. */
const BADGE_ICONS =
	'<svg class="modula-lightbox-chrome-badge-icon" data-modula-badge-icon="photo" aria-hidden="true" focusable="false" width="12" height="12" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/></svg>' +
	'<svg class="modula-lightbox-chrome-badge-icon" data-modula-badge-icon="video" aria-hidden="true" focusable="false" width="12" height="12" viewBox="0 0 24 24"><rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-4v12l-6-4"/></svg>';

/**
 * The picture sits in the stage. The badge is chrome around that stage;
 * the carousel still mounts the image, video, or HTML.
 *
 * @return {string} Markup for the stage and its badge.
 */
export function slideStage() {
	return (
		'<div class="modula-lightbox-chrome-stage">' +
		`<div class="${classes('lightboxCarousel')}"></div>` +
		'<p class="modula-lightbox-chrome-badge" data-modula-chrome-badge hidden>' +
		BADGE_ICONS +
		'<span data-modula-chrome-badge-label></span>' +
		'</p>' +
		'</div>'
	);
}

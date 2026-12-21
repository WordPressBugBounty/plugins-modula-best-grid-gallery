/**
 * Chrome texts and count labels for one lightbox open.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { en_EN as englishTexts } from '../l10n/en_EN.js';

const VIDEO_SLIDE_TYPES = new Set(['video', 'html5video', 'youtube', 'vimeo']);

/**
 * Escape text placed in the shell.
 *
 * @param {string} text Author or count text.
 * @return {string} Text safe to put in HTML.
 */
export function escapeHtml(text) {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

/** Keys of the chrome's own texts: the ones a translation may replace. */
const CHROME_TEXT_KEYS = Object.keys(englishTexts).filter((key) =>
	key.startsWith('CHROME_')
);

/**
 * The chrome's texts out of a map of lightbox texts, such as the lightbox
 * l10n the server translated. Other texts, and values that are not strings,
 * are left out. The texts are plain: the chrome escapes them where it writes
 * them.
 *
 * @param {unknown} l10n Lightbox texts by key.
 * @return {Record<string, string>} The chrome texts that map has.
 */
export function lightboxChromeTexts(l10n) {
	const texts = {};
	if (!l10n || typeof l10n !== 'object') {
		return texts;
	}
	for (const key of CHROME_TEXT_KEYS) {
		if (typeof l10n[key] === 'string') {
			texts[key] = l10n[key];
		}
	}
	return texts;
}

/**
 * The chrome texts for this open, over the English defaults.
 *
 * @param {Object|undefined} l10n Texts the open carries.
 * @return {Record<string, string>} Every chrome text, translated where the open has it.
 */
export function chromeTexts(l10n) {
	return {
		...englishTexts,
		...lightboxChromeTexts(l10n),
	};
}

/** Text keys of each count, for one and for several. Each text has `%d`. */
const COUNT_TEXT_KEYS = {
	item: { one: 'CHROME_ITEM', several: 'CHROME_ITEMS' },
	photo: { one: 'CHROME_PHOTO', several: 'CHROME_PHOTOS' },
	video: { one: 'CHROME_VIDEO', several: 'CHROME_VIDEOS' },
};

/**
 * A count in words, singular for one.
 *
 * @param {Record<string, string>} texts Chrome texts.
 * @param {'item'|'photo'|'video'} noun  What is counted.
 * @param {number}                 count The number.
 * @return {string} The count a visitor reads.
 */
export function countInWords(texts, noun, count) {
	const keys = COUNT_TEXT_KEYS[noun];
	const key = count === 1 ? keys.one : keys.several;
	return texts[key].replace('%d', () => String(count));
}

/**
 * A content block or a shortcode has no kind. An image is a photo and a
 * video is a video. Anything else has no kind either.
 *
 * @param {Object|undefined} slide A slide of the open.
 * @return {'photo'|'video'|''} The slide's kind.
 */
export function slideKind(slide) {
	const itemKind = slide?.modulaItemKind || slide?.opts?.modulaItemKind;
	if (itemKind === 'content_block' || itemKind === 'shortcode') {
		return '';
	}
	if (slide?.type === 'image') {
		return 'photo';
	}
	if (VIDEO_SLIDE_TYPES.has(slide?.type)) {
		return 'video';
	}
	return '';
}

/**
 * "N photos" when every slide is a photo, "N items · M videos" when any
 * slide is a video, otherwise "N items".
 *
 * @param {Record<string, string>} texts  Chrome texts.
 * @param {Object[]}               slides The open's slides.
 * @return {string} The count a visitor reads.
 */
export function slidesCountLabel(texts, slides) {
	const kinds = slides.map(slideKind);
	const videoCount = kinds.filter((kind) => kind === 'video').length;
	const items = countInWords(texts, 'item', kinds.length);
	if (videoCount > 0) {
		const videos = countInWords(texts, 'video', videoCount);
		// Functions, so a `$` in a translation is not a replacement pattern.
		const withItems = texts.CHROME_COUNT_WITH_VIDEOS.replace(
			'%1$s',
			() => items
		);
		return withItems.replace('%2$s', () => videos);
	}
	const everySlideIsPhoto =
		kinds.length > 0 && kinds.every((kind) => kind === 'photo');
	if (everySlideIsPhoto) {
		return countInWords(texts, 'photo', kinds.length);
	}
	return items;
}

/**
 * A page number with at least two digits: 3 reads "03".
 *
 * @param {number} page Page number, from one.
 * @return {string} The padded number.
 */
export function paddedPage(page) {
	return String(page).padStart(2, '0');
}

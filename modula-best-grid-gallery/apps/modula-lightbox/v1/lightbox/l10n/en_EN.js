/**
 * English texts of the Modula lightbox.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { en_EN as carouselTexts } from '../../carousel/l10n/en_EN.js';

const en_EN = {
	...carouselTexts,
	CLOSE: 'Close',
	NEXT: 'Next',
	PREV: 'Previous',
	MODAL: 'You can close this modal content with the ESC key',
	ELEMENT_NOT_FOUND: 'HTML Element Not Found',
	IFRAME_ERROR: 'Error Loading Page',
	NO_CAPTION: 'No Caption',
	TOGGLE_SIDEBAR: 'Toggle sidebar',
	/*
	 * Lightbox chrome texts. The server sends translations under the same keys
	 * (the PHP lightbox l10n map). They are plain text: the chrome escapes them
	 * where it writes them. The stylesheet sets the badge and the next-item
	 * label in capitals.
	 */
	CHROME_BADGE_PHOTO: 'Photo',
	CHROME_BADGE_VIDEO: 'Video',
	// `%d` is the number.
	CHROME_PHOTO: '%d photo',
	CHROME_PHOTOS: '%d photos',
	CHROME_ITEM: '%d item',
	CHROME_ITEMS: '%d items',
	CHROME_VIDEO: '%d video',
	CHROME_VIDEOS: '%d videos',
	// `%1$s` is the item count, `%2$s` the video count: "12 items · 4 videos".
	CHROME_COUNT_WITH_VIDEOS: '%1$s · %2$s',
	CHROME_UP_NEXT: 'Up next',
};

export { en_EN };

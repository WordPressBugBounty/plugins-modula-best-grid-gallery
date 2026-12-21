/**
 * A gallery's photos pane (content-folders ticket 12): what it asks of
 * GET modula/v2/listing/{id}/items and how it reads the answer. Pure; the
 * pane draws it (`ListingGalleryPane.jsx`). Its name differs from the
 * pane's by more than case, so each import finds its own file on a
 * case-insensitive disk.
 */
import { __, sprintf } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import {
	contrastingForegroundForBackground,
	solidContrastingForegroundForBackground,
} from 'gallery-shared/utils/contentBlockContrast';
import { formatItems } from './listingRowToFields';

/** Items one request asks for; the server allows at most 100. */
export const GALLERY_ITEMS_PER_PAGE = 60;

/**
 * @typedef {Object} GalleryPaneFolder Where the gallery is filed (`folder` of the answer).
 * @property {number}                         id        Gallery folder id.
 * @property {string}                         name      Its name.
 * @property {{ id: number, name: string }[]} ancestors Root first, without the folder.
 */

/**
 * @typedef {Object} GalleryPaneItem One tile.
 * @property {number}                              position     Its place in the gallery, from 0.
 * @property {'image'|'video'|'block'|'shortcode'} kind         What it is.
 * @property {string}                              name         Shown under the tile: a title, a file name, or the kind.
 * @property {string}                              thumbnailUrl '' for none; a content block's background image.
 * @property {boolean}                             [unavailable] A photo whose attachment gives no image (deleted, no file URL).
 * @property {string}                              [fill]       A content block's colour (CSS, sanitized by the server); '' for none.
 * @property {string}                              [text]       A content block's or a shortcode's plain text; '' for none.
 */

/**
 * @typedef {Object} GalleryPaneTileProps What admin-ui's `ThumbnailTile` draws.
 * @property {string}  name        Under the tile.
 * @property {string}  image       Thumbnail URL, '' for none.
 * @property {boolean} video       Play mark.
 * @property {string}  [fill]      Colour over the image, or alone.
 * @property {string}  [text]      Plain text on the tile.
 * @property {string}  [textColor] Its ink; '' for the page's.
 * @property {string}  [mark]      The name of the kind's mark, in the corner.
 * @property {string}  [notice]    A state written on a tile without an image ("Unavailable").
 */

/**
 * @typedef {Object} GalleryItemsPagination Of the items asked for.
 * @property {number} total   Items found.
 * @property {number} pages   Pages of them.
 * @property {number} page    This page, from 1.
 * @property {number} perPage Items a page.
 */

/**
 * @typedef {Object} GalleryPaneAnswer GET /listing/{id}/items.
 * @property {number}                 id                     Gallery id.
 * @property {string}                 title                  As the table shows it.
 * @property {string}                 status                 Post status.
 * @property {string}                 editUrl                The row's edit address.
 * @property {boolean}                isBeta                 New editor gallery.
 * @property {boolean}                classicEditorPreferred Opens in the classic editor without asking.
 * @property {Object}                 counts                 The row's item counts.
 * @property {GalleryPaneFolder|null} folder                 Null when unfiled.
 * @property {GalleryPaneItem[]}      items                  This page's items, in the gallery's order.
 * @property {GalleryItemsPagination} pagination             Of the items asked for.
 */

/**
 * @param {number}                            galleryId The gallery.
 * @param {{ page: number, search?: string }} args      The page, from 1, and the "Find a photo…" text.
 * @return {string} The items request path.
 */
export function galleryItemsPath(galleryId, { page, search = '' }) {
	const query = { page, per_page: GALLERY_ITEMS_PER_PAGE };
	const text = String(search).trim();
	if ('' !== text) {
		query.search = text;
	}
	return addQueryArgs(`/modula/v2/listing/${galleryId}/items`, query);
}

/**
 * @param {Partial<GalleryPaneAnswer>} lastPage The last page loaded.
 * @return {number|undefined} The next page, or undefined when that was the last.
 */
export function nextGalleryItemsPage(lastPage) {
	const { page = 0, pages = 0 } = lastPage?.pagination ?? {};
	return page < pages ? page + 1 : undefined;
}

/**
 * @param {Object} counts The gallery's item counts.
 * @return {string} The count beside the title, as the row's count line says it.
 */
export function galleryPaneCount(counts) {
	return formatItems(counts ?? {}, 'gallery').primary;
}

/**
 * @param {GalleryPaneFolder|null} folder
 * @return {{ id: number, name: string }[]} The folders before the gallery's name, root first.
 */
export function galleryPaneCrumbs(folder) {
	if (!folder) {
		return [];
	}
	return [...folder.ancestors, { id: folder.id, name: folder.name }];
}

/**
 * @param {GalleryPaneAnswer} answer
 * @return {import('./listingRowToFields').ListingRow} What the row's Edit opens, for the same editor choice.
 */
export function galleryPaneEditItem(answer) {
	return {
		id: answer.id,
		type: 'gallery',
		title: answer.title,
		status: answer.status,
		editUrl: answer.editUrl,
		isBeta: true === answer.isBeta,
		classicEditorPreferred: true === answer.classicEditorPreferred,
	};
}

/**
 * @param {string}  search      "Find a photo…" text.
 * @param {boolean} [takesDrop] The user may move items into this gallery: the text invites a drop.
 * @return {string} What the pane says when it shows no item.
 */
export function galleryPaneEmptyText(search, takesDrop = false) {
	const text = String(search).trim();
	if ('' === text && takesDrop) {
		return __(
			'This gallery is empty. Drag photos here from another gallery.',
			'modula-best-grid-gallery'
		);
	}
	if ('' === text) {
		return __('This gallery is empty.', 'modula-best-grid-gallery');
	}
	return sprintf(
		/* translators: %s: the text searched for. */
		__('No photo matches “%s”.', 'modula-best-grid-gallery'),
		text
	);
}

/** The name of the corner mark of each kind that is not a photo; read at render so it is translated. */
const EMBEDDED_ITEM_MARKS = {
	block: () => __('Content block', 'modula-best-grid-gallery'),
	shortcode: () => __('Shortcode', 'modula-best-grid-gallery'),
};

/**
 * What a tile shows of an item (content-folders ticket 14). A photo is its
 * thumbnail and a video adds the play mark. A content block is painted as
 * the server sent it (its colour over its background image, the row
 * miniature's rule), with its text in an ink that reads on that paint and
 * a mark named "Content block"; a shortcode is its text with a mark named
 * "Shortcode". The pane gives each mark its icon. A photo the gallery cannot
 * show (offload-audit ticket 17) says "Unavailable" instead of an empty box.
 *
 * @param {GalleryPaneItem} item One item of the answer.
 * @return {GalleryPaneTileProps} The tile.
 */
export function galleryPaneTile(item) {
	const tile = {
		name: item.name,
		image: item.thumbnailUrl,
		video: 'video' === item.kind,
	};
	if (true === item.unavailable) {
		return {
			...tile,
			notice: __('Unavailable', 'modula-best-grid-gallery'),
		};
	}
	const mark = EMBEDDED_ITEM_MARKS[item.kind];
	if (!mark) {
		return tile;
	}
	const fill = item.fill ?? '';
	const text = item.text ?? '';
	return {
		...tile,
		fill,
		text,
		textColor: '' === text ? '' : inkOnPaint(fill, tile.image),
		mark: mark(),
	};
}

/**
 * The editor's Auto ink for a content block's text: pure black or white over
 * a background image, a tone of the colour's contrast otherwise.
 *
 * @param {string} fill  CSS colour ('#hex' or 'rgba(…)'); '' for none.
 * @param {string} image Background image URL; '' for none.
 * @return {string} A '#rrggbb' ink, or '' for the page's own over the neutral tile.
 */
function inkOnPaint(fill, image) {
	const hex = opaqueHex(fill);
	if ('' !== image) {
		return solidContrastingForegroundForBackground(hex);
	}
	return '' === hex ? '' : contrastingForegroundForBackground(hex);
}

/**
 * @param {string} colour '#rgb', '#rrggbb' or 'rgba(r,g,b,a)'.
 * @return {string} The colour as '#rrggbb' without its alpha, '' when it is neither.
 */
function opaqueHex(colour) {
	const text = String(colour).trim();
	if (/^#([0-9a-f]{3}){1,2}$/i.test(text)) {
		return text;
	}
	const rgba = text.match(
		/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*[\d.]+\s*)?\)$/i
	);
	if (!rgba) {
		return '';
	}
	return `#${rgba
		.slice(1, 4)
		.map((channel) =>
			Math.min(255, Number(channel)).toString(16).padStart(2, '0')
		)
		.join('')}`;
}

/**
 * @param {unknown} error An apiFetch failure.
 * @return {boolean} Whether the gallery is gone or no longer listed (the server answers 404).
 */
export function isMissingGallery(error) {
	return 'rest_not_found' === error?.code || 404 === error?.data?.status;
}

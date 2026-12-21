/**
 * Moving a gallery's items to another gallery from its photos pane
 * (content-folders ticket 15) and removing them from it (ticket 20): which
 * tiles are selectable, the selection, what a drag carries, when a removal
 * asks first, the requests and the messages. Pure; the move and the removal
 * are the server's (`Gallery_Item_Move`), the pane and the page only call it.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { GALLERIES_SECTION_ID } from './listingFolderView';

/** What a dragged tile carries; the folders sidebar reads `entryDrag` instead. */
export const GALLERY_ITEMS_DRAG_TYPE = 'application/x-modula-gallery-items';

/**
 * @typedef {import('./listingGalleryItems').GalleryPaneItem} GalleryPaneItem
 */

/**
 * @typedef {Object} GalleryItemRef How the server names an item to move.
 * @property {number} position Its place in the pane, from 0.
 * @property {string} id       Its id there (an attachment id, `video_…`, a block's id).
 */

/**
 * @typedef {Object} GalleryItemMoveResult POST /listing/{id}/items/move.
 * @property {number}                        moved  Items that moved.
 * @property {number}                        kept   Items the target already held; they stayed.
 * @property {string|null}                   undo   Undo token, or null.
 * @property {{ id: number, title: string }} target Where they went.
 */

/** @typedef {'photo'|'video'|'item'} GalleryItemNoun */

/**
 * Every kind moves (photos, videos, content blocks, shortcodes): the server
 * carries an item's stored row whole. Whether any moves is the gallery's.
 *
 * @param {Object|null|undefined} answer The pane's items answer.
 * @return {boolean} Whether its tiles can be selected and dragged.
 */
export function canSelectGalleryItems(answer) {
	return true === answer?.canMoveItems;
}

/**
 * @param {Object|null|undefined} counts The gallery's item counts.
 * @return {GalleryItemNoun} What its items are called: photos or videos when it holds only those.
 */
export function galleryItemNoun(counts) {
	const kinds = ['images', 'videos', 'blocks', 'shortcodes'].filter(
		(key) => (Number(counts?.[key]) || 0) > 0
	);
	if (1 !== kinds.length) {
		return 'item';
	}
	return { images: 'photo', videos: 'video' }[kinds[0]] ?? 'item';
}

/** "N … selected", by noun; read at render so it is translated. */
const SELECTED_LABELS = {
	photo: (n) =>
		/* translators: %d: number of selected photos. */
		_n(
			'%d photo selected',
			'%d photos selected',
			n,
			'modula-best-grid-gallery'
		),
	video: (n) =>
		/* translators: %d: number of selected videos. */
		_n(
			'%d video selected',
			'%d videos selected',
			n,
			'modula-best-grid-gallery'
		),
	item: (n) =>
		/* translators: %d: number of selected items. */
		_n(
			'%d item selected',
			'%d items selected',
			n,
			'modula-best-grid-gallery'
		),
};

/** "N of T … selected", by noun (T counts the whole gallery). */
const SELECTED_OF_LABELS = {
	photo: (total) =>
		/* translators: 1: number of selected photos, 2: number of photos in the gallery. */
		_n(
			'%1$s of %2$s photo selected',
			'%1$s of %2$s photos selected',
			total,
			'modula-best-grid-gallery'
		),
	video: (total) =>
		/* translators: 1: number of selected videos, 2: number of videos in the gallery. */
		_n(
			'%1$s of %2$s video selected',
			'%1$s of %2$s videos selected',
			total,
			'modula-best-grid-gallery'
		),
	item: (total) =>
		/* translators: 1: number of selected items, 2: number of items in the gallery. */
		_n(
			'%1$s of %2$s item selected',
			'%1$s of %2$s items selected',
			total,
			'modula-best-grid-gallery'
		),
};

/**
 * @param {number}          count     Selected items.
 * @param {GalleryItemNoun} noun
 * @param {number|null}     [ofTotal] The gallery's item count when the pane has not loaded them all (Select all takes the loaded ones only), else null.
 * @return {string} The selection bar's label.
 */
export function itemSelectionLabel(count, noun, ofTotal = null) {
	if (null === ofTotal) {
		return sprintf(SELECTED_LABELS[noun](count), count);
	}
	return sprintf(
		SELECTED_OF_LABELS[noun](ofTotal),
		count.toLocaleString(),
		ofTotal.toLocaleString()
	);
}

/** "Move or remove at most N … at a time.", by noun; read at render so it is translated. */
const LIMIT_NOTES = {
	photo: () =>
		/* translators: %s: most photos one move or removal takes. */
		__(
			'Move or remove at most %s photos at a time.',
			'modula-best-grid-gallery'
		),
	video: () =>
		/* translators: %s: most videos one move or removal takes. */
		__(
			'Move or remove at most %s videos at a time.',
			'modula-best-grid-gallery'
		),
	item: () =>
		/* translators: %s: most items one move or removal takes. */
		__(
			'Move or remove at most %s items at a time.',
			'modula-best-grid-gallery'
		),
};

/**
 * One limit for a move and a removal (the server's `Gallery_Item_Move::LIMIT`).
 *
 * @param {number} count Selected items.
 * @param {number} limit Most items one move or removal takes (the server's, from the items answer).
 * @return {boolean} Whether the selection can be moved or removed as it is.
 */
export function isItemSelectionMovable(count, limit) {
	return count > 0 && count <= limit;
}

/**
 * @param {number}          count Selected items.
 * @param {number}          limit Most items one move takes.
 * @param {GalleryItemNoun} noun
 * @return {string} What the selection bar says past the limit, else ''.
 */
export function itemSelectionLimitNote(count, limit, noun) {
	if (count <= limit) {
		return '';
	}
	return sprintf(LIMIT_NOTES[noun](), limit.toLocaleString());
}

/** No item selected, in no gallery. */
export const NO_ITEM_SELECTION = Object.freeze({
	galleryId: null,
	items: Object.freeze([]),
});

/**
 * The selection belongs to the gallery it was made in; any other gallery
 * shows none of it.
 *
 * @param {{ galleryId: number|null, items: GalleryPaneItem[] }} selection
 * @param {number|null}                                          galleryId The shown gallery.
 * @return {GalleryPaneItem[]} The items selected in that gallery.
 */
export function itemSelectionIn(selection, galleryId) {
	return null !== galleryId && selection.galleryId === galleryId
		? selection.items
		: NO_ITEM_SELECTION.items;
}

/**
 * @param {GalleryPaneItem[]} selection Picked items, in the order picked.
 * @param {GalleryPaneItem}   item
 * @param {boolean}           selected  Its new state.
 * @return {GalleryPaneItem[]} The selection, the item added last or taken out.
 */
export function toggleGalleryItem(selection, item, selected) {
	const rest = selection.filter(
		(picked) => picked.position !== item.position
	);
	return selected ? [...rest, item] : rest;
}

/**
 * Select all: every loaded item. Items in pages not loaded yet are not
 * selected (the pane loads a page at a time).
 *
 * @param {GalleryPaneItem[]} selection Picked items.
 * @param {GalleryPaneItem[]} items     The loaded items, in gallery order.
 * @return {GalleryPaneItem[]} The picked ones first, then the others in gallery order.
 */
export function selectAllGalleryItems(selection, items) {
	const picked = new Set(selection.map((item) => item.position));
	return [
		...selection,
		...items.filter((item) => !picked.has(item.position)),
	];
}

/**
 * @param {GalleryPaneItem} item
 * @return {GalleryItemRef} How the server names it.
 */
function itemRef(item) {
	return { position: item.position, id: item.id };
}

/**
 * What a drag that starts on `item` moves: the selection when the item is
 * selected, else the item alone.
 *
 * @param {GalleryPaneItem}   item      The dragged tile's item.
 * @param {GalleryPaneItem[]} selection Picked items.
 * @return {GalleryItemRef[]} In the selection's order.
 */
export function draggedGalleryItems(item, selection) {
	const isSelected = selection.some(
		(picked) => picked.position === item.position
	);
	return (isSelected ? selection : [item]).map(itemRef);
}

/**
 * @param {GalleryPaneItem[]} selection Picked items.
 * @return {GalleryItemRef[]} How the server names them, in order.
 */
export function selectedGalleryItemRefs(selection) {
	return selection.map(itemRef);
}

/**
 * The organizer's `entryDrag` while tiles are dragged: a gallery row of the
 * Galleries section takes them, the gallery they come from does not.
 *
 * @param {number} galleryId The chosen gallery.
 * @return {import('../../wpchill-folders/src/FolderOrganizer').EntryDrag} The organizer's `entryDrag`.
 */
export function galleryItemsEntryDrag(galleryId) {
	return {
		sectionId: GALLERIES_SECTION_ID,
		excludedRowIds: [String(galleryId)],
		hint: __('Drop on a gallery to move', 'modula-best-grid-gallery'),
	};
}

/**
 * @param {number}           galleryId The gallery the items leave.
 * @param {number}           targetId  The gallery they join.
 * @param {GalleryItemRef[]} items
 * @return {Object} The apiFetch request.
 */
export function itemMoveRequest(galleryId, targetId, items) {
	return {
		path: `/modula/v2/listing/${galleryId}/items/move`,
		method: 'POST',
		data: { target: targetId, items },
	};
}

/**
 * @param {number} galleryId The gallery the items leave.
 * @param {string} search    Typed in the menu's search field.
 * @return {string} "Move to gallery" choices' path.
 */
export function itemMoveTargetsPath(galleryId, search) {
	const text = String(search).trim();
	const path = `/modula/v2/listing/${galleryId}/items/move-targets`;
	return '' === text ? path : addQueryArgs(path, { search: text });
}

/**
 * @param {string} token The move's Undo token.
 * @return {Object} The apiFetch request.
 */
export function itemMoveUndoRequest(token) {
	return {
		path: '/modula/v2/listing/items/move-undo',
		method: 'POST',
		data: { token },
	};
}

/** "N … moved to “X”.", by noun. */
const MOVED_MESSAGES = {
	photo: (n) =>
		/* translators: 1: number of photos, 2: gallery title. */
		_n(
			'%1$d photo moved to “%2$s”.',
			'%1$d photos moved to “%2$s”.',
			n,
			'modula-best-grid-gallery'
		),
	video: (n) =>
		/* translators: 1: number of videos, 2: gallery title. */
		_n(
			'%1$d video moved to “%2$s”.',
			'%1$d videos moved to “%2$s”.',
			n,
			'modula-best-grid-gallery'
		),
	item: (n) =>
		/* translators: 1: number of items, 2: gallery title. */
		_n(
			'%1$d item moved to “%2$s”.',
			'%1$d items moved to “%2$s”.',
			n,
			'modula-best-grid-gallery'
		),
};

/**
 * The toast after a move, and how many stayed because the target already
 * holds them (the same file, video or block).
 *
 * @param {GalleryItemMoveResult} result
 * @param {GalleryItemNoun}       noun   The gallery's noun.
 * @return {string} The message.
 */
export function formatItemMoveToast(result, noun) {
	const moved = sprintf(
		MOVED_MESSAGES[noun](result.moved),
		result.moved,
		result.target.title
	);
	if (0 === result.kept) {
		return moved;
	}
	const kept = sprintf(
		/* translators: 1: number of items that did not move, 2: gallery title. */
		_n(
			'%1$d did not move: “%2$s” already has it.',
			'%1$d did not move: “%2$s” already has them.',
			result.kept,
			'modula-best-grid-gallery'
		),
		result.kept,
		result.target.title
	);
	return sprintf(
		/* translators: 1: what moved, 2: what did not. */
		__('%1$s %2$s', 'modula-best-grid-gallery'),
		moved,
		kept
	);
}

/** "N … put back.", by noun. */
const RESTORED_MESSAGES = {
	photo: (n) =>
		/* translators: %d: number of photos put back. */
		_n(
			'%d photo put back.',
			'%d photos put back.',
			n,
			'modula-best-grid-gallery'
		),
	video: (n) =>
		/* translators: %d: number of videos put back. */
		_n(
			'%d video put back.',
			'%d videos put back.',
			n,
			'modula-best-grid-gallery'
		),
	item: (n) =>
		/* translators: %d: number of items put back. */
		_n(
			'%d item put back.',
			'%d items put back.',
			n,
			'modula-best-grid-gallery'
		),
};

/**
 * @param {{ restored: number }} result The Undo's answer.
 * @param {GalleryItemNoun}      noun
 * @return {string} The toast after Undo.
 */
export function formatItemUndoToast(result, noun) {
	return sprintf(RESTORED_MESSAGES[noun](result.restored), result.restored);
}

// Removing items from the gallery (content-folders ticket 20).

/**
 * "Remove from gallery" is offered under the move's rule (the server's
 * `Gallery_Item_Move::refusal()`, sent as `canMoveItems`), with a selection.
 *
 * @param {Object|null|undefined} answer    The pane's items answer.
 * @param {GalleryPaneItem[]}     selection Picked items.
 * @return {boolean} Whether the selection bar shows the action.
 */
export function isItemRemovalOffered(answer, selection) {
	return canSelectGalleryItems(answer) && selection.length > 0;
}

/**
 * Kinds in the order a removal question counts them: the ones that exist
 * only in the gallery first (a content block's text and colour, a
 * shortcode, a video added by its link), then Media Library files.
 */
const REMOVAL_KINDS = ['block', 'shortcode', 'video', 'image'];

/**
 * A photo is a Media Library file: removing it leaves the file, so Undo is
 * enough. The other kinds are stored in the gallery only.
 *
 * @param {GalleryPaneItem} item
 * @return {boolean} Whether nothing of it is left elsewhere once removed.
 */
function existsOnlyInGallery(item) {
	return 'image' !== item.kind;
}

/**
 * @param {GalleryPaneItem[]} items The items to remove.
 * @return {boolean} Whether the removal asks first: Undo expires, and these items are then gone.
 */
export function isItemRemovalConfirmed(items) {
	return items.some(existsOnlyInGallery);
}

/** "N <kind>", by kind; read at render so it is translated. */
const KIND_COUNTS = {
	block: (n) =>
		/* translators: %d: number of content blocks. */
		_n(
			'%d content block',
			'%d content blocks',
			n,
			'modula-best-grid-gallery'
		),
	shortcode: (n) =>
		/* translators: %d: number of shortcodes. */
		_n('%d shortcode', '%d shortcodes', n, 'modula-best-grid-gallery'),
	video: (n) =>
		/* translators: %d: number of videos. */
		_n('%d video', '%d videos', n, 'modula-best-grid-gallery'),
	image: (n) =>
		/* translators: %d: number of photos. */
		_n('%d photo', '%d photos', n, 'modula-best-grid-gallery'),
};

/**
 * What is lost with each gallery-only kind, as the first word of the
 * sentence (`lead`) or after it (`inner`).
 */
const LOST_KINDS = {
	block: () => ({
		lead: __('Content blocks', 'modula-best-grid-gallery'),
		inner: __('content blocks', 'modula-best-grid-gallery'),
	}),
	shortcode: () => ({
		lead: __('Shortcodes', 'modula-best-grid-gallery'),
		inner: __('shortcodes', 'modula-best-grid-gallery'),
	}),
	video: () => ({
		lead: __('Videos added by link', 'modula-best-grid-gallery'),
		inner: __('videos added by link', 'modula-best-grid-gallery'),
	}),
};

/**
 * @param {string[]} parts At least one.
 * @return {string} "a", "a and b", "a, b and c".
 */
function joinParts(parts) {
	if (1 === parts.length) {
		return parts[0];
	}
	const head = parts.slice(0, -1).reduce((list, part) =>
		sprintf(
			/* translators: 1: the list so far, 2: the next entry. */
			__('%1$s, %2$s', 'modula-best-grid-gallery'),
			list,
			part
		)
	);
	return sprintf(
		/* translators: 1: the list so far, 2: its last entry. */
		__('%1$s and %2$s', 'modula-best-grid-gallery'),
		head,
		parts[parts.length - 1]
	);
}

/**
 * The confirmation a removal asks when an item exists only in the gallery.
 *
 * @param {GalleryPaneItem[]} items        The items to remove.
 * @param {string}            galleryTitle
 * @return {{ title: string, message: string }} The question and what is lost with it.
 */
export function itemRemovalQuestion(items, galleryTitle) {
	const kinds = REMOVAL_KINDS.filter((kind) =>
		items.some((item) => kind === item.kind)
	);
	const counted = kinds.map((kind) => {
		const count = items.filter((item) => kind === item.kind).length;
		return sprintf(KIND_COUNTS[kind](count), count);
	});
	const lost = kinds
		.filter((kind) => LOST_KINDS[kind])
		.map((kind, index) =>
			0 === index ? LOST_KINDS[kind]().lead : LOST_KINDS[kind]().inner
		);
	return {
		title: sprintf(
			/* translators: 1: what is removed ("2 content blocks and 1 photo"), 2: gallery title. */
			__('Remove %1$s from “%2$s”?', 'modula-best-grid-gallery'),
			joinParts(counted),
			galleryTitle
		),
		message: sprintf(
			/* translators: %s: the kinds lost with the removal ("Content blocks and shortcodes"). */
			__('%s are deleted with it.', 'modula-best-grid-gallery'),
			joinParts(lost)
		),
	};
}

/** "N … removed from “X”.", by noun. */
const REMOVED_MESSAGES = {
	photo: (n) =>
		/* translators: 1: number of photos, 2: gallery title. */
		_n(
			'%1$d photo removed from “%2$s”.',
			'%1$d photos removed from “%2$s”.',
			n,
			'modula-best-grid-gallery'
		),
	video: (n) =>
		/* translators: 1: number of videos, 2: gallery title. */
		_n(
			'%1$d video removed from “%2$s”.',
			'%1$d videos removed from “%2$s”.',
			n,
			'modula-best-grid-gallery'
		),
	item: (n) =>
		/* translators: 1: number of items, 2: gallery title. */
		_n(
			'%1$d item removed from “%2$s”.',
			'%1$d items removed from “%2$s”.',
			n,
			'modula-best-grid-gallery'
		),
};

/**
 * @param {{ removed: number }} result       The removal's answer.
 * @param {GalleryItemNoun}     noun         The gallery's noun.
 * @param {string}              galleryTitle
 * @return {string} The toast after a removal.
 */
export function formatItemRemovalToast(result, noun, galleryTitle) {
	return sprintf(
		REMOVED_MESSAGES[noun](result.removed),
		result.removed,
		galleryTitle
	);
}

// A refused move, removal or Undo (content-folders ticket 26).

/**
 * Refusals that mean the pane is out of date, so fetching its items again
 * lets the user try once more. Only the server's item check
 * (`Gallery_Item_Move::stored_indexes()`) says so, for a move and a
 * removal; their Undo never checks places. Every other refusal (no rights,
 * classic, bound, the limit, a busy gallery, an expired Undo, or an Undo's
 * `modula_gallery_changed`, which a reload does not make undoable) keeps
 * the server's words without the action.
 */
const PANE_OUT_OF_DATE_MESSAGES = {
	modula_items_move_changed: () =>
		__(
			'This gallery changed since it was shown.',
			'modula-best-grid-gallery'
		),
};

/**
 * @typedef {Object} ItemChangeFailureToast
 * @property {string}      message     What the error toast says.
 * @property {string|null} reloadLabel The action that fetches the pane again, or null.
 */

/**
 * The error toast after a refused move, removal or Undo. The server's
 * message serves other clients of the route; for an out-of-date pane the
 * page says it in its own words and offers Reload in place of the page's.
 *
 * @param {unknown} failure  An apiFetch failure (`{ code, message }`).
 * @param {string}  fallback Said when the server gave no message.
 * @return {ItemChangeFailureToast} The toast.
 */
export function itemChangeFailureToast(failure, fallback) {
	const code = String(failure?.code ?? '');
	const outOfDate = Object.hasOwn(PANE_OUT_OF_DATE_MESSAGES, code)
		? PANE_OUT_OF_DATE_MESSAGES[code]
		: null;
	if (null !== outOfDate) {
		return {
			message: outOfDate(),
			reloadLabel: __('Reload', 'modula-best-grid-gallery'),
		};
	}
	return { message: failure?.message || fallback, reloadLabel: null };
}

/**
 * @return {string} The toast when the toast's Reload could not fetch the pane.
 */
export function itemPaneReloadFailure() {
	return __(
		'Could not reload the photos. The pane still shows them as they were.',
		'modula-best-grid-gallery'
	);
}

/**
 * @callback ItemUndoRequest
 * @param {{ token: string }} request
 * @return {Promise<Object>} The server's Undo answer.
 */

/**
 * @typedef {Object} ItemChangeUndo
 * @property {ItemUndoRequest} send    Sends the Undo.
 * @property {string}          failure Said when it failed and the server gave no message.
 */

/**
 * Undo of a gallery's item change, by its last move kind: 'items' (moved
 * to another gallery) or 'removal'. The page builds it once with its two
 * requests. Any other kind is a caller's mistake, never a server answer,
 * so it throws.
 *
 * @param {{ undoMove: ItemUndoRequest, undoRemoval: ItemUndoRequest }} requests
 * @return {(kind: string) => ItemChangeUndo} The Undo of a kind.
 */
export function itemChangeUndoTable({ undoMove, undoRemoval }) {
	const undoByKind = {
		items: {
			send: undoMove,
			failure: __('Could not undo the move.', 'modula-best-grid-gallery'),
		},
		removal: {
			send: undoRemoval,
			failure: __(
				'Could not undo the removal.',
				'modula-best-grid-gallery'
			),
		},
	};
	return (kind) => {
		if (!Object.hasOwn(undoByKind, kind)) {
			throw new Error(`Not a gallery item change: ${kind}`);
		}
		return undoByKind[kind];
	};
}

/**
 * @param {number}           galleryId The gallery the items leave.
 * @param {GalleryItemRef[]} items
 * @return {Object} The apiFetch request.
 */
export function itemRemovalRequest(galleryId, items) {
	return {
		path: `/modula/v2/listing/${galleryId}/items/remove`,
		method: 'POST',
		data: { items },
	};
}

/**
 * @param {string} token The removal's Undo token.
 * @return {Object} The apiFetch request.
 */
export function itemRemovalUndoRequest(token) {
	return {
		path: '/modula/v2/listing/items/remove-undo',
		method: 'POST',
		data: { token },
	};
}

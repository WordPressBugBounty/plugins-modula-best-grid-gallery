/**
 * The Media Library grid tile (artboard 22): WordPress's own tile, plus the
 * file name under the thumbnail with its favorite star, and an empty place
 * for a host note.
 *
 * WordPress builds the grid's AttachmentsBrowser with
 * `wp.media.view.Attachment.Library` captured when media-views.js loads, so
 * replacing that class would not reach the grid; the tile view's `render` is
 * wrapped instead. Call this on the Media Library screen only, before the
 * grid opens (our footer script runs before media.js opens it on DOM ready).
 */

const EXTENDED = 'wpchillFoldersTiles';

/**
 * @param {Document}    doc   Tile's document.
 * @param {Object}      model wp.media attachment model.
 * @param {Object|null} stars Tile stars (`createTileStars`), or null for none.
 * @return {HTMLElement} The name line with its star, and the host note place.
 */
function tileLine(doc, model, stars) {
	const name = String(model.get('filename') || model.get('title') || '');

	const line = doc.createElement('div');
	line.className = 'wpchill-folders-tile';

	const nameEl = doc.createElement('span');
	nameEl.className = 'wpchill-folders-tile__name';
	nameEl.title = name;
	nameEl.textContent = name;

	// Host note: empty and hidden until a host supplies one.
	const note = doc.createElement('span');
	note.className = 'wpchill-folders-tile__note';
	note.hidden = true;
	if (model.get('id')) {
		note.dataset.objectId = String(model.get('id'));
	}

	const star = stars?.button(doc, model) ?? null;
	line.append(...[nameEl, star, note].filter(Boolean));
	return line;
}

/**
 * @param {Object|undefined} media   `wp.media`.
 * @param {Object|null}      [notes] Thumbnail host notes (`createTileNotes`); none without a host note.
 * @param {Object|null}      [stars] Tile stars (`createTileStars`); none without.
 * @return {void}
 */
export function extendAttachmentTiles(media, notes = null, stars = null) {
	const Library = media?.view?.Attachment?.Library;
	if (typeof Library !== 'function' || Library.prototype[EXTENDED]) {
		return;
	}
	const render = Library.prototype.render;
	Library.prototype.render = function (...args) {
		const result = render.apply(this, args);
		const line = tileLine(this.el.ownerDocument, this.model, stars);
		this.el.appendChild(line);
		notes?.request(line.querySelector('.wpchill-folders-tile__note'));
		return result;
	};
	Library.prototype[EXTENDED] = true;
}

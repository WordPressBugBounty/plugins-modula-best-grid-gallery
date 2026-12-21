/**
 * The star on a Media Library grid tile: whether the file is a favorite
 * (WordPress's attachment JSON carries `wpchillFavorite`), and starring or
 * unstarring it. The sidebar listens for changes to keep the Favorites
 * count and the Favorites grid current.
 *
 * The tile is WordPress's Backbone view, not React, so the button is plain
 * DOM. The model is updated silently: a change event would re-render the
 * tile and take the keyboard focus off the star.
 */

import { __, sprintf } from '@wordpress/i18n';

const SVG_NS = 'http://www.w3.org/2000/svg';
// The same star as the Folders workspace tile (`WorkspaceFiles.jsx`).
const STAR_PATH =
	'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z';
// Keys WordPress's tile takes as "select" or "open".
const TILE_KEYS = ['Enter', ' '];

/**
 * @param {Document} doc Tile's document.
 * @return {SVGElement} The decorative star.
 */
function starIcon(doc) {
	const svg = doc.createElementNS(SVG_NS, 'svg');
	svg.setAttribute('viewBox', '0 0 24 24');
	svg.setAttribute('aria-hidden', 'true');
	svg.setAttribute('focusable', 'false');
	const path = doc.createElementNS(SVG_NS, 'path');
	path.setAttribute('d', STAR_PATH);
	svg.append(path);
	return svg;
}

/**
 * @param {HTMLButtonElement} button
 * @param {boolean}           starred
 * @return {void}
 */
function showStarred(button, starred) {
	button.setAttribute('aria-pressed', starred ? 'true' : 'false');
}

/**
 * @param {Object}   options
 * @param {Function} options.saveStar `(objectId, starred)` → Promise; rejects when the change was not saved.
 * @return {{ button: Function, onChange: Function, reportErrorsTo: Function }} Stars for `extendAttachmentTiles`.
 */
export function createTileStars({ saveStar }) {
	// The sidebar says where changes and errors go once it mounts.
	let onChange = () => {};
	let onError = () => {};

	const toggle = async (button, model) => {
		const objectId = Number(model.get('id'));
		const starred = model.get('wpchillFavorite') !== true;
		button.disabled = true;
		try {
			await saveStar(objectId, starred);
		} catch (error) {
			onError(error);
			return;
		} finally {
			button.disabled = false;
		}
		model.set('wpchillFavorite', starred, { silent: true });
		showStarred(button, starred);
		onChange({ objectId, starred });
	};

	return {
		/**
		 * @param {Function} handler Receives `{ objectId, starred }` after a saved change.
		 * @return {void}
		 */
		onChange(handler) {
			onChange = handler;
		},

		/**
		 * @param {Function} handler Receives the error of a change that was not saved.
		 * @return {void}
		 */
		reportErrorsTo(handler) {
			onError = handler;
		},

		/**
		 * @param {Document} doc   Tile's document.
		 * @param {Object}   model wp.media attachment model.
		 * @return {HTMLButtonElement|null} The tile's star, or null for a file without an id (uploading).
		 */
		button(doc, model) {
			const objectId = Number(model.get('id'));
			if (!Number.isInteger(objectId) || objectId <= 0) {
				return null;
			}
			const name = String(
				model.get('filename') || model.get('title') || ''
			);
			const button = doc.createElement('button');
			button.type = 'button';
			button.className = 'wpchill-folders-tile__star';
			button.setAttribute(
				'aria-label',
				/* translators: %s: file name */
				sprintf(__('Favorite %s', 'modula-best-grid-gallery'), name)
			);
			showStarred(button, model.get('wpchillFavorite') === true);
			button.append(starIcon(doc));
			button.addEventListener('click', (event) => {
				event.preventDefault();
				event.stopPropagation();
				toggle(button, model);
			});
			button.addEventListener('keydown', (event) => {
				if (TILE_KEYS.includes(event.key)) {
					event.stopPropagation();
				}
			});
			return button;
		},
	};
}

/**
 * Thumbnail host notes (a line under each Media Library tile, such as how
 * many of a host's sets use the file). Tiles ask for their note as they
 * render; the asks of one render pass go to the server in one request, and
 * the answers fill every tile on the page that shows that object.
 */

// The server answers at most this many objects a request.
const BATCH_SIZE = 200;

const NOTE_SELECTOR = '.wpchill-folders-tile__note[data-object-id]';

/**
 * A tile without a note keeps the note's line, empty and hidden from screen
 * readers: WordPress floats the grid tiles, so one shorter tile would snag
 * the tiles after it between two rows.
 *
 * @param {HTMLElement} noteEl A tile's note place.
 * @param {string}      text   The note, '' for none.
 * @return {void}
 */
export function fillTileNote(noteEl, text) {
	noteEl.textContent = text;
	noteEl.title = text;
	noteEl.hidden = false;
	if (text === '') {
		noteEl.setAttribute('aria-hidden', 'true');
		return;
	}
	noteEl.removeAttribute('aria-hidden');
}

/**
 * @param {Object}   options
 * @param {Function} options.fetchNotes `(ids)` → Promise of `[{ objectId, text }]`.
 * @param {Function} [options.schedule] Runs the batch later (after the render pass).
 * @return {{ request: Function, refresh: Function, reportErrorsTo: Function }} Notes for `extendAttachmentTiles`.
 */
export function createTileNotes({
	fetchNotes,
	schedule = (flush) => window.setTimeout(flush, 30),
}) {
	// The page that shows errors (the sidebar) says where they go once it mounts.
	let onError = () => {};
	// Answers by object id; '' when the object has no note.
	const known = new Map();
	const wanted = new Set();
	const docs = new Set();
	let scheduled = false;

	const fill = (doc, ids) => {
		doc.querySelectorAll(NOTE_SELECTOR).forEach((noteEl) => {
			const id = Number(noteEl.dataset.objectId);
			if (ids.includes(id)) {
				fillTileNote(noteEl, known.get(id) ?? '');
			}
		});
	};

	const fetchBatch = async (ids) => {
		try {
			const notes = await fetchNotes(ids);
			ids.forEach((id) => known.set(id, ''));
			notes.forEach(({ objectId, text }) =>
				known.set(Number(objectId), String(text))
			);
			docs.forEach((doc) => fill(doc, ids));
		} catch (error) {
			onError(error);
		}
	};

	const flush = async () => {
		scheduled = false;
		const ids = [...wanted];
		wanted.clear();
		for (let start = 0; start < ids.length; start += BATCH_SIZE) {
			await fetchBatch(ids.slice(start, start + BATCH_SIZE));
		}
	};

	const want = (id) => {
		wanted.add(id);
		if (!scheduled) {
			scheduled = true;
			schedule(flush);
		}
	};

	return {
		/**
		 * @param {Function} handler Receives the error of a request that failed.
		 * @return {void}
		 */
		reportErrorsTo(handler) {
			onError = handler;
		},

		/**
		 * A tile is drawn: fill its note now if it is known, else keep its
		 * line empty and ask for it. A tile no note will fill (an upload with
		 * no id yet) keeps the empty line too.
		 *
		 * @param {HTMLElement} noteEl The tile's note place (`data-object-id`).
		 * @return {void}
		 */
		request(noteEl) {
			const id = Number(noteEl.dataset.objectId);
			if (!Number.isInteger(id) || id <= 0) {
				fillTileNote(noteEl, '');
				return;
			}
			docs.add(noteEl.ownerDocument);
			fillTileNote(noteEl, known.get(id) ?? '');
			if (!known.has(id)) {
				want(id);
			}
		},

		/**
		 * After a change to what the notes say: forget them and ask again for
		 * every tile on the page.
		 *
		 * @param {Document} doc
		 * @return {void}
		 */
		refresh(doc) {
			known.clear();
			doc.querySelectorAll(NOTE_SELECTOR).forEach((noteEl) =>
				this.request(noteEl)
			);
		},
	};
}

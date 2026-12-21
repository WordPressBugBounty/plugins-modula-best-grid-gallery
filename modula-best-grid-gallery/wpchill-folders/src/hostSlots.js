/**
 * Host slots on the client: what a host plugin registered (host sections in
 * the Media Library sidebar, host notes) as the library reads it over its
 * own REST routes. Pure: views, requests and messages; no DOM.
 *
 * A host row is chosen like a media folder, through a view string
 * `host:{section}:{row}` that the server's attachment query filter reads.
 */
import { __, _n, sprintf } from '@wordpress/i18n';

const HOST_PATH = '/wpchill-folders/v1/host-sections';
const NOTES_PATH = '/wpchill-folders/v1/host-notes';
const VIEW_PREFIX = 'host:';
const SECTION_ID = /^[a-z0-9_-]+$/;
const ROW_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * @typedef {Object} HostSectionDefinition What the server says a section is (boot data `hostSections`).
 * @property {string}  id            Section id.
 * @property {string}  label         Heading.
 * @property {string}  tag           The host's name, shown in the heading.
 * @property {boolean} locked        Shown with the plan pill and no rows.
 * @property {string}  plan          Plan pill of a locked section.
 * @property {string}  upsellUrl     Where a locked section leads.
 * @property {string}  [description] A locked section's line: what the paid version adds.
 * @property {boolean} canAdd        The host takes added files.
 * @property {boolean} canRemove     The host removes files.
 * @property {string}  addLabel      "Add to …".
 * @property {string}  removeLabel   "Remove from …".
 * @property {string}  [scope]       The folder scope it is registered for; absent in the media scope.
 */

/**
 * @typedef {Object} HostCountLabel What a host row's cards are ("cabinet" / "cabinets").
 * @property {string} singular One card.
 * @property {string} plural   Any other count.
 */

/**
 * @typedef {Object} HostRowPayload What the server says about a chosen row.
 * @property {string}                              kind       Header tag text.
 * @property {string}                              tone       admin-ui Tag tone.
 * @property {string}                              title      Header title.
 * @property {string}                              note       '' for none.
 * @property {{ label: string, url: string }|null} link       The host's link ("Edit …").
 * @property {number[]|null}                       objectIds  The grid's objects, in order; null for a row of cards.
 * @property {Array|null}                          cards      `{ id, title, meta, image, url, open }`, or null.
 * @property {HostCountLabel|null}                 countLabel What the cards are, for the header's count; null counts "items".
 * @property {boolean}                             removable  Remove is offered for selected files.
 */

/**
 * @param {string} sectionId Host section id.
 * @param {string} rowId     Row id.
 * @return {string} The row's view.
 */
export function hostRowView(sectionId, rowId) {
	return `${VIEW_PREFIX}${sectionId}:${rowId}`;
}

/**
 * @param {unknown} view Any view.
 * @return {{ sectionId: string, rowId: string }|null} The host row it names, or null.
 */
export function parseHostView(view) {
	if (typeof view !== 'string' || !view.startsWith(VIEW_PREFIX)) {
		return null;
	}
	const parts = view.slice(VIEW_PREFIX.length).split(':');
	if (
		parts.length !== 2 ||
		!SECTION_ID.test(parts[0]) ||
		!ROW_ID.test(parts[1])
	) {
		return null;
	}
	return { sectionId: parts[0], rowId: parts[1] };
}

/**
 * @param {unknown} raw Boot data `hostSections`.
 * @return {HostSectionDefinition[]} The definitions with a usable id and label.
 */
export function hostSectionDefinitions(raw) {
	if (!Array.isArray(raw)) {
		return [];
	}
	return raw.filter(
		(section) =>
			typeof section?.id === 'string' &&
			SECTION_ID.test(section.id) &&
			typeof section.label === 'string' &&
			section.label !== ''
	);
}

/**
 * A host row view the sidebar can open: its section is registered and not
 * locked. Whether the row itself exists for this user is the host's answer
 * to `hostRowRequest`.
 *
 * @param {unknown}                 view        Any view.
 * @param {HostSectionDefinition[]} definitions Host section definitions.
 * @return {string|null} The view, or null for another view or a section that is not open.
 */
export function registeredHostView(view, definitions) {
	const parsed = parseHostView(view);
	if (parsed === null) {
		return null;
	}
	const isOpenSection = definitions.some(
		(definition) =>
			definition.id === parsed.sectionId && definition.locked !== true
	);
	return isOpenSection ? view : null;
}

/**
 * @param {string} sectionId
 * @param {string} [search]  Search text; blank asks for the default list.
 * @param {string} [scopeId] The folder scope the section is registered for; none for the media scope.
 * @return {{ path: string }} apiFetch request for the section's rows, or for what its host finds.
 */
export function hostRowsRequest(sectionId, search = '', scopeId = '') {
	const params = [];
	const text = String(search).trim();
	if (text !== '') {
		params.push(`search=${encodeURIComponent(text)}`);
	}
	if (scopeId) {
		params.push(`scope=${encodeURIComponent(scopeId)}`);
	}
	const query = params.length === 0 ? '' : `?${params.join('&')}`;
	return { path: `${HOST_PATH}/${sectionId}/rows${query}` };
}

/**
 * @param {string} sectionId
 * @param {string} rowId
 * @return {{ path: string }} apiFetch request for what the chosen row shows.
 */
export function hostRowRequest(sectionId, rowId) {
	return { path: `${HOST_PATH}/${sectionId}/rows/${rowId}` };
}

// The replies to `hostRowRequest` that mean the row is gone or not this
// user's: no such row or section (404), a locked section or a scope the user
// may not see (403). Any other failure says nothing about the row.
const ROW_GONE_STATUSES = [403, 404];

/**
 * @param {unknown} err What apiFetch rejected `hostRowRequest` with.
 * @return {boolean} Whether the row is gone or not this user's.
 */
export function isHostRowGone(err) {
	return ROW_GONE_STATUSES.includes(err?.data?.status);
}

/**
 * @param {'add'|'remove'} operation
 * @param {string}         sectionId
 * @param {string}         rowId
 * @param {number[]}       objectIds
 * @return {{ path: string, method: string, data: Object }} apiFetch request.
 */
export function hostOperationRequest(operation, sectionId, rowId, objectIds) {
	return {
		path: `${HOST_PATH}/${sectionId}/rows/${rowId}/${operation}`,
		method: 'POST',
		data: { object_ids: objectIds },
	};
}

/**
 * @param {string}  sectionId Host section id.
 * @param {string}  rowId     Row id.
 * @param {unknown} token     The `undo` an add or remove returned.
 * @return {{ path: string, method: string, data: Object }} apiFetch request.
 */
export function hostUndoRequest(sectionId, rowId, token) {
	return {
		path: `${HOST_PATH}/${sectionId}/rows/${rowId}/undo`,
		method: 'POST',
		data: { token },
	};
}

/**
 * @param {number[]} objectIds The objects on screen.
 * @return {{ path: string }} One apiFetch request for all their thumbnail notes.
 */
export function thumbnailNotesRequest(objectIds) {
	const query = objectIds
		.map((id) => `object_ids[]=${encodeURIComponent(id)}`)
		.join('&');
	return { path: `${NOTES_PATH}/thumbnail?${query}` };
}

/**
 * @param {number} folderId Media folder id.
 * @return {{ path: string }} apiFetch request for its header note.
 */
export function headerNoteRequest(folderId) {
	return { path: `${NOTES_PATH}/header?folder_id=${folderId}` };
}

/**
 * The message after an add or remove: the host's own when it gave one,
 * else what happened.
 *
 * @param {Object}               args
 * @param {'add'|'remove'}       args.operation
 * @param {number}               args.count     Files sent.
 * @param {string}               args.rowLabel  The row's name.
 * @param {{ message?: string }} args.result    Host result.
 * @return {string} The message.
 */
export function hostOperationMessage({ operation, count, rowLabel, result }) {
	if (typeof result?.message === 'string' && result.message !== '') {
		return result.message;
	}
	if (operation === 'remove') {
		return sprintf(
			/* translators: 1: number of files, 2: row name. */
			_n(
				'%1$d file removed from “%2$s”.',
				'%1$d files removed from “%2$s”.',
				count,
				'modula-best-grid-gallery'
			),
			count,
			rowLabel
		);
	}
	return sprintf(
		/* translators: 1: number of files, 2: row name. */
		_n(
			'%1$d file added to “%2$s”. It stays in its folder.',
			'%1$d files added to “%2$s”. They stay in their folders.',
			count,
			'modula-best-grid-gallery'
		),
		count,
		rowLabel
	);
}

/**
 * The rows an "Add to …" menu offers: those that take files. A row a search
 * kept only as the ancestor of a match (`match: false`) is not offered.
 *
 * @param {Array}  rows  Host rows from REST.
 * @param {number} depth Their level, 0 at the top.
 * @return {Array<{ rowId: string, label: string, depth: number }>} In tree order.
 */
export function acceptingRows(rows, depth = 0) {
	return rows.flatMap((row) => [
		...(row.accepts === true && row.match !== false
			? [{ rowId: String(row.id), label: row.label, depth }]
			: []),
		...acceptingRows(row.children ?? [], depth + 1),
	]);
}

/**
 * @param {number|null} resultCount Matches of a host section search; null while there is none.
 * @return {string} What the section says under its search field; '' for no search.
 */
export function hostSearchMessage(resultCount) {
	if (resultCount === null) {
		return '';
	}
	if (resultCount === 0) {
		return __('No matches', 'modula-best-grid-gallery');
	}
	return sprintf(
		/* translators: %d: number of matching rows. */
		_n('%d match', '%d matches', resultCount, 'modula-best-grid-gallery'),
		resultCount
	);
}

/**
 * @return {string} The message after Undo of an add or remove.
 */
export function hostUndoMessage() {
	return __('Change undone.', 'modula-best-grid-gallery');
}

/**
 * Media Library drag-drop and bulk assign helpers for foldable objects.
 */

import { _n, sprintf } from '@wordpress/i18n';
import {
	FOLDER_VIEW_ALL,
	FOLDER_VIEW_UNCATEGORIZED,
	folderPath,
	folderViewLabel,
	parseFolderView,
} from './mediaLibraryView';

const MEMBERSHIPS_PATH = '/wpchill-folders/v1/memberships';
const OBJECT_TYPE_ATTACHMENT = 'attachment';

/**
 * @param {unknown} raw Candidate id.
 * @return {number|null} Positive integer, or null.
 */
function positiveInt(raw) {
	const value = Number(raw);
	if (!Number.isInteger(value) || value <= 0) {
		return null;
	}
	return value;
}

/**
 * @param {{ folderId: number, objectId: number }} args Media folder and foldable object ids.
 * @return {{ path: string, method: string, data: Object }} apiFetch request.
 */
export function assignMembershipRequest({ folderId, objectId }) {
	return {
		path: MEMBERSHIPS_PATH,
		method: 'POST',
		data: {
			folder_id: folderId,
			object_id: objectId,
			object_type: OBJECT_TYPE_ATTACHMENT,
		},
	};
}

/**
 * @param {{ objectId: number }} args Foldable object id.
 * @return {{ path: string, method: string, data: Object }} apiFetch request.
 */
export function unassignMembershipRequest({ objectId }) {
	return {
		path: MEMBERSHIPS_PATH,
		method: 'DELETE',
		data: {
			object_id: objectId,
			object_type: OBJECT_TYPE_ATTACHMENT,
		},
	};
}

/**
 * The files selected in the Media Library: grid tiles WordPress marks
 * selected and checked list-table rows.
 *
 * @param {Document|Element} root Media Library document or subtree.
 * @return {number[]} Unique positive attachment ids in first-seen order.
 */
export function parseAttachmentIds(root) {
	const ids = [];
	const seen = new Set();

	/**
	 * @param {unknown} raw Candidate id.
	 * @return {void}
	 */
	function add(raw) {
		const id = positiveInt(raw);
		if (id === null || seen.has(id)) {
			return;
		}
		seen.add(id);
		ids.push(id);
	}

	if (root && typeof root.querySelectorAll === 'function') {
		root.querySelectorAll('.attachment.selected').forEach((el) => {
			add(el.getAttribute('data-id'));
		});
		root.querySelectorAll('input[name="media[]"]:checked').forEach((el) => {
			add(el.value);
		});
	}

	return ids;
}

/**
 * The files a drag of one grid tile or list row carries: every selected file
 * when the dragged one is among them, else the dragged file alone.
 *
 * @param {Document|Element} root      Media Library document or subtree.
 * @param {unknown}          draggedId The dragged file's id (the drag's text/plain).
 * @return {number[]} Attachment ids; none when the drag names no file.
 */
export function draggedAttachmentIds(root, draggedId) {
	const id = positiveInt(draggedId);
	if (id === null) {
		return [];
	}
	const selection = parseAttachmentIds(root);
	return selection.includes(id) ? selection : [id];
}

/**
 * @param {unknown} datasetFolder data-wpchill-folder attribute value.
 * @return {'all'|'uncategorized'|number} Parsed folder view.
 */
export function dropTargetView(datasetFolder) {
	return parseFolderView(datasetFolder);
}

/**
 * @param {'all'|'uncategorized'|number} view Parsed drop-target view.
 * @return {boolean} Whether the view can receive membership changes.
 */
export function isAssignableDropTarget(view) {
	if (view === FOLDER_VIEW_UNCATEGORIZED) {
		return true;
	}
	return typeof view === 'number' && Number.isInteger(view) && view > 0;
}

// The most files one move request carries (the server's bound per request).
export const MOVE_CHUNK_SIZE = 200;

/**
 * The requests that move every file of a drop or a menu choice (offload-audit
 * ticket 15), at most MOVE_CHUNK_SIZE files each: the server files them, then
 * a storage folder's files go to its storage (one file in the request,
 * several in the background queue). Each reply is
 * `{ moved, skipped, folder_id, undo, storage? }`.
 *
 * @param {{ objectIds: number[], targetView: 'all'|'uncategorized'|number }} args Drop payload.
 * @return {Array<{ path: string, method: string, data: Object }>} The move requests; none for All or no files.
 */
export function moveFilesRequests({ objectIds, targetView }) {
	if (!Array.isArray(objectIds) || !isAssignableDropTarget(targetView)) {
		return [];
	}
	const requests = [];
	for (let at = 0; at < objectIds.length; at += MOVE_CHUNK_SIZE) {
		requests.push({
			path: `${MEMBERSHIPS_PATH}/move`,
			method: 'POST',
			data: {
				object_ids: objectIds.slice(at, at + MOVE_CHUNK_SIZE),
				folder_id:
					targetView === FOLDER_VIEW_UNCATEGORIZED ? 0 : targetView,
				object_type: OBJECT_TYPE_ATTACHMENT,
			},
		});
	}
	return requests;
}

/**
 * The replies of one move's requests as one: the files filed, every Undo
 * token, and what storage did.
 *
 * @param {Array} replies Move replies.
 * @return {{ moved: number[], undo: string[], storage: Array }} The move.
 */
export function mergeMoveReplies(replies) {
	const merged = { moved: [], undo: [], storage: [] };
	(Array.isArray(replies) ? replies : []).forEach((reply) => {
		if (Array.isArray(reply?.moved)) {
			merged.moved.push(...reply.moved);
		}
		if (typeof reply?.undo === 'string' && reply.undo !== '') {
			merged.undo.push(reply.undo);
		}
		if (Array.isArray(reply?.storage)) {
			merged.storage.push(...reply.storage);
		}
	});
	return merged;
}

/**
 * Undo of a move by the tokens its replies carried: the server puts each
 * file back where it was (and a storage folder's files back on its storage).
 *
 * @param {string[]} tokens The move's `undo` tokens.
 * @return {Array<{ path: string, method: string, data: Object }>} The Undo requests.
 */
export function undoMoveRequests(tokens) {
	return (Array.isArray(tokens) ? tokens : []).map((token) => ({
		path: `${MEMBERSHIPS_PATH}/undo`,
		method: 'POST',
		data: { token },
	}));
}

/**
 * The replies of an Undo's requests as one: what storage did.
 *
 * @param {Array} replies Undo replies.
 * @return {Array} Their `storage` entries.
 */
export function undoStorage(replies) {
	return (Array.isArray(replies) ? replies : []).flatMap((reply) =>
		Array.isArray(reply?.storage) ? reply.storage : []
	);
}

/**
 * @param {unknown} nodes Media folder tree nodes.
 * @param {number}  depth Their depth.
 * @return {Array<{ view: number, label: string, depth: number }>} Folders in tree order.
 */
function folderTargets(nodes, depth) {
	return (Array.isArray(nodes) ? nodes : []).flatMap((node) => [
		{ view: Number(node.id), label: String(node.name ?? ''), depth },
		...folderTargets(node.children, depth + 1),
	]);
}

/**
 * Where "Move to folder" can send files: Unfiled, then every media folder.
 *
 * @param {Array} tree REST media folder tree.
 * @return {Array<{ view: 'uncategorized'|number, label: string, depth: number }>} Menu entries.
 */
export function moveTargets(tree) {
	return [
		{
			view: FOLDER_VIEW_UNCATEGORIZED,
			label: folderViewLabel(FOLDER_VIEW_UNCATEGORIZED),
			depth: 0,
		},
		...folderTargets(tree, 0),
	];
}

/**
 * What the message after a move says.
 *
 * @param {Object}                       args            Inputs.
 * @param {number}                       args.count      Files moved.
 * @param {'all'|'uncategorized'|number} args.targetView Where they went.
 * @param {Array}                        args.tree       REST media folder tree.
 * @return {string} "3 files moved to “Weddings”".
 */
export function moveMessage({ count, targetView, tree }) {
	if (targetView === FOLDER_VIEW_UNCATEGORIZED) {
		return sprintf(
			/* translators: %d: number of files. */
			_n(
				'%d file moved to Unfiled',
				'%d files moved to Unfiled',
				count,
				'modula-best-grid-gallery'
			),
			count
		);
	}
	const path = folderPath(tree, targetView);
	if (!path) {
		return sprintf(
			/* translators: %d: number of files. */
			_n('%d file moved', '%d files moved', count, 'modula-best-grid-gallery'),
			count
		);
	}
	return sprintf(
		/* translators: 1: number of files, 2: media folder name. */
		_n(
			'%1$d file moved to “%2$s”',
			'%1$d files moved to “%2$s”',
			count,
			'modula-best-grid-gallery'
		),
		count,
		String(path[path.length - 1].name ?? '')
	);
}

/**
 * @param {{ currentView: 'all'|'uncategorized'|number, targetView: 'all'|'uncategorized'|number }} args Views.
 * @return {boolean} Whether the current filtered view should reload after the move.
 */
export function shouldRefreshAfterMove({ currentView, targetView }) {
	return currentView !== FOLDER_VIEW_ALL && currentView !== targetView;
}

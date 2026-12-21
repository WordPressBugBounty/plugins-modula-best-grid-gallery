/**
 * Requests in a host's folder scope (ADR 0061). The folder requests are the
 * Media Library's (`folderTreeCrud`, `folderTreeDrag`) with the scope added;
 * moves and their Undo are the scope's own routes. Pure: no requests sent.
 */
import apiFetch from '@wordpress/api-fetch';
import { __, _n, sprintf } from '@wordpress/i18n';
import { folderNameList } from './folderNameList';
import { FOLDER_VIEW_UNCATEGORIZED } from './mediaLibraryView';

const MEMBERSHIPS_PATH = '/wpchill-folders/v1/memberships';

/**
 * @param {{ path: string }} request An apiFetch request of the library's REST.
 * @param {string}           scopeId The folder scope.
 * @return {{ path: string }} The same request inside the scope.
 */
export function scopedRequest(request, scopeId) {
	const separator = request.path.includes('?') ? '&' : '?';
	return {
		...request,
		path: `${request.path}${separator}scope=${encodeURIComponent(scopeId)}`,
	};
}

/**
 * @param {string}                 scopeId
 * @param {number[]}               objectIds  The host's object ids.
 * @param {'uncategorized'|number} targetView A folder of the scope, or Unfiled.
 * @return {{ path: string, method: string, data: Object }} apiFetch request.
 */
export function moveObjectsRequest(scopeId, objectIds, targetView) {
	return {
		path: `${MEMBERSHIPS_PATH}/move`,
		method: 'POST',
		data: {
			scope: scopeId,
			object_ids: objectIds,
			folder_id:
				targetView === FOLDER_VIEW_UNCATEGORIZED
					? 0
					: Number(targetView),
		},
	};
}

/**
 * @param {string} scopeId
 * @param {string} token   The Undo token a move returned.
 * @return {{ path: string, method: string, data: Object }} apiFetch request.
 */
export function undoObjectsMoveRequest(scopeId, token) {
	return {
		path: `${MEMBERSHIPS_PATH}/undo`,
		method: 'POST',
		data: { scope: scopeId, token },
	};
}

/**
 * @param {unknown} ids
 * @return {number[]} The positive integer ids in it.
 */
function idList(ids) {
	return Array.isArray(ids)
		? ids.map(Number).filter((id) => Number.isInteger(id) && id > 0)
		: [];
}

/**
 * @param {unknown} payload REST answer of a move.
 * @return {{ moved: number[], skipped: number[], undo: string|null }} The move's result.
 */
export function moveResult(payload) {
	return {
		moved: idList(payload?.moved),
		skipped: idList(payload?.skipped),
		undo:
			typeof payload?.undo === 'string' && payload.undo !== ''
				? payload.undo
				: null,
	};
}

/**
 * @param {unknown} payload REST answer of an Undo.
 * @return {{ restored: number[], skipped: number[] }} What went back, and what the host refused.
 */
export function undoResult(payload) {
	return {
		restored: idList(payload?.restored),
		skipped: idList(payload?.skipped),
	};
}

/**
 * Undo a move by the token it returned. Needs no mounted organizer, so a
 * host can offer Undo after its sidebar closed; the organizer's own
 * `undo()` sends the same request.
 *
 * @param {string} scopeId The folder scope.
 * @param {string} token   The `undo` a move reported.
 * @return {Promise<{ restored: number[], skipped: number[] }>} Rejects with the REST error.
 */
export async function undoObjectsMove(scopeId, token) {
	return undoResult(await apiFetch(undoObjectsMoveRequest(scopeId, token)));
}

/**
 * @param {Object}                               args
 * @param {number}                               args.count       Objects moved.
 * @param {{ singular: string, plural: string }} args.countLabel  The scope's noun.
 * @param {string}                               args.targetLabel The folder's name, or Unfiled.
 * @return {string} "3 books moved to “Novels”." for the status announcement.
 */
export function objectsMovedMessage({ count, countLabel, targetLabel }) {
	const noun = 1 === count ? countLabel.singular : countLabel.plural;
	return sprintf(
		/* translators: 1: how many, 2: what they are ("books"), 3: folder name. */
		_n(
			'%1$d %2$s moved to “%3$s”.',
			'%1$d %2$s moved to “%3$s”.',
			count,
			'modula-best-grid-gallery'
		),
		count,
		noun,
		targetLabel
	);
}

/**
 * @param {Object} node A folder node of the scope's tree.
 * @return {Object[]} The node and every folder under it.
 */
function subtreeNodes(node) {
	const children = Array.isArray(node.children) ? node.children : [];
	return [node, ...children.flatMap(subtreeNodes)];
}

/**
 * @param {Object[]} nodes    Folder nodes.
 * @param {number}   folderId The folder asked about.
 * @return {Object|null} Its node, or null.
 */
function findNode(nodes, folderId) {
	for (const node of nodes) {
		const found = subtreeNodes(node).find(
			(candidate) => Number(candidate.id) === folderId
		);
		if (found) {
			return found;
		}
	}
	return null;
}

/**
 * What deleting a folder takes with it, in the scope's words: its
 * subfolders, named by `folderNameList()`, and every object filed in them
 * (`filed_count`, which counts trashed ones too; `object_count` where the
 * tree has no such count).
 *
 * @param {Object}                               args
 * @param {Object[]}                             args.tree         The scope's folder tree.
 * @param {number}                               args.folderId     The folder to delete.
 * @param {string}                               args.name         Its name.
 * @param {{ singular: string, plural: string }} args.countLabel   What the scope holds.
 * @param {string}                               args.unfiledLabel The scope's name for Unfiled.
 * @return {string} The confirmation's message.
 */
export function deleteFolderMessage({
	tree,
	folderId,
	name,
	countLabel,
	unfiledLabel,
}) {
	const node = findNode(Array.isArray(tree) ? tree : [], Number(folderId));
	const nodes = node ? subtreeNodes(node) : [];
	const subfolderNames = nodes.slice(1).map((folder) => folder.name);
	const subfolders = subfolderNames.length;
	const filed = nodes.reduce(
		(sum, folder) =>
			sum + Number(folder.filed_count ?? folder.object_count ?? 0),
		0
	);

	const parts = [];
	if (subfolders > 0) {
		parts.push(
			sprintf(
				/* translators: 1: folder name, 2: how many folders inside it, 3: their names ("“2026” and “Ceremony”"). */
				_n(
					'Deletes “%1$s” and %2$d folder inside it: %3$s.',
					'Deletes “%1$s” and %2$d folders inside it: %3$s.',
					subfolders,
					'modula-best-grid-gallery'
				),
				name,
				subfolders,
				folderNameList(subfolderNames)
			)
		);
	}
	parts.push(
		0 === filed
			? sprintf(
					/* translators: %s: what the scope holds, plural ("books"). */
					__('No %s are filed in it.', 'modula-best-grid-gallery'),
					countLabel.plural
				)
			: sprintf(
					/* translators: 1: how many, 2: what they are ("books"), 3: the name of the row of objects in no folder. */
					_n(
						'%1$d %2$s returns to “%3$s”.',
						'%1$d %2$s return to “%3$s”.',
						filed,
						'modula-best-grid-gallery'
					),
					filed,
					1 === filed ? countLabel.singular : countLabel.plural,
					unfiledLabel
				)
	);
	return parts.join(' ');
}

/**
 * @return {string} The announcement after an Undo.
 */
export function objectsRestoredMessage() {
	return __('Put back where they were.', 'modula-best-grid-gallery');
}

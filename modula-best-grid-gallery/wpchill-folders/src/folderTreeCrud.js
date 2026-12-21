/**
 * Pure request builders and view helpers for media folder tree CRUD.
 */

import { __, _n, sprintf } from '@wordpress/i18n';
import { folderNameList } from './folderNameList';
import {
	FOLDER_VIEW_ALL,
	FOLDER_VIEW_UNCATEGORIZED,
	parseFolderView,
	parseLibraryView,
} from './mediaLibraryView';

const FOLDERS_COLLECTION_PATH = '/wpchill-folders/v1/folders';

/**
 * @param {unknown} raw Raw media folder name.
 * @return {string} Trimmed name, or empty string if not usable.
 */
export function trimmedFolderName(raw) {
	if (typeof raw !== 'string') {
		return '';
	}

	return raw.trim();
}

/**
 * @param {unknown} selectedView Current media folder view.
 * @return {number|null} Parent media folder id, or null for a root folder.
 */
export function parentIdForCreate(selectedView) {
	const parsed = parseFolderView(selectedView);
	if (parsed === FOLDER_VIEW_ALL || parsed === FOLDER_VIEW_UNCATEGORIZED) {
		return null;
	}

	return parsed;
}

/**
 * A local media folder. A folder on a storage connection is built by
 * storage's `folderCreateField` entry (storage/storageFolderCreate.js).
 *
 * @param {Object}  args            Create args.
 * @param {unknown} args.name       Media folder name.
 * @param {unknown} [args.parentId] Parent media folder id or view.
 * @return {{path: string, method: string, data: Object}} apiFetch request.
 */
export function createFolderRequest({ name, parentId } = {}) {
	const data = { name: trimmedFolderName(name) };
	const parent = parentIdForCreate(parentId);

	if (parent !== null) {
		data.parent_id = parent;
	}

	return {
		path: FOLDERS_COLLECTION_PATH,
		method: 'POST',
		data,
	};
}

/**
 * @param {Object}  args      Rename args.
 * @param {unknown} args.id   Media folder id.
 * @param {unknown} args.name Media folder name.
 * @return {{path: string, method: string, data: Object}} apiFetch request.
 */
export function renameFolderRequest({ id, name } = {}) {
	return {
		path: `${FOLDERS_COLLECTION_PATH}/${Number(id)}`,
		method: 'PATCH',
		data: { name: trimmedFolderName(name) },
	};
}

/**
 * @param {Object}  args    Delete args.
 * @param {unknown} args.id Media folder id.
 * @return {{path: string, method: string}} apiFetch request.
 */
export function deleteFolderRequest({ id } = {}) {
	return {
		path: `${FOLDERS_COLLECTION_PATH}/${Number(id)}`,
		method: 'DELETE',
	};
}

/**
 * The Undo token a media folder delete returned: only a local media folder
 * gets one, and none when the server could not keep it.
 *
 * @param {unknown} reply The delete's reply.
 * @return {string|null} The token, or null when no Undo is offered.
 */
export function deleteUndoToken(reply) {
	const token = reply?.undo;
	return typeof token === 'string' && token !== '' ? token : null;
}

/**
 * @param {string} token The token a delete returned.
 * @return {{path: string, method: string, data: {token: string}}} apiFetch request putting the folder back.
 */
export function restoreFolderRequest(token) {
	return {
		path: `${FOLDERS_COLLECTION_PATH}/restore`,
		method: 'POST',
		data: { token },
	};
}

/**
 * @return {{path: string, method: string}} apiFetch request to refetch the tree.
 */
export function treeRequest() {
	return {
		path: `${FOLDERS_COLLECTION_PATH}/tree`,
		method: 'GET',
	};
}

/**
 * @param {unknown} value Raw count.
 * @return {number} Non-negative integer media folder count.
 */
export function mediaFolderCount(value) {
	const n = Number(value);
	if (!Number.isFinite(n) || n < 0) {
		return 0;
	}

	return Math.floor(n);
}

/**
 * Unwrap GET /folders/tree. Sidebar state keeps a tree array.
 *
 * @param {unknown} data REST body.
 * @return {{ tree: Array, allCount: number, uncategorizedCount: number, favoritesCount: number }}
 */
export function unwrapTreeResponse(data) {
	if (Array.isArray(data)) {
		return {
			tree: data,
			allCount: 0,
			uncategorizedCount: 0,
			favoritesCount: 0,
		};
	}

	if (data && typeof data === 'object' && Array.isArray(data.tree)) {
		return {
			tree: data.tree,
			allCount: mediaFolderCount(data.all_count),
			uncategorizedCount: mediaFolderCount(data.uncategorized_count),
			favoritesCount: mediaFolderCount(data.favorites_count),
		};
	}

	return {
		tree: [],
		allCount: 0,
		uncategorizedCount: 0,
		favoritesCount: 0,
	};
}

/**
 * @param {unknown} node     Tree node.
 * @param {number}  folderId Media folder id.
 * @return {unknown|null} Matching node, or null.
 */
function findFolderNode(node, folderId) {
	if (!node || typeof node !== 'object') {
		return null;
	}

	if (Number(node.id) === folderId) {
		return node;
	}

	const children = Array.isArray(node.children) ? node.children : [];
	for (const child of children) {
		const found = findFolderNode(child, folderId);
		if (found) {
			return found;
		}
	}

	return null;
}

/**
 * @param {unknown} node Tree node.
 * @return {number[]} Media folder id plus descendant ids.
 */
function collectIdsFromNode(node) {
	if (!node || typeof node !== 'object') {
		return [];
	}

	const ids = [Number(node.id)];
	const children = Array.isArray(node.children) ? node.children : [];
	for (const child of children) {
		ids.push(...collectIdsFromNode(child));
	}

	return ids;
}

/**
 * @param {unknown} tree     REST media folder tree.
 * @param {unknown} folderId Media folder id.
 * @return {number[]} That id plus descendant ids, or empty if not found.
 */
export function collectFolderAndDescendantIds(tree, folderId) {
	const found = findFolderInTree(tree, folderId);
	return found ? collectIdsFromNode(found) : [];
}

/**
 * @param {unknown} tree     REST media folder tree.
 * @param {unknown} folderId Media folder id.
 * @return {Object|null} The folder's node, or null if not found.
 */
function findFolderInTree(tree, folderId) {
	const id = Number(folderId);
	if (!Number.isInteger(id) || id <= 0) {
		return null;
	}

	const nodes = Array.isArray(tree) ? tree : [];
	for (const node of nodes) {
		const found = findFolderNode(node, id);
		if (found) {
			return found;
		}
	}

	return null;
}

/**
 * @param {Object} node Tree node.
 * @return {string[]} The names of every folder under it, in tree order.
 */
function descendantNames(node) {
	const children = Array.isArray(node.children) ? node.children : [];
	return children.flatMap((child) => [
		String(child.name ?? ''),
		...descendantNames(child),
	]);
}

/**
 * The delete confirmation's message for a media folder, in the Media
 * Library sidebar and the Folders workspace alike. Deleting a folder
 * deletes its whole subtree, so the subfolders are named by the rule host
 * scopes use (`folderNameList()`).
 *
 * @param {Object}  args
 * @param {unknown} args.tree     REST media folder tree.
 * @param {unknown} args.folderId The folder to delete.
 * @param {string}  args.name     Its name.
 * @return {string} The confirmation's message.
 */
export function deleteMediaFolderMessage({ tree, folderId, name }) {
	const node = findFolderInTree(tree, folderId);
	const subfolderNames = node ? descendantNames(node) : [];
	if (0 === subfolderNames.length) {
		return __(
			'Its files stay in the Media Library under Unfiled.',
			'modula-best-grid-gallery'
		);
	}

	return sprintf(
		/* translators: 1: media folder name, 2: how many folders inside it, 3: their names ("“2026” and “Ceremony”"). */
		_n(
			'Deletes “%1$s” and %2$d folder inside it: %3$s. Their files stay in the Media Library under Unfiled.',
			'Deletes “%1$s” and %2$d folders inside it: %3$s. Their files stay in the Media Library under Unfiled.',
			subfolderNames.length,
			'modula-best-grid-gallery'
		),
		name,
		subfolderNames.length,
		folderNameList(subfolderNames)
	);
}

/**
 * @param {string} name The deleted media folder's name.
 * @return {string} The toast after a delete.
 */
export function deletedMediaFolderMessage(name) {
	return sprintf(
		/* translators: %s: media folder name. */
		__('“%s” was deleted.', 'modula-best-grid-gallery'),
		name
	);
}

/**
 * The toast after Undo of a media folder delete, from the restore's reply:
 * what came back and, by name or count, what did not.
 *
 * @param {Object}   reply                      The restore route's reply.
 * @param {string}   reply.name                 The deleted folder's name.
 * @param {?number}  reply.folder_id            The folder, when it is back.
 * @param {boolean}  reply.complete             False when a folder or a file could not be put back.
 * @param {boolean}  reply.at_top_level         Its parent was deleted since.
 * @param {string[]} reply.folders_not_restored Names of the folders not back.
 * @param {number[]} reply.files_moved          Files filed elsewhere since, left there.
 * @param {number[]} reply.files_gone           Files deleted or trashed since.
 * @param {number[]} reply.files_not_restored   Files not put back in their folder.
 * @return {{message: string, tone: 'success'|'error'}} The toast.
 */
export function folderRestoreMessage(reply) {
	const name = String(reply?.name ?? '');
	if (!reply?.folder_id) {
		return {
			message: sprintf(
				/* translators: %s: media folder name. */
				__('“%s” could not be put back.', 'modula-best-grid-gallery'),
				name
			),
			tone: 'error',
		};
	}

	const missingFolders = reply.folders_not_restored ?? [];
	const notes = [
		missingFolders.length > 0
			? sprintf(
					/* translators: 1: media folder name, 2: the folders not back ("“2026” and “Ceremony”"). */
					__('“%1$s” is back, without %2$s.', 'modula-best-grid-gallery'),
					name,
					folderNameList(missingFolders)
				)
			: sprintf(
					/* translators: %s: media folder name. */
					__('“%s” is back.', 'modula-best-grid-gallery'),
					name
				),
	];
	if (reply.at_top_level) {
		notes.push(
			__(
				'Its parent folder was deleted, so it is at the top level.',
				'modula-best-grid-gallery'
			)
		);
	}
	const counts = [
		[
			reply.files_not_restored,
			/* translators: %d: number of files. */
			_n(
				'%d file could not be put back in its folder.',
				'%d files could not be put back in their folders.',
				reply.files_not_restored?.length ?? 0,
				'modula-best-grid-gallery'
			),
		],
		[
			reply.files_moved,
			/* translators: %d: number of files. */
			_n(
				'%d file stays in the folder it was moved to.',
				'%d files stay in the folders they were moved to.',
				reply.files_moved?.length ?? 0,
				'modula-best-grid-gallery'
			),
		],
		[
			reply.files_gone,
			/* translators: %d: number of files. */
			_n(
				'%d file was deleted or trashed since.',
				'%d files were deleted or trashed since.',
				reply.files_gone?.length ?? 0,
				'modula-best-grid-gallery'
			),
		],
	];
	for (const [files, text] of counts) {
		if ((files?.length ?? 0) > 0) {
			notes.push(sprintf(text, files.length));
		}
	}

	return {
		message: notes.join(' '),
		tone: reply.complete ? 'success' : 'error',
	};
}

/**
 * The view after Undo of a delete: the one open before the delete when the
 * delete moved the view away from it and nothing was chosen since.
 *
 * @param {Object}  args
 * @param {unknown} args.currentView The view open now.
 * @param {unknown} args.viewBefore  The view open when the folder was deleted.
 * @param {unknown} args.viewAfter   The view the delete opened.
 * @return {unknown} The view to open.
 */
export function viewAfterFolderRestore({ currentView, viewBefore, viewAfter }) {
	return currentView === viewAfter ? viewBefore : currentView;
}

/**
 * @param {unknown} selectedView Current media folder view.
 * @param {unknown} deletedId    Deleted media folder id.
 * @param {unknown} tree         REST media folder tree.
 * @return {'all'|'uncategorized'|'favorites'|number} Next view after delete.
 */
export function viewAfterDeletingFolder(selectedView, deletedId, tree) {
	const parsed = parseLibraryView(selectedView);
	if (typeof parsed !== 'number') {
		return parsed;
	}

	if (Number(parsed) === Number(deletedId)) {
		return FOLDER_VIEW_ALL;
	}

	const removed = collectFolderAndDescendantIds(tree, deletedId);
	if (removed.includes(parsed)) {
		return FOLDER_VIEW_ALL;
	}

	return parsed;
}

/**
 * @param {unknown} error    apiFetch or thrown error.
 * @param {string}  fallback Message when the error has no usable string.
 * @return {string} User-facing error message.
 */
export function restErrorMessage(error, fallback) {
	if (
		error &&
		typeof error === 'object' &&
		typeof error.message === 'string'
	) {
		return error.message;
	}

	if (typeof error === 'string') {
		return error;
	}

	return fallback;
}

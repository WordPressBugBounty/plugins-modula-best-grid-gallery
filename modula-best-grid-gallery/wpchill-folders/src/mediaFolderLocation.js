/**
 * Media folder location helpers for attachment details.
 */

import {
	assignMembershipRequest,
	unassignMembershipRequest,
} from './attachmentAssign';

export const LOCATION_FIELD_ID = 'wpchill_folder_location';

/**
 * @param {unknown} raw Select value.
 * @return {null|number} Folder id or null for Uncategorized.
 */
export function parseLocationValue(raw) {
	if (raw === null || raw === undefined || raw === '') {
		return null;
	}
	const value = String(raw).trim().toLowerCase();
	if (value === 'uncategorized' || value === '0') {
		return null;
	}
	if (/^[1-9]\d*$/.test(value)) {
		return Number(value);
	}
	return null;
}

/**
 * @param {{ objectId: number, folderId: number|null }} args Args.
 * @return {{ path: string, method: string, data: Object }} Membership request.
 */
export function locationChangeRequest({ objectId, folderId }) {
	if (folderId === null || folderId === undefined) {
		return unassignMembershipRequest({ objectId });
	}
	return assignMembershipRequest({ folderId, objectId });
}

/**
 * Flatten a nested folder tree into the media folder field's options, in the
 * order and with the depth `Attachment_Location::options_from_tree()` prints
 * them: each folder, then its children one level deeper. The label is the
 * plain name; the depth carries the nesting.
 *
 * @param {unknown} tree      Nested folder nodes.
 * @param {number}  [depth=0] Nesting depth.
 * @return {Array<{ value: string, label: string, depth: number }>} Options (without Unfiled).
 */
export function folderOptionsFromTree(tree, depth = 0) {
	const nodes = Array.isArray(tree) ? tree : [];
	const out = [];
	nodes.forEach((node) => {
		if (!node || typeof node !== 'object') {
			return;
		}
		const id = Number(node.id);
		if (!Number.isInteger(id) || id <= 0) {
			return;
		}
		out.push({
			value: String(id),
			label: String(node.name || ''),
			depth,
		});
		if (Array.isArray(node.children) && node.children.length) {
			out.push(...folderOptionsFromTree(node.children, depth + 1));
		}
	});
	return out;
}

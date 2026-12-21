/**
 * The storage flag and storage view ids as the free organizer reads them:
 * whether boot data turns storage on, which source groups it lists, and
 * whether a view names a source group, a bucket prefix or a
 * storage-residence folder. Pure; no request and no storage UI, so the
 * organizer's sidebars can tell a storage view apart without compiling
 * storage (ADR 0062, part 6). sourceGroups.js re-exports these.
 */

/**
 * Host storage entitlement from boot data.
 * wp_localize_script stringifies PHP true to "1".
 *
 * @param {unknown} storage Boot storage flag.
 * @return {boolean} Whether storage UI and source groups are on.
 */
export function isStorageEnabled(storage) {
	return storage === true || storage === 1 || storage === '1';
}

/**
 * @param {{ storage?: unknown, sourceGroups?: unknown }} [args] Boot data.
 * @return {Array<{ id: string, label: string }>} Groups shown in the sidebar.
 */
export function visibleSourceGroups({ storage, sourceGroups } = {}) {
	if (!isStorageEnabled(storage)) {
		return [];
	}
	if (!Array.isArray(sourceGroups)) {
		return [];
	}

	return sourceGroups
		.filter(
			(group) =>
				group &&
				typeof group.id === 'string' &&
				group.id !== '' &&
				typeof group.label === 'string'
		)
		.map((group) => ({
			id: group.id,
			label: group.label,
		}));
}

/**
 * @param {unknown}               view   Selected view.
 * @param {Array<{ id: string }>} groups Visible source groups.
 * @return {{ groupId: string, parentKey: string }|null} Parsed storage view, or null.
 */
export function parseSourceGroupView(view, groups) {
	if (typeof view !== 'string' || !Array.isArray(groups)) {
		return null;
	}

	for (const group of groups) {
		if (!group || typeof group.id !== 'string' || group.id === '') {
			continue;
		}
		if (view === group.id) {
			return { groupId: group.id, parentKey: '' };
		}
		const token = `${group.id}::`;
		if (view.startsWith(token)) {
			return {
				groupId: group.id,
				parentKey: view.slice(token.length),
			};
		}
	}

	return null;
}

/**
 * @param {unknown} view           Selected view.
 * @param {unknown} sourceChildren Loaded source-group children by group id.
 * @return {boolean} Whether the view is a storage-residence media folder.
 */
export function isStorageResidenceFolderView(view, sourceChildren) {
	const folderId = Number(view);
	if (!Number.isInteger(folderId) || folderId <= 0) {
		return false;
	}
	if (!sourceChildren || typeof sourceChildren !== 'object') {
		return false;
	}

	for (const groupMap of Object.values(sourceChildren)) {
		if (!groupMap || typeof groupMap !== 'object') {
			continue;
		}
		for (const nodes of Object.values(groupMap)) {
			if (!Array.isArray(nodes)) {
				continue;
			}
			if (
				nodes.some(
					(node) =>
						node &&
						node.kind === 'folder' &&
						Number(node.folderId) === folderId
				)
			) {
				return true;
			}
		}
	}

	return false;
}

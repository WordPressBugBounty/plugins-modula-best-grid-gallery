/**
 * What the admin-ui Tree draws for each sidebar model row, shared by the
 * Media Library sidebar, the media modal folder column and the Folders
 * workspace: the row's icon (a media folder's in its colour) and its mark (a
 * host row's mark, or a `rowMark` entry's: storage's Transferring, Unfinished
 * and Ingested tags and its rows' icons, paid-code-to-pro 29).
 */
import { Tag } from './design-system';
import { SidebarIcon, hasSidebarIcon } from './sidebarIcons';
import { slotRegistry } from './slotRegistry';

// The decorative icon of each kind of row the organizer builds.
const ROW_ICONS = {
	all: 'all',
	unfiled: 'unfiled',
	favorites: 'star',
	folder: 'folder',
	'host-row': 'stack',
	// A folder being named in place is drawn as the folder it will be.
	draft: 'folder',
};

/**
 * @param {{ label: string, icon?: string }} mark A host row's or `rowMark` entry's mark.
 * @return {import('@wordpress/element').JSX.Element} The mark, named by its label.
 */
function HostMark({ mark }) {
	if (hasSidebarIcon(mark.icon)) {
		return (
			<span
				className="wpchill-folders-sidebar__mark"
				role="img"
				aria-label={mark.label}
			>
				<SidebarIcon name={mark.icon} size={14} />
			</span>
		);
	}
	return <Tag>{mark.label}</Tag>;
}

/**
 * @param {Object}   row     Sidebar model row.
 * @param {Object[]} entries `rowMark` entries.
 * @return {import('@wordpress/element').JSX.Element|null} The row's mark, if any: the first entry's that gives one.
 */
function rowMark(row, entries) {
	for (const entry of entries) {
		const mark = typeof entry.mark === 'function' ? entry.mark(row) : null;
		if (mark) {
			return <HostMark mark={mark} />;
		}
	}
	if (row.kind === 'host-row' && row.mark) {
		return <HostMark mark={row.mark} />;
	}
	return null;
}

/**
 * @param {Object}   row     Sidebar model row.
 * @param {Object[]} entries `rowMark` entries.
 * @return {string|null} The icon of the row's kind, the organizer's or an entry's.
 */
function rowIcon(row, entries) {
	if (ROW_ICONS[row.kind]) {
		return ROW_ICONS[row.kind];
	}
	for (const entry of entries) {
		const icon = typeof entry.icon === 'function' ? entry.icon(row) : null;
		if (icon) {
			return icon;
		}
	}
	return null;
}

/**
 * @param {Array}    rows      Sidebar model rows.
 * @param {Object[]} [entries] `rowMark` entries; the page's by default.
 * @return {Array} admin-ui Tree items.
 */
export function sidebarTreeItems(
	rows,
	entries = slotRegistry().entries('rowMark')
) {
	return rows.map((row) => {
		const icon = row.plain ? null : rowIcon(row, entries);
		return {
			...row,
			icon: icon ? <SidebarIcon name={icon} color={row.color} /> : null,
			mark: rowMark(row, entries),
			children: row.children
				? sidebarTreeItems(row.children, entries)
				: undefined,
		};
	});
}

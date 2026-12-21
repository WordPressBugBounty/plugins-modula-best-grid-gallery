/**
 * The Folders workspace sidebar: New folder, the media folder search and the
 * sections of the shared sidebar model (`workspaceSidebarSections`) drawn as
 * admin-ui trees, with the same row menus as the Media Library sidebar.
 * The page owns the data, the requests and what a drop does; this draws it.
 */
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import {
	Button,
	SearchField,
	SectionHeading,
	Spinner,
	Tree,
} from './design-system';
import {
	SIDEBAR_SECTION_FOLDERS,
	SIDEBAR_SECTION_LIBRARY,
	countSidebarRows,
} from './mediaLibrarySidebarModel';
import { useSidebarRowMenu } from './SidebarRowMenu';
import { SidebarIcon } from './sidebarIcons';
import { sidebarTreeItems } from './sidebarTreeItems';
import { folderSearchMessage } from './treeSearch';

/**
 * @param {Object}                    props
 * @param {Array}                     props.sections       `workspaceSidebarSections`.
 * @param {'loading'|'ready'|'error'} props.status         Media folder tree load.
 * @param {number}                    props.folderCount    Media folders before the search.
 * @param {string}                    props.query          Media folder search.
 * @param {Function}                  props.onQueryChange
 * @param {Function}                  props.onNewFolder
 * @param {Object}                    props.rowMenuActions `RowMenuActions` for `rowMenuGroups`.
 * @param {Object}                    props.treeProps      Shared admin-ui Tree props: currentId, onSelect, expansion, drag and drop.
 * @param {import('react').ReactNode} [props.children]     Panels under the trees (collections, discovery, importers).
 * @return {import('@wordpress/element').JSX.Element} Sidebar.
 */
export default function FolderTree({
	sections,
	status,
	folderCount,
	query,
	onQueryChange,
	onNewFolder,
	rowMenuActions,
	treeProps,
	children = null,
}) {
	const [openSections, setOpenSections] = useState({});
	const rowMenuTreeProps = useSidebarRowMenu(rowMenuActions);

	const foldersSection = sections.find(
		(section) => section.id === SIDEBAR_SECTION_FOLDERS
	);
	const searching = query.trim() !== '';

	/**
	 * @return {import('@wordpress/element').JSX.Element|null} Loading, error or empty state of the folders section.
	 */
	const folderStatus = () => {
		if (status === 'loading') {
			return (
				<div
					className="wpchill-folders-workspace-nav__status"
					role="status"
				>
					<Spinner size={16} />
					<span>
						{__('Loading media folders…', 'modula-best-grid-gallery')}
					</span>
				</div>
			);
		}
		if (status !== 'ready') {
			return null;
		}
		if (folderCount === 0) {
			return (
				<p className="wpchill-folders-workspace-nav__status">
					{__('No media folders yet.', 'modula-best-grid-gallery')}
				</p>
			);
		}
		if (foldersSection.items.length === 0) {
			return (
				<p className="wpchill-folders-workspace-nav__status">
					{__('No folders match.', 'modula-best-grid-gallery')}
				</p>
			);
		}
		return null;
	};

	const renderSection = (section) => {
		const sectionTree = (
			<Tree
				label={section.label ?? __('Library', 'modula-best-grid-gallery')}
				items={sidebarTreeItems(section.items)}
				expandedIds={section.expandedIds}
				{...rowMenuTreeProps}
				{...treeProps}
			/>
		);
		if (section.id === SIDEBAR_SECTION_LIBRARY) {
			return (
				<div
					key={section.id}
					className="wpchill-folders-workspace-nav__library"
				>
					{sectionTree}
				</div>
			);
		}
		const isOpen = openSections[section.id] !== false;
		const contentId = `wpchill-folders-workspace-section-${section.id}`;
		return (
			<div
				key={section.id}
				className="wpchill-folders-workspace-nav__section"
			>
				<SectionHeading
					label={section.label}
					count={section.count}
					open={isOpen}
					onToggle={(open) =>
						setOpenSections((prev) => ({
							...prev,
							[section.id]: open,
						}))
					}
					controls={contentId}
				/>
				<div id={contentId} hidden={!isOpen}>
					{section.id === SIDEBAR_SECTION_FOLDERS
						? folderStatus()
						: null}
					{section.items.length > 0 ? sectionTree : null}
				</div>
			</div>
		);
	};

	return (
		<aside
			className="wpchill-folders-workspace-nav"
			aria-label={__('Folders', 'modula-best-grid-gallery')}
		>
			<div className="wpchill-folders-workspace-nav__toolbar">
				<Button
					variant="secondary"
					icon={<SidebarIcon name="new-folder" />}
					onClick={onNewFolder}
				>
					{__('New folder', 'modula-best-grid-gallery')}
				</Button>
				<SearchField
					label={__('Search media folders', 'modula-best-grid-gallery')}
					placeholder={__('Search media folders', 'modula-best-grid-gallery')}
					value={query}
					onChange={onQueryChange}
					resultCount={
						searching
							? countSidebarRows(foldersSection.items)
							: null
					}
					resultMessage={folderSearchMessage}
				/>
			</div>
			{sections.map(renderSection)}
			{children}
		</aside>
	);
}

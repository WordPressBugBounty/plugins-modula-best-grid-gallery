/**
 * One section of an organizer sidebar as the sidebar model built it: the
 * library rows (no heading), or a heading over a tree, with a host section's
 * search, its locked upsell or its loading state. Shared by the Media
 * Library sidebar and the organizer sidebar of a folder scope; the sidebar
 * owns the data, what is open and what a choice or a drop does.
 */
import { __, sprintf } from '@wordpress/i18n';
import {
	Button,
	SearchField,
	SectionHeading,
	Spinner,
	Tree,
} from './design-system';
import { SIDEBAR_SECTION_LIBRARY } from './mediaLibrarySidebarModel';
import { hostSearchMessage } from './hostSlots';
import { sidebarTreeItems } from './sidebarTreeItems';

/**
 * @param {Object} section Sidebar model section of a locked host section.
 * @return {import('@wordpress/element').JSX.Element|null} What the paid version adds and the upsell link; either may be absent.
 */
function lockedSectionUpsell(section) {
	if (!section.description && !section.upsellUrl) {
		return null;
	}
	return (
		<>
			{section.description ? (
				<p className="wpchill-folders-sidebar__status">
					{section.description}
				</p>
			) : null}
			{section.upsellUrl ? (
				<div className="wpchill-folders-sidebar__status">
					<Button
						variant="secondary"
						href={section.upsellUrl}
						target="_blank"
						rel="noopener noreferrer"
					>
						{__('Learn more', 'modula-best-grid-gallery')}
					</Button>
				</div>
			) : null}
		</>
	);
}

/**
 * @param {Object} section Sidebar model section of a host.
 * @return {import('@wordpress/element').JSX.Element|null} The locked upsell, or the loading state, of a host section.
 */
function hostSectionStatus(section) {
	if (section.locked) {
		return lockedSectionUpsell(section);
	}
	if (section.loading) {
		return (
			<div className="wpchill-folders-sidebar__status" role="status">
				<Spinner size={16} />
				<span>{__('Loading…', 'modula-best-grid-gallery')}</span>
			</div>
		);
	}
	return null;
}

/**
 * @param {Object} section Sidebar model section of a host.
 * @return {import('@wordpress/element').JSX.Element|null} Under a bounded default list: how much of the section it shows.
 */
function hostSectionBounds(section) {
	if (!section.bounded) {
		return null;
	}
	const { shown, total } = section.bounded;
	return (
		<p className="wpchill-folders-sidebar__status">
			{section.search
				? sprintf(
						/* translators: 1: rows shown, 2: rows in the section. */
						__(
							'Showing %1$d of %2$d. Search to find the others.',
							'modula-best-grid-gallery'
						),
						shown,
						total
					)
				: sprintf(
						/* translators: 1: rows shown, 2: rows in the section. */
						__('Showing %1$d of %2$d.', 'modula-best-grid-gallery'),
						shown,
						total
					)}
		</p>
	);
}

/**
 * A host section's own search: the field, and how many rows match in a
 * live region that stays mounted so each new count is announced.
 *
 * @param {Object}   props
 * @param {Object}   props.section  Sidebar model section of a host that searches.
 * @param {Function} props.onSearch Receives `(sectionId, query)`.
 * @return {import('@wordpress/element').JSX.Element} The search above the section's rows.
 */
function HostSectionSearch({ section, onSearch }) {
	return (
		<div className="wpchill-folders-sidebar__host-search">
			<SearchField
				label={section.search.label}
				placeholder={section.search.label}
				value={section.search.query}
				onChange={(query) => onSearch(section.hostId, query)}
				resultCount={null}
			/>
			<p
				className="wpchill-folders-sidebar__host-search-count"
				role="status"
			>
				{hostSearchMessage(section.search.resultCount)}
			</p>
		</div>
	);
}

/**
 * @param {Object}                    props
 * @param {Object}                    props.section         Sidebar model section.
 * @param {boolean}                   [props.open]          Whether a headed section shows its content.
 * @param {Function}                  [props.onToggle]      Receives the next open state.
 * @param {import('react').ReactNode} [props.status]        Above the tree of a section that is not a host's (loading, empty).
 * @param {import('react').ReactNode} [props.footer]        Under the tree of a section that is not a host's (an organizer's folder status, after its fixed rows).
 * @param {import('react').ReactNode} [props.headingAction] A small control in a fixed slot before the heading's chevron (the organizer's Expand all); the chevron does not move.
 * @param {Function}                  [props.onSearch]      A host section's search: `(sectionId, query)`.
 * @param {Object}                    props.treeProps       Shared admin-ui Tree props: choosing, opening, menus, drag and drop.
 * @return {import('@wordpress/element').JSX.Element} The section.
 */
export default function SidebarSection({
	section,
	open = true,
	onToggle,
	status = null,
	footer = null,
	headingAction = null,
	onSearch,
	treeProps,
}) {
	const sectionTree = (
		<Tree
			label={section.label ?? __('Library', 'modula-best-grid-gallery')}
			items={sidebarTreeItems(section.items)}
			expandedIds={section.expandedIds}
			{...treeProps}
		/>
	);
	if (section.id === SIDEBAR_SECTION_LIBRARY) {
		return (
			<div className="wpchill-folders-sidebar__library">
				{sectionTree}
			</div>
		);
	}
	const contentId = `wpchill-folders-sidebar-section-${section.id}`;
	const heading = (
		<SectionHeading
			label={section.label}
			count={section.count}
			tag={section.tag ?? ''}
			plan={section.plan ?? ''}
			open={open}
			onToggle={onToggle}
			controls={contentId}
		/>
	);
	return (
		<div className="wpchill-folders-sidebar__section">
			{headingAction ? (
				<div className="wpchill-folders-sidebar__heading">
					{heading}
					<div className="wpchill-folders-sidebar__heading-action">
						{headingAction}
					</div>
				</div>
			) : (
				heading
			)}
			<div id={contentId} hidden={!open}>
				{section.search ? (
					<HostSectionSearch section={section} onSearch={onSearch} />
				) : null}
				{section.hostId ? hostSectionStatus(section) : status}
				{section.items.length > 0 ? sectionTree : null}
				{section.hostId ? hostSectionBounds(section) : footer}
			</div>
		</div>
	);
}

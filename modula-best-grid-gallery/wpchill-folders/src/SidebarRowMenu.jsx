import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import {
	Menu,
	MenuGroup,
	MenuItem,
	MenuSwatch,
	MenuSwatchRow,
} from './design-system';
import { rowMenuGroups } from './rowMenuGroups';
import { SidebarIcon } from './sidebarIcons';
import { useSlotEntries } from './slotRegistry';

/**
 * The admin-ui Tree props for a sidebar's row menus: each row's ⋮ menu with
 * what `rowMenuGroups` offers for the actions given, one menu open at a
 * time, opened from ⋮ (or Shift+F10) at the button, or by a right-click on
 * the row at the pointer. Spread them on every tree of the sidebar.
 *
 * @param {Object} actions `RowMenuActions` the sidebar can run.
 * @return {{ renderActions: Function, onRowContextMenu: Function }} Tree props.
 */
export function useSidebarRowMenu(actions) {
	// `{ rowId, point }`: the open menu, and where a right-click opened it.
	const [openMenu, setOpenMenu] = useState(null);
	// Menus of rows the organizer has none for, and folder items (ADR 0062, part 6).
	const entries = useSlotEntries('rowMenuGroup');

	const renderActions = (item, triggerProps) => {
		const groups = rowMenuGroups(item, actions, entries);
		if (groups.length === 0) {
			return null;
		}
		const isOpen = openMenu?.rowId === item.id;
		return (
			<SidebarRowMenu
				rowLabel={item.label}
				groups={groups}
				triggerProps={triggerProps}
				open={isOpen}
				point={isOpen ? openMenu.point : null}
				onOpenChange={(open) =>
					setOpenMenu(open ? { rowId: item.id, point: null } : null)
				}
			/>
		);
	};

	// The Tree asks only for a row that has a menu.
	const onRowContextMenu = (item, point) =>
		setOpenMenu({ rowId: item.id, point });

	return { renderActions, onRowContextMenu };
}

/**
 * A sidebar row's ⋮ menu (admin-ui Menu) for the groups `rowMenuGroups`
 * built. The tree hands over `triggerProps`, which keep the button out of
 * the tab order and let Shift+F10 open it from the row.
 *
 * @param {Object}                                  props
 * @param {string}                                  props.rowLabel     Names the menu ("Actions for Weddings").
 * @param {Array<{ label?: string, items: Array }>} props.groups       From `rowMenuGroups` or `collectionMenuGroups`; a group with `layout: 'swatches'` is one row of colour swatches.
 * @param {Object}                                  props.triggerProps From the admin-ui Tree.
 * @param {boolean}                                 props.open
 * @param {{ x: number, y: number }|null}           [props.point]      Where a right-click opened it; null at ⋮.
 * @param {Function}                                props.onOpenChange Receives the next open state.
 * @return {import('@wordpress/element').JSX.Element} Row menu.
 */
export default function SidebarRowMenu({
	rowLabel,
	groups,
	triggerProps,
	open,
	point = null,
	onOpenChange,
}) {
	/* translators: %s: sidebar row name, e.g. a media folder name. */
	const label = sprintf(__('Actions for %s', 'modula-best-grid-gallery'), rowLabel);

	return (
		<Menu
			open={open}
			onOpenChange={onOpenChange}
			label={label}
			// Under ⋮ it ends where the button ends; at a pointer it starts there.
			align={point ? 'start' : 'end'}
			anchorPoint={point}
			// The Media Library sidebar's rows scroll inside it; the menu
			// may reach past the sidebar's foot rather than stop at it, and
			// slides over its row rather than scroll when neither side has
			// room. Above, it stops at the scrolling part's top, or where
			// the host's stylesheet says (the Media Library page: the
			// admin bar's foot, never under the bar). In the media modal
			// it keeps to the folders column's top and foot instead: the
			// modal's tabs and toolbar paint over the column.
			boundary="window"
			trigger={(popoverProps) => (
				<button
					type="button"
					className="wpchill-folders-sidebar__row-menu"
					aria-label={label}
					{...popoverProps}
					{...triggerProps}
				>
					<SidebarIcon name="more" />
				</button>
			)}
		>
			{groups.map((group, index) => (
				<MenuGroup key={group.label || index} label={group.label}>
					{group.layout === 'swatches' ? (
						<MenuSwatchRow>
							{group.items.map((entry) => (
								<MenuSwatch
									key={entry.key}
									color={entry.swatch}
									label={entry.label}
									checked={entry.checked}
									onSelect={entry.onSelect}
								/>
							))}
						</MenuSwatchRow>
					) : (
						group.items.map((entry) => (
							<MenuItem
								key={entry.key}
								onSelect={entry.onSelect}
								destructive={entry.destructive}
								disabled={entry.disabled}
								description={entry.description}
							>
								{entry.label}
							</MenuItem>
						))
					)}
				</MenuGroup>
			))}
		</Menu>
	);
}

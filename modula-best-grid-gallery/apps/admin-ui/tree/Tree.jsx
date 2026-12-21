import { useId, useRef, useState } from '@wordpress/element';
import { ChevronRightIcon } from '../icons/icons';
import { itemIndex, treeKeyAction, treeKeyName, visibleRows } from './treeKeys';
import { TreeNameField } from './TreeNameField';
import { useTreeDrag } from './useTreeDrag';

/**
 * @typedef {Object} TreeItem
 * @property {string|number}             id           Unique in the tree.
 * @property {string}                    label        Row name.
 * @property {import('react').ReactNode} [icon]       Decorative icon before the label.
 * @property {number|string}             [count]      After the label; part of the row's name.
 * @property {import('react').ReactNode} [mark]       After the label (a bound mark); give it `role="img"` and `aria-label` to name it.
 * @property {TreeItem[]}                [children]   Nested rows; a row with children expands.
 * @property {boolean}                   [dropReady]  Faint ring while a drag that this row would take is under way; the caller sets it.
 * @property {'copy'}                    [dropEffect] A drop here adds rather than moves: drawn with a dashed ring; the pointer shows a copy when the drag allows one.
 */

// Marks the row menu trigger, so the tree takes its arrow keys too.
const TRIGGER_ATTRIBUTE = 'data-modula-tree-trigger';
const TRIGGER_PROPS = { tabIndex: -1, [TRIGGER_ATTRIBUTE]: 'true' };

// The row's end slot with its menu; the open menu renders inside it too.
const ACTIONS_SELECTOR = '.modula-admin-tree__actions';

// Keys that act on the row itself, never on a control inside it.
const ROW_ONLY_ACTIONS = ['choose', 'menu'];

/**
 * Navigable tree for an organizer sidebar (WAI-ARIA tree pattern): one tab
 * stop, Up and Down move, Right expands or enters, Left collapses or goes to
 * the parent, Home and End go to the ends, Enter or Space chooses, Shift+F10
 * or the menu key opens the row menu, and so does a right-click when the
 * caller handles `onRowContextMenu`. It knows nothing about what its rows
 * are or what is dragged onto them; the caller owns the rows, the current
 * row, which rows are open, and what a drop means (see `useTreeDrag` for the
 * drag props).
 *
 * @param {Object}     props
 * @param {string}     props.label              Accessible name of the tree.
 * @param {TreeItem[]} props.items
 * @param {string}     [props.currentId]        The current row (`aria-current="page"`).
 * @param {Function}   props.onSelect           Receives the chosen item.
 * @param {string[]}   [props.expandedIds]      Rows whose children show.
 * @param {Function}   [props.onExpandedChange] Receives `(id, open)`.
 * @param {Function}   [props.renderActions]    `(item, triggerProps)` → the row menu; spread `triggerProps` on its button (it keeps the button out of the tab order).
 * @param {Function}   [props.onRowContextMenu] `(item, { x, y })`: a right-click on a row with a menu, to open it at that point (window coordinates) in place of the browser's menu.
 * @param {string}     [props.editingId]        The row whose name is a text field.
 * @param {string}     [props.editLabel]        Accessible name and placeholder of that field ("Folder name").
 * @param {Function}   [props.onEditCommit]     Receives `(item, name)`.
 * @param {Function}   [props.onEditCancel]     Receives `(item)`.
 * @param {string}     [props.className]
 */
export function Tree({
	label,
	items,
	currentId = null,
	onSelect,
	expandedIds = [],
	onExpandedChange,
	renderActions,
	onRowContextMenu,
	editingId = null,
	editLabel = '',
	onEditCommit,
	onEditCancel,
	className = '',
	...dragOptions
}) {
	const treeRef = useRef(null);
	const idPrefix = `modula-admin-tree-${useId()}`;
	const [focusedId, setFocusedId] = useState(null);
	// Whether the latest press began in a row's menu slot. Every press
	// rewrites it, so a ⋮ press never holds back a later drag by the label.
	const isPressInActionsRef = useRef(false);
	const { rowDragProps, rowDragClassName } = useTreeDrag({
		...dragOptions,
		isPressOnControl: () => isPressInActionsRef.current,
	});
	const expanded = expandedIds.map(String);
	const rows = visibleRows(items, expanded);
	const itemsById = itemIndex(items);
	const tabStopId = tabStop(rows, focusedId, currentId);

	const treeItemElement = (id) =>
		Array.from(treeRef.current.querySelectorAll('[role="treeitem"]')).find(
			(treeItem) => treeItem.dataset.id === id
		);

	const setOpen = (id, open) => onExpandedChange?.(id, open);

	const runAction = {
		focus: (id) => treeItemElement(id)?.focus(),
		expand: (id) => setOpen(id, true),
		collapse: (id) => setOpen(id, false),
		choose: (id) => onSelect(itemsById.get(id)),
		menu: (id) =>
			treeItemElement(id)
				?.querySelector(`[${TRIGGER_ATTRIBUTE}]`)
				?.click(),
	};

	const onKeyDown = (event) => {
		const treeItem = event.target.closest('[role="treeitem"]');
		const isOnRow = event.target === treeItem;
		// A control inside the row (an open menu, the name field) keeps the
		// keys it handles; only the row and its menu trigger move the tree.
		const isTreeKey =
			isOnRow || event.target.hasAttribute(TRIGGER_ATTRIBUTE);
		if (!treeItem || !isTreeKey || event.defaultPrevented) {
			return;
		}
		const action = treeKeyAction(
			treeKeyName(event),
			treeItem.dataset.id,
			rows
		);
		if (
			null === action ||
			(!isOnRow && ROW_ONLY_ACTIONS.includes(action.type))
		) {
			return;
		}
		event.preventDefault();
		runAction[action.type](action.id);
	};

	// The open menu renders inside its row, and the name field is the user's
	// text: both keep the browser's own menu.
	const openRowMenuAtPointer = (event, item, hasMenu) => {
		const isInMenuOrNameField = Boolean(
			event.target.closest(
				'.modula-admin-tree__actions, .modula-admin-tree__name-field'
			)
		);
		if (!hasMenu || !onRowContextMenu || isInMenuOrNameField) {
			return;
		}
		event.preventDefault();
		onRowContextMenu(item, { x: event.clientX, y: event.clientY });
	};

	const onFocus = (event) => {
		const treeItem = event.target.closest('[role="treeitem"]');
		if (treeItem) {
			setFocusedId(treeItem.dataset.id);
		}
	};

	const renderItems = (list, level) =>
		list.map((item, position) => {
			const id = String(item.id);
			const children = item.children ?? [];
			const hasChildren = children.length > 0;
			const isOpen = hasChildren && expanded.includes(id);
			const isEditing = String(editingId) === id;
			const partId = (part) =>
				`${idPrefix}-${encodeURIComponent(id)}-${part}`;
			const nameParts = [
				isEditing ? null : partId('label'),
				item.mark ? partId('mark') : null,
				hasCount(item) ? partId('count') : null,
			].filter(Boolean);
			const actions = renderActions?.(item, TRIGGER_PROPS) ?? null;

			return (
				<li
					key={id}
					role="treeitem"
					data-id={id}
					className="modula-admin-tree__item"
					tabIndex={tabStopId === id ? 0 : -1}
					aria-level={level}
					aria-posinset={position + 1}
					aria-setsize={list.length}
					aria-expanded={hasChildren ? isOpen : undefined}
					aria-current={String(currentId) === id ? 'page' : undefined}
					aria-labelledby={nameParts.join(' ') || undefined}
				>
					{/* The row is chosen with the keyboard through the treeitem (see onKeyDown); the click is the pointer's way in. */}
					{/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
					<div
						className={[
							'modula-admin-tree__row',
							String(currentId) === id ? 'is-current' : '',
							item.dropReady ? 'is-drop-ready' : '',
							'copy' === item.dropEffect ? 'is-drop-copy' : '',
							rowDragClassName(id),
						]
							.filter(Boolean)
							.join(' ')}
						style={{ '--modula-admin-tree-depth': level - 1 }}
						onMouseDown={(event) => {
							isPressInActionsRef.current = Boolean(
								event.target.closest(ACTIONS_SELECTOR)
							);
						}}
						onClick={() => {
							// A press on ⋮ released just off it clicks the line.
							if (isEditing || isPressInActionsRef.current) {
								return;
							}
							onSelect(item);
						}}
						onContextMenu={(event) =>
							openRowMenuAtPointer(event, item, null !== actions)
						}
						{...rowDragProps(item)}
					>
						<TreeRowParts
							item={item}
							partId={partId}
							isOpen={hasChildren ? isOpen : null}
							onToggle={() => setOpen(id, !isOpen)}
							nameField={
								isEditing ? (
									<TreeNameField
										name={item.label}
										label={editLabel}
										onCommit={(name) =>
											onEditCommit?.(item, name)
										}
										onCancel={() => onEditCancel?.(item)}
									/>
								) : null
							}
							actions={actions}
						/>
					</div>
					{isOpen ? (
						<ul role="group" className="modula-admin-tree__group">
							{renderItems(children, level + 1)}
						</ul>
					) : null}
				</li>
			);
		});

	return (
		// eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the tree handles its rows' keys (WAI-ARIA tree pattern).
		<ul
			ref={treeRef}
			className={['modula-admin-tree', className]
				.filter(Boolean)
				.join(' ')}
			role="tree"
			aria-label={label}
			onKeyDown={onKeyDown}
			onFocus={onFocus}
		>
			{renderItems(items, 1)}
		</ul>
	);
}

/**
 * What a row line shows: the chevron of a row that opens, icon, label or name
 * field, mark, and the end slot with the count and row menu. The label, mark
 * and count carry the ids the treeitem is named by.
 *
 * @param {Object}                         props
 * @param {TreeItem}                       props.item
 * @param {Function}                       props.partId    Id of a named part ('label', 'mark', 'count').
 * @param {boolean|null}                   props.isOpen    Null for a row without children.
 * @param {Function}                       props.onToggle
 * @param {import('react').ReactNode|null} props.nameField Shown in place of the label while renaming.
 * @param {import('react').ReactNode|null} props.actions   The row menu.
 */
function TreeRowParts({ item, partId, isOpen, onToggle, nameField, actions }) {
	return (
		<>
			{null === isOpen ? null : (
				// Pointer only: Right and Left open and close from the keyboard.
				// eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
				<span
					className="modula-admin-tree__chevron"
					aria-hidden="true"
					onClick={(event) => {
						event.stopPropagation();
						onToggle();
					}}
				>
					<ChevronRightIcon />
				</span>
			)}
			{item.icon ? (
				<span className="modula-admin-tree__icon" aria-hidden="true">
					{item.icon}
				</span>
			) : null}
			{nameField ?? (
				<span id={partId('label')} className="modula-admin-tree__label">
					{item.label}
				</span>
			)}
			{item.mark ? (
				<span id={partId('mark')} className="modula-admin-tree__mark">
					{item.mark}
				</span>
			) : null}
			<TreeRowEnd item={item} partId={partId} actions={actions} />
		</>
	);
}

/**
 * The slot at the row's end that the count and the row menu share: the
 * count at rest, ⋮ in its place on hover, focus or while the menu is open
 * (see _tree.scss). The count stays in the DOM, so the row keeps it in its
 * name while ⋮ shows.
 *
 * @param {Object}                         props
 * @param {TreeItem}                       props.item
 * @param {Function}                       props.partId  Id of a named part.
 * @param {import('react').ReactNode|null} props.actions The row menu.
 */
function TreeRowEnd({ item, partId, actions }) {
	if (!hasCount(item) && !actions) {
		return null;
	}

	return (
		<span
			className={
				actions
					? 'modula-admin-tree__end has-menu'
					: 'modula-admin-tree__end'
			}
		>
			{hasCount(item) ? (
				<span id={partId('count')} className="modula-admin-tree__count">
					{item.count}
				</span>
			) : null}
			{actions ? (
				// Stops the click on the menu from choosing the row.
				// eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
				<span
					className="modula-admin-tree__actions"
					onClick={(event) => event.stopPropagation()}
				>
					{actions}
				</span>
			) : null}
		</span>
	);
}

/**
 * @param {TreeItem} item
 * @return {boolean} Whether the row shows a count (0 is a count).
 */
function hasCount(item) {
	return undefined !== item.count && null !== item.count && '' !== item.count;
}

/**
 * The tree's one tab stop: the row last focused, else the current row, else
 * the first row; a hidden row (inside a closed parent) is passed over.
 *
 * @param {import('./treeKeys').VisibleRow[]} rows
 * @param {string|null}                       focusedId
 * @param {string|number|null}                currentId
 * @return {string|undefined} Row id.
 */
function tabStop(rows, focusedId, currentId) {
	const isVisible = (id) =>
		null !== id && rows.some((visible) => visible.id === String(id));
	const reachable = [focusedId, currentId].find(isVisible);

	return undefined === reachable ? rows[0]?.id : String(reachable);
}

/**
 * @typedef {Object} VisibleRow
 * @property {string}      id          Row id, as a string.
 * @property {string|null} parentId    Parent row id, null at the top level.
 * @property {boolean}     hasChildren Whether the row can expand.
 * @property {boolean}     expanded    Whether its children are shown.
 */

/**
 * The rows a reader can reach, top to bottom: every top-level row and the
 * children of expanded rows.
 *
 * @param {Array}       items       Tree items (`id`, optional `children`).
 * @param {string[]}    expandedIds Ids of expanded rows, as strings.
 * @param {string|null} [parentId]
 * @return {VisibleRow[]} Rows in reading order.
 */
export function visibleRows(items, expandedIds, parentId = null) {
	return items.flatMap((item) => {
		const id = String(item.id);
		const children = item.children ?? [];
		const hasChildren = children.length > 0;
		const expanded = hasChildren && expandedIds.includes(id);
		const self = { id, parentId, hasChildren, expanded };

		return expanded
			? [self, ...visibleRows(children, expandedIds, id)]
			: [self];
	});
}

/**
 * Every item of a tree by its id (as a string), at any depth.
 *
 * @param {Array} items Tree items.
 * @return {Map<string, Object>} Items by id.
 */
export function itemIndex(items) {
	const index = new Map();
	const add = (list) =>
		list.forEach((item) => {
			index.set(String(item.id), item);
			add(item.children ?? []);
		});
	add(items);

	return index;
}

/**
 * @typedef {Object} TreeKeyAction
 * @property {'focus'|'expand'|'collapse'|'choose'|'menu'} type What to do.
 * @property {string}                                      id   The row it applies to.
 */

/**
 * What a key does on a focused tree row (WAI-ARIA tree pattern). Up and
 * Down step without wrapping; Home and End go to the ends. Right expands a
 * closed row and enters an open one; Left collapses an open row and goes to
 * the parent of any other. Enter and Space choose; the menu key opens the
 * row menu.
 *
 * @param {string}       key  `KeyboardEvent.key`.
 * @param {string}       id   Focused row id.
 * @param {VisibleRow[]} rows Visible rows.
 * @return {TreeKeyAction|null} The action, or null when the key does nothing.
 */
export function treeKeyAction(key, id, rows) {
	const index = rows.findIndex((visible) => visible.id === id);
	if (-1 === index) {
		return null;
	}
	const focused = rows[index];

	switch (key) {
		case 'ArrowDown':
			return focusAt(rows, index + 1);
		case 'ArrowUp':
			return focusAt(rows, index - 1);
		case 'Home':
			return focusAt(rows, 0);
		case 'End':
			return focusAt(rows, rows.length - 1);
		case 'ArrowRight':
			return rightAction(focused, rows, index);
		case 'ArrowLeft':
			return leftAction(focused);
		case 'Enter':
		case ' ':
			return { type: 'choose', id };
		case 'ContextMenu':
			return { type: 'menu', id };
		default:
			return null;
	}
}

/**
 * The key a tree reads from an event: Shift+F10 is the menu key, as on
 * keyboards without one.
 *
 * @param {KeyboardEvent} event
 * @return {string} `KeyboardEvent.key`, or `ContextMenu` for Shift+F10.
 */
export function treeKeyName(event) {
	return event.shiftKey && 'F10' === event.key ? 'ContextMenu' : event.key;
}

/**
 * @param {VisibleRow}   focused
 * @param {VisibleRow[]} rows
 * @param {number}       index   Index of the focused row.
 * @return {TreeKeyAction|null} Expand a closed row, enter an open one.
 */
function rightAction(focused, rows, index) {
	if (!focused.hasChildren) {
		return null;
	}

	return focused.expanded
		? focusAt(rows, index + 1)
		: { type: 'expand', id: focused.id };
}

/**
 * @param {VisibleRow} focused
 * @return {TreeKeyAction|null} Collapse an open row, else go to the parent.
 */
function leftAction(focused) {
	if (focused.expanded) {
		return { type: 'collapse', id: focused.id };
	}

	return null === focused.parentId
		? null
		: { type: 'focus', id: focused.parentId };
}

/**
 * @param {VisibleRow[]} rows
 * @param {number}       index
 * @return {TreeKeyAction|null} Focus the row there, if any.
 */
function focusAt(rows, index) {
	const target = rows[index];

	return target ? { type: 'focus', id: target.id } : null;
}

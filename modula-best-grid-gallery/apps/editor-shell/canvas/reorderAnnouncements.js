/**
 * What the Reorder dialog's drag context (`CanvasReorderDialog`) tells a
 * screen reader. dnd-kit's defaults read the draggable ids ("img-0-887-0 was
 * dropped over …"); these name the item by its tile label and its place.
 *
 * Tiles only shift on screen while an item is dragged; `items` keeps its
 * order until the drop, so the place an item is over, or dropped at, is that
 * tile's place in `items`.
 */
import { __, sprintf } from '@wordpress/i18n';

/**
 * @typedef {{ id: string|number }|null|undefined} ReorderDragTarget A dnd-kit `active` or `over`.
 */

/**
 * @param {{ id: string, label: string }[]} items The dialog's tiles, in draft order.
 * @return {(target: ReorderDragTarget) => { label: string, position: number }|null} A tile's label and 1-based place; null for an unknown id.
 */
function createTileLookup(items) {
	const tiles = new Map(
		items.map((item, index) => [
			item.id,
			{ label: item.label, position: index + 1 },
		])
	);
	return (target) => (target ? (tiles.get(target.id) ?? null) : null);
}

/**
 * @param {{ id: string, label: string }[]} items The dialog's tiles, in draft order.
 * @return {import('@dnd-kit/core').Announcements} Announcements naming the item and its place. An item missing from `items` announces nothing, so no id is ever read.
 */
export function createReorderAnnouncements(items) {
	const tileOf = createTileLookup(items);
	const total = items.length;

	return {
		onDragStart({ active }) {
			const dragged = tileOf(active);
			if (!dragged) {
				return undefined;
			}
			return sprintf(
				/* translators: 1: item title, 2: its position, 3: number of items */
				__(
					'Picked up %1$s, position %2$d of %3$d.',
					'modula-best-grid-gallery'
				),
				dragged.label,
				dragged.position,
				total
			);
		},
		onDragOver({ active, over }) {
			const dragged = tileOf(active);
			if (!dragged) {
				return undefined;
			}
			const target = tileOf(over);
			if (!target) {
				return sprintf(
					/* translators: %s: item title */
					__(
						'%s is not over a position.',
						'modula-best-grid-gallery'
					),
					dragged.label
				);
			}
			// dnd-kit reports the tile's own place right after pick-up and when
			// the pointer comes back to it: no move to claim.
			if (target.position === dragged.position) {
				return sprintf(
					/* translators: 1: item title, 2: its position, 3: number of items */
					__(
						'%1$s is at position %2$d of %3$d.',
						'modula-best-grid-gallery'
					),
					dragged.label,
					dragged.position,
					total
				);
			}
			return sprintf(
				/* translators: 1: item title, 2: the position it is over, 3: number of items */
				__(
					'%1$s moved to position %2$d of %3$d.',
					'modula-best-grid-gallery'
				),
				dragged.label,
				target.position,
				total
			);
		},
		onDragEnd({ active, over }) {
			const dragged = tileOf(active);
			if (!dragged) {
				return undefined;
			}
			const target = tileOf(over);
			if (!target) {
				return sprintf(
					/* translators: 1: item title, 2: its position, 3: number of items */
					__(
						'%1$s returned to position %2$d of %3$d.',
						'modula-best-grid-gallery'
					),
					dragged.label,
					dragged.position,
					total
				);
			}
			return sprintf(
				/* translators: 1: item title, 2: its new position, 3: number of items */
				__(
					'%1$s dropped at position %2$d of %3$d.',
					'modula-best-grid-gallery'
				),
				dragged.label,
				target.position,
				total
			);
		},
		onDragCancel({ active }) {
			const dragged = tileOf(active);
			if (!dragged) {
				return undefined;
			}
			return sprintf(
				/* translators: 1: item title, 2: its position, 3: number of items */
				__(
					'Moving %1$s was cancelled. It returned to position %2$d of %3$d.',
					'modula-best-grid-gallery'
				),
				dragged.label,
				dragged.position,
				total
			);
		},
	};
}

/**
 * The grid drags with the pointer only (no keyboard sensor); the keyboard
 * path is each tile's arrow buttons, so the instructions say that rather
 * than dnd-kit's default "press the space bar".
 *
 * @return {import('@dnd-kit/core').ScreenReaderInstructions} The draggable's description.
 */
export function reorderScreenReaderInstructions() {
	return {
		draggable: __(
			'Drag an item to its new place, or use its Move backward and Move forward buttons.',
			'modula-best-grid-gallery'
		),
	};
}

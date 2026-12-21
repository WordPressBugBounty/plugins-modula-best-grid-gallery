import { useRef, useState } from '@wordpress/element';
import { dropPosition } from './treeDrop';

/**
 * @typedef {import('./treeDrop').DropPosition} DropPosition
 */

/**
 * @typedef {Object} TreeDragOptions
 * @property {Function} [getDropPositions] `(item, dataTransfer)` → the DropPositions a row takes for this drag; none makes it no target.
 * @property {Function} [getDropRefusal]   `(item, dataTransfer)` → for a row that takes no position, why it refuses this drag (a string), or null when it is simply no target. A refusing row is marked as refused and still receives the drop.
 * @property {Function} [onDropEnter]      `(item, position)` when a drag comes over a row, or moves to another position on it.
 * @property {Function} [onDropLeave]      `(item)` when the drag leaves the row.
 * @property {Function} [onDrop]           `(item, position, event)` on a drop.
 * @property {Function} [onDropRefused]    `(item, refusal, event)` on a drop on a row that refuses the drag; nothing else happens.
 * @property {Function} [canDrag]          `(item)` → whether the row can be dragged.
 * @property {Function} [onDragStart]      `(item, event)`; the caller puts its data on `event.dataTransfer`.
 * @property {Function} [onDragEnd]        `(item, event)`.
 * @property {Function} [isPressOnControl] `()` → whether the press that leads to this drag began on a control inside the row; such a press never drags the row.
 */

// The mark of a row that refuses the drag, in place of a DropPosition.
const REFUSED = 'refused';

// effectAllowed values that permit a copy; unset means anything.
const COPY_ALLOWED = ['copy', 'copyLink', 'copyMove', 'all', 'uninitialized'];

/**
 * @param {DataTransfer|undefined} dataTransfer
 * @return {boolean} Whether the drag may end as a copy.
 */
function allowsCopy(dataTransfer) {
	if (!dataTransfer) {
		return false;
	}
	const allowed = dataTransfer.effectAllowed;
	return undefined === allowed || COPY_ALLOWED.includes(allowed);
}

/**
 * Drag and drop on tree rows. The tree knows nothing about what is dragged:
 * the caller says which positions a row takes for a drag and what a drop
 * means; this hook works out the position under the pointer, marks the row
 * and reports. A row the caller says refuses the drag is marked
 * `is-drop-refused` and its drop is reported as refused.
 *
 * @param {TreeDragOptions} options
 * @return {{ rowDragProps: Function, rowDragClassName: Function }} Props and class for a row's line.
 */
export function useTreeDrag({
	getDropPositions,
	getDropRefusal,
	onDropEnter,
	onDropLeave,
	onDrop,
	onDropRefused,
	canDrag,
	onDragStart,
	onDragEnd,
	isPressOnControl,
}) {
	const [dropOver, setDropOver] = useState(null);
	const [draggingId, setDraggingId] = useState(null);
	// Several dragover events arrive between renders; compare with the latest.
	const dropOverRef = useRef(null);

	const markDropOver = (next) => {
		dropOverRef.current = next;
		setDropOver(next);
	};

	const positionFor = (item, event) =>
		dropPosition(
			event.clientY,
			event.currentTarget.getBoundingClientRect(),
			getDropPositions?.(item, event.dataTransfer) ?? []
		);

	const refusalFor = (item, event) =>
		getDropRefusal?.(item, event.dataTransfer) ?? null;

	const leave = (item) => {
		const current = dropOverRef.current;
		if (current?.id !== String(item.id)) {
			return;
		}
		markDropOver(null);
		// The caller heard of no enter on a refusing row.
		if (REFUSED !== current.position) {
			onDropLeave?.(item);
		}
	};

	const acceptOver = (item, position, event) => {
		event.preventDefault();
		// A row that adds what is dropped shows the copy pointer, but only
		// when the drag allows a copy: a dropEffect outside effectAllowed
		// makes the browser refuse the drop.
		if ('copy' === item.dropEffect && allowsCopy(event.dataTransfer)) {
			event.dataTransfer.dropEffect = 'copy';
		}
		const current = dropOverRef.current;
		if (current?.id === String(item.id) && current.position === position) {
			return;
		}
		markDropOver({ id: String(item.id), position });
		onDropEnter?.(item, position);
	};

	const refuseOver = (item, event) => {
		// Cancelled, so the drop still reaches the row and its reason can be
		// given; a dropEffect of none would show the no-drop pointer but the
		// browser would then never fire the drop. The row draws the refusal.
		event.preventDefault();
		const current = dropOverRef.current;
		if (current?.id === String(item.id) && REFUSED === current.position) {
			return;
		}
		markDropOver({ id: String(item.id), position: REFUSED });
	};

	const onDragOver = (item, event) => {
		const position = positionFor(item, event);
		if (null !== position) {
			acceptOver(item, position, event);
			return;
		}
		if (null !== refusalFor(item, event)) {
			refuseOver(item, event);
			return;
		}
		leave(item);
	};

	const onDragLeave = (item, event) => {
		// Moving onto the row's own icon or count is not leaving it.
		if (event.currentTarget.contains(event.relatedTarget ?? null)) {
			return;
		}
		leave(item);
	};

	const refuseDrop = (item, event) => {
		const refusal = refusalFor(item, event);
		if (null === refusal) {
			return;
		}
		event.preventDefault();
		markDropOver(null);
		onDropRefused?.(item, refusal, event);
	};

	const onRowDrop = (item, event) => {
		const position = positionFor(item, event);
		if (null === position) {
			refuseDrop(item, event);
			return;
		}
		event.preventDefault();
		markDropOver(null);
		onDrop?.(item, position, event);
	};

	const rowDragProps = (item) => {
		const dropProps = {
			onDragOver: (event) => onDragOver(item, event),
			onDragLeave: (event) => onDragLeave(item, event),
			onDrop: (event) => onRowDrop(item, event),
		};
		if (!canDrag?.(item)) {
			return dropProps;
		}

		return {
			...dropProps,
			draggable: true,
			onDragStart: (event) => {
				// dragstart fires on the row, whatever was pressed inside it,
				// so the press itself says whether it was meant for a control.
				// Cancelling the drag hands the press back as a click.
				if (isPressOnControl?.()) {
					event.preventDefault();
					return;
				}
				setDraggingId(String(item.id));
				onDragStart?.(item, event);
			},
			onDragEnd: (event) => {
				setDraggingId(null);
				markDropOver(null);
				onDragEnd?.(item, event);
			},
		};
	};

	const rowDragClassName = (id) =>
		[
			dropOver?.id === id ? `is-drop-${dropOver.position}` : '',
			draggingId === id ? 'is-dragging' : '',
		]
			.filter(Boolean)
			.join(' ');

	return { rowDragProps, rowDragClassName };
}

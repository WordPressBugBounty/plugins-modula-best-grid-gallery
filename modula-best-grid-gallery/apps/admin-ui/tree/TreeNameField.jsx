import { useEffect, useRef } from '@wordpress/element';

/**
 * A row's name as a text field (rename, or naming a new row). It opens
 * focused with the name selected. Enter or leaving the field commits the
 * trimmed name; Escape, or an empty name, cancels. After Enter or Escape
 * focus goes back to the row.
 *
 * @param {Object}   props
 * @param {string}   props.name     The name to start from.
 * @param {string}   props.label    Accessible name and placeholder of the field ("Folder name").
 * @param {Function} props.onCommit Receives the trimmed name.
 * @param {Function} props.onCancel
 */
export function TreeNameField({ name, label, onCommit, onCancel }) {
	const inputRef = useRef(null);
	// Enter and Escape settle the field before focus leaves it; the blur that
	// follows must not settle it again.
	const settledRef = useRef(false);

	useEffect(() => {
		inputRef.current.focus();
		inputRef.current.select();
	}, []);

	const settle = () => {
		if (settledRef.current) {
			return;
		}
		settledRef.current = true;
		const nextName = inputRef.current.value.trim();
		if ('' === nextName) {
			onCancel();
			return;
		}
		onCommit(nextName);
	};

	const returnFocusToRow = () =>
		inputRef.current?.closest('[role="treeitem"]')?.focus();

	const onKeyDown = (event) => {
		// The field's keys edit the name; none of them moves through the tree.
		event.stopPropagation();
		if ('Enter' === event.key) {
			event.preventDefault();
			settle();
			returnFocusToRow();
			return;
		}
		if ('Escape' === event.key) {
			event.preventDefault();
			settledRef.current = true;
			onCancel();
			returnFocusToRow();
		}
	};

	return (
		<input
			ref={inputRef}
			type="text"
			className="modula-admin-tree__name-field"
			aria-label={label}
			// A new row starts empty; its accessible name says what to type.
			placeholder={label}
			defaultValue={name}
			onKeyDown={onKeyDown}
			onBlur={settle}
		/>
	);
}

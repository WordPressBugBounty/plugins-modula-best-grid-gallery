import { useId, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { AdminUiRoot, Button, Dialog, TextInput } from './design-system';
import { trimmedFolderName } from './folderTreeCrud';

/**
 * A field a `folderCreateField` entry adds under the name (storage's
 * connection picker). The dialog keeps its value.
 *
 * @typedef {Object} FolderDialogField
 * @property {string}   id           The entry's id.
 * @property {Function} Field        Component: `{ value, onChange, ...props }`.
 * @property {unknown}  initialValue Its starting value.
 * @property {Object}   [props]      More props for `Field`.
 */

/**
 * Name prompt for create/rename media folder: an admin-ui dialog in its own
 * AdminUiRoot, so it carries the design tokens wherever the caller mounts it.
 * Enter in the name field submits; a blank name shows a message instead.
 * Escape and Cancel call `onCancel`; focus returns to the opener when the
 * caller unmounts it.
 *
 * @param {Object}              props               Props.
 * @param {string}              props.title         Dialog title.
 * @param {string}              props.confirmLabel  Confirm button label.
 * @param {string}              [props.initialName] Starting name.
 * @param {FolderDialogField[]} [props.fields]      Fields of `folderCreateField` entries, under the name.
 * @param {Function}            props.onSubmit      `(name, ...values)`: the trimmed name, then each field's value in order ('' when there is no field).
 * @param {() => void}          props.onCancel      Dismiss handler.
 * @return {import('@wordpress/element').JSX.Element} Dialog.
 */
export default function FolderNameDialog({
	title,
	confirmLabel,
	initialName = '',
	fields = [],
	onSubmit,
	onCancel,
}) {
	const id = useId();
	const nameId = `wpchill-folders-name-${id}`;
	const [name, setName] = useState(initialName);
	const [nameError, setNameError] = useState('');
	const [values, setValues] = useState(() =>
		fields.map((field) => field.initialValue)
	);

	const submit = () => {
		const next = trimmedFolderName(name);
		if (!next) {
			setNameError(__('Enter a name for the folder.', 'modula-best-grid-gallery'));
			return;
		}
		// Without a field the caller still reads its second argument: empty.
		onSubmit(next, ...(values.length > 0 ? values : ['']));
	};

	return (
		<AdminUiRoot>
			<Dialog
				open
				size="small"
				title={title}
				onClose={onCancel}
				className="wpchill-folders-name-dialog"
			>
				<div className="wpchill-folders-name-dialog__body">
					<div className="wpchill-folders-name-dialog__field">
						<label
							className="wpchill-folders-name-dialog__label"
							htmlFor={nameId}
						>
							{__('Name', 'modula-best-grid-gallery')}
						</label>
						<TextInput
							id={nameId}
							width="full"
							value={name}
							error={nameError}
							autoComplete="off"
							data-autofocus="true"
							onChange={(value) => {
								setName(value);
								setNameError('');
							}}
							onKeyDown={(event) => {
								if (event.key === 'Enter') {
									event.preventDefault();
									submit();
								}
							}}
						/>
					</div>
					{fields.map(({ id: fieldId, Field, props }, index) => (
						<Field
							key={fieldId}
							{...props}
							value={values[index]}
							onChange={(value) =>
								setValues((previous) =>
									previous.map((known, at) =>
										at === index ? value : known
									)
								)
							}
						/>
					))}
					<div className="wpchill-folders-name-dialog__actions">
						<Button variant="ghost" onClick={onCancel}>
							{__('Cancel', 'modula-best-grid-gallery')}
						</Button>
						<Button variant="primary" onClick={submit}>
							{confirmLabel}
						</Button>
					</div>
				</div>
			</Dialog>
		</AdminUiRoot>
	);
}

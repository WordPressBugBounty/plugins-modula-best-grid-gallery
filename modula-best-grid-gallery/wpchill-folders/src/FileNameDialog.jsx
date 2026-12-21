/**
 * Rename a file in the Folders workspace: a small admin-ui Dialog with the
 * file name field, laid out like the folder name dialog (same classes).
 */
import { useId, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { AdminUiRoot, Button, Dialog, TextInput } from './design-system';

/**
 * @param {Object}                 props
 * @param {string}                 props.initialName File name with its extension.
 * @param {(name: string) => void} props.onSubmit    Receives the trimmed name.
 * @param {() => void}             props.onCancel
 * @return {import('@wordpress/element').JSX.Element} Dialog.
 */
export default function FileNameDialog({ initialName, onSubmit, onCancel }) {
	const nameId = `wpchill-folders-file-name-${useId()}`;
	const [name, setName] = useState(initialName);
	const [nameError, setNameError] = useState('');

	const submit = () => {
		const next = name.trim();
		if (next === '') {
			setNameError(__('Enter a name for the file.', 'modula-best-grid-gallery'));
			return;
		}
		onSubmit(next);
	};

	return (
		<AdminUiRoot>
			<Dialog
				open
				size="small"
				title={__('Rename file', 'modula-best-grid-gallery')}
				onClose={onCancel}
				className="wpchill-folders-name-dialog"
			>
				<div className="wpchill-folders-name-dialog__body">
					<div className="wpchill-folders-name-dialog__field">
						<label
							className="wpchill-folders-name-dialog__label"
							htmlFor={nameId}
						>
							{__('File name', 'modula-best-grid-gallery')}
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
					<div className="wpchill-folders-name-dialog__actions">
						<Button variant="ghost" onClick={onCancel}>
							{__('Cancel', 'modula-best-grid-gallery')}
						</Button>
						<Button variant="primary" onClick={submit}>
							{__('Rename', 'modula-best-grid-gallery')}
						</Button>
					</div>
				</div>
			</Dialog>
		</AdminUiRoot>
	);
}

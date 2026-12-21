import MediaAttachmentControl from '../MediaAttachmentControl';
import MediaUrlControl from '../MediaUrlControl';

/**
 * @param {import('../fieldControlKinds').FieldControlContext} ctx
 */
export function renderMediaAttachmentKind({
	controlId,
	label,
	value,
	onChange,
	disabled,
	control,
}) {
	return (
		<MediaAttachmentControl
			id={controlId}
			label={label}
			value={value}
			onChange={onChange}
			disabled={disabled}
			control={control}
		/>
	);
}

/**
 * @param {import('../fieldControlKinds').FieldControlContext} ctx
 */
export function renderMediaUrlKind({
	controlId,
	value,
	onChange,
	disabled,
	control,
	help,
}) {
	return (
		<MediaUrlControl
			id={controlId}
			value={value}
			onChange={onChange}
			disabled={disabled}
			control={control}
			help={help}
		/>
	);
}

import { TEMPLATE_DEFINITIONS } from 'gallery-shared/preview';
import { __ } from '@wordpress/i18n';
import { SelectMenuControl } from 'editor-shell';
import { TemplateLayoutPreviewIcon } from '../TemplateLayoutPreviewIcon';
import { ControlHelp } from './ControlHelp';

/**
 * @param {import('../fieldControlKinds').FieldControlContext} ctx
 */
export function renderTemplateLayoutSelectKind({
	control,
	controlId,
	label: settingLabel,
	value,
	onChange,
	disabled,
	help,
}) {
	const labels = control.optionLabels || {};
	const optionValues = Array.isArray(control.options)
		? control.options.map(String).filter(Boolean)
		: [];

	const options = optionValues.map((slug) => {
		const raw = labels[slug];
		return {
			value: slug,
			label:
				typeof raw === 'string' && raw !== ''
					? raw
					: (TEMPLATE_DEFINITIONS[slug]?.label ?? slug),
			icon: <TemplateLayoutPreviewIcon slug={slug} />,
		};
	});

	// One group without a label: the menu lists the layouts as plain items.
	/** @type {import('editor-shell/fields/SelectMenuControl').SelectMenuGroup[]} */
	const groups = [{ id: 'layouts', options }];

	return (
		<>
			<SelectMenuControl
				id={controlId}
				label={
					settingLabel ||
					__('Template layout', 'modula-best-grid-gallery')
				}
				value={
					value === null || value === undefined ? '' : String(value)
				}
				onChange={onChange}
				disabled={disabled}
				groups={groups}
				placeholder={__(
					'Select template layout…',
					'modula-best-grid-gallery'
				)}
				className="modula-template-layout-select"
			/>
			<ControlHelp help={help} controlId={controlId} />
		</>
	);
}

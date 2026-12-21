/**
 * An image's own hover effect (image edit panel, Bulk edit): "Gallery
 * default", then the hover presets. A premium preset Pro did not register
 * is listed by name with the Pro badge, as the gallery's Hover menu lists it
 * (ticket 38); in the takeover, choosing it opens its upsell and stores
 * nothing (paid-code-to-pro 41).
 */
import { __ } from '@wordpress/i18n';
import { SelectMenuControl, withLockedChoices } from 'editor-shell';
import { useLockedHoverPresetUpsell } from '../../context/LiteUpsellContext';
import { getPresetsWithPremiumNames } from '../../data/animationCatalog';

/**
 * @return {import('editor-shell/fields/SelectMenuControl').SelectMenuOption[]} Options; '' follows the gallery.
 */
function itemHoverPresetOptions() {
	return [
		{
			value: '',
			label: __('Gallery default', 'modula-best-grid-gallery'),
		},
		...getPresetsWithPremiumNames('hover').map((preset) => {
			const isLocked = preset.unregistered === true;
			return {
				value: preset.id,
				label: preset.label,
				disabled: isLocked,
				locked: isLocked,
				badge: isLocked
					? __('Pro', 'modula-best-grid-gallery')
					: undefined,
			};
		}),
	];
}

/**
 * @param {Object}               props
 * @param {string}               props.id
 * @param {string}               props.label    Names the menu and its button.
 * @param {string}               props.value    Preset id, or '' for the gallery's hover.
 * @param {(v: string) => void}  props.onChange
 * @param {string}               [props.className]
 */
export default function ItemHoverPresetSelect({
	id,
	label,
	value,
	onChange,
	className = '',
}) {
	const openLockedHoverPreset = useLockedHoverPresetUpsell();
	const menu = withLockedChoices({
		options: itemHoverPresetOptions(),
		isLocked: (option) => option.locked === true,
		onChange,
		onLockedChoice: openLockedHoverPreset
			? (option) =>
					openLockedHoverPreset(option, document.getElementById(id))
			: null,
	});

	return (
		<SelectMenuControl
			id={id}
			label={label}
			className={className}
			groups={[
				{
					id: 'default',
					options: menu.options,
				},
			]}
			value={value || ''}
			onChange={menu.onChange}
		/>
	);
}

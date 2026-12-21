import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { ChevronDownIcon } from '../icons/icons';
import { Menu, MenuItem } from '../menu/Menu';

/**
 * @typedef {Object} MenuSelectOption
 * @property {string}  value      Reported by `onChange`.
 * @property {string}  label      Shown in the menu and, when chosen, on the button.
 * @property {number}  [depth]    Nesting level, drawn as an indent (a folder tree).
 * @property {boolean} [disabled] Shown but not choosable.
 */

/**
 * A select drawn as a field-sized menu button: the chosen option's label and a
 * chevron; the options open as a `Menu` of radio items. Use it where the
 * design asks for a select outside a native form control's look (the media
 * folder field in attachment details). The caller owns `value`.
 *
 * @param {Object}             props
 * @param {string}             props.label         Names the menu and, with the chosen option, the button.
 * @param {MenuSelectOption[]} props.options
 * @param {string}             props.value
 * @param {Function}           props.onChange      Receives the chosen option's value.
 * @param {string}             [props.placeholder] Shown when no option matches `value`.
 * @param {boolean}            [props.disabled]
 * @param {string}             [props.id]
 * @param {'start'|'end'}      [props.align]
 * @param {string}             [props.className]
 */
export function MenuSelect({
	label,
	options = [],
	value,
	onChange,
	placeholder = '',
	disabled = false,
	id,
	align,
	className = '',
}) {
	const [open, setOpen] = useState(false);
	const current = options.find((option) => option.value === value);
	const currentLabel = current?.label ?? placeholder;

	return (
		<div
			className={['modula-admin-menu-select', className]
				.filter(Boolean)
				.join(' ')}
		>
			<Menu
				open={open && !disabled}
				onOpenChange={setOpen}
				label={label}
				align={align}
				trigger={(triggerProps) => (
					<button
						{...triggerProps}
						id={id}
						type="button"
						className="modula-admin-menu-select__trigger"
						disabled={disabled}
						aria-label={sprintf(
							/* translators: 1: field name, 2: chosen option. */
							__('%1$s: %2$s', 'modula-best-grid-gallery'),
							label,
							currentLabel
						)}
					>
						<span className="modula-admin-menu-select__value">
							{currentLabel}
						</span>
						<ChevronDownIcon />
					</button>
				)}
			>
				{options.map((option) => (
					<MenuItem
						key={option.value}
						checked={option.value === value}
						disabled={option.disabled === true}
						onSelect={() => onChange(option.value)}
					>
						<span
							className="modula-admin-menu-select__option"
							style={{
								'--modula-admin-menu-depth': String(
									option.depth || 0
								),
							}}
						>
							{option.label}
						</span>
					</MenuItem>
				))}
			</Menu>
		</div>
	);
}

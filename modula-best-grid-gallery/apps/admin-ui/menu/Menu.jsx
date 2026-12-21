import { useEffect, useId, useRef } from '@wordpress/element';
import { CheckIcon } from '../icons/icons';
import { Popover, usePopoverClose } from '../popover/Popover';
import { menuIndexForKey, swatchIndexForKey } from './menuKeys';

const ENABLED_ITEM = '[role^="menuitem"]:not(:disabled)';
const SWATCH_ROW = '.modula-admin-menu__swatches';

/**
 * Where Up and Down land in a swatch row: its chosen swatch, else its first.
 *
 * @param {Element} row
 * @return {Element|null} The row's stop.
 */
function swatchRowStop(row) {
	return (
		row.querySelector(`[aria-checked="true"]${ENABLED_ITEM}`) ??
		row.querySelector(ENABLED_ITEM)
	);
}

/**
 * The menu's stops for Up, Down, Home and End: every enabled item, a swatch
 * row counting once.
 *
 * @param {Element} menu
 * @return {Element[]} Stops in order.
 */
function menuStops(menu) {
	return [...menu.querySelectorAll(ENABLED_ITEM)].filter((item) => {
		const row = item.closest(SWATCH_ROW);
		return null === row || item === swatchRowStop(row);
	});
}

/**
 * Moves focus between the stops of the menu the key was pressed in. From a
 * swatch, the row's stop counts as the focused one.
 *
 * @param {import('react').KeyboardEvent} event
 */
function moveMenuFocus(event) {
	const items = menuStops(event.currentTarget);
	const row = event.target.closest(SWATCH_ROW);
	const current = row ? swatchRowStop(row) : event.target;
	const next = menuIndexForKey(
		event.key,
		items.indexOf(current),
		items.length
	);
	if (null === next) {
		return;
	}
	event.preventDefault();
	items[next].focus();
}

/**
 * A menu button's menu (Status, Add from, Columns): a Popover with
 * `role="menu"`. Opening focuses the checked item, or the first; arrow keys,
 * Home and End move between items; choosing an item closes the menu and
 * returns focus to the trigger. Escape, Tab or a click outside close it.
 *
 * @param {Object}                    props
 * @param {boolean}                   props.open
 * @param {Function}                  props.onOpenChange  Receives the next boolean.
 * @param {Function}                  props.trigger       Receives the trigger props; see Popover.
 * @param {string}                    props.label         Menu name.
 * @param {'start'|'end'}             [props.align]
 * @param {'bottom'|'top'}            [props.side]
 * @param {'scroll'|'window'}         [props.boundary]    See Popover.
 * @param {{ x: number, y: number }}  [props.anchorPoint] See Popover.
 * @param {import('react').ReactNode} props.children      MenuItems and MenuGroups.
 */
export function Menu({
	open,
	onOpenChange,
	trigger,
	label,
	align,
	side,
	boundary,
	anchorPoint,
	children,
}) {
	return (
		<Popover
			open={open}
			onOpenChange={onOpenChange}
			trigger={trigger}
			label={label}
			role="menu"
			align={align}
			side={side}
			boundary={boundary}
			anchorPoint={anchorPoint}
			className="modula-admin-menu"
			onKeyDown={moveMenuFocus}
		>
			{children}
		</Popover>
	);
}

/**
 * A group of menu items, with a divider above it after the first group. A
 * `label` heads it ("Upload", "Library"); without one the divider alone
 * sets it apart (a row's ⋮ menu).
 *
 * @param {Object}                    props
 * @param {string}                    [props.label]
 * @param {import('react').ReactNode} props.children
 */
export function MenuGroup({ label = '', children }) {
	const labelId = `modula-admin-menu-group-${useId()}`;
	const hasLabel = '' !== label;

	return (
		<div
			className="modula-admin-menu__group"
			role="group"
			aria-labelledby={hasLabel ? labelId : undefined}
		>
			{hasLabel ? (
				<div id={labelId} className="modula-admin-menu__group-label">
					{label}
				</div>
			) : null}
			{children}
		</div>
	);
}

// Keys the field keeps for its own caret; the menu would move focus on them.
const SEARCH_FIELD_KEYS = ['Home', 'End'];

/**
 * A search field first in a long menu (Move to folder). It takes focus when
 * the menu opens or when it appears in an open menu; Down and Up go on to
 * the menu's items, Escape closes the menu. The caller owns the text,
 * filters its items by it, and passes `emptyText` when none match.
 *
 * @param {Object}   props
 * @param {string}   props.label         Names the field.
 * @param {string}   props.value
 * @param {Function} props.onChange      Receives the typed text.
 * @param {string}   [props.placeholder] The label by default.
 * @param {string}   [props.emptyText]   Shown under the field, e.g. "No folders match".
 */
export function MenuSearch({
	label,
	value,
	onChange,
	placeholder = '',
	emptyText = '',
}) {
	const inputRef = useRef(null);

	// Shown in place of other items (a menu that turns into a submenu), it
	// takes focus itself; on opening, the menu's autofocus does it once placed.
	useEffect(() => {
		inputRef.current?.focus();
	}, []);

	return (
		<div className="modula-admin-menu__search">
			<input
				ref={inputRef}
				type="search"
				className="modula-admin-menu__search-field"
				aria-label={label}
				placeholder={placeholder || label}
				autoComplete="off"
				data-autofocus="true"
				value={value}
				onChange={(event) => onChange(event.target.value)}
				onKeyDown={(event) => {
					if (SEARCH_FIELD_KEYS.includes(event.key)) {
						event.stopPropagation();
					} else if ('Enter' === event.key) {
						event.preventDefault();
					}
				}}
			/>
			{emptyText ? (
				<p className="modula-admin-menu__empty" role="status">
					{emptyText}
				</p>
			) : null}
		</div>
	);
}

/**
 * One menu choice. With `checked` it is a `menuitemradio` (one of a set,
 * such as Published / Draft) and shows a check when chosen. With `checked`
 * and `toggle` it is a `menuitemcheckbox` (Columns: show one column or not)
 * and draws a checkbox before the label. Items are not tab stops: the menu
 * moves focus with the arrow keys.
 *
 * @param {Object}                    props
 * @param {import('react').ReactNode} props.children
 * @param {Function}                  [props.onSelect]
 * @param {boolean}                   [props.checked]     Makes it a radio item.
 * @param {boolean}                   [props.toggle]      With `checked`, makes it a checkbox item instead.
 * @param {import('react').ReactNode} [props.icon]        Decorative icon before the label.
 * @param {import('react').ReactNode} [props.badge]       After the label, e.g. a PlanBadge without `onClick` (it sits inside the item button).
 * @param {import('react').ReactNode} [props.description] Muted line under the label.
 * @param {Function}                  [props.onHighlight] Called when the pointer enters the item or focus reaches it, e.g. to preview it.
 * @param {boolean}                   [props.disabled]
 * @param {boolean}                   [props.keepOpen]    Choosing leaves the menu open (a column filter's checkboxes, several picks in a row).
 * @param {boolean}                   [props.destructive] Drawn in the danger colour (Move to trash).
 * @param {string}                    [props.title]       Tooltip, e.g. a colour's hex code beside its name.
 */
export function MenuItem({
	children,
	onSelect,
	checked,
	toggle = false,
	icon = null,
	badge = null,
	description = null,
	onHighlight,
	disabled = false,
	keepOpen = false,
	destructive = false,
	title,
}) {
	const close = usePopoverClose();
	const isChecked = undefined !== checked;
	const isCheckbox = isChecked && toggle;
	let role = 'menuitem';
	if (isCheckbox) {
		role = 'menuitemcheckbox';
	} else if (isChecked) {
		role = 'menuitemradio';
	}

	return (
		<button
			type="button"
			role={role}
			className={[
				'modula-admin-menu__item',
				destructive ? 'is-destructive' : '',
			]
				.filter(Boolean)
				.join(' ')}
			tabIndex={-1}
			title={title}
			aria-checked={isChecked ? checked : undefined}
			data-autofocus={checked ? 'true' : undefined}
			disabled={disabled}
			onClick={() => {
				onSelect?.();
				if (!keepOpen) {
					close();
				}
			}}
			onMouseEnter={onHighlight}
			onFocus={onHighlight}
		>
			{isCheckbox ? (
				<span
					className={[
						'modula-admin-menu__box',
						checked ? 'is-checked' : '',
					]
						.filter(Boolean)
						.join(' ')}
					aria-hidden="true"
				>
					<CheckIcon />
				</span>
			) : null}
			{icon ? (
				<span className="modula-admin-menu__icon" aria-hidden="true">
					{icon}
				</span>
			) : null}
			{description ? (
				<span className="modula-admin-menu__label has-description">
					<span>{children}</span>
					<span className="modula-admin-menu__description">
						{description}
					</span>
				</span>
			) : (
				<span className="modula-admin-menu__label">{children}</span>
			)}
			{badge}
			{checked && !isCheckbox ? (
				<span className="modula-admin-menu__check" aria-hidden="true">
					<CheckIcon />
				</span>
			) : null}
		</button>
	);
}

/**
 * One row of `MenuSwatch`es in a menu (a folder's colours), usually inside a
 * labelled `MenuGroup`. Left and Right move along the row and wrap; for Up,
 * Down, Home and End the row is one stop, its chosen swatch (else its
 * first). It does not wrap onto a second line: the menu widens instead.
 *
 * @param {Object}                    props
 * @param {import('react').ReactNode} props.children MenuSwatches.
 */
export function MenuSwatchRow({ children }) {
	const moveAlongRow = (event) => {
		const swatches = [
			...event.currentTarget.querySelectorAll(ENABLED_ITEM),
		];
		const next = swatchIndexForKey(
			event.key,
			swatches.indexOf(event.target),
			swatches.length
		);
		if (null === next) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		swatches[next].focus();
	};

	return (
		// The row only routes Left and Right between its swatches.
		// eslint-disable-next-line jsx-a11y/no-static-element-interactions
		<div className="modula-admin-menu__swatches" onKeyDown={moveAlongRow}>
			{children}
		</div>
	);
}

/**
 * A colour in a `MenuSwatchRow`: a round swatch that is a `menuitemradio`
 * named by `label` (the colour's name, also its tooltip), checked when it is
 * the current colour. An empty `color` draws the "no colour" swatch (a
 * default). Choosing closes the menu. A checked swatch does not take focus
 * when the menu opens; the menu's first item does.
 *
 * @param {Object}   props
 * @param {string}   props.color      CSS colour, or empty for none.
 * @param {string}   props.label      The colour's name ("Red", "Default color").
 * @param {boolean}  [props.checked]
 * @param {Function} [props.onSelect]
 */
export function MenuSwatch({ color, label, checked = false, onSelect }) {
	const close = usePopoverClose();
	const isDefault = '' === color;

	return (
		<button
			type="button"
			role="menuitemradio"
			className={[
				'modula-admin-menu__swatch',
				isDefault ? 'is-default' : '',
			]
				.filter(Boolean)
				.join(' ')}
			style={
				isDefault ? undefined : { '--modula-admin-swatch-color': color }
			}
			tabIndex={-1}
			title={label}
			aria-label={label}
			aria-checked={checked}
			onClick={() => {
				onSelect?.();
				close();
			}}
		/>
	);
}

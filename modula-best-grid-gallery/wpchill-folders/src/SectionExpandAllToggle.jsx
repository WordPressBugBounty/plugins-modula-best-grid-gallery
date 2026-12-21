/**
 * Expand all / Collapse all of one organizer section, beside its heading: a
 * quiet icon button named for the section, its action in a tooltip. It
 * governs that section's rows only.
 */
import { __, sprintf } from '@wordpress/i18n';
import { Tooltip } from './design-system';
import { SidebarIcon } from './sidebarIcons';

/**
 * @param {Object}   props
 * @param {string}   props.sectionLabel The section's heading.
 * @param {boolean}  props.expanded     Whether the section's rows are open by default now (the button collapses them).
 * @param {Function} props.onToggle     Called on a click.
 * @return {import('@wordpress/element').JSX.Element} The button and its tooltip.
 */
export default function SectionExpandAllToggle({
	sectionLabel,
	expanded,
	onToggle,
}) {
	const action = expanded
		? __('Collapse all', 'modula-best-grid-gallery')
		: __('Expand all', 'modula-best-grid-gallery');
	const name = expanded
		? /* translators: %s: sidebar section heading, such as "Folders". */
			sprintf(__('Collapse all in %s', 'modula-best-grid-gallery'), sectionLabel)
		: /* translators: %s: sidebar section heading, such as "Folders". */
			sprintf(__('Expand all in %s', 'modula-best-grid-gallery'), sectionLabel);

	return (
		<Tooltip
			text={action}
			trigger={(tooltipProps) => (
				<button
					type="button"
					className="wpchill-folders-sidebar__expand-all"
					aria-label={name}
					onClick={onToggle}
					{...tooltipProps}
				>
					<SidebarIcon
						name={expanded ? 'collapse-all' : 'expand-all'}
					/>
				</button>
			)}
		/>
	);
}

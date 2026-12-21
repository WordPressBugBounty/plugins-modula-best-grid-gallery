import { ChevronDownIcon } from '../icons/icons';
import { PlanBadge } from '../locked-card/LockedCard';

/**
 * Heading of an organizer sidebar section (Folders, Galleries, Albums): a
 * label, a count, an optional tag naming who supplies the section
 * ("Modula"), an optional plan pill for a locked section, and a chevron.
 * The whole heading is one button (`aria-expanded`) that opens and closes
 * the section; the page renders the section's content and hides it.
 *
 * @param {Object}        props
 * @param {string}        props.label
 * @param {number|string} [props.count]
 * @param {string}        [props.tag]       Supplier of the section.
 * @param {string}        [props.plan]      Plan pill of a locked section ("PRO").
 * @param {boolean}       props.open
 * @param {Function}      props.onToggle    Receives the next open state.
 * @param {string}        [props.controls]  Id of the section content.
 * @param {2|3|4|5|6}     [props.level]     Heading level; 2 by default.
 * @param {string}        [props.className]
 */
export function SectionHeading({
	label,
	count,
	tag = '',
	plan = '',
	open,
	onToggle,
	controls,
	level = 2,
	className = '',
}) {
	const Heading = `h${level}`;
	const hasCount = undefined !== count && null !== count && '' !== count;

	return (
		<Heading
			className={['modula-admin-section-heading', className]
				.filter(Boolean)
				.join(' ')}
		>
			<button
				type="button"
				className="modula-admin-section-heading__button"
				aria-expanded={open}
				aria-controls={controls}
				onClick={() => onToggle(!open)}
			>
				<span className="modula-admin-section-heading__label">
					{label}
				</span>
				{hasCount ? (
					<span className="modula-admin-section-heading__count">
						{count}
					</span>
				) : null}
				<span className="modula-admin-section-heading__end">
					{'' !== tag ? (
						<span className="modula-admin-section-heading__tag">
							{tag}
						</span>
					) : null}
					{'' !== plan ? (
						<PlanBadge plan={plan} tone="outline" />
					) : null}
					<span
						className={
							open
								? 'modula-admin-section-heading__chevron is-open'
								: 'modula-admin-section-heading__chevron'
						}
						aria-hidden="true"
					>
						<ChevronDownIcon />
					</span>
				</span>
			</button>
		</Heading>
	);
}

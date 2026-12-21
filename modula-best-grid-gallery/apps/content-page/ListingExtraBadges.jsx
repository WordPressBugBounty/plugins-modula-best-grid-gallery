import { Icon, link } from '@wordpress/icons';

/**
 * Icons an extension's badge may name. An unknown key draws no icon.
 *
 * @type {Map<string, JSX.Element>}
 */
const EXTRA_BADGE_ICONS = new Map([['link', link]]);

/**
 * Longest label a badge always shows whole (folders-testing-945 ticket 30).
 * A longer one may shrink, but its floor in index.scss keeps about its first
 * 12 characters and the ellipsis, which is about as wide as this many
 * characters; a lower threshold could give a label of narrow letters a floor
 * wider than its text.
 */
export const EXTRA_BADGE_WHOLE_CHARACTERS = 16;

/**
 * The badges an extension supplies for a row, after the row's own badges
 * (content-folders ticket 22: Pro's bound gallery badge). They are plain
 * text in the row badge style. A long label gives up its width before the
 * title does, down to about its first 12 characters. A label that repeats
 * the row's title shows only its icon, when it has one the page knows
 * (ticket 30, maintainer decision 2026-11-27). The description is the
 * tooltip and what a screen reader reads, so a cut, short or hidden label
 * never hides the full text.
 *
 * @param {Object}                                             props
 * @param {import('./listingRowToFields').ListingExtraBadge[]} props.badges From listingRowToFields().
 */
export function ListingExtraBadges({ badges }) {
	if (!badges.length) {
		return null;
	}
	return (
		<span className="modula-content-page__extra-badges">
			{badges.map((badge) => {
				const { id, label, description, icon } = badge;
				const iconOnly = isIconOnlyBadge(badge);
				return (
					<span
						key={`${id}-${label}`}
						className={extraBadgeClassName(badge, iconOnly)}
						title={description}
					>
						{EXTRA_BADGE_ICONS.has(icon) && (
							<Icon
								className="modula-content-page__badge-icon"
								icon={EXTRA_BADGE_ICONS.get(icon)}
								size={12}
							/>
						)}
						{!iconOnly && (
							<span
								className="modula-content-page__badge-text"
								aria-hidden="true"
							>
								{label}
							</span>
						)}
						<span className="modula-content-page__badge-description">
							{description}
						</span>
					</span>
				);
			})}
		</span>
	);
}

/**
 * @param {import('./listingRowToFields').ListingExtraBadge} badge
 * @return {boolean} Whether the badge draws only its icon: its label repeats
 *                   the title, and it has an icon to draw instead.
 */
function isIconOnlyBadge({ repeatsTitle, icon }) {
	return repeatsTitle && EXTRA_BADGE_ICONS.has(icon);
}

/**
 * @param {import('./listingRowToFields').ListingExtraBadge} badge
 * @param {boolean}                                          iconOnly From isIconOnlyBadge().
 * @return {string} The badge's classes: `is-long` when its label may be cut,
 *                  `has-icon` when it draws an icon (its floor counts it),
 *                  `is-icon-only` when it draws no label.
 */
function extraBadgeClassName({ id, label, icon }, iconOnly) {
	const classNames = [
		'modula-content-page__badge',
		'modula-content-page__badge--extra',
		`modula-content-page__badge--${id}`,
	];
	if (iconOnly) {
		classNames.push('is-icon-only');
	} else if (label.length > EXTRA_BADGE_WHOLE_CHARACTERS) {
		classNames.push('is-long');
	}
	if (EXTRA_BADGE_ICONS.has(icon)) {
		classNames.push('has-icon');
	}
	return classNames.join(' ');
}

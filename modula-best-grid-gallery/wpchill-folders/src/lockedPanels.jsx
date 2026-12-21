/**
 * Collections and Discovery as the free organizer presents them: the section
 * heading, what Pro adds and the upsell link (paid-code-to-pro 41: a
 * description, never "locked"). A host's `sidebarPanel` entry with the same
 * id (`collections`, `discovery`) is drawn in their place (ADR 0062, part 6);
 * the panels themselves are not in the free bundles.
 */
import { __ } from '@wordpress/i18n';
import LockedPanel from './LockedPanel';

/**
 * @param {Object} props
 * @param {string} [props.upsellUrl] Upsell link; no link without one.
 * @return {import('@wordpress/element').JSX.Element} Collections upsell.
 */
export function LockedCollectionsPanel({ upsellUrl = '' }) {
	return (
		<LockedPanel
			label={__('Collections', 'modula-best-grid-gallery')}
			message={__(
				'Pro adds collections: colored labels that group files from any folder without moving them.',
				'modula-best-grid-gallery'
			)}
			href={typeof upsellUrl === 'string' ? upsellUrl : ''}
		/>
	);
}

/**
 * @param {Object} props
 * @param {string} [props.upsellUrl] Upsell link; no link without one.
 * @return {import('@wordpress/element').JSX.Element} Discovery upsell.
 */
export function LockedDiscoveryPanel({ upsellUrl = '' }) {
	return (
		<LockedPanel
			label={__('Discovery', 'modula-best-grid-gallery')}
			message={__(
				'Pro adds discovery: it finds files that are not used anywhere and files that are duplicates.',
				'modula-best-grid-gallery'
			)}
			href={typeof upsellUrl === 'string' ? upsellUrl : ''}
		/>
	);
}

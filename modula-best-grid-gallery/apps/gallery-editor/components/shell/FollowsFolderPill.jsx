/**
 * What the top bar shows for a gallery that follows a folder when nothing
 * draws its badge (paid-code-to-pro 26, maintainer's decision 4): "Follows a
 * folder" with the editor's PRO pill, which opens the upgrade popover. The
 * gallery shows its last stored list meanwhile.
 */
import { __, sprintf } from '@wordpress/i18n';
import { PlanBadge } from 'admin-ui';
import { useOpenLiteUpsell } from '../../context/LiteUpsellContext';
import { useModulaSettingsEditorConfig } from '../../hooks/useModulaSettingsEditorConfig';
import { resolveProCoreUpsell } from '../../logic/liteUpsell';

const PILL_CLASS = 'modula-gallery-takeover__follows-folder';

/**
 * @param {Object} editor The editor config.
 * @return {import('../../logic/liteUpsell').LiteUpsell|null} The upsell; null when the editor already runs Pro.
 */
function resolveFollowsFolderUpsell(editor) {
	const description = __(
		'See which media folder or remote prefix this gallery follows, open it in the Media Library, and bring back files hidden from the gallery.',
		'modula-best-grid-gallery'
	);
	const upsell = resolveProCoreUpsell(
		{
			needsProMessage: description,
			ctaLabel: __('Get Premium!', 'modula-best-grid-gallery'),
			pricingQuery:
				'utm_source=upsell&utm_medium=gallery-editor&utm_campaign=bound-gallery',
		},
		editor
	);
	return (
		upsell && {
			...upsell,
			feature: __('Bound gallery', 'modula-best-grid-gallery'),
			description,
		}
	);
}

/**
 * Nothing when there is no upsell to open: outside the takeover, or with a
 * Pro too old to draw the badge itself.
 */
export default function FollowsFolderPill() {
	const editor = useModulaSettingsEditorConfig();
	const openLiteUpsell = useOpenLiteUpsell();
	const upsell = openLiteUpsell ? resolveFollowsFolderUpsell(editor) : null;
	if (!upsell) {
		return null;
	}
	const label = __('Follows a folder', 'modula-best-grid-gallery');

	return (
		<span className={PILL_CLASS} data-testid="follows-folder-pill">
			<span className={`${PILL_CLASS}-label`}>{label}</span>
			<PlanBadge
				tone="solid"
				lock
				plan={__('PRO', 'modula-best-grid-gallery')}
				aria-label={sprintf(
					/* translators: %s: "Follows a folder". */
					__(
						'%s needs PRO. See what it includes',
						'modula-best-grid-gallery'
					),
					label
				)}
				aria-haspopup="dialog"
				onClick={(event) => openLiteUpsell(upsell, event.currentTarget)}
			/>
		</span>
	);
}

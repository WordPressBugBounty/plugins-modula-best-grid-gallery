/**
 * A sidebar section that presents a feature Pro adds: the section heading,
 * a description and the upsell link. Collections and Discovery show it when
 * no host panel is registered.
 */
import { useId, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Button, SectionHeading } from './design-system';

/**
 * @param {Object} props
 * @param {string} props.label   Section name.
 * @param {string} props.message What Pro adds.
 * @param {string} [props.href]  Upsell link; no link without one.
 * @return {import('@wordpress/element').JSX.Element} Upsell section.
 */
export default function LockedPanel({ label, message, href = '' }) {
	const contentId = `wpchill-folders-locked-${useId()}`;
	const [open, setOpen] = useState(true);

	return (
		<section className="wpchill-folders-panel wpchill-folders-panel--locked">
			<SectionHeading
				label={label}
				open={open}
				onToggle={setOpen}
				controls={contentId}
			/>
			<div
				id={contentId}
				className="wpchill-folders-panel__body"
				hidden={!open}
			>
				<p className="wpchill-folders-panel__help">{message}</p>
				{href ? (
					<Button
						variant="secondary"
						href={href}
						target="_blank"
						rel="noopener noreferrer"
					>
						{__('Learn more', 'modula-best-grid-gallery')}
					</Button>
				) : null}
			</div>
		</section>
	);
}
